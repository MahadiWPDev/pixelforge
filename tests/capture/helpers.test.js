'use strict';
/* A3: pure helpers of capture.js, exposed via the guarded Node export and
 * exercised through vm loading against the hand-rolled DOM stub (D4).
 * These tests pin CURRENT behaviour; Phase 1 groups that deliberately
 * change a helper must update the matching test in the same change. */
var test = require('node:test');
var assert = require('node:assert/strict');
var stub = require('./dom-stub');
var h = stub.h;
var buildFabricatedPage = require('./fabricated-page').buildFabricatedPage;
var loadCapture = require('./load-capture').loadCapture;

var loaded = loadCapture(buildFabricatedPage());
var helpers = loaded.helpers;

test('guarded export exposes the pure helpers', function () {
  ['cleanText', 'round', 'ownText', 'stylesOf', 'roleGuess', 'mappingFor',
   'captureForm', 'siblingGroups', 'classify', 'classifySection',
   'buildTokens', 'measureElement', 'newState', 'assembleBlueprint']
    .forEach(function (name) {
      assert.equal(typeof helpers[name], 'function', name);
    });
  assert.equal(helpers.MAX_ELEMENTS, 5000);
  assert.equal(helpers.MAX_DEPTH, 14);
  assert.equal(helpers.MAX_TEXT, 500);
  assert.ok(Array.isArray(helpers.STYLE_PROPS));
  assert.ok(helpers.STYLE_PROPS.length >= 40);
});

test('cleanText collapses whitespace, trims, truncates at 500 chars', function () {
  assert.equal(helpers.cleanText('  hello \n\t  world  '), 'hello world');
  assert.equal(helpers.cleanText(''), '');
  assert.equal(helpers.cleanText(null), '');
  assert.equal(helpers.cleanText(undefined), '');
  assert.equal(helpers.cleanText(42), '42');
  var long = helpers.cleanText('x'.repeat(900));
  assert.equal(long.length, 500);
});

test('round keeps two decimals', function () {
  assert.equal(helpers.round(1.234), 1.23);
  assert.equal(helpers.round(1.236), 1.24);
  assert.equal(helpers.round(92.857142), 92.86);
  assert.equal(helpers.round(0), 0);
});

test('ownText reads direct text nodes, falls back to leaf textContent', function () {
  var mixed = h('div', {}, ['Direct ', h('span', { text: 'nested' }), ' tail']);
  assert.equal(helpers.ownText(mixed), 'Direct tail');
  var leaf = h('span', { text: 'only text' });
  assert.equal(helpers.ownText(leaf), 'only text');
  var empty = h('div', {}, [h('span', { text: 'nested only' })]);
  assert.equal(helpers.ownText(empty), '');
});

test('stylesOf keeps only STYLE_PROPS with non-empty values', function () {
  var cs = {
    getPropertyValue: function (prop) {
      var values = { display: 'flex', color: ' rgb(1, 2, 3) ', opacity: '' };
      return values[prop] || '';
    }
  };
  assert.deepEqual(helpers.stylesOf(cs), { display: 'flex', color: 'rgb(1, 2, 3)' });
});

test('roleGuess prefers explicit role, then tag map, then generic', function () {
  assert.equal(helpers.roleGuess(h('div', { attrs: { role: 'tablist' } })), 'tablist');
  assert.equal(helpers.roleGuess(h('nav')), 'navigation');
  assert.equal(helpers.roleGuess(h('header')), 'banner');
  assert.equal(helpers.roleGuess(h('footer')), 'contentinfo');
  assert.equal(helpers.roleGuess(h('input')), 'field');
  assert.equal(helpers.roleGuess(h('h2')), 'heading');
  assert.equal(helpers.roleGuess(h('div')), 'generic');
});

test('mappingFor returns Elementor hints and a container fallback', function () {
  assert.match(helpers.mappingFor('hero'), /container \(hero\)/);
  assert.equal(helpers.mappingFor('heading'), 'heading');
  assert.match(helpers.mappingFor('form'), /form widget/);
  assert.equal(helpers.mappingFor('no-such-type'), 'container');
});

test('classify pins current type/confidence heuristics', function () {
  assert.deepEqual(helpers.classify(h('h1', { text: 'T' }), 1),
    { type: 'heading', confidence: 0.98 });
  assert.deepEqual(helpers.classify(h('p', { text: 'T' }), 1),
    { type: 'text', confidence: 0.95 });
  assert.deepEqual(helpers.classify(h('img'), 1),
    { type: 'image', confidence: 0.95 });
  assert.deepEqual(helpers.classify(h('form'), 1),
    { type: 'form', confidence: 0.98 });
  assert.deepEqual(helpers.classify(h('nav'), 1),
    { type: 'nav', confidence: 0.95 });
  assert.deepEqual(helpers.classify(h('button', { text: 'Go' }), 1),
    { type: 'button', confidence: 0.95 });
  assert.deepEqual(helpers.classify(h('ul'), 1),
    { type: 'list', confidence: 0.85 });
  assert.deepEqual(helpers.classify(h('details'), 1),
    { type: 'faq', confidence: 0.7 });
  assert.deepEqual(helpers.classify(h('span', { text: 'leaf' }), 2),
    { type: 'text', confidence: 0.6 });
  assert.deepEqual(helpers.classify(h('div', {}, [h('span')]), 2),
    { type: 'container', confidence: 0.5 });
});

test('classify treats button-looking links as buttons', function () {
  var plain = h('a', { attrs: { href: '/x' }, text: 'link',
    styles: { display: 'inline' } });
  assert.deepEqual(helpers.classify(plain, 1), { type: 'link', confidence: 0.85 });
  var blocky = h('a', { attrs: { href: '/x' }, text: 'cta',
    styles: { display: 'inline-block' } });
  assert.deepEqual(helpers.classify(blocky, 1), { type: 'button', confidence: 0.8 });
  var painted = h('a', { attrs: { href: '/x' }, text: 'cta',
    styles: { display: 'inline', 'background-color': 'rgb(9, 9, 9)' } });
  assert.deepEqual(helpers.classify(painted, 1), { type: 'button', confidence: 0.8 });
});

test('siblingGroups detects 3+ similar children (card pattern)', function () {
  function card() {
    return h('article', {}, [h('img'), h('h3', { text: 't' }), h('p', { text: 'd' })]);
  }
  assert.equal(helpers.siblingGroups(h('div', {}, [card(), card(), card()])), true);
  assert.equal(helpers.siblingGroups(h('div', {}, [card(), card()])), false);
  var mixed = h('div', {}, [h('p', { text: 'a' }), h('img'), h('ul')]);
  assert.equal(helpers.siblingGroups(mixed), false);
  var group = h('div', {}, [card(), card(), card()]);
  assert.deepEqual(helpers.classify(group, 1), { type: 'card-group', confidence: 0.75 });
  /* Depth 0 roots never classify as card-group (section roots stay sections). */
  assert.notEqual(helpers.classify(group, 0).type, 'card-group');
});

test('classifySection pins header/footer/hero/form/faq/card-group rules', function () {
  assert.deepEqual(helpers.classifySection(h('footer'), []),
    { type: 'footer', confidence: 0.95 });
  assert.deepEqual(helpers.classifySection(
    h('div', { attrs: { 'class': 'page-footer' } }), []),
    { type: 'footer', confidence: 0.95 });
  assert.deepEqual(helpers.classifySection(h('header'), []),
    { type: 'header', confidence: 0.9 });
  assert.deepEqual(helpers.classifySection(
    h('section', { attrs: { 'class': 'hero' } }), []),
    { type: 'hero', confidence: 0.85 });
  assert.deepEqual(helpers.classifySection(
    h('section', {}, [h('form')]), []),
    { type: 'form', confidence: 0.8 });
  assert.deepEqual(helpers.classifySection(
    h('section', {}, [h('details'), h('details')]), []),
    { type: 'faq', confidence: 0.7 });
  assert.deepEqual(helpers.classifySection(
    h('section'), [{ type: 'card-group' }]),
    { type: 'card-group', confidence: 0.7 });
  assert.deepEqual(helpers.classifySection(h('section'), []),
    { type: 'section', confidence: 0.5 });
});

test('captureForm records structure only: hidden/submit/button/reset excluded, no values', function () {
  var form = h('form', {
    attrs: { action: '/send', method: 'POST' },
    rect: { width: 400, height: 300 }
  }, [
    h('label', { attrs: { 'for': 'f-name' }, text: 'Name' }),
    h('input', { attrs: { id: 'f-name', type: 'text', name: 'name', placeholder: 'Full name' },
      rect: { width: 200, height: 40 }, required: true }),
    h('label', {}, ['Wrapped label ',
      h('input', { attrs: { type: 'email', name: 'email' }, rect: { width: 100, height: 40 } })]),
    h('input', { attrs: { type: 'text', name: 'aria', 'aria-label': 'Aria label' },
      rect: { width: 400, height: 40 } }),
    h('select', { attrs: { name: 'choice' }, rect: { width: 200, height: 40 } }),
    h('textarea', { attrs: { name: 'message', placeholder: 'Write here' },
      rect: { width: 400, height: 90 } }),
    h('input', { attrs: { type: 'hidden', name: 'token' } }),
    h('button', { attrs: { type: 'submit' }, text: 'Send now' }),
    /* After the button in DOM order: captureForm's submit selector takes
     * the first match in document order, as a real querySelector does. */
    h('input', { attrs: { type: 'submit', name: 'go' } }),
    h('input', { attrs: { type: 'button', name: 'btn' } }),
    h('input', { attrs: { type: 'reset', name: 'rst' } })
  ]);
  /* findLabel uses the page document for label[for]; attach the form to
   * the fabricated document so that lookup sees these labels. */
  loaded.document.body.appendChild(form);
  try {
    var result = helpers.captureForm(form);
    assert.equal(result.action, '/send');
    assert.equal(result.method, 'post');
    assert.equal(result.submit_text, 'Send now');
    assert.deepEqual(result.fields.map(function (f) { return f.name; }),
      ['name', 'email', 'aria', 'choice', 'message']);
    assert.deepEqual(result.fields[0], {
      tag: 'input', type: 'text', name: 'name', label: 'Name',
      placeholder: 'Full name', required: true, disabled: false,
      readonly: false, focused: false, autocomplete: '',
      width_percent: 50,
      bbox: { x: 0, y: 0, width: 200, height: 40 }
    });
    assert.ok(result.layout, 'form layout recorded');
    assert.ok(['side-by-side', 'stacked', 'mixed-rows']
      .includes(result.layout.arrangement),
      'form arrangement measured: ' +
      result.layout.arrangement);
    assert.ok('submit_bbox' in result,
      'submit geometry recorded');
    assert.equal(result.fields[1].label, 'Wrapped label');
    assert.equal(result.fields[2].label, 'Aria label');
    assert.equal(result.fields[3].tag, 'select');
    assert.equal(result.fields[4].placeholder, 'Write here');
    result.fields.forEach(function (field) {
      assert.ok(!('value' in field), 'field must never carry a value');
    });
  } finally {
    form.remove();
  }
});

test('captureForm defaults: action empty, method get, submit caption from input attribute', function () {
  var form = h('form', { rect: { width: 0, height: 0 } }, [
    h('input', { attrs: { type: 'text', name: 'q' }, rect: { width: 10, height: 10 } }),
    h('input', { attrs: { type: 'submit', value: 'Search' } })
  ]);
  var result = helpers.captureForm(form);
  assert.equal(result.action, '');
  assert.equal(result.method, 'get');
  assert.equal(result.submit_text, 'Search');
  assert.equal(result.fields[0].width_percent, 0);
});

test('buildTokens ranks colors/typography/radius/shadows with occurrences (Group L)', function () {
  var flat = [
    { styles: { 'background-color': 'rgb(1, 1, 1)', color: 'rgb(2, 2, 2)',
      'font-family': 'Arial', 'font-size': '16px', 'font-weight': '400',
      'line-height': '24px', 'border-radius': '8px',
      'border-top-left-radius': '8px', 'border-top-right-radius': '8px',
      'border-bottom-right-radius': '8px',
      'border-bottom-left-radius': '8px',
      'box-shadow': '0 1px 2px rgba(0, 0, 0, 0.2)' } },
    { styles: { 'background-color': 'rgb(1, 1, 1)', color: 'rgb(2, 2, 2)',
      'font-family': 'Arial', 'font-size': '16px', 'font-weight': '400',
      'line-height': '24px', 'border-radius': '8px',
      'border-top-left-radius': '8px', 'border-top-right-radius': '8px',
      'border-bottom-right-radius': '8px',
      'border-bottom-left-radius': '8px', 'box-shadow': 'none' } },
    { styles: { 'background-color': 'rgba(0, 0, 0, 0)', color: 'transparent',
      'border-radius': '0px' } },
    { styles: {} },
    {}
  ];
  var tokens = helpers.buildTokens(flat);
  assert.deepEqual(Object.keys(tokens).sort(), [
    'buttons', 'color_roles', 'colors', 'icon_family', 'icons', 'radius',
    'section_paddings', 'shadows', 'spacing', 'spacing_exceptions',
    'type_scale', 'typography', 'widths'
  ]);
  assert.equal(tokens.colors[0].value, 'rgb(1, 1, 1)');
  assert.equal(tokens.colors[0].count, 2);
  assert.equal(tokens.colors[0].evidence, 'Inferred');
  assert.equal(tokens.colors.length, 2, 'transparent colors are excluded');
  assert.equal(tokens.typography[0].font_family, 'Arial');
  assert.equal(tokens.typography[0].count, 2);
  assert.equal(tokens.radius[0].value, '8px');
  assert.deepEqual(tokens.radius[0].corners,
    ['8px', '8px', '8px', '8px']);
  assert.equal(tokens.shadows[0].count, 1);
  assert.deepEqual(tokens.spacing, [],
    'no repeated spacing in this input, no invented scale');
  assert.equal(tokens.color_roles.length, 9);
  assert.equal(tokens.icon_family.evidence, 'Not Detected');
});

test('measureElement returns the flat comparable snapshot shape', function () {
  var el = h('section', {
    rect: { width: 1200.456, height: 300 },
    styles: { 'padding-top': '64px', display: 'flex', 'flex-direction': 'column',
      'font-size': '18px', 'border-radius': '12px' }
  });
  var measure = helpers.measureElement(el);
  /* Phase 2 F1 deliberately expanded the flat snapshot; the
   * original 17 fields keep their names inside the larger set. */
  assert.deepEqual(Object.keys(measure).sort(), [
    'align_items', 'align_self', 'background_position',
    'background_size', 'border_bottom_left_radius',
    'border_bottom_right_radius', 'border_radius',
    'border_top_left_radius', 'border_top_right_radius', 'bottom',
    'box_sizing', 'column_gap', 'display', 'flex_basis',
    'flex_direction', 'flex_grow', 'flex_shrink', 'flex_wrap',
    'font_size', 'gap', 'grid_template_columns',
    'grid_template_rows', 'height', 'hidden_by', 'justify_content',
    'justify_self', 'left', 'letter_spacing', 'line_height',
    'margin_bottom', 'margin_left', 'margin_right', 'margin_top',
    'max_height', 'max_width', 'min_height', 'min_width',
    'object_fit', 'object_position', 'opacity', 'order',
    'overflow_x', 'overflow_y', 'padding_bottom', 'padding_left',
    'padding_right', 'padding_top', 'position', 'right', 'row_gap',
    'text_align', 'top', 'visibility', 'visibility_state', 'width',
    'x', 'y', 'z_index'
  ]);
  assert.equal(measure.width, 1200.46);
  assert.equal(measure.padding_top, '64px');
  assert.equal(measure.display, 'flex');
  assert.equal(measure.flex_direction, 'column');
});

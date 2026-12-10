'use strict';
/* Phase 2 Groups E-H: identity across widths, per-width
 * measurement expansion, authored media-query extraction and
 * breakpoint discovery/bound reporting. Fabricated pages, fake
 * debugger/storage and scripted per-width data only (LV, not CV);
 * no client site, no synthetic clicks, no form values or secrets
 * read at any width. Owner decisions: D5 roots plus key
 * components capped at 300, D2 refinement probes either side of
 * authored thresholds capped at 12 authored first, D3 no clicks. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..', '..');
var responsive = require(path.join(ROOT, 'extension', 'responsive.js'));
var harness = require('./responsive-harness');
var stub = require('./dom-stub');
var buildFabricatedPage =
  require('./fabricated-page').buildFabricatedPage;
var loadCapture = require('./load-capture').loadCapture;
var validate = require('./schema-validator').validate;
var schema = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'schemas', 'blueprint.schema.json'), 'utf8'));

function freshResponsive() {
  delete require.cache[require.resolve(
    path.join(ROOT, 'extension', 'responsive.js'))];
  return require(path.join(ROOT, 'extension', 'responsive.js'));
}

function comp(id, tag, type, selector, opts) {
  opts = opts || {};
  return {
    id: id, tag: tag, type: type,
    role: opts.role || 'generic',
    selector_evidence: selector,
    class_names: opts.class_names || [],
    attributes: opts.attributes || {},
    text: opts.text || '',
    bbox: opts.bbox || { x: 0, y: 0, width: 300, height: 100 },
    styles: opts.styles || {},
    confidence_level: 'Medium',
    evidence: { responsive: 'Not Detected' },
    children: opts.children || []
  };
}

function record(index, type, root) {
  return {
    id: 'sec-' + index, type: type, root_index: index,
    dom_root: { selector_evidence: root.selector_evidence },
    evidence: { responsive_variations: 'Not Detected' },
    responsive_variations: null,
    root: root
  };
}

function stubBlueprint() {
  delete global.PixelForgeCaptureQa;
  var nav = comp('cmp-nav', 'nav', 'nav',
    'body > header > nav', { role: 'navigation', text: 'Home About' });
  var logo = comp('cmp-logo', 'img', 'image',
    'body > header > img', { class_names: ['site-logo'] });
  var headerRoot = comp('cmp-header', 'header', 'header',
    'body > header', { children: [logo, nav] });
  headerRoot.measure = harness.rootEntry(0, { width: 1280 }).measure;
  headerRoot.detail = {};

  var heading = comp('cmp-h1', 'h1', 'heading',
    'body > main > section:nth-of-type(1) > h1',
    { text: 'We build fast websites',
      styles: { 'font-size': '48px' } });
  var heroImg = comp('cmp-hero-img', 'img', 'image',
    'body > main > section:nth-of-type(1) > img');
  var heroRoot = comp('cmp-hero', 'section', 'hero',
    'body > main > section:nth-of-type(1)',
    { children: [heading, heroImg] });
  heroRoot.measure = harness.rootEntry(1, { width: 1280 }).measure;
  heroRoot.detail = {};

  var cards = [0, 1, 2].map(function (i) {
    return comp('cmp-card-' + i, 'article', 'container',
      'body > main > section:nth-of-type(2) > div > ' +
        'article:nth-of-type(' + (i + 1) + ')',
      { class_names: ['card'], text: ['Card Alpha, a longer text', 'Card B', 'Card Gamma medium'][i],
        bbox: { x: i * 324, y: 760, width: 300, height: 320 } });
  });
  var grid = comp('cmp-grid', 'div', 'card-group',
    'body > main > section:nth-of-type(2) > div',
    { class_names: ['card-grid'], styles: { display: 'grid' },
      children: cards });
  var gridRoot = comp('cmp-services', 'section', 'card-group',
    'body > main > section:nth-of-type(2)', { children: [grid] });
  gridRoot.measure = harness.rootEntry(2, { width: 1280 }).measure;
  gridRoot.detail = {};

  var field = comp('cmp-field', 'input', 'container',
    'body > main > section:nth-of-type(3) > form > input');
  var form = comp('cmp-form', 'form', 'form',
    'body > main > section:nth-of-type(3) > form',
    { children: [field] });
  var formRoot = comp('cmp-contact', 'section', 'form',
    'body > main > section:nth-of-type(3)', { children: [form] });
  formRoot.measure = harness.rootEntry(3, { width: 1280 }).measure;
  formRoot.detail = {};

  var footerCols = [0, 1].map(function (i) {
    return comp('cmp-fcol-' + i, 'div', 'container',
      'body > footer > div:nth-of-type(' + (i + 1) + ')',
      { children: [comp('cmp-ftext-' + i, 'p', 'text',
          'body > footer > div:nth-of-type(' + (i + 1) + ') > p',
          { text: 'Footer column ' + i })] });
  });
  var footerRoot = comp('cmp-footer', 'footer', 'footer',
    'body > footer', { children: footerCols });
  footerRoot.measure = harness.rootEntry(4, { width: 1280 }).measure;
  footerRoot.detail = {};

  return {
    schema_version: '1.0', capture_id: 'pf-stub-eh',
    source: { url: 'http://localhost:8931/fixture.html',
      title: 'Stub' },
    capture_environment: {
      mode: 'full', captured_at: '2026-12-10T00:00:00.000Z',
      viewport: { width: 1280, height: 800 },
      device_pixel_ratio: 1, high_fidelity: 'not-run',
      responsive_pass: 'not-run', screenshots_pass: 'not-run',
      extension_version: '0.0.02',
      browser: { name: 'unknown', major_version: null }
    },
    viewports: [{ name: 'desktop', width: 1280, height: 800,
      device_pixel_ratio: 1, note: 'Base.' }],
    header: record(0, 'header', headerRoot),
    pages: [{ source_path: '/', sections: [
      record(1, 'hero', heroRoot),
      record(2, 'card-group', gridRoot),
      record(3, 'form', formRoot)
    ] }],
    footer: record(4, 'footer', footerRoot),
    capture_record: {
      hidden_elements: [{
        tag: 'button',
        selector_evidence: 'body > header > button',
        reason: 'display-none',
        likely_role: 'mobile nav toggle',
        class_names: ['menu-toggle']
      }]
    },
    confidence_summary: {
      counting_method: 'stub',
      overall: { component_count: 5,
        by_label: { Source: 0, Measured: 0, Inferred: 0,
          'Not Detected': 0 },
        by_level: { High: 0, Medium: 0, Low: 0,
          'Not Detected': 0 } },
      per_section: [],
      not_detected: [{
        kind: 'responsive-variations', label: 'Not Detected',
        reason: 'not measured', count: 1,
        affects_reconstruction: true, examples: []
      }]
    },
    limitations: ['Single viewport base capture at 1280x800; ' +
      'responsive passes are added later.'],
    responsive_capture: responsive.responsiveNotRunRecord({
      capture_environment: { viewport: { width: 1280, height: 800 } }
    })
  };
}

function descriptorFor(selection, componentId) {
  return selection.selection.filter(function (d) {
    return d.component_id === componentId;
  })[0];
}

function measureDefaults(overrides) {
  return Object.assign({
    width: 300, height: 100, x: 0, y: 0,
    padding_top: '0px', padding_right: '0px',
    padding_bottom: '0px', padding_left: '0px',
    margin_top: '0px', margin_right: '0px',
    margin_bottom: '0px', margin_left: '0px',
    gap: 'normal', row_gap: 'normal', column_gap: 'normal',
    flex_direction: 'row', flex_wrap: 'nowrap',
    flex_grow: '0', flex_shrink: '1', flex_basis: 'auto',
    font_size: '16px', line_height: '24px',
    letter_spacing: 'normal', text_align: 'start',
    display: 'block', visibility: 'visible',
    visibility_state: 'visible', hidden_by: null,
    opacity: '1', position: 'static',
    top: 'auto', right: 'auto', bottom: 'auto', left: 'auto',
    z_index: 'auto', order: '0',
    justify_content: 'normal', align_items: 'normal',
    align_self: 'auto', justify_self: 'auto',
    grid_template_columns: 'none', grid_template_rows: 'none',
    min_width: '0px', max_width: 'none',
    min_height: '0px', max_height: 'none',
    overflow_x: 'visible', overflow_y: 'visible',
    box_sizing: 'content-box', border_radius: '0px',
    border_top_left_radius: '0px', border_top_right_radius: '0px',
    border_bottom_right_radius: '0px',
    border_bottom_left_radius: '0px',
    background_size: 'auto', background_position: '0% 0%',
    object_fit: 'fill', object_position: '50% 50%'
  }, overrides || {});
}

function componentEntry(descriptor, overrides) {
  overrides = overrides || {};
  var entry = {
    key_id: descriptor.key_id,
    component_id: descriptor.component_id,
    section_id: descriptor.section_id,
    root_index: descriptor.root_index,
    is_root: descriptor.is_root,
    type: descriptor.type,
    tag: descriptor.tag,
    role: descriptor.role,
    selection_reasons: descriptor.selection_reasons,
    expected_selector_evidence: descriptor.selector_evidence,
    selector_evidence: descriptor.selector_evidence,
    anchor: JSON.parse(JSON.stringify(descriptor.anchor)),
    present: true,
    matched_via: 'selector',
    visibility_state: 'visible',
    hidden_by: null,
    measure: measureDefaults(overrides.measure),
    children_positions: overrides.children_positions ||
      { children: [], child_count: 0, truncated_count: 0, cap: 24 },
    text_metrics: overrides.text_metrics || {
      font_size: '16px', line_height: '24px',
      letter_spacing: 'normal', text_align: 'start',
      line_count: 1, line_count_evidence: 'Inferred',
      text_length_class: 'short',
      truncation: { detected: false, mechanism: null,
        text_overflow: 'clip', white_space: 'normal',
        evidence: 'Measured' },
      evidence: 'Measured'
    },
    width_ratio: overrides.width_ratio !== undefined
      ? overrides.width_ratio : 0.5,
    evidence: 'Measured', confidence_level: 'Medium'
  };
  if (overrides.media_measure) {
    entry.media_measure = overrides.media_measure;
  }
  ['present', 'visibility_state', 'hidden_by', 'selector_evidence',
    'anchor', 'identity_status', 'reason'].forEach(function (key) {
    if (overrides[key] !== undefined) entry[key] = overrides[key];
  });
  if (entry.present === false) delete entry.measure;
  return entry;
}

var ROOT_SELECTORS = ['body > header',
  'body > main > section:nth-of-type(1)',
  'body > main > section:nth-of-type(2)',
  'body > main > section:nth-of-type(3)', 'body > footer'];
function rootsLayout(widths, measureByWidth) {
  var layout = {};
  widths.forEach(function (w) {
    layout[w] = [0, 1, 2, 3, 4].map(function (index) {
      return harness.rootEntry(index, Object.assign(
        { width: w },
        (measureByWidth && measureByWidth[w]) || {}),
        ROOT_SELECTORS[index]);
    });
  });
  return layout;
}

async function runPass(bp, layout, opts, runnerOpts) {
  var fake = harness.fakeChromeDebugger();
  var restore = harness.installFakeChrome(fake);
  var runner = harness.scriptedRunner(layout, runnerOpts);
  try {
    var byWidth = await freshResponsive().captureWidths(
      1, runner, bp, null, Object.assign(
        { sleep: harness.instantSleep, settlePollMs: 0 },
        opts || {}));
    return { byWidth: byWidth, fake: fake, runner: runner };
  } finally {
    restore();
  }
}

function extraction(mediaRules, opts) {
  opts = opts || {};
  return {
    status: opts.status || 'captured',
    evidence: 'Source', confidence_level: 'Medium',
    viewport_width: 1280, state: 'top-of-page',
    root_font_size_px: opts.rootFontSizePx !== undefined
      ? opts.rootFontSizePx : 16,
    root_font_size_basis: 'computed font-size of the document ' +
      'element at extraction time',
    sheets_total: opts.sheetsTotal !== undefined
      ? opts.sheetsTotal : 1,
    sheets_accessible: opts.sheetsAccessible !== undefined
      ? opts.sheetsAccessible : 1,
    sheets_inaccessible: opts.sheetsInaccessible || 0,
    inaccessible_sheets: opts.inaccessibleSheets || [],
    media_rules: mediaRules || [],
    conditional_rules: opts.conditionalRules || [],
    import_rules: opts.importRules || [],
    caps: { sheet_cap: 200, rule_scan_cap: 20000,
      media_record_cap: 500, rules_scanned: 10,
      truncated_count: 0 },
    privacy: { declaration_values_read: false,
      stylesheet_urls_fetched: false,
      example_selectors_redacted: true }
  };
}

function mediaRule(query, ruleCount, selectors) {
  return {
    query_text: query, rule_count: ruleCount || 1,
    example_selectors: selectors || ['.example'],
    stylesheet_origin_class: 'same-origin', sheet_index: 0,
    nested_in: [], evidence: 'Source', confidence_level: 'Medium'
  };
}

/* ---------------- E1: key-component selection ---------------- */

test('E1 selection picks documented set, cap truncation recorded', async function () {
  var bp = await loadCapture(buildFabricatedPage())
    .capture.run('capture');
  var selection = responsive.selectKeyComponents(bp);
  assert.equal(selection.cap, 300);
  assert.ok(selection.selected_count <= 300);
  var reasons = {};
  selection.selection.forEach(function (d) {
    d.selection_reasons.forEach(function (r) { reasons[r] = true; });
  });
  ['section-root', 'nav-container', 'hero-heading',
    'grid-container', 'first-row-card', 'form-container',
    'form-field-structure'].forEach(function (reason) {
    assert.ok(reasons[reason], 'selection reason present: ' + reason);
  });
  var stubSelection = responsive.selectKeyComponents(stubBlueprint());
  assert.ok(stubSelection.selection.some(function (d) {
    return d.source === 'hidden-inventory' &&
      d.selection_reasons.indexOf(
        'hidden-nav-or-toggle-candidate') !== -1;
  }), 'hidden toggle candidate selected for appearing observation');
  assert.ok(stubSelection.selection.some(function (d) {
    return d.selection_reasons.indexOf(
      'footer-column-container') !== -1;
  }));
  assert.ok(stubSelection.selection.some(function (d) {
    return d.selection_reasons.indexOf('logo') !== -1;
  }));

  var capped = responsive.selectKeyComponents(stubBlueprint(),
    { cap: 5 });
  assert.equal(capped.selected_count, 5);
  assert.ok(capped.truncated_count > 0);
  assert.match(capped.truncation_note, /cap of 5/);
  assert.match(capped.truncation_note, /never silent/);
  /* Roots survive the cap first. */
  assert.ok(capped.selection.filter(function (d) {
    return d.is_root;
  }).length >= 4);

  /* Default D5 cap is 300 total even with many candidates. */
  var many = stubBlueprint();
  var kids = [];
  for (var i = 0; i < 350; i++) {
    kids.push(comp('cmp-many-' + i, 'h2', 'heading',
      'body > main > section:nth-of-type(1) > h2:nth-of-type(' +
        (i + 1) + ')', { text: 'Heading ' + i }));
  }
  many.pages[0].sections[0].root.children = kids;
  var big = responsive.selectKeyComponents(many);
  assert.equal(big.selected_count, 300);
  assert.ok(big.truncated_count >= 50);
});

/* ---------------- E2: identity anchors ---------------- */

test('E2 reordered/duplicated siblings mismatch, never merge wrong', function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var card0 = descriptorFor(selection, 'cmp-card-0');
  var card1 = descriptorFor(selection, 'cmp-card-1');
  var heading = descriptorFor(selection, 'cmp-h1');
  /* At 375 the first two cards swapped positions: the selector
   * for card-0 now finds an element with card-1 fingerprint. */
  var swapped0 = componentEntry(card0, {
    measure: { font_size: '99px' }
  });
  swapped0.anchor = JSON.parse(JSON.stringify(card1.anchor));
  swapped0.selector_evidence = card0.selector_evidence;
  var duplicated1 = componentEntry(card1, {
    identity_status: 'ambiguous', present: false,
    visibility_state: 'not-detected'
  });
  var goodHeading = componentEntry(heading, {
    measure: { font_size: '32px' }
  });
  var match = responsive.matchKeyComponents(selection, {
    1024: [componentEntry(card0), componentEntry(card1),
      componentEntry(heading)],
    375: [swapped0, duplicated1, goodHeading]
  }, [1024, 375]);
  assert.equal(match.identity_mismatches, 2);
  var matched375 = match.matched_by_width[375];
  assert.deepEqual(matched375.map(function (e) {
    return e.component_id;
  }), ['cmp-h1'], 'only the correctly anchored entry merges');
  var changes = responsive.detectObservedChanges({
    widths: [1024, 375],
    componentsByWidth: match.matched_by_width,
    rootsByWidth: {}, pageGeometryByWidth: {}
  });
  assert.ok(!changes.some(function (c) {
    return c.to_value === '99px';
  }), 'no diff lands on a mismatched node');
  assert.ok(changes.some(function (c) {
    return c.component_id === 'cmp-h1' &&
      c.property === 'font_size';
  }));
  var presence = {};
  match.presence.forEach(function (p) { presence[p.key_id] = p; });
  assert.deepEqual(presence[card0.key_id].mismatch_widths, [375]);
});

test('E2 page-side fingerprint search re-finds reordered element', async function () {
  var page = (function () {
    var a = stub.h('article', { attrs: { 'class': 'card' },
      text: 'Alpha card text here, longer',
      rect: { left: 0, top: 0, width: 300, height: 100 } });
    var b = stub.h('article', { attrs: { 'class': 'card' },
      text: 'Beta',
      rect: { left: 324, top: 0, width: 300, height: 100 } });
    var section = stub.h('section', {}, [b, a]);
    var document = stub.makeDocument([section], {});
    var window = stub.makeWindow(document, { innerWidth: 1280 });
    return { document: document, window: window };
  })();
  var loaded = loadCapture(page);
  var helpers = loaded.helpers;
  /* Fingerprint of Alpha (now second) from the page itself. */
  var alphaEl = page.document.body.children[0].children[1];
  var fingerprint = helpers.fingerprintOfElement(alphaEl);
  var measured = await loaded.capture.run('measure', {
    responsive: true, requested_width: 375,
    key_components: [{
      key_id: 'k-alpha', component_id: 'cmp-alpha',
      section_id: 'sec-1', root_index: 0, is_root: false,
      tag: 'article', type: 'container', role: 'generic',
      selector_evidence:
        'body > section > article:nth-of-type(1)',
      root_selector_evidence: 'body > section',
      selection_reasons: ['first-row-card'],
      anchor: { fingerprint: fingerprint }
    }]
  });
  assert.equal(measured.components[0].matched_via,
    'fingerprint-search');
  assert.equal(measured.components[0].selector_evidence,
    'body > section > article:nth-of-type(2)');
});

/* ---------------- E3: appearing/disappearing ---------------- */

test('E3 nav/toggle visibility changes with mechanisms, no mismatch', async function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var nav = descriptorFor(selection, 'cmp-nav');
  var toggle = selection.selection.filter(function (d) {
    return d.source === 'hidden-inventory';
  })[0];
  function entries(width) {
    var narrow = width <= 768;
    return [
      componentEntry(nav, narrow
        ? { visibility_state: 'display-none', hidden_by: 'self',
            measure: { display: 'none',
              visibility_state: 'display-none', hidden_by: 'self' } }
        : {}),
      componentEntry(toggle, narrow
        ? {}
        : { visibility_state: 'display-none', hidden_by: 'self',
            measure: { display: 'none',
              visibility_state: 'display-none', hidden_by: 'self' } })
    ];
  }
  var widths = [1024, 880, 768, 375];
  var layout = rootsLayout(widths);
  var components = {};
  widths.forEach(function (w) { components[w] = entries(w); });
  await runPass(bp, layout, { ladder: widths },
    { componentsByWidth: components,
      authoredMedia: extraction([]) });
  var rc = bp.responsive_capture;
  assert.equal(rc.component_identity_mismatches, 0);
  var navChange = rc.visibility_changes.filter(function (c) {
    return c.component_id === 'cmp-nav';
  })[0];
  assert.ok(navChange, 'nav visibility change recorded');
  assert.equal(navChange.last_width_before, 880);
  assert.equal(navChange.first_width_after, 768);
  assert.equal(navChange.to_value, 'display-none');
  assert.equal(navChange.hidden_by, 'self');
  var toggleChange = rc.visibility_changes.filter(function (c) {
    return c.key_id === toggle.key_id;
  })[0];
  assert.ok(toggleChange, 'toggle appearing recorded');
  assert.equal(toggleChange.from_value, 'display-none');
  assert.equal(toggleChange.to_value, 'visible');
  var presence = {};
  rc.key_components.presence.forEach(function (p) {
    presence[p.key_id] = p;
  });
  assert.deepEqual(presence[nav.key_id].visible_widths, [1024, 880]);
  assert.deepEqual(presence[nav.key_id].hidden_widths.map(
    function (h) { return h.width; }), [768, 375]);
  /* Removed-from-DOM and zero-size are distinct mechanisms. */
  var removed = responsive.matchKeyComponents(selection, {
    1024: [componentEntry(nav)],
    375: [componentEntry(nav, { present: false,
      visibility_state: 'removed-from-dom' })]
  }, [1024, 375]);
  assert.equal(removed.visibility_changes[0].to_value,
    'removed-from-dom');
  assert.equal(removed.identity_mismatches, 0);
});

/* ---------------- E4: root set stability ---------------- */

test('E4 root disappearing stops diffs at the boundary', async function () {
  var bp = stubBlueprint();
  var widths = [1440, 1366, 1024, 880, 768, 375];
  var layout = rootsLayout(widths, {
    1440: {}, 1366: { padding_top: '30px' },
    1024: { padding_top: '20px' }, 880: { padding_top: '10px' }
  });
  /* Hero root (index 1) disappears at and below 768. */
  [768, 375].forEach(function (w) {
    layout[w] = layout[w].filter(function (e) {
      return e.index !== 1;
    });
  });
  await runPass(bp, layout, { ladder: widths },
    { authoredMedia: extraction([]) });
  var rc = bp.responsive_capture;
  var hero = bp.pages[0].sections[0];
  assert.deepEqual(hero.responsive_identity.absent_widths,
    [768, 375]);
  assert.deepEqual(hero.responsive_identity.held_widths,
    [1440, 1366, 1024, 880]);
  assert.ok(hero.responsive_identity.diff_boundary_widths
    .indexOf(768) !== -1);
  /* Diffs before the boundary exist; no mobile diff crosses it. */
  assert.ok(hero.responsive_variations.laptop);
  assert.ok(!hero.responsive_variations.mobile,
    'no cross-boundary mobile diff emitted');
  var perWidth = {};
  rc.per_width.forEach(function (r) {
    perWidth[r.requested_width] = r;
  });
  assert.equal(perWidth[1440].root_set.count, 5);
  assert.equal(perWidth[375].root_set.count, 4);
  assert.ok(!rc.observed_changes.some(function (c) {
    return c.root_index === 1 && c.first_width_after <= 768 &&
      c.property === 'padding_top';
  }), 'no change record crosses the root identity boundary');
});

/* ---------------- F1: root measure property set ---------------- */

test('F1 expanded measure keeps old fields, adds section 7.2 set', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var measured = await loaded.capture.run('measure', {
    responsive: true, requested_width: 1024
  });
  var measure = measured.roots[1].measure;
  ['width', 'height', 'padding_top', 'margin_left', 'gap',
    'flex_direction', 'font_size', 'line_height', 'text_align',
    'display', 'border_radius'].forEach(function (key) {
    assert.ok(key in measure, 'legacy field kept: ' + key);
  });
  ['x', 'y', 'border_top_left_radius', 'border_bottom_right_radius',
    'min_width', 'max_width', 'min_height', 'max_height',
    'position', 'top', 'overflow_x', 'overflow_y', 'flex_wrap',
    'flex_grow', 'flex_shrink', 'flex_basis', 'row_gap',
    'column_gap', 'grid_template_columns', 'grid_template_rows',
    'justify_content', 'align_items', 'order', 'visibility',
    'visibility_state', 'background_size', 'background_position']
    .forEach(function (key) {
      assert.ok(key in measure, 'new field present: ' + key);
    });
  assert.ok(measured.page_geometry, 'page geometry present');
  assert.ok(measured.root_set, 'root set present');
  assert.equal(measured.roots[0].visibility_state, 'visible');
});

/* ---------------- F2: container layout ---------------- */

test('F2 grid column counts and stacking order with labels', function () {
  function gridEntry(columns, order) {
    var children = [];
    for (var i = 0; i < 6; i++) {
      var col = i % columns;
      var row = Math.floor(i / columns);
      children.push({
        index: order ? order[i] : i, tag: 'article',
        x: col * 324, y: row * 344, width: 300, height: 320,
        order: '0', display: 'block',
        visibility_state: 'visible', evidence: 'Measured'
      });
    }
    return {
      measure: measureDefaults({ width: 948, display: 'grid' }),
      children_positions: { children: children, child_count: 6,
        truncated_count: 0, cap: 24 }
    };
  }
  var three = responsive.deriveContainerLayout(gridEntry(3));
  assert.equal(three.column_count, 3);
  assert.equal(three.row_count, 2);
  assert.equal(three.child_width_pattern, 'equal');
  assert.equal(three.order_changed, false);
  assert.equal(three.evidence, 'Inferred');
  assert.match(three.basis, /measured direct-child positions/);
  var one = responsive.deriveContainerLayout(gridEntry(1));
  assert.equal(one.column_count, 1);
  assert.equal(one.row_count, 6);
  var reordered = responsive.deriveContainerLayout(
    gridEntry(3, [1, 0, 2, 3, 4, 5]));
  assert.equal(reordered.order_changed, true);
  assert.deepEqual(reordered.stacking_order, [1, 0, 2, 3, 4, 5]);
  assert.deepEqual(reordered.dom_order, [0, 1, 2, 3, 4, 5]);

  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var grid = descriptorFor(selection, 'cmp-grid');
  var changes = responsive.detectObservedChanges({
    widths: [1024, 768, 375],
    componentsByWidth: {
      1024: [Object.assign(componentEntry(grid), gridEntry(3))],
      768: [Object.assign(componentEntry(grid), gridEntry(2))],
      375: [Object.assign(componentEntry(grid), gridEntry(1))]
    },
    rootsByWidth: {}, pageGeometryByWidth: {}
  });
  var columnChanges = changes.filter(function (c) {
    return c.property === 'column_count';
  });
  assert.deepEqual(columnChanges.map(function (c) {
    return [c.from_value, c.to_value, c.last_width_before,
      c.first_width_after];
  }), [[3, 2, 1024, 768], [2, 1, 768, 375]]);
  assert.equal(columnChanges[0].evidence, 'Inferred');
});

/* ---------------- F3: typography ---------------- */

test('F3 typography step, rewrap and truncation records', async function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var heading = descriptorFor(selection, 'cmp-h1');
  function headingAt(fontSize, lineCount, truncated) {
    return componentEntry(heading, {
      measure: { font_size: fontSize,
        line_height: fontSize === '48px' ? '56px' : '40px' },
      text_metrics: {
        font_size: fontSize, line_height: '40px',
        letter_spacing: 'normal', text_align: 'start',
        line_count: lineCount, line_count_evidence: 'Inferred',
        text_length_class: 'medium',
        truncation: { detected: truncated,
          mechanism: truncated ? 'ellipsis' : null,
          text_overflow: truncated ? 'ellipsis' : 'clip',
          white_space: truncated ? 'nowrap' : 'normal',
          evidence: 'Measured' },
        evidence: 'Measured'
      }
    });
  }
  var changes = responsive.detectObservedChanges({
    widths: [1024, 768, 375],
    componentsByWidth: {
      1024: [headingAt('48px', 1, false)],
      768: [headingAt('48px', 2, false)],
      375: [headingAt('32px', 3, true)]
    },
    rootsByWidth: {}, pageGeometryByWidth: {}
  });
  var byProperty = {};
  changes.forEach(function (c) {
    byProperty[c.property] = byProperty[c.property] || [];
    byProperty[c.property].push(c);
  });
  assert.equal(byProperty.font_size[0].from_value, '48px');
  assert.equal(byProperty.font_size[0].to_value, '32px');
  assert.equal(byProperty.font_size[0].last_width_before, 768);
  assert.equal(byProperty.line_count.length, 2,
    'rewrap recorded at both steps');
  assert.equal(byProperty.truncation_detected[0].to_value, true);
  assert.ok(!JSON.stringify(changes).includes('We build'),
    'no text content beyond capture rules is read per width');

  /* Page-side text metrics: ellipsis truncation from geometry. */
  var el = stub.h('p', {
    text: 'A very long heading that truncates',
    attrs: {},
    styles: { 'text-overflow': 'ellipsis',
      'white-space': 'nowrap', 'overflow-x': 'hidden',
      'line-height': '24px' },
    rect: { left: 0, top: 0, width: 200, height: 24 },
    props: { scrollWidth: 420, clientWidth: 200,
      scrollHeight: 24, clientHeight: 24 }
  });
  var document = stub.makeDocument(
    [stub.h('section', {}, [el])], {});
  var window = stub.makeWindow(document, { innerWidth: 375 });
  var loaded = loadCapture({ document: document, window: window });
  var measured = await loaded.capture.run('measure', {
    responsive: true, requested_width: 375,
    key_components: [{
      key_id: 'k-p', component_id: 'cmp-p', section_id: 'sec-1',
      tag: 'p', type: 'text', role: 'text',
      selector_evidence: 'body > section > p',
      root_selector_evidence: 'body > section',
      selection_reasons: ['hero-text'],
      anchor: { fingerprint:
        loaded.helpers.fingerprintOfElement(el) }
    }]
  });
  assert.equal(
    measured.components[0].text_metrics.truncation.detected, true);
  assert.equal(
    measured.components[0].text_metrics.truncation.mechanism,
    'ellipsis');
  assert.equal(measured.components[0].text_metrics.line_count, 1);
});

/* ---------------- F4: image/media ---------------- */

test('F4 image size, crop and candidate switch; URL policy', async function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var img = descriptorFor(selection, 'cmp-hero-img');
  function imgAt(width, height, descriptor, fit) {
    return componentEntry(img, {
      measure: { width: width, height: height, object_fit: fit },
      media_measure: {
        kind: 'image', rendered_width: width,
        rendered_height: height,
        aspect_ratio: Math.round(width / height * 100) / 100,
        intrinsic_width: 1200, intrinsic_height: 800,
        object_fit: fit, object_position: '50% 50%',
        current_src: 'http://localhost:8931/images/hero-' +
          descriptor + '.jpg',
        current_src_class: 'same-origin',
        candidate_descriptor: descriptor,
        evidence: 'Measured'
      }
    });
  }
  var changes = responsive.detectObservedChanges({
    widths: [1024, 375],
    componentsByWidth: {
      1024: [imgAt(800, 450, '1200w', 'cover')],
      375: [imgAt(340, 340, '480w', 'cover')]
    },
    rootsByWidth: {}, pageGeometryByWidth: {}
  });
  var candidate = changes.filter(function (c) {
    return c.property === 'candidate_descriptor';
  })[0];
  assert.ok(candidate, 'candidate switch recorded');
  assert.equal(candidate.from_value, '1200w');
  assert.equal(candidate.to_value, '480w');
  assert.equal(candidate.last_width_before, 1024);
  assert.ok(changes.some(function (c) {
    return c.property === 'aspect_ratio';
  }), 'crop-indicating aspect change recorded');

  /* Page side: token-bearing currentSrc is stripped (D5). */
  var imgEl = stub.h('img', {
    attrs: { src: '/images/hero.jpg',
      srcset: '/images/hero-480.jpg 480w, /images/hero-1200.jpg 1200w' },
    rect: { left: 0, top: 0, width: 340, height: 200 },
    currentSrc: 'http://localhost:8931/images/hero-480.jpg' +
      '?token=SECRET_MARKER_123&width=480',
    props: { naturalWidth: 1200, naturalHeight: 800 }
  });
  var document = stub.makeDocument(
    [stub.h('section', {}, [imgEl])], {});
  var window = stub.makeWindow(document, { innerWidth: 375 });
  var loaded = loadCapture({ document: document, window: window });
  var measured = await loaded.capture.run('measure', {
    responsive: true, requested_width: 375,
    key_components: [{
      key_id: 'k-img', component_id: 'cmp-img', section_id: 'sec-1',
      tag: 'img', type: 'image', role: 'image',
      selector_evidence: 'body > section > img',
      root_selector_evidence: 'body > section',
      selection_reasons: ['hero-image'],
      anchor: { fingerprint:
        loaded.helpers.fingerprintOfElement(imgEl) }
    }]
  });
  var media = measured.components[0].media_measure;
  assert.ok(media, 'media measure present');
  assert.ok(!JSON.stringify(media).includes('SECRET_MARKER_123'),
    'token never reaches the record');
  assert.ok(media.current_src.includes('width=480'),
    'ordinary design parameter kept');
  assert.equal(media.current_src_class, 'same-origin');
});

/* ---------------- F5: page geometry ---------------- */

test('F5 overflow records at right widths, clean widths explicit', async function () {
  var bp = stubBlueprint();
  var widths = [1024, 768, 375];
  function geometry(width, overflow) {
    return {
      inner_width: width, inner_height: 800,
      document_width: width + overflow,
      document_height: 2000,
      horizontal_overflow: {
        present: overflow > 1, amount_px: overflow,
        evidence: 'Measured', confidence_level: 'Medium',
        note: overflow > 1
          ? 'Horizontal overflow observed at this test width; ' +
            'no element is blamed without evidence.'
          : 'No horizontal overflow observed at this test width.'
      },
      content_max_width: width, gutters: { left: 0, right: 0 },
      header_height: width <= 768 ? 56 : 72,
      header_height_evidence: 'Measured',
      sticky_fixed: [{ selector_evidence: 'body > header',
        tag: 'header', position: 'sticky', top: '0px',
        evidence: 'Measured' }],
      evidence: 'Measured', confidence_level: 'Medium'
    };
  }
  await runPass(bp, rootsLayout(widths), { ladder: widths }, {
    pageGeometryByWidth: {
      1024: geometry(1024, 0), 768: geometry(768, 0),
      375: geometry(375, 42)
    },
    authoredMedia: extraction([])
  });
  var rc = bp.responsive_capture;
  var perWidth = {};
  rc.per_width.forEach(function (r) {
    perWidth[r.requested_width] = r;
  });
  assert.equal(perWidth[1024].page_geometry
    .horizontal_overflow.present, false);
  assert.match(perWidth[1024].page_geometry
    .horizontal_overflow.note, /No horizontal overflow/);
  assert.equal(perWidth[375].page_geometry
    .horizontal_overflow.amount_px, 42);
  var overflowChange = rc.observed_changes.filter(function (c) {
    return c.property === 'horizontal_overflow_present';
  })[0];
  assert.ok(overflowChange);
  assert.equal(overflowChange.last_width_before, 768);
  assert.equal(overflowChange.first_width_after, 375);
  assert.ok(rc.observed_changes.some(function (c) {
    return c.property === 'header_height' &&
      c.from_value === 72 && c.to_value === 56;
  }));
});

/* ---------------- F6: caps and size honesty ---------------- */

test('F6 caps truncate with counts; size measured from real run', async function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var heading = descriptorFor(selection, 'cmp-h1');
  var fatMeasure = measureDefaults();
  for (var i = 0; i < 40; i++) fatMeasure['extra_' + i] = 'x';
  var manyChildren = { children: [], child_count: 40,
    truncated_count: 0, cap: 24 };
  for (var c = 0; c < 40; c++) {
    manyChildren.children.push({ index: c, tag: 'div', x: 0,
      y: c * 10, width: 100, height: 10, order: '0',
      display: 'block', visibility_state: 'visible',
      evidence: 'Measured' });
  }
  var widths = [1024, 375];
  var components = {};
  widths.forEach(function (w) {
    components[w] = [componentEntry(heading, {
      measure: fatMeasure, children_positions: manyChildren
    })];
  });
  await runPass(bp, rootsLayout(widths), { ladder: widths },
    { componentsByWidth: components,
      authoredMedia: extraction([]) });
  var caps = bp.responsive_capture.measurement_caps;
  assert.ok(caps.truncated_properties > 0,
    'property cap truncation counted');
  assert.ok(caps.truncated_children_positions > 0,
    'children-position cap truncation counted');
  assert.equal(caps.caps.key_components_total, 300);
  assert.ok(caps.responsive_capture_bytes > 1000,
    'serialized size measured, not estimated: ' +
      caps.responsive_capture_bytes);
  var stored = bp.responsive_capture.key_components
    .by_width[1024][0];
  assert.ok(Object.keys(stored.measure).length <= 64);
  assert.ok(stored.children_positions.children.length <= 24);
});

/* ---------------- G1: stylesheet extraction ---------------- */

test('G1 same-origin media rules read; inaccessible counted ND', async function () {
  var inaccessible = {};
  Object.defineProperty(inaccessible, 'cssRules', {
    get: function () {
      throw new Error('Blocked a frame with origin');
    }
  });
  inaccessible.href = 'https://cdn.example.com/site.css?token=SECRET';
  inaccessible.media = { mediaText: '' };
  var secretRule = {
    type: 4, media: { mediaText: '(max-width: 700px)' },
    cssRules: [{
      selectorText: '.card[data-token="SECRET_MARKER_9"]',
      type: 1
    }]
  };
  /* Declaration access would throw: extraction must not read it. */
  Object.defineProperty(secretRule.cssRules[0], 'style', {
    get: function () { throw new Error('declaration read!'); }
  });
  Object.defineProperty(secretRule.cssRules[0], 'cssText', {
    get: function () { throw new Error('cssText read!'); }
  });
  var document = stub.makeDocument(
    [stub.h('section', {}, [])], {
      styleSheets: [
        { href: null, media: { mediaText: '' }, cssRules: [
          { type: 4, media: { mediaText: '(max-width: 900px)' },
            cssRules: [
              { selectorText: '.main-nav', type: 1 },
              { selectorText: '.menu-toggle', type: 1 }] },
          { type: 12, conditionText: '(display: grid)',
            cssRules: [{ selectorText: '.card-grid', type: 1 }] },
          { type: 0, containerName: 'sidebar',
            conditionText: '(min-width: 600px)',
            cssRules: [{ selectorText: '.card', type: 1 }] },
          secretRule
        ] },
        inaccessible
      ]
    });
  var window = stub.makeWindow(document, { innerWidth: 1280 });
  var loaded = loadCapture({ document: document, window: window });
  var result = await loaded.capture.run(
    'responsive-authored-media', {});
  assert.equal(result.status, 'partial');
  assert.equal(result.sheets_accessible, 1);
  assert.equal(result.sheets_inaccessible, 1);
  assert.equal(result.inaccessible_sheets[0].evidence,
    'Not Detected');
  assert.ok(!JSON.stringify(result).includes('SECRET'),
    'no secret string in extraction');
  var queries = result.media_rules.map(function (r) {
    return r.query_text;
  });
  assert.ok(queries.indexOf('(max-width: 900px)') !== -1);
  assert.ok(queries.indexOf('(max-width: 700px)') !== -1);
  var navRule = result.media_rules.filter(function (r) {
    return r.query_text === '(max-width: 900px)';
  })[0];
  assert.equal(navRule.rule_count, 2);
  assert.deepEqual(navRule.example_selectors,
    ['.main-nav', '.menu-toggle']);
  assert.equal(navRule.stylesheet_origin_class,
    'inline-or-style-element');
  var kinds = result.conditional_rules.map(function (r) {
    return r.kind;
  });
  assert.ok(kinds.indexOf('supports') !== -1);
  assert.ok(kinds.indexOf('container') !== -1);
  assert.equal(result.root_font_size_px, 16);
  assert.equal(result.privacy.declaration_values_read, false);
  assert.equal(result.privacy.stylesheet_urls_fetched, false);
});

/* ---------------- G2: media query parsing ---------------- */

test('G2 parser covers width forms, units and non-width conditions', function () {
  function thresholds(query, rootFont) {
    return responsive.parseMediaQuery(query,
      { rootFontSizePx: rootFont === undefined ? 16 : rootFont })
      .width_thresholds;
  }
  assert.deepEqual(thresholds('(max-width: 900px)').map(
    function (t) { return [t.direction, t.value_px]; }),
    [['max-width', 900]]);
  assert.deepEqual(thresholds(
    'screen and (min-width: 560px)').map(function (t) {
      return [t.direction, t.value_px, t.media_type];
    }), [['min-width', 560, 'screen']]);
  assert.deepEqual(thresholds('(width >= 900px)').map(
    function (t) { return [t.direction, t.value_px, t.exclusive]; }),
    [['min-width', 900, false]]);
  assert.deepEqual(thresholds('(width < 900px)').map(
    function (t) { return [t.direction, t.value_px, t.exclusive]; }),
    [['max-width', 900, true]]);
  assert.deepEqual(thresholds(
    '(600px <= width <= 900px)').map(function (t) {
      return [t.direction, t.value_px];
    }), [['min-width', 600], ['max-width', 900]]);
  assert.deepEqual(thresholds('(900px > width)').map(
    function (t) { return [t.direction, t.value_px, t.exclusive]; }),
    [['max-width', 900, true]]);
  var em = thresholds('(max-width: 56.25em)', 16)[0];
  assert.equal(em.value_px, 900);
  assert.equal(em.conversion.root_font_size_px, 16);
  assert.match(em.conversion.basis, /document element/);
  var remAssumed = responsive.parseMediaQuery(
    '(min-width: 40rem)', {}).width_thresholds[0];
  assert.equal(remAssumed.value_px, 640);
  assert.match(remAssumed.conversion.basis, /assumed 16px/);
  var combined = responsive.parseMediaQuery(
    'not screen and (max-width: 900px), print and ' +
    '(max-width: 700px) and (orientation: portrait)',
    { rootFontSizePx: 16 });
  assert.equal(combined.alternatives.length, 2);
  assert.equal(combined.alternatives[0].logic, 'not');
  assert.equal(combined.width_thresholds.length, 2);
  assert.equal(combined.width_thresholds[1].media_type, 'print');
  ['(orientation: landscape)', '(hover: hover)',
    '(pointer: coarse)', '(prefers-reduced-motion: reduce)',
    '(min-resolution: 2dppx)'].forEach(function (query) {
    var parsed = responsive.parseMediaQuery(query,
      { rootFontSizePx: 16 });
    assert.equal(parsed.width_thresholds.length, 0,
      query + ' never produces a width threshold');
    assert.equal(
      parsed.alternatives[0].non_width_conditions.length, 1);
  });
  var container = responsive.buildAuthoredBreakpoints(
    extraction([], { conditionalRules: [{
      kind: 'container', condition_text: '(min-width: 600px)',
      container_name: 'sidebar', rule_count: 2,
      stylesheet_origin_class: 'same-origin',
      evidence: 'Source', confidence_level: 'Medium'
    }, {
      kind: 'supports', condition_text: '(display: grid)',
      container_name: null, rule_count: 1,
      stylesheet_origin_class: 'same-origin',
      evidence: 'Source', confidence_level: 'Medium'
    }] }), stubBlueprint());
  assert.equal(container.authored_breakpoints.length, 0,
    'container/supports never become viewport breakpoints');
  assert.equal(container.conditional_records.length, 2);
  assert.equal(container.conditional_records[0]
    .parsed_width_features[0].scope, 'container-width');
});

/* ---------------- G3: dedupe and ranking ---------------- */

test('G3 repeated thresholds dedupe; print ranked last labelled', function () {
  var built = responsive.buildAuthoredBreakpoints(extraction([
    mediaRule('(max-width: 900px)', 5, ['.main-nav']),
    mediaRule('screen and (max-width: 900px)', 3, ['.menu-toggle']),
    mediaRule('(max-width: 700px)', 2, ['.card-grid']),
    mediaRule('print and (max-width: 700px)', 20, ['.print-only']),
    mediaRule('(prefers-reduced-motion: reduce)', 4, ['*'])
  ]), stubBlueprint());
  var records = built.authored_breakpoints;
  assert.equal(records.length, 3, 'duplicates collapsed');
  var nav = records.filter(function (r) {
    return r.value_px === 900;
  })[0];
  assert.equal(nav.rule_count, 8);
  assert.equal(nav.occurrence_count, 2);
  assert.deepEqual(nav.example_selectors,
    ['.main-nav', '.menu-toggle']);
  var print = records[records.length - 1];
  assert.equal(print.print_only, true);
  assert.equal(print.media_type, 'print');
  assert.equal(print.rank, records.length,
    'stray print query ranked last despite rule count');
  assert.match(print.ranking.basis, /print-only/);
  assert.ok(built.conditional_records.some(function (r) {
    return r.feature === 'prefers-reduced-motion';
  }));
  records.forEach(function (r) {
    assert.equal(r.evidence, 'Source');
    assert.equal(r.confirmation_status, 'authored-unverified');
  });
});

/* ---------------- G4: hifi evidence folded in ---------------- */

test('G4 hifi media merges without duplicates; no-hifi labelled', async function () {
  var bp = stubBlueprint();
  var heading = bp.pages[0].sections[0].root.children[0];
  heading.hifi = { matched_rules: [{
    selector: 'h1', matched_selectors: ['h1'],
    media_queries: ['(max-width: 900px)'],
    declarations: { 'font-size': '32px' }
  }] };
  bp.hifi_capture = { status: 'captured' };
  var widths = [1024, 375];
  await runPass(bp, rootsLayout(widths), { ladder: widths }, {
    authoredMedia: extraction([
      mediaRule('(max-width: 900px)', 4, ['.main-nav'])])
  });
  var rc = bp.responsive_capture;
  assert.equal(rc.authored_breakpoints.length, 1,
    'hifi and stylesheet evidence dedupe into one record');
  var record = rc.authored_breakpoints[0];
  assert.ok(record.sources.indexOf('stylesheet-extraction') !== -1);
  assert.ok(record.sources.indexOf('hifi-matched-rules') !== -1);
  assert.deepEqual(record.component_refs,
    [{ component_id: 'cmp-h1', section_id: 'sec-1' }]);
  assert.match(rc.authored_media.evidence_scope,
    /high-fidelity/);

  var bp2 = stubBlueprint();
  await runPass(bp2, rootsLayout(widths), { ladder: widths },
    { authoredMedia: extraction([
        mediaRule('(max-width: 900px)', 4, ['.main-nav'])]) });
  assert.match(bp2.responsive_capture.authored_media
    .evidence_scope, /high-fidelity pass did not run/);
  assert.equal(bp2.responsive_capture.status, 'complete',
    'absence of hifi never blocks standard responsive capture');
});

/* ---------------- G5: extraction privacy/safety ---------------- */

test('G5 no fetch in extraction path; token rule contributes nothing', async function () {
  var captureSource = fs.readFileSync(
    path.join(ROOT, 'extension', 'content', 'capture.js'), 'utf8');
  var extractionSource = captureSource.slice(
    captureSource.indexOf('function extractAuthoredMedia'),
    captureSource.indexOf('function measureSections'));
  assert.ok(!/\bfetch\s*\(/.test(extractionSource),
    'no fetch in the extraction path');
  assert.ok(!/XMLHttpRequest/.test(extractionSource));
  var responsiveSource = fs.readFileSync(
    path.join(ROOT, 'extension', 'responsive.js'), 'utf8');
  assert.ok(!/\bfetch\s*\(/.test(responsiveSource),
    'responsive pass makes no network call');
  assert.ok(!/\.click\s*\(/.test(responsiveSource),
    'no synthetic clicks (D3)');
  assert.ok(!/dispatchEvent/.test(responsiveSource));

  var bp = stubBlueprint();
  var widths = [1024, 375];
  await runPass(bp, rootsLayout(widths), { ladder: widths }, {
    authoredMedia: extraction([
      mediaRule('(max-width: 900px)', 2,
        ['.x[style*="url(https://e.example/a?token=SECRET_7)"]',
         '.y[data-session="SECRET_8"]']),
      mediaRule('(max-width: 700px)', 1, ['.card'])
    ])
  });
  var serialized = JSON.stringify(bp);
  assert.ok(!serialized.includes('SECRET_7'));
  assert.ok(!serialized.includes('SECRET_8'));
  assert.ok(serialized.includes('[redacted]'));
});

/* ---------------- H1/H2: ranges and confirmation ---------------- */

test('H1 change between 880 and 768 reports exactly that bound', function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var grid = descriptorFor(selection, 'cmp-grid');
  var changes = responsive.detectObservedChanges({
    widths: [1024, 880, 768, 600],
    componentsByWidth: {
      1024: [componentEntry(grid, {
        measure: { flex_direction: 'row' } })],
      880: [componentEntry(grid, {
        measure: { flex_direction: 'row' } })],
      768: [componentEntry(grid, {
        measure: { flex_direction: 'column' } })],
      600: [componentEntry(grid, {
        measure: { flex_direction: 'column' } })]
    },
    rootsByWidth: {}, pageGeometryByWidth: {}
  });
  assert.equal(changes.length, 1);
  assert.equal(changes[0].last_width_before, 880);
  assert.equal(changes[0].first_width_after, 768);
  assert.ok(!('exact_value' in changes[0]),
    'no exact-value field is populated from samples');
  var ranges = responsive.computeChangeRanges(changes);
  assert.deepEqual(ranges.map(function (r) {
    return [r.last_width_before, r.first_width_after];
  }), [[880, 768]]);
  var built = responsive.buildThresholds([], changes, {
    extractionIncomplete: false, inaccessibleStylesheets: 0
  });
  assert.equal(built.thresholds[0].status, 'bounded');
  assert.equal(built.thresholds[0].exact_value, null);
  assert.deepEqual(built.thresholds[0].range,
    { last_width_before: 880, first_width_after: 768 });
});

test('H2 authored 900 confirms; unobserved stays unverified', async function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var nav = descriptorFor(selection, 'cmp-nav');
  var widths = [1024, 880, 768, 375];
  var components = {};
  widths.forEach(function (w) {
    components[w] = [componentEntry(nav, w <= 880
      ? { visibility_state: 'display-none', hidden_by: 'self',
          measure: { display: 'none',
            visibility_state: 'display-none', hidden_by: 'self' } }
      : {})];
  });
  await runPass(bp, rootsLayout(widths), { ladder: widths, refinementProbes: false }, {
    componentsByWidth: components,
    authoredMedia: extraction([
      mediaRule('(max-width: 900px)', 6, ['.main-nav']),
      mediaRule('(max-width: 520px)', 2, ['.footer-col'])
    ]),
    /* Decline probes here: ladder evidence alone must confirm. */
  });
  var rc = bp.responsive_capture;
  var confirmed = rc.authored_breakpoints.filter(function (r) {
    return r.value_px === 900;
  })[0];
  assert.equal(confirmed.confirmation_status, 'confirmed');
  assert.equal(confirmed.evidence, 'Source');
  var threshold = rc.thresholds.filter(function (t) {
    return t.status === 'confirmed';
  })[0];
  assert.equal(threshold.exact_value, 900);
  assert.equal(threshold.evidence, 'Source');
  assert.equal(threshold.behaviour_evidence, 'Measured');
  assert.ok(['High', 'Medium'].indexOf(
    threshold.confidence_level) !== -1);
  var unverified = rc.authored_breakpoints.filter(function (r) {
    return r.value_px === 520;
  })[0];
  assert.ok(unverified, 'unverified authored record not deleted');
  assert.equal(unverified.confirmation_status,
    'authored-unverified');
  assert.ok(rc.breakpoint_summary.authored_unverified.some(
    function (r) { return r.value_px === 520; }));
});

/* ---------------- H3: refinement probes ---------------- */

test('H3 probe plan: authored first, strict cap 12, skips recorded', function () {
  var authored = [];
  for (var i = 0; i < 10; i++) {
    authored.push({
      id: 'ab-' + (i + 1), value_px: 1500 - i * 100,
      direction: 'max-width', media_type: 'all',
      print_only: false, rank: i + 1, rule_count: 10 - i
    });
  }
  var plan = responsive.planRefinementProbes(authored,
    [1440, 1024, 768, 375], {});
  assert.equal(plan.cap, 12);
  assert.ok(plan.probes.length <= 12, 'probe count never exceeds cap');
  assert.equal(plan.probes.length, 12);
  assert.ok(plan.skipped.length > 0);
  assert.ok(plan.skipped.every(function (s) {
    return /cap of 12/.test(s.reason);
  }));
  /* Highest-ranked authored threshold probed first. */
  assert.deepEqual(plan.probes.slice(0, 2).map(function (p) {
    return p.width;
  }), [1501, 1500]);
  var already = responsive.planRefinementProbes([{
    id: 'ab-x', value_px: 1024, direction: 'max-width',
    media_type: 'all', print_only: false, rank: 1
  }], [1024, 768], {});
  assert.deepEqual(already.probes.map(function (p) {
    return p.width;
  }), [1025]);
  assert.equal(already.already_tested[0].width, 1024);
});

test('H3 probes measure either side and confirm with High', async function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var nav = descriptorFor(selection, 'cmp-nav');
  var widths = [1024, 768, 375];
  var layout = rootsLayout(widths.concat([901, 900]));
  function navAt(width) {
    return [componentEntry(nav, width <= 900
      ? { visibility_state: 'display-none', hidden_by: 'self',
          measure: { display: 'none',
            visibility_state: 'display-none', hidden_by: 'self' } }
      : {})];
  }
  var result = await runPass(bp, layout, { ladder: widths }, {
    componentsByWidth: function (width) { return navAt(width); },
    authoredMedia: extraction([
      mediaRule('(max-width: 900px)', 6, ['.main-nav'])])
  });
  var rc = bp.responsive_capture;
  assert.deepEqual(rc.probe_tested_widths, [901, 900]);
  assert.deepEqual(rc.tested_widths, widths,
    'ladder contract unchanged by probes');
  assert.equal(rc.refinement.status, 'complete');
  assert.equal(rc.refinement.probe_count, 2);
  assert.ok(rc.refinement.probe_count <= rc.refinement.cap);
  var probeRec = rc.per_width.filter(function (r) {
    return r.kind === 'refinement-probe';
  });
  assert.equal(probeRec.length, 2);
  assert.ok(probeRec.every(function (r) {
    return r.status === 'measured' && r.scroll_state &&
      r.settle && r.viewport.width === r.requested_width;
  }), 'probes carry the same conditions record as ladder widths');
  var threshold = rc.thresholds.filter(function (t) {
    return t.status === 'confirmed';
  })[0];
  assert.equal(threshold.exact_value, 900);
  assert.equal(threshold.confidence_level, 'High');
  assert.deepEqual(threshold.range,
    { last_width_before: 901, first_width_after: 900 });
  assert.ok(result.fake.calls.some(function (c) {
    return c.method === 'Emulation.clearDeviceMetricsOverride';
  }), 'emulation restored after probes');
  assert.ok(result.fake.calls.some(function (c) {
    return c.method === 'detach';
  }), 'debugger detached after probes');
  assert.ok(bp.viewports.some(function (vp) {
    return vp.kind === 'responsive-probe-width' &&
      vp.requested_width === 901;
  }));
  assert.deepEqual(validate(schema.properties.responsive_capture, bp.responsive_capture, schema), [],
    'probe Blueprint validates against the schema');
});

test('H3 declining probes leaves H1/H2 fully functional', async function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var nav = descriptorFor(selection, 'cmp-nav');
  var widths = [1024, 880, 375];
  var components = {};
  widths.forEach(function (w) {
    components[w] = [componentEntry(nav, w <= 880
      ? { visibility_state: 'display-none', hidden_by: 'self',
          measure: { display: 'none',
            visibility_state: 'display-none', hidden_by: 'self' } }
      : {})];
  });
  await runPass(bp, rootsLayout(widths),
    { ladder: widths, refinementProbes: false },
    { componentsByWidth: components,
      authoredMedia: extraction([
        mediaRule('(max-width: 900px)', 6, ['.main-nav'])]) });
  var rc = bp.responsive_capture;
  assert.deepEqual(rc.probe_tested_widths, []);
  assert.equal(rc.authored_breakpoints[0].confirmation_status,
    'confirmed', 'ladder either-side evidence still confirms');
  assert.equal(rc.thresholds[0].status, 'confirmed');
});

test('H3 bisect probe narrows a wide structural bound', async function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var grid = descriptorFor(selection, 'cmp-grid');
  var widths = [1440, 375];
  var layout = rootsLayout([1440, 375, 908]);
  function gridAt(width) {
    return [componentEntry(grid, {
      measure: { flex_direction: width <= 900 ? 'column' : 'row' }
    })];
  }
  await runPass(bp, layout, { ladder: widths, bisectWideRanges: true }, {
    componentsByWidth: function (width) { return gridAt(width); },
    authoredMedia: extraction([])
  });
  var rc = bp.responsive_capture;
  assert.deepEqual(rc.probe_tested_widths, [908],
    'midpoint bisection probe measured');
  assert.equal(rc.refinement.probes[0].purpose,
    'bisect-bounded-range');
  var bounded = rc.thresholds.filter(function (t) {
    return t.status === 'bounded';
  });
  assert.ok(bounded.some(function (t) {
    return t.range.last_width_before === 908 &&
      t.range.first_width_after === 375;
  }), 'bound narrowed by the probe, still no exact value');
  assert.ok(bounded.every(function (t) {
    return t.exact_value === null;
  }));
});

/* ---------------- H4: inferred thresholds ---------------- */

test('H4 cross-origin cluster infers bounded, never Source exact', async function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var nav = descriptorFor(selection, 'cmp-nav');
  var grid = descriptorFor(selection, 'cmp-grid');
  var widths = [1024, 768, 375];
  var components = {};
  widths.forEach(function (w) {
    var narrow = w <= 768;
    components[w] = [
      componentEntry(nav, narrow
        ? { visibility_state: 'display-none', hidden_by: 'self',
            measure: { display: 'none',
              visibility_state: 'display-none',
              hidden_by: 'self' } }
        : {}),
      componentEntry(grid, {
        measure: { flex_direction: narrow ? 'column' : 'row' }
      })
    ];
  });
  await runPass(bp, rootsLayout(widths),
    { ladder: widths, refinementProbes: false }, {
      componentsByWidth: components,
      authoredMedia: extraction([], {
        status: 'partial', sheetsTotal: 2, sheetsAccessible: 0,
        sheetsInaccessible: 2,
        inaccessibleSheets: [{
          origin_class: 'cross-origin',
          href: 'https://cdn.example.com/site.css',
          evidence: 'Not Detected',
          confidence_level: 'Not Detected',
          reason: 'cross-origin cssRules access refused'
        }]
      })
    });
  var rc = bp.responsive_capture;
  var inferred = rc.thresholds.filter(function (t) {
    return t.status === 'inferred';
  });
  assert.equal(inferred.length, 1);
  assert.equal(inferred[0].exact_value, null);
  assert.equal(inferred[0].evidence, 'Inferred');
  assert.deepEqual(inferred[0].range,
    { last_width_before: 1024, first_width_after: 768 });
  assert.match(inferred[0].derivation, /inaccessible/);
  assert.ok(!rc.authored_breakpoints.length,
    'inferred value never written into an authored field');
  assert.equal(rc.breakpoint_summary.inferred_thresholds.length, 1);
  assert.deepEqual(validate(schema.properties.responsive_capture, bp.responsive_capture, schema), []);
  var corrupted = JSON.parse(JSON.stringify(bp));
  corrupted.responsive_capture.thresholds[0].evidence = 'Source';
  assert.ok(validate(schema.properties.responsive_capture, corrupted.responsive_capture, schema).length > 0,
    'schema rejects an Inferred value in a Source field');
});

/* ---------------- H5: breakpoint summary ---------------- */

test('H5 summary contains all four classes, empty explicit', async function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var nav = descriptorFor(selection, 'cmp-nav');
  var grid = descriptorFor(selection, 'cmp-grid');
  var widths = [1024, 880, 768, 375];
  var components = {};
  widths.forEach(function (w) {
    components[w] = [
      componentEntry(nav, w <= 880
        ? { visibility_state: 'display-none', hidden_by: 'self',
            measure: { display: 'none',
              visibility_state: 'display-none',
              hidden_by: 'self' } }
        : {}),
      componentEntry(grid, {
        measure: { flex_direction: w <= 768 ? 'column' : 'row' }
      })
    ];
  });
  await runPass(bp, rootsLayout(widths),
    { ladder: widths, refinementProbes: false }, {
      componentsByWidth: components,
      authoredMedia: extraction([
        mediaRule('(max-width: 900px)', 6, ['.main-nav']),
        mediaRule('(max-width: 520px)', 1, ['.footer-col']),
        mediaRule('print and (max-width: 700px)', 3, ['.x'])
      ], { status: 'partial', sheetsInaccessible: 1,
        sheetsTotal: 2 })
    });
  var summary = bp.responsive_capture.breakpoint_summary;
  assert.equal(summary.counts.authored_confirmed, 1);
  assert.ok(summary.counts.authored_unverified >= 2);
  assert.ok(summary.observed_ranges_without_authored_match
    .some(function (r) {
      return r.last_width_before === 880 &&
        r.first_width_after === 768;
    }), 'unmatched observed range listed');
  assert.ok(Array.isArray(summary.inferred_thresholds));
  assert.equal(summary.not_detected_scope
    .inaccessible_stylesheets, 1);
  assert.ok(summary.not_detected_scope.states_not_captured
    .length > 0);
  ['authored_confirmed', 'authored_unverified',
    'observed_ranges_without_authored_match',
    'inferred_thresholds', 'not_detected_scope', 'counts']
    .forEach(function (key) {
      assert.ok(key in summary, 'summary class present: ' + key);
    });
  assert.deepEqual(validate(schema.properties.responsive_capture, bp.responsive_capture, schema), []);

  /* Empty classes are explicit on a clean fluid run. */
  var bp2 = stubBlueprint();
  await runPass(bp2, rootsLayout([1024, 375]),
    { ladder: [1024, 375] },
    { authoredMedia: extraction([]) });
  var clean = bp2.responsive_capture.breakpoint_summary;
  assert.deepEqual(clean.authored_confirmed, []);
  assert.deepEqual(clean.authored_unverified, []);
  assert.deepEqual(clean.inferred_thresholds, []);
  assert.equal(clean.counts.authored_confirmed, 0);
});

/* -------- change detection tolerance / fluid (I-ready) -------- */

test('change tolerance filters noise; fluid scaling marked', function () {
  var bp = stubBlueprint();
  var selection = responsive.selectKeyComponents(bp);
  var heading = descriptorFor(selection, 'cmp-h1');
  function at(fontSize, padding) {
    return [componentEntry(heading, {
      measure: { font_size: fontSize, padding_top: padding }
    })];
  }
  var noisy = responsive.detectObservedChanges({
    widths: [1024, 768],
    componentsByWidth: {
      1024: at('48px', '40px'),
      768: at('48.4px', '40.6px')
    },
    rootsByWidth: {}, pageGeometryByWidth: {}
  });
  assert.equal(noisy.length, 0,
    'sub-tolerance differences emit nothing');
  var fluid = responsive.detectObservedChanges({
    widths: [1440, 1200, 1024, 880, 768],
    componentsByWidth: {
      1440: at('56px', '40px'), 1200: at('50px', '40px'),
      1024: at('44px', '40px'), 880: at('38px', '40px'),
      768: at('34px', '40px')
    },
    rootsByWidth: {}, pageGeometryByWidth: {}
  });
  assert.ok(fluid.length >= 4);
  assert.ok(fluid.every(function (c) { return c.fluid_candidate; }));
  assert.equal(responsive.computeChangeRanges(fluid).length, 0,
    'fluid changes never cluster into a threshold range');
});

/* -------- integration: full pass, schema, confidence -------- */

test('full E-H pass validates, counts recomputable, honest labels', async function () {
  var bp = await loadCapture(buildFabricatedPage())
    .capture.run('capture');
  var widths = [1440, 1024, 880, 768, 375];
  var layout = {};
  widths.concat([901, 900]).forEach(function (w) {
    layout[w] = [0, 1, 2, 3, 4].map(function (index) {
      return harness.rootEntry(index, {
        width: w,
        flex_direction: w <= 768 ? 'column' : 'row',
        font_size: w <= 768 ? '14px' : '16px'
      }, ['body > header',
        'body > main > section:nth-of-type(1)',
        'body > main > section:nth-of-type(2)',
        'body > main > section:nth-of-type(3)',
        'body > footer'][index]);
    });
  });
  var navDescriptor = responsive.selectKeyComponents(bp)
    .selection.filter(function (d) {
      return d.tag === 'nav';
    })[0];
  await runPass(bp, layout, { ladder: widths }, {
    componentsByWidth: function (width) {
      return [componentEntry(navDescriptor, width <= 900
        ? { visibility_state: 'display-none', hidden_by: 'self',
            measure: { display: 'none',
              visibility_state: 'display-none', hidden_by: 'self' } }
        : {})];
    },
    authoredMedia: extraction([
      mediaRule('(max-width: 900px)', 6, ['.main-nav']),
      mediaRule('(max-width: 700px)', 3, ['.card-grid'])
    ])
  });
  var rc = bp.responsive_capture;
  assert.equal(rc.status, 'complete');
  assert.ok(rc.key_components.selected_count > 5);
  assert.ok(rc.key_components.selected_count <= 300);
  assert.deepEqual(rc.probe_tested_widths, [901, 900, 701, 700]);
  assert.ok(rc.observed_changes.length > 0);
  assert.ok(rc.thresholds.some(function (t) {
    return t.status === 'confirmed' && t.exact_value === 900;
  }));
  assert.ok(rc.thresholds.every(function (t) {
    return t.status === 'confirmed' || t.exact_value === null;
  }), 'exact values only on confirmed authored thresholds');
  assert.deepEqual(validate(schema.properties.responsive_capture, bp.responsive_capture, schema), [],
    'full E-H Blueprint validates');
  /* B3 counting stays recomputable without double counting. */
  var records = rc.per_width.concat(rc.authored_breakpoints,
    rc.observed_changes, rc.thresholds, rc.elementor_mappings,
    rc.screenshot_refs, rc.nav_modes, rc.open_states.captures,
    Object.keys(rc.analysis_status).map(function (k) {
      return rc.analysis_status[k];
    }));
  assert.equal(bp.confidence_summary.responsive.record_count,
    records.length);
  assert.match(bp.confidence_summary.responsive.counting_method,
    /not counted again/);
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('authored thresholds') &&
      l.includes('open states:');
  }), 'limitation names open-state evidence honestly');
  assert.ok(!bp.limitations.some(function (l) {
    return l.includes('Not Detected until Phase 2 Groups G-L');
  }), 'stale A-D limitation replaced');
  var manifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version_name, '0.0.02');
});

test('attach failure keeps authored Source, widths Not Detected', async function () {
  var bp = stubBlueprint();
  var fake = harness.fakeChromeDebugger({
    attachError: new Error('DevTools is already attached')
  });
  var restore = harness.installFakeChrome(fake);
  var runner = harness.scriptedRunner({}, {
    authoredMedia: extraction([
      mediaRule('(max-width: 900px)', 6, ['.main-nav'])])
  });
  try {
    await assert.rejects(
      freshResponsive().captureWidths(1, runner, bp, null,
        { sleep: harness.instantSleep, ladder: [1024, 375] }),
      /DevTools/);
  } finally { restore(); }
  var rc = bp.responsive_capture;
  assert.equal(rc.status, 'failed');
  assert.deepEqual(rc.widths, []);
  assert.deepEqual(rc.by_width, {});
  assert.equal(rc.authored_breakpoints.length, 1,
    'authored extraction stands without the debugger');
  assert.equal(rc.authored_breakpoints[0].confirmation_status,
    'authored-unverified');
  assert.equal(rc.authored_breakpoints[0].evidence, 'Source');
  assert.deepEqual(rc.observed_changes, []);
  assert.ok(rc.key_components.selected_count > 0);
  assert.equal(rc.key_components.status, 'not-detected');
  assert.deepEqual(validate(schema.properties.responsive_capture, bp.responsive_capture, schema), []);
});

test('probe failure recorded, ladder complete, cleanup asserted', async function () {
  var bp = stubBlueprint();
  var widths = [1024, 768];
  var layout = rootsLayout(widths.concat([900]));
  layout[901] = function () {
    throw new Error('fabricated probe failure');
  };
  var result = await runPass(bp, layout, { ladder: widths }, {
    authoredMedia: extraction([
      mediaRule('(max-width: 900px)', 6, ['.main-nav'])])
  });
  var rc = bp.responsive_capture;
  assert.equal(rc.status, 'complete', 'ladder itself completed');
  assert.deepEqual(rc.probe_failed_widths, [901]);
  assert.deepEqual(rc.probe_tested_widths, [900]);
  assert.equal(rc.refinement.status, 'partial');
  assert.ok(result.fake.calls.some(function (c) {
    return c.method === 'detach';
  }));
  assert.ok(result.fake.calls.some(function (c) {
    return c.method === 'Emulation.clearDeviceMetricsOverride';
  }));
});

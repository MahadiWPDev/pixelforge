'use strict';
/* PF7-013 owner comparison 2026-12-12: dark hero with static
 * gradient glows, pill badge with logo+text, two-line centred
 * paragraph, two inputs side by side bare on background,
 * centred button, small note below. Rebuild lost the
 * gradient, flattened the badge, widened the paragraph to
 * one line, moved the note into a glass box above the form,
 * stacked inputs inside a white card, full-width button.
 * Owner correction: the gradient does NOT move; animation
 * CSS only when animation was actually measured.
 * Fixture: tests/fixtures/dark-hero-gradient.html.
 * Local evidence only (LV). */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');

function comp(id, extra) {
  return Object.assign({
    id: id, type: 'container', tag: 'div', text: '',
    children: [], class_names: [], styles: {}
  }, extra || {});
}

function loadPrompt() {
  var harness = require('./capture/knowledge-harness');
  var assetHarness = require('./capture/asset-harness');
  global.PixelForgeMapper = require(path.join(ROOT,
    'extension', 'mapper.js'));
  global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
  require(path.join(ROOT, 'extension', 'privacy.js'));
  global.PixelForgeAssets = require(path.join(ROOT,
    'extension', 'asset-library.js'));
  var prompt = require(path.join(ROOT, 'extension',
    'prompt-generator.js'));
  var pack = harness.loadRuntimePack();
  var bp = JSON.parse(JSON.stringify(
    assetHarness.fabricatedAssetBlueprint()));
  bp.header = null;
  bp.footer = null;
  bp.viewport = { width: 1440, height: 900 };
  bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
  return { prompt: prompt, pack: pack, bp: bp,
    section: bp.pages[0].sections[0] };
}

var GRADIENT =
  'radial-gradient(circle at 8% 12%, ' +
  'rgba(200, 30, 30, 0.55), rgba(200, 30, 30, 0) 42%), ' +
  'radial-gradient(circle at 92% 88%, ' +
  'rgba(30, 80, 220, 0.5), rgba(30, 80, 220, 0) 45%)';

function darkHero(section, animated) {
  var badge = comp('cmp-badge', {
    type: 'container', tag: 'span', class_names: ['badge'],
    parent_id: section.root.id,
    bbox: { x: 600, y: 180, width: 240, height: 36 },
    styles: { 'border-radius': '999px',
      'background-color': 'rgba(255, 255, 255, 0.08)',
      'border-top-width': '1px',
      'border-top-style': 'solid',
      'border-top-color': 'rgba(255, 255, 255, 0.35)',
      'padding-top': '6px', 'padding-right': '16px',
      'padding-bottom': '6px', 'padding-left': '10px' },
    children: [
      comp('cmp-badge-logo', { type: 'image', tag: 'img',
        alt: '', parent_id: 'cmp-badge',
        bbox: { x: 610, y: 187, width: 22, height: 22 } }),
      comp('cmp-badge-text', { type: 'text', tag: 'span',
        text: 'TRACKING PORTAL', parent_id: 'cmp-badge',
        bbox: { x: 640, y: 188, width: 170, height: 20 } })
    ]
  });
  var heading = comp('cmp-h1', {
    type: 'heading', tag: 'h1', text: 'Track Your Move',
    parent_id: section.root.id,
    bbox: { x: 420, y: 240, width: 600, height: 68 },
    styles: { 'font-size': '56px', 'line-height': '68px',
      'text-align': 'center', color: 'rgb(255, 255, 255)' }
  });
  var lede = comp('cmp-lede', {
    type: 'text', tag: 'p',
    text: 'See every stage of your move as it happens, ' +
      'from your survey through to delivery, along with ' +
      'the paperwork for your shipment.',
    parent_id: section.root.id,
    bbox: { x: 400, y: 324, width: 640, height: 56 },
    styles: { 'font-size': '18px', 'line-height': '28px',
      'text-align': 'center', 'max-width': '640px' },
    text_metrics: { line_count: 2 }
  });
  var form = comp('cmp-form', {
    type: 'form', tag: 'form', parent_id: section.root.id,
    bbox: { x: 360, y: 412, width: 720, height: 122 },
    form: {
      action: '', method: 'get',
      fields: [
        { tag: 'input', type: 'text', name: 'quote',
          label: '', placeholder: 'Quote number',
          required: false, width_percent: 42,
          bbox: { x: 43, y: 0, width: 300, height: 54 } },
        { tag: 'input', type: 'email', name: 'email',
          label: '', placeholder: 'Email on your move',
          required: false, width_percent: 42,
          bbox: { x: 357, y: 0, width: 300, height: 54 } }
      ],
      submit_text: 'View my move',
      submit_bbox: { x: 250, y: 68, width: 220,
        height: 54, width_percent: 31 },
      layout: {
        arrangement: 'side-by-side',
        rows: [[0, 1]],
        column_gap_px: 14,
        row_gap_px: null,
        surface: { kind: 'bare',
          background_color: 'rgba(0, 0, 0, 0)',
          background_image: null,
          border_width: [0, 0, 0, 0],
          border_radius: '0px',
          padding: ['0px', '0px', '0px', '0px'],
          box_shadow: null, evidence: 'Measured' },
        evidence: 'Measured'
      }
    }
  });
  var note = comp('cmp-note', {
    type: 'text', tag: 'p',
    text: 'Your quote number is on your estimate.',
    parent_id: section.root.id,
    bbox: { x: 470, y: 554, width: 500, height: 18 },
    styles: { 'font-size': '13px', 'text-align': 'center' }
  });
  section.root.bbox = { x: 0, y: 0, width: 1440,
    height: 700 };
  section.root.styles = {
    'background-color': 'rgb(5, 8, 18)',
    'background-image': GRADIENT,
    'background-size': '900px 700px, 900px 700px',
    'background-position': 'left top, right bottom',
    'background-repeat': 'no-repeat',
    'padding-top': '96px', 'padding-bottom': '96px',
    'padding-left': '40px', 'padding-right': '40px'
  };
  if (animated) {
    section.root.styles['animation-name'] = 'glowShift';
    section.root.styles['animation-duration'] = '12s';
    section.root.styles['animation-timing-function'] =
      'ease-in-out';
    section.root.styles['animation-iteration-count'] =
      'infinite';
    section.root.animation = {
      name: 'glowShift', duration: '12s',
      timing_function: 'ease-in-out', delay: '0s',
      iteration_count: 'infinite',
      keyframes: { name: 'glowShift', evidence: 'Source',
        frames: [
          { key: '0%', declarations:
            { 'background-position': 'left top, right bottom' } },
          { key: '100%', declarations:
            { 'background-position': 'right top, left bottom' } }
        ] },
      evidence: 'Measured'
    };
  }
  section.root.children = [badge, heading, lede, form, note];
}

test('PF7-013 static gradient hero fidelity', function () {
  var ctx = loadPrompt();
  darkHero(ctx.section, false);
  var text = ctx.prompt.generateSectionPrompt(ctx.bp,
    ctx.pack, { now: '2026-12-12T12:00:00.000Z' });

  /* Gradient captured with stops, size, position, repeat. */
  assert.ok(text.includes('Gradient background on section'),
    'gradient block present');
  assert.ok(text.includes('radial gradient'), 'type stated');
  assert.ok(text.includes('rgba(200, 30, 30, 0.55)'),
    'colour stop stated');
  assert.ok(text.includes('circle at 92% 88%'),
    'second glow position stated');
  assert.ok(text.includes('background-size 900px 700px'),
    'gradient size stated');
  assert.ok(text.includes(
    'background-position left top, right bottom'),
    'gradient position stated');
  assert.ok(text.includes('never drop them'),
    'background effects are design');
  /* Static: no invented movement. */
  assert.ok(text.includes('STATIC gradient'),
    'static gradient stated');
  assert.ok(text.includes('do not add movement'),
    'no invented movement');
  assert.ok(!/@keyframes/.test(text),
    'no keyframes for a static gradient');
  assert.ok(!/animation:/.test(text),
    'no animation CSS for a static gradient');
  /* Scoped Custom CSS reproduces it. */
  assert.ok(text.includes('Advanced > Custom CSS'),
    'scoped CSS placement stated');
  assert.ok(text.includes('selector { background-color: ' +
    'rgb(5, 8, 18); background-image: radial-gradient'),
    'scoped gradient CSS block');

  /* Element order preserved, note below button/form. */
  var orderAt = text.indexOf('- Element order (measured');
  assert.ok(orderAt !== -1, 'element order block present');
  var orderLine = text.slice(orderAt,
    text.indexOf('\n', orderAt));
  assert.ok(orderLine.indexOf('TRACKING PORTAL') <
    orderLine.indexOf('Track Your Move'),
    'badge before heading in order');
  assert.ok(orderLine.indexOf('Track Your Move') <
    orderLine.indexOf('See every stage'),
    'heading before paragraph in order');
  assert.ok(orderLine.indexOf('See every stage') <
    orderLine.indexOf('form'),
    'paragraph before form in order');
  assert.ok(orderLine.indexOf('form') <
    orderLine.indexOf('Your quote number'),
    'note after form in order');
  assert.ok(text.includes('never reorder'),
    'never reorder rule');

  /* Badge pill not flattened. */
  assert.ok(text.includes('Badge pill "TRACKING PORTAL"'),
    'badge pill block present');
  assert.ok(text.includes('border-radius 999px'),
    'pill radius stated');
  assert.ok(text.includes('icon/logo inside the pill'),
    'icon inside pill stated');
  assert.ok(text.includes('never flatten it to plain text'),
    'never flatten rule');

  /* Form side by side, bare, measured widths and gap. */
  assert.ok(text.includes('fields are side-by-side'),
    'side-by-side arrangement stated');
  assert.ok(text.includes('column gap 14px'),
    'form column gap stated');
  assert.ok(text.includes('never stack side-by-side'),
    'never stack on desktop rule');
  assert.ok(text.includes('"Quote number" width 300px'),
    'field width stated');
  assert.ok(text.includes('sits BARE on the section'),
    'bare form surface stated');
  assert.ok(text.includes('Do not wrap it in a white card'),
    'no invented card rule');
  assert.ok(text.includes('Submit button "View my move"'),
    'submit stated');
  assert.ok(text.includes('never stretch it full width'),
    'submit not full width rule');

  /* Ready-to-paste labelled CSS blocks, not improvisation. */
  assert.ok((text.match(/Ready-to-paste Custom CSS block/g) ||
    []).length >= 3,
    'gradient, badge and form each carry a ready block');
  assert.ok(text.includes('paste into the badge pill ' +
    'widget/container under Advanced > Custom CSS'),
    'badge CSS placement labelled');
  assert.ok(text.includes('selector .pf-badge-pill {'),
    'badge pill CSS ready to paste');
  assert.ok(text.includes('paste into the form ' +
    'widget/container under Advanced > Custom CSS'),
    'form CSS placement labelled');
  assert.ok(text.includes('selector .pf-form-layout form'),
    'form layout CSS ready to paste');
  assert.ok(text.includes('column-gap: 14px'),
    'form CSS carries measured gap');
  assert.ok(text.includes('background: transparent'),
    'bare form CSS has no card');
  assert.ok(text.includes('copy exactly, do not improvise'),
    'copy exactly instruction');
  assert.ok(text.includes('Verify every ready-to-paste ' +
    'Custom CSS block'),
    'QA verifies CSS blocks pasted');
  assert.ok(text.includes('a measured visual missing in ' +
    'the rebuild'),
    'missing measured visual is a defect');

  /* Line count QA fail. */
  assert.ok(text.includes('line count mismatch is a FAIL'),
    'line count mismatch is a QA fail');
  assert.ok(text.includes('two-line centred paragraph'),
    'two-line paragraph example in QA');
});

test('PF7-013 measured animation writes translated ' +
  'keyframes only', function () {
  var ctx = loadPrompt();
  darkHero(ctx.section, true);
  var text = ctx.prompt.generateSectionPrompt(ctx.bp,
    ctx.pack, { now: '2026-12-12T12:00:00.000Z' });
  assert.ok(text.includes('Gradient animation (Measured)'),
    'measured animation stated');
  assert.ok(text.includes('duration 12s'),
    'animation duration stated');
  assert.ok(text.includes('iteration infinite'),
    'animation iteration stated');
  assert.ok(text.includes('@keyframes pf-glowshift'),
    'scoped pf- keyframes written');
  assert.ok(text.includes(
    'animation: pf-glowshift 12s ease-in-out infinite;'),
    'animation shorthand scoped');
  assert.ok(!text.includes('STATIC gradient'),
    'animated gradient not called static');
});

test('PF7-013 fixture file carries the dark hero pattern',
  function () {
    var html = fs.readFileSync(path.join(ROOT, 'tests',
      'fixtures', 'dark-hero-gradient.html'), 'utf8');
    assert.ok(html.includes('radial-gradient'));
    assert.ok(html.includes('class="badge"'));
    assert.ok(html.includes('Quote number'));
    assert.ok(html.includes('class="note"'));
    assert.ok(!/animation/.test(html),
      'fixture gradient is static, no animation');
  });

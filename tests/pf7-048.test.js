'use strict';
/* PF7-048 Brain upgrade (ChatGPT cloning plan 0.0.44 plus
 * owner layer vision): token extractor, layout
 * translator, widget mapper, compensation table,
 * layer-by-layer exact pixel map, structure native
 * first, Custom CSS only at limitation rewritten
 * from source CSS sanitised. Version 0.0.44. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
global.PixelForgeMeasurement = require(path.join(ROOT,
  'extension', 'measurement-hardening.js'));
var bu = require(path.join(ROOT, 'extension',
  'brain-upgrade.js'));

function section() {
  return { id: 'sec-1', suggested_name: 'Hero',
    type: 'hero', confidence: 0.95,
    bbox: { x: 0, y: 100, width: 1440, height: 600 },
    root: { id: 'root', type: 'container', tag: 'section',
      text: '', bbox: { x: 0, y: 100, width: 1440,
        height: 600 },
      styles: { display: 'flex', position: 'relative',
        'flex-direction': 'row',
        'justify-content': 'space-between',
        'align-items': 'center', 'row-gap': '24px',
        'column-gap': '48px',
        'padding-top': '80px', 'padding-right': '24px',
        'padding-bottom': '80px', 'padding-left': '24px',
        'margin-top': '0px', 'margin-right': '0px',
        'margin-bottom': '0px', 'margin-left': '0px',
        'background-color': 'rgb(16, 42, 86)',
        color: 'rgb(255, 255, 255)',
        'font-family': 'Poppins, sans-serif' },
      children: [
        { id: 'h', type: 'heading', tag: 'h1',
          text: 'Move anywhere', children: [],
          bbox: { x: 120, y: 220, width: 560,
            height: 120 },
          styles: { display: 'block',
            'font-size': '56px', 'font-weight': '700',
            'line-height': '64px',
            'font-family': 'Poppins, sans-serif',
            color: 'rgb(255, 255, 255)' } },
        { id: 'p', type: 'paragraph', tag: 'p',
          text: 'Long distance moving', children: [],
          bbox: { x: 120, y: 360, width: 520,
            height: 64 },
          styles: { display: 'block',
            'font-size': '18px', 'font-weight': '400',
            'line-height': '32px',
            'font-family': 'Poppins, sans-serif' } },
        { id: 'b', type: 'button', tag: 'a',
          class_names: ['btn-primary'], text: 'Quote',
          children: [],
          bbox: { x: 120, y: 448, width: 218,
            height: 58 },
          styles: { display: 'flex',
            'background-color': 'rgb(227, 35, 33)',
            'border-top-left-radius': '29px',
            'border-top-right-radius': '29px',
            'border-bottom-right-radius': '29px',
            'border-bottom-left-radius': '29px',
            'box-shadow': '0 8px 24px rgba(0, 0, 0, 0.2)',
            'font-size': '16px', 'font-weight': '600',
            'line-height': '24px' } },
        { id: 'grid', type: 'container', tag: 'div',
          text: '', children: [
            { id: 'card', type: 'card', tag: 'div',
              class_names: ['card'], text: 'Card',
              children: [],
              bbox: { x: 760, y: 220, width: 360,
                height: 300 },
              styles: { display: 'flex',
                'flex-direction': 'column',
                'background-color': 'rgb(255, 255, 255)',
                filter: 'blur(2px)' },
              hifi: { matched_rules: [{ declarations: {
                filter: 'blur(2px)',
                'clip-path': 'inset(0 round 18px)' } }] } }
          ],
          bbox: { x: 760, y: 220, width: 1140,
            height: 300 },
          styles: { display: 'grid',
            'grid-template-columns':
              '360px 360px 360px',
            'grid-template-areas': '"a b c"',
            'row-gap': '24px', 'column-gap': '30px' } },
        { id: 'img', type: 'image', tag: 'img', text: '',
          children: [],
          bbox: { x: 760, y: 540, width: 629,
            height: 354 },
          styles: { display: 'block',
            'object-fit': 'cover' },
          media: { src: 'truck.jpg',
            current_src: 'truck-800.jpg' } }
      ] } };
}
function blueprint() {
  return { pages: [{ sections: [section()] }],
    page_geometry: { document: { width: 1440,
      height: 5200 } },
    capture_environment: { viewport: { width: 1440,
      height: 900 } } };
}

test('PF7-048 token extractor globals and scales',
  function () {
    var tokens = bu.extractTokens([section()]);
    assert.equal(tokens.global_colours[0].value,
      'rgb(16, 42, 86)');
    assert.ok(tokens.global_colours[0].area_px2 >=
      1440 * 600);
    assert.ok(tokens.font_families.some(function (f) {
      return /Poppins/.test(f.value);
    }));
    assert.ok(tokens.type_scale.some(function (t) {
      return t.role === 'H1' && t.font_size === '56px' &&
        t.font_weight === '700';
    }));
    assert.ok(tokens.type_scale.some(function (t) {
      return t.role === 'body' &&
        t.font_size === '18px';
    }));
    assert.ok(tokens.spacing_scale.some(function (s) {
      return s.value === '80px';
    }));
    assert.ok(tokens.spacing_scale.some(function (s) {
      return s.value === '48px';
    }));
    assert.ok(tokens.radius_scale.some(function (s) {
      return s.value === '29px' && s.count === 4;
    }));
    assert.ok(tokens.shadow_scale.length === 1);
  });

test('PF7-048 layout translator native first, ' +
  'limitation named', function () {
  var s = section();
  var root = bu.translateLayout(s.root);
  assert.equal(root.source_type, 'flex');
  assert.equal(root.container.direction, 'Horizontal');
  assert.equal(root.container.justify_content,
    'Space Between');
  assert.equal(root.container.align_items, 'Center');
  assert.equal(root.container.column_gap, '48px');
  assert.equal(root.limitation, '');
  var grid = bu.translateLayout(s.root.children[3]);
  assert.equal(grid.container.direction, 'Grid');
  assert.equal(grid.container.columns, 3);
  assert.match(grid.limitation, /named grid areas/);
  assert.match(grid.css_route, /Advanced > Custom CSS/);
  assert.equal(bu.gridColumnsOf({
    grid_template_columns: 'repeat(4, 1fr)' }), 4);
  var abs = bu.translateLayout({ styles: {
    display: 'flex', position: 'absolute',
    top: '12px', right: '16px',
    transform: 'translateY(-50%)',
    'z-index': '3' } });
  assert.equal(abs.source_type, 'absolute');
  assert.match(abs.css_route, /Advanced Positioning/);
});

test('PF7-048 widget mapper matrix and confidence',
  function () {
    var s = section();
    assert.equal(bu.mapWidget(s.root.children[0])
      .widget, 'heading');
    assert.equal(bu.mapWidget(s.root.children[1])
      .widget, 'text-editor');
    assert.equal(bu.mapWidget(s.root.children[2])
      .widget, 'button');
    assert.match(bu.mapWidget(
      s.root.children[3].children[0]).widget,
      /container \(Vertical\) card/);
    assert.equal(bu.mapWidget(s.root.children[4])
      .widget, 'image');
    assert.match(bu.mapWidget({ tag: 'nav',
      type: 'nav', children: [] }).widget, /nav-menu/);
    assert.match(bu.mapWidget({ tag: 'form',
      type: 'form', children: [] }).widget, /form/);
    var unknown = bu.mapWidget({ tag: 'span',
      type: 'span', children: [] });
    assert.equal(unknown.confidence, 50);
    assert.match(unknown.reason, /never the HTML/);
  });

test('PF7-048 compensation table and layer map',
  function () {
    var bp = blueprint();
    var before = JSON.stringify(bp);
    var rows = bu.compensationRows(bp.pages[0]
      .sections[0]);
    assert.equal(JSON.stringify(bp), before);
    var gap = rows.filter(function (r) {
      return /container gap/.test(r.item);
    })[0];
    assert.equal(gap.source_value, '24px / 48px');
    assert.equal(gap.elementor_value, '24px / 48px');
    assert.match(gap.compensation, /explicitly/);
    assert.ok(rows.some(function (r) {
      return /widget margins/.test(r.item) &&
        /zero/.test(r.compensation);
    }));
    var layer = bu.pageLayerOf(bp,
      bp.pages[0].sections);
    assert.deepEqual([layer.width_px, layer.height_px,
      layer.evidence], [1440, 5200, 'Measured']);
    var entries = bu.layerEntries(
      bp.pages[0].sections[0], layer);
    var heading = entries.filter(function (e) {
      return /Move anywhere/.test(e.label);
    })[0];
    assert.equal(heading.x_px, 120);
    assert.equal(heading.y_px, 220);
    assert.equal(heading.width_px, 560);
    assert.equal(heading.right_px, 1440 - 120 - 560);
    assert.equal(heading.bottom_px, 5200 - 220 - 120);
    assert.ok(Math.abs(heading.x_percent - 8.33) < 0.01);
    var lines = bu.sectionLines(
      bp.pages[0].sections[0], bp).join('\n');
    assert.match(lines, /BRAIN UPGRADE \(PF7-048/);
    /* PF7-050: layer map demoted to one reference line. */
    assert.match(lines,
      /Page size reference only \(not a build instruction\): page 1440px wide, 5200px tall/);
    assert.ok(lines.indexOf('one total layer') === -1);
    assert.ok(lines.indexOf('- layer ') === -1);
    assert.match(lines, /Design tokens/);
    assert.match(lines, /Type scale/);
    assert.match(lines, /Layout translator/);
    assert.match(lines, /Widget mapper/);
    assert.match(lines, /Compensation table/);
    assert.match(lines, /Custom CSS only at limitation/);
    assert.doesNotMatch(lines, /—|–/);
    var report = bu.reportLines(bp, 'full').join('\n');
    assert.match(report, /Page size reference only \(not a build instruction\): page 1440px wide/);
    assert.match(report, /Global colours/);
  });

test('PF7-048 rewritten CSS sanitised, source first',
  function () {
    var card = section().root.children[3].children[0];
    var css = bu.rewrittenCss(card);
    assert.ok(css);
    assert.match(css.css, /selector \{/);
    assert.match(css.css, /filter: blur\(2px\);/);
    assert.match(css.css,
      /clip-path: inset\(0 round 18px\);/);
    assert.equal(css.declarations[0].source,
      'Source CSS rewritten for Elementor');
    assert.equal(bu.safeCssValue(
      'url(javascript:alert(1))'), '');
    assert.equal(bu.safeCssValue('red; } body {'), '');
    assert.equal(bu.safeCssValue('expression(x)'), '');
    assert.equal(bu.rewrittenCss({ styles: {
      display: 'block', color: 'red' } }), null);
  });

test('PF7-048 prompt and report carry brain upgrade, ' +
  'wiring, version 0.0.50', function () {
  var harness = require('./capture/knowledge-harness');
  var assetHarness = require('./capture/asset-harness');
  global.PixelForgeMapper = require(path.join(ROOT,
    'extension', 'mapper.js'));
  global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
  require(path.join(ROOT, 'extension', 'privacy.js'));
  global.PixelForgeAssets = require(path.join(ROOT,
    'extension', 'asset-library.js'));
  global.PixelForgeDecisionPlaybook = require(path.join(
    ROOT, 'extension', 'decision-playbook.js'));
  global.PixelForgeBrain = require(path.join(ROOT,
    'extension', 'brain-architect.js'));
  global.PixelForgeDesignBlueprint = require(path.join(
    ROOT, 'extension', 'design-blueprint.js'));
  global.PixelForgeBrainUpgrade = bu;
  var prompt = require(path.join(ROOT, 'extension',
    'prompt-generator.js'));
  var pack = harness.loadRuntimePack();
  var bp = JSON.parse(JSON.stringify(
    assetHarness.fabricatedAssetBlueprint()));
  bp.header = null; bp.footer = null;
  bp.pages[0].sections = [section()];
  bp.page_geometry = { document: { width: 1440,
    height: 5200 } };
  var text = prompt.generateSectionPrompt(bp, pack,
    { now: '2026-12-13T22:03:00.000Z' });
  assert.match(text, /BRAIN UPGRADE \(PF7-048/);
  assert.match(text, /Page size reference only/);
  assert.ok(text.indexOf('one total layer') === -1);
  assert.match(text, /Compensation table/);
  var report = require(path.join(ROOT, 'extension',
    'scan-report.js'));
  var reportText = report.buildReport(bp,
    { scope: 'section',
      generated_at: '2026-12-13T22:03:00.000Z' });
  assert.match(reportText, /BRAIN UPGRADE \(PF7-048/);
  var html = fs.readFileSync(path.join(ROOT,
    'extension', 'popup.html'), 'utf8');
  assert.ok(html.indexOf('measurement-hardening.js') <
    html.indexOf('brain-upgrade.js') &&
    html.indexOf('brain-upgrade.js') <
      html.indexOf('prompt-generator.js'));
  var sw = fs.readFileSync(path.join(ROOT, 'extension',
    'background', 'service-worker.js'), 'utf8');
  assert.ok(sw.indexOf("'brain-upgrade.js'") !== -1 &&
    sw.indexOf("'brain-upgrade.js'") <
      sw.indexOf("'prompt-generator.js'"));
  var capture = fs.readFileSync(path.join(ROOT,
    'extension', 'content', 'capture.js'), 'utf8');
  assert.match(capture, /EXTENSION_VERSION = '0\.0\.50'/);
  var manifest = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.50');
  assert.equal(manifest.version_name, '0.0.50');
  var readme = fs.readFileSync(path.join(ROOT,
    'extension', 'README.md'), 'utf8');
  assert.match(readme, /Current release: 0\.0\.44/);
  assert.match(readme, /What is new in 0\.0\.44/);
  assert.match(readme, /Brain upgrade/);
});

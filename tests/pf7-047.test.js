'use strict';
/* PF7-047 Measurement hardening (agent review roadmap
 * 0.0.44): layout inference flex/grid/position, pseudo
 * scan summary, background/shadow/filter/border per side,
 * object-fit/currentSrc, Elementor measurement widths
 * 1920/1440/1024/768/390. Version 0.0.44. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var mh = require(path.join(ROOT, 'extension',
  'measurement-hardening.js'));

function section() {
  return { id: 'sec-1', suggested_name: 'Cards',
    type: 'cards', confidence: 0.95,
    root: { id: 'root', type: 'container', tag: 'section',
      text: '', children: [
        { id: 'grid', type: 'container', tag: 'div',
          text: '', children: [],
          bbox: { x: 0, y: 0, width: 1140, height: 400 },
          styles: { display: 'grid', position: 'static',
            'grid-template-columns': '360px 360px 360px',
            'grid-template-rows': '400px',
            'grid-template-areas': '"a b c"',
            'grid-auto-flow': 'row', 'row-gap': '24px',
            'column-gap': '30px', order: '0',
            'background-image':
              'linear-gradient(red, blue), url("x.png")',
            'background-size': 'cover, contain',
            'background-position': '50% 50%, 0 0',
            'background-repeat': 'no-repeat, repeat',
            filter: 'blur(2px)',
            'backdrop-filter': 'blur(8px)',
            'border-top-width': '1px',
            'border-top-style': 'solid',
            'border-top-color': 'rgb(1, 2, 3)',
            'border-bottom-width': '4px',
            'border-bottom-style': 'dashed',
            'border-bottom-color': 'rgb(4, 5, 6)',
            'box-shadow': '0 8px 24px rgba(0,0,0,.1)' },
          pseudo_status: 'present',
          pseudo: { before: { content: '""',
            classification: 'decorative-shape',
            background_color: 'rgb(227, 35, 33)',
            styles: { width: '28px', height: '2px' } } } },
        { id: 'badge', type: 'container', tag: 'span',
          text: 'New', children: [],
          bbox: { x: 10, y: 10, width: 80, height: 24 },
          styles: { display: 'flex', position: 'absolute',
            top: '12px', right: '16px', bottom: 'auto',
            left: 'auto', transform: 'translateY(-50%)',
            'z-index': '3', 'flex-direction': 'row',
            'justify-content': 'center',
            'align-items': 'center', order: '2',
            'flex-grow': '0', 'flex-shrink': '1',
            'flex-basis': 'auto' },
          pseudo_status: 'checked-absent' },
        { id: 'img', type: 'image', tag: 'img', text: '',
          children: [],
          bbox: { x: 0, y: 420, width: 629, height: 354 },
          styles: { display: 'block', position: 'static',
            'object-fit': 'cover',
            'object-position': '50% 40%',
            'aspect-ratio': '16 / 9' },
          media: { src: 'big.jpg',
            current_src: 'big-800.jpg', alt: 'Truck',
            intrinsic: { width: 2400, height: 1350 } },
          pseudo_status: 'checked-absent' },
        { id: 'bare', type: 'paragraph', tag: 'p',
          text: 'No styles', children: [], styles: {} }
      ],
      bbox: { x: 0, y: 0, width: 1140, height: 800 },
      styles: { display: 'flex', position: 'relative',
        'flex-direction': 'column',
        'justify-content': 'flex-start',
        'align-items': 'stretch', 'row-gap': '32px',
        'column-gap': 'normal' },
      pseudo_status: 'checked-absent' } };
}

test('PF7-047 layout inference flex grid absolute',
  function () {
    var s = section();
    var root = mh.layoutModelOf(s.root);
    assert.equal(root.type, 'flex');
    assert.equal(root.direction, 'column');
    assert.equal(root.row_gap, '32px');
    var grid = mh.layoutModelOf(s.root.children[0]);
    assert.equal(grid.type, 'grid');
    assert.equal(grid.grid_template_columns,
      '360px 360px 360px');
    assert.equal(grid.named_areas, true);
    assert.equal(grid.column_gap, '30px');
    var badge = mh.layoutModelOf(s.root.children[1]);
    assert.equal(badge.type, 'absolute');
    assert.equal(badge.inset.top, '12px');
    assert.equal(badge.inset.right, '16px');
    assert.equal(badge.transform, 'translateY(-50%)');
    assert.equal(badge.z_index, '3');
    assert.equal(badge.order, '2');
    var bare = mh.layoutModelOf(s.root.children[3]);
    assert.equal(bare.type, 'not-detected');
    assert.equal(bare.evidence, 'Not Detected');
  });

test('PF7-047 visual style, pseudo and media',
  function () {
    var s = section();
    var visual = mh.visualStyleOf(s.root.children[0]);
    assert.equal(visual.background_layers, 2);
    assert.equal(visual.border.top.width, '1px');
    assert.equal(visual.border.bottom.style, 'dashed');
    assert.ok(visual.needs_css.some(function (f) {
      return /multiple backgrounds/.test(f);
    }));
    assert.ok(visual.needs_css.some(function (f) {
      return /backdrop-filter/.test(f);
    }));
    assert.equal(mh.splitCssList(
      'linear-gradient(red, blue), url("x.png")').length,
      2);
    var pseudo = mh.pseudoSummaryOf(s.root.children[0]);
    assert.equal(pseudo.present.length, 1);
    assert.equal(pseudo.present[0].which, 'before');
    assert.equal(pseudo.evidence, 'Measured');
    assert.equal(mh.pseudoSummaryOf(
      s.root.children[1]).status, 'checked-absent');
    assert.equal(mh.pseudoSummaryOf(
      s.root.children[3]).evidence, 'Not Detected');
    var media = mh.mediaSummaryOf(s.root.children[2]);
    assert.equal(media.displayed_width_px, 629);
    assert.equal(media.intrinsic_width_px, 2400);
    assert.equal(media.object_fit, 'cover');
    assert.equal(media.object_position, '50% 40%');
    assert.equal(media.current_src, 'big-800.jpg');
    assert.equal(mh.mediaSummaryOf(s.root), null);
  });

test('PF7-047 summary counts and Elementor widths',
  function () {
    var bp = { pages: [{ sections: [section()],
      responsive_capture: {
        tested_widths: [1440, 1024, 768, 390] } }] };
    var before = JSON.stringify(bp);
    var summary = mh.analyzeSections(
      bp.pages[0].sections, bp);
    assert.equal(JSON.stringify(bp), before);
    assert.equal(summary.layout.flex, 1);
    assert.equal(summary.layout.grid, 1);
    assert.equal(summary.layout.absolute, 1);
    assert.equal(summary.named_area_grids, 1);
    assert.equal(summary.pseudo_present, 1);
    assert.equal(summary.images_current_src, 1);
    assert.deepEqual(summary.elementor_widths_measured,
      [1440, 1024, 768, 390]);
    assert.deepEqual(
      summary.elementor_widths_not_detected, [1920]);
    var lines = mh.reportLines(bp, 'full').join('\n');
    assert.match(lines, /MEASUREMENT HARDENING \(PF7-047/);
    assert.match(lines, /Layout model per element/);
    assert.match(lines, /Named-area grid/);
    assert.match(lines, /Pseudo-elements/);
    assert.match(lines, /Visual style pass/);
    assert.match(lines, /currentSrc/);
    assert.match(lines,
      /Elementor measurement widths 1920, 1440, 1024, 768, 390/);
    assert.match(lines, /Not Detected 1920/);
    assert.doesNotMatch(lines, /—|–/);
    var responsive = require(path.join(ROOT,
      'extension', 'responsive.js'));
    assert.deepEqual(responsive.ELEMENTOR_WIDTHS,
      [1920, 1440, 1024, 768, 390]);
    [1440, 1024, 768, 390].forEach(function (w) {
      assert.ok(responsive.WIDTHS.indexOf(w) !== -1, w);
    });
    assert.ok(responsive.PRESETS.wide.widths
      .indexOf(1920) !== -1);
  });

test('PF7-047 prompt and report carry hardening, ' +
  'capture props, wiring, version 0.0.44', function () {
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
  global.PixelForgeMeasurement = mh;
  var prompt = require(path.join(ROOT, 'extension',
    'prompt-generator.js'));
  var pack = harness.loadRuntimePack();
  var bp = JSON.parse(JSON.stringify(
    assetHarness.fabricatedAssetBlueprint()));
  bp.header = null; bp.footer = null;
  bp.pages[0].sections = [section()];
  var text = prompt.generateSectionPrompt(bp, pack,
    { now: '2026-12-13T21:55:00.000Z' });
  assert.match(text, /MEASUREMENT HARDENING \(PF7-047/);
  assert.match(text, /Layout model per element/);
  assert.match(text, /Elementor measurement widths/);
  var report = require(path.join(ROOT, 'extension',
    'scan-report.js'));
  var reportText = report.buildReport(bp,
    { scope: 'section',
      generated_at: '2026-12-13T21:55:00.000Z' });
  assert.match(reportText,
    /MEASUREMENT HARDENING \(PF7-047/);
  var capture = fs.readFileSync(path.join(ROOT,
    'extension', 'content', 'capture.js'), 'utf8');
  ['grid-auto-columns', 'backdrop-filter',
   'mix-blend-mode', 'border-image-source',
   'outline-width', 'transform-origin'].forEach(
    function (prop) {
      assert.ok(capture.indexOf("'" + prop + "'") !== -1,
        prop);
    });
  assert.match(capture, /EXTENSION_VERSION = '0\.0\.44'/);
  var html = fs.readFileSync(path.join(ROOT,
    'extension', 'popup.html'), 'utf8');
  assert.ok(html.indexOf('design-blueprint.js') <
    html.indexOf('measurement-hardening.js') &&
    html.indexOf('measurement-hardening.js') <
      html.indexOf('prompt-generator.js'));
  var sw = fs.readFileSync(path.join(ROOT, 'extension',
    'background', 'service-worker.js'), 'utf8');
  assert.ok(sw.indexOf("'measurement-hardening.js'") !==
    -1 && sw.indexOf("'measurement-hardening.js'") <
      sw.indexOf("'prompt-generator.js'"));
  var manifest = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
  var readme = fs.readFileSync(path.join(ROOT,
    'extension', 'README.md'), 'utf8');
  assert.match(readme, /Current release: 0\.0\.44/);
  assert.match(readme, /What is new in 0\.0\.42/);
  assert.match(readme, /Measurement hardening/);
});

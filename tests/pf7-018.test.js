'use strict';
/* PF7-018 (live MTS Service Areas inspection): source
 * content about 1352px, image box 746x419, offset shape
 * +24 right/bottom, column gap 144px, text column 461px.
 * Ratio-only scaling failed: builder used a default small
 * gap and an oversized image. Prompt must state explicit
 * scaled TARGET px everywhere. LV only. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

function mtsBlueprint() {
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
  bp.header = null; bp.footer = null;
  bp.viewport = { width: 1440, height: 900 };
  bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
  var section = bp.pages[0].sections[0];
  section.suggested_name = 'Service Areas';
  section.root.bbox = { x: 0, y: 0, width: 1400,
    height: 560 };
  section.root.styles = {
    'max-width': '1400px',
    'padding-top': '80px', 'padding-bottom': '80px',
    'padding-left': '24px', 'padding-right': '24px',
    'background-color': 'rgb(255, 255, 255)'
  };
  var imgCol = {
    id: 'cmp-imgcol', type: 'container', tag: 'div',
    text: '', parent_id: section.root.id,
    class_names: [],
    bbox: { x: 24, y: 80, width: 770, height: 443 },
    styles: {},
    children: [
      { id: 'cmp-offset', type: 'container', tag: 'div',
        text: '', parent_id: 'cmp-imgcol',
        class_names: [], children: [],
        bbox: { x: 48, y: 104, width: 746, height: 419 },
        styles: { 'background-color': 'rgb(228, 35, 33)',
          'border-radius': '12px' } },
      { id: 'cmp-img', type: 'image', tag: 'img',
        text: '', alt: 'Truck',
        parent_id: 'cmp-imgcol', class_names: [],
        children: [],
        bbox: { x: 24, y: 80, width: 746, height: 419 },
        styles: { 'object-fit': 'cover',
          'object-position': 'center',
          'border-radius': '12px' },
        media: { kind: 'image',
          intrinsic: { width: 1492, height: 838 },
          rendered: { width: 746, height: 419 } } }
    ]
  };
  /* Image column visual width is the 746px box plus the
   * 24px offset peek; column extent used by detection is
   * the container box. Keep container at image width so
   * the measured gap image-to-text is 144px. */
  imgCol.bbox.width = 746;
  var textCol = {
    id: 'cmp-textcol', type: 'container', tag: 'div',
    text: '', parent_id: section.root.id,
    class_names: [],
    bbox: { x: 914, y: 80, width: 461, height: 419 },
    styles: {},
    children: [
      { id: 'cmp-h', type: 'heading', tag: 'h2',
        text: 'Service Areas', parent_id: 'cmp-textcol',
        class_names: [], children: [],
        bbox: { x: 914, y: 80, width: 461, height: 58 },
        styles: { 'font-size': '48px',
          'line-height': '58px', 'font-weight': '800' } },
      { id: 'cmp-p', type: 'text', tag: 'p',
        text: 'Trusted long-distance moving.',
        parent_id: 'cmp-textcol', class_names: [],
        children: [],
        bbox: { x: 914, y: 160, width: 461, height: 56 },
        styles: { 'font-size': '18px',
          'line-height': '28px' } }
    ]
  };
  section.root.children = [imgCol, textCol];
  return { prompt: prompt, pack: pack, bp: bp };
}

test('scaled target px table stated, builder never ' +
  'recalculates', function () {
  var ctx = mtsBlueprint();
  var text = ctx.prompt.generate(ctx.bp, ctx.pack,
    { now: '2026-12-12T12:00:00.000Z' });
  /* content extent 24..1375 = 1351px, ratio 0.844 */
  assert.ok(text.includes('Scaled pixel values'),
    'scaled table present');
  assert.ok(text.includes('| Measurement | Source px | ' +
    'Target px (1140 frame) |'), 'table header');
  assert.ok(/\| Column gap \(LARGE GAP, DO NOT COLLAPSE\) \| 144px \| 12[12]px \|/
    .test(text), 'gap 144 -> about 121 target in table');
  assert.ok(/\| Image box width \| 746px \| 629px \|/
    .test(text), 'image width scaled in table');
  assert.ok(/\| Image box height \| 419px \| 35[34]px \|/
    .test(text), 'image height scaled in table');
  assert.ok(/\| Column 2 width \(text column\) \| 461px \| 38[89]px \|/
    .test(text), 'text column scaled in table');
  assert.ok(/Offset shape right peek \| 24px \| 20px \|/
    .test(text), 'offset peek scaled in table');
  assert.ok(/Font size .* \| 48px \| 4[01]px \|/
    .test(text), 'font size scaled in table');
  assert.ok(text.includes('never recalculate'),
    'never recalculate instruction');
  assert.ok(text.includes('DO NOT COLLAPSE'),
    'large gap flag present');
});

test('two-column line and image ready CSS use target px',
  function () {
    var ctx = mtsBlueprint();
    var text = ctx.prompt.generate(ctx.bp, ctx.pack,
      { now: '2026-12-12T12:00:00.000Z' });
    assert.ok(text.includes('TARGET values on the 1140 ' +
      'frame'), 'two-column target values stated');
    assert.ok(/column gap 12[12]px/.test(text),
      'target gap in two-column line');
    assert.ok(text.includes('Image box TARGET size on ' +
      'the 1140 frame'), 'image target box stated');
    assert.ok(/selector img \{ width: min\(629px, 100%\); max-width: 629px;/
      .test(text), 'ready CSS width is scaled target');
    assert.ok(!text.includes(
      'selector img { width: min(746px, 100%);'),
      'ready CSS never uses source px on 1140 frame');
    assert.ok(/max-height: 35[34]px/.test(text),
      'ready CSS max-height scaled');
  });

test('version bumped to 0.0.44', function () {
  var manifest = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
});

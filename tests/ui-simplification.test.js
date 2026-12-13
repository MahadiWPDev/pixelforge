'use strict';
/* Owner UI orders 2026-12-11/12: four small scan options
 * (Scan Section / Full Page / Header / Footer), everything
 * automatic per scope, that scope's prompt in a box with Copy,
 * Image box detail per image. Local evidence only (LV). */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('popup has four small scan options, no big button', function () {
  var html = read('extension/popup.html');
  ['PixelForge', 'Scan Section', 'id="btn-scan-section"',
   'Scan Full Page', 'id="btn-scan-full"',
   'Scan Header', 'id="btn-scan-header"',
   'Scan Footer', 'id="btn-scan-footer"',
   'id="btn-cancel"', 'id="status"', 'id="prompt-box"',
   'id="btn-copy"', 'Copy Prompt'].forEach(function (needle) {
    assert.ok(html.includes(needle), needle + ' present');
  });
  assert.ok(!html.includes('Scan This Page'),
    'big Scan This Page button rejected by owner, gone');
  assert.ok(!html.includes('prompt-tabs'),
    'view chips removed; scan scope selects the view');
  var buttons = html.match(/<button/g) || [];
  assert.ok(buttons.length <= 18,
    'four scan options plus Cancel/Copy/Report/Download ' +
    'plus Section Map Lock/Edit (PF7-017) plus Select Region (PF7-032) ' +
    'plus Optimize This Prompt (PF7-045) plus Diff Verify Run/Copy Delta (PF7-049) plus Classic/Atomic copy/download (PF7-052), ' +
    'got ' + buttons.length);
  var js = read('extension/popup.js');
  assert.ok(js.includes("onCapture('full')"));
  assert.ok(js.includes("onCapture('header')"));
  assert.ok(js.includes("onCapture('footer')"));
  assert.ok(js.includes('onScanSection'));
  assert.ok(js.includes("runInPage(tab.id, 'pick'"),
    'Scan Section arms the click-to-pick overlay');
  assert.ok(js.includes('finishPickedSection'),
    'picked section passes finish automatically on reopen');
});

test('popup has no WordPress, target, asset, compare or toggle UI', function () {
  var html = read('extension/popup.html');
  var js = read('extension/popup.js');
  ['wp-url', 'wp-token', 'btn-send', 'Send to WordPress',
   'Pairing token', 'target-elementor-version', 'btn-target-save',
   'Target Elementor site', 'asset-panel', 'btn-asset-bulk',
   'Asset Library', 'Screenshot Compare', 'btn-compare',
   'chk-hifi', 'High-fidelity capture (', 'ladder-preset',
   'btn-responsive', 'Download Blueprint',
   'Download Main Page Guide'].forEach(function (needle) {
    assert.ok(!html.includes(needle),
      needle + ' absent from popup.html');
  });
  assert.ok(!js.includes('chk-hifi'),
    'high-fidelity always on, no toggle read');
  assert.ok(js.includes('PixelForgeHiFi.capture'),
    'hifi pass wired into the automatic pipeline');
  assert.ok(js.includes('runResponsiveScan(tab, blueprint)'));
  assert.ok(js.includes('generateCombinedPrompt'));
  assert.ok(js.includes('navigator.clipboard.writeText'));
  assert.ok(js.includes("document.execCommand('copy')"),
    'clipboard fallback present');
});

test('pill bar has the same four scan options', function () {
  var pill = read('extension/pill/pill.js');
  ['Scan Section', 'Scan Full Page', 'Scan Header',
   'Scan Footer', 'Copy Prompt', "'Cancel'"].forEach(
    function (label) {
      assert.ok(pill.includes(label), label + ' in pill');
    });
  assert.ok(!pill.includes('Scan This Page'),
    'big button gone from pill');
  assert.ok(!pill.includes("'Full Prompt'"),
    'view chips removed from pill');
  ['Pick Header', 'Export Build Guides', 'Clear Capture',
   'Read Target Signals'].forEach(function (label) {
    assert.ok(!pill.includes("makeButton('" + label + "'"),
      label + ' button removed');
  });
  assert.ok(pill.includes("run('pick'"),
    'pill Scan Section arms the picker');
  assert.ok(pill.includes('onCancel'),
    'picker Esc rejects instead of hanging');
  assert.ok(pill.includes("type: 'PF_RUN_RESPONSIVE_SCAN'"));
  assert.ok(pill.includes("type: 'PF_RUN_HIFI'"));
  assert.ok(pill.includes('generateCombinedPrompt'));
  assert.ok(pill.includes('selectPromptView(scope)'),
    'pill shows the scanned scope prompt');
  assert.ok(pill.includes('navigator.clipboard.writeText'));
  var sw = read('extension/background/service-worker.js');
  assert.ok(sw.includes("message.type === 'PF_RUN_HIFI'"));
  assert.ok(sw.includes('PixelForgeHiFi.capture'));
});

test('loading screen shows while scanning in popup and pill', function () {
  var html = read('extension/popup.html');
  var css = read('extension/popup.css');
  var js = read('extension/popup.js');
  ['id="spinner"', 'id="loading-bar"'].forEach(function (needle) {
    assert.ok(html.includes(needle), needle + ' in popup.html');
  });
  assert.ok(css.includes('@keyframes pf-spin'), 'popup spinner animates');
  assert.ok(css.includes('@keyframes pf-slide'), 'popup bar animates');
  assert.ok(js.includes("els.spinner.hidden = !value"),
    'popup spinner tied to busy state');
  assert.ok(js.includes("els['loading-bar'].hidden = !value"));
  assert.ok(js.includes('SCAN_BUTTONS.forEach'),
    'scan options disabled while running');
  var pill = read('extension/pill/pill.js');
  var pillCss = read('extension/pill/pill-ui.css');
  assert.ok(pill.includes('pf-spinner'), 'pill spinner built');
  assert.ok(pill.includes('pf-loading-bar'), 'pill loading bar built');
  assert.ok(pillCss.includes('@keyframes pf-spin'));
  assert.ok(pillCss.includes('@keyframes pf-slide'));
  assert.ok(pill.includes('pf-loading-bar'), 'pill bar animates');
});

test('full page prompt is body sections only, no header/footer', function () {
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
  var bp = assetHarness.fabricatedAssetBlueprint();
  var bodyCount = bp.pages[0].sections.filter(function (sec) {
    return sec.type !== 'header' && sec.type !== 'footer';
  }).length;
  assert.ok(bp.header && bp.footer,
    'fixture really has header and footer captured');
  var combined = prompt.generateCombinedPrompt(
    JSON.parse(JSON.stringify(bp)), pack,
    { now: '2026-12-12T12:00:00.000Z' });
  var set = prompt.generateExports(
    JSON.parse(JSON.stringify(bp)), pack,
    { now: '2026-12-12T12:00:00.000Z' });
  /* Export bundle keeps its separate deliverables. */
  ['main', 'header', 'footer'].forEach(function (kind) {
    var file = set.files.filter(function (f) {
      return f.kind === kind;
    })[0];
    assert.ok(file && file.content.length > 100,
      kind + ' guide generated for export set');
  });
  /* Full Page view: main body only. */
  var full = combined.views.full;
  assert.equal(combined.text, full);
  assert.ok(full.includes(
    '# PixelForge: Main Page Master Build Prompt'));
  assert.ok(!full.includes('# PixelForge: Header Builder Guide'),
    'no header guide appended to full page');
  assert.ok(!full.includes('# PixelForge: Footer Builder Guide'),
    'no footer guide appended to full page');
  assert.ok(!full.includes('Header Builder Guide'),
    'full page never references the header guide');
  assert.ok(!full.includes('Footer Builder Guide'),
    'full page never references the footer guide');
  assert.ok(!full.includes('## 05. Header Reference'),
    'no header reference part in full page');
  assert.ok(full.includes(
    '05. Page Scope (Header and Footer Excluded)'));
  assert.ok(full.includes('page with ' + bodyCount +
    ' body sections'),
    'section count excludes header and footer');
  assert.ok(!/\| \d+\. [^|]*\| (header|footer) \|/.test(full),
    'section list has no header/footer rows');
  assert.ok(!full.includes('Header (Theme Builder'),
    'hierarchy tree has no header node');
  assert.ok(!full.includes('Footer (Theme Builder'),
    'hierarchy tree has no footer node');
  assert.ok(!full.includes('**Header assets**'),
    'no header asset group in full page');
  assert.ok(!full.includes('**Footer assets**'),
    'no footer asset group in full page');
  /* Separate scans unchanged. */
  assert.ok(combined.views.header.includes(
    '# PixelForge: Header Builder Guide'));
  assert.ok(combined.views.footer.includes(
    '# PixelForge: Footer Builder Guide'));
  assert.deepEqual(combined.qa_counts, set.qa_counts);
});

test('scan scope selects the prompt view in popup and pill', function () {
  var js = read('extension/popup.js');
  assert.ok(js.includes('buildPromptBox(scope)'));
  assert.ok(js.includes('lastPromptViews.classic'),
    'popup Copy Prompt copies Classic full detail');
  assert.ok(js.includes('scanScopeOf'),
    'stored scan scope recognised on reopen');
  var pill = read('extension/pill/pill.js');
  assert.ok(pill.includes('selectPromptView(scope)'));
  assert.ok(pill.includes('lastPromptViews.classic'),
    'pill Copy Prompt copies Classic full detail');
});

test('views split guides; header/footer guides carry hover detail', function () {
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
  function navLink(id, text) {
    return { id: id, type: 'link', tag: 'a', text: text,
      children: [], class_names: ['nav-link'],
      bbox: { x: 300, y: 20, width: 90, height: 24 },
      styles: { color: 'rgb(20, 20, 20)',
        'transition-property': 'color',
        'transition-duration': '0.25s',
        'transition-timing-function': 'ease' },
      hifi: { hover: { color: 'rgb(200, 30, 30)' },
        states: { hover: { tested: true,
          difference: { color: 'rgb(200, 30, 30)' } },
          focus: { tested: true, difference: null } } } };
  }
  bp.header.root.children.push(navLink('cmp-nav-home', 'Home'));
  if (bp.footer && bp.footer.root) {
    bp.footer.root.children.push(navLink('cmp-foot-home', 'Home'));
  }
  var combined = prompt.generateCombinedPrompt(bp, pack,
    { now: '2026-12-12T12:00:00.000Z' });
  assert.ok(combined.views.full.includes('Main Page Master Build Prompt'));
  assert.ok(combined.views.header.includes('Header Builder Guide'));
  assert.ok(!combined.views.header.includes(
    'Main Page Master Build Prompt'),
    'header view is the header guide only');
  assert.ok(combined.views.footer.includes('Footer Builder Guide'));
  assert.ok(combined.views.header.includes(
    '## Hover and focus behaviour'), 'header hover section');
  assert.ok(combined.views.header.includes(
    'color: rgb(20, 20, 20) -> rgb(200, 30, 30)'),
    'measured hover colour change stated');
  assert.ok(combined.views.header.includes('0.25s'),
    'measured transition duration stated');
  assert.ok(combined.views.header.includes('Responsive behaviour'),
    'header responsive behaviour present');
  assert.ok(combined.views.footer.includes(
    '## Hover and focus behaviour'), 'footer hover section');
});

test('section prompt is that section only, with image box detail', function () {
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
  /* Keep one section, drop header/footer: a picked section. */
  bp.header = null;
  bp.footer = null;
  bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
  var section = bp.pages[0].sections[0];
  /* Image with an orange offset shape behind it, like the
   * owner example: photo box 400x300 at offset in a container,
   * empty coloured sibling peeking right and bottom. */
  var img = {
    id: 'cmp-img-1', type: 'image', tag: 'img', text: '',
    alt: 'Crew loading a truck', parent_id: 'cmp-wrap-1',
    children: [], class_names: ['photo'],
    bbox: { x: 120, y: 80, width: 400, height: 300 },
    styles: { 'object-fit': 'cover',
      'object-position': 'center', 'border-radius': '16px',
      'box-shadow': '0 10px 30px rgba(0, 0, 0, 0.18)' },
    media: { kind: 'image',
      intrinsic: { width: 1200, height: 900 },
      rendered: { width: 400, height: 300 } },
    pseudo_status: 'checked-absent'
  };
  var shape = {
    id: 'cmp-shape-1', type: 'container', tag: 'div',
    text: '', parent_id: 'cmp-wrap-1', children: [],
    class_names: ['photo-backdrop'],
    bbox: { x: 144, y: 104, width: 400, height: 300 },
    styles: { 'background-color': 'rgb(247, 144, 9)',
      'border-radius': '16px' }
  };
  var wrap = {
    id: 'cmp-wrap-1', type: 'container', tag: 'div',
    text: '', parent_id: section.root.id,
    children: [shape, img], class_names: ['photo-wrap'],
    bbox: { x: 100, y: 60, width: 480, height: 380 },
    styles: { position: 'relative' }
  };
  section.root.children = [wrap];
  var text = prompt.generateSectionPrompt(bp, pack,
    { now: '2026-12-12T12:00:00.000Z' });
  assert.ok(text.includes('Section Build Prompt'));
  assert.ok(!text.includes('Header Builder Guide'),
    'section prompt has no header guide');
  assert.ok(!text.includes('Footer Builder Guide'),
    'section prompt has no footer guide');
  assert.ok(text.includes('Image box'),
    'image box specification present');
  assert.ok(text.includes('400px x 300px'),
    'exact box size stated');
  assert.ok(text.includes('aspect ratio 1.33:1'),
    'aspect ratio stated');
  assert.ok(text.includes('Object fit: cover'));
  assert.ok(text.includes('TL 16px / TR 16px / BR 16px / BL 16px'));
  assert.ok(text.includes('offset 20px from container left'),
    'position offset in container stated');
  assert.ok(text.includes('rgb(247, 144, 9)'),
    'offset shape colour stated');
  assert.ok(text.includes('peeking on the right'),
    'offset direction stated');
  assert.ok(text.includes('peeking at the bottom'));
  assert.ok(text.includes('Place the image first'));
  var combined = prompt.generateCombinedPrompt(
    JSON.parse(JSON.stringify(bp)), pack,
    { now: '2026-12-12T12:00:00.000Z' });
  assert.ok(combined.views.section.includes('Image box'),
    'section view carries image box detail');
  assert.ok(combined.views.full.includes('Image box'),
    'full prompt carries image box detail too');
});

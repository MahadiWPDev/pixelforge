'use strict';
/* Owner UI order 2026-12-11: one Scan This Page button,
 * everything automatic, combined master prompt box with Copy.
 * Local evidence only (LV, not Chrome-verified). */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('popup is minimal: Scan This Page, status, prompt box, Copy', function () {
  var html = read('extension/popup.html');
  ['PixelForge', 'Scan This Page', 'id="btn-scan-page"',
   'id="btn-cancel"', 'id="status"', 'id="prompt-box"',
   'id="btn-copy"', 'Copy Prompt'].forEach(function (needle) {
    assert.ok(html.includes(needle), needle + ' present');
  });
  var buttons = html.match(/<button/g) || [];
  /* Scan/Cancel/Copy/Download plus the three owner-ordered
   * Full Prompt/Header/Footer chips (2026-12-12). */
  assert.ok(buttons.length <= 7,
    'at most Scan/Cancel/Copy/Download plus 3 view chips, got ' +
    buttons.length);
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

test('pill bar is minimal with the same automatic pipeline', function () {
  var pill = read('extension/pill/pill.js');
  ['Scan This Page', 'Copy Prompt', "'Cancel'"].forEach(
    function (label) {
      assert.ok(pill.includes(label), label + ' in pill');
    });
  ['Scan Section', 'Scan Header', 'Pick Header',
   'Export Build Guides', 'Clear Capture',
   'Read Target Signals'].forEach(function (label) {
    assert.ok(!pill.includes("makeButton('" + label + "'"),
      label + ' button removed');
  });
  assert.ok(pill.includes("type: 'PF_RUN_RESPONSIVE_SCAN'"));
  assert.ok(pill.includes("type: 'PF_RUN_HIFI'"));
  assert.ok(pill.includes('generateCombinedPrompt'));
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
  assert.ok(js.includes("'Scanning...'"), 'scan button shows progress');
  var pill = read('extension/pill/pill.js');
  var pillCss = read('extension/pill/pill-ui.css');
  assert.ok(pill.includes('pf-spinner'), 'pill spinner built');
  assert.ok(pill.includes('pf-loading-bar'), 'pill loading bar built');
  assert.ok(pillCss.includes('@keyframes pf-spin'));
  assert.ok(pillCss.includes('@keyframes pf-slide'));
  assert.ok(pill.includes("'Scanning...'"));
});

test('combined prompt contains main, header and footer guides', function () {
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
  var combined = prompt.generateCombinedPrompt(
    JSON.parse(JSON.stringify(bp)), pack,
    { now: '2026-12-11T12:00:00.000Z' });
  var set = prompt.generateExports(
    JSON.parse(JSON.stringify(bp)), pack,
    { now: '2026-12-11T12:00:00.000Z' });
  ['main', 'header', 'footer'].forEach(function (kind) {
    var file = set.files.filter(function (f) {
      return f.kind === kind;
    })[0];
    assert.ok(file && file.content.length > 100,
      kind + ' guide generated');
    assert.ok(combined.text.includes(
      file.content.replace(/\s+$/, '')),
      kind + ' guide text inside combined prompt verbatim');
  });
  var mainAt = combined.text.indexOf(
    '# PixelForge: Main Page Master Build Prompt');
  var headerAt = combined.text.indexOf(
    '# PixelForge: Header Builder Guide');
  var footerAt = combined.text.indexOf(
    '# PixelForge: Footer Builder Guide');
  assert.ok(mainAt !== -1 && headerAt > mainAt &&
    footerAt > headerAt, 'guides in main/header/footer order');
  assert.deepEqual(combined.qa_counts, set.qa_counts);
});

test('Full Prompt / Header / Footer chips in popup and pill', function () {
  var html = read('extension/popup.html');
  ['id="prompt-tabs"', 'Full Prompt', '>Header<', '>Footer<',
   'data-view="full"', 'data-view="header"', 'data-view="footer"']
    .forEach(function (needle) {
      assert.ok(html.includes(needle), needle + ' in popup.html');
    });
  var js = read('extension/popup.js');
  assert.ok(js.includes('selectPromptView'));
  assert.ok(js.includes('copyText(selectedPromptText())'),
    'popup Copy uses the selected view');
  var pill = read('extension/pill/pill.js');
  assert.ok(pill.includes("'Full Prompt'"), 'pill Full Prompt chip');
  assert.ok(pill.includes('selectPromptView'));
  assert.ok(pill.includes('writeText(selectedPromptText())'),
    'pill Copy uses the selected view');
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

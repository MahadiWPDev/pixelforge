'use strict';
/* Owner order 2026-12-12 (PF7-015): scan report document.
 * After any scan the owner copies/downloads a capture report
 * built from the existing Blueprint, compares it against the
 * real page visually, and weak detection areas get improved.
 * Local evidence only (LV). */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
var report = require(path.join(ROOT,
  'extension/scan-report.js'));
var baseline = JSON.parse(read(
  'tests/capture/baseline-blueprint.json'));

function build(blueprint, scope) {
  return report.buildReport(blueprint, {
    scope: scope,
    generated_at: '2026-12-12T00:00:00.000Z',
    extension_version: '0.0.44'
  });
}

test('report counts captured sections and elements', function () {
  var text = build(baseline, 'full');
  assert.ok(text.includes('# PixelForge Scan Report'));
  assert.ok(text.includes('Scan mode: Scan Full Page'));
  assert.ok(text.includes('Extension version: 0.0.44'));
  assert.ok(text.includes('Capture viewport: 1280 x 800 px'));
  assert.ok(text.includes('- Sections: 3'));
  assert.ok(text.includes('1. We build fast websites'));
  assert.ok(text.includes('2. Services'));
  assert.ok(text.includes('3. Contact'));
  assert.ok(text.includes('- Elements total: 31'),
    'body sections only, header/footer excluded');
  assert.ok(text.includes('- Headings: 6'));
  assert.ok(text.includes('- Paragraphs: 4'));
  assert.ok(text.includes('- Images: 3'));
  assert.ok(text.includes('- Cards: 3 in 1 card group(s)'));
  assert.ok(text.includes('- Carousels: 0'));
  assert.ok(text.includes('- Videos: 0'));
  assert.ok(text.includes('- Icons: 0'));
  assert.ok(text.includes('- Buttons: 5'));
  assert.ok(text.includes('- Forms: 1 with 3 field(s)'));
  assert.ok(text.includes('- Accordions: 0'));
  assert.ok(text.includes('- Menus/navs: 0'));
  assert.ok(text.includes('header and footer were ' +
    'captured separately and are excluded'));
});

test('report has per-section table and coverage', function () {
  var text = build(baseline, 'full');
  assert.ok(text.includes('## Per-section summary'));
  assert.ok(text.includes('| 1 | We build fast websites ' +
    '| hero | 4 | 0 | 0 | no | Medium |'));
  assert.ok(text.includes('| 2 | Services | card-group ' +
    '| 18 | 3 | 3 | no | Low |'));
  assert.ok(text.includes('## Coverage summary'));
  assert.ok(text.includes('Captured: 3 section(s), ' +
    '31 element(s), 3 image(s), 3 card(s), 0 carousel(s).'));
});

test('report lists not detected, skipped and weak areas',
  function () {
    var text = build(baseline, 'full');
    assert.ok(text.includes('## Not captured / weak areas'));
    assert.ok(text.includes('Not Detected records: 5 kind(s)'));
    assert.ok(text.includes('- hidden-element x1:'));
    assert.ok(text.includes('- authored-css x38:'));
    assert.ok(text.includes('Excluded overlays: 0'));
    assert.ok(text.includes('Merged fragments: 0'));
    assert.ok(text.includes('Low-confidence components: 16'));
    assert.ok(text.includes('Hidden at capture time: 1'));
    assert.ok(text.includes('likely role form-field'));
    assert.ok(text.includes('Capture caps hit: none'));
    assert.ok(text.includes('### Limitations'));
    assert.ok(text.includes('hover was Not Detected'));
  });

test('header scope reports header only', function () {
  var text = build(baseline, 'header');
  assert.ok(text.includes('Scan mode: Scan Header'));
  assert.ok(text.includes('- Sections: 1'));
  assert.ok(text.includes('- Menus/navs: 1 with ' +
    '2 nav item(s)'));
  assert.ok(!text.includes('We build fast websites'));
});

test('merged fragments and excluded overlays are listed',
  function () {
    var bp = JSON.parse(JSON.stringify(baseline));
    bp.pages[0].sections[1].boundary.basis.push(
      'merged band body > div.cards: card-group band with ' +
      'no own heading merged into the section above');
    bp.limitations.push('Excluded overlay: body > ' +
      'div.toast was not counted as a section');
    var text = build(bp, 'full');
    assert.ok(text.includes('Merged fragments: 1'));
    assert.ok(text.includes('merged band body > div.cards'));
    assert.ok(text.includes('Excluded overlays: 1'));
    assert.ok(text.includes('div.toast was not counted'));
  });

test('report URL is sanitized, no token or userinfo',
  function () {
    var bp = JSON.parse(JSON.stringify(baseline));
    bp.source.url = 'https://user:pass@example.com/page' +
      '?token=abc123&keep=1#frag';
    var text = build(bp, 'full');
    assert.ok(text.includes(
      'Page: https://example.com/page?keep=1'));
    assert.ok(!text.includes('abc123'));
    assert.ok(!text.includes('user:pass'));
  });

test('empty blueprint claims no counts', function () {
  var text = report.buildReport(null);
  assert.ok(text.includes('no counts are claimed'));
});

test('Report button in popup and pill, download link',
  function () {
    var html = read('extension/popup.html');
    assert.ok(html.includes('id="btn-report"'));
    assert.ok(html.includes('>Report</button>'));
    assert.ok(html.includes('id="link-download-report"'));
    assert.ok(html.includes('Download report .md'));
    assert.ok(html.includes('src="scan-report.js"'));
    var popup = read('extension/popup.js');
    assert.ok(popup.includes('onCopyReport'));
    assert.ok(popup.includes('onDownloadReport'));
    assert.ok(popup.includes('PixelForgeScanReport'));
    assert.ok(popup.includes('pixelforge-scan-report-'));
    var pill = read('extension/pill/pill.js');
    assert.ok(pill.includes("makeButton('Report'"));
    assert.ok(pill.includes('onCopyReport'));
    assert.ok(pill.includes('PixelForgeScanReport'));
    var worker = read('extension/background/service-worker.js');
    assert.ok(worker.includes("'scan-report.js'"),
      'pill prompt stack injects the report builder');
  });

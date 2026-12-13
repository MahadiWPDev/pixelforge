'use strict';
/* PF7-022 confidence gate + pipeline audit (owner pasted
 * evaluation): never convert uncertain detection into
 * confirmed Elementor instructions. Bands 90-100 verified,
 * 70-89 minor uncertainty, 40-69 VERIFY FIRST with
 * screenshot comparison, 0-39 blocked Not Detected. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var gate = require(path.join(ROOT, 'extension',
  'confidence-gate.js'));
var report = require(path.join(ROOT, 'extension',
  'scan-report.js'));

function comp(id, type, text, confidence) {
  return { id: id, tag: 'div', type: type,
    text: text || '', class_names: [],
    bbox: { x: 0, y: 0, width: 600, height: 120 },
    styles: {}, children: [],
    confidence: confidence,
    confidence_level: confidence >= 0.9 ? 'High'
      : confidence >= 0.6 ? 'Medium' : 'Low' };
}
function sec(name, score, y) {
  return { id: 's-' + y, suggested_name: name,
    type: 'section', confidence: score,
    confidence_level: score < 0.6 ? 'Low' : 'Medium',
    boundary: { score: score, candidate: score < 0.6,
      basis: ['test evidence'] },
    bbox: { x: 0, y: y, width: 1520, height: 400 },
    root: { id: 'root-' + y, tag: 'section',
      type: 'container', text: '', class_names: [],
      bbox: { x: 0, y: y, width: 1520, height: 400 },
      styles: { 'background-color': 'rgb(255,255,255)' },
      confidence: 0.9, confidence_level: 'High',
      children: [comp('h-' + y, 'heading', name, 0.95),
        comp('p-' + y, 'text', 'Body copy', 0.5)] } };
}
function blockedSec() {
  /* PF7-051: truly incomplete measurement stays blocked;
   * completeness bonus must not rescue empty capture. */
  var s = sec('Blocked Band', 0.32, 1200);
  s.root.children = [];
  s.root.styles = {};
  s.boundary.basis = [];
  return s;
}
function fixture() {
  return { schema_version: '1.0',
    source: { url: 'https://example.com/',
      title: 'Example' },
    capture_status: 'complete',
    capture_environment: { extension_version: '0.0.44',
      viewport: { width: 1536, height: 730 } },
    header: null, footer: null,
    interactions: { items: [], counts_by_kind: {} },
    pages: [{ sections: [
      sec('Verified Hero', 0.95, 0),
      sec('Minor Uncertainty Band', 0.8, 400),
      sec('Verify Band', 0.54, 800),
      blockedSec()
    ] }] };
}

test('band boundaries exact', function () {
  assert.equal(gate.bandOf(1), 'verified');
  assert.equal(gate.bandOf(0.9), 'verified');
  assert.equal(gate.bandOf(0.89), 'minor-uncertainty');
  assert.equal(gate.bandOf(0.7), 'minor-uncertainty');
  assert.equal(gate.bandOf(0.69), 'verify-first');
  assert.equal(gate.bandOf(0.4), 'verify-first');
  assert.equal(gate.bandOf(0.39), 'blocked');
  assert.equal(gate.bandOf(0), 'blocked');
  assert.equal(gate.bandOf(null), 'blocked');
  assert.equal(gate.normalizeScore(95), 0.95);
  assert.equal(gate.normalizeScore('High'), 0.9);
  assert.equal(gate.normalizeScore(undefined), null);
});

test('gate lines carry the contract wording', function () {
  assert.ok(/verified instruction/
    .test(gate.gateLine('S', 0.95)));
  assert.ok(/minor uncertainty/
    .test(gate.gateLine('S', 0.8)));
  var verify = gate.gateLine('S', 0.54);
  assert.ok(/VERIFY FIRST/.test(verify));
  assert.ok(/screenshot/.test(verify));
  var blocked = gate.gateLine('S', 0.32);
  assert.ok(/Not Detected/.test(blocked));
  assert.ok(/Section Map decision/.test(blocked));
  assert.ok(/No confirmed Elementor instruction/
    .test(blocked));
  assert.ok(gate.ruleLines().join('\n')
    .indexOf('Never convert uncertain detection ' +
      'into confirmed Elementor instructions') !== -1);
});

test('band counts sections and components', function () {
  var counts = gate.bandCounts(fixture().pages[0].sections);
  assert.equal(counts.sections.verified, 1);
  assert.equal(counts.sections['minor-uncertainty'], 1);
  assert.equal(counts.sections['verify-first'], 1);
  assert.equal(counts.sections.blocked, 1);
  assert.equal(counts.sections.total, 4);
  assert.equal(counts.components.total, 10);
  assert.ok(/Confidence gate counts: sections:/
    .test(gate.countsLine(counts)));
});

test('report shows gate counts, VERIFY FIRST, BLOCKED',
  function () {
    var text = report.buildReport(fixture(),
      { scope: 'full', auto_merge: false });
    assert.ok(/Confidence gate counts/.test(text));
    assert.ok(/VERIFY FIRST \(\d+%\): Verify Band/
      .test(text), text.slice(0, 2000));
    assert.ok(/BLOCKED \(Not Detected, \d+%\): Blocked Band/
      .test(text));
    assert.ok(/owner Section Map decision/.test(text));
  });

test('prompt gates sections, blocked gets no instruction',
  function () {
    global.PixelForgeMapper = require(path.join(ROOT,
      'extension', 'mapper.js'));
    global.PF_PACK = require(path.join(ROOT, 'extension',
      'knowledge', 'pack-knowledge.js'));
    for (var i = 1; i <= 15; i++) {
      try {
        require(path.join(ROOT, 'extension', 'knowledge',
          'pack-widgets-' + i + '.js'));
      } catch (e) { /* chunk optional in test */ }
    }
    var promptGen = require(path.join(ROOT, 'extension',
      'prompt-generator.js'));
    var combined = promptGen.generateCombinedPrompt(
      fixture(), global.PF_PACK, { auto_merge: false });
    var text = combined.text;
    assert.ok(/Confidence gate \(mandatory, PF7-022\)/
      .test(text));
    assert.ok(text.indexOf('Never convert uncertain ' +
      'detection into confirmed Elementor ' +
      'instructions') !== -1);
    assert.ok(/Confidence gate counts: sections:/
      .test(text));
    assert.ok(/VERIFY FIRST: Section 3/.test(text));
    assert.ok(/screenshot/.test(text));
    assert.ok(text.indexOf('Reconstruction instructions ' +
      'withheld by the confidence gate') !== -1);
    assert.ok(text.indexOf('Element instructions ' +
      'withheld by the confidence gate') !== -1);
    /* Blocked section heading text must not appear as a
     * widget instruction in part 08. */
    var part8 = text.split('Section 4 elements:')[1] || '';
    assert.ok(part8.indexOf('withheld') !== -1);
  });

test('audit doc maps nine stages and ordered fixes',
  function () {
    var doc = fs.readFileSync(path.join(ROOT, 'docs',
      'analysis-pipeline-audit.md'), 'utf8');
    ['DOM Structure Analysis', 'Visual Section Detection',
     'Component Recognition', 'Pixel Measurement Engine',
     'Asset Intelligence',
     'Interaction and Animation Analysis',
     'Responsive Intelligence',
     'Elementor Translation Engine',
     'Visual QA and Confidence Validation',
     'Ordered next fixes'].forEach(function (stage) {
      assert.ok(doc.indexOf(stage) !== -1, stage);
    });
    assert.ok(doc.indexOf('Never\nconvert uncertain') !== -1 ||
      doc.indexOf('Never convert uncertain') !== -1);
  });

test('version 0.0.44 wired in popup and worker',
  function () {
    var manifest = JSON.parse(fs.readFileSync(path.join(
      ROOT, 'extension', 'manifest.json'), 'utf8'));
    assert.equal(manifest.version, '0.0.50');
    assert.equal(manifest.version_name, '0.0.50');
    var popup = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.html'), 'utf8');
    assert.ok(popup.indexOf('confidence-gate.js') !== -1 &&
      popup.indexOf('confidence-gate.js') <
        popup.indexOf('prompt-generator.js'));
    var sw = fs.readFileSync(path.join(ROOT, 'extension',
      'background', 'service-worker.js'), 'utf8');
    assert.ok(sw.indexOf("'confidence-gate.js'") !== -1);
  });

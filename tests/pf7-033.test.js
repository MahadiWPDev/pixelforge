'use strict';
/* PF7-033 owner detail order: one H1, span heading,
 * full element detail rules, version 0.0.44. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var da = require(path.join(ROOT, 'extension',
  'detail-audit.js'));

function bp(headings) {
  return { pages: [{ sections: [{
    suggested_name: 'Hero',
    root: { type: 'section', children: headings.map(
      function (h) {
        return { type: 'heading', tag: 'h' + h[0],
          text: h[1] };
      }) }
  }] }] };
}

test('PF7-033 heading audit one H1', function () {
  var ok = da.headingAudit(bp([[1, 'Main'], [2, 'Sub']]));
  assert.equal(ok.h1_count, 1);
  assert.equal(ok.verdict, 'ok');
  var multi = da.headingAudit(bp(
    [[1, 'Line one'], [1, 'Line two'], [2, 'Sub']]));
  assert.equal(multi.h1_count, 2);
  assert.equal(multi.verdict, 'multiple-h1');
  assert.equal(multi.actions[0].build_level, 1);
  assert.equal(multi.actions[1].build_level, 2);
  assert.equal(multi.actions[1].changed, true);
  var none = da.headingAudit(bp([[2, 'Only']]));
  assert.equal(none.verdict, 'no-h1');
  assert.equal(none.actions[0].build_level, 1);
});

test('PF7-033 detail lines cover owner order', function () {
  var text = da.detailLines(bp([[1, 'A'], [1, 'B']]))
    .join('\n');
  assert.match(text, /exactly ONE H1/);
  assert.match(text, /captured H1 count: 2/);
  assert.match(text, /ONE heading widget, never two/);
  assert.match(text, /span inside the same heading/);
  assert.match(text, /Button and pill: background/);
  assert.match(text, /hover effect/);
  assert.match(text, /entrance animation/);
  assert.match(text, /box width px, font size, text width/);
  assert.match(text, /alignment \(left, center or right/);
  assert.match(text, /exact line count/);
  assert.match(text, /Paragraph \/ text-editor: measured width/);
  assert.match(text, /DISPLAYED box/);
  assert.match(text, /colour card or shade/);
  assert.match(text, /Row space and column space/);
  assert.ok(text.indexOf('—') === -1);
});

test('PF7-033 wiring and version', function () {
  var manifest = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
  ['extension/popup.html',
   'extension/background/service-worker.js',
   'extension/prompt-generator.js',
   'extension/scan-report.js'].forEach(function (f) {
    assert.match(fs.readFileSync(path.join(ROOT, f),
      'utf8'), /detail-audit/);
  });
  assert.match(fs.readFileSync(path.join(ROOT,
    'extension/content/capture.js'), 'utf8'),
    /EXTENSION_VERSION = '0\.0\.44'/);
});

'use strict';
/* PF7-043 YouTube retry: 429 videos fetched slowly, craft learned. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

test('PF7-043 playbook carries retried video craft', function () {
  var playbook = require(path.join(ROOT, 'extension',
    'decision-playbook.js'));
  var text = playbook.playbookLines().join('\n');
  assert.match(text, /More YouTube-learned craft \(PF7-043/);
  assert.match(text, /3YG3XLmBX4A, DSU9DlcDu90, QdxyP4SP-Bo/);
  assert.match(text, /new background usually means a\s+new section/);
  assert.match(text, /Shape divider top or bottom/);
  assert.match(text, /position\s+absolute with horizontal and vertical orientation/);
  assert.match(text, /z-index ordering/);
  assert.match(text, /overflow hidden clips/);
  assert.match(text, /staggered\s+delays such as 0, 150, 300ms/);
  assert.match(text, /Hide on tablet or\s+mobile/);
  assert.match(text, /Negative margin/);
  assert.match(text, /HTML\s+widget Custom CSS trick/);
  assert.match(text, /HTML widget never/);
  assert.doesNotMatch(text, /—|–/);
});

test('PF7-043 doc honest, LyP0 later learned PF7-044, version 0.0.44', function () {
  var docs = fs.readFileSync(path.join(ROOT, 'docs',
    'youtube-knowledge.md'), 'utf8');
  assert.match(docs, /Master the Basics in Only 15/);
  assert.match(docs, /Jim Fahad Digital/);
  assert.match(docs, /Full 2026\s+Update/);
  assert.match(docs, /LyP0hufezJ4[\s\S]{0,300}429/);
  assert.match(docs, /transcribed locally in full/);
  var manifest = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
});

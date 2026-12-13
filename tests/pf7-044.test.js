'use strict';
/* PF7-044 YouTube finish: LyP0 learned via local audio transcription. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

test('PF7-044 playbook carries LyP0 craft', function () {
  var playbook = require(path.join(ROOT, 'extension',
    'decision-playbook.js'));
  var text = playbook.playbookLines().join('\n');
  assert.match(text, /More YouTube-learned craft \(PF7-044/);
  assert.match(text, /LyP0hufezJ4, Saddam Kassim/);
  assert.match(text, /direction '?\s*\+?\s*'?is a decision|direction/);
  assert.match(text, /justify content centre plus align items centre/);
  assert.match(text, /align-self overrides/);
  assert.match(text, /slideshow/);
  assert.match(text, /overlay colour or image sits over/);
  assert.match(text, /icon position '?\s*\+?\s*'?start or end|icon position/);
  assert.match(text, /max-width caps the image/);
  assert.match(text, /custom thumbnail/);
  assert.doesNotMatch(text, /—|–/);
});

test('PF7-044 doc honest, Ali still pending, version 0.0.50', function () {
  var docs = fs.readFileSync(path.join(ROOT, 'docs',
    'youtube-knowledge.md'), 'utf8');
  assert.match(docs, /LyP0hufezJ4[\s\S]{0,400}transcribed locally in full/);
  assert.match(docs, /z-okmE4InUE[\s\S]{0,600}429/);
  assert.match(docs, /fine technique is still NOT learned/);
  assert.match(docs, /Elementor\s+Animation/);
  var manifest = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.50');
  assert.equal(manifest.version_name, '0.0.50');
});

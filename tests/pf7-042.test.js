'use strict';
/* PF7-042 YouTube knowledge distilled into playbook. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

test('PF7-042 playbook carries YouTube craft', function () {
  var playbook = require(path.join(ROOT, 'extension',
    'decision-playbook.js'));
  var text = playbook.playbookLines().join('\n');
  assert.match(text, /YouTube-learned Elementor craft \(PF7-042/);
  assert.match(text, /global colours and global fonts/);
  assert.match(text, /Content width is set once in Site/);
  assert.match(text, /menu\s+breakpoint/);
  assert.match(text, /Image Box or Icon Box/);
  assert.match(text, /Advanced Positioning/);
  assert.match(text, /custom\s+percent such as 33\.3/);
  assert.match(text, /Margin is space\s+outside/);
  assert.match(text, /Min-height in px or\s+vh/);
  assert.match(text, /cover fills\s+and crops, contain/);
  assert.match(text, /inherit downward/);
  assert.match(text, /reverse columns on mobile/);
  assert.match(text, /paste style applies settings without changing/);
  assert.match(text, /save a repeated section as a\s+template/);
  assert.match(text, /CSS ID/);
  assert.doesNotMatch(text, /—|–/);
});

test('PF7-042 youtube doc honest, version 0.0.50', function () {
  var docs = fs.readFileSync(path.join(ROOT, 'docs',
    'youtube-knowledge.md'), 'utf8');
  assert.match(docs, /PLZyp9H25CboE6dhe7MnUxUdp4zU7OsNSe/);
  assert.match(docs, /Building the Design System/);
  assert.match(docs, /z-okmE4InUE/);
  assert.match(docs, /LyP0hufezJ4/);
  assert.match(docs, /DSU9DlcDu90/);
  assert.match(docs, /3YG3XLmBX4A/);
  assert.match(docs, /QdxyP4SP-Bo/);
  assert.match(docs, /429/);
  assert.match(docs, /No frame/);
  var manifest = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.50');
  assert.equal(manifest.version_name, '0.0.50');
});

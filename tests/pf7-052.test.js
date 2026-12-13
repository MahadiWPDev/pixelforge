'use strict';
/* PF7-052 (0.0.50): two brains, two prompts, Atomic
 * included, 30 techniques, 8 prompt defects. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var mixer = require(path.join(ROOT, 'extension',
  'atomic-mixer.js'));
var capability = require(path.join(ROOT, 'extension',
  'capability-engine.js'));

test('PF7-052 two brains separate decisions', function () {
  var classic = mixer.classicBrainLines(
    { suggested_name: 'Hero' }, null).join('\n');
  var atomic = mixer.atomicBrainLines(
    { suggested_name: 'Hero' }, null).join('\n');
  assert.match(classic, /CLASSIC BRAIN/);
  assert.match(classic, /classic Elementor\/Pro/);
  assert.doesNotMatch(classic, /e-heading/);
  assert.match(atomic, /ATOMIC BRAIN/);
  assert.match(atomic, /e-heading/);
  assert.match(atomic, /global class/);
  assert.match(atomic, /Interactions/);
  assert.equal(mixer.ATOMIC_WIDGETS.length, 23);
});

test('PF7-052 30 techniques with sources', function () {
  assert.equal(mixer.TECHNIQUES.length, 30);
  mixer.TECHNIQUES.forEach(function (t, i) {
    assert.equal(t[0], i + 1);
    assert.ok(t[2].length > 5, 'source video id');
    assert.ok(t[4].length > 30, 'instruction');
  });
  var lines = mixer.techniqueLines(
    { suggested_name: 'Reviews carousel' },
    { tag: 'section', class_names: ['carousel'],
      children: [], styles: {} }).join('\n');
  assert.match(lines, /Technique 12/);
  assert.match(lines, /Technique 22/);
});

test('PF7-052 capability Atomic accepted, HTML refused',
  function () {
    assert.equal(capability.decide('font-size', '48px',
      'e-heading').outcome, 'native');
    assert.equal(capability.decide('box-shadow',
      '0 1px 2px #000, 0 8px 24px #000',
      'e-button').outcome, 'customCSS');
    assert.equal(capability.decide('color', '#fff',
      'e-nope').outcome, 'notDetected');
    assert.equal(capability.decide('color', '#fff',
      'html').outcome, 'notDetected');
  });

test('PF7-052 visual method and wiring', function () {
  assert.match(mixer.VISUAL_METHOD.join('\n'),
    /screenshot the whole page/);
  assert.match(mixer.VISUAL_METHOD.join('\n'),
    /never shrunk/);
  var popup = fs.readFileSync(path.join(ROOT,
    'extension', 'popup.html'), 'utf8');
  ['btn-copy', 'btn-copy-atomic',
   'atomic-mixer.js'].forEach(function (n) {
    assert.ok(popup.includes(n), n);
  });
  var pill = fs.readFileSync(path.join(ROOT,
    'extension', 'pill', 'pill.js'), 'utf8');
  assert.match(pill, /Copy Prompt/);
  assert.match(pill, /Copy Atomic Prompt/);
  var worker = fs.readFileSync(path.join(ROOT,
    'extension', 'background', 'service-worker.js'),
    'utf8');
  assert.ok(worker.includes('atomic-mixer.js'));
});

test('PF7-052 version 0.0.50 permissions unchanged',
  function () {
    var manifest = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'extension', 'manifest.json'),
      'utf8'));
    assert.equal(manifest.version, '0.0.50');
    assert.equal(manifest.version_name, '0.0.50');
    assert.deepEqual(manifest.permissions.sort(),
      ['activeTab', 'debugger', 'scripting', 'storage']);
  });

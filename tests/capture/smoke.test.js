'use strict';
/* A1 placeholder/smoke test: proves the Node built-in test runner layout
 * works with zero dependencies before any real assertion existed. Kept as
 * the canary that test discovery itself is healthy. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

test('test layout exists (fixtures/ and capture/)', function () {
  var testsDir = path.join(__dirname, '..');
  assert.ok(fs.statSync(path.join(testsDir, 'fixtures')).isDirectory());
  assert.ok(fs.statSync(path.join(testsDir, 'capture')).isDirectory());
});

test('extension version stays 0.0.02', function () {
  var manifest = JSON.parse(fs.readFileSync(
    path.join(__dirname, '..', '..', 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.2');
  assert.equal(manifest.version_name, '0.0.02');
  assert.equal(manifest.manifest_version, 3);
});

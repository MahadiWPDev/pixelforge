'use strict';
/* PF7-020 content replacement (owner order 2026-12-12):
 * design copied exactly, content adapted to target brand.
 * Source brand tokens, phones and emails form a REPLACE
 * list; source text is placeholder, never publishable. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var gen = require(path.join(ROOT, 'extension',
  'prompt-generator.js'));

function blueprint() {
  return {
    source: { url: 'https://mtsmoving.com/',
      title: 'Long Distance Movers Canada | MTS Moving' },
    header: { root: { type: 'container', children: [
      { type: 'image', alt: 'MTS Moving logo',
        children: [] },
      { type: 'link', text: '+1 (888) 853-9711',
        href: 'tel:+18888539711', children: [] }
    ] } },
    footer: { root: { type: 'container', children: [
      { type: 'text',
        text: 'MTS Moving and Storage Inc. ' +
          'hello@mtsmoving.com',
        children: [] }
    ] } },
    pages: [{ sections: [{
      id: 's1', type: 'section',
      suggested_name: 'Why is MTS Moving different?',
      root: { type: 'container', children: [
        { type: 'heading',
          text: 'Why is MTS Moving different?',
          children: [] },
        { type: 'text',
          text: 'Call MTS at 888-853-9711 today.',
          children: [] }
      ] }
    }] }]
  };
}

test('brand tokens, phones and emails detected', function () {
  var found = gen.detectBrandTokens(blueprint());
  assert.ok(found.brands.some(function (b) {
    return /MTS/.test(b);
  }), 'brands: ' + found.brands.join(','));
  assert.ok(found.phones.length >= 1,
    'phones: ' + found.phones.join(','));
  assert.ok(found.emails.indexOf(
    'hello@mtsmoving.com') !== -1);
});

test('content replacement lines carry REPLACE list and rules',
  function () {
    var lines = gen.contentReplacementLines(
      { blueprint: blueprint() }).join('\n');
    assert.match(lines, /Content replacement/);
    assert.match(lines,
      /Design is copied exactly; content is adapted/);
    assert.match(lines, /REPLACE list/);
    assert.match(lines, /MTS/);
    assert.match(lines, /853-9711/);
    assert.match(lines, /hello@mtsmoving\.com/);
    assert.match(lines,
      /Never publish source brand text/);
    assert.match(lines, /zero matches is the pass/);
    assert.match(lines, /\[Target brand\]/);
    assert.match(lines, /same line count/);
    assert.match(lines,
      /Existing text already on the target page/);
  });

test('no brand detected stays honest', function () {
  var bp = { source: { url: 'https://example.com/',
      title: '' },
    pages: [{ sections: [] }] };
  var lines = gen.contentReplacementLines(
    { blueprint: bp }).join('\n');
  assert.match(lines, /Not Detected/);
  assert.match(lines, /still replace any source brand/);
});

test('rewrite form table with entered target brand',
  function () {
    var lines = gen.contentReplacementLines({
      blueprint: blueprint(),
      options: { target_brand_name: 'Global Transport' }
    }).join('\n');
    assert.match(lines, /Content Rewrite form/);
    assert.match(lines,
      /Target brand \/ domain entered by the owner: "Global Transport"/);
    assert.match(lines, /\| # \| Where \| Source text/);
    assert.match(lines,
      /Why is MTS Moving different\?/);
    assert.match(lines,
      /Rewrite for Global Transport: same meaning/);
    assert.match(lines, /same line count/);
    assert.match(lines, /\[Target phone\]/);
    var blocks = gen.collectContentBlocks(blueprint());
    assert.ok(blocks.length >= 3);
    assert.ok(blocks.some(function (b) {
      return b.location === 'Header';
    }));
  });

test('empty target box: builder uses own site name',
  function () {
    var lines = gen.contentReplacementLines(
      { blueprint: blueprint(), options: {} }).join('\n');
    assert.match(lines, /not entered\. Use the target site name/);
    assert.match(lines, /read the name from your own/);
  });

test('target input in popup and pill, stored locally',
  function () {
    var html = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.html'), 'utf8');
    assert.match(html, /id="target-brand"/);
    var popup = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.js'), 'utf8');
    assert.match(popup, /pf_target_brand/);
    assert.match(popup, /target_brand_name/);
    var pill = fs.readFileSync(path.join(ROOT,
      'extension', 'pill', 'pill.js'), 'utf8');
    assert.match(pill, /pf-target-brand/);
    assert.match(pill, /PF_SAVE_TARGET_BRAND/);
    var worker = fs.readFileSync(path.join(ROOT,
      'extension', 'background', 'service-worker.js'),
      'utf8');
    assert.match(worker, /PF_GET_TARGET_BRAND/);
    assert.match(worker, /pf_target_brand/);
  });

test('version is 0.0.50', function () {
  var manifest = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.50');
  assert.equal(manifest.version_name, '0.0.50');
});

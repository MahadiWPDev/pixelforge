'use strict';
/* PF7-039 radius justify check: pattern measured, not blanket. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

function mtsBlueprint() {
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
  bp.header = null; bp.footer = null;
  bp.viewport = { width: 1440, height: 900 };
  bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
  var section = bp.pages[0].sections[0];
  section.suggested_name = 'Service Areas';
  section.root.bbox = { x: 0, y: 0, width: 1400,
    height: 560 };
  section.root.styles = {
    'max-width': '1400px',
    'padding-top': '80px', 'padding-bottom': '80px',
    'padding-left': '24px', 'padding-right': '24px',
    'background-color': 'rgb(255, 255, 255)'
  };
  var imgCol = {
    id: 'cmp-imgcol', type: 'container', tag: 'div',
    text: '', parent_id: section.root.id,
    class_names: [],
    bbox: { x: 24, y: 80, width: 746, height: 443 },
    styles: {},
    children: [
      { id: 'cmp-img', type: 'image', tag: 'img',
        text: '', alt: 'Truck',
        parent_id: 'cmp-imgcol', class_names: [],
        children: [],
        bbox: { x: 24, y: 80, width: 746, height: 419 },
        styles: { 'object-fit': 'cover',
          'object-position': 'center',
          'border-radius': '12px', 'border-top-left-radius': '12px', 'border-top-right-radius': '12px', 'border-bottom-right-radius': '0px', 'border-bottom-left-radius': '0px' },
        media: { kind: 'image',
          intrinsic: { width: 1492, height: 838 },
          rendered: { width: 746, height: 419 } } }
    ]
  };
  var textCol = {
    id: 'cmp-textcol', type: 'container', tag: 'div',
    text: '', parent_id: section.root.id,
    class_names: [],
    bbox: { x: 914, y: 80, width: 461, height: 419 },
    styles: {},
    children: [
      { id: 'cmp-h', type: 'heading', tag: 'h2',
        text: 'Service Areas', parent_id: 'cmp-textcol',
        class_names: [], children: [],
        bbox: { x: 914, y: 80, width: 461, height: 58 },
        styles: { 'font-size': '48px',
          'line-height': '58px', 'font-weight': '800',
          color: 'rgb(21, 22, 26)',
          'text-align': 'left' } },
      { id: 'cmp-p', type: 'text', tag: 'p',
        text: 'Trusted long-distance moving.',
        parent_id: 'cmp-textcol', class_names: [],
        children: [],
        bbox: { x: 914, y: 160, width: 461, height: 56 },
        styles: { 'font-size': '18px',
          'line-height': '28px',
          color: 'rgb(108, 109, 111)',
          'text-align': 'left' } },
      { id: 'cmp-btn', type: 'button', tag: 'a',
        text: 'Request a Callback',
        parent_id: 'cmp-textcol', class_names: ['btn'],
        children: [],
        bbox: { x: 914, y: 420, width: 218, height: 58 },
        styles: { 'font-size': '16px',
          'background-color': 'rgb(228, 35, 33)',
          color: 'rgb(255, 255, 255)',
          'border-radius': '29px' } }
    ]
  };
  textCol.children.push(
    { id: 'cmp-topstrip', type: 'container', tag: 'div',
      text: 'Verified Review', parent_id: 'cmp-textcol',
      class_names: ['card-badge-label'], children: [],
      bbox: { x: 914, y: 240, width: 300, height: 36 },
      styles: { 'background-color': 'rgb(228, 35, 33)',
        'border-top-left-radius': '18px',
        'border-top-right-radius': '18px',
        'border-bottom-right-radius': '0px',
        'border-bottom-left-radius': '0px' } },
    { id: 'cmp-botstrip', type: 'container', tag: 'div',
      text: 'Footer strip', parent_id: 'cmp-textcol',
      class_names: ['card-footer-strip'], children: [],
      bbox: { x: 914, y: 300, width: 300, height: 36 },
      styles: { 'background-color': 'rgb(21, 22, 26)',
        'border-top-left-radius': '0px',
        'border-top-right-radius': '0px',
        'border-bottom-right-radius': '18px',
        'border-bottom-left-radius': '18px' } });
  section.root.children = [imgCol, textCol];
  return { prompt: prompt, pack: pack, bp: bp };
}




test('PF7-039 radius justify check patterns', function () {
  var ctx = mtsBlueprint();
  var text = ctx.prompt.generateSectionPrompt(ctx.bp, ctx.pack,
    { now: '2026-12-12T13:21:00.000Z' });
  assert.match(text, /RADIUS JUSTIFY CHECK/);
  assert.match(text, /two corners rounded \(top-left \+ top-right\)/);
  assert.match(text, /all four corners, two corners, one corner, or none/);
  assert.match(text, /never apply a top-only or bottom-only pattern by blanket rule/);
  assert.match(text, /pattern is a detection result, not an assumption/);
  assert.match(text, /STEP 6:[\s\S]*RADIUS JUSTIFY CHECK against the reference/);
  assert.match(text, /STEP 9, VERIFY[\s\S]*radius pattern on every element \(all four corners, two, one, or none/);
});

test('PF7-039 version 0.0.50', function () {
  var manifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.50');
  assert.equal(manifest.version_name, '0.0.50');
});

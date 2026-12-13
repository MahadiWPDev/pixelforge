'use strict';
/* PF7-037 container tree: mother + two direct children = 3, never 4, no wrapper; single column = 1. */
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
          'border-radius': '12px' },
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
  section.root.children = [imgCol, textCol];
  return { prompt: prompt, pack: pack, bp: bp };
}


test('PF7-037 two-column tree total 3, no wrapper', function () {
  var ctx = mtsBlueprint();
  var text = ctx.prompt.generateSectionPrompt(ctx.bp, ctx.pack,
    { now: '2026-12-12T12:00:00.000Z' });
  var head = text.split('\n').slice(0, 30).join('\n');
  assert.match(head, /Container tree \(exact, total 3 containers\): 1 mother container \(row\) > 2 child containers directly inside it \(left child = column 1, right child = column 2\)/);
  assert.match(head, /No extra wrapper container between the mother and the children; never 4 containers/);
  assert.match(head, /STEP 2: Create ONE mother container only/);
  assert.match(head, /STEP 3:[\s\S]*If the tree says total 3, add exactly TWO child containers directly inside the mother/);
  assert.match(text, /Container structure \(exact tree, total 3 containers\): ONE mother container/);
  assert.ok(!/no child containers, because/.test(text));
});

test('PF7-037 single column tree total 1', function () {
  var ctx = mtsBlueprint();
  var sec = ctx.bp.pages[0].sections[0];
  sec.root.children = [sec.root.children[1]];
  var text = ctx.prompt.generateSectionPrompt(ctx.bp, ctx.pack,
    { now: '2026-12-12T12:00:00.000Z' });
  assert.match(text, /Container tree \(exact, total 1 container\): 1 mother container only/);
  assert.match(text, /Container structure \(exact tree, total 1 container\)/);
});

test('PF7-037 version 0.0.50', function () {
  var manifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.50');
  assert.equal(manifest.version_name, '0.0.50');
});

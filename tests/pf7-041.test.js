'use strict';
/* PF7-041 Elementor structure knowledge: card grid. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

function gridBlueprint() {
  var harness = require('./capture/knowledge-harness');
  var assetHarness = require('./capture/asset-harness');
  global.PixelForgeMapper = require(path.join(ROOT,
    'extension', 'mapper.js'));
  global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
  require(path.join(ROOT, 'extension', 'privacy.js'));
  global.PixelForgeAssets = require(path.join(ROOT,
    'extension', 'asset-library.js'));
  global.PixelForgeDecisionPlaybook = require(path.join(
    ROOT, 'extension', 'decision-playbook.js'));
  var prompt = require(path.join(ROOT, 'extension',
    'prompt-generator.js'));
  var pack = harness.loadRuntimePack();
  var bp = JSON.parse(JSON.stringify(
    assetHarness.fabricatedAssetBlueprint()));
  bp.header = null; bp.footer = null;
  bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
  var section = bp.pages[0].sections[0];
  section.suggested_name = 'Our Services';
  section.root.bbox = { x: 0, y: 0, width: 1140,
    height: 900 };
  section.root.styles = {
    'padding-top': '80px', 'padding-bottom': '80px',
    'padding-left': '0px', 'padding-right': '0px',
    'background-color': 'rgb(255, 255, 255)' };
  var kids = [{ id: 'h', type: 'heading', tag: 'h2',
    text: 'Our Services', parent_id: section.root.id,
    class_names: [], children: [],
    bbox: { x: 0, y: 80, width: 1140, height: 58 },
    styles: { 'font-size': '48px', 'font-weight': '800' } }];
  var gridKids = [];
  for (var i = 0; i < 6; i++) {
    var col = i % 3, row = Math.floor(i / 3);
    gridKids.push({ id: 'card' + i, type: 'card',
      tag: 'div', text: 'Service ' + (i + 1),
      parent_id: 'grid', class_names: ['service-card'],
      children: [],
      bbox: { x: col * 388, y: 178 + row * 324,
        width: 364, height: 300 },
      styles: { 'border-radius': '18px' } });
  }
  kids.push({ id: 'grid', type: 'container', tag: 'div',
    text: '', parent_id: section.root.id,
    class_names: ['cards-grid'], children: gridKids,
    bbox: { x: 0, y: 178, width: 1140, height: 624 },
    styles: {} });
  section.root.children = kids;
  return { prompt: prompt, pack: pack, bp: bp };
}

test('PF7-041 BUILD SPEC card grid tree exact', function () {
  var c = gridBlueprint();
  var text = c.prompt.generateSectionPrompt(c.bp, c.pack,
    { now: '2026-12-13T01:08:00.000Z' });
  var spec = text.split('\n').slice(0, 40).join('\n');
  assert.match(spec, /Card grid: 6 cards, 3 columns per row, 2 row/);
  assert.match(spec, /card box 364px x 300px/);
  assert.match(spec, /same aspect ratio 1\.21 \/ 1/);
  assert.match(spec, /column gap 24px, row gap 24px/);
  assert.match(spec, /Container tree \(exact, card grid\)/);
  assert.match(spec, /heading first directly inside the same parent \(no heading container\)/);
  assert.match(spec, /1 Grid container directly inside the parent/);
  assert.match(spec, /Structural containers total 2 plus the cards/);
  assert.match(spec, /no nested wrapper before the cards/);
  assert.match(spec, /Heading to grid space: 40px measured/);
  assert.match(spec, /heading margin-bottom or the Grid margin-top/);
  assert.match(spec, /bold plain-text See More \/ Read More/);
  assert.match(spec, /click expands that card taller accordion-style/);
  assert.match(text, /STEP 3:[\s\S]*ONE Grid container directly inside the parent/);
});

test('PF7-041 structure playbook A to Z', function () {
  var playbook = require(path.join(ROOT, 'extension',
    'decision-playbook.js'));
  var text = playbook.playbookLines().join('\n');
  assert.match(text, /Elementor structure A to Z \(PF7-041\)/);
  assert.match(text, /ONE Grid container/);
  assert.match(text, /No container for the heading/);
  assert.match(text, /columns per row/);
  assert.match(text, /same aspect ratio on every card/);
  assert.match(text, /heading margin-bottom or the grid margin-top/);
  assert.match(text, /Carousel:/);
  assert.match(text, /Form:/);
  assert.match(text, /Header and footer:/);
  assert.match(text, /bold plain-text See More or Read More/);
  assert.doesNotMatch(text, /—|–/);
  var docs = fs.readFileSync(path.join(ROOT, 'docs',
    'elementor-structure-playbook.md'), 'utf8');
  assert.match(docs, /docs\/youtube-knowledge\.md/);
  var manifest = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
});

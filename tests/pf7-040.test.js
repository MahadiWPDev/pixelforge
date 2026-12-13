'use strict';
/* PF7-040 decision playbook: Muse thinking as knowledge. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

function ctx() {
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
  return { prompt: prompt, pack: pack, bp: bp };
}

test('PF7-040 playbook module covers every decision', function () {
  var playbook = require(path.join(ROOT, 'extension',
    'decision-playbook.js'));
  var text = playbook.playbookLines().join('\n');
  assert.match(text, /Decision playbook \(PF7-040/);
  assert.match(text, /Identify the section before building/);
  assert.match(text, /Level 2 content groups/);
  assert.match(text, /HTML structure first/);
  assert.match(text, /authored CSS/);
  assert.match(text, /computed values and rendered boxes/);
  assert.match(text, /screenshot verify/);
  assert.match(text, /never averaged away/);
  assert.match(text, /total 3 containers, never 4/);
  assert.match(text, /mother only, total 1/);
  assert.match(text, /displayed box/);
  assert.match(text, /never the natural resolution/);
  assert.match(text, /Radius justify check/);
  assert.match(text, /300ms where the reference uses 300ms/);
  assert.match(text, /500ms where it uses 500ms/);
  assert.match(text, /never one blanket value/);
  assert.match(text, /Exactly one H1 per page/);
  assert.match(text, /words are rewritten for the target brand/);
  assert.match(text, /Confidence gate/);
  assert.match(text, /40-69% VERIFY FIRST/);
  assert.match(text, /Lightweight output/);
  assert.match(text, /no duplicate CSS/);
  assert.match(text, /lazy-loaded/);
  assert.match(text, /over 3 percent redo/);
  assert.doesNotMatch(text, /—|–/);
});

test('PF7-040 prompt carries playbook and STEP 7 timing',
  function () {
    var c = ctx();
    var text = c.prompt.generate(c.bp, c.pack,
      { now: '2026-12-12T19:24:00.000Z' });
    assert.match(text, /Decision playbook \(PF7-040/);
    assert.match(text, /300ms where the reference uses 300ms/);
    var section = c.prompt.generateSectionPrompt(c.bp,
      c.pack, { now: '2026-12-12T19:24:00.000Z' });
    assert.match(section,
      /STEP 7:[\s\S]*300ms where the reference uses 300ms/);
    assert.match(section,
      /STEP 7:[\s\S]*never one blanket duration/);
    assert.deepEqual(c.prompt.playbookLines().length > 10,
      true);
  });

test('PF7-040 wiring popup pill docs version', function () {
  var popup = fs.readFileSync(path.join(ROOT, 'extension',
    'popup.html'), 'utf8');
  assert.ok(popup.indexOf('decision-playbook.js') !== -1 &&
    popup.indexOf('decision-playbook.js') <
    popup.indexOf('prompt-generator.js'));
  var sw = fs.readFileSync(path.join(ROOT, 'extension',
    'background', 'service-worker.js'), 'utf8');
  assert.ok(sw.indexOf("'decision-playbook.js'") !== -1 &&
    sw.indexOf("'decision-playbook.js'") <
    sw.indexOf("'prompt-generator.js'"));
  var docs = fs.readFileSync(path.join(ROOT, 'docs',
    'decision-playbook.md'), 'utf8');
  assert.match(docs, /Animation timing per element/);
  assert.match(docs, /Lightweight output/);
  assert.match(docs, /Verify loop, redo until it matches/);
  var manifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
});

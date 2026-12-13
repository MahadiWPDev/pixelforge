'use strict';
/* PF7-016 P0 visual intelligence upgrade (external evaluation
 * pasted by owner 2026-12-12): section confidence scoring with
 * Level 1/Level 2 hierarchy, candidate listing, image geometry
 * enforcement with parent-child tree and ready CSS, single
 * object-fit instruction, JSON spec summary. LV only. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var stub = require('./capture/dom-stub');
var loadCapture = require('./capture/load-capture').loadCapture;
var h = stub.h;

function rect(x, y, w, ht) {
  return { x: x, y: y, top: y, left: x, width: w, height: ht,
    right: x + w, bottom: y + ht };
}

test('section scoring: semantic band high, card-group candidate',
  function () {
    var header = h('header', { rect: rect(0, 0, 1280, 80) },
      [h('nav', { text: 'Home' })]);
    var services = h('section', {
      attrs: { 'class': 'services' },
      styles: { 'background-color': 'rgb(255,255,255)' },
      rect: rect(0, 80, 1280, 500) },
      [h('h2', { text: 'Our services', rect: rect(100, 100, 600, 40) })]);
    function card(x) {
      return h('div', { attrs: { 'class': 'card' },
        rect: rect(x, 700, 360, 200) },
        [h('h3', { text: 'Card', rect: rect(x, 710, 200, 30) })]);
    }
    var cards = h('div', { attrs: { 'class': 'cards-row' },
      styles: { 'background-color': 'rgb(240,240,240)' },
      rect: rect(0, 680, 1280, 260) },
      [card(100), card(480), card(860)]);
    var doc = stub.makeDocument([header, services, cards],
      { scrollHeight: 1000 });
    var loaded = loadCapture({ document: doc,
      window: stub.makeWindow(doc) });
    var entries = loaded.helpers.sectionRootEntries();
    var svc = entries.filter(function (e) {
      return e.tag === 'section';
    })[0];
    assert.ok(svc, 'semantic section present');
    assert.ok(svc.boundary.score >= 0.6,
      'semantic headed band high confidence, got ' +
      svc.boundary.score);
    assert.equal(svc.boundary.candidate, false);
    assert.ok(svc.boundary.evidence_weights.some(function (w) {
      return w.signal === 'semantic-boundary' &&
        w.weight === 0.34;
    }), 'semantic weight recorded');
    var cardEntry = entries[entries.length - 1];
    if (cardEntry.tag !== 'section') {
      assert.ok(cardEntry.boundary.score <= 0.45,
        'card-group capped, got ' + cardEntry.boundary.score);
      assert.equal(cardEntry.boundary.candidate, true);
      assert.equal(cardEntry.boundary.review_status,
        'need-review');
      assert.equal(cardEntry.boundary.hierarchy_level,
        'level-2-content-group-candidate');
    }
  });

function promptFor(fit, intrinsic) {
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
  bp.viewport = { width: 1280, height: 900 };
  bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
  var section = bp.pages[0].sections[0];
  section.boundary = { kind: 'generic', score: 0.4,
    confidence: 0.4, candidate: true,
    review_status: 'need-review',
    basis: ['generic container (+0.20)'] };
  section.root.bbox = { x: 0, y: 0, width: 1140, height: 700 };
  var img = {
    id: 'cmp-img', type: 'image', tag: 'img', text: '',
    alt: 'Truck', parent_id: section.root.id, children: [],
    class_names: [], bbox: { x: 0, y: 0, width: 460, height: 300 },
    styles: { 'object-fit': fit,
      'object-position': 'center', 'border-radius': '16px',
      'max-width': '460px', height: 'auto' },
    media: { kind: 'image', intrinsic: intrinsic,
      rendered: { width: 460, height: 300 } }
  };
  section.root.children = [img];
  return prompt.generate(bp, pack,
    { now: '2026-12-12T12:00:00.000Z' });
}

test('image spec, tree, ready CSS, candidate, JSON summary',
  function () {
    var text = promptFor('cover',
      { width: 1200, height: 600 });
    assert.ok(text.includes('Image geometry spec'));
    assert.ok(text.includes('parent container width 1140px'));
    assert.ok(text.includes('40.35% of parent'));
    assert.ok(text.includes('Parent-child build tree'));
    assert.ok(text.includes('Image order: insert the Image widget'));
    assert.ok(text.includes('selector img { width: min(460px, 100%); ' +
      'max-width: 460px; height: auto;'));
    assert.ok(text.includes('aspect-ratio: 1.53 / 1'));
    assert.ok(text.includes('object-fit: cover'));
    assert.ok(text.includes('never fix the height in px at ' +
      'every breakpoint'));
    assert.ok(text.includes('CANDIDATE section (confidence ' +
      'score 0.4, need-review)'));
    assert.ok(text.includes('Level 2 content groups'));
    var m = /JSON spec summary[\s\S]*?```json\n(\{.*\})\n```/
      .exec(text);
    assert.ok(m, 'JSON spec block present');
    var spec = JSON.parse(m[1]);
    assert.equal(spec.totals.sections, 1);
    assert.equal(spec.totals.candidate_sections, 1);
    assert.equal(spec.totals.images, 1);
    assert.equal(spec.sections[0].images[0].object_fit,
      'cover');
    /* Single-fit: cover crops, no full-visible claim for it. */
    assert.ok(text.includes('crops the left and right') ||
      text.includes('crops the top and bottom'));
    assert.ok(!text.includes('full image stays visible'));
  });

test('contain shows full image, fill warns distortion',
  function () {
    var contain = promptFor('contain',
      { width: 1200, height: 600 });
    assert.ok(contain.includes('shows the full'));
    assert.ok(!contain.includes('distortion warning, the ' +
      'image is neither'));
    var fill = promptFor('fill', { width: 1200, height: 600 });
    assert.ok(fill.includes('distortion warning'));
    assert.ok(fill.includes('object-fit: fill'));
  });

test('report lists candidates and JSON spec', function () {
  var report = require(path.join(ROOT,
    'extension/scan-report.js'));
  var bp = JSON.parse(fs.readFileSync(path.join(ROOT,
    'tests/capture/baseline-blueprint.json'), 'utf8'));
  bp.pages[0].sections[1].boundary = { score: 0.4,
    candidate: true, review_status: 'need-review',
    basis: ['card-group only (+0.20)'] };
  bp.pages[0].sections[0].boundary = { score: 0.9,
    candidate: false, basis: ['semantic (+0.34)'] };
  bp.pages[0].sections[2].boundary = { score: 0.8,
    candidate: false, basis: ['semantic (+0.34)'] };
  var text = report.buildReport(bp, { scope: 'full', auto_merge: false,
    generated_at: '2026-12-12T00:00:00.000Z',
    extension_version: '0.0.44' });
  assert.ok(text.includes('Candidate sections: 3 detected, ' +
    '2 high-confidence, 1 need-review'));
  assert.ok(text.includes('NEED REVIEW: Services (score 0.4)'));
  assert.ok(text.includes('card-group only'));
  assert.ok(text.includes('## JSON spec summary'));
  var m = /## JSON spec summary[\s\S]*?```json\n(\{.*\})\n```/
    .exec(text);
  assert.ok(m);
  var spec = JSON.parse(m[1]);
  assert.equal(spec.totals.candidate_sections, 1);
  assert.equal(spec.sections[1].candidate, true);
});

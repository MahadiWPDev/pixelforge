'use strict';
/* PF7-017 (owner order 2026-12-12, three evaluations):
 * Section Map confirm, ancestor clipping chain for images,
 * per-section hifi node budget. LV only. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var sectionMap = require(path.join(ROOT, 'extension',
  'section-map.js'));
var stub = require('./capture/dom-stub');
var loadCapture = require('./capture/load-capture')
  .loadCapture;
var h = stub.h;

function fakeBlueprint() {
  function sec(id, name, score, candidate, y) {
    return {
      id: id, suggested_name: name, type: 'section',
      confidence: 0.8,
      boundary: { score: score, candidate: candidate,
        review_status: candidate ? 'need-review'
          : 'high-confidence', basis: [] },
      bbox: { x: 0, y: y, width: 1140, height: 400 },
      component_count: 5,
      root: { id: id + '-root', bbox: { x: 0, y: y,
        width: 1140, height: 400 }, children: [],
        child_ids: [] }
    };
  }
  return {
    schema_version: '1.0',
    header: null, footer: null,
    pages: [{ sections: [
      sec('s1', 'Hero', 0.92, false, 0),
      sec('s2', 'Services', 0.88, false, 400),
      sec('s3', 'Card row', 0.4, true, 800),
      sec('s4', 'FAQ', 0.85, false, 1200)
    ] }]
  };
}

test('section map lists confidence and candidates',
  function () {
    var map = sectionMap.buildSectionMap(fakeBlueprint());
    assert.equal(map.detected_count, 4);
    assert.equal(map.high_confidence, 3);
    assert.equal(map.need_review, 1);
    assert.equal(map.entries[2].candidate, true);
    assert.equal(map.entries[2].score, 0.4);
    assert.equal(map.entries[0].can_merge, false);
    assert.equal(map.entries[2].can_merge, true);
    assert.equal(sectionMap.lockedCount(map, [2]), 3);
    assert.equal(sectionMap.lockedCount(map, [0, 2]), 3,
      'first section cannot merge up');
  });

test('apply merges into previous, locks, input untouched',
  function () {
    var bp = fakeBlueprint();
    var merged = sectionMap.applySectionMap(bp, [2]);
    assert.equal(bp.pages[0].sections.length, 4,
      'original untouched, undo is exact');
    assert.equal(merged.pages[0].sections.length, 3);
    assert.equal(merged.section_map.locked, true);
    assert.equal(merged.section_map.detected_count, 4);
    assert.equal(merged.section_map.locked_count, 3);
    assert.equal(merged.section_map.merges[0].merged_name,
      'Card row');
    assert.equal(merged.section_map.merges[0].into_name,
      'Services');
    var services = merged.pages[0].sections[1];
    assert.equal(services.merged_from.length, 1);
    assert.equal(services.root.children.length, 1);
    assert.equal(services.root.children[0].parent_id,
      's2-root');
    assert.equal(services.bbox.height, 800,
      'union bbox covers merged band');
    assert.equal(services.component_count, 10);
  });

test('section map UI present in popup and pill',
  function () {
    var html = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.html'), 'utf8');
    assert.ok(html.includes('id="section-map"'));
    assert.ok(html.includes('id="btn-lock-map"'));
    assert.ok(html.includes('section-map.js'));
    var popup = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.js'), 'utf8');
    assert.ok(popup.includes('Merge up'));
    assert.ok(popup.includes('Undo merge'));
    assert.ok(popup.includes('onLockMap'));
    var pill = fs.readFileSync(path.join(ROOT,
      'extension', 'pill', 'pill.js'), 'utf8');
    assert.ok(pill.includes('renderSectionMap'));
    assert.ok(pill.includes('Merge up'));
    var sw = fs.readFileSync(path.join(ROOT, 'extension',
      'background', 'service-worker.js'), 'utf8');
    assert.ok(sw.includes("'section-map.js'"),
      'worker injects section-map into pill stack');
  });

function rect(x, y, w, ht) {
  return { x: x, y: y, left: x, top: y, width: w,
    height: ht, right: x + w, bottom: y + ht };
}

test('ancestor clipping chain captured with visible box',
  async function () {
    var img = h('img', {
      attrs: { src: 'https://example.com/truck.jpg',
        alt: 'Truck' },
      rect: rect(0, 100, 800, 600),
      props: { naturalWidth: 1600, naturalHeight: 1200 },
      currentSrc: 'https://example.com/truck.jpg' });
    var frame = h('div', {
      attrs: { 'class': 'frame' },
      styles: { overflow: 'hidden',
        'max-height': '300px', 'aspect-ratio': '16 / 9' },
      rect: rect(0, 100, 460, 300) }, [img]);
    var section = h('section', {
      rect: rect(0, 0, 1280, 700) },
      [h('h2', { text: 'Service Areas',
        rect: rect(0, 0, 600, 40) }), frame]);
    var doc = stub.makeDocument([section],
      { scrollHeight: 900 });
    var loaded = loadCapture({ document: doc,
      window: stub.makeWindow(doc) });
    var bp = await loaded.capture.run('capture');
    var found = null;
    (function walk(comp) {
      if (!comp) return;
      if (comp.media && comp.media.kind === 'image') {
        found = comp;
      }
      (comp.children || []).forEach(walk);
    })(bp.pages[0].sections[0].root);
    assert.ok(found, 'image component captured');
    var clip = found.media.clipping;
    assert.ok(clip, 'clipping record present');
    assert.equal(clip.clipped, true);
    assert.equal(clip.visible_box.width, 460);
    assert.equal(clip.visible_box.height, 300);
    assert.equal(clip.img_box.width, 800);
    assert.ok(clip.chain.some(function (a) {
      return a.overflow === 'hidden' &&
        a.max_height === '300px' && a.clips;
    }), 'overflow/max-height ancestor recorded');
  });

test('prompt uses visible clipped box and decision table',
  function () {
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
    section.root.bbox = { x: 0, y: 0, width: 1140,
      height: 700 };
    section.root.children = [{
      id: 'cmp-img', type: 'image', tag: 'img', text: '',
      alt: 'Truck', parent_id: section.root.id,
      children: [], class_names: [],
      bbox: { x: 0, y: 0, width: 800, height: 600 },
      styles: { 'object-fit': 'cover',
        'object-position': 'center',
        'border-radius': '16px' },
      media: { kind: 'image',
        intrinsic: { width: 1600, height: 1200 },
        rendered: { width: 800, height: 600 },
        clipping: {
          chain: [{ tag: 'div', depth: 1,
            overflow: 'hidden', max_height: '300px',
            aspect_ratio: '16 / 9',
            bbox: { x: 0, y: 0, width: 460,
              height: 300 }, clips: true }],
          img_box: { x: 0, y: 0, width: 800,
            height: 600 },
          visible_box: { x: 0, y: 0, width: 460,
            height: 300 },
          clipped: true, evidence: 'Measured' } }
    }];
    var text = prompt.generate(bp, pack,
      { now: '2026-12-12T12:00:00.000Z' });
    assert.ok(text.includes('Ancestor clipping chain'));
    assert.ok(text.includes('visible clipped box 460px'));
    assert.ok(text.includes(
      'visible clipped dimensions are the box to build'));
    assert.ok(text.includes('Image decision'));
    assert.ok(text.includes('cropped frame image'));
    assert.ok(text.includes(
      'selector img { width: min(460px, 100%); max-width: 460px;'),
      'ready CSS locks visible width, not raw img width');
    assert.ok(!text.includes(
      'selector img { width: min(800px, 100%);'));
  });

test('hifi per-section budget policy recorded', function () {
  var hifi = require(path.join(ROOT, 'extension',
    'hifi.js'));
  assert.equal(hifi.MAX_NODES_PER_SECTION, 40);
  assert.equal(hifi.MAX_NODES_GLOBAL_CEILING, 600);
  assert.equal(
    hifi.COVERAGE_POLICY.max_nodes_per_section, 40);
  assert.ok(hifi.COVERAGE_POLICY.node_budget_rule
    .includes('round-robin'));
});

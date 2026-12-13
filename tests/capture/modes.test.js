'use strict';
/* A3 Verify: existing capture modes return the same shapes on a
 * fabricated run, and loading capture.js leaks no page global beyond
 * window.__pixelForgeCapture (including in a page-like context with no
 * Node module/process, where the A3 export guard must stay inert). */
var test = require('node:test');
var assert = require('node:assert/strict');
var buildFabricatedPage = require('./fabricated-page').buildFabricatedPage;
var loadCapture = require('./load-capture').loadCapture;

function sortedKeys(obj) { return Object.keys(obj).sort(); }

test('page-like load: only window.__pixelForgeCapture is added, no throw', function () {
  var page = buildFabricatedPage();
  var windowKeysBefore = sortedKeys(page.window);
  var loaded = loadCapture(page, { pageLike: true });
  assert.equal(typeof loaded.rawCapture.run, 'function');
  assert.equal(typeof loaded.rawCapture.armPicker, 'function');
  assert.deepEqual(sortedKeys(page.window),
    windowKeysBefore.concat(['__pixelForgeCapture']).sort());
  assert.equal(loaded.helpers, null, 'no helpers leak in page context');
  assert.ok(!('module' in loaded.sandbox));
  assert.ok(!('process' in loaded.sandbox));
});

test('second injection is a no-op (already-injected guard)', function () {
  var page = buildFabricatedPage();
  var first = loadCapture(page, { pageLike: true });
  var api = first.rawCapture;
  loadCapture(page, { pageLike: true });
  assert.equal(page.window.__pixelForgeCapture, api);
});

test('scan mode shape and counts on the fabricated page', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var scan = await loaded.capture.run('scan');
  assert.deepEqual(sortedKeys(scan),
    ['counts', 'kind', 'sections_detected', 'title', 'url', 'viewport']);
  assert.equal(scan.kind, 'scan');
  assert.equal(scan.url, 'http://localhost:8931/fixture.html');
  assert.equal(scan.title, 'Fabricated Fixture Page');
  assert.equal(scan.sections_detected, 5);
  assert.deepEqual(scan.counts, {
    headings: 6, images: 3, forms: 1, links: 7, buttons: 1, videos: 0
  });
  assert.deepEqual(scan.viewport, { width: 1280, height: 800 });
});

test('measure mode returns one entry per section root, in root order', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var measured = await loaded.capture.run('measure');
  assert.equal(measured.length, 5);
  measured.forEach(function (entry, i) {
    /* Phase 2 E/F deliberately added identity/visibility fields. */
    /* PF7-009 deliberately added merged_selector_evidence. */
    assert.deepEqual(sortedKeys(entry), ['anchor',
      'children_positions', 'hidden_by', 'index', 'measure',
      'merged_selector_evidence', 'selector_evidence', 'tag',
      'visibility_state']);
    assert.ok(entry.selector_evidence.startsWith('body > '), entry.selector_evidence);
    assert.equal(entry.index, i);
    assert.equal(typeof entry.measure.width, 'number');
    assert.equal(typeof entry.measure.display, 'string');
  });
  assert.equal(measured[0].measure.height, 72, 'header root first');
  assert.equal(measured[4].measure.height, 180, 'footer root last');
});

test('capture mode Blueprint shape: header/footer split, sections, tokens, assets', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var bp = await loaded.capture.run('capture');
  assert.deepEqual(sortedKeys(bp), [
    'assets', 'capture_environment', 'capture_id', 'capture_qa',
    'capture_record', 'capture_status', 'confidence_summary',
    'css_translations', 'design_tokens', 'elementor_environment',
    'elementor_knowledge_version', 'exports', 'fonts', 'footer', 'header',
    'interactions', 'landmark_detection', 'limitations',
    'mapping_decisions', 'overlays', 'page_geometry',
    'pages', 'responsive_capture', 'schema_version',
    'screenshots', 'source', 'viewports'
  ]);
  assert.equal(bp.schema_version, '1.0');
  assert.match(bp.capture_id, /^pf-\d+-\d+$/);
  assert.deepEqual(bp.source, {
    url: 'http://localhost:8931/fixture.html', title: 'Fabricated Fixture Page'
  });
  assert.equal(bp.viewports.length, 1);
  assert.equal(bp.viewports[0].name, 'desktop');
  assert.equal(bp.viewports[0].width, 1280);
  assert.equal(bp.viewports[0].height, 800);
  assert.equal(bp.viewports[0].device_pixel_ratio, 1);
  assert.match(bp.viewports[0].note, /Base capture viewport/);
  assert.equal(bp.header.type, 'header');
  assert.equal(bp.footer.type, 'footer');
  assert.equal(bp.pages.length, 1);
  assert.equal(bp.pages[0].source_path, '/fixture.html');
  assert.deepEqual(bp.pages[0].sections.map(function (s) { return s.type; }),
    ['hero', 'card-group', 'form']);
  assert.deepEqual(bp.pages[0].sections.map(function (s) { return s.root_index; }),
    [1, 2, 3]);
  assert.ok(bp.limitations.length > 3,
    'limitations are generated from evidence now (Group C6)');
  assert.ok(bp.limitations[0].startsWith('Single viewport base capture'));
  assert.ok(bp.assets.some(function (a) { return a.type === 'font'; }));
  assert.equal(bp.assets.filter(function (a) { return a.type === 'image'; }).length, 3);
  /* Scroll position restored after auto-scroll. */
  assert.equal(loaded.window.scrollY, 0);
});

test('capture component records carry the current key set', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var bp = await loaded.capture.run('capture');
  var heroRoot = bp.pages[0].sections[0].root;
  assert.deepEqual(sortedKeys(heroRoot), [
    'attributes', 'background', 'bbox', 'box_model', 'child_ids',
    'children', 'class_names', 'confidence', 'confidence_level', 'depth',
    'detail', 'elementor_mapping', 'evidence', 'geometry', 'href', 'id',
    'layout', 'measure', 'parent_id', 'pseudo_status', 'role',
    'selector_evidence', 'styles', 'tag', 'text', 'type'
  ]);
  assert.equal(heroRoot.parent_id, null);
  assert.deepEqual(heroRoot.class_names, ['hero']);
  var heading = heroRoot.children[0];
  assert.deepEqual(sortedKeys(heading), [
    'attributes', 'bbox', 'box_model', 'child_ids', 'children',
    'class_names', 'confidence', 'confidence_level', 'depth', 'detail',
    'elementor_mapping', 'evidence', 'geometry', 'href', 'id',
    'parent_id', 'pseudo_status', 'role', 'selector_evidence', 'styles',
    'tag', 'text', 'type'
  ]);
  assert.equal(heading.parent_id, heroRoot.id);
  assert.equal(heading.text, 'We build fast websites');
  /* Images add src/alt; forms add the form structure record. */
  var cardGrid = bp.pages[0].sections[1].root.children[1];
  var img = cardGrid.children[0].children[0];
  assert.ok('src' in img && 'alt' in img);
  var form = bp.pages[0].sections[2].root.children
    .filter(function (c) { return c.tag === 'form'; })[0];
  assert.ok('form' in form);
  assert.deepEqual(form.form.fields.map(function (f) { return f.name; }),
    ['name', 'email', 'password'],
    'hidden field excluded, password structure-only');
  assert.ok(!JSON.stringify(bp).includes('form_token'),
    'hidden field name never reaches the Blueprint');
});

test('hifi-tag ids reproduce capture ids in order; hifi-untag removes them', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var bp = await loaded.capture.run('capture');
  var capturedIds = [];
  (function walk(comp) {
    capturedIds.push(comp.id);
    comp.children.forEach(walk);
  })(bp.header.root);
  bp.pages[0].sections.forEach(function (section) {
    (function walk(comp) {
      capturedIds.push(comp.id);
      comp.children.forEach(walk);
    })(section.root);
  });
  (function walk(comp) {
    capturedIds.push(comp.id);
    comp.children.forEach(walk);
  })(bp.footer.root);

  var entries = await loaded.capture.run('hifi-tag');
  assert.deepEqual(entries.map(function (e) { return e.id; }), capturedIds);
  entries.forEach(function (entry) {
    assert.deepEqual(sortedKeys(entry), ['depth', 'id', 'shadow', 'tag']);
  });
  var untagged = await loaded.capture.run('hifi-untag');
  assert.deepEqual(untagged, { removed: entries.length });
  assert.equal(loaded.document.querySelectorAll('[data-pf-hifi]').length, 0);
});

test('pick mode arms once and reports already-armed on repeat', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  assert.deepEqual(await loaded.capture.run('pick'),
    { armed: true, target: 'section' });
  assert.deepEqual(await loaded.capture.run('pick'), { armed: true, already: true });
  assert.equal(loaded.document._listeners.click.length, 1);
  assert.equal(loaded.document._listeners.keydown.length, 1);
});

test('unknown mode rejects with a named error', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  await assert.rejects(loaded.capture.run('nope'),
    /Unknown PixelForge capture mode: nope/);
});

'use strict';
/* Phase 1 Groups B (Blueprint data model, capture side) and C
 * (evidence labels and confidence). LV only: fabricated pages via the
 * DOM stub, vm-loaded extension files with stubbed chrome/document.
 * Nothing here is Chrome-verified; wiring in popup/pill/service
 * worker stays LV until the Group T protocol. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var stub = require('./dom-stub');
var h = stub.h;
var buildFabricatedPage = require('./fabricated-page').buildFabricatedPage;
var loadCapture = require('./load-capture').loadCapture;
var validate = require('./schema-validator').validate;

var ROOT = path.join(__dirname, '..', '..');
var schema = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'schemas', 'blueprint.schema.json'), 'utf8'));
var baseline = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'baseline-blueprint.json'), 'utf8'));

function sortedKeys(obj) { return Object.keys(obj).sort(); }

function allSections(bp) {
  var out = [];
  if (bp.header) out.push(bp.header);
  bp.pages[0].sections.forEach(function (s) { out.push(s); });
  if (bp.footer) out.push(bp.footer);
  return out;
}
function allComponents(bp) {
  var out = [];
  allSections(bp).forEach(function (section) {
    (function walk(comp) {
      out.push(comp);
      comp.children.forEach(walk);
    })(section.root);
  });
  return out;
}
async function freshBlueprint() {
  var loaded = loadCapture(buildFabricatedPage());
  return { loaded: loaded, bp: await loaded.capture.run('capture') };
}

/* Load an extension file in a vm with just enough chrome/document/
 * window for its top level, returning its guarded Node exports. */
function loadExtensionFile(relPath, sandboxExtra) {
  var sandbox = {
    console: console,
    setTimeout: setTimeout,
    module: { exports: {} },
    process: { versions: { node: process.versions.node } }
  };
  Object.assign(sandbox, sandboxExtra || {});
  vm.createContext(sandbox);
  vm.runInContext(
    fs.readFileSync(path.join(ROOT, relPath), 'utf8'), sandbox,
    { filename: relPath });
  /* Clone exported function results through JSON: vm-realm prototypes
   * fail assert/strict deepEqual, and these values cross exactly that
   * boundary in Chrome messaging/storage anyway. */
  Object.keys(sandbox.module.exports).forEach(function (name) {
    var fn = sandbox.module.exports[name];
    if (typeof fn === 'function') {
      sandbox.module.exports[name] = function () {
        var result = fn.apply(null, arguments);
        return result === undefined ? result
          : JSON.parse(JSON.stringify(result));
      };
    }
  });
  return sandbox;
}

/* ---------------- B1: schema ---------------- */

test('B1 schema parses; baseline validates; legacy part covers the old shape', function () {
  assert.equal(schema.title.includes('Blueprint'), true);
  /* The baseline was deliberately regenerated for the Groups B/C shape
   * change (see tests/README.md), so it validates against the root. */
  assert.deepEqual(validate(schema, baseline), []);
  /* The current-fields (pre-Phase-1) part of the schema: strip the
   * additive Phase 1 keys/evidence from the baseline to reconstruct
   * the old shape and prove it still validates as legacy (D1). */
  var legacy = JSON.parse(JSON.stringify(baseline));
  ['capture_environment', 'page_geometry', 'fonts', 'interactions',
   'screenshots', 'elementor_environment', 'elementor_knowledge_version',
   'mapping_decisions', 'css_translations', 'exports',
   'confidence_summary'].forEach(function (key) { delete legacy[key]; });
  allSections(legacy).forEach(function (section) {
    delete section.evidence;
    delete section.confidence_level;
    (function walk(comp) {
      delete comp.evidence;
      delete comp.confidence_level;
      comp.children.forEach(walk);
    })(section.root);
  });
  assert.deepEqual(validate(schema.$defs.blueprintLegacy, legacy, schema), []);
  /* And the old shape deliberately does NOT satisfy the new-shape
   * root: the Phase 1 containers are required there. */
  var errors = validate(schema, legacy);
  assert.ok(errors.some(function (e) { return e.includes('capture_environment'); }));
  assert.ok(errors.some(function (e) { return e.includes('confidence_summary'); }));
});

test('B1 fresh fabricated capture validates against the full schema', async function () {
  var result = await freshBlueprint();
  assert.deepEqual(validate(schema, result.bp), []);
});

test('B1 validator rejects wrong types, bad enums and missing keys', async function () {
  var result = await freshBlueprint();
  var bp = JSON.parse(JSON.stringify(result.bp));
  bp.schema_version = '2.0';
  assert.ok(validate(schema, bp).some(function (e) {
    return e.includes('schema_version');
  }));
  bp = JSON.parse(JSON.stringify(result.bp));
  bp.pages[0].sections[0].root.evidence.styles = 'Guessed';
  assert.ok(validate(schema, bp).length > 0, 'bad evidence label rejected');
  bp = JSON.parse(JSON.stringify(result.bp));
  delete bp.confidence_summary;
  assert.ok(validate(schema, bp).some(function (e) {
    return e.includes('confidence_summary');
  }));
  bp = JSON.parse(JSON.stringify(result.bp));
  bp.capture_environment.browser = { name: 'Chrome/Chromium', major_version: 131, ua: 'full string' };
  assert.ok(validate(schema, bp).length > 0,
    'browser identification stays minimal (additionalProperties false)');
});

/* ---------------- B2: capture_environment ---------------- */

test('B2 capture_environment populated, minimal browser ID, no personal data', async function () {
  var result = await freshBlueprint();
  var env = result.bp.capture_environment;
  assert.equal(env.mode, 'full');
  assert.match(env.captured_at, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(env.viewport, { width: 1280, height: 800 });
  assert.equal(env.device_pixel_ratio, 1);
  assert.equal(env.high_fidelity, 'not-run');
  assert.equal(env.responsive_pass, 'not-run');
  assert.equal(env.screenshots_pass, 'not-run');
  assert.equal(env.extension_version, '0.0.02');
  /* Stub has no navigator: honest unknown, not an invented browser. */
  assert.deepEqual(env.browser, { name: 'unknown', major_version: null });
  assert.deepEqual(sortedKeys(env), [
    'browser', 'captured_at', 'device_pixel_ratio', 'extension_version',
    'high_fidelity', 'mode', 'responsive_pass', 'screenshots_pass',
    'viewport'
  ]);
});

test('B2 browser identification parses family+major only from a UA', function () {
  var page = buildFabricatedPage();
  page.window.navigator = {
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/131.0.6778.86 Safari/537.36',
    language: 'en-US'
  };
  var loaded = loadCapture(page);
  /* navigator is read from the vm global scope in a page; supply it
   * the same way the harness supplies window/document. */
  loaded.sandbox.navigator = page.window.navigator;
  var env = loaded.helpers.captureEnvironment('section');
  assert.equal(env.mode, 'section');
  assert.deepEqual(env.browser, { name: 'Chrome/Chromium', major_version: 131 });
  assert.ok(!JSON.stringify(env).includes('Mozilla'), 'no full UA stored');
  assert.ok(!JSON.stringify(env).includes('en-US'), 'no language stored');
});

/* ---------------- B3/B4: containers and placeholders ---------------- */

test('B3 capture-side containers present; page_geometry filled by Group H', async function () {
  var result = await freshBlueprint();
  var bp = result.bp;
  /* Group H filled page_geometry; the other containers stay explicit
   * not-captured structures until their groups land. */
  assert.equal(bp.page_geometry.status, 'captured');
  assert.equal(bp.page_geometry.evidence, 'Measured');
  assert.equal(bp.page_geometry.sections.length, 5);
  assert.equal(bp.screenshots.status, 'not-captured');
  assert.equal(bp.screenshots.evidence, 'Not Detected');
  /* Group O filled interactions; Group N/M added overlays and
   * landmark_detection as real containers. */
  assert.equal(bp.interactions.status, 'captured');
  assert.equal(bp.overlays.status, 'captured');
  assert.ok(bp.landmark_detection.header.candidates.length >= 1);
  /* Group L filled fonts: Arial is a system font on the fabricated page. */
  assert.equal(bp.fonts.status, 'captured');
  assert.equal(bp.fonts.families[0].family, 'Arial');
  assert.equal(bp.fonts.families[0].source.classification, 'system');
  assert.ok(bp.interactions.items.length >= 1, 'sticky header inventoried');
  assert.deepEqual(bp.screenshots.entries, []);
  assert.ok(bp.confidence_summary.overall.component_count > 0);
});

test('B4 derived placeholders present-but-labelled; mapping is a derived hint', async function () {
  var result = await freshBlueprint();
  var bp = result.bp;
  assert.equal(bp.elementor_environment.status, 'unverified');
  assert.equal(bp.elementor_environment.value, null);
  assert.equal(bp.elementor_knowledge_version.status, 'unverified');
  assert.equal(bp.elementor_knowledge_version.value, null);
  ['mapping_decisions', 'css_translations', 'exports'].forEach(function (key) {
    assert.equal(bp[key].status, 'not-yet-produced', key);
    assert.deepEqual(bp[key].items, [], key);
  });
  ['elementor_environment', 'elementor_knowledge_version',
   'mapping_decisions', 'css_translations', 'exports'].forEach(function (key) {
    assert.equal(bp[key].kind, 'derived', key);
    assert.equal(bp[key].evidence, 'Not Detected', key);
    assert.ok(bp[key].reason.length > 10, key);
  });
  allComponents(bp).forEach(function (comp) {
    assert.deepEqual(comp.evidence.elementor_mapping,
      { label: 'Inferred', kind: 'derived-hint' }, comp.id);
  });
  allSections(bp).forEach(function (section) {
    assert.equal(section.evidence.elementor_mapping.kind, 'derived-hint');
  });
});

test('B3 popup and pill summary shaping survives new keys and old shape', async function () {
  var result = await freshBlueprint();
  var popup = loadExtensionFile('extension/popup.js', {
    document: { addEventListener: function () {} },
    window: {}
  }).module.exports;
  var lines = popup.blueprintSummaryLines(result.bp);
  assert.ok(lines.some(function (l) { return l.startsWith('Evidence: '); }));
  assert.ok(lines.some(function (l) { return l.startsWith('Limitations: '); }));
  var oldShape = JSON.parse(JSON.stringify(baseline));
  delete oldShape.confidence_summary;
  var oldLines = popup.blueprintSummaryLines(oldShape);
  assert.ok(oldLines.some(function (l) { return l.startsWith('Sections: '); }));
  assert.ok(!oldLines.some(function (l) { return l.startsWith('Evidence: '); }));
  assert.deepEqual(popup.blueprintSummaryLines(null), []);

  var pill = loadExtensionFile('extension/pill/pill.js', {
    window: {},
    document: {}
  }).module.exports;
  assert.match(pill.pillCaptureSummary(result.bp), /Not Detected item groups/);
  var oldPillShape = JSON.parse(JSON.stringify(baseline));
  delete oldPillShape.confidence_summary;
  assert.match(pill.pillCaptureSummary(oldPillShape), /Full page captured: 3 sections/);
});

/* ---------------- B5: schema-version acceptance ---------------- */

test('B5 acceptance: old and new 1.0 accepted, 1.x accepted, 2.x/garbled rejected, all four copies agree', async function () {
  var result = await freshBlueprint();
  var popup = loadExtensionFile('extension/popup.js', {
    document: { addEventListener: function () {} }, window: {}
  }).module.exports;
  var pill = loadExtensionFile('extension/pill/pill.js', {
    window: {}, document: {}
  }).module.exports;
  var worker = loadWorker().module.exports;
  var fns = [
    result.loaded.helpers.acceptsSchemaVersion,
    popup.acceptsSchemaVersion,
    pill.acceptsSchemaVersion,
    worker.acceptsSchemaVersion
  ];
  var table = [
    ['1.0', true], ['1.1', true], ['1.12', true],
    ['2.0', false], ['0.9', false], ['', false], ['1', false],
    ['1.0.0', false], [null, false], [undefined, false], [1.0, false]
  ];
  fns.forEach(function (fn) {
    table.forEach(function (row) {
      assert.equal(fn(row[0]), row[1], JSON.stringify(row[0]));
    });
  });
  /* Old-shape and new-shape Blueprints both pass acceptance. */
  assert.equal(popup.acceptsSchemaVersion(baseline.schema_version), true);
  assert.equal(popup.acceptsSchemaVersion(result.bp.schema_version), true);
});

test('B5 no hard-coded schema_version equality check left in extension code', function () {
  var files = [];
  (function walk(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (entry) {
      var full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'knowledge') walk(full);
      } else if (entry.name.endsWith('.js')) files.push(full);
    });
  })(path.join(ROOT, 'extension'));
  files.forEach(function (file) {
    var code = fs.readFileSync(file, 'utf8');
    assert.ok(!/schema_version\s*!==?\s*'/.test(code),
      path.relative(ROOT, file) + ' still hard-codes a version check');
  });
});

/* ---------------- B6: service-worker validation ---------------- */

function loadWorker() {
  var listeners = [];
  var storage = {};
  var sandbox = loadExtensionFile('extension/background/service-worker.js', {
    chrome: {
      runtime: {
        onInstalled: { addListener: function () {} },
        onMessage: { addListener: function (fn) { listeners.push(fn); } },
        lastError: null,
        getURL: function (p) { return p; }
      },
      storage: {
        local: {
          set: function (data, cb) {
            Object.assign(storage, JSON.parse(JSON.stringify(data)));
            if (cb) cb();
          },
          get: function (keys, cb) {
            var out = {};
            keys.forEach(function (k) { out[k] = storage[k]; });
            if (cb) cb(out);
            return Promise.resolve(out);
          }
        }
      },
      action: {
        setBadgeText: function () {},
        setBadgeBackgroundColor: function () {},
        onClicked: { addListener: function () {} }
      }
    }
  });
  sandbox._listeners = listeners;
  sandbox._storage = storage;
  return sandbox;
}

test('B6 validateBlueprint: valid new, valid old, missing-key and wrong-type payloads', async function () {
  var result = await freshBlueprint();
  var worker = loadWorker().module.exports;
  assert.deepEqual(worker.validateBlueprint(result.bp), { ok: true, errors: [] });
  assert.equal(worker.validateBlueprint(baseline).ok, true,
    'old-shape 1.0 Blueprint still storable (D1)');
  var missing = JSON.parse(JSON.stringify(result.bp));
  delete missing.pages;
  var v = worker.validateBlueprint(missing);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some(function (e) { return e.includes('pages'); }));
  var wrongType = JSON.parse(JSON.stringify(result.bp));
  wrongType.limitations = 'none';
  wrongType.confidence_summary = 42;
  wrongType.schema_version = '2.0';
  v = worker.validateBlueprint(wrongType);
  assert.equal(v.ok, false);
  assert.ok(v.errors.length >= 3, v.errors.join('; '));
  assert.equal(worker.validateBlueprint(null).ok, false);
  assert.equal(worker.validateBlueprint('blueprint').ok, false);
  assert.equal(worker.validateBlueprint(undefined).ok, false);
});

test('B6 worker wiring: invalid PF_CAPTURE_RESULT stores error, keeps prior capture', async function () {
  var result = await freshBlueprint();
  var worker = loadWorker();
  var handler = worker._listeners[0];
  var responses = [];
  function tick() {
    return new Promise(function (resolve) { setTimeout(resolve, 0); });
  }
  handler({ type: 'PF_CAPTURE_RESULT', blueprint: result.bp }, {},
    function (r) { responses.push(JSON.parse(JSON.stringify(r))); });
  await tick();
  assert.equal(responses[0].ok, true);
  assert.equal(responses[0].stored, 'chrome-storage',
    'no IndexedDB module in this harness: honest fallback location');
  assert.equal(worker._storage.pf_last_capture.capture_id, result.bp.capture_id);

  handler({ type: 'PF_CAPTURE_RESULT', blueprint: { schema_version: '1.0' } }, {},
    function (r) { responses.push(JSON.parse(JSON.stringify(r))); });
  await tick();
  assert.equal(responses[1].ok, false);
  assert.match(worker._storage.pf_last_capture_error, /Invalid Blueprint rejected/);
  assert.equal(worker._storage.pf_last_capture.capture_id, result.bp.capture_id,
    'corrupt payload did not overwrite the stored capture');

  handler({ type: 'PF_CAPTURE_RESULT' }, {}, function (r) { responses.push(JSON.parse(JSON.stringify(r))); });
  await tick();
  assert.equal(responses[2].ok, false, 'missing blueprint is an error, not silence');
});

/* ---------------- C1: evidence model design ---------------- */

test('C1 hand-written component with all four labels validates', function () {
  var example = {
    id: 'cmp-1', type: 'heading', tag: 'h1', role: 'heading',
    parent_id: null, child_ids: [], depth: 0,
    selector_evidence: 'body > section.hero > h1.hero-title',
    class_names: ['hero-title'], attributes: {}, text: 'Hello',
    href: '', bbox: { x: 0, y: 0, width: 700, height: 60 },
    box_model: {
      box_sizing: 'content-box', outer_box: [0, 0, 700, 60],
      padding: [0, 0, 0, 0], margin: [0, 0, 0, 0],
      border_width: [0, 0, 0, 0], content_box: [0, 0, 700, 60]
    },
    geometry: {
      parent_inner_box: null, offset: [0, 0],
      share_of_parent_inner_width: null, spacing_before: null,
      spacing_parent_edge: null
    },
    detail: {
      location: [0, 0], sizing: [700, 60, 'measured-only', null],
      alignment: [null, 'auto', 'start'], inner_padding: [0, 0, 0, 0],
      child_spacing: null,
      typography: ['48px', '400', 'normal', 'normal'],
      background_type: 'none', border: null, radius: null, shadow: null,
      media_box: null, state: null, responsive: null
    },
    pseudo_status: 'checked-absent',
    styles: { 'font-size': '48px' }, confidence: 0.98,
    confidence_level: 'Medium',
    elementor_mapping: 'heading',
    evidence: {
      tag: 'Source',
      text: 'Source',
      bbox: 'Measured',
      styles: 'Measured',
      type: 'Inferred',
      authored_styles: {
        label: 'Not Detected',
        reason: 'Authored CSS not captured; high-fidelity pass had not run.'
      },
      elementor_mapping: { label: 'Inferred', kind: 'derived-hint' }
    },
    children: []
  };
  assert.deepEqual(validate(schema.$defs.component, example, schema), []);
  var labels = Object.values(example.evidence).map(function (e) {
    return typeof e === 'string' ? e : e.label;
  });
  ['Source', 'Measured', 'Inferred', 'Not Detected'].forEach(function (label) {
    assert.ok(labels.includes(label), label);
  });
  var bad = JSON.parse(JSON.stringify(example));
  bad.evidence.styles = 'Probably';
  assert.ok(validate(schema.$defs.component, bad, schema).length > 0);
});

/* ---------------- C2: tagging at capture time ---------------- */

test('C2 representative values carry the right labels; nothing important unlabelled', async function () {
  var result = await freshBlueprint();
  var bp = result.bp;
  var comps = allComponents(bp);
  comps.forEach(function (comp) {
    var ev = comp.evidence;
    assert.equal(ev.tag, 'Source', comp.id);
    assert.equal(ev.class_names, 'Source', comp.id);
    assert.equal(ev.text, 'Source', comp.id);
    assert.equal(ev.bbox, 'Measured', comp.id);
    assert.equal(ev.styles, 'Measured', comp.id);
    assert.equal(ev.type, 'Inferred', comp.id);
    assert.equal(ev.authored_styles.label, 'Not Detected', comp.id);
    assert.ok(ev.authored_styles.reason.length > 10, comp.id);
    if (comp.tag === 'a') assert.equal(ev.href, 'Source', comp.id);
    if (comp.tag === 'img') {
      assert.equal(ev.alt, 'Source', comp.id);
      assert.equal(ev.src, 'Measured', comp.id + ' currentSrc is Measured');
    }
    if (comp.tag === 'form') assert.equal(ev.form.label, 'Source', comp.id);
    if (comp.parent_id === null) assert.equal(ev.measure, 'Measured', comp.id);
    /* Every label used is one of the exact four. */
    Object.values(ev).forEach(function (entry) {
      var label = typeof entry === 'string' ? entry : entry.label;
      assert.ok(['Source', 'Measured', 'Inferred', 'Not Detected'].includes(label),
        comp.id + ' label ' + label);
    });
  });
  /* Measured viewport is recorded once, in capture_environment. */
  assert.deepEqual(bp.capture_environment.viewport, { width: 1280, height: 800 });
  assert.match(bp.viewports[0].note, /Measured evidence values were measured at this viewport/);
  /* Token roles and assets labelled. */
  Object.values(bp.design_tokens).flat().forEach(function (token) {
    /* Colour-role/icon-family entries may honestly be Not Detected. */
    assert.ok(['Inferred', 'Not Detected'].includes(token.evidence),
      JSON.stringify(token).slice(0, 80));
    if (token.count > 0 && token.occurrences) {
      assert.ok(token.occurrences.length >= 1,
        'token with count carries occurrence samples');
    }
  });
  bp.assets.forEach(function (asset) {
    assert.ok(['Source', 'Measured'].includes(asset.evidence), asset.type);
  });
  assert.ok(bp.assets.filter(function (a) { return a.type === 'font' })
    .every(function (a) { return a.evidence === 'Measured'; }));
});

test('C2 explicit role is Source, tag-derived role is Inferred', async function () {
  var page = buildFabricatedPage();
  var loaded = loadCapture(page);
  var state = loaded.helpers.newState();
  /* Drive captureComponent indirectly through a full capture of a
   * page whose hero carries an explicit role. */
  var hero = h('section', {
    attrs: { 'class': 'hero', role: 'region' },
    rect: { width: 1280, height: 560 }
  }, [h('h1', { text: 'Title', rect: { width: 400, height: 50 } })]);
  var doc = stub.makeDocument([hero], { title: 'Role page' });
  var win = stub.makeWindow(doc, {});
  var bp = await loadCapture({ document: doc, window: win }).capture.run('capture');
  var root = bp.pages[0].sections[0].root;
  assert.equal(root.role, 'region');
  assert.equal(root.evidence.role, 'Source');
  assert.equal(root.children[0].evidence.role, 'Inferred');
  assert.ok(state);
});

/* ---------------- C3: Not Detected records ---------------- */

function ndByKind(bp, kind) {
  return bp.confidence_summary.not_detected.filter(function (r) {
    return r.kind === kind;
  })[0];
}

test('C3 hidden elements, missing authored CSS and unrun passes are explicit records', async function () {
  var result = await freshBlueprint();
  var bp = result.bp;
  var hidden = ndByKind(bp, 'hidden-element');
  assert.ok(hidden, 'hidden record exists');
  assert.equal(hidden.count, 1, 'the fabricated hidden input');
  assert.equal(hidden.label, 'Not Detected');
  assert.deepEqual(hidden.examples[0].tag, 'input');
  assert.ok(!('class_names' in hidden.examples[0]),
    'form controls contribute tag+reason only');
  assert.ok(!JSON.stringify(bp).includes('form_token'),
    'hidden field name never reaches the Blueprint');
  assert.equal(ndByKind(bp, 'authored-css').count, 38);
  assert.ok(ndByKind(bp, 'interaction-states'));
  assert.ok(ndByKind(bp, 'responsive-variations'));
  assert.ok(ndByKind(bp, 'screenshots'));
  assert.ok(!ndByKind(bp, 'page-geometry'),
    'page geometry is captured now (Group H), no stale Not Detected record');
  assert.equal(bp.page_geometry.status, 'captured');
  assert.ok(!ndByKind(bp, 'interactions'),
    'interactions inventory captured now (Group O), no stale record');
  bp.confidence_summary.not_detected.forEach(function (rec) {
    assert.equal(rec.label, 'Not Detected');
    assert.ok(rec.reason.length > 10, rec.kind);
    assert.equal(rec.affects_reconstruction, true, rec.kind);
  });
});

test('C3 hidden menu, iframes and shadow hosts produce records with known counts', async function () {
  var menu = h('nav', { attrs: { 'class': 'mobile-menu' },
    styles: { display: 'none' }, rect: { width: 300, height: 400 } }, [
    h('a', { attrs: { href: '/x' }, text: 'Secret menu link',
      rect: { width: 100, height: 24 } })
  ]);
  var crossFrame = h('iframe', {
    attrs: { src: 'https://example.com/embed', title: 'Embed' },
    rect: { width: 560, height: 315 }
  });
  var sameFrame = h('iframe', {
    attrs: { src: '/local.html', title: 'Local' },
    rect: { width: 400, height: 300 }
  });
  sameFrame.contentDocument = { title: 'inner' };
  var openHost = h('my-widget', { rect: { width: 200, height: 80 } });
  openHost.shadowRoot = { mode: 'open' };
  var closedHost = h('closed-widget', { rect: { width: 200, height: 80 } });
  var section = h('section', { rect: { width: 1280, height: 900 } },
    [menu, crossFrame, sameFrame, openHost, closedHost,
     h('p', { text: 'Visible text', rect: { width: 300, height: 24 } })]);
  var doc = stub.makeDocument([section], { title: 'ND page' });
  var win = stub.makeWindow(doc, {});
  var bp = await loadCapture({ document: doc, window: win }).capture.run('capture');

  var hidden = ndByKind(bp, 'hidden-element');
  assert.equal(hidden.count, 1, 'hidden menu root counted once');
  assert.deepEqual(hidden.examples[0].class_names, ['mobile-menu']);
  assert.ok(!JSON.stringify(bp).includes('Secret menu link'),
    'hidden subtree text is not harvested');
  assert.equal(ndByKind(bp, 'cross-origin-iframe-interior').count, 1);
  assert.equal(ndByKind(bp, 'cross-origin-iframe-interior').examples[0].src,
    'https://example.com/embed');
  assert.equal(ndByKind(bp, 'same-origin-iframe-interior').count, 1);
  assert.ok(!ndByKind(bp, 'open-shadow-root'),
    'open shadow roots are walked now (Group N1), not Not Detected');
  assert.equal(ndByKind(bp, 'possible-closed-shadow-root').count, 1);
  var comps = allComponents(bp);
  var frames = comps.filter(function (c) { return c.tag === 'iframe'; });
  frames.forEach(function (frame) {
    assert.equal(frame.evidence.iframe_interior.label, 'Not Detected');
  });
  var openComp = comps.filter(function (c) { return c.tag === 'my-widget'; })[0];
  assert.equal(openComp.shadow.mode, 'open');
  assert.equal(openComp.evidence.shadow_content.label, 'Source');
  var closedComp = comps.filter(function (c) {
    return c.tag === 'closed-widget';
  })[0];
  assert.equal(closedComp.shadow.mode, 'unknown-possible-closed');
  assert.equal(closedComp.evidence.shadow_content.label, 'Not Detected');
  assert.deepEqual(validate(schema, bp), []);
});

test('C3 cap truncations are recorded (text, depth, class names)', async function () {
  var longText = h('p', { text: 'x'.repeat(900),
    rect: { width: 600, height: 100 } });
  var manyClasses = h('div', {
    attrs: { 'class': Array.from({ length: 20 }, function (_, i) {
      return 'c' + i;
    }).join(' ') },
    rect: { width: 100, height: 40 }
  }, [h('span', { text: 'inner', rect: { width: 50, height: 20 } })]);
  var deep = h('span', { text: 'bottom', rect: { width: 50, height: 20 } });
  for (var i = 0; i < 20; i++) {
    deep = h('div', { rect: { width: 100, height: 40 } }, [deep]);
  }
  var section = h('section', { rect: { width: 1280, height: 900 } },
    [longText, manyClasses, deep]);
  var doc = stub.makeDocument([section], { title: 'Caps page' });
  var win = stub.makeWindow(doc, {});
  var bp = await loadCapture({ document: doc, window: win }).capture.run('capture');
  assert.equal(ndByKind(bp, 'text-cap').count, 1);
  assert.ok(ndByKind(bp, 'depth-cap').count >= 1);
  var truncated = allComponents(bp).filter(function (c) {
    return c.text_truncated;
  });
  assert.equal(truncated.length, 1);
  assert.equal(truncated[0].text.length, 500);
  var capped = allComponents(bp).filter(function (c) {
    return c.class_names.length === 12;
  });
  assert.equal(capped.length, 1);
  assert.ok(bp.limitations.some(function (l) { return l.includes('text-cap'); }));
  assert.ok(bp.limitations.some(function (l) { return l.includes('depth-cap'); }));
});

/* ---------------- C4: confidence mapping ---------------- */

test('C4 confidence mapping table; numeric heuristic is only an input', async function () {
  var result = await freshBlueprint();
  var level = result.loaded.helpers.confidenceLevel;
  assert.equal(level('Source'), 'High', 'sourced value -> High');
  assert.equal(level('Measured'), 'Medium');
  assert.equal(level('Measured', { corroborated: true }), 'High');
  assert.equal(level('Inferred', { heuristic: 0.5 }), 'Low',
    'single weak heuristic -> Low');
  assert.equal(level('Inferred', { heuristic: 0.98 }), 'Medium',
    'even a strong heuristic never reaches High alone');
  assert.equal(level('Inferred'), 'Low');
  assert.equal(level('Not Detected'), 'Not Detected');
  assert.equal(level('nonsense'), 'Not Detected');
  /* Component/section levels follow the mapping from their type. */
  allComponents(result.bp).forEach(function (comp) {
    assert.equal(comp.confidence_level,
      level('Inferred', { heuristic: comp.confidence }), comp.id);
    assert.ok(['High', 'Medium', 'Low', 'Not Detected']
      .includes(comp.confidence_level));
  });
  var hero = result.bp.pages[0].sections[0];
  assert.equal(hero.type, 'hero');
  assert.equal(hero.confidence_level, 'Medium', 'hero heuristic 0.85');
  assert.equal(result.bp.header.confidence_level, 'Medium');
});

/* ---------------- C5: confidence_summary aggregation ---------------- */

test('C5 summary recomputes exactly from sections and components', async function () {
  var result = await freshBlueprint();
  var bp = result.bp;
  var labels = ['Source', 'Measured', 'Inferred', 'Not Detected'];
  var levels = ['High', 'Medium', 'Low', 'Not Detected'];
  function empty(keys) {
    var out = {};
    keys.forEach(function (k) { out[k] = 0; });
    return out;
  }
  function countEvidence(evidence, counts) {
    Object.values(evidence || {}).forEach(function (entry) {
      var label = typeof entry === 'string' ? entry : entry.label;
      counts[label]++;
    });
  }
  var overallLabels = empty(labels);
  var overallLevels = empty(levels);
  var total = 0;
  var sections = allSections(bp);
  assert.equal(bp.confidence_summary.per_section.length, sections.length);
  sections.forEach(function (section, i) {
    var entry = bp.confidence_summary.per_section[i];
    assert.equal(entry.section_id, section.id);
    assert.equal(entry.type, section.type);
    var byLabel = empty(labels);
    var byLevel = empty(levels);
    var count = 0;
    countEvidence(section.evidence, byLabel);
    (function walk(comp) {
      count++;
      countEvidence(comp.evidence, byLabel);
      byLevel[comp.confidence_level]++;
      comp.children.forEach(walk);
    })(section.root);
    assert.equal(entry.component_count, count, section.id);
    assert.deepEqual(entry.by_label, byLabel, section.id);
    assert.deepEqual(entry.by_level, byLevel, section.id);
    labels.forEach(function (l) { overallLabels[l] += byLabel[l]; });
    levels.forEach(function (l) { overallLevels[l] += byLevel[l]; });
    total += count;
  });
  assert.equal(bp.confidence_summary.overall.component_count, total);
  assert.deepEqual(bp.confidence_summary.overall.by_label, overallLabels);
  assert.deepEqual(bp.confidence_summary.overall.by_level, overallLevels);
  assert.match(bp.confidence_summary.counting_method, /not double-counted/);
});

/* ---------------- C6: limitations from evidence ---------------- */

test('C6 base limitations match reality; responsive merge removes its stale entry', async function () {
  var result = await freshBlueprint();
  var bp = result.bp;
  assert.ok(bp.limitations[0].startsWith('Single viewport base capture at 1280x800'));
  assert.ok(bp.limitations.some(function (l) {
    return l.startsWith('No hover or focus state capture yet');
  }));
  assert.ok(bp.limitations.some(function (l) { return l.includes('hidden-element (1)'); }));
  assert.ok(bp.limitations.some(function (l) { return l.includes('screenshots (1)'); }));
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('Inferred by rule-based classification over 38 components');
  }));
  assert.ok(!bp.limitations.some(function (l) {
    return l === 'Basic rule-based section classification.';
  }), 'old hard-coded string is gone');

  var responsive = require(path.join(ROOT, 'extension', 'responsive.js'));
  var byWidth = {};
  responsive.WIDTHS.forEach(function (w) {
    byWidth[w] = [0, 1, 2, 3, 4].map(function (index) {
      return { index: index, measure: { width: w, height: 100 } };
    });
  });
  responsive.mergeResponsive(bp, byWidth, null);
  assert.equal(bp.capture_environment.responsive_pass, 'captured');
  assert.ok(!bp.limitations.some(function (l) {
    return l.startsWith('Single viewport base capture');
  }), 'no stale single-viewport text after the responsive pass');
  assert.ok(bp.limitations.some(function (l) {
    return l.startsWith('Responsive capture: roots plus');
  }));
  assert.ok(!bp.confidence_summary.not_detected.some(function (r) {
    return r.kind === 'responsive-variations';
  }), 'responsive Not Detected record removed after the pass');
  assert.deepEqual(validate(schema, bp), []);
});

test('C6 high-fidelity pass fills authored evidence and updates summary/limitations', async function () {
  var result = await freshBlueprint();
  var bp = result.bp;
  var authoredBefore = ndByKind(bp, 'authored-css').count;
  var ndBefore = bp.confidence_summary.overall.by_label['Not Detected'];

  /* Fake CDP: every targeted node returns one matched author rule. */
  global.chrome = {
    runtime: { lastError: null },
    debugger: {
      attach: function (target, version, cb) { cb(); },
      detach: function (target, cb) { cb(); },
      sendCommand: function (target, method, params, cb) {
        if (method === 'DOM.getDocument') {
          cb({ root: { nodeId: 1 } });
        } else if (method === 'DOM.querySelector') {
          cb({ nodeId: 2 });
        } else if (method === 'CSS.getMatchedStylesForNode') {
          cb({
            matchedCSSRules: [{
              rule: {
                selectorList: { text: '.hero' },
                style: { cssProperties: [
                  { name: 'padding', value: '80px 24px' }
                ] }
              }
            }],
            pseudoElements: []
          });
        } else if (method === 'CSS.getComputedStyleForNode') {
          cb({ computedStyle: [] });
        } else if (method === 'Runtime.evaluate') {
          cb({ result: { value: '{}' } });
        } else {
          cb({});
        }
      }
    }
  };
  try {
    delete require.cache[require.resolve(path.join(ROOT, 'extension', 'hifi.js'))];
    var hifi = require(path.join(ROOT, 'extension', 'hifi.js'));
    var entries = allComponents(bp).slice(0, 3).map(function (comp) {
      return { id: comp.id, tag: comp.tag, depth: 0 };
    });
    var runInPage = function (tabId, mode) {
      if (mode === 'hifi-tag') return Promise.resolve(entries);
      return Promise.resolve({ removed: entries.length });
    };
    var stats = await hifi.capture(1, bp, runInPage);
    assert.equal(stats.authored, 3);
  } finally {
    delete global.chrome;
  }
  assert.equal(bp.capture_environment.high_fidelity, 'captured');
  assert.ok(!bp.limitations.some(function (l) {
    return l.startsWith('No hover or focus state capture yet');
  }), 'no stale hover/focus text after the high-fidelity pass');
  assert.equal(ndByKind(bp, 'authored-css').count, authoredBefore - 3);
  assert.equal(ndByKind(bp, 'authored-css').partially_resolved, true);
  assert.equal(ndByKind(bp, 'interaction-states').partially_resolved, true);
  /* ND labels drop by the 3 authored fills plus 1 state slot:
   * one of the three targeted components is an interactive link
   * whose hover/focus/active states are now tested (Group O1). */
  assert.equal(
    bp.confidence_summary.overall.by_label['Not Detected'], ndBefore - 4);
  var filled = allComponents(bp).filter(function (c) {
    return c.evidence.authored_styles === 'Source';
  });
  assert.equal(filled.length, 3);
  assert.deepEqual(validate(schema, bp), []);
});

test('C6 missing header/footer limitations only on full capture without them', async function () {
  var section = h('section', { rect: { width: 1280, height: 400 } },
    [h('p', { text: 'Only content', rect: { width: 300, height: 24 } })]);
  var doc = stub.makeDocument([section], { title: 'Bare page' });
  var win = stub.makeWindow(doc, {});
  var bp = await loadCapture({ document: doc, window: win }).capture.run('capture');
  assert.equal(bp.header, null);
  assert.equal(bp.footer, null);
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('No header element was detected');
  }));
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('No footer element was detected');
  }));
  assert.deepEqual(validate(schema, bp), []);
});

test('C3 element cap truncation is recorded, not silent', async function () {
  var kids = [];
  for (var i = 0; i < 5050; i++) {
    kids.push(h('p', { text: 'item ' + i, rect: { width: 100, height: 20 } }));
  }
  var section = h('section', { rect: { width: 1280, height: 900 } }, kids);
  var doc = stub.makeDocument([section], { title: 'Huge page' });
  var win = stub.makeWindow(doc, {});
  var bp = await loadCapture({ document: doc, window: win }).capture.run('capture');
  var cap = ndByKind(bp, 'element-cap');
  assert.ok(cap, 'element-cap record exists');
  assert.ok(cap.count >= 1);
  assert.equal(bp.confidence_summary.overall.component_count, 5000);
  assert.ok(bp.limitations.some(function (l) { return l.includes('element-cap'); }));
});

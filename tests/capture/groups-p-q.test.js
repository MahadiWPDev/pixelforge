'use strict';
/*
 * Phase 1 Groups P (screenshot engine) and Q (privacy hardening).
 * Fake chrome / CDP / IndexedDB / cropper harnesses, hand-rolled,
 * no new dependencies (owner decision D4). Nothing here is
 * Chrome-verified: real captureVisibleTab, CDP screenshots,
 * IndexedDB quota and popup rendering stay pending Group T.
 */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var stub = require('./dom-stub');
var h = stub.h;
var loadCapture = require('./load-capture').loadCapture;
var buildFabricatedPage = require('./fabricated-page').buildFabricatedPage;
var validate = require('./schema-validator').validate;

var ROOT = path.join(__dirname, '..', '..');
var privacy = require(path.join(ROOT, 'extension', 'privacy.js'));
var captureStore = require(path.join(ROOT, 'extension', 'capture-store.js'));
var screenshots = require(path.join(ROOT, 'extension', 'screenshots.js'));
var schema = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'schemas', 'blueprint.schema.json'), 'utf8'));

/* ---------------- fakes ---------------- */

function fakeIndexedDB(opts) {
  opts = opts || {};
  var stores = { blueprints: new Map(), screenshots: new Map() };
  var keyPaths = { blueprints: 'key', screenshots: 'ref' };
  function totalBytes() {
    var total = 0;
    stores.screenshots.forEach(function (record) {
      total += record.bytes || 0;
    });
    stores.blueprints.forEach(function (record) {
      total += JSON.stringify(record).length;
    });
    return total;
  }
  function makeRequest(run) {
    var request = {};
    queueMicrotask(function () {
      try {
        request.result = run();
        if (request.onsuccess) request.onsuccess();
        if (request._tx && request._tx.oncomplete) {
          request._tx.oncomplete();
        }
      } catch (err) {
        request.error = err;
        if (request.onerror) request.onerror();
        if (request._tx) {
          request._tx.error = err;
          if (request._tx.onabort) request._tx.onabort();
        }
      }
    });
    return request;
  }
  function objectStore(name, tx) {
    var map = stores[name];
    function req(run) {
      var request = makeRequest(run);
      request._tx = tx;
      return request;
    }
    return {
      put: function (record) {
        return req(function () {
          var key = record[keyPaths[name]];
          var previous = map.get(key);
          map.set(key, record);
          if (opts.quotaBytes && totalBytes() > opts.quotaBytes) {
            if (previous) map.set(key, previous);
            else map.delete(key);
            var err = new Error('Quota exceeded');
            err.name = 'QuotaExceededError';
            throw err;
          }
          return key;
        });
      },
      get: function (key) {
        return req(function () { return map.get(key); });
      },
      delete: function (key) {
        return req(function () { map.delete(key); });
      },
      clear: function () {
        return req(function () { map.clear(); });
      },
      getAll: function () {
        return req(function () { return Array.from(map.values()); });
      }
    };
  }
  var db = {
    objectStoreNames: {
      contains: function (name) { return !!stores[name]; }
    },
    createObjectStore: function (name) {
      stores[name] = stores[name] || new Map();
      return {};
    },
    transaction: function (name) {
      var tx = {};
      tx.objectStore = function (storeName) {
        return objectStore(storeName, tx);
      };
      return tx;
    }
  };
  return {
    _stores: stores,
    open: function () {
      var request = {};
      queueMicrotask(function () {
        request.result = db;
        if (request.onupgradeneeded) request.onupgradeneeded();
        if (request.onsuccess) request.onsuccess();
      });
      return request;
    }
  };
}

function fakeChromeStorage(initial) {
  var data = Object.assign({}, initial || {});
  return {
    _data: data,
    get: function (keys) {
      var out = {};
      keys.forEach(function (key) {
        if (key in data) out[key] = data[key];
      });
      return Promise.resolve(out);
    },
    set: function (object) {
      Object.assign(data, object);
      return Promise.resolve();
    },
    remove: function (keys) {
      keys.forEach(function (key) { delete data[key]; });
      return Promise.resolve();
    }
  };
}

/* Fake cropper: data URLs carry a registry of dimensions and a
 * controllable byte size via base64 padding. */
function fakeCropper() {
  var registry = new Map();
  var counter = 0;
  function make(width, height, bytes) {
    counter++;
    var payloadLength = Math.max(4,
      Math.ceil((bytes || 3000) * 4 / 3));
    var dataUrl = 'data:image/png;base64,' +
      'A'.repeat(payloadLength) + counter;
    registry.set(dataUrl, { width: width, height: height });
    return dataUrl;
  }
  return {
    make: make,
    inspect: function (dataUrl) {
      var size = registry.get(dataUrl);
      if (!size) return Promise.reject(new Error('unknown fake image'));
      return Promise.resolve(Object.assign({}, size));
    },
    crop: function (dataUrl, crop, scale) {
      var width = Math.round(crop.width * scale);
      var height = Math.round(crop.height * scale);
      return Promise.resolve({
        dataUrl: make(width, height, 2000),
        width: width, height: height
      });
    },
    stitch: function (tiles, widthCss, heightCss, scale) {
      var width = Math.round(widthCss * scale);
      var height = Math.round(heightCss * scale);
      return Promise.resolve({
        dataUrl: make(width, height, 4000),
        width: width, height: height
      });
    },
    resize: function (dataUrl, maxWidth) {
      var size = registry.get(dataUrl);
      if (!size || size.width <= maxWidth) {
        return Promise.resolve({
          dataUrl: dataUrl, width: size.width,
          height: size.height, resized: false
        });
      }
      var height = Math.max(1,
        Math.round(size.height * maxWidth / size.width));
      return Promise.resolve({
        dataUrl: make(maxWidth, height, 800),
        width: maxWidth, height: height, resized: true
      });
    }
  };
}

function fakeRunInPage(overrides) {
  overrides = overrides || {};
  var scroll = { x: 0, y: 0 };
  var calls = [];
  var fn = function (mode, opts) {
    calls.push({ mode: mode, opts: opts });
    if (overrides[mode]) return overrides[mode](opts, scroll);
    if (mode === 'screenshot-normalize') {
      return Promise.resolve({
        timeout_ms: 3000, waited_ms: 12,
        fonts: { available: true, loaded: 2, error: 0, loading: 0,
          timed_out: false, evidence: 'Measured', reason: null },
        images: { total: 3, loaded: 3, failed: 0, timed_out: 0,
          failed_examples: [], timed_out_examples: [],
          evidence: 'Measured' },
        animations: { state: 'recorded-not-frozen', running: 1,
          paused: 0, total: 1, evidence: 'Measured', reason: null },
        masks: [], policy: 'fake normalization'
      });
    }
    if (mode === 'screenshot-scroll') {
      scroll = { x: opts.x || 0, y: opts.y || 0 };
      return Promise.resolve({
        scroll_x: scroll.x, scroll_y: scroll.y,
        viewport: { width: 1280, height: 800 },
        device_pixel_ratio: 1,
        document: { width: 1280, height: 1792 }
      });
    }
    if (mode === 'screenshot-state') {
      return Promise.resolve({
        scroll_x: scroll.x, scroll_y: scroll.y,
        viewport: { width: 1280, height: 800 },
        device_pixel_ratio: 1,
        document: { width: 1280, height: 1792 }
      });
    }
    if (mode === 'screenshot-hide-ui') {
      return Promise.resolve({ hidden_count: 1 });
    }
    if (mode === 'screenshot-restore-ui') {
      return Promise.resolve({ restored_count: 1 });
    }
    return Promise.resolve(null);
  };
  fn.calls = calls;
  return fn;
}

async function fabricatedBlueprint() {
  var loaded = loadCapture(buildFabricatedPage());
  return loaded.capture.run('capture');
}

function makeEngine(deps) {
  deps = deps || {};
  var cropper = deps.cropper || fakeCropper();
  var idb = deps.indexedDB || fakeIndexedDB();
  var storage = deps.chromeStorage || fakeChromeStorage();
  var store = captureStore.createStore({
    indexedDB: idb, chromeStorage: storage
  });
  var engine = screenshots.createEngine({
    cropper: cropper,
    store: store,
    captureVisibleTab: deps.captureVisibleTab || function () {
      return Promise.resolve(cropper.make(1280, 800, 5000));
    },
    cdpCapture: deps.cdpCapture || function () {
      return Promise.reject(new Error('CDP not faked'));
    }
  });
  return {
    engine: engine, cropper: cropper, idb: idb,
    storage: storage, store: store
  };
}

var TAB = { id: 7, windowId: 3 };

/* ---------------- P1-P4: records, viewport, crops, full-page ---- */

test('P1-P4 standard path: viewport/header/sections/footer captured, full-page Not Detected fallback', async function () {
  var bp = await fabricatedBlueprint();
  var harness = makeEngine();
  var runInPage = fakeRunInPage();
  var result = await harness.engine.capture(TAB, bp, {
    highFidelity: false, runInPage: runInPage
  });
  var entries = bp.screenshots.entries;
  assert.deepEqual(entries.map(function (e) { return e.type; }),
    ['viewport', 'header', 'section', 'section', 'section',
     'footer', 'full-page']);
  var viewport = entries[0];
  assert.equal(viewport.status, 'captured');
  assert.equal(viewport.method, 'captureVisibleTab');
  assert.equal(viewport.image.width, 1280);
  assert.equal(viewport.image.height, 800);
  assert.equal(viewport.viewport.width, 1280);
  assert.ok(viewport.storage.ref.startsWith('shot:' + bp.capture_id));
  /* Bytes in IndexedDB, not in the Blueprint JSON. */
  var stored = await harness.store.getScreenshot(viewport.storage.ref);
  assert.ok(stored.data_url.startsWith('data:image/png'));
  assert.ok(!JSON.stringify(bp).includes('data:image/png;base64'));
  /* Section references resolve both ways. */
  var byId = {};
  entries.forEach(function (e) { byId[e.id] = e; });
  [bp.header].concat(bp.pages[0].sections, [bp.footer])
    .forEach(function (section) {
      assert.ok(byId[section.screenshot_ref], section.id + ' ref');
      assert.equal(byId[section.screenshot_ref].section_id, section.id);
      assert.equal(section.evidence.screenshot_ref, 'Measured');
    });
  var fullPage = entries[entries.length - 1];
  assert.equal(fullPage.status, 'not-detected');
  assert.match(fullPage.reason, /high-fidelity CDP/);
  assert.match(fullPage.reason, /Standard fallback/);
  assert.equal(bp.screenshots.status, 'partial');
  assert.equal(bp.capture_environment.screenshots_pass, 'partial');
  assert.equal(bp.screenshots.counts.captured, 6);
  assert.equal(bp.screenshots.counts.not_detected, 1);
  /* Aggregate record + limitation replaced the base-capture one. */
  var kinds = bp.confidence_summary.not_detected.map(function (r) {
    return r.kind;
  });
  assert.ok(!kinds.includes('screenshots'));
  assert.ok(kinds.includes('screenshot-failures'));
  assert.ok(bp.limitations.some(function (l) {
    return l.startsWith('Screenshots: 1 requested');
  }));
  /* Normalization: overlay/carousel/mask fields present. */
  assert.equal(bp.screenshots.normalization.status, 'captured');
  assert.equal(bp.screenshots.normalization.masks.length, 1);
  assert.match(bp.screenshots.normalization.masks[0].what,
    /PixelForge own UI/);
  /* Scroll restored to the original position at the end. */
  var scrollCalls = runInPage.calls.filter(function (c) {
    return c.mode === 'screenshot-scroll';
  });
  assert.deepEqual(scrollCalls[scrollCalls.length - 1].opts,
    { x: 0, y: 0 });
  assert.ok(runInPage.calls.some(function (c) {
    return c.mode === 'screenshot-restore-ui';
  }));
  assert.equal(result.cancelled, false);
  /* Schema validates the post-pass Blueprint. */
  assert.deepEqual(validate(schema, bp), []);
});

test('P3 tall section stitches with seams and sticky interference recorded', async function () {
  var bp = await fabricatedBlueprint();
  var tall = bp.pages[0].sections[0];
  tall.bbox = { x: 0, y: 72, width: 1280, height: 2000 };
  tall.height = 2000;
  var harness = makeEngine();
  await harness.engine.capture(TAB, bp, {
    highFidelity: false, runInPage: fakeRunInPage()
  });
  var entry = bp.screenshots.entries.filter(function (e) {
    return e.section_id === tall.id;
  })[0];
  assert.equal(entry.status, 'captured');
  assert.equal(entry.method, 'captureVisibleTab-stitch');
  assert.ok(entry.seams.length >= 2, 'horizontal seams marked');
  assert.ok(entry.crop.tiles.length >= 3, 'tiles recorded');
  assert.ok(entry.sticky_interference.length >= 1,
    'sticky header interference noted');
  assert.equal(entry.sticky_interference[0].position, 'sticky');
  /* Tile planner pure geometry: sticky offset applied. */
  var plan = screenshots.tilePlan(
    { x: 0, y: 0, width: 1280, height: 2000 },
    { width: 1280, height: 800 }, 72);
  assert.equal(plan.tiles[0].scroll_y, 0);
  assert.equal(plan.tiles[1].crop.y, 72);
  assert.ok(plan.seams.length >= 2);
});

test('P3/P4 high-fidelity CDP clip and beyond-viewport full-page', async function () {
  var bp = await fabricatedBlueprint();
  var cropper = fakeCropper();
  var cdpCalls = [];
  var harness = makeEngine({
    cropper: cropper,
    cdpCapture: function (tabId, request) {
      cdpCalls.push(request);
      var width = Math.round(request.clip.width * request.clip.scale);
      var height = Math.round(request.clip.height * request.clip.scale);
      return Promise.resolve(cropper.make(width, height, 6000));
    }
  });
  await harness.engine.capture(TAB, bp, {
    highFidelity: true, runInPage: fakeRunInPage()
  });
  var entries = bp.screenshots.entries;
  assert.ok(entries.every(function (e) {
    return e.status === 'captured';
  }), JSON.stringify(entries.map(function (e) {
    return [e.type, e.status, e.reason];
  })));
  var fullPage = entries[entries.length - 1];
  assert.equal(fullPage.method, 'CDP');
  assert.equal(fullPage.bbox.height, 1792);
  assert.ok(cdpCalls.every(function (c) {
    return c.beyondViewport === true && c.clip;
  }));
  assert.equal(bp.screenshots.status, 'captured');
  assert.equal(bp.capture_environment.screenshots_pass, 'captured');
  assert.deepEqual(validate(schema, bp), []);
});

test('P3 CDP failure falls back to scroll-and-crop with reason recorded', async function () {
  var bp = await fabricatedBlueprint();
  var harness = makeEngine({
    cdpCapture: function () {
      return Promise.reject(new Error('debugger attach denied'));
    }
  });
  await harness.engine.capture(TAB, bp, {
    highFidelity: true, runInPage: fakeRunInPage()
  });
  var section = bp.screenshots.entries.filter(function (e) {
    return e.type === 'section';
  })[0];
  assert.equal(section.status, 'captured');
  assert.equal(section.method, 'captureVisibleTab');
  assert.match(section.method_fallback_reason, /debugger attach denied/);
  var fullPage = bp.screenshots.entries.slice(-1)[0];
  assert.equal(fullPage.status, 'not-detected');
  assert.match(fullPage.reason, /Screenshot failed/);
});

/* ---------------- P5 normalization ---------------- */

test('P5 normalization records font/image timeouts, failures, animations, overlays, carousel', async function () {
  var page = buildFabricatedPage();
  page.document.fonts = {
    ready: new Promise(function () { /* never resolves */ }),
    forEach: function (fn) {
      fn({ family: 'Slow', status: 'loading' });
      fn({ family: 'Broken', status: 'error' });
    }
  };
  page.document.images = [
    { complete: false, naturalWidth: 0,
      currentSrc: 'https://example.com/slow.jpg?token=SECRET-SLOW',
      getAttribute: function () { return ''; },
      addEventListener: function () {} },
    { complete: true, naturalWidth: 0,
      currentSrc: 'https://example.com/broken.jpg',
      getAttribute: function () { return ''; } },
    { complete: true, naturalWidth: 800,
      currentSrc: 'https://example.com/ok.jpg',
      getAttribute: function () { return ''; } }
  ];
  page.document.getAnimations = function () {
    return [{ playState: 'running' }, { playState: 'paused' }];
  };
  var loaded = loadCapture(page);
  var record = await loaded.helpers.screenshotNormalize(
    { timeout_ms: 5 });
  record = JSON.parse(JSON.stringify(record));
  assert.equal(record.fonts.timed_out, true);
  assert.equal(record.fonts.error, 1);
  assert.equal(record.images.timed_out, 1);
  assert.equal(record.images.failed, 1);
  assert.equal(record.images.loaded, 1);
  assert.ok(!JSON.stringify(record).includes('SECRET-SLOW'),
    'timed-out image example URL is sanitized');
  assert.equal(record.animations.running, 1);
  assert.equal(record.animations.state, 'recorded-not-frozen');

  /* Overlay + carousel naming through the engine. */
  var bp = await fabricatedBlueprint();
  bp.overlays.items.push({
    id: 'overlay-99', kind: 'cookie-banner', section_id: null,
    current_state: 'visible'
  });
  bp.interactions.items.push({
    id: 'int-99', kind: 'carousel', section_id: 'sec-2',
    active_slide_index: 2, active_slide_component_id: 'cmp-9'
  });
  var harness = makeEngine();
  await harness.engine.capture(TAB, bp, {
    highFidelity: false, runInPage: fakeRunInPage()
  });
  var norm = bp.screenshots.normalization;
  assert.ok(norm.visible_overlays.some(function (o) {
    return o.kind === 'cookie-banner';
  }));
  assert.equal(norm.carousels[0].active_slide_index, 2);
});

/* ---------------- P6 storage and quota ---------------- */

test('P6 budget degradation: downscale then metadata-only, limitation recorded', async function () {
  var bp = await fabricatedBlueprint();
  var harness = makeEngine();
  await harness.engine.capture(TAB, bp, {
    highFidelity: false,
    runInPage: fakeRunInPage(),
    budgetBytes: 9000
  });
  var counts = bp.screenshots.counts;
  assert.ok(counts.captured >= 1, 'viewport stored first');
  assert.ok(counts.captured_not_stored >= 1,
    'later shots metadata-only under budget');
  assert.equal(bp.screenshots.storage.degraded, true);
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('storage degraded') ||
      l.includes('could not be stored');
  }));
  bp.screenshots.entries.forEach(function (entry) {
    assert.ok(entry.id && entry.type && entry.normalization_ref,
      'metadata always kept');
  });
});

test('P6 IndexedDB quota error degrades instead of crashing', async function () {
  var bp = await fabricatedBlueprint();
  var harness = makeEngine({
    indexedDB: fakeIndexedDB({ quotaBytes: 6000 })
  });
  await harness.engine.capture(TAB, bp, {
    highFidelity: false, runInPage: fakeRunInPage()
  });
  assert.ok(bp.screenshots.counts.captured >= 1);
  assert.ok(bp.screenshots.counts.captured_not_stored >= 1);
  assert.equal(bp.screenshots.storage.degraded, true);
});

test('P6 Blueprint storage: IndexedDB primary, fallback honesty, pruning', async function () {
  var storage = fakeChromeStorage({ pf_wp_url: 'https://example.com' });
  var store = captureStore.createStore({
    indexedDB: fakeIndexedDB(), chromeStorage: storage
  });
  var big = {
    capture_id: 'pf-big', source: { url: 'https://example.com/' },
    padding: 'x'.repeat(9000000)
  };
  var saved = await store.saveBlueprint(big);
  assert.equal(saved.stored, 'indexeddb');
  assert.ok(saved.bytes > captureStore.FALLBACK_MAX_BYTES,
    'cap-size Blueprint exceeds chrome.storage fallback ceiling');
  var loaded = await store.loadBlueprint();
  assert.equal(loaded.blueprint.capture_id, 'pf-big');
  assert.equal(loaded.stored_in, 'indexeddb');
  assert.ok(storage._data.pf_last_capture_meta);
  assert.ok(!('pf_last_capture' in storage._data),
    'legacy copy removed after IndexedDB save');
  /* Screenshot pruning on a newer capture. */
  await store.putScreenshot('shot:pf-big:shot-1', {
    capture_id: 'pf-big', data_url: 'data:image/png;base64,AAAA',
    bytes: 3
  });
  await store.saveBlueprint({
    capture_id: 'pf-next', source: { url: 'https://example.com/2' }
  });
  assert.equal(await store.getScreenshot('shot:pf-big:shot-1'), null);
  /* No IndexedDB + oversized: honest none, never silent. */
  var noIdb = captureStore.createStore({
    indexedDB: null, chromeStorage: fakeChromeStorage()
  });
  var refused = await noIdb.saveBlueprint(big);
  assert.equal(refused.stored, 'none');
  assert.match(refused.error, /too large/);
  var small = await noIdb.saveBlueprint({
    capture_id: 'pf-small', source: { url: 'https://example.com/' }
  });
  assert.equal(small.stored, 'chrome-storage');
});

/* ---------------- P7 failure honesty, P8 compare separation ------ */

test('P7 forced screenshot failure: Not Detected entries, capture intact', async function () {
  var bp = await fabricatedBlueprint();
  var harness = makeEngine({
    captureVisibleTab: function () {
      return Promise.reject(new Error('tab not capturable'));
    }
  });
  var result = await harness.engine.capture(TAB, bp, {
    highFidelity: false, runInPage: fakeRunInPage()
  });
  assert.equal(result.entries.length, 7);
  assert.ok(result.entries.every(function (e) {
    return e.status === 'not-detected' && e.reason;
  }));
  assert.equal(bp.screenshots.status, 'not-captured');
  assert.equal(bp.pages[0].sections.length, 3, 'capture intact');
  assert.ok(bp.limitations.some(function (l) {
    return l.startsWith('Screenshots:');
  }));
  assert.deepEqual(validate(schema, bp), []);
});

test('P7 cancellation mid-screenshots marks remaining shots and partial', async function () {
  var bp = await fabricatedBlueprint();
  var harness = makeEngine();
  var calls = 0;
  var result = await harness.engine.capture(TAB, bp, {
    highFidelity: false,
    runInPage: fakeRunInPage(),
    isCancelled: function () { return ++calls > 3; }
  });
  assert.equal(result.cancelled, true);
  assert.ok(result.entries.some(function (e) {
    return /cancelled/.test(e.reason || '');
  }));
});

test('P8 manual compare stays separate from the screenshot engine', function () {
  var compare = fs.readFileSync(
    path.join(ROOT, 'extension', 'compare.js'), 'utf8');
  var engine = fs.readFileSync(
    path.join(ROOT, 'extension', 'screenshots.js'), 'utf8');
  assert.ok(!compare.includes('PixelForgeScreenshots'));
  assert.ok(!engine.includes('compareScreenshots'));
  assert.ok(!engine.includes('PixelForgeCompare'));
  var readme = fs.readFileSync(
    path.join(ROOT, 'extension', 'README.md'), 'utf8');
  assert.match(readme, /Screenshot Compare/);
  assert.match(readme, /separate|distinct/i);
});

/* ---------------- Q2 form re-verification ---------------- */

test('Q2 serialized Blueprint contains no pre-filled/hidden/password markers', async function () {
  var form = h('form', {
    attrs: { action: '/send?token=SECRET-ACTION', method: 'post' },
    rect: { left: 0, top: 0, width: 600, height: 400 }
  }, [
    h('input', {
      attrs: { type: 'hidden', name: 'form_token',
        value: 'FIXTURE-HIDDEN-VALUE-DO-NOT-CAPTURE' },
      rect: { width: 0, height: 0 }, styles: { display: 'none' }
    }),
    h('label', { attrs: { 'for': 'f-name' }, text: 'Your name',
      rect: { width: 200, height: 22 } }),
    h('input', {
      attrs: { id: 'f-name', type: 'text', name: 'name',
        placeholder: 'Full name', value: 'Fixture Prefilled Name',
        autocomplete: 'name' },
      rect: { width: 520, height: 44 }, required: true,
      props: { value: 'Fixture Prefilled Name' }
    }),
    h('input', {
      attrs: { id: 'f-email', type: 'email', name: 'email',
        placeholder: 'you@example.com',
        value: 'prefilled@example.invalid', autocomplete: 'email' },
      rect: { width: 520, height: 44 },
      props: { value: 'prefilled@example.invalid' }
    }),
    h('input', {
      attrs: { id: 'f-password', type: 'password', name: 'password',
        placeholder: 'Password',
        value: 'fixture-password-do-not-capture' },
      rect: { width: 520, height: 44 },
      props: { value: 'fixture-password-do-not-capture' }
    }),
    h('textarea', {
      attrs: { id: 'f-message', name: 'message',
        placeholder: 'Tell us about the project' },
      text: 'Fixture prefilled message text that must not be captured.',
      rect: { width: 520, height: 120 },
      props: { value: 'Fixture prefilled message text' }
    }),
    h('div', {
      attrs: { contenteditable: 'true', 'class': 'editor' },
      text: 'User typed editable secret text',
      rect: { width: 520, height: 60 }
    }),
    h('button', { attrs: { type: 'submit' }, text: 'Send message',
      rect: { width: 180, height: 48 } })
  ]);
  var section = h('section', {
    attrs: { 'class': 'contact' },
    rect: { left: 0, top: 0, width: 1280, height: 600 }
  }, [h('h2', { text: 'Contact', rect: { width: 400, height: 40 } }),
      form]);
  var doc = stub.makeDocument([section], { title: 'Form privacy' });
  var win = stub.makeWindow(doc, {
    url: 'https://example.com/contact?session=SECRET-SOURCE&utm_source=x'
  });
  var bp = await loadCapture({ document: doc, window: win })
    .capture.run('capture');
  var json = JSON.stringify(bp);
  ['FIXTURE-HIDDEN-VALUE-DO-NOT-CAPTURE', 'fixture-password-do-not-capture',
   'Fixture Prefilled Name', 'prefilled@example.invalid',
   'Fixture prefilled message', 'User typed editable secret',
   'form_token', 'SECRET-ACTION', 'SECRET-SOURCE'].forEach(
    function (marker) {
      assert.ok(!json.includes(marker), marker + ' must not appear');
    });
  assert.ok(json.includes('utm_source=x'), 'ordinary param kept');
  var formComp = null;
  (function walk(comp) {
    if (comp.tag === 'form') formComp = comp;
    (comp.children || []).forEach(walk);
  })(bp.pages[0].sections[0].root);
  assert.ok(formComp);
  assert.deepEqual(formComp.form.fields.map(function (f) {
    return f.name;
  }), ['name', 'email', 'password', 'message']);
  assert.equal(formComp.form.fields[0].label, 'Your name');
  assert.equal(formComp.form.fields[0].placeholder, 'Full name');
  assert.equal(formComp.form.fields[0].autocomplete, 'name');
  assert.equal(formComp.form.fields[0].disabled, false);
  assert.ok(!('value' in formComp.form.fields[0]));
  assert.equal(bp.capture_record.privacy.form_values, 'never-read');
});

/* ---------------- Q3 URL policy, Q4 visible text ---------------- */

test('Q3 URL policy table: privacy.js and capture.js copies identical', function () {
  var page = buildFabricatedPage();
  var helpers = loadCapture(page).helpers;
  var cases = [
    ['https://example.invalid/account/reset?token=SECRET&next=/dashboard',
     'https://example.invalid/account/reset?next=%2Fdashboard'],
    ['https://example.invalid/share?session=SECRET&utm_source=fixture',
     'https://example.invalid/share?utm_source=fixture'],
    ['/services/web-design?utm_source=fixture&utm_medium=link',
     '/services/web-design?utm_source=fixture&utm_medium=link'],
    ['https://user:pass@example.com/a?x=1', 'https://example.com/a?x=1'],
    ['https://example.com/a#access_token=SECRET&section=1',
     'https://example.com/a#section=1'],
    ['https://cdn.example.com/img.jpg?X-Amz-Signature=SECRET&w=800',
     'https://cdn.example.com/img.jpg?w=800'],
    ['https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap',
     'https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap'],
    ['mailto:hello@fixture-studio.example',
     'mailto:hello@fixture-studio.example'],
    ['tel:+15550102030', 'tel:+15550102030'],
    ['javascript:alert(1)', ''],
    ['data:image/png;base64,SECRETBYTES', 'data:image/png'],
    ['#pricing', '#pricing'],
    ['/img/hero.jpg?v=123&width=1200', '/img/hero.jpg?v=123&width=1200']
  ];
  cases.forEach(function (pair) {
    assert.equal(privacy.sanitizeRecordedUrl(pair[0]), pair[1], pair[0]);
    assert.equal(helpers.sanitizeRecordedUrl(pair[0]), pair[1],
      'capture copy: ' + pair[0]);
  });
  assert.equal(
    privacy.sanitizeCssUrls('url("https://x/y.jpg?sig=SECRET&w=100")'),
    'url("https://x/y.jpg?w=100")');
});

test('Q3 token URLs stripped everywhere recorded; Q4 email/phone kept', async function () {
  var hero = h('section', {
    attrs: { 'class': 'hero' },
    rect: { left: 0, top: 0, width: 1280, height: 600 },
    styles: {
      'background-image':
        'url("https://cdn.example.com/hero.jpg?token=SECRET-BG&w=1600")'
    }
  }, [
    h('h1', { text: 'Privacy fixture', rect: { width: 600, height: 50 } }),
    h('p', {
      text: 'Email us at hello@fixture-studio.example or call ' +
        '+1 (555) 010-2030 during office hours.',
      rect: { width: 700, height: 30 }
    }),
    h('a', {
      attrs: { href: 'https://example.invalid/reset?token=SECRET-LINK&next=/dash' },
      text: 'Reset', rect: { width: 120, height: 24 }
    }),
    h('a', {
      attrs: { href: '/services?utm_source=fixture' },
      text: 'Services', rect: { width: 120, height: 24 }
    }),
    h('img', {
      attrs: {
        src: 'https://cdn.example.com/a.jpg?api_key=SECRET-IMG&w=800',
        alt: 'A', 'data-src': 'https://cdn.example.com/b.jpg?sig=SECRET-DATA'
      },
      rect: { width: 400, height: 300 },
      currentSrc: 'https://cdn.example.com/a.jpg?api_key=SECRET-IMG&w=800'
    }),
    h('iframe', {
      attrs: { src: 'https://example.com/embed?session=SECRET-FRAME',
        title: 'Embed' },
      rect: { width: 560, height: 315 }
    })
  ]);
  var doc = stub.makeDocument([hero], { title: 'URL privacy' });
  var win = stub.makeWindow(doc, {
    url: 'https://example.com/page?auth=SECRET-SOURCE&utm_medium=x'
  });
  var bp = await loadCapture({ document: doc, window: win })
    .capture.run('capture');
  var json = JSON.stringify(bp);
  ['SECRET-BG', 'SECRET-LINK', 'SECRET-IMG', 'SECRET-DATA',
   'SECRET-FRAME', 'SECRET-SOURCE'].forEach(function (marker) {
    assert.ok(!json.includes(marker), marker + ' stripped');
  });
  assert.ok(json.includes('utm_source=fixture'));
  assert.ok(json.includes('utm_medium=x'));
  assert.ok(json.includes('hello@fixture-studio.example'),
    'visible email kept as design content (D5)');
  assert.ok(json.includes('+1 (555) 010-2030'),
    'visible phone kept as design content (D5)');
  var record = bp.capture_record.privacy;
  assert.ok(record.url_params_stripped_count >= 5);
  assert.ok(record.url_param_names_stripped.includes('token'));
  assert.match(record.visible_text_policy, /kept as design/);
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- Q5 no transmission, retention, clear ----------- */

test('Q5 no network call in capture paths; deferred WordPress path untouched', function () {
  var capturePaths = [
    'extension/content/capture.js',
    'extension/screenshots.js',
    'extension/capture-store.js',
    'extension/privacy.js',
    'extension/hifi.js',
    'extension/responsive.js'
  ];
  capturePaths.forEach(function (file) {
    var code = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.ok(!/\bfetch\s*\(/.test(code), file + ' has no fetch');
    assert.ok(!/XMLHttpRequest|sendBeacon|WebSocket|EventSource/
      .test(code), file + ' has no other network API');
  });
  var popup = fs.readFileSync(
    path.join(ROOT, 'extension', 'popup.js'), 'utf8');
  var fetches = popup.match(/\bfetch\s*\(/g) || [];
  /* Phase 5 Group I2 adds exactly one more popup fetch: the
   * explicit-click asset download seam (credentials omitted,
   * gated and recorded by the asset-library core). Capture
   * paths above still never fetch. */
  assert.equal(fetches.length, 3,
    'popup fetches: pill CSS + deferred WordPress send + ' +
    'explicit-click asset download only');
  assert.match(popup, /credentials: 'omit'/);
  assert.match(popup, /wp-json\/pixelforge\/v1\/blueprint/);
  var manifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.deepEqual(manifest.permissions,
    ['activeTab', 'scripting', 'storage', 'debugger']);
  assert.equal(manifest.version_name, '0.0.02');
  assert.equal(manifest.version, '0.0.2');
});

test('Q5 clear-capture deletes Blueprint, screenshots, compare marks; keeps settings', async function () {
  var storage = fakeChromeStorage({
    pf_wp_url: 'https://example.com',
    pf_wp_token: 'keep-me-setting',
    pf_hifi: true,
    pf_shot_source: { dataUrl: 'x' },
    pf_shot_clone: { dataUrl: 'y' },
    pf_last_capture: { capture_id: 'legacy' }
  });
  var store = captureStore.createStore({
    indexedDB: fakeIndexedDB(), chromeStorage: storage
  });
  await store.saveBlueprint({
    capture_id: 'pf-clear', source: { url: 'https://example.com/' }
  });
  await store.putScreenshot('shot:pf-clear:shot-1', {
    capture_id: 'pf-clear', data_url: 'data:image/png;base64,AAAA',
    bytes: 3
  });
  var report = await store.clearCapture();
  assert.equal(report.blueprint_cleared, true);
  assert.equal(report.screenshots_cleared, 1);
  assert.equal(report.compare_marks_cleared, true);
  assert.deepEqual(report.errors, []);
  assert.equal((await store.loadBlueprint()).blueprint, null);
  assert.equal(await store.getScreenshot('shot:pf-clear:shot-1'), null);
  assert.ok(!('pf_shot_source' in storage._data));
  assert.ok(!('pf_last_capture_meta' in storage._data));
  assert.equal(storage._data.pf_wp_url, 'https://example.com');
  assert.equal(storage._data.pf_wp_token, 'keep-me-setting');
  assert.equal(storage._data.pf_hifi, true);
});

test('Q5 service worker PF_GET_CAPTURE / PF_CLEAR_CAPTURE harness', async function () {
  var bp = await fabricatedBlueprint();
  var idb = fakeIndexedDB();
  var storageData = { pf_hifi: false };
  var listeners = [];
  var sandbox = {
    console: console,
    setTimeout: setTimeout,
    queueMicrotask: queueMicrotask,
    URL: URL,
    URLSearchParams: URLSearchParams,
    indexedDB: idb,
    chrome: {
      runtime: {
        lastError: null,
        getURL: function (file) { return file; },
        onInstalled: { addListener: function () {} },
        onMessage: {
          addListener: function (fn) { listeners.push(fn); }
        }
      },
      storage: {
        local: {
          get: function (keys, callback) {
            var out = {};
            (Array.isArray(keys) ? keys : [keys]).forEach(
              function (key) {
                if (key in storageData) out[key] = storageData[key];
              });
            if (callback) callback(out);
            return Promise.resolve(out);
          },
          set: function (object, callback) {
            Object.assign(storageData, object);
            if (callback) callback();
            return Promise.resolve();
          },
          remove: function (keys, callback) {
            keys.forEach(function (key) { delete storageData[key]; });
            if (callback) callback();
            return Promise.resolve();
          }
        }
      },
      action: {
        setBadgeText: function () {},
        setBadgeBackgroundColor: function () {},
        onClicked: { addListener: function () {} }
      },
      scripting: {
        executeScript: function () {
          return Promise.reject(new Error('no page in harness'));
        }
      },
      tabs: {
        captureVisibleTab: function (windowId, opts, callback) {
          callback(null);
        },
        sendMessage: function () {}
      },
      debugger: {
        attach: function (target, version, callback) { callback(); },
        detach: function (target, callback) { callback(); },
        sendCommand: function (target, method, params, callback) {
          callback({});
        }
      }
    }
  };
  sandbox.self = sandbox;
  sandbox.importScripts = function () {
    Array.prototype.forEach.call(arguments, function (file) {
      var code = fs.readFileSync(
        path.join(ROOT, 'extension', 'background', file), 'utf8');
      vm.runInContext(code, sandbox, { filename: file });
    });
  };
  vm.createContext(sandbox);
  var swCode = fs.readFileSync(path.join(
    ROOT, 'extension', 'background', 'service-worker.js'), 'utf8');
  vm.runInContext(swCode, sandbox, { filename: 'service-worker.js' });
  function send(message, sender) {
    return new Promise(function (resolve) {
      var responded = false;
      listeners.forEach(function (listener) {
        listener(message, sender || {}, function (response) {
          if (!responded) { responded = true; resolve(response); }
        });
      });
      setTimeout(function () {
        if (!responded) resolve(null);
      }, 500);
    });
  }
  /* No sender tab: screenshot pass skipped, Blueprint stored. */
  var stored = await send(
    { type: 'PF_CAPTURE_RESULT', blueprint: bp }, {});
  assert.equal(stored.ok, true);
  assert.equal(stored.stored, 'indexeddb');
  var got = await send({ type: 'PF_GET_CAPTURE' }, {});
  assert.equal(got.ok, true);
  assert.equal(got.blueprint.capture_id, bp.capture_id);
  var cleared = await send({ type: 'PF_CLEAR_CAPTURE' }, {});
  assert.equal(cleared.ok, true);
  var after = await send({ type: 'PF_GET_CAPTURE' }, {});
  assert.equal(after.blueprint, null);
});

/* ---------------- prompt smoke with screenshots ------------------ */

test('P prompt smoke: screenshot evidence and Not Detected gaps in prompt', async function () {
  var bp = await fabricatedBlueprint();
  var harness = makeEngine();
  await harness.engine.capture(TAB, bp, {
    highFidelity: false, runInPage: fakeRunInPage()
  });
  var packLoader = fs.readFileSync(path.join(
    ROOT, 'extension', 'knowledge', 'pack-knowledge.js'), 'utf8');
  var sandbox = { console: console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(packLoader, sandbox);
  for (var i = 1; i <= 15; i++) /* chunk count synced with PF_PACK.knowledge_files (Phase 3 C) */ {
    vm.runInContext(fs.readFileSync(path.join(
      ROOT, 'extension', 'knowledge',
      'pack-widgets-' + i + '.js'), 'utf8'), sandbox);
  }
  var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
  var prompt = require(path.join(
    ROOT, 'extension', 'prompt-generator.js'));
  sandbox.PixelForgeMapper = mapper;
  var md = prompt.generate(bp, sandbox.PF_PACK);
  assert.match(md, /Screenshot evidence captured/);
  assert.match(md, /Screenshot Not Detected: full-page/);
  assert.ok(!md.includes('SECRET'));
});

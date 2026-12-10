'use strict';
/*
 * Phase 5 Groups I-L: user-triggered downloads over fabricated
 * request/save seams (no real asset is ever requested), prompt
 * Asset Mapping with summary parity across prompt/popup/pill,
 * the assets QA family with mirrors, privacy marker scan, popup
 * panel model and loader/README/manifest honesty. LV only.
 */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..', '..');
var harness = require('./asset-harness');
var assets = require(path.join(ROOT, 'extension',
  'asset-library.js'));
var captureQa = require(path.join(ROOT, 'extension',
  'capture-qa.js'));
var captureStore = require(path.join(ROOT, 'extension',
  'capture-store.js'));
var promptGen = require(path.join(ROOT, 'extension',
  'prompt-generator.js'));
var knowledge = require('./knowledge-harness');
var vm = require('vm');

/* popup.js runs in the popup document; load it in a vm sandbox
 * with a document stub and the asset core global, the same way
 * blueprint-model.test.js loads it. */
function loadPopup() {
  var sandbox = {
    console: console,
    setTimeout: setTimeout,
    module: { exports: {} },
    process: { versions: { node: process.versions.node } },
    document: { addEventListener: function () {} },
    PixelForgeAssets: assets
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'extension',
    'popup.js'), 'utf8'), sandbox,
    { filename: 'extension/popup.js' });
  return sandbox.module.exports;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
function appliedBlueprint() {
  var bp = harness.fabricatedAssetBlueprint();
  assets.applyAssetLibrary(bp);
  return bp;
}
function byUrl(records, url) {
  return records.filter(function (r) {
    return r.source_url === url;
  })[0];
}
function jpegBytes(extra) {
  var bytes = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
    0x49, 0x46, 0x00];
  for (var i = 0; i < (extra || 32); i++) bytes.push(0x11);
  bytes.push(0xff, 0xd9);
  return Uint8Array.from(bytes);
}
function pngBytes() {
  return Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a,
    0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
}
function textBytes(text) {
  return new TextEncoder().encode(text);
}
var NOW = function () { return '2026-12-10T00:00:00.000Z'; };

/* ---------------- Group I1 ---------------- */

test('I1 URL gate refuses private, metadata, token and scheme ' +
  'hostiles before any request', function () {
  var refused = [
    'http://127.0.0.1/assets/x.jpg',
    'http://localhost/assets/x.jpg',
    'http://app.localhost/assets/x.jpg',
    'http://printer.local/x.jpg',
    'http://intranet/x.jpg',
    'http://10.0.0.5/x.jpg',
    'http://172.16.4.2/x.jpg',
    'http://192.168.1.9/x.jpg',
    'http://169.254.169.254/latest/meta-data/',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://[::1]/x.jpg',
    'http://[fe80::1]/x.jpg',
    'http://[fd00::1]/x.jpg',
    'http://[::ffff:127.0.0.1]/x.jpg',
    'http://0x7f000001/x.jpg',
    'https://example.invalid/x.jpg?access_token=abc123',
    'https://user:pass@example.invalid/x.jpg',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'data:image/png;base64,iVBORw0KGgo=',
    'blob:https://example.invalid/1234'
  ];
  refused.forEach(function (url) {
    var gate = assets.validateDownloadUrl(url);
    assert.equal(gate.ok, false, url + ' refused');
    assert.ok(gate.errors.length, url + ' has a reason');
    assert.equal(gate.url, null);
  });
  var ok = assets.validateDownloadUrl('/assets/hero.jpg',
    { base_url: harness.SOURCE_URL });
  assert.equal(ok.ok, true);
  assert.equal(ok.url,
    'https://example.invalid/assets/hero.jpg');
  assert.equal(assets.isPrivateOrReservedHost(
    'cdn.example.invalid'), false);
  assert.equal(assets.isPrivateOrReservedHost(
    '8.8.8.8'), false);
});

test('I1 filename sanitization with kind-correct extension',
  function () {
    var record = { asset_id: 'asset-9',
      file_type: { value: 'jpg' } };
    assert.equal(assets.sanitizeDownloadFilename(record,
      { url: 'https://example.invalid/a/../../etc/passwd' }),
      'passwd.jpg');
    assert.equal(assets.sanitizeDownloadFilename(record,
      { url: 'https://example.invalid/img/photo.png?w=800',
        detected_file_type: 'jpg' }), 'photo.jpg');
    assert.equal(assets.sanitizeDownloadFilename(record,
      { url: 'https://example.invalid/img/my photo!.jpeg' }),
      'my-photo.jpg');
    assert.equal(assets.sanitizeDownloadFilename(
      { asset_id: 'asset-3', file_type: { value: 'png' } },
      { url: 'https://example.invalid/CON.png' }),
      'pixelforge-asset-3.png');
    assert.equal(assets.sanitizeDownloadFilename(record,
      { url: 'https://example.invalid/' }),
      'pixelforge-asset-9.jpg');
  });

test('I1 magic-byte validation refuses HTML-as-jpg and ' +
  'mismatches, accepts valid samples', function () {
  var bp = appliedBlueprint();
  var hero = byUrl(bp.assets,
    'https://example.invalid/assets/hero-1200.jpg');
  var html = assets.validateDownloadBytes(hero,
    textBytes('<!DOCTYPE html><html><body>login</body></html>'),
    { content_type: 'image/jpeg' });
  assert.equal(html.ok, false);
  assert.match(html.errors[0], /HTML page/);
  var wrongKind = assets.validateDownloadBytes(hero,
    pngBytes(), { content_type: 'image/png' });
  assert.equal(wrongKind.ok, false);
  assert.match(wrongKind.errors[0], /claims \.jpg/);
  var declared = assets.validateDownloadBytes(hero,
    jpegBytes(), { content_type: 'text/html' });
  assert.equal(declared.ok, false);
  assert.match(declared.errors[0], /declared content type/);
  var empty = assets.validateDownloadBytes(hero,
    new Uint8Array(0), {});
  assert.equal(empty.ok, false);
  var unknown = assets.validateDownloadBytes(hero,
    Uint8Array.from([1, 2, 3, 4, 5]), {});
  assert.equal(unknown.ok, false);
  var oversize = assets.validateDownloadBytes(hero,
    jpegBytes(64), { max_bytes: 16 });
  assert.equal(oversize.ok, false);
  assert.match(oversize.errors[0], /cap/);
  var good = assets.validateDownloadBytes(hero, jpegBytes(),
    { content_type: 'image/jpeg' });
  assert.equal(good.ok, true);
  assert.equal(good.detected.file_type, 'jpg');
  assert.equal(assets.detectFileType(
    textBytes('<svg xmlns="http://www.w3.org/2000/svg"/>'))
    .file_type, 'svg');
  assert.equal(assets.detectFileType(
    Uint8Array.from([0x77, 0x4f, 0x46, 0x32, 0, 0]))
    .file_type, 'woff2');
});

test('I1 SVG sanitizer strips script, handlers and external ' +
  'references with removals named', function () {
  var dirty = '<?xml version="1.0"?>' +
    '<!DOCTYPE svg [<!ENTITY x "y">]>' +
    '<svg xmlns="http://www.w3.org/2000/svg" ' +
    'onload="alert(1)"><script>alert(2)</script>' +
    '<foreignObject><body>hi</body></foreignObject>' +
    '<a href="javascript:alert(3)"><rect width="10"/></a>' +
    '<image href="https://evil.example.invalid/x.png"/>' +
    '<use href="#check"/><path id="check" d="M0 0h10"/>' +
    '<style>@import "https://evil.example.invalid/x.css";' +
    '</style></svg>';
  var clean = assets.sanitizeSvg(dirty);
  assert.equal(clean.ok, true);
  assert.ok(!/<script/i.test(clean.svg));
  assert.ok(!/onload/i.test(clean.svg));
  assert.ok(!/foreignObject/i.test(clean.svg));
  assert.ok(!/javascript:/i.test(clean.svg));
  assert.ok(!/evil\.example\.invalid/.test(clean.svg));
  assert.ok(!/ENTITY/.test(clean.svg));
  assert.match(clean.svg, /href="#check"/);
  assert.ok(clean.removed.length >= 4);
  assert.equal(assets.sanitizeSvg('<html>no</html>').ok,
    false);
  /* Through byte validation the saved bytes are sanitized. */
  var bp = appliedBlueprint();
  var logo = byUrl(bp.assets, '/assets/logo.svg');
  var validated = assets.validateDownloadBytes(logo,
    textBytes(dirty), { content_type: 'image/svg+xml' });
  assert.equal(validated.ok, true);
  assert.equal(validated.sanitized, true);
  assert.ok(!/<script/i.test(
    new TextDecoder().decode(validated.bytes)));
});

/* ---------------- Group I2 ---------------- */

function seam(response) {
  var calls = { request: [], save: [] };
  return {
    calls: calls,
    requestBytes: function (url, opts) {
      calls.request.push({ url: url, opts: opts });
      if (response instanceof Error) {
        return Promise.reject(response);
      }
      return Promise.resolve(
        typeof response === 'function'
          ? response(url) : response);
    },
    saveFile: function (file) {
      calls.save.push(file);
      return Promise.resolve();
    }
  };
}

test('I2 per-asset download success records measured outcome',
  async function () {
    var bp = appliedBlueprint();
    var hero = byUrl(bp.assets,
      'https://example.invalid/assets/hero-1200.jpg');
    var bytes = jpegBytes();
    var s = seam({ status: 200, content_type: 'image/jpeg',
      bytes: bytes });
    var result = await assets.downloadAsset(hero, {
      user_triggered: true, source_url: harness.SOURCE_URL,
      requestBytes: s.requestBytes, saveFile: s.saveFile,
      now: NOW });
    assert.equal(result.ok, true);
    assert.equal(result.outcome, 'downloaded');
    assert.equal(s.calls.request.length, 1);
    assert.equal(s.calls.request[0].opts.credentials, 'omit');
    assert.equal(s.calls.save.length, 1);
    assert.equal(s.calls.save[0].filename, 'hero-1200.jpg');
    assert.equal(result.record.download_status, 'downloaded');
    assert.equal(result.record.file_size, bytes.length);
    assert.equal(result.record.download.bytes, bytes.length);
    assert.equal(result.record.download.user_triggered, true);
    assert.equal(result.record.download.attempted_at,
      '2026-12-10T00:00:00.000Z');
    assert.equal(hero.download_status, 'not_verified',
      'input record is not mutated');
  });

test('I2 failures record restricted/missing with real error, ' +
  'one request, no save', async function () {
  var bp = appliedBlueprint();
  var hero = byUrl(bp.assets,
    'https://example.invalid/assets/hero-1200.jpg');
  var cases = [
    { response: new Error('Failed to fetch'),
      outcome: 'restricted', match: /Failed to fetch/ },
    { response: { status: 404, bytes: null },
      outcome: 'missing', match: /HTTP 404/ },
    { response: { status: 403, bytes: null },
      outcome: 'restricted', match: /HTTP 403/ },
    { response: { status: 200, content_type: 'text/html',
        bytes: textBytes('<html>consent</html>') },
      outcome: 'restricted', match: /HTML page/ },
    { response: { status: 200, content_type: 'image/jpeg',
        bytes: jpegBytes(64),
        final_url: 'http://169.254.169.254/x.jpg' },
      outcome: 'restricted', match: /redirected to a refused/ }
  ];
  for (var i = 0; i < cases.length; i++) {
    var s = seam(cases[i].response);
    var result = await assets.downloadAsset(hero, {
      user_triggered: true, source_url: harness.SOURCE_URL,
      requestBytes: s.requestBytes, saveFile: s.saveFile,
      now: NOW });
    assert.equal(result.ok, false);
    assert.equal(result.outcome, cases[i].outcome);
    assert.equal(result.record.download_status,
      cases[i].outcome);
    assert.match(result.record.download.error,
      cases[i].match);
    assert.equal(result.record.file_size, null);
    assert.equal(s.calls.request.length, 1,
      'exactly one request, no retry');
    assert.equal(s.calls.save.length, 0, 'nothing saved');
  }
  /* Oversize through the seam cap. */
  var s2 = seam({ status: 200, content_type: 'image/jpeg',
    bytes: jpegBytes(128) });
  var over = await assets.downloadAsset(hero, {
    user_triggered: true, source_url: harness.SOURCE_URL,
    max_bytes: 32, requestBytes: s2.requestBytes,
    saveFile: s2.saveFile, now: NOW });
  assert.equal(over.outcome, 'restricted');
  assert.match(over.error, /cap/);
  /* Save failure cannot claim downloaded. */
  var s3 = seam({ status: 200, content_type: 'image/jpeg',
    bytes: jpegBytes() });
  var saveFail = await assets.downloadAsset(hero, {
    user_triggered: true, source_url: harness.SOURCE_URL,
    requestBytes: s3.requestBytes,
    saveFile: function () {
      return Promise.reject(new Error('disk full'));
    }, now: NOW });
  assert.equal(saveFail.outcome, 'restricted');
  assert.match(saveFail.error, /could not be saved: disk full/);
});

test('I2 refusals happen before any request', async function () {
  var bp = appliedBlueprint();
  var hero = byUrl(bp.assets,
    'https://example.invalid/assets/hero-1200.jpg');
  var inline = bp.assets.filter(function (r) {
    return r.download_status === 'inline_vector';
  })[0];
  var s = seam({ status: 200, bytes: jpegBytes() });
  var notClicked = await assets.downloadAsset(hero, {
    source_url: harness.SOURCE_URL,
    requestBytes: s.requestBytes, saveFile: s.saveFile });
  assert.equal(notClicked.refused, true);
  assert.equal(notClicked.recorded, false);
  var noFile = await assets.downloadAsset(inline, {
    user_triggered: true, source_url: harness.SOURCE_URL,
    requestBytes: s.requestBytes, saveFile: s.saveFile });
  assert.equal(noFile.refused, true);
  assert.equal(noFile.record.download_status, 'inline_vector',
    'no-file status is never overwritten');
  assert.equal(s.calls.request.length, 0);
  /* Gate refusal is recorded restricted, still no request. */
  var hostile = clone(hero);
  hostile.source_url = 'http://127.0.0.1/hero.jpg';
  hostile.resolved_url = null;
  var gated = await assets.downloadAsset(hostile, {
    user_triggered: true, source_url: harness.SOURCE_URL,
    requestBytes: s.requestBytes, saveFile: s.saveFile,
    now: NOW });
  assert.equal(gated.outcome, 'restricted');
  assert.match(gated.error, /refused before any request/);
  assert.equal(s.calls.request.length, 0);
  /* Possibly-expired needs acknowledgement first. */
  var expired = bp.assets.filter(function (r) {
    return r.possibly_expired &&
      r.download_status === 'not_verified';
  })[0];
  assert.ok(expired, 'harness carries a possibly-expired asset');
  var unacked = await assets.downloadAsset(expired, {
    user_triggered: true, source_url: harness.SOURCE_URL,
    requestBytes: s.requestBytes, saveFile: s.saveFile,
    now: NOW });
  assert.equal(unacked.refused, true);
  assert.match(unacked.error, /possibly expired/);
  assert.equal(s.calls.request.length, 0);
});

/* ---------------- Group I3 ---------------- */

test('I3 bulk plan is same-origin only with honest skips',
  function () {
    var bp = appliedBlueprint();
    var plan = assets.planBulkDownload(bp.assets,
      { source_url: harness.SOURCE_URL });
    assert.ok(plan.eligible.length > 0);
    plan.eligible.forEach(function (record) {
      assert.equal(record.provenance.origin_class,
        'same-origin');
      assert.ok(['not_verified', 'downloadable']
        .indexOf(record.download_status) !== -1);
      assert.ok(!record.possibly_expired);
    });
    var skippedById = {};
    plan.skipped.forEach(function (skip) {
      skippedById[skip.asset_id] = skip.reason;
    });
    var cross = byUrl(bp.assets,
      'https://cdn.example.invalid/photos/team.jpg');
    assert.match(skippedById[cross.asset_id],
      /bulk download covers same-origin/);
    assert.equal(plan.eligible.length + plan.skipped.length,
      bp.assets.length);
  });

test('I3 bulk run is sequential with progress, cancel and ' +
  'licence gate', async function () {
  var bp = appliedBlueprint();
  var plan = assets.planBulkDownload(bp.assets,
    { source_url: harness.SOURCE_URL });
  var order = [];
  var progress = [];
  var s = seam(function (url) {
    order.push(url);
    return { status: 200, content_type: null,
      bytes: url.endsWith('.svg')
        ? textBytes('<svg xmlns="http://www.w3.org/2000/svg"/>')
        : url.endsWith('.woff2')
          ? Uint8Array.from([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0])
          : url.endsWith('.woff')
            ? Uint8Array.from([0x77, 0x4f, 0x46, 0x46, 0, 0])
            : url.endsWith('.mp4')
              ? Uint8Array.from([0, 0, 0, 24, 0x66, 0x74,
                  0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])
              : url.endsWith('.cur')
                ? Uint8Array.from([0, 0, 2, 0, 1, 0])
                : url.endsWith('.png') ? pngBytes()
                : jpegBytes() };
  });
  var refused = await assets.bulkDownloadAssets(bp.assets, {
    user_triggered: true, source_url: harness.SOURCE_URL,
    requestBytes: s.requestBytes, saveFile: s.saveFile });
  assert.equal(refused.refused, true);
  assert.equal(s.calls.request.length, 0,
    'no licence acknowledgement, no request');
  var cancelAfter = 3;
  var result = await assets.bulkDownloadAssets(bp.assets, {
    user_triggered: true, licence_acknowledged: true,
    source_url: harness.SOURCE_URL,
    requestBytes: s.requestBytes, saveFile: s.saveFile,
    now: NOW,
    isCancelled: function () {
      return progress.length >= cancelAfter;
    },
    onProgress: function (p) { progress.push(p); } });
  assert.equal(result.cancelled, true);
  assert.equal(result.completed, cancelAfter);
  assert.equal(progress.length, cancelAfter);
  assert.equal(progress[0].total, plan.eligible.length);
  assert.equal(order.length, cancelAfter,
    'sequential: cancel stops further requests');
  assert.ok(result.skipped.length > 0);
  result.results.forEach(function (entry) {
    assert.ok(entry.record.download,
      'per-file outcome recorded');
  });
});

/* ---------------- Group I4 ---------------- */

function fakeIndexedDB() {
  var stores = { blueprints: new Map(),
    screenshots: new Map() };
  var keyPaths = { blueprints: 'key', screenshots: 'ref' };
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
      }
    });
    return request;
  }
  var db = {
    objectStoreNames: {
      contains: function (name) { return !!stores[name]; } },
    createObjectStore: function (name) {
      stores[name] = stores[name] || new Map();
      return {};
    },
    transaction: function (name) {
      var tx = {};
      tx.objectStore = function (storeName) {
        var map = stores[storeName];
        function req(run) {
          var request = makeRequest(run);
          request._tx = tx;
          return request;
        }
        return {
          put: function (record) {
            return req(function () {
              map.set(record[keyPaths[storeName]], record);
              return record[keyPaths[storeName]];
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
            return req(function () {
              return Array.from(map.values());
            });
          }
        };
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
function fakeChromeStorage() {
  var data = {};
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

test('I4 download outcomes persist in stored Blueprint and ' +
  'clear-capture removes them', async function () {
  var bp = appliedBlueprint();
  var hero = byUrl(bp.assets,
    'https://example.invalid/assets/hero-1200.jpg');
  var s = seam({ status: 200, content_type: 'image/jpeg',
    bytes: jpegBytes() });
  var result = await assets.downloadAsset(hero, {
    user_triggered: true, source_url: harness.SOURCE_URL,
    requestBytes: s.requestBytes, saveFile: s.saveFile,
    now: NOW });
  bp.assets = bp.assets.map(function (record) {
    return record.asset_id === result.record.asset_id
      ? result.record : record;
  });
  var counts = assets.summarizeAssets(bp.assets,
    bp.asset_library.excluded);
  bp.asset_library.counts_by_status = counts.counts_by_status;
  var idb = fakeIndexedDB();
  var store = captureStore.createStore({
    indexedDB: idb, chromeStorage: fakeChromeStorage() });
  var saved = await store.saveBlueprint(bp);
  assert.equal(saved.stored, 'indexeddb');
  var loaded = await store.loadBlueprint();
  var loadedHero = byUrl(loaded.blueprint.assets,
    'https://example.invalid/assets/hero-1200.jpg');
  assert.equal(loadedHero.download_status, 'downloaded');
  assert.equal(loadedHero.download.filename, 'hero-1200.jpg');
  assert.ok(!JSON.stringify(loaded.blueprint)
    .includes('/9j/'), 'downloaded bytes are not stored');
  var report = await store.clearCapture();
  assert.equal(report.blueprint_cleared, true);
  var after = await store.loadBlueprint();
  assert.equal(after.blueprint, null,
    'clear-capture removes download records with the capture');
  assert.equal(idb._stores.blueprints.size, 0);
});

/* ---------------- Group J ---------------- */

test('J1 asset mapping grouped with fields and warnings',
  function () {
    var bp = appliedBlueprint();
    var lines = promptGen.assetMappingLines(bp);
    var text = lines.join('\n');
    assert.match(text, /\*\*Header assets\*\*/);
    assert.match(text, /\*\*Footer assets\*\*/);
    assert.match(text, /\*\*Section assets: Hero section\*\*/);
    assert.match(text, /asset-2\*\* image \/ foreground/);
    assert.match(text, /Original URL: https:\/\/example\.invalid\/assets\/hero-1200\.jpg/);
    assert.match(text, /Alt text: "Hero product photo"/);
    assert.match(text, /intrinsic 1200x800 \(Measured\)/);
    assert.match(text, /Variants: 600w/);
    assert.match(text, /Destination: /);
    assert.match(text, /Download status: not_verified/);
    assert.match(text, /licence unknown - confirm authorization/);
    assert.match(text, /hotlink risk: cross-origin/);
    assert.match(text, /possibly expired or restricted/);
    assert.match(text, /Never hotlink the source URL/);
    assert.ok(!/download status: downloaded/.test(text),
      'no downloaded claim without a record');
    assert.match(text, /tracking\/hidden asset\(s\) were excluded/);
    /* Reuse cross-reference for the header/footer logo. */
    assert.match(text, /reused here/);
  });

test('J1 zero-asset and flat honesty, planted downloaded ' +
  'claim not repeated', function () {
  var zero = promptGen.assetMappingLines(
    { assets: [], asset_library: { excluded: [] } })
    .join('\n');
  assert.match(zero, /No assets were discovered/);
  assert.match(zero, /Assets: 0 in the asset library/);
  var flat = promptGen.assetMappingLines(
    harness.fabricatedAssetBlueprint()).join('\n');
  assert.match(flat, /library not recorded yet/);
  var bp = appliedBlueprint();
  bp.assets[1].download_status = 'downloaded';
  bp.assets[1].download = null;
  var planted = promptGen.assetMappingLines(bp).join('\n');
  assert.match(planted,
    /downloaded is claimed without a download record/);
});

test('J1/J2 prompt integration: Asset Mapping part before ' +
  'Limitations, summary and QA counts present', function () {
  global.PixelForgeMapper = require(path.join(ROOT,
    'extension', 'mapper.js'));
  try {
    var bp = harness.fabricatedAssetBlueprint();
    var md = promptGen.generate(bp,
      knowledge.loadRuntimePack(), {});
    /* Phase 6 (G4): asset mapping is part 12, limitations
     * part 18 of the nineteen-part main guide. */
    var assetPart = md.indexOf(
      '## 12. Asset Mapping and Original Files');
    var limitations = md.indexOf(
      '## 18. Known Limitations and Confidence');
    assert.ok(assetPart !== -1 && limitations !== -1);
    assert.ok(assetPart < limitations);
    assert.ok(md.includes(assets.assetSummaryLine(bp)),
      'identical summary line in prompt');
    assert.match(md, /Asset QA self-checks: 9 pass, 0 fail/);
    assert.equal(bp.capture_qa.asset_counts.pass, 9);
  } finally {
    delete global.PixelForgeMapper;
  }
});

function extractSummaryFn(file) {
  var code = fs.readFileSync(path.join(ROOT, file), 'utf8');
  var start = code.indexOf(
    '  function assetSummaryLine(blueprint) {');
  assert.ok(start !== -1, file + ' carries the summary copy');
  var i = code.indexOf('{', start);
  var depth = 0;
  for (var j = i; j < code.length; j++) {
    if (code[j] === '{') depth++;
    else if (code[j] === '}') {
      depth--;
      if (depth === 0) return code.slice(start, j + 1);
    }
  }
  throw new Error('unterminated summary fn in ' + file);
}

test('J2 summary line identical across prompt, popup, pill ' +
  'and core, counts match manifest', function () {
  var files = ['extension/asset-library.js',
    'extension/prompt-generator.js', 'extension/popup.js',
    'extension/pill/pill.js'];
  var copies = files.map(extractSummaryFn);
  copies.forEach(function (copy) {
    assert.equal(copy, copies[0],
      'summary copies are byte-identical');
  });
  var bp = appliedBlueprint();
  var line = assets.assetSummaryLine(bp);
  assert.equal(promptGen.assetSummaryLine(bp), line);
  var manifest = assets.buildManifest(bp);
  assert.match(line, new RegExp('Assets: ' +
    manifest.summary.total + ' in library'));
  assert.match(line, new RegExp(
    manifest.summary.excluded_count +
    ' excluded tracking/hidden'));
  assert.match(line, new RegExp(
    manifest.summary.cross_origin_count + ' cross-origin'));
  /* Popup summary carries the identical line. */
  var popup = loadPopup();
  assert.ok(popup.blueprintSummaryLines(bp).includes(line));
  assert.equal(popup.assetSummaryLine(bp), line);
  /* Pre-mapping honesty on every surface. */
  var flatBp = harness.fabricatedAssetBlueprint();
  assert.match(assets.assetSummaryLine(flatBp),
    /library not recorded yet/);
  assert.match(assets.assetSummaryLine(null),
    /no asset records/);
});

/* ---------------- Group K ---------------- */

test('K1 asset QA family clean passes, planted violations ' +
  'fail their named check', function () {
  var bp = appliedBlueprint();
  var checks = assets.assetQaChecks(bp);
  assert.equal(checks.length, 9);
  checks.forEach(function (check) {
    assert.equal(check.group, 'assets');
    assert.equal(check.status, 'pass', check.id);
  });
  assert.deepEqual(assets.assetQaChecks(
    harness.fabricatedAssetBlueprint()), [],
    'silent before mapping, never a soft pass');
  var plants = [
    { id: 'asset-references-resolve', mutate: function (b) {
        b.pages[0].sections[0].root.children[0]
          .asset_refs = ['asset-999'];
      } },
    { id: 'asset-manifest-complete', mutate: function (b) {
        b.assets.push(clone(b.assets[1]));
      } },
    { id: 'asset-statuses-honest', mutate: function (b) {
        b.assets[1].download_status = 'downloaded';
        b.assets[1].download = null;
      } },
    { id: 'asset-urls-token-free', mutate: function (b) {
        b.assets[1].source_url += '?access_token=planted';
      } },
    { id: 'asset-usage-locations', mutate: function (b) {
        b.assets[1].used_in = [];
      } },
    { id: 'asset-dedupe-holds', mutate: function (b) {
        b.assets[2].source_url = b.assets[1].source_url;
        b.assets[2].resolved_url = null;
      } },
    { id: 'asset-destinations-valid', mutate: function (b) {
        b.assets[1].suggested_elementor_target.widget = 'html';
      } },
    { id: 'asset-licence-note', mutate: function (b) {
        b.assets[1].provenance.licence_note =
          'free to use commercially';
      } },
    { id: 'asset-summary-counts', mutate: function (b) {
        b.asset_library.total = 999;
      } }
  ];
  plants.forEach(function (plant) {
    var mutated = appliedBlueprint();
    plant.mutate(mutated);
    var failed = assets.assetQaChecks(mutated).filter(
      function (check) { return check.status === 'fail'; });
    assert.ok(failed.some(function (check) {
      return check.id === plant.id;
    }), plant.id + ' fails by name');
  });
});

test('K1 failures mirror into limitations and confidence, ' +
  'preserved across refresh, pruned when fixed', function () {
  var bp = appliedBlueprint();
  bp.assets[1].download_status = 'downloaded';
  bp.assets[1].download = null;
  bp.limitations = bp.limitations || [];
  bp.confidence_summary = bp.confidence_summary ||
    { not_detected: [] };
  if (!Array.isArray(bp.confidence_summary.not_detected)) {
    bp.confidence_summary.not_detected = [];
  }
  var qa = captureQa.refreshAssetQa(bp);
  assert.ok(qa.asset_counts.fail >= 1);
  assert.ok(bp.limitations.some(function (line) {
    return line.indexOf('Asset QA: asset-statuses-honest') === 0;
  }));
  assert.ok(bp.confidence_summary.not_detected.some(
    function (rec) { return rec.kind === 'asset-qa'; }));
  /* Capture refresh preserves the family and its mirrors. */
  captureQa.applyCaptureQa(bp);
  assert.ok(bp.capture_qa.checks.some(function (check) {
    return check.group === 'assets' &&
      check.id === 'asset-statuses-honest' &&
      check.status === 'fail';
  }));
  assert.ok(bp.limitations.some(function (line) {
    return line.indexOf('Asset QA:') === 0;
  }));
  /* Fixing the record prunes the stale failure. */
  bp.assets[1].download_status = 'not_verified';
  captureQa.refreshAssetQa(bp);
  assert.equal(bp.capture_qa.asset_counts.fail, 0);
  assert.ok(!bp.limitations.some(function (line) {
    return line.indexOf('Asset QA:') === 0;
  }));
  assert.ok(!bp.confidence_summary.not_detected.some(
    function (rec) { return rec.kind === 'asset-qa'; }));
});

test('K2 privacy marker scan over records, manifest and ' +
  'prompt asset section', function () {
  var bp = appliedBlueprint();
  /* Plant markers where a leak would ride: they must not be
   * present in the clean corpus outputs at all. */
  var markers = ['PF-MARKER-PASSWORD-VALUE',
    'PF-MARKER-TOKEN-VALUE', 'PF-MARKER-INPUT-VALUE'];
  var outputs = [
    JSON.stringify(bp.assets),
    JSON.stringify(assets.buildManifest(bp)),
    assets.buildManifestCsv(bp),
    promptGen.assetMappingLines(bp).join('\n')
  ];
  outputs.forEach(function (output) {
    markers.forEach(function (marker) {
      assert.ok(!output.includes(marker));
    });
    assert.ok(!/access_token=|signature=[A-Za-z0-9]/.test(output),
      'no token values in output');
  });
  /* Provenance scan extended to the new files, 0 findings. */
  var scan = require(path.join(ROOT, 'tools',
    'scan-knowledge-provenance.js'));
  var files = scan.defaultFiles(ROOT);
  assert.ok(files.some(function (f) {
    return f.endsWith(path.join('extension',
      'asset-library.js'));
  }));
  assert.ok(files.some(function (f) {
    return f.endsWith(path.join('docs', 'phase-5-todo.md'));
  }));
  var result = scan.scanFiles(files, ROOT);
  assert.equal(result.findings.length, 0,
    JSON.stringify(result.findings));
});

/* ---------------- Group L ---------------- */

test('L1 popup panel model groups, reuse and bulk counts; ' +
  'panel wiring present and disabled without capture',
  function () {
    var popup = loadPopup();
    var bp = appliedBlueprint();
    var model = popup.assetPanelModel(bp);
    assert.equal(model.summary_line,
      assets.assetSummaryLine(bp));
    assert.equal(model.records.length, bp.assets.length);
    var titles = model.groups.map(function (g) {
      return g.title;
    });
    assert.equal(titles[0], 'Header');
    assert.ok(titles.some(function (t) {
      return t.indexOf('Section:') === 0;
    }));
    assert.ok(model.groups.some(function (g) {
      return g.entries.some(function (e) { return e.reuse; });
    }), 'reuse entries marked');
    assert.ok(model.bulk_eligible > 0);
    assert.ok(model.bulk_skipped.length > 0);
    var empty = popup.assetPanelModel(null);
    assert.equal(empty.has_capture, false);
    assert.equal(empty.groups.length, 0);
    var html = fs.readFileSync(path.join(ROOT, 'extension',
      'popup.html'), 'utf8');
    ['asset-panel', 'btn-asset-manifest-json',
     'btn-asset-manifest-csv', 'btn-asset-bulk',
     'btn-asset-bulk-cancel', 'asset-list'].forEach(
      function (id) {
        assert.ok(html.includes('id="' + id + '"'), id);
      });
    assert.match(html,
      /id="btn-asset-manifest-json" type="button" disabled/);
    assert.match(html,
      /id="btn-asset-bulk" type="button" disabled/);
    var popupCode = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.js'), 'utf8');
    assert.match(popupCode, /referrerPolicy = 'no-referrer'/);
    assert.match(popupCode, /loading = 'lazy'/);
    assert.match(popupCode, /credentials: 'omit'/);
    assert.match(popupCode, /BULK_LICENCE_WARNING/);
  });

test('L2 loader lists include asset-library in order ' +
  '(popup, service worker stack, target stack, pill parity)',
  function () {
    function orderIn(file, names) {
      var code = fs.readFileSync(path.join(ROOT, file),
        'utf8');
      var positions = names.map(function (name) {
        return code.indexOf(name);
      });
      positions.forEach(function (pos, i) {
        assert.ok(pos !== -1, file + ' loads ' + names[i]);
      });
      for (var i = 1; i < positions.length; i++) {
        assert.ok(positions[i] > positions[i - 1],
          file + ' order ' + names.join(' < '));
      }
    }
    orderIn('extension/popup.html',
      ['privacy.js', 'asset-library.js', 'css-translation.js',
       'mapper.js', 'prompt-generator.js']);
    orderIn('extension/background/service-worker.js',
      ["'privacy.js'", "'asset-library.js'",
       "'css-translation.js'", "'mapper.js'",
       "'prompt-generator.js'"]);
    var popupCode = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.js'), 'utf8');
    var stack = popupCode.slice(
      popupCode.indexOf('TARGET_STACK_FILES'));
    assert.ok(stack.indexOf("'asset-library.js'") !== -1 &&
      stack.indexOf("'asset-library.js'") <
        stack.indexOf("'css-translation.js'"),
      'target stack loads asset-library before css-translation');
    var pillCode = fs.readFileSync(path.join(ROOT,
      'extension', 'pill', 'pill.js'), 'utf8');
    assert.match(pillCode, /assetSummaryLine\(blueprint\)/);
    assert.match(pillCode, /window\.PixelForgeAssets/);
  });

test('L3 README asset claims trace to code; manifest and ' +
  'version unchanged; core stays pure', function () {
  var readme = fs.readFileSync(path.join(ROOT, 'extension',
    'README.md'), 'utf8');
  assert.match(readme, /## Asset Library \(Phase 5 Groups A-L\)/);
  assert.match(readme, /No silent downloading/);
  assert.match(readme, /credentials omitted/);
  assert.match(readme, /50 MiB/);
  assert.match(readme, /locally verified only \(LV/);
  assert.ok(!/Labelled `url\(\)` asset references wait/.test(
    readme), 'Phase 4-era wording fixed');
  var manifest = JSON.parse(fs.readFileSync(path.join(ROOT,
    'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.2');
  assert.equal(manifest.version_name, '0.0.02');
  assert.deepEqual(manifest.permissions.slice().sort(),
    ['activeTab', 'debugger', 'scripting', 'storage']);
  assert.ok(!manifest.permissions.includes('downloads'));
  var core = fs.readFileSync(path.join(ROOT, 'extension',
    'asset-library.js'), 'utf8');
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|chrome\./.test(core),
    'no request/DOM/chrome in the pure core');
});

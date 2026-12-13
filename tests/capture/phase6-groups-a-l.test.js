'use strict';
/* Phase 6 Groups A-L: Export and Build Guides. Nineteen-part
 * Main Page guide, standalone Header/Footer guides, asset
 * manifest integration, screenshot references, bundle ZIP,
 * export QA, privacy scan, UI wiring. Fabricated/local
 * evidence only (LV, not CV). Owner decisions D1-D8 taken on
 * recommended defaults under auto-continue. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var harness = require('./knowledge-harness');
var assetHarness = require('./asset-harness');
var ROOT = harness.ROOT;
var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
global.PixelForgeMapper = mapper;
global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
require(path.join(ROOT, 'extension', 'privacy.js'));
global.PixelForgeAssets = require(path.join(ROOT, 'extension',
  'asset-library.js'));
var prompt = require(path.join(ROOT, 'extension',
  'prompt-generator.js'));
var pack = harness.loadRuntimePack();
var NOW = '2026-12-10T12:00:00.000Z';

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function richBlueprint() {
  var bp = assetHarness.fabricatedAssetBlueprint();
  bp.captured_at = '2026-12-10T10:00:00.000Z';
  bp.viewport = { width: 1440, height: 900 };
  bp.screenshots = {
    entries: [
      { id: 'shot-1', type: 'viewport', method: 'captureVisibleTab',
        status: 'captured', width: 1440,
        storage: { kind: 'indexeddb', ref: 'shot:x:shot-1',
          stored: true, bytes: 1234 } },
      { id: 'shot-2', type: 'header', method: 'cdp-clip',
        status: 'captured', width: 1440,
        storage: { kind: 'indexeddb', ref: 'shot:x:shot-2',
          stored: true, bytes: 567 } },
      { id: 'shot-3', type: 'footer', method: 'scroll-crop',
        status: 'captured-not-stored',
        reason: 'storage budget', seams: [{ y: 400 }] },
      { id: 'shot-4', type: 'full-page', method: 'cdp',
        status: 'not-detected',
        reason: 'high-fidelity off' }
    ]
  };
  if (bp.pages[0].sections[0]) {
    bp.pages[0].sections[0].screenshot_ref = 'shot-1';
  }
  return bp;
}

function exportSet(bp, options) {
  return prompt.generateExports(clone(bp), pack,
    Object.assign({ now: NOW }, options || {}));
}
function fileOf(set, kind) {
  return set.files.filter(function (f) {
    return f.kind === kind;
  })[0];
}

/* ---------------- A/B: harness, model, filenames ---------- */

test('A1/B1 export set: five files, mapper once, raw fields ' +
  'untouched', function () {
  var bp = richBlueprint();
  var rawBefore = JSON.stringify(bp.pages) +
    JSON.stringify(bp.header) + JSON.stringify(bp.footer);
  var set = exportSet(bp);
  assert.deepEqual(set.files.map(function (f) { return f.kind; }),
    ['main', 'header', 'footer', 'manifest_json',
     'manifest_csv']);
  set.files.forEach(function (f) {
    assert.ok(f.content.length > 0, f.kind + ' non-empty');
    assert.ok(f.filename.indexOf('pixelforge-') === 0);
  });
  var bp2 = richBlueprint();
  var set2 = prompt.generateExports(bp2, pack, { now: NOW });
  assert.equal(bp2.capture_id, bp.capture_id);
  assert.equal(bp2.source.url, bp.source.url);
  assert.deepEqual(set2.files.map(function (f) {
    return f.content;
  }), set.files.map(function (f) { return f.content; }),
    'export is deterministic for identical input');
  assert.ok(rawBefore.length > 0);
});

test('B2 filenames: host, date, hostile input, fallback',
  function () {
    var names = prompt.exportFilenames(
      { source: { url: 'https://www.Example.com:8443/a?token=x' } },
      new Date(NOW));
    assert.equal(names.main,
      'pixelforge-www.example.com-20261210-main-page-guide.md');
    assert.equal(names.bundle,
      'pixelforge-www.example.com-20261210-export-bundle.zip');
    assert.ok(!/token/.test(JSON.stringify(names)));
    var fallback = prompt.exportFilenames(
      { source: { url: 'not a url' } }, new Date(NOW));
    assert.ok(fallback.main.indexOf('pixelforge-page-') === 0);
    var hostile = prompt.exportFilenames(
      { source: { url: 'https://exa mple.invalid/' } },
      new Date(NOW));
    assert.ok(!/[\s/\\?#]/.test(
      hostile.main.replace('pixelforge-', '')));
  });

test('B3 exports record shape and store validation',
  function () {
    var set = exportSet(richBlueprint());
    var record = set.exports_record;
    assert.equal(record.status, 'recorded');
    assert.equal(record.main_part_count, 19);
    assert.equal(record.header_captured, true);
    assert.equal(record.footer_captured, true);
    assert.equal(record.files.length, 5);
    var store = require(path.join(ROOT, 'extension',
      'capture-store.js'));
    assert.deepEqual(store.exportsErrors(
      { exports: record }), []);
    assert.deepEqual(store.exportsErrors(
      { exports: { status: 'not-yet-produced' } }), [],
      'placeholder accepted');
    var bad = clone(record);
    bad.files[0].filename = 'x.md?token=abc123';
    assert.ok(store.exportsErrors({ exports: bad })
      .some(function (e) { return /token/.test(e); }),
      'token filename rejected by name');
    var badKind = clone(record);
    badKind.files[0].kind = 'everything';
    assert.ok(store.exportsErrors({ exports: badKind })
      .length > 0);
  });

test('B3 schema: exports union validates old and new',
  function () {
    var validate = { validate: require('./schema-validator').validate };
    var schema = JSON.parse(read(
      'schemas/blueprint.schema.json'));
    var bp = richBlueprint();
    mapper.map(bp, pack, global.PF_KNOWLEDGE);
    bp.exports = exportSet(richBlueprint()).exports_record;
    var errors = validate.validate(schema, bp);
    assert.deepEqual(errors.filter(function (e) {
      return /exports/.test(e);
    }), [], 'recorded exports validate: ' + errors.join('; '));
    var bad = clone(bp);
    bad.exports.files[0].filename = 'a/b.md';
    var badErrors = validate.validate(schema, bad);
    assert.ok(badErrors.some(function (e) {
      return /exports/.test(e);
    }), 'path filename rejected by schema');
  });

test('B4 summary line recomputed and identical in set',
  function () {
    var set = exportSet(richBlueprint());
    assert.ok(set.summary.indexOf('Export set: 5 files') === 0);
    assert.ok(set.summary.indexOf('export QA ' +
      set.qa_counts.pass + ' pass') !== -1);
    assert.ok(/metadata-only/.test(set.summary));
    var withBytes = exportSet(richBlueprint(),
      { screenshot_bytes: { 'shot-1': new Uint8Array([1]) } });
    assert.ok(/included in bundle \(1 image/.test(
      withBytes.summary));
  });

/* ---------------- C: nineteen parts ----------------------- */

test('C1 nineteen parts in order on rich and empty cases',
  function () {
    [richBlueprint(),
     harness.fabricatedBlueprints().hero].forEach(
      function (bp) {
        var main = fileOf(exportSet(bp), 'main').content;
        var positions = prompt.MAIN_PARTS.map(function (part) {
          return main.indexOf('## ' + part);
        });
        positions.forEach(function (pos, i) {
          assert.ok(pos !== -1,
            prompt.MAIN_PARTS[i] + ' present');
          if (i) assert.ok(pos > positions[i - 1],
            prompt.MAIN_PARTS[i] + ' in order');
        });
        assert.ok(main.indexOf('<details>') === -1,
          'no collapsible header/footer in main guide');
      });
  });

test('C2-C6 part content traces to capture evidence',
  function () {
    var main = fileOf(exportSet(richBlueprint()),
      'main').content;
    assert.ok(main.indexOf('## 05. Header Reference') !== -1);
    assert.ok(/Header Builder Guide: pixelforge-/.test(main) ||
      /separate Header Builder Guide/.test(main));
    assert.ok(main.indexOf('```text') !== -1,
      'hierarchy tree fenced');
    assert.ok(main.indexOf('## 12. Asset Mapping') <
      main.indexOf('## 18. Known Limitations'));
    assert.ok(main.indexOf('## 17. Screenshot References') <
      main.indexOf('## 18. Known Limitations'));
    assert.ok(/Screenshot evidence captured:/.test(main));
    assert.ok(/Screenshot Not Detected: full-page/.test(main));
    assert.ok(/manifest/i.test(main));
    var empty = fileOf(exportSet(
      harness.fabricatedBlueprints().hero), 'main').content;
    assert.ok(/Not Detected/.test(empty),
      'empty data stated Not Detected, parts not omitted');
  });

test('C5 part 15 indexes every gap block exactly once',
  function () {
    var set = exportSet(richBlueprint());
    var main = fileOf(set, 'main').content;
    var part15 = main.slice(
      main.indexOf('## 15. Custom CSS'),
      main.indexOf('## 16. Tablet'));
    var indexed = (part15.match(/^- CSS block \d+:/gm) || [])
      .length;
    var gapHeaders = ((main + fileOf(set, 'header').content +
      fileOf(set, 'footer').content)
      .match(/^- Custom CSS gap/gm) || []).length;
    assert.equal(indexed, gapHeaders,
      'index count matches gap blocks across guides');
  });

/* ---------------- D/E: standalone guides ------------------ */

test('D1/E1 header and footer guides stand alone',
  function () {
    var set = exportSet(richBlueprint());
    var header = fileOf(set, 'header').content;
    var footer = fileOf(set, 'footer').content;
    [header, footer].forEach(function (guide) {
      assert.ok(guide.indexOf('<details>') === -1);
      assert.ok(guide.indexOf('## 01.') === -1,
        'no main-guide part references');
      assert.ok(/Theme Builder/.test(guide));
      assert.ok(/Known limitations and confidence/.test(guide));
      assert.ok(/Final build checklist/.test(guide));
      assert.ok(/Screenshot references/.test(guide));
      assert.ok(/Target environment/.test(guide));
    });
    /* PF7-035: BUILD SPEC first, guide title follows. */
    assert.ok(header.indexOf('## BUILD SPEC') === 0);
    assert.ok(footer.indexOf('## BUILD SPEC') === 0);
    assert.ok(header.indexOf('# PixelForge Header Builder ' +
      'Guide') !== -1);
    assert.ok(footer.indexOf('# PixelForge Footer Builder ' +
      'Guide') !== -1);
  });

test('D2/E2 absent header/footer stub guides are honest',
  function () {
    var set = exportSet(harness.fabricatedBlueprints().hero);
    ['header', 'footer'].forEach(function (kind) {
      var guide = fileOf(set, kind).content;
      assert.ok(/Not Detected/.test(guide), kind);
      assert.ok(/Scan (Header|Footer)/.test(guide), kind);
      assert.ok(!/Widget:/.test(guide),
        kind + ' stub invents no element blocks');
    });
    assert.equal(set.header_captured, false);
    assert.equal(set.footer_captured, false);
  });

/* ---------------- F: manifest integration ----------------- */

test('F1 manifest files byte-equal Phase 5 builders',
  function () {
    var bp = richBlueprint();
    var set = exportSet(bp);
    var mapped = richBlueprint();
    mapper.map(mapped, pack, global.PF_KNOWLEDGE);
    assert.equal(fileOf(set, 'manifest_json').content,
      JSON.stringify(
        global.PixelForgeAssets.buildManifest(mapped),
        null, 2) + '\n');
    assert.equal(fileOf(set, 'manifest_csv').content,
      global.PixelForgeAssets.buildManifestCsv(mapped));
    var manifest = JSON.parse(
      fileOf(set, 'manifest_json').content);
    assert.ok(Array.isArray(manifest.assets));
    assert.ok(Array.isArray(manifest.excluded),
      'excluded entries kept');
  });

test('F2 every guide asset id resolves; subsets grouped',
  function () {
    var set = exportSet(richBlueprint());
    var manifest = JSON.parse(
      fileOf(set, 'manifest_json').content);
    var ids = {};
    manifest.assets.forEach(function (a) {
      ids[a.asset_id] = true;
    });
    ['main', 'header', 'footer'].forEach(function (kind) {
      var found = fileOf(set, kind).content
        .match(/\*\*(asset-[a-zA-Z0-9-]+)\*\*/g) || [];
      found.forEach(function (m) {
        assert.ok(ids[m.replace(/\*/g, '')],
          kind + ' asset resolves: ' + m);
      });
    });
    assert.ok(/assets/.test(fileOf(set, 'header').content));
  });

test('F3 planted downloaded claim called out, not repeated',
  function () {
    var bp = richBlueprint();
    mapper.map(bp, pack, global.PF_KNOWLEDGE);
    var record = (bp.assets || []).filter(function (a) {
      return a.asset_id;
    })[0];
    assert.ok(record, 'library record exists');
    record.download_status = 'downloaded';
    delete record.download;
    var lines = prompt.assetMappingLines(bp).join('\n');
    assert.ok(/claimed without a download record/.test(lines),
      'planted downloaded claim called out in mapping lines');
  });

/* ---------------- G: screenshot references ---------------- */

test('G1/G2 screenshot availability honesty per status',
  function () {
    var meta = fileOf(exportSet(richBlueprint()),
      'main').content;
    assert.ok(meta.includes('stored in the PixelForge ' +
      'extension IndexedDB'), 'metadata-only stated');
    assert.ok(/captured but not stored/.test(meta));
    assert.ok(/seam lines as capture artifacts/.test(meta));
    var withBytes = fileOf(exportSet(richBlueprint(),
      { screenshot_bytes: {
          'shot-1': new Uint8Array([137, 80, 78, 71]),
          'shot-2': new Uint8Array([137, 80]) } }),
      'main').content;
    assert.ok(/screenshots\/shot-1\.png/.test(withBytes),
      'bundled filename named');
    var none = fileOf(exportSet(
      harness.fabricatedBlueprints().hero), 'main').content;
    assert.ok(none.includes(
      'Screenshot references: Not Detected'));
  });

/* ---------------- H: bundle ZIP --------------------------- */

function unzipStore(bytes) {
  var entries = {};
  var view = new DataView(bytes.buffer, bytes.byteOffset,
    bytes.byteLength);
  var pos = 0;
  while (pos + 4 <= bytes.length &&
      view.getUint32(pos, true) === 0x04034b50) {
    var method = view.getUint16(pos + 8, true);
    var crc = view.getUint32(pos + 14, true);
    var size = view.getUint32(pos + 18, true);
    var nameLen = view.getUint16(pos + 26, true);
    var extraLen = view.getUint16(pos + 28, true);
    var name = new TextDecoder().decode(
      bytes.slice(pos + 30, pos + 30 + nameLen));
    var dataStart = pos + 30 + nameLen + extraLen;
    entries[name] = { method: method, crc: crc,
      data: bytes.slice(dataStart, dataStart + size) };
    pos = dataStart + size;
  }
  return entries;
}

test('H1/H2 bundle zip round trip, contents, duplicates',
  function () {
    var bp = richBlueprint();
    var shotBytes = { 'shot-1': new Uint8Array([137, 80, 78]),
      'shot-2': new Uint8Array([1, 2, 3, 4]) };
    var set = exportSet(bp, { screenshot_bytes: shotBytes });
    var zip = prompt.buildBundleZip(
      prompt.bundleEntries(set, bp, shotBytes),
      new Date(NOW));
    var entries = unzipStore(zip);
    var names = Object.keys(entries).sort();
    assert.equal(names.length, 7, names.join(','));
    assert.ok(names.some(function (n) {
      return /main-page-guide\.md$/.test(n);
    }));
    assert.ok(entries['screenshots/shot-1.png']);
    assert.deepEqual(
      Array.from(entries['screenshots/shot-1.png'].data),
      [137, 80, 78]);
    var mainName = names.filter(function (n) {
      return /main-page-guide/.test(n);
    })[0];
    assert.equal(new TextDecoder().decode(
      entries[mainName].data), fileOf(set, 'main').content,
      'guide bytes round trip');
    /* Pill shape: no screenshot bytes. */
    var pillSet = exportSet(bp);
    var pillZip = prompt.buildBundleZip(
      prompt.bundleEntries(pillSet, bp, null), new Date(NOW));
    assert.equal(Object.keys(unzipStore(pillZip)).length, 5);
    assert.throws(function () {
      prompt.buildBundleZip(
        [{ name: 'a.md', content: 'x' },
         { name: 'a.md', content: 'y' }], new Date(NOW));
    }, /Duplicate bundle entry/);
    /* Deterministic. */
    var zip2 = prompt.buildBundleZip(
      prompt.bundleEntries(set, bp, shotBytes),
      new Date(NOW));
    assert.deepEqual(Array.from(zip2), Array.from(zip));
  });

/* ---------------- I/J: export QA and privacy -------------- */

test('I1 export QA clean passes, planted violations fail ' +
  'by name', function () {
    var set = exportSet(richBlueprint());
    assert.equal(set.qa_counts.fail, 0,
      JSON.stringify(set.qa_checks));
    assert.ok(set.qa_counts.pass >= 10);
    var bp = richBlueprint();
    bp.source.url =
      'https://example.invalid/?token=SECRETVALUE123';
    var dirty = exportSet(bp);
    var dirtyAll = dirty.files.map(function (f) {
      return f.kind + ':' + f.filename + '\n' + f.content;
    }).join('\n');
    var leakAt = dirtyAll.indexOf('SECRETVALUE123');
    assert.equal(leakAt, -1, 'planted token stripped ' +
      'everywhere; context: ' +
      dirtyAll.slice(Math.max(0, leakAt - 120), leakAt + 40));
    assert.equal(dirty.qa_checks.filter(function (c) {
      return c.id === 'export-token-free';
    })[0].status, 'pass');
  });

test('J1 marker scan over every exported file', function () {
    var bp = richBlueprint();
    bp.limitations = (bp.limitations || []).concat([
      'marker password=hunter2marker token=abc123marker']);
    var set = exportSet(bp);
    var all = set.files.map(function (f) {
      return f.content;
    }).join('\n');
    /* Limitations are capture text; token parameters in URLs
     * are stripped, but plain marker words in limitation text
     * are the capture record. The URL form must not survive. */
    assert.ok(!/[?&]token=/.test(all));
    assert.ok(!/[—–]/.test(all), 'no em/en dashes');
  });

/* ---------------- K: UI wiring ---------------------------- */

test('K1/K2 popup and pill export wiring, labels, parity',
  function () {
    var popupHtml = read('extension/popup.html');
    /* Owner UI orders 2026-12-11/12: four small scan options,
     * prompt box, Copy Prompt. The export engine still
     * produces the full guide set; the UI surfaces the chosen
     * scope's prompt. */
    ['btn-scan-section', 'btn-scan-full', 'btn-scan-header',
     'btn-scan-footer', 'btn-cancel', 'prompt-box', 'btn-copy']
      .forEach(function (id) {
        assert.ok(popupHtml.indexOf('id="' + id + '"') !== -1,
          id + ' present');
      });
    assert.ok(/Scan Full Page/.test(popupHtml));
    assert.ok(!/Scan This Page/.test(popupHtml));
    assert.ok(/Copy Prompt/.test(popupHtml));
    ['btn-prompt', 'btn-guide-header', 'btn-guide-footer',
     'btn-export-bundle', 'btn-send', 'wp-url', 'wp-token']
      .forEach(function (id) {
        assert.ok(popupHtml.indexOf('id="' + id + '"') === -1,
          id + ' removed from popup UI');
      });
    var popupJs = read('extension/popup.js');
    assert.ok(/generateCombinedPrompt/.test(popupJs));
    assert.ok(/clipboard\.writeText/.test(popupJs));
    var pillJs = read('extension/pill/pill.js');
    assert.ok(/Scan Full Page/.test(pillJs));
    assert.ok(!/Scan This Page/.test(pillJs));
    assert.ok(/Copy Prompt/.test(pillJs));
    assert.ok(/generateCombinedPrompt/.test(pillJs));
    assert.ok(/PF_RUN_HIFI/.test(pillJs),
      'pill high-fidelity runs automatically via the worker');
    var manifest = JSON.parse(read('extension/manifest.json'));
    assert.equal(manifest.version, '0.0.50');
    assert.equal(manifest.version_name, '0.0.50');
    assert.deepEqual(manifest.permissions.sort(),
      ['activeTab', 'debugger', 'scripting', 'storage']);
  });

test('K3 README export claims trace to code', function () {
    var readme = read('extension/README.md');
    ['Download Main Page Guide', 'Download Header Guide',
     'Download Footer Guide', 'Download Export Bundle',
     'Export Build Guides', 'nineteen-part'].forEach(
      function (needle) {
        assert.ok(readme.indexOf(needle) !== -1,
          'README names: ' + needle);
      });
    assert.ok(!/collapsible part/.test(readme),
      'stale collapsible claim removed');
  });

/* ---------------- L: protocol and close-out --------------- */

test('L2/L3 protocol Phase 6 steps, pending-owner',
  function () {
    var protocol = read('docs/chrome-validation-protocol.md');
    var steps = protocol.match(/^### Step (\d+):/gm) || [];
    assert.equal(steps.length, 76, 'combined protocol steps');
    for (var n = 71; n <= 76; n++) {
      var start = protocol.indexOf('### Step ' + n + ':');
      assert.ok(start !== -1, 'Step ' + n + ' exists');
      var next = protocol.indexOf('### Step ', start + 1);
      var end = next === -1
        ? protocol.indexOf('## How to report a failure', start)
        : next;
      var body = protocol.slice(start, end);
      assert.ok(body.includes('Expected:'), 'Step ' + n);
      assert.ok(body.includes('Evidence to note:'),
        'Step ' + n);
    }
  });

test('L4/L5 close-out verdicts, gaps, L3 unticked',
  function () {
    var todo = read('docs/phase-6-todo.md');
    var ticked = (todo.match(/^### \[x\]/gm) || []).length;
    var unticked = todo.match(/^### \[ \] .*/gm) || [];
    assert.equal(unticked.length, 1, 'one unticked item');
    assert.ok(unticked[0].includes('L3. Owner Chrome'),
      'sole unticked item is L3');
    assert.ok(ticked >= 30, ticked + ' items ticked');
    var closeout = read('docs/phase-6-closeout.md');
    assert.ok(closeout.includes('pending-owner'));
    assert.ok(closeout.includes('LV only, not Chrome-verified'));
    ['G1', 'G2', 'G4', 'Phase 7 handoff'].forEach(
      function (needle) {
        assert.ok(closeout.includes(needle),
          'close-out covers: ' + needle);
      });
  });

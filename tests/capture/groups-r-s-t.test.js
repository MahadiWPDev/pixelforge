'use strict';
/*
 * Phase 1 Groups R (capture/measurement QA), S (integration wiring)
 * and T (validation close-out, local parts only). T3 (executing the
 * Chrome protocol) is the owner's step per decision D9: nothing here
 * is Chrome-verified, and the protocol document is checked for
 * coverage, not executed.
 */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var loadCapture = require('./load-capture').loadCapture;
var buildFabricatedPage = require('./fabricated-page').buildFabricatedPage;
var validate = require('./schema-validator').validate;

var ROOT = path.join(__dirname, '..', '..');
/* Loading capture-qa first also sets the global the screenshot /
 * responsive / hifi merges use for the QA refresh, exactly as
 * popup.html and the service worker load order does. */
var captureQa = require(path.join(ROOT, 'extension', 'capture-qa.js'));
var screenshots = require(path.join(ROOT, 'extension', 'screenshots.js'));
var responsive = require(path.join(ROOT, 'extension', 'responsive.js'));
var schema = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'schemas', 'blueprint.schema.json'), 'utf8'));

async function fabricatedBlueprint() {
  return loadCapture(buildFabricatedPage()).capture.run('capture');
}
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function checkById(bp, id) {
  return bp.capture_qa.checks.filter(function (c) {
    return c.id === id;
  })[0];
}
function firstComponent(bp) { return bp.pages[0].sections[0].root; }

/* ---------------- R: QA model ---------------- */

test('R capture-qa.js and capture.js QA copies are byte-identical', function () {
  function block(file) {
    var code = fs.readFileSync(path.join(ROOT, file), 'utf8');
    var start = code.indexOf('  /* PF-QA-COPY-START');
    var end = code.indexOf('  /* PF-QA-COPY-END */');
    assert.ok(start !== -1 && end !== -1, file + ' carries the QA block');
    return code.slice(start, end);
  }
  assert.equal(block('extension/content/capture.js'),
    block('extension/capture-qa.js'));
});

test('R1/R2 clean fabricated capture: QA stored, all applicable checks pass', async function () {
  var bp = await fabricatedBlueprint();
  assert.deepEqual(bp.capture_qa.checks.map(function (c) { return c.id; }), [
    'requested-area-captured', 'viewport-recorded', 'fonts-load-status',
    'images-load-status', 'lazy-sections-reached',
    'screenshot-seams-missing', 'overlays-recorded',
    'privacy-exclusions-confirmed', 'geometry-bbox-consistency',
    'spacing-distinction', 'per-corner-radii', 'unknowns-not-detected',
    'responsive-differences-recorded', 'responsive-threshold-classes',
    'responsive-no-exact-from-bounded',
    'responsive-identity-mismatches', 'responsive-width-screenshots',
    'responsive-ladder-conditions', 'responsive-partial-honesty',
    'responsive-open-states', 'responsive-privacy'
  ]);
  assert.equal(bp.capture_qa.status, 'pass');
  assert.deepEqual(bp.capture_qa.counts,
    { pass: 12, fail: 0, 'not-applicable': 9 });
  /* Images/screenshot checks are honestly not-applicable before the
   * screenshot pass, never a soft pass. */
  assert.equal(checkById(bp, 'images-load-status').status,
    'not-applicable');
  assert.equal(checkById(bp, 'screenshot-seams-missing').status,
    'not-applicable');
  assert.ok(!bp.limitations.some(function (l) {
    return l.startsWith('Capture QA:');
  }));
  assert.ok(!bp.confidence_summary.not_detected.some(function (r) {
    return r.kind === 'capture-qa';
  }));
  assert.deepEqual(validate(schema, bp), []);
});

test('R1/R2/R3 every QA check trips, and the failure lands in all three places', async function () {
  var base = await fabricatedBlueprint();
  var trips = [
    ['requested-area-captured', function (bp) {
      bp.capture_status = 'cancelled';
    }],
    ['requested-area-captured', function (bp) {
      bp.capture_environment.mode = 'header';
      bp.header = null;
    }],
    ['viewport-recorded', function (bp) {
      bp.capture_environment.viewport.width = 0;
    }],
    ['fonts-load-status', function (bp) {
      bp.fonts.inaccessible_stylesheets = 2;
    }],
    ['images-load-status', function (bp) {
      bp.screenshots.normalization = {
        fonts: { total: 1, loaded: 1, failed: 0, timed_out: 0 },
        images: { total: 3, loaded: 1, failed: 1, timed_out: 1 }
      };
    }],
    ['lazy-sections-reached', function (bp) {
      bp.capture_record.scroll.cap_hit = true;
      bp.capture_record.scroll.reached_bottom = false;
    }],
    ['screenshot-seams-missing', function (bp) {
      bp.screenshots.entries = [{
        id: 'shot-2', type: 'section', status: 'not-detected',
        reason: 'captureVisibleTab failed', seams: [],
        sticky_interference: []
      }];
    }],
    ['overlays-recorded', function (bp) { delete bp.overlays; }],
    ['privacy-exclusions-confirmed', function (bp) {
      bp.source.url = 'http://localhost:8931/page?token=abc123';
    }],
    ['geometry-bbox-consistency', function (bp) {
      bp.page_geometry.consistency.violation_count = 2;
    }],
    ['spacing-distinction', function (bp) {
      var done = false;
      (function walk(comp) {
        if (done) return;
        var geo = comp.geometry || {};
        if (geo.spacing_parent_edge && geo.spacing_parent_edge.left) {
          geo.spacing_parent_edge.left.by = 'bogus';
          done = true;
          return;
        }
        (comp.children || []).forEach(walk);
      })(firstComponent(bp));
      assert.ok(done, 'fixture has a spacing entry to corrupt');
    }],
    ['per-corner-radii', function (bp) {
      delete firstComponent(bp).styles['border-top-left-radius'];
    }],
    ['unknowns-not-detected', function (bp) {
      delete firstComponent(bp).evidence.authored_styles;
    }]
  ];
  for (var i = 0; i < trips.length; i++) {
    var id = trips[i][0];
    var bp = clone(base);
    trips[i][1](bp);
    captureQa.applyCaptureQa(bp);
    var check = checkById(bp, id);
    assert.equal(check.status, 'fail', id + ' trips: ' + check.detail);
    assert.equal(bp.capture_qa.status, 'fail');
    assert.ok(bp.limitations.some(function (l) {
      return l.startsWith('Capture QA: ' + id + ' failed');
    }), id + ' failure in limitations');
    assert.ok(bp.confidence_summary.not_detected.some(function (r) {
      return r.kind === 'capture-qa' &&
        r.examples[0].check_id === id;
    }), id + ' failure in confidence summary');
  }
});

test('R3 QA refresh replaces stale failures instead of stacking them', async function () {
  var bp = await fabricatedBlueprint();
  bp.capture_status = 'cancelled';
  captureQa.applyCaptureQa(bp);
  assert.equal(bp.capture_qa.counts.fail, 1);
  bp.capture_status = 'complete';
  captureQa.applyCaptureQa(bp);
  assert.equal(bp.capture_qa.counts.fail, 0);
  assert.ok(!bp.limitations.some(function (l) {
    return l.startsWith('Capture QA:');
  }));
  assert.ok(!bp.confidence_summary.not_detected.some(function (r) {
    return r.kind === 'capture-qa';
  }));
});

test('R1 screenshot refresh: seams listed pass, full-page fallback is not a failure', async function () {
  var bp = await fabricatedBlueprint();
  screenshots.applyScreenshotResults(bp, {
    entries: [
      { id: 'shot-1', type: 'viewport', status: 'captured',
        section_id: null, seams: [], sticky_interference: [] },
      { id: 'shot-2', type: 'section', status: 'captured',
        section_id: bp.pages[0].sections[0].id,
        seams: [{ y: 800 }], sticky_interference: [] },
      { id: 'shot-3', type: 'full-page', status: 'not-detected',
        section_id: null, seams: [], sticky_interference: [],
        reason: 'Full-page screenshot needs the high-fidelity CDP ' +
          'pass; standard fallback is section shots.' }
    ],
    normalization: {
      id: 'norm-1', status: 'captured',
      fonts: { total: 1, loaded: 1, failed: 0, timed_out: 0 },
      images: { total: 3, loaded: 3, failed: 0, timed_out: 0 },
      visible_overlays: []
    },
    storage: { degraded: false }
  });
  assert.equal(checkById(bp, 'screenshot-seams-missing').status, 'pass');
  assert.match(checkById(bp, 'screenshot-seams-missing').detail,
    /1 stitch seam/);
  assert.equal(checkById(bp, 'images-load-status').status, 'pass');
  assert.equal(checkById(bp, 'fonts-load-status').status, 'pass');
});

test('R QA refresh after responsive merge removes stale QA mirrors', async function () {
  var bp = await fabricatedBlueprint();
  bp.limitations.push('Capture QA: stale-check failed - old');
  responsive.mergeResponsive(bp, {}, null);
  assert.ok(bp.capture_qa, 'capture_qa present after merge');
  assert.ok(!bp.limitations.some(function (l) {
    return l.includes('stale-check');
  }));
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- S: integration wiring ---------------- */

test('S1 popup flow order is capture, screenshots, responsive, hifi, prompt', function () {
  var popup = fs.readFileSync(
    path.join(ROOT, 'extension', 'popup.js'), 'utf8');
  var onCapture = popup.slice(popup.indexOf('async function onCapture(scope)'),
    popup.indexOf('function breakpointsSource()'));
  var order = ['preCaptureViewportShot(tab)',
    "scope === 'full' ? 'capture' : scope",
    'runScreenshotPass(tab, blueprint, preShot)',
    'runResponsiveScan(tab, blueprint)',
    'PixelForgeHiFi.capture',
    'buildPromptBox(scope)'];
  var positions = order.map(function (needle) {
    var at = onCapture.indexOf(needle);
    assert.ok(at !== -1, needle + ' present in onCapture');
    return at;
  });
  assert.deepEqual(positions, positions.slice().sort(function (a, b) {
    return a - b;
  }), 'flow steps run in the S1 order');
  /* Controls summary exists before capture and QA refreshes before
   * every store; degrade paths keep limitations, never throw away
   * the capture. */
  assert.ok(!popup.includes('chk-hifi'),
    'high-fidelity is always on, no toggle');
  assert.ok(popup.includes('PixelForgeCaptureQa.applyCaptureQa'));
  assert.ok(popup.includes('Responsive capture skipped'));
  assert.ok(popup.includes('High-fidelity capture skipped'));
  assert.ok(popup.includes('Screenshot pass failed'));
});

test('S2 pill parity: same modes, pre-scroll shot request, cancel honesty', function () {
  var pill = fs.readFileSync(
    path.join(ROOT, 'extension', 'pill', 'pill.js'), 'utf8');
  ['Scan Section', 'Scan Full Page', 'Scan Header',
   'Scan Footer', 'Cancel', 'Copy Prompt'].forEach(function (label) {
    assert.ok(pill.includes("'" + label + "'"), 'pill button ' + label);
  });
  /* Pre-scroll viewport shot requested before full/header/footer
   * capture runs (popup parity); picker path documented as the
   * remaining difference in both UIs. */
  assert.ok(pill.includes("type: 'PF_PRE_CAPTURE_SHOT'"));
  assert.ok(pill.indexOf('await requestPreCaptureShot();') <
    pill.indexOf("scope === 'full' ? 'capture' : scope"));
  assert.ok(pill.includes("type: 'PF_CANCEL_SCREENSHOTS'"));
  assert.ok(pill.includes("type: 'PF_CANCEL_RESPONSIVE_SCAN'"));
  assert.ok(pill.includes("type: 'PF_RUN_RESPONSIVE_SCAN'"));
  assert.ok(pill.includes("type: 'PF_RUN_HIFI'"));
  assert.ok(pill.includes('generateCombinedPrompt'));
  var readme = fs.readFileSync(
    path.join(ROOT, 'extension', 'README.md'), 'utf8');
  assert.match(readme, /Picker captures.*no pre-scroll viewport shot/s);
});

test('S3 service worker: schema validation on store, keys and badge documented', async function () {
  var bp = await fabricatedBlueprint();
  var listeners = [];
  var storageData = {};
  var badge = [];
  var captureCalls = [];
  var sandbox = {
    console: console,
    setTimeout: setTimeout,
    module: { exports: {} },
    process: { versions: { node: process.versions.node } },
    chrome: {
      runtime: {
        onMessage: { addListener: function (fn) { listeners.push(fn); } },
        onInstalled: { addListener: function () {} },
        getURL: function (p) { return p; },
        lastError: null
      },
      storage: { local: {
        get: function (keys, callback) {
          var out = {};
          (Array.isArray(keys) ? keys : [keys]).forEach(function (k) {
            if (k in storageData) out[k] = storageData[k];
          });
          if (callback) callback(out);
          return Promise.resolve(out);
        },
        set: function (obj, callback) {
          Object.assign(storageData, obj);
          if (callback) callback();
          return Promise.resolve();
        },
        remove: function (keys, callback) {
          keys.forEach(function (k) { delete storageData[k]; });
          if (callback) callback();
          return Promise.resolve();
        }
      } },
      action: {
        setBadgeText: function (o) { badge.push(o.text); },
        setBadgeBackgroundColor: function () {},
        onClicked: { addListener: function () {} }
      },
      scripting: { executeScript: function () {
        return Promise.resolve([{ result: {
          fonts: { total: 0, loaded: 0, failed: 0, timed_out: 0 },
          images: { total: 0, loaded: 0, failed: 0, timed_out: 0 }
        } }]);
      } },
      tabs: {
        captureVisibleTab: function (windowId, opts, callback) {
          captureCalls.push(windowId);
          callback('data:image/png;base64,iVBORw0KGgo=');
        },
        sendMessage: function () {}
      },
      debugger: {
        attach: function (t, v, cb) { cb(); },
        detach: function (t, cb) { cb(); },
        sendCommand: function (t, m, p, cb) { cb({}); }
      }
    }
  };
  sandbox.self = sandbox;
  /* No importScripts: capture-store/screenshots stay unloaded, so
   * the legacy chrome.storage path stores the Blueprint and the
   * round-trip is directly observable. capture-qa is injected the
   * way importScripts would load it in Chrome. */
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(
    path.join(ROOT, 'extension', 'capture-qa.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(
    ROOT, 'extension', 'background', 'service-worker.js'), 'utf8'),
    sandbox, { filename: 'service-worker.js' });
  function send(message, sender) {
    return new Promise(function (resolve) {
      var done = false;
      listeners.forEach(function (listener) {
        listener(message, sender || {}, function (response) {
          if (!done) { done = true; resolve(response); }
        });
      });
      setTimeout(function () { if (!done) resolve(null); }, 500);
    });
  }
  var tab = { id: 7, windowId: 3 };
  var pre = await send({ type: 'PF_PRE_CAPTURE_SHOT' }, { tab: tab });
  assert.equal(pre.ok, true);
  assert.deepEqual(captureCalls, [3]);
  var stored = await send(
    { type: 'PF_CAPTURE_RESULT', blueprint: clone(bp) }, { tab: tab });
  assert.equal(stored.ok, true);
  assert.deepEqual(badge, ['1'], 'badge marks a stored pill capture');
  var got = await send({ type: 'PF_GET_CAPTURE' }, {});
  assert.equal(got.blueprint.capture_id, bp.capture_id);
  assert.ok(got.blueprint.capture_qa, 'QA refreshed before store');
  assert.deepEqual(validate(schema, got.blueprint), []);
  /* Invalid payload (capture_qa wrong type) rejected, prior kept. */
  var bad = clone(bp);
  bad.capture_qa = 'not-an-object';
  var rejected = await send(
    { type: 'PF_CAPTURE_RESULT', blueprint: bad }, { tab: tab });
  assert.equal(rejected.ok, false);
  var still = await send({ type: 'PF_GET_CAPTURE' }, {});
  assert.equal(still.blueprint.capture_id, bp.capture_id);
  var cleared = await send({ type: 'PF_CLEAR_CAPTURE' }, {});
  assert.equal(cleared.ok, true);
  assert.equal(badge[badge.length - 1], '', 'clear removes the badge');
  var sw = fs.readFileSync(path.join(
    ROOT, 'extension', 'background', 'service-worker.js'), 'utf8');
  assert.match(sw, /Storage keys \(retention per D8/);
  assert.match(sw, /Badge behaviour is deliberate/);
  assert.match(sw, /Message catalogue/);
});

test('S4 README capture documentation traces to implemented behaviour', function () {
  var readme = fs.readFileSync(
    path.join(ROOT, 'extension', 'README.md'), 'utf8');
  ['Capture modes', 'evidence label', 'Source', 'Measured',
   'Inferred', 'Not Detected', 'capture_qa', 'Clear Stored Capture',
   'High-fidelity', 'LV', 'CV', 'not Chrome-verified',
   'Screenshot Compare', 'never read'].forEach(function (needle) {
    assert.ok(readme.includes(needle), 'README mentions ' + needle);
  });
  assert.ok(!readme.includes('Phase 0 flow'),
    'stale Phase 0 flow heading removed');
});

test('S5 manifest permissions and version untouched', function () {
  var manifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
  assert.deepEqual(manifest.permissions,
    ['activeTab', 'scripting', 'storage', 'debugger']);
  assert.deepEqual(manifest.host_permissions,
    ['http://*/*', 'https://*/*']);
});

/* ---------------- T: local validation artefacts ---------------- */

test('T2 Chrome protocol covers every Phase 1 user-visible behaviour', function () {
  var protocol = fs.readFileSync(path.join(
    ROOT, 'docs', 'chrome-validation-protocol.md'), 'utf8');
  ['Load unpacked', 'python3 -m http.server', 'file://',
   'Scan Website', 'Capture Page', 'Capture Section', 'ArrowUp',
   'Scan Header', 'Scan Footer', 'Pick Header', 'Pick Footer',
   'Show PixelForge Bar', 'Scan Full Page', 'Responsive Scan',
   'Export Build Guides', 'Clear Stored Capture',
   'High-fidelity capture', 'Cancel Capture', 'Download Blueprint',
   'capture_qa', 'Expected:', 'Evidence to note'].forEach(
    function (needle) {
      assert.ok(protocol.includes(needle),
        'protocol covers ' + needle);
    });
  var steps = protocol.match(/^### Step \d+/gm) || [];
  assert.ok(steps.length >= 20,
    'protocol has at least 20 numbered steps, got ' + steps.length);
});

test('T4/T5 close-out docs exist and keep T3 pending-owner', function () {
  var closeout = fs.readFileSync(path.join(
    ROOT, 'docs', 'phase-1-closeout.md'), 'utf8');
  assert.match(closeout, /Chrome confirmation pending \(T3\)/);
  assert.match(closeout, /pending-owner/);
  ['G5', 'G6', 'G7', 'G14', 'G16', 'G17', 'G19', 'G1', 'G2',
   'G11', 'G12'].forEach(function (gap) {
    assert.ok(closeout.includes(gap), 'close-out covers ' + gap);
  });
  var todo = fs.readFileSync(
    path.join(ROOT, 'docs', 'phase-1-todo.md'), 'utf8');
  assert.match(todo, /### \[ \] T3\./, 'T3 stays unticked');
});

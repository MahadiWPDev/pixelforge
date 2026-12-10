'use strict';
/* Phase 3 Groups O-P: privacy and provenance safety (O1-O3)
 * and validation and phase close-out (P1-P5). Fabricated
 * components, local fixtures and fake Chrome stubs only (LV,
 * not CV). P3 Chrome execution is pending-owner under D8 and
 * is asserted as unticked, never claimed. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var os = require('os');
var path = require('path');
var vm = require('vm');

var harness = require('./knowledge-harness');
var ROOT = harness.ROOT;
var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
global.PixelForgeMapper = mapper;
global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
var prompt = require(path.join(ROOT, 'extension',
  'prompt-generator.js'));
var targetUi = require(path.join(ROOT, 'extension',
  'target-ui.js'));
var captureStore = require(path.join(ROOT, 'extension',
  'capture-store.js'));
var scanner = require(path.join(ROOT, 'tools',
  'scan-knowledge-provenance.js'));
var pack = harness.loadRuntimePack();
var NOW = '2026-12-10T12:00:00.000Z';

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
function comp(overrides) {
  return harness.fabricatedComponent(overrides);
}
function blueprintWithChildren(children, extra) {
  var bp = clone(harness.fabricatedBlueprints().hero);
  bp.pages[0].sections = [{ id: 'sec-op', type: 'section',
    confidence: 0.9, root: comp({ id: 'cmp-root-op',
      type: 'section', tag: 'section', text: '',
      styles: { padding: '40px 24px' }, children: children }) }];
  bp.header = null;
  bp.footer = null;
  bp.limitations = [];
  bp.confidence_summary = {
    counting_method: 'fabricated',
    overall: { component_count: children.length,
      by_label: {}, by_level: {} },
    per_section: [], not_detected: [] };
  Object.keys(extra || {}).forEach(function (k) {
    bp[k] = extra[k];
  });
  return bp;
}

/* ---------------- O1: provenance scan ---------------------- */

test('O1 scan clean over knowledge, catalogue and Phase 3 docs', function () {
  var files = scanner.defaultFiles(ROOT);
  assert.ok(files.length >= 20, 'file set covers knowledge');
  assert.ok(files.some(function (f) {
    return f.endsWith('elementor-knowledge.js');
  }), 'hand-written base included');
  assert.ok(files.some(function (f) {
    return f.endsWith('mapper.js');
  }), 'decision/addon catalogue file included');
  assert.ok(!files.some(function (f) {
    return f.indexOf('knowledge-pack') === 0 ||
      f.indexOf('plugin') === 0;
  }), 'read-only pack and frozen plugin not scanned or touched');
  var result = scanner.scanFiles(files, ROOT);
  assert.deepEqual(result.findings, [],
    'no source-like fragments, licence headers or long ' +
    'quoted strings in knowledge data');
  assert.equal(result.clean, true);
  assert.ok(result.bytes > 2000000, 'scan read the real bytes');
});

test('O1 injected source fragment and copied prose trip the scan', function () {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-o1-'));
  try {
    var rel = path.join('extension', 'knowledge',
      'pack-widgets-1.js');
    var original = read(rel);
    var php = original + '\n<?php class Evil extends Base ' +
      '{ public function render() { echo $this->x; } }';
    var findings = scanner.scanText(rel, php);
    assert.ok(findings.some(function (f) {
      return f.rule === 'php-open-tag';
    }), 'php open tag trips');
    assert.ok(findings.some(function (f) {
      return f.rule === 'php-class-decl';
    }), 'class declaration trips');
    assert.ok(findings.some(function (f) {
      return f.rule === 'php-method-decl';
    }), 'method declaration trips');

    var api = scanner.scanText(rel,
      'note: add_action( "init", $callback );');
    assert.ok(api.some(function (f) {
      return f.rule === 'wp-api-call';
    }), 'API call syntax trips');

    var prose = scanner.scanText(rel,
      '{"capability":"' + 'copied words '.repeat(80) + '"}');
    assert.ok(prose.some(function (f) {
      return f.rule === 'long-quoted-string';
    }), 'long quoted string trips for human review');

    /* Identifier facts do not trip: class names, setting keys,
     * selectors and API names mentioned in original notes. */
    var facts = scanner.scanText(rel,
      'Registered as Elementor\\\\Widget_Common_Base; the ' +
      'form_fields setting key; selector .elementor-form; ' +
      'queries run through WP_Query on the target.');
    assert.deepEqual(facts, [],
      'identifier mentions stay allowed facts');

    /* Temp copy on disk trips through scanFiles too, and the
     * real file is untouched. */
    fs.mkdirSync(path.join(dir, 'extension', 'knowledge'),
      { recursive: true });
    fs.writeFileSync(path.join(dir, rel), php);
    var disk = scanner.scanFiles([rel], dir);
    assert.equal(disk.clean, false);
    assert.equal(read(rel), original, 'real file untouched');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- O2: retention and clear ------------------ */

function fakeArea(data) {
  return {
    get: function (keys) {
      var out = {};
      keys.forEach(function (k) {
        if (k in data) out[k] = clone(data[k]);
      });
      return Promise.resolve(out);
    },
    set: function (object) {
      Object.keys(object).forEach(function (k) {
        data[k] = clone(object[k]);
      });
      return Promise.resolve();
    },
    remove: function (keys) {
      keys.forEach(function (k) { delete data[k]; });
      return Promise.resolve();
    }
  };
}

function loadServiceWorker(storageData) {
  var listeners = [];
  var sandbox = {
    console: console, setTimeout: setTimeout,
    queueMicrotask: queueMicrotask, URL: URL,
    URLSearchParams: URLSearchParams,
    chrome: {
      runtime: {
        lastError: null,
        getURL: function (file) { return file; },
        onInstalled: { addListener: function () {} },
        onMessage: { addListener: function (fn) {
          listeners.push(fn); } }
      },
      storage: { local: {
        get: function (keys, callback) {
          var out = {};
          (Array.isArray(keys) ? keys : [keys])
            .forEach(function (key) {
              if (key in storageData) {
                out[key] = clone(storageData[key]);
              }
            });
          if (callback) callback(out);
          return Promise.resolve(out);
        },
        set: function (object, callback) {
          Object.keys(object).forEach(function (k) {
            storageData[k] = clone(object[k]);
          });
          if (callback) callback();
          return Promise.resolve();
        },
        remove: function (keys, callback) {
          keys.forEach(function (key) {
            delete storageData[key];
          });
          if (callback) callback();
          return Promise.resolve();
        }
      } },
      action: {
        setBadgeText: function () {},
        setBadgeBackgroundColor: function () {},
        onClicked: { addListener: function () {} }
      },
      scripting: { executeScript: function () {
        return Promise.reject(new Error('no page'));
      } },
      tabs: {
        captureVisibleTab: function (id, opts, cb) {
          cb(null);
        },
        sendMessage: function () {}
      }
    }
  };
  sandbox.self = sandbox;
  sandbox.importScripts = function () {
    Array.prototype.forEach.call(arguments,
      function (file) {
        var code = fs.readFileSync(path.join(ROOT,
          'extension', 'background', file), 'utf8');
        vm.runInContext(code, sandbox,
          { filename: file });
      });
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT,
    'extension', 'background', 'service-worker.js'),
    'utf8'), sandbox, { filename: 'service-worker.js' });
  return function send(message) {
    return new Promise(function (resolve) {
      var done = false;
      listeners.forEach(function (listener) {
        listener(message, {}, function (response) {
          if (!done) { done = true; resolve(response); }
        });
      });
      setTimeout(function () {
        if (!done) resolve(null);
      }, 500);
    });
  };
}

test('O2 clear-capture and clear-target remove target data and say so', async function () {
  var parsed = mapper.parseTargetDeclaration({
    elementor_pro: 'present', custom_css: 'available' },
    { pack: pack, now: NOW });
  assert.equal(parsed.ok, true);
  var detection = mapper.readTargetSignals({
    querySelectorAll: function (selector) {
      function el(attrs) {
        return { getAttribute: function (n) {
          return attrs[n] || null; } };
      }
      if (selector === '[data-widget_type]') {
        return [el({ 'data-widget_type': 'form.default' })];
      }
      return [];
    },
    body: null, styleSheets: []
  }, { designated: true, user_gesture: true, pack: pack,
    now: NOW,
    page_url: 'https://target.example/page/?token=SECRET1' });
  assert.equal(detection.designated_page.url,
    'https://target.example/page/',
    'token query stripped from recorded target URL');

  /* Store level: clearCapture removes the target key, keeps
   * unrelated settings, and reports it. */
  var data = { pf_hifi: true, pf_responsive_ladder: 'standard' };
  data[targetUi.TARGET_PROFILE_KEY] = { profile_version: 1 };
  data.pf_last_capture = { capture_id: 'x' };
  var store = captureStore.createStore({
    chromeStorage: fakeArea(data) });
  var report = await store.clearCapture();
  assert.equal(report.target_profile_cleared, true);
  assert.ok(!(targetUi.TARGET_PROFILE_KEY in data),
    'target profile removed by clear-capture');
  assert.ok(!('pf_last_capture' in data));
  assert.equal(data.pf_hifi, true, 'settings kept');
  assert.equal(data.pf_responsive_ladder, 'standard',
    'ladder setting kept');

  /* Service-worker level: save declaration + detection, then
   * PF_CLEAR_CAPTURE removes both and says so; a later export
   * snapshot is empty (unverified), while an export made
   * before the clear keeps its snapshot. */
  var storageData = {};
  var send = loadServiceWorker(storageData);
  var saved = await send({ type: 'PF_SAVE_TARGET_PROFILE',
    environment: parsed.record });
  assert.equal(saved.ok, true, saved.error);
  var savedDet = await send({
    type: 'PF_SAVE_TARGET_DETECTION', detection: detection });
  assert.equal(savedDet.ok, true, savedDet.error);
  var before = await send({ type: 'PF_GET_TARGET_PROFILE' });
  var snapshotBefore = targetUi.exportOptions(before.envelope);
  assert.ok(snapshotBefore.targetProfile,
    'snapshot exists before clear');

  var cleared = await send({ type: 'PF_CLEAR_CAPTURE' });
  assert.equal(cleared.ok, true);
  assert.equal(cleared.target_profile_cleared, true);
  assert.ok(/target profile/.test(cleared.message) &&
    /cleared from this device/.test(cleared.message),
    'clear response says target data was removed');
  assert.ok(!(targetUi.TARGET_PROFILE_KEY in storageData),
    'stored target envelope gone');
  var after = await send({ type: 'PF_GET_TARGET_PROFILE' });
  assert.equal(after.envelope, null);
  assert.deepEqual(targetUi.exportOptions(after.envelope), {},
    'post-clear export is unknown-target, never stale');
  assert.ok(snapshotBefore.targetProfile.fields
    .elementor_pro.value === 'present',
    'export snapshot made before clear is unchanged');

  /* Clear Target Profile alone still works and is honest
   * when nothing exists. */
  var clearedTarget = await send(
    { type: 'PF_CLEAR_TARGET_PROFILE' });
  assert.equal(clearedTarget.existed, false);
  assert.ok(/nothing to clear/.test(clearedTarget.message));

  /* UI wording says the same on every surface. */
  assert.ok(read('extension/popup.html').includes(
    'stored target profile (with any designated-page ' +
    'detection)'));
  assert.ok(read('extension/popup.js').includes(
    'stored target profile (with any '));
  assert.ok(read('extension/pill/pill.js').includes(
    'stored target profile (with any '));
  assert.ok(!read('extension/README.md').includes(
    'Clear Stored Capture does not clear the target profile'),
    'README no longer claims the old behaviour');
});

test('O2 no network call in target handling paths', function () {
  ['extension/target-ui.js', 'extension/mapper.js',
   'extension/prompt-generator.js',
   'extension/capture-store.js'].forEach(function (file) {
    var code = read(file);
    assert.ok(!/\bfetch\s*\(/.test(code), file + ' no fetch');
    assert.ok(!/XMLHttpRequest|sendBeacon|WebSocket|EventSource/
      .test(code), file + ' no other network API');
  });
  var sw = read('extension/background/service-worker.js');
  var swFetches = sw.match(/\bfetch\s*\(/g) || [];
  assert.equal(swFetches.length, 1,
    'service worker fetch is the pill stylesheet only');
  assert.ok(sw.includes("chrome.runtime.getURL('pill/pill-ui.css')"));
  var popup = read('extension/popup.js');
  var popupFetches = popup.match(/\bfetch\s*\(/g) || [];
  /* Phase 5 Group I2: the third popup fetch is the
   * explicit-click asset download seam (credentials omitted);
   * target handling paths above still never fetch. */
  assert.equal(popupFetches.length, 3,
    'popup fetches: pill CSS plus deferred WordPress send ' +
    'plus explicit-click asset download');
  assert.match(popup, /credentials: 'omit'/);
  /* Target data is excluded from exports except the snapshot
   * the user chose: unknown target exports carry no profile,
   * and the stored envelope never rides along whole. */
  var bp = blueprintWithChildren([comp({
    id: 'cmp-h-op', type: 'heading', tag: 'h2',
    text: 'Retention heading' })]);
  var md = prompt.generate(bp, pack);
  assert.ok(!md.includes('pixelforge.targetProfile'),
    'storage key never exported');
  assert.ok(bp.elementor_environment &&
    bp.elementor_environment.source === 'not-declared',
    'unknown target snapshot is labelled, not a profile leak');
});

/* ---------------- O3: privacy over new fields -------------- */

var MARKERS = ['PFMARKERFORMVALUE9', 'PFMARKERPASSWORD9',
  'PFMARKERCOOKIE9', 'PFMARKERTOKEN9', 'PFMARKERHIDDEN9'];
function assertNoMarkers(serialized, label) {
  MARKERS.forEach(function (marker) {
    assert.ok(!serialized.includes(marker),
      label + ' must not contain ' + marker);
  });
}

test('O3 declaration path cannot carry marker secrets', function () {
  var attempts = [
    { elementor_version: MARKERS[0] },
    { elementor_pro: MARKERS[1] },
    { available_widgets: [MARKERS[2]] },
    { widget_registry_export: { format: 'slug-list',
      widgets: ['heading', MARKERS[3]] } },
    { experiments: { [MARKERS[4]]: true } },
    { enabled_breakpoints: { mobile: MARKERS[0] } }
  ];
  attempts.forEach(function (input, i) {
    var parsed = mapper.parseTargetDeclaration(input,
      { pack: pack, now: NOW });
    assert.equal(parsed.ok, false,
      'attempt ' + i + ' rejected whole');
    assert.equal(parsed.record, null);
  });
  /* A valid declaration beside marker-bearing extra keys:
   * unknown keys are ignored, never stored. */
  var parsed = mapper.parseTargetDeclaration({
    elementor_pro: 'absent',
    password: MARKERS[1], cookie: MARKERS[2],
    form_value: MARKERS[0] }, { pack: pack, now: NOW });
  assert.equal(parsed.ok, true);
  assertNoMarkers(JSON.stringify(parsed.record),
    'declaration record');
});

test('O3 detection path cannot carry marker secrets', function () {
  function el(attrs) {
    return { getAttribute: function (n) {
      return attrs[n] || null; },
      textContent: MARKERS[0], value: MARKERS[1] };
  }
  var documentLike = {
    querySelectorAll: function (selector) {
      if (selector === '[data-widget_type]') {
        return [el({ 'data-widget_type':
            'form.' + MARKERS[3] }),
          el({ 'data-widget_type': MARKERS[4] + '.default' })];
      }
      if (selector === 'link[href]') {
        return [el({ href: 'https://t.example/wp-content/' +
          'plugins/elementor-pro/assets/x.css?ver=4.4.2' +
          '&token=' + MARKERS[3] })];
      }
      if (selector === 'script[src]') {
        return [el({ src: 'https://t.example/wp-content/' +
          'plugins/elementor/assets/y.js?session=' +
          MARKERS[2] })];
      }
      if (selector === 'meta[name="generator"]') {
        return [el({ content: 'Fixture CMS 1.0 https://' +
          't.example/?token=' + MARKERS[3] + ' ' +
          'A'.repeat(60) })];
      }
      return [];
    },
    body: el({ class: 'elementor-kit-4 ' + MARKERS[2] }),
    styleSheets: [{ href: 'https://t.example/wp-content/' +
        'uploads/elementor/css/post-1.css?token=' +
        MARKERS[3],
      cssRules: [{ conditionText: '(max-width: 767px)' }] }],
    cookie: MARKERS[2]
  };
  var detection = mapper.readTargetSignals(documentLike, {
    designated: true, user_gesture: true, pack: pack,
    now: NOW,
    page_url: 'https://user:' + MARKERS[1] +
      '@t.example/page/?token=' + MARKERS[3] + '#' +
      MARKERS[4] });
  assertNoMarkers(JSON.stringify(detection), 'detection record');
  assert.equal(detection.designated_page.url,
    'https://t.example/page/');
  assert.equal(detection.observed_widgets.length, 1,
    'marker slug refused, real widget kept');
  assert.equal(detection.observed_widgets[0].skin, null,
    'marker skin dropped');
  assert.ok(detection.asset_hints.version_hints.length >= 1,
    'version hint survives without the token');

  /* Store validation refuses hand-crafted detections and
   * profiles carrying token URLs or free-text values, with
   * the prior profile kept. */
  return (async function () {
    var data = {};
    var area = fakeArea(data);
    var parsed = mapper.parseTargetDeclaration({
      elementor_pro: 'present' }, { pack: pack, now: NOW });
    var okSave = await targetUi.saveTargetProfile(area,
      parsed.record);
    assert.equal(okSave.ok, true);

    var badDetection = clone(detection);
    badDetection.designated_page.url =
      'https://t.example/page/?token=' + MARKERS[3];
    var refused = await targetUi.saveTargetDetection(area,
      badDetection);
    assert.equal(refused.ok, false,
      'token-bearing designated URL refused on store');

    var badProfile = clone(parsed.record);
    badProfile.fields.elementor_version = {
      value: MARKERS[0], source: 'user-declared',
      evidence: 'Inferred', confidence: 'Medium', date: NOW };
    var refusedProfile = await targetUi.saveTargetProfile(
      area, badProfile);
    assert.equal(refusedProfile.ok, false,
      'free-text version value refused on store');

    var loaded = await targetUi.loadTargetProfile(area);
    assert.equal(loaded.environment.fields.elementor_pro
      .value, 'present', 'prior profile kept');
    assertNoMarkers(JSON.stringify(data), 'stored envelope');
  })();
});

test('O3 decision, addon and QA fields cannot carry markers', function () {
  var form = comp({ id: 'cmp-form-op', type: 'form',
    tag: 'form', text: '',
    form: { fields: [
      { type: 'text', name: 'name', label: 'Name',
        value: MARKERS[0] },
      { type: 'password', name: 'pw', label: 'Password',
        value: MARKERS[1] },
      { type: 'hidden', name: 'tok', value: MARKERS[4] }],
      submit_text: 'Send',
      action: 'https://t.example/submit?token=' + MARKERS[3] },
    children: [],
    interaction: { kind: 'conditional-form',
      evidence: 'Inferred',
      detail: 'show field B when A is ' + MARKERS[0] } });
  var bp = blueprintWithChildren([form]);
  var md = prompt.generate(bp, pack);
  assertNoMarkers(JSON.stringify(bp.mapping_decisions),
    'mapping decisions');
  assertNoMarkers(JSON.stringify(bp.elementor_environment),
    'target environment snapshot');
  assertNoMarkers(JSON.stringify(bp.capture_qa),
    'capture QA incl mapping family');
  assertNoMarkers(JSON.stringify(bp.limitations),
    'limitations incl QA mirrors');
  assertNoMarkers(JSON.stringify(
    bp.confidence_summary), 'confidence summary');
  assertNoMarkers(md, 'generated prompt');

  /* Corrupt a decision with a marker and re-run mapping QA:
   * failure mirrors name the check, never echo the marker. */
  var corrupted = clone(bp);
  var widgetDecision = corrupted.mapping_decisions.decisions
    .filter(function (d) {
      return d.chosen && d.chosen.kind === 'widget';
    })[0];
  assert.ok(widgetDecision, 'a widget decision exists');
  widgetDecision.chosen.widget = MARKERS[3];
  var checks = mapper.mappingQaChecks(corrupted, pack);
  assertNoMarkers(JSON.stringify(checks), 'mapping QA checks');
  assert.ok(checks.some(function (c) {
    return c.status === 'fail';
  }), 'corrupted widget still trips mapping QA');
});

/* ---------------- P: validation and close-out --------------- */

test('P2 protocol Steps 47-59 cover Phase 3 behaviour', function () {
  var protocol = read('docs/chrome-validation-protocol.md');
  var steps = protocol.match(/^### Step (\d+):/gm) || [];
  /* Phase 4 M2 appended Steps 60-64, Phase 5 M2 appended
   * Steps 65-70 and Phase 6 L2 appended Steps 71-76 to the
   * combined session (owner decisions D6, Phase 5 D8 and
   * Phase 6 D8), so the combined count is now 76. */
  assert.equal(steps.length, 76, 'combined protocol step count');
  for (var n = 47; n <= 59; n++) {
    var start = protocol.indexOf('### Step ' + n + ':');
    assert.ok(start !== -1, 'Step ' + n + ' exists');
    var next = protocol.indexOf('### Step ', start + 1);
    var end = next === -1
      ? protocol.indexOf('## How to report a failure', start)
      : next;
    var body = protocol.slice(start, end);
    assert.ok(body.includes('Expected:'),
      'Step ' + n + ' has Expected result');
    assert.ok(body.includes('Evidence to note:'),
      'Step ' + n + ' has Evidence to note');
  }
  ['Target Elementor site (optional)', 'Save Target Profile',
   'Clear Target Profile', 'Read Target Signals From This Page',
   'Read Target Signals', 'Clear Stored Capture',
   'Download Main Page Guide (.md)', 'Show PixelForge Bar',
   'Export Build Guides', 'kp-e4.4.3-pro4.4.2-20261210-' +
   '76ff1bd287d4', 'target-elementor-classic.html',
   'target-non-elementor.html', 'target-ambiguous.html',
   'target-atomic.html', 'Failure report template',
   'pending-owner'].forEach(function (needle) {
    assert.ok(protocol.includes(needle),
      'protocol names ' + needle);
  });
  assert.ok(!/—|–/.test(protocol),
    'protocol free of em/en dashes');
  var index = read('tests/fixtures/index.html');
  ['target-elementor-classic.html', 'target-non-elementor.html',
   'target-ambiguous.html', 'target-atomic.html']
    .forEach(function (fixture) {
      assert.ok(index.includes(fixture),
        'fixture index lists ' + fixture);
      assert.ok(fs.existsSync(path.join(ROOT, 'tests',
        'fixtures', fixture)), fixture + ' exists');
    });
});

test('P3 stays unticked pending-owner, nothing claimed CV', function () {
  var todo = read('docs/phase-3-todo.md');
  assert.ok(todo.includes(
    '### [ ] P3. Execute the Chrome protocol'),
    'P3 unticked');
  var ticked = (todo.match(/^### \[x\] /gm) || []).length;
  var unticked = (todo.match(/^### \[ \] /gm) || []).length;
  assert.equal(unticked, 1, 'P3 is the sole unticked item');
  assert.equal(ticked, 85, '85 of 86 items ticked');
  var closeout = read('docs/phase-3-closeout.md');
  assert.ok(closeout.includes('pending-owner'));
  assert.ok(closeout.includes('LV only, not Chrome-verified'));
  assert.ok(closeout.includes(
    'Nothing in Phase 3 is CV until that session is run'),
    'close-out claims no CV');
  var status = read('docs/validation-status.md');
  /* Phase 6 supersedes the counts: 548 tests (was 527 after
   * Phase 5, 472 after Phase 4) and a 76-step combined
   * protocol; LV honesty assertions stand. */
  assert.ok(status.includes('548 tests, 548 pass'));
  assert.ok(status.includes('76-step'));
  assert.ok(status.includes('nothing Phase 3 is CV'));
});

test('P4 close-out verdicts cite evidence, LV honest', function () {
  var closeout = read('docs/phase-3-closeout.md');
  ['Criterion 1: every recommended widget is supported by a ' +
   'knowledge record',
   'Criterion 2: unverified target capabilities are clearly ' +
   'flagged',
   'Criterion 3: native controls are selected before CSS ' +
   'fallback'].forEach(function (criterion) {
    assert.ok(closeout.includes(criterion), criterion);
  });
  var verdicts = closeout.match(
    /met on local evidence \(LV\); Chrome confirmation/g) || [];
  assert.equal(verdicts.length, 3,
    'each criterion verdict is LV with Chrome pending');
  assert.ok(closeout.includes('Q7 is therefore partially ' +
    'answered, not solved'));
  assert.ok(closeout.includes('Q8 is therefore partially ' +
    'answered, not solved'));
  assert.ok(!closeout.includes('draft'),
    'close-out is final, not the A-J draft');
  assert.ok(!/—|–/.test(closeout),
    'close-out free of em/en dashes');
});

test('P5 gap statuses and Phase 4 handoff trace to items', function () {
  var closeout = read('docs/phase-3-closeout.md');
  ['G8 (target environment detection or ask-and-label): ' +
   'closed',
   'G13 (versioned widget profiles and pack versioning): ' +
   'closed',
   'G7 remainder', 'G11 remainder',
   'G18 knowledge-honesty parts: partial',
   'Phase 4 handoff', 'Classified gap records',
   'Selector-target evidence with verification status',
   'scoped-media-query recommendations from Phase 2']
    .forEach(function (needle) {
      assert.ok(closeout.includes(needle),
        'close-out states ' + needle);
    });
  var audit = read('docs/phase-0-audit.md');
  ['G8', 'G13', 'G7', 'G11', 'G18'].forEach(function (gap) {
    assert.ok(audit.includes('| ' + gap + ' |'),
      'audit cross-reference target ' + gap + ' exists');
  });
  var manifest = JSON.parse(read('extension/manifest.json'));
  assert.equal(manifest.version_name, '0.0.02');
  assert.deepEqual(manifest.permissions,
    ['activeTab', 'scripting', 'storage', 'debugger']);
});

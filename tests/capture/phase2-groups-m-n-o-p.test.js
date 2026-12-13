'use strict';
/* Phase 2 Groups M-P (except P3 execution, pending-owner per D8):
 * prompt responsive honesty, responsive QA/privacy, Responsive Scan
 * interface wiring, local validation artefacts. Fabricated data and
 * fake Chrome/debugger/IndexedDB only (LV, not CV). Nothing here
 * clicks, submits, logs in or touches a live site. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..', '..');
var captureQa = require(path.join(ROOT, 'extension', 'capture-qa.js'));
var responsive = require(path.join(ROOT, 'extension', 'responsive.js'));
var promptGen = require(path.join(ROOT, 'extension',
  'prompt-generator.js'));
var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
var captureStore = require(path.join(ROOT, 'extension',
  'capture-store.js'));
var harness = require('./responsive-harness');
var loadCapture = require('./load-capture').loadCapture;
var buildFabricatedPage = require('./fabricated-page')
  .buildFabricatedPage;
var validate = require('./schema-validator').validate;
var schema = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'schemas', 'blueprint.schema.json'), 'utf8'));

function loadPack() {
  global.window = globalThis;
  global.PixelForgeMapper = mapper;
  require(path.join(ROOT, 'extension', 'knowledge',
    'pack-knowledge.js'));
  for (var i = 1; i <= 15; i++) /* chunk count synced with PF_PACK.knowledge_files (Phase 3 C) */ {
    require(path.join(ROOT, 'extension', 'knowledge',
      'pack-widgets-' + i + '.js'));
  }
  return globalThis.PF_PACK;
}
var pack = loadPack();
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
async function fabricatedBlueprint() {
  return loadCapture(buildFabricatedPage()).capture.run('capture');
}
function checkById(bp, id) {
  return bp.capture_qa.checks.filter(function (c) {
    return c.id === id;
  })[0];
}

/* A measured responsive record with a confirmed 900px authored
 * threshold, a bounded range, an unverified authored value, a
 * scoped-media-query mapping and per-section changes. */
function addResponsive(bp, opts) {
  opts = opts || {};
  var tested = opts.tested || [1440, 1024, 768, 375];
  var section = bp.pages[0].sections[0];
  var footer = bp.footer;
  var changes = [
    { id: 'chg-1', section_id: section.id, component_id: null,
      key_id: 'root-1', root_index: 1, property: 'flex_direction',
      category: 'grid-flex', classification: 'stacking',
      from_value: 'row', to_value: 'column',
      last_width_before: 1024, first_width_after: 768,
      threshold_status: 'bounded', evidence: 'Measured',
      confidence_level: 'Medium', state: 'top-of-page',
      summary: 'flex_direction changes from row to column between ' +
        'tested widths 1024px (before) and 768px (after)',
      screenshot_refs: [],
      screenshot_evidence: { status: 'referenced',
        refs: ['shot-w768-viewport'], reason: 'key-width shot' } },
    { id: 'chg-2', section_id: footer ? footer.id : section.id,
      component_id: null, key_id: 'root-9', root_index: 9,
      property: 'column_count', category: 'grid-flex',
      classification: 'stacking', from_value: 4, to_value: 1,
      last_width_before: 1024, first_width_after: 768,
      threshold_status: 'bounded', evidence: 'Measured',
      confidence_level: 'Medium', state: 'top-of-page',
      summary: 'column_count changes from 4 to 1 between tested ' +
        'widths 1024px (before) and 768px (after)',
      screenshot_refs: [],
      screenshot_evidence: { status: 'not-planned', refs: [],
        reason: 'no key-width shot at bounding widths' } }
  ];
  bp.pages[0].sections.forEach(function (s, i) {
    s.responsive_changes = {
      status: 'captured', evidence: 'Measured',
      confidence_level: 'Medium',
      change_refs: i === 0 ? ['chg-1'] : [], change_count: i === 0 ? 1 : 0,
      note: 'fixture', state: 'top-of-page'
    };
    if (s.root && s.root.measure) {
      s.root.responsive = { tablet: { flex_direction: 'column' },
        mobile: { font_size: '14px' } };
    }
  });
  if (bp.header) {
    bp.header.responsive_changes = {
      status: 'captured', evidence: 'Measured',
      confidence_level: 'Medium', change_refs: [], change_count: 0,
      note: 'fixture', state: 'top-of-page' };
  }
  if (footer) {
    footer.responsive_changes = {
      status: 'captured', evidence: 'Measured',
      confidence_level: 'Medium', change_refs: ['chg-2'],
      change_count: 1, note: 'fixture', state: 'top-of-page' };
  }
  bp.screenshots = bp.screenshots || { entries: [] };
  bp.screenshots.entries = (bp.screenshots.entries || []).concat(
    tested.filter(function (w) {
      return [1440, 1024, 768, 375].indexOf(w) !== -1;
    }).flatMap(function (w) {
      return ['width-viewport', 'width-header'].map(function (type) {
        return { id: 'shot-w' + w + '-' +
            (type === 'width-viewport' ? 'viewport' : 'header'),
          type: type, status: 'captured', test_width: w,
          state: 'top-of-page', section_id: null, seams: [],
          sticky_interference: [], method: 'CDP-emulation',
          viewport: { width: w, height: 900 },
          reason: null };
      });
    }));
  bp.responsive_capture = {
    status: 'complete', evidence: 'Measured',
    confidence_level: 'Medium', reason: null, user_message: null,
    widths: tested.slice(), requested_widths: tested.slice(),
    tested_widths: tested.slice(), completed_widths: tested.slice(),
    failed_widths: [], not_tested_widths: [],
    ladder: { name: 'custom', preset: null, source: 'per-run-override',
      widths: tested.slice(), test_widths: tested.slice(),
      validation_notes: [], width_kind: 'test-widths',
      note: 'test samples', cap: { limit: 17, hit: false },
      limits: { min_width: 200, max_width: 2560, max_widths: 17,
        min_gap: 12 } },
    base_viewport: { width: 1440, height: 900, tested: true,
      evidence: 'Measured', confidence_level: 'Medium',
      desktop_reference_width: 1440,
      desktop_reference_source: 'base-viewport' },
    per_width: tested.map(function (w) {
      return { requested_width: w, test_width: w, kind: 'ladder',
        status: 'measured', evidence: 'Measured',
        confidence_level: 'Medium', actual_width: w,
        actual_height: w <= 767 ? 800 : 900,
        profile_height: w <= 767 ? 800 : 900,
        device_scale_factor: 1, mobile: w <= 767, touch: w <= 767,
        scroll_state: 'top-of-page (scroll 0,0)',
        settle: { status: 'settled', settled: true },
        identity_mismatches: 0, screenshot_refs: [] };
    }),
    modes: {}, modes_measured: [
      { key: 'tablet', width: 1024, status: 'measured',
        evidence: 'Measured', confidence_level: 'Medium',
        actual_width: 1024, reason: null },
      { key: 'mobile', width: 375, status: 'measured',
        evidence: 'Measured', confidence_level: 'Medium',
        actual_width: 375, reason: null }
    ].filter(function (m) { return tested.indexOf(m.width) !== -1; }),
    modes_skipped: [
      { key: 'widescreen', width: 2400 }, { key: 'laptop', width: 1366 },
      { key: 'tablet_extra', width: 1200 },
      { key: 'mobile_extra', width: 880 }
    ].filter(function (m) { return tested.indexOf(m.width) === -1; })
      .map(function (m) {
        return { key: m.key, width: m.width, status: 'skipped',
          evidence: 'Not Detected',
          confidence_level: 'Not Detected', actual_width: null,
          reason: 'not in ladder' };
      }),
    by_width: {}, identity_mismatches: 0,
    authored_breakpoints: [], authored_media: {
      status: 'captured', evidence: 'Source',
      confidence_level: 'Medium', sheets_total: 2,
      sheets_accessible: 1, sheets_inaccessible: 1,
      privacy: { declaration_values_read: false,
        stylesheet_urls_fetched: false } },
    key_components: { status: 'measured', evidence: 'Measured',
      confidence_level: 'Medium', cap: 300, candidate_count: 2,
      selected_count: 2, truncated_count: 0, selection: [],
      by_width: {}, presence: [], identity_mismatches: 0 },
    visibility_changes: [], observed_changes: changes,
    thresholds: [
      { id: 'thr-1', status: 'confirmed', exact_value: 900,
        direction: 'max-width', authored_ref: 'auth-1',
        range: { last_width_before: 1024, first_width_after: 768 },
        observed_change_refs: ['chg-1'], evidence: 'Source',
        behaviour_evidence: 'Measured', confidence_level: 'High',
        viewport_width: 768, state: 'top-of-page',
        screenshot_refs: [],
        screenshot_evidence: { status: 'referenced',
          refs: ['shot-w768-viewport'], reason: 'key-width shot' } },
      { id: 'thr-2', status: 'bounded', exact_value: null,
        range: { last_width_before: 768, first_width_after: 375 },
        observed_change_refs: [], evidence: 'Measured',
        confidence_level: 'Medium', viewport_width: 375,
        state: 'top-of-page', derivation: null,
        screenshot_refs: [],
        screenshot_evidence: { status: 'referenced',
          refs: ['shot-w375-viewport'], reason: 'key-width shot' } }
    ],
    breakpoint_summary: {
      status: 'captured', evidence: 'Measured',
      confidence_level: 'Medium',
      authored_confirmed: [{ authored_ref: 'auth-1', value_px: 900,
        direction: 'max-width', evidence: 'Source',
        behaviour_evidence: 'Measured', confidence_level: 'High',
        confirming_bound: { last_width_before: 1024,
          first_width_after: 768 } }],
      authored_unverified: [{ authored_ref: 'auth-2', value_px: 1100,
        direction: 'max-width', print_only: false,
        evidence: 'Source', confidence_level: 'Medium',
        reason: 'no straddling change' }],
      observed_ranges_without_authored_match: [{
        last_width_before: 768, first_width_after: 375,
        direction: 'narrowing', change_refs: [], kinds: [],
        evidence: 'Measured', confidence_level: 'Medium',
        threshold_status: 'bounded' }],
      inferred_thresholds: [],
      not_detected_scope: { reason: 'fixture',
        inaccessible_stylesheets: 1, widths_not_tested: [],
        states_not_captured: [] },
      counts: { authored_confirmed: 1, authored_unverified: 1,
        observed_ranges_without_authored_match: 1,
        inferred_thresholds: 0 } },
    refinement: { status: 'captured', evidence: 'Measured',
      confidence_level: 'Medium', cap: 12, probe_count: 0,
      probes: [] },
    elementor_mappings: [{
      id: 'map-1', kind: 'change',
      behaviour: changes[0].summary, category: 'grid-flex',
      classification: 'stacking', property: 'flex_direction',
      change_ref: 'chg-1', section_id: section.id,
      component_id: null, device_mode: null,
      candidate_device_mode: 'tablet',
      wider_device_mode: 'tablet', straddling: false,
      assignment_basis: 'authored-threshold',
      recommendation: 'scoped-css-media-query',
      threshold_ref: 'thr-1',
      threshold_evidence: { status: 'confirmed', exact_value: 900,
        direction: 'max-width', evidence: 'Source',
        behaviour_evidence: 'Measured',
        range: { last_width_before: 1024, first_width_after: 768 } },
      bound: { last_width_before: 1024, first_width_after: 768 },
      evidence: 'Source', confidence_level: 'High',
      viewport_width: 768, state: 'top-of-page',
      baseline_status: 'unverified-for-target',
      css_generated: false, reason: 'D6 fixture' }],
    elementor_baseline: { baseline_status: 'unverified-for-target',
      modes: [] },
    widescreen: { status: 'not-detected',
      evidence: 'Not Detected', confidence_level: 'Not Detected',
      desktop_reference_width: 1440, wide_test_widths: [],
      candidates: [], baseline_status: 'unverified-for-target',
      reason: 'not tested', viewport_width: null, state: null },
    nav_modes: tested.map(function (w) {
      return { test_width: w, viewport_width: w,
        mode: w > 768 ? 'full-nav' : 'toggle',
        evidence: 'Measured', confidence_level: 'Medium',
        state: 'top-of-page',
        evidence_detail: { nav_visible: w > 768,
          toggle_visible: w <= 768 } };
    }),
    base_comparisons: [],
    classification_summary: { status: 'captured',
      evidence: 'Measured', confidence_level: 'Medium',
      change_count: changes.length,
      by_category: { 'grid-flex': 2 },
      by_classification: { stacking: 2 } },
    screenshot_plan: { status: 'planned', evidence: 'Inferred',
      confidence_level: 'Medium',
      key_widths: [1440, 1024, 768, 375],
      tested_widths: tested.slice(), header_present: true,
      shots: bp.screenshots.entries.filter(function (e) {
        return e.type.indexOf('width-') === 0;
      }).map(function (e) {
        return { id: e.id, type: e.type, test_width: e.test_width,
          state: 'top-of-page', status: 'planned',
          evidence: 'Inferred', confidence_level: 'Medium' };
      }) },
    screenshot_refs: [],
    open_states: { status: 'not-detected',
      evidence: 'Not Detected', confidence_level: 'Not Detected',
      reason: 'none captured', captures: [], not_captured: [],
      user_opened_only: true, extension_clicked: false,
      viewport_width: null, state: null },
    analysis_status: {}
  };
  bp.responsive_capture.screenshot_refs =
    bp.responsive_capture.screenshot_plan.shots.map(function (shot) {
      return { id: 'ref-' + shot.id, screenshot_id: shot.id,
        type: shot.type, test_width: shot.test_width,
        state: 'top-of-page', status: 'captured',
        evidence: 'Measured', confidence_level: 'Medium',
        reason: null };
    });
  return bp;
}

/* ---------------- M: prompt honesty ---------------- */

test('M1 setup step: four classes labelled, baseline never a target instruction', async function () {
  var bp = addResponsive(await fabricatedBlueprint());
  var md = promptGen.generate(bp, pack);
  assert.match(md, /Widths tested \(Measured test samples/);
  assert.match(md, /1440, 1024, 768, 375 px/);
  assert.match(md, /Authored breakpoint confirmed: 900px \(max-width, Source\)/);
  assert.match(md, /Authored breakpoint unverified: 1100px/);
  assert.match(md, /Observed change range \(bounded/);
  assert.match(md, /exact threshold inside that range is Not Detected/);
  assert.match(md, /Baseline Elementor device model \(unverified for the target site\)/);
  assert.match(md, /scoped CSS media query at the confirmed authored threshold 900px/);
  assert.match(md, /Header navigation mode by tested width: 1440px full-nav/);
  assert.ok(!/set (the )?(Laptop|Tablet|Mobile|Widescreen)[^.]*\d+ ?px/i.test(md),
    'no sentence instructs setting baseline values');
  assert.ok(!/enable[^.]*1366|set[^.]*1366/i.test(md));
  assert.ok(!md.includes('—') && !md.includes('–'),
    'no em/en dashes');
});

test('M1 not-run prompt: widths and thresholds Not Detected, baseline unverified', async function () {
  var bp = await fabricatedBlueprint();
  var md = promptGen.generate(bp, pack);
  assert.match(md, /Widths tested: Not Detected/);
  assert.match(md, /Authored breakpoints: none confirmed/);
  assert.match(md, /Observed change ranges: Not Detected/);
  assert.match(md, /unverified for the target site/);
  assert.match(md, /Responsive widths: Not Detected/);
  assert.ok(!md.includes('1440 px, 1024 px and 375 px'),
    'hard-coded checklist widths gone');
});

test('M2 per-device table: tested width per value, untested modes Not Detected', async function () {
  var bp = addResponsive(await fabricatedBlueprint());
  var md = promptGen.generate(bp, pack);
  assert.match(md, /Widescreen \(Not Detected\)/);
  assert.match(md, /Desktop \(tested 1440px\)/);
  assert.match(md, /Laptop \(Not Detected\)/);
  assert.match(md, /Tablet \(tested 1024px\)/);
  assert.match(md, /Mobile \(tested 375px\)/);
  var directionRow = md.split('\n').filter(function (l) {
    return l.indexOf('| Direction |') === 0;
  })[0];
  assert.ok(directionRow, 'direction row present');
  assert.match(directionRow, /Not Detected/);
  assert.match(directionRow, /column/);
});

test('M3 section summaries trace to change records; none-observed is explicit', async function () {
  var bp = addResponsive(await fabricatedBlueprint());
  var md = promptGen.generate(bp, pack);
  assert.ok(md.includes('flex_direction changes from row to column ' +
    'between tested widths 1024px (before) and 768px (after)'));
  assert.match(md, /Tablet and mobile behaviour from observed change records/);
  assert.match(md, /no layout change observed for this section at tested widths/);
  assert.match(md, /Header behaviour by tested width: 1440px nav mode full-nav/);
  assert.match(md, /Footer stacking: column_count changes from 4 to 1/);
  assert.match(md, /Responsive controls for this section:/);
});

test('M4 QA checklist widths come from the tested ladder plus confirmed threshold', async function () {
  var bp = addResponsive(await fabricatedBlueprint(),
    { tested: [1500, 900, 500] });
  /* Keep modes honest for the custom ladder. */
  bp.responsive_capture.modes_measured = [];
  var md = promptGen.generate(bp, pack);
  var line = md.split('\n').filter(function (l) {
    return l.includes('Compare the clone against the source at');
  })[0];
  assert.ok(line, 'checklist line present');
  assert.match(line, /1500, 901, 900, 899, 500 px/);
  assert.ok(!line.includes('1440') && !line.includes('1024') &&
    !line.includes('375'), 'no untested width presented as tested');
});

/* ---------------- N: responsive QA + privacy ---------------- */

test('N1/N2 clean responsive Blueprint: responsive checks pass, mirrors empty', async function () {
  var bp = addResponsive(await fabricatedBlueprint());
  captureQa.applyCaptureQa(bp);
  var responsiveChecks = bp.capture_qa.checks.filter(function (c) {
    return c.group === 'responsive';
  });
  assert.equal(responsiveChecks.length, 9);
  responsiveChecks.forEach(function (c) {
    assert.ok(c.status === 'pass' || c.status === 'not-applicable',
      c.id + ' clean: ' + c.detail);
  });
  assert.equal(checkById(bp, 'responsive-threshold-classes').status,
    'pass');
  assert.equal(checkById(bp, 'responsive-ladder-conditions').status,
    'pass');
  assert.ok(schema.$defs.captureQaCheck.properties.group.enum
    .includes('responsive'), 'schema allows responsive QA group');
});

test('N1 corrupted Blueprints trip each responsive-difference check', async function () {
  var base = addResponsive(await fabricatedBlueprint());
  var trips = [
    ['responsive-differences-recorded', function (bp) {
      bp.responsive_capture.classification_summary.change_count = 99;
    }],
    ['responsive-threshold-classes', function (bp) {
      bp.responsive_capture.thresholds[1].status = 'exact-ish';
    }],
    ['responsive-threshold-classes', function (bp) {
      bp.responsive_capture.thresholds[0].evidence = 'Measured';
    }],
    ['responsive-no-exact-from-bounded', function (bp) {
      bp.responsive_capture.observed_changes[0].exact_value = 900;
    }],
    ['responsive-no-exact-from-bounded', function (bp) {
      bp.responsive_capture.elementor_mappings[0]
        .threshold_evidence = { status: 'bounded',
          exact_value: 900, evidence: 'Measured' };
    }],
    ['responsive-identity-mismatches', function (bp) {
      bp.responsive_capture.per_width[0].identity_mismatches = 3;
    }],
    ['responsive-width-screenshots', function (bp) {
      bp.responsive_capture.screenshot_refs[0].screenshot_id =
        'shot-missing';
    }],
    ['responsive-width-screenshots', function (bp) {
      bp.responsive_capture.screenshot_plan.shots.push({
        id: 'shot-w999-viewport', type: 'width-viewport',
        test_width: 999, status: 'planned' });
    }],
    ['responsive-open-states', function (bp) {
      bp.responsive_capture.open_states.extension_clicked = true;
    }],
    ['responsive-privacy', function (bp) {
      bp.responsive_capture.observed_changes[0].href =
        'https://example.com/?token=<redacted>';
    }]
  ];
  for (var i = 0; i < trips.length; i++) {
    var bp = clone(base);
    trips[i][1](bp);
    captureQa.applyCaptureQa(bp);
    var check = checkById(bp, trips[i][0]);
    assert.equal(check.status, 'fail',
      trips[i][0] + ' trips: ' + check.detail);
    assert.ok(bp.limitations.some(function (l) {
      return l.startsWith('Capture QA: ' + trips[i][0] + ' failed');
    }), trips[i][0] + ' mirrored into limitations');
    assert.ok(bp.confidence_summary.not_detected.some(function (r) {
      return r.kind === 'capture-qa' &&
        r.examples[0].check_id === trips[i][0];
    }), trips[i][0] + ' mirrored into confidence summary');
  }
});

test('N2 ladder/conditions and partial honesty trip and pass', async function () {
  var base = addResponsive(await fabricatedBlueprint());
  var trips = [
    ['responsive-ladder-conditions', function (bp) {
      bp.responsive_capture.tested_widths.push(999);
    }],
    ['responsive-ladder-conditions', function (bp) {
      delete bp.responsive_capture.per_width[0].settle;
    }],
    ['responsive-ladder-conditions', function (bp) {
      bp.responsive_capture.per_width[0].actual_width = 1425;
    }],
    ['responsive-partial-honesty', function (bp) {
      bp.responsive_capture.not_tested_widths = [600];
    }],
    ['responsive-partial-honesty', function (bp) {
      bp.responsive_capture.status = 'failed';
    }]
  ];
  for (var i = 0; i < trips.length; i++) {
    var bp = clone(base);
    trips[i][1](bp);
    captureQa.applyCaptureQa(bp);
    assert.equal(checkById(bp, trips[i][0]).status, 'fail',
      trips[i][0] + ' trips');
  }
  var partial = clone(base);
  partial.responsive_capture.status = 'cancelled';
  partial.responsive_capture.reason = 'cancelled by user';
  partial.responsive_capture.not_tested_widths = [600];
  partial.responsive_capture.requested_widths =
    partial.responsive_capture.requested_widths.concat([600]);
  partial.responsive_capture.ladder.widths =
    partial.responsive_capture.requested_widths.slice();
  captureQa.applyCaptureQa(partial);
  assert.equal(checkById(partial, 'responsive-partial-honesty')
    .status, 'pass', 'cancelled partial represented honestly');
  var mismatch = clone(base);
  mismatch.responsive_capture.per_width[0].actual_width = 1425;
  mismatch.responsive_capture.per_width[0].width_mismatch = true;
  captureQa.applyCaptureQa(mismatch);
  assert.equal(checkById(mismatch, 'responsive-ladder-conditions')
    .status, 'pass', 'labelled mismatch passes');
});

test('N3 privacy: markers absent from responsive data; clear removes residue', async function () {
  var bp = addResponsive(await fabricatedBlueprint());
  var serialized = JSON.stringify({
    rc: bp.responsive_capture,
    shots: bp.screenshots.entries.filter(function (e) {
      return e.type.indexOf('width-') === 0 || e.type === 'state';
    })
  });
  ['fixture-password-do-not-capture', 'SECRET', 'token=',
   'password_value', 'hidden_value'].forEach(function (marker) {
    assert.ok(!serialized.includes(marker),
      'marker absent: ' + marker);
  });
  captureQa.applyCaptureQa(bp);
  assert.equal(checkById(bp, 'responsive-privacy').status, 'pass');

  /* Clear-capture harness: fake IndexedDB + chrome storage. */
  var stores = { blueprints: new Map(), screenshots: new Map() };
  var keyPaths = { blueprints: 'key', screenshots: 'ref' };
  function request(run, tx) {
    var req = {};
    queueMicrotask(function () {
      req.result = run();
      if (req.onsuccess) req.onsuccess();
      if (tx && tx.oncomplete) tx.oncomplete();
    });
    return req;
  }
  var db = {
    objectStoreNames: { contains: function (n) {
      return n in stores; } },
    createObjectStore: function () {},
    transaction: function (name) {
      var tx = {};
      tx.objectStore = function () {
        var map = stores[name];
        return {
          put: function (rec) {
            return request(function () {
              map.set(rec[keyPaths[name]], rec); }, tx); },
          get: function (key) {
            return request(function () { return map.get(key); }, tx); },
          getAll: function () {
            return request(function () {
              return Array.from(map.values()); }, tx); },
          delete: function (key) {
            return request(function () { map.delete(key); }, tx); },
          clear: function () {
            return request(function () { map.clear(); }, tx); }
        };
      };
      return tx;
    }
  };
  var fakeIdb = { open: function () {
    var req = { result: db };
    queueMicrotask(function () {
      if (req.onupgradeneeded) req.onupgradeneeded();
      if (req.onsuccess) req.onsuccess();
    });
    return req;
  } };
  var chromeData = { pf_responsive_ladder: { widths: [1440] } };
  var store = captureStore.createStore({
    indexedDB: fakeIdb,
    chromeStorage: {
      get: function (keys) {
        var out = {};
        keys.forEach(function (k) {
          if (k in chromeData) out[k] = chromeData[k]; });
        return Promise.resolve(out);
      },
      set: function (obj) {
        Object.assign(chromeData, obj); return Promise.resolve(); },
      remove: function (keys) {
        keys.forEach(function (k) { delete chromeData[k]; });
        return Promise.resolve(); }
    }
  });
  await store.saveBlueprint(bp);
  await store.putScreenshot('shot:' + bp.capture_id +
    ':shot-w768-viewport', { capture_id: bp.capture_id,
    data_url: 'data:image/png;base64,AAAA', bytes: 4 });
  await store.putScreenshot('shot:' + bp.capture_id + ':state-1',
    { capture_id: bp.capture_id,
      data_url: 'data:image/png;base64,BBBB', bytes: 4 });
  assert.equal((await store.listScreenshots()).length, 2);
  var report = await store.clearCapture();
  assert.equal(report.screenshots_cleared, 2);
  assert.equal((await store.listScreenshots()).length, 0,
    'width/state screenshot bytes cleared');
  assert.equal((await store.loadBlueprint()).blueprint, null,
    'responsive Blueprint cleared');
  assert.ok(chromeData.pf_responsive_ladder,
    'ladder setting kept across clear');
});

test('N4 responsive QA checks are regression assertions in the suite', function () {
  var qa = read('extension/capture-qa.js');
  var capture = read('extension/content/capture.js');
  function block(code) {
    return code.slice(code.indexOf('  /* PF-QA-COPY-START'),
      code.indexOf('  /* PF-QA-COPY-END */'));
  }
  assert.equal(block(capture), block(qa),
    'QA copies byte-identical');
  ['responsive-differences-recorded', 'responsive-threshold-classes',
   'responsive-no-exact-from-bounded',
   'responsive-identity-mismatches',
   'responsive-width-screenshots',
   'responsive-ladder-conditions', 'responsive-partial-honesty',
   'responsive-open-states', 'responsive-privacy'].forEach(
    function (id) { assert.ok(qa.includes(id), id + ' in QA'); });
});

/* ---------------- O: interface wiring ---------------- */

function loadUi(rel) {
  var sandbox = {
    console: console, setTimeout: setTimeout,
    module: { exports: {} },
    process: { versions: { node: process.versions.node } },
    document: { addEventListener: function () {} },
    window: {}
  };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read(rel), sandbox, { filename: rel });
  return sandbox.module.exports;
}

test('O1 Responsive Scan named identically with identical summary in both UIs', function () {
  var popup = loadUi('extension/popup.js');
  var pill = loadUi('extension/pill/pill.js');
  var config = responsive.validateLadder('wide');
  var expected = responsive.responsiveScanSummaryLines(config);
  assert.deepEqual(JSON.parse(JSON.stringify(
    popup.responsiveScanSummaryLines(config))), expected);
  assert.deepEqual(JSON.parse(JSON.stringify(
    pill.responsiveScanSummaryLines(config))), expected);
  assert.match(expected.join('\n'), /Responsive Scan/);
  assert.match(expected.join('\n'), /1920, 1600, 1440/);
  assert.match(expected.join('\n'), /Chrome debugger/);
  assert.match(expected.join('\n'),
    /Standard capture remains available without/);
  /* Owner UI order 2026-12-11: no Responsive Scan button in
   * either UI; the pass runs automatically inside Scan This
   * Page. The summary shaping copies above stay identical. */
  assert.ok(!read('extension/popup.html')
    .includes('Responsive Scan'));
  assert.ok(read('extension/popup.js')
    .includes('runResponsiveScan(tab, blueprint)'));
  assert.ok(read('extension/pill/pill.js')
    .includes('PF_RUN_RESPONSIVE_SCAN'));
  assert.ok(!read('extension/pill/pill.js')
    .includes("makeButton('Breakpoints'"));
});

test('O2 ladder settings: invalid rejected with reason, saved ladder round-trips', async function () {
  var invalid = responsive.ladderSettingsState('1440, abc, 100, 1440');
  assert.equal(invalid.ok, false);
  assert.match(invalid.messages.join(' '), /non-numeric|outside|duplicate/);
  var empty = responsive.ladderSettingsState('');
  assert.equal(empty.ok, false);
  var storage = harness.fakeStorage();
  var saved = await responsive.saveLadderSetting('1500, 900, 500',
    storage);
  assert.deepEqual(saved.widths, [1500, 900, 500]);
  var loaded = await responsive.loadLadderSetting(storage);
  assert.deepEqual(loaded.widths, [1500, 900, 500]);
  assert.equal(loaded.source, 'saved-setting');
  var popupHtml = read('extension/popup.html');
  ['ladder-preset', 'ladder-custom', 'btn-ladder-save',
   'ladder-message', 'responsive-summary'].forEach(function (id) {
    assert.ok(!popupHtml.includes('id="' + id + '"'),
      id + ' removed from popup UI (owner order 2026-12-11)');
  });
  assert.ok(read('extension/popup.js')
    .includes('loadLadderSetting'),
    'saved ladder still honoured automatically, no ladder UI');
});

test('O3 progress, cancel and completion summary shaping', async function () {
  var popup = loadUi('extension/popup.js');
  var pill = loadUi('extension/pill/pill.js');
  var progress = { type: 'PF_CAPTURE_PROGRESS',
    phase: 'debugger-responsive', width: 768, index: 6, total: 10 };
  assert.equal(popup.progressText(progress), pill.progressText(progress));
  assert.match(popup.progressText(progress),
    /Responsive Scan: testing width 768 px \(6 of 10/);
  var bp = addResponsive(await fabricatedBlueprint());
  var lines = responsive.responsiveCompletionSummary(bp);
  assert.deepEqual(JSON.parse(JSON.stringify(
    popup.responsiveCompletionSummary(bp))), lines);
  assert.deepEqual(JSON.parse(JSON.stringify(
    pill.responsiveCompletionSummary(bp))), lines);
  assert.match(lines.join('\n'), /tested widths 1440, 1024, 768, 375/);
  assert.match(lines.join('\n'), /Changes found: 2/);
  assert.match(lines.join('\n'),
    /1 confirmed authored, 1 bounded range\(s\), 0 inferred, 1 authored-unverified/);
  assert.match(lines.join('\n'), /Not Detected:.*widescreen/);
  assert.ok(!/768 ?px breakpoint/.test(lines.join('\n')),
    'summary never calls a test width a breakpoint');
  var partial = clone(bp);
  partial.responsive_capture.status = 'cancelled';
  assert.match(responsive.responsiveCompletionSummary(partial)
    .join('\n'), /partial, not complete/);
  assert.ok(read('extension/popup.js').includes('runResponsiveScan'));
  assert.ok(read('extension/pill/pill.js')
    .includes('PF_CANCEL_RESPONSIVE_SCAN'));
});

test('O4 service-worker validation rejects corrupt responsive payload, prior kept', async function () {
  var bp = addResponsive(await fabricatedBlueprint());
  var listeners = [];
  var storageData = {};
  var sandbox = {
    console: console, setTimeout: setTimeout,
    module: { exports: {} },
    process: { versions: { node: process.versions.node } },
    chrome: {
      runtime: {
        onMessage: { addListener: function (fn) {
          listeners.push(fn); } },
        onInstalled: { addListener: function () {} },
        getURL: function (p) { return p; }, lastError: null },
      storage: { local: {
        get: function (keys, cb) {
          var out = {};
          (Array.isArray(keys) ? keys : [keys]).forEach(function (k) {
            if (k in storageData) out[k] = storageData[k]; });
          if (cb) cb(out);
          return Promise.resolve(out);
        },
        set: function (obj, cb) {
          Object.assign(storageData, obj);
          if (cb) cb();
          return Promise.resolve();
        },
        remove: function (keys, cb) {
          keys.forEach(function (k) { delete storageData[k]; });
          if (cb) cb();
          return Promise.resolve();
        } } },
      action: { setBadgeText: function () {},
        setBadgeBackgroundColor: function () {},
        onClicked: { addListener: function () {} } },
      scripting: { executeScript: function () {
        return Promise.resolve([{ result: {} }]); } },
      tabs: { captureVisibleTab: function (w, o, cb) {
          cb('data:image/png;base64,AAAA'); },
        sendMessage: function () {} },
      debugger: { attach: function (t, v, cb) { cb(); },
        detach: function (t, cb) { cb(); },
        sendCommand: function (t, m, p, cb) { cb({}); } }
    }
  };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('extension/capture-qa.js'), sandbox);
  vm.runInContext(read('extension/background/service-worker.js'),
    sandbox, { filename: 'service-worker.js' });
  var validateBlueprint = sandbox.module.exports.validateBlueprint;
  assert.equal(validateBlueprint(clone(bp)).ok, true,
    'clean responsive Blueprint validates');
  var corrupt = clone(bp);
  corrupt.responsive_capture.thresholds[1].exact_value = 768;
  var verdict = validateBlueprint(corrupt);
  assert.equal(verdict.ok, false);
  assert.match(verdict.errors.join('; '), /exact_value/);
  var corrupt2 = clone(bp);
  corrupt2.responsive_capture.observed_changes = 'nope';
  assert.equal(validateBlueprint(corrupt2).ok, false);
  var legacy = clone(bp);
  legacy.responsive_capture = { status: 'complete',
    widths: [1440, 375] };
  assert.equal(validateBlueprint(legacy).ok, true,
    'legacy responsive shape still accepted');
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
  var stored = await send({ type: 'PF_CAPTURE_RESULT',
    blueprint: clone(bp) }, { tab: { id: 7, windowId: 3 } });
  assert.equal(stored.ok, true);
  var rejected = await send({ type: 'PF_CAPTURE_RESULT',
    blueprint: corrupt }, { tab: { id: 7, windowId: 3 } });
  assert.equal(rejected.ok, false);
  var got = await send({ type: 'PF_GET_CAPTURE' }, {});
  assert.equal(got.blueprint.capture_id, bp.capture_id,
    'prior capture kept after invalid responsive payload');
  assert.equal(
    got.blueprint.responsive_capture.thresholds[1].exact_value, null);
});

test('O4 popup and pill entry paths produce identical responsive records', async function () {
  async function runOnce() {
    var bp = await fabricatedBlueprint();
    var widths = [1440, 1024, 768, 375];
    var selectors = [bp.header].concat(bp.pages[0].sections,
      [bp.footer]).map(function (r) {
        return r.dom_root.selector_evidence; });
    var layout = {};
    widths.forEach(function (w) {
      layout[w] = selectors.map(function (selector, index) {
        return harness.rootEntry(index, { width: w,
          font_size: w > 768 ? '16px' : '14px' }, selector);
      });
    });
    var fake = harness.fakeChromeDebugger();
    var restore = harness.installFakeChrome(fake);
    try {
      await responsive.captureWidths(1,
        harness.scriptedRunner(layout), bp, null, {
          sleep: harness.instantSleep, settlePollMs: 0,
          ladderOverride: widths,
          captureWidthScreenshots: function (width, shots) {
            return Promise.resolve(shots.map(function (shot) {
              return { id: shot.id, type: shot.type,
                status: 'captured', evidence: 'Measured',
                confidence_level: 'Medium',
                method: 'CDP-emulation',
                viewport: { width: width, height: 900,
                  device_pixel_ratio: 1 },
                test_width: width, section_id: null,
                component_id: null, bbox: null, crop: null,
                image: { width: width, height: 900,
                  format: 'png', bytes: 100 },
                storage: { kind: 'indexeddb',
                  ref: 'shot:x:' + shot.id, stored: true,
                  bytes: 100 },
                normalization_ref: 'norm-w' + width,
                seams: [], sticky_interference: [],
                captured_at: '2026-12-10T00:00:00.000Z',
                reason: null, state: 'top-of-page' };
            }));
          } });
    } finally { restore(); }
    var rc = clone(bp.responsive_capture);
    delete rc.measurement_caps;
    /* Settle wait duration is timing noise, not record content. */
    (rc.per_width || []).forEach(function (w) {
      if (w.settle) delete w.settle.waited_ms;
    });
    return rc;
  }
  var popupPath = await runOnce();
  var pillPath = await runOnce();
  assert.deepEqual(pillPath, popupPath,
    'identical Blueprint responsive records from both paths');
  /* Both UIs funnel into the same captureWidths contract. */
  assert.ok(read('extension/popup.js')
    .includes('PixelForgeResponsive.captureWidths'));
  assert.ok(read('extension/background/service-worker.js')
    .includes('PixelForgeResponsive.captureWidths'));
  assert.ok(read('extension/background/service-worker.js')
    .includes('PF_RUN_RESPONSIVE_SCAN'));
});

test('O5 README responsive documentation traces to implemented behaviour', function () {
  var readme = read('extension/README.md');
  ['Responsive Scan', 'test samples, not breakpoints',
   'authored-but-unverified', 'bounded range',
   'user opens', 'never clicks', 'key widths',
   'debugger', 'Not Detected', 'LV', 'not Chrome-verified',
   'Save Ladder'].forEach(function (needle) {
    assert.ok(readme.includes(needle), 'README mentions ' + needle);
  });
  assert.ok(!readme.includes('exact breakpoint values to enable'),
    'stale baseline instruction removed');
});

test('O6 manifest and version untouched', function () {
  var manifest = JSON.parse(read('extension/manifest.json'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
  assert.deepEqual(manifest.permissions,
    ['activeTab', 'scripting', 'storage', 'debugger']);
  assert.deepEqual(manifest.host_permissions,
    ['http://*/*', 'https://*/*']);
});

/* ---------------- P: validation artefacts (P3 pending) -------- */

test('P2 Chrome protocol: combined session covers Phase 2 behaviours', function () {
  var protocol = read('docs/chrome-validation-protocol.md');
  ['combined', 'Responsive Scan', 'Save Ladder',
   'responsive-nav.html', 'responsive-grid-flex.html',
   '900px', 'bounded', 'Capture Open State (5s delay)',
   'Open State', 'Arm Open State (5s)', 'width-viewport',
   'DevTools', 'Cancel Capture', 'debugging banner',
   'Expected:', 'Evidence to note', 'Failure report'].forEach(
    function (needle) {
      assert.ok(protocol.includes(needle),
        'protocol covers ' + needle);
    });
  var steps = protocol.match(/^### Step \d+/gm) || [];
  assert.ok(steps.length >= 35,
    'combined protocol steps, got ' + steps.length);
});

test('P4/P5 close-out: criteria honest, gaps and handoff, P3 unticked', function () {
  var closeout = read('docs/phase-2-closeout.md');
  ['does not confuse test widths', 'observed layout changes',
   'confirmed thresholds from inferred', 'pending-owner',
   'not Chrome-verified', 'G9', 'G6', 'G17', 'G11', 'G7',
   'G1', 'G2', 'Q1', 'Q2', 'Q3', 'Q10', 'Phase 3',
   '108,228'].forEach(function (needle) {
    assert.ok(closeout.includes(needle),
      'close-out covers ' + needle);
  });
  var todo = read('docs/phase-2-todo.md');
  assert.match(todo, /### \[ \] P3\./, 'P3 stays unticked');
  ['M1', 'M2', 'M3', 'M4', 'N1', 'N2', 'N3', 'N4',
   'O1', 'O2', 'O3', 'O4', 'O5', 'O6',
   'P1', 'P2', 'P4', 'P5'].forEach(function (id) {
    assert.match(todo, new RegExp('### \\[x\\] ' + id + '\\.'),
      id + ' ticked');
  });
});

'use strict';
/* Phase 2 Groups A-D: responsive fixtures, harness, baseline,
 * Blueprint/schema contract, configurable ladder, emulation
 * hardening. Fabricated pages and fake debugger/storage only
 * (LV, not CV); no client site, no synthetic clicks, no form
 * values read at any width. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..', '..');
var responsive = require(path.join(ROOT, 'extension', 'responsive.js'));
var harness = require('./responsive-harness');
var buildFabricatedPage =
  require('./fabricated-page').buildFabricatedPage;
var loadCapture = require('./load-capture').loadCapture;
var validate = require('./schema-validator').validate;
var schema = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'schemas', 'blueprint.schema.json'), 'utf8'));
var baseline = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'responsive-baseline.json'), 'utf8'));

function freshResponsive() {
  delete require.cache[require.resolve(
    path.join(ROOT, 'extension', 'responsive.js'))];
  return require(path.join(ROOT, 'extension', 'responsive.js'));
}

async function fabricatedBlueprint() {
  delete global.PixelForgeCaptureQa;
  return loadCapture(buildFabricatedPage()).capture.run('capture');
}

/* Minimal Blueprint stub for merge unit tests. */
function stubBlueprint(baseWidth) {
  delete global.PixelForgeCaptureQa;
  function record(index, type, width) {
    return {
      id: 'sec-' + index, type: type, root_index: index,
      dom_root: { selector_evidence: 'body > section.root-' + index },
      evidence: { responsive_variations: 'Not Detected' },
      responsive_variations: null,
      root: {
        id: 'comp-' + index, tag: 'section', children: [],
        confidence_level: 'Medium',
        selector_evidence: 'body > section.root-' + index,
        evidence: { responsive: 'Not Detected' },
        measure: harness.rootEntry(index, { width: width }).measure,
        detail: {}
      }
    };
  }
  return {
    schema_version: '1.0', capture_id: 'pf-stub',
    source: { url: 'http://localhost:8931/fixture.html', title: 'Stub' },
    capture_environment: {
      mode: 'full', captured_at: '2026-12-10T00:00:00.000Z',
      viewport: { width: baseWidth || 1280, height: 800 },
      device_pixel_ratio: 1, high_fidelity: 'not-run',
      responsive_pass: 'not-run', screenshots_pass: 'not-run',
      extension_version: '0.0.44',
      browser: { name: 'unknown', major_version: null }
    },
    viewports: [{ name: 'desktop', width: baseWidth || 1280,
      height: 800, device_pixel_ratio: 1, note: 'Base.' }],
    header: record(0, 'header', baseWidth || 1280),
    pages: [{ source_path: '/', sections: [
      record(1, 'hero', baseWidth || 1280),
      record(2, 'card-group', baseWidth || 1280)
    ] }],
    footer: record(3, 'footer', baseWidth || 1280),
    confidence_summary: {
      counting_method: 'stub',
      overall: { component_count: 4,
        by_label: { Source: 0, Measured: 0, Inferred: 0,
          'Not Detected': 0 },
        by_level: { High: 0, Medium: 0, Low: 0, 'Not Detected': 0 } },
      per_section: [],
      not_detected: [{
        kind: 'responsive-variations', label: 'Not Detected',
        reason: 'not measured', count: 1,
        affects_reconstruction: true, examples: []
      }]
    },
    limitations: ['Single viewport base capture at ' +
      (baseWidth || 1280) + 'x800; responsive passes are added later.'],
    responsive_capture: responsive.responsiveNotRunRecord({
      capture_environment: { viewport: {
        width: baseWidth || 1280, height: 800 } }
    })
  };
}

function layoutFor(widths, heroWidthByWidth) {
  var layout = {};
  widths.forEach(function (w) {
    layout[w] = [0, 1, 2, 3].map(function (index) {
      return harness.rootEntry(index, {
        width: index === 1 && heroWidthByWidth &&
          heroWidthByWidth[w] !== undefined
          ? heroWidthByWidth[w] : w
      });
    });
  });
  return layout;
}

async function runPass(bp, layout, opts, runnerOpts, chromeOpts) {
  var fake = harness.fakeChromeDebugger(chromeOpts);
  var restore = harness.installFakeChrome(fake);
  var runner = harness.scriptedRunner(layout, runnerOpts);
  try {
    var byWidth = await freshResponsive().captureWidths(
      1, runner, bp, null, Object.assign(
        { sleep: harness.instantSleep, settlePollMs: 0 }, opts || {}));
    return { byWidth: byWidth, fake: fake, runner: runner };
  } finally {
    restore();
  }
}

/* ---------------- A1: responsive fixtures ---------------- */

test('A1 responsive fixtures carry known non-ladder thresholds', function () {
  var dir = path.join(ROOT, 'tests', 'fixtures');
  var ladder = responsive.WIDTHS;
  var elementor = [2400, 1366, 1200, 1024, 880, 767];
  var expected = {
    'responsive-nav.html': [900, 640, 520],
    'responsive-grid-flex.html': [900, 700, 560],
    'responsive-footer-type.html': [900, 700, 520],
    'responsive-media-buttons.html': [900, 700, 520],
    'responsive-overflow.html': [700],
    'responsive-fluid.html': [],
    'responsive-mobile-first.html': [560, 900, 1100]
  };
  Object.keys(expected).forEach(function (file) {
    var html = fs.readFileSync(path.join(dir, file), 'utf8');
    var thresholds = [];
    var re = /@media \((?:max|min)-width:(\d+)px\)/g;
    var match;
    while ((match = re.exec(html)) !== null) {
      thresholds.push(Number(match[1]));
    }
    assert.deepEqual(
      Array.from(new Set(thresholds)).sort(function (a, b) {
        return b - a;
      }),
      expected[file].slice().sort(function (a, b) { return b - a; }),
      file + ' authored thresholds');
    thresholds.forEach(function (t) {
      assert.ok(ladder.indexOf(t) === -1,
        file + ' threshold ' + t + ' must differ from ladder widths');
      assert.ok(elementor.indexOf(t) === -1,
        file + ' threshold ' + t + ' must differ from Elementor values');
    });
    assert.ok(!/(?:src|href)="https?:\/\//.test(html),
      file + ' loads no external resources');
  });
  var fluid = fs.readFileSync(
    path.join(dir, 'responsive-fluid.html'), 'utf8');
  assert.ok(!fluid.includes('@media'), 'fluid fixture has no queries');
  var mobileFirst = fs.readFileSync(
    path.join(dir, 'responsive-mobile-first.html'), 'utf8');
  assert.ok(mobileFirst.includes('@media (min-width:560px)'));
  assert.ok(!mobileFirst.includes('max-width'),
    'mobile-first fixture is min-width only');
  var readme = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
  assert.match(readme, /LV, not CV/);
  assert.match(readme, /900px nav hides/);
});

/* ---------------- A2: harness ---------------- */

test('A2 harness simulates identity shift, disappearing and appearing roots, failure', async function () {
  var bp = stubBlueprint(1280);
  var widths = [1440, 1024, 768, 375];
  var layout = layoutFor(widths, { 1024: 900, 768: 700, 375: 340 });
  layout[768] = layout[768].filter(function (e) { return e.index !== 2; });
  layout[375] = layout[375].concat([
    harness.rootEntry(9, { width: 300 }, 'body > div.mobile-only')
  ]);
  layout[1024] = layout[1024].map(function (e) {
    if (e.index === 1) {
      e.selector_evidence = 'body > section.shifted';
    }
    return e;
  });
  var result = await runPass(bp, layout, { ladder: widths });
  assert.equal(bp.responsive_capture.status, 'complete');
  assert.ok(bp.responsive_capture.identity_mismatches >= 1,
    'identity shift counted');
  var presence = {};
  bp.responsive_capture.root_presence.forEach(function (p) {
    presence[p.root_index] = p;
  });
  assert.deepEqual(presence[2].absent_widths, [768],
    'disappearing root recorded absent at 768');
  assert.deepEqual(presence[9].present_widths, [375],
    'appearing root recorded present only below');
  assert.ok(result.runner.calls.some(function (c) {
    return c.mode === 'measure';
  }));
});

test('A2 harness measure failure at one width is recorded, pass continues', async function () {
  var bp = stubBlueprint(1280);
  var widths = [1440, 1200, 1024, 880, 375];
  var layout = layoutFor(widths, {});
  layout[1024] = function () {
    throw new Error('fabricated measure failure');
  };
  await runPass(bp, layout, { ladder: widths });
  assert.equal(bp.responsive_capture.status, 'partial');
  assert.deepEqual(bp.responsive_capture.failed_widths, [1024]);
  assert.deepEqual(bp.responsive_capture.tested_widths,
    [1440, 1200, 880, 375]);
});

/* ---------------- A3: baseline snapshot ---------------- */

test('A3 baseline responsive keys, diffs and prompt table survive', async function () {
  assert.deepEqual(responsive.WIDTHS, baseline.ladder_widths);
  assert.deepEqual(responsive.MODES, baseline.modes);
  var bp = await fabricatedBlueprint();
  var measured = await loadCapture(buildFabricatedPage())
    .capture.run('measure');
  var byWidth = {};
  baseline.modes.forEach(function (mode) {
    byWidth[mode.width] = measured.map(function (entry) {
      var copy = JSON.parse(JSON.stringify(entry));
      if (entry.index === 1) copy.measure.width = 700;
      return copy;
    });
  });
  responsive.mergeResponsive(bp, byWidth, null);
  baseline.responsive_capture_legacy_keys.forEach(function (key) {
    assert.ok(key in bp.responsive_capture,
      'legacy key still present: ' + key);
  });
  assert.deepEqual(bp.pages[0].sections[0].responsive_variations,
    baseline.merge_diffs.hero_responsive_variations);
  assert.equal(bp.pages[0].sections[1].responsive_variations,
    baseline.merge_diffs.unchanged_section_responsive_variations);
  assert.equal(bp.responsive_capture.identity_mismatches,
    baseline.merge_diffs.identity_mismatches);
  global.PF_PACK = require(path.join(
    ROOT, 'extension', 'knowledge', 'pack-knowledge.js'));
  for (var i = 1; i <= 15; i++) /* chunk count synced with PF_PACK.knowledge_files (Phase 3 C) */ {
    require(path.join(ROOT, 'extension', 'knowledge',
      'pack-widgets-' + i + '.js'));
  }
  global.PF_KNOWLEDGE = require(path.join(
    ROOT, 'extension', 'knowledge', 'elementor-knowledge.js'));
  global.PixelForgeMapper = require(path.join(
    ROOT, 'extension', 'mapper.js'));
  try {
    delete require.cache[require.resolve(path.join(
      ROOT, 'extension', 'prompt-generator.js'))];
    var prompt = require(path.join(
      ROOT, 'extension', 'prompt-generator.js'));
    var text = prompt.generate(bp, global.PF_PACK);
    baseline.prompt_device_table_lines.forEach(function (line) {
      assert.ok(text.includes(line), 'prompt line kept: ' + line);
    });
  } finally {
    delete global.PixelForgeMapper;
    delete global.PF_PACK;
    delete global.PF_KNOWLEDGE;
  }
});

/* ---------------- A4: validation status ---------------- */

test('A4 validation-status has Phase 2 responsive rows, all LV', function () {
  var doc = fs.readFileSync(
    path.join(ROOT, 'docs', 'validation-status.md'), 'utf8');
  ['Responsive measure mode', 'Authored media-query extraction',
    'Layout-change detection', 'Elementor breakpoint mapping',
    'Width/state screenshots', 'Responsive fixtures'].forEach(
    function (name) {
      assert.ok(doc.includes(name), 'row present: ' + name);
    });
  assert.match(doc, /nothing responsive is CV/);
  assert.match(doc, /Phase 1 T3 \+ Phase 2 protocol/);
  var responsiveRows = doc.split('\n').filter(function (line) {
    return /responsive|Authored media|Layout-change|breakpoint mapping|Width\/state/i
      .test(line) && line.startsWith('|');
  });
  responsiveRows.forEach(function (line) {
    assert.ok(!/\| CV/.test(line),
      'no responsive row claims CV: ' + line.slice(0, 60));
  });
});

/* ---------------- B1/B2: shapes and schema ---------------- */

test('B1 shapes documented and present with evidence/confidence/state', async function () {
  var readme = fs.readFileSync(
    path.join(ROOT, 'schemas', 'README.md'), 'utf8');
  ['Test ladder record', 'Per-width measurement record',
    'Authored breakpoint record', 'Observed change record',
    'Threshold record', 'Elementor mapping record',
    'Responsive screenshot references'].forEach(function (name) {
    assert.ok(readme.includes(name), 'B1 shape documented: ' + name);
  });
  assert.match(readme, /v4 sections 7, 17, 18,\n23/);
  var bp = stubBlueprint(1280);
  await runPass(bp, layoutFor([1440, 375], {}),
    { ladder: [1440, 375] });
  var rc = bp.responsive_capture;
  ['ladder', 'per_width', 'authored_breakpoints', 'observed_changes',
    'thresholds', 'elementor_mappings', 'screenshot_refs',
    'analysis_status', 'base_viewport'].forEach(function (key) {
    assert.ok(key in rc, 'shape present: ' + key);
  });
  rc.per_width.forEach(function (rec) {
    assert.equal(rec.evidence, 'Measured');
    assert.ok(rec.confidence_level);
    assert.equal(rec.viewport.width, rec.requested_width);
    assert.ok(rec.scroll_state);
  });
  /* Groups E-L: authored/observed/threshold analysis and
   * Elementor mapping (K, baseline Inferred) now run; width
   * screenshots (L) stay Not Detected without the screenshot
   * engine, and open states (J) stay Not Detected until the
   * user opens one by hand. */
  assert.equal(rc.analysis_status.authored_breakpoints.evidence,
    'Source');
  assert.equal(rc.analysis_status.observed_changes.evidence,
    'Measured');
  assert.equal(rc.analysis_status.elementor_mappings.evidence,
    'Inferred');
  ['width_screenshots', 'open_states'].forEach(
    function (key) {
      assert.equal(rc.analysis_status[key].evidence,
        'Not Detected', key + ' honestly not captured yet');
    });
  assert.deepEqual(rc.thresholds, []);
});

test('B2 schema: old shape validates, malformed threshold rejected', async function () {
  var bp = await fabricatedBlueprint();
  assert.deepEqual(validate(schema, bp), [],
    'base capture with not-run record validates');
  var oldShape = JSON.parse(JSON.stringify(bp));
  oldShape.responsive_capture = {
    widths: responsive.WIDTHS.slice(), modes: {},
    by_width: {}, identity_mismatches: 0
  };
  assert.deepEqual(validate(schema, oldShape), [],
    'legacy responsive_capture still validates');
  await runPass(bp, layoutFor([1440, 375], {}),
    { ladder: [1440, 375] });
  assert.deepEqual(validate(schema, bp), [],
    'new-shape merged Blueprint validates');
  var malformed = JSON.parse(JSON.stringify(bp));
  malformed.responsive_capture.thresholds = [{
    status: 'bounded', exact_value: 900,
    range: { last_width_before: 1024, first_width_after: 880 },
    evidence: 'Measured', confidence_level: 'Medium',
    viewport_width: 880, state: 'top-of-page'
  }];
  assert.ok(validate(schema, malformed).length > 0,
    'exact value claimed from bounded evidence is rejected');
  var inferredAsSource = JSON.parse(JSON.stringify(bp));
  inferredAsSource.responsive_capture.thresholds = [{
    status: 'inferred', exact_value: null,
    range: { last_width_before: 1024, first_width_after: 880 },
    derivation: 'changes cluster between sampled widths',
    evidence: 'Source', confidence_level: 'Low',
    viewport_width: 880, state: 'top-of-page'
  }];
  assert.ok(validate(schema, inferredAsSource).length > 0,
    'inferred value in a Source field is rejected');
  var confirmed = JSON.parse(JSON.stringify(bp));
  confirmed.responsive_capture.thresholds = [{
    status: 'confirmed', exact_value: 900, evidence: 'Source',
    confidence_level: 'High', viewport_width: 880,
    state: 'top-of-page'
  }];
  assert.deepEqual(validate(schema, confirmed), [],
    'confirmed authored threshold validates');
});

/* ---------------- B3: evidence/confidence ---------------- */

test('B3 labels present and summary counts recomputable, no double count', async function () {
  var bp = stubBlueprint(1280);
  await runPass(bp, layoutFor([1440, 1024, 375],
    { 1024: 900, 375: 340 }), { ladder: [1440, 1024, 375] });
  var rc = bp.responsive_capture;
  var records = rc.per_width.concat(rc.authored_breakpoints,
    rc.observed_changes, rc.thresholds, rc.elementor_mappings,
    rc.screenshot_refs, rc.nav_modes,
    rc.open_states.captures,
    Object.keys(rc.analysis_status).map(function (k) {
      return rc.analysis_status[k];
    }));
  var byLabel = { Source: 0, Measured: 0, Inferred: 0,
    'Not Detected': 0 };
  var byLevel = { High: 0, Medium: 0, Low: 0, 'Not Detected': 0 };
  records.forEach(function (rec) {
    byLabel[rec.evidence]++;
    byLevel[rec.confidence_level]++;
  });
  assert.equal(bp.confidence_summary.responsive.record_count,
    records.length);
  assert.deepEqual(bp.confidence_summary.responsive.by_label, byLabel);
  assert.deepEqual(bp.confidence_summary.responsive.by_level, byLevel);
  assert.match(bp.confidence_summary.responsive.counting_method,
    /not counted again/);
  var hero = bp.pages[0].sections[0];
  assert.equal(hero.evidence.responsive_variations, 'Measured');
  assert.equal(hero.root.evidence.responsive, 'Measured');
  rc.per_width.forEach(function (rec) {
    assert.ok(['Measured', 'Not Detected'].indexOf(rec.evidence) !== -1);
    assert.ok(rec.confidence_level);
  });
});

/* ---------------- B4: pass states ---------------- */

test('B4 not-run, failed, cancelled and complete are distinct', async function () {
  var notRun = await fabricatedBlueprint();
  assert.equal(notRun.responsive_capture.status, 'not-run');
  assert.equal(notRun.capture_environment.responsive_pass, 'not-run');
  assert.ok(notRun.confidence_summary.not_detected.some(function (r) {
    return r.kind === 'responsive-variations';
  }));

  var failed = stubBlueprint(1280);
  var fake = harness.fakeChromeDebugger({
    attachError: new Error('DevTools is already attached')
  });
  var restore = harness.installFakeChrome(fake);
  try {
    await assert.rejects(
      freshResponsive().captureWidths(1,
        harness.scriptedRunner({}), failed, null,
        { sleep: harness.instantSleep }),
      /DevTools/);
  } finally { restore(); }
  assert.equal(failed.responsive_capture.status, 'failed');
  assert.equal(failed.capture_environment.responsive_pass, 'failed');
  assert.deepEqual(failed.responsive_capture.widths, []);
  assert.ok(failed.limitations.some(function (l) {
    return l.startsWith('Responsive pass failed');
  }));

  var cancelled = stubBlueprint(1280);
  var widths = [1440, 1200, 1024, 880, 375];
  var seen = 0;
  var fake2 = harness.fakeChromeDebugger();
  var restore2 = harness.installFakeChrome(fake2);
  try {
    await assert.rejects(
      freshResponsive().captureWidths(1,
        harness.scriptedRunner(layoutFor(widths, {})),
        cancelled, null, {
          ladder: widths, sleep: harness.instantSleep,
          settlePollMs: 0,
          onProgress: function () { seen++; },
          isCancelled: function () { return seen >= 3; }
        }),
      function (err) { return err.code === 'PF_CANCELLED'; });
  } finally { restore2(); }
  assert.equal(cancelled.responsive_capture.status, 'cancelled');
  assert.deepEqual(cancelled.responsive_capture.completed_widths,
    [1440, 1200]);
  assert.equal(cancelled.capture_environment.responsive_pass,
    'cancelled');

  var complete = stubBlueprint(1280);
  await runPass(complete, layoutFor([1440, 375], {}),
    { ladder: [1440, 375] });
  assert.equal(complete.responsive_capture.status, 'complete');
  assert.equal(complete.capture_environment.responsive_pass,
    'captured');
  assert.ok(!complete.confidence_summary.not_detected.some(
    function (r) { return r.kind === 'responsive-variations'; }),
    'successful pass prunes stale Not Detected record');
  assert.ok(!complete.limitations.some(function (l) {
    return l.startsWith('Single viewport base capture');
  }), 'successful pass prunes stale limitation');
});

test('B4 later failure preserves earlier measured data', async function () {
  var bp = stubBlueprint(1280);
  await runPass(bp, layoutFor([1440, 375], {}),
    { ladder: [1440, 375] });
  assert.equal(bp.responsive_capture.status, 'complete');
  responsive.recordResponsiveFailure(bp,
    new Error('permission denied'));
  assert.equal(bp.responsive_capture.status, 'complete',
    'prior measured pass kept');
  assert.equal(bp.responsive_capture.last_attempt.status, 'failed');
  assert.deepEqual(bp.responsive_capture.widths, [1440, 375]);
});

/* ---------------- C1/C2: ladder model + validation ---------------- */

test('C1 presets, custom widths and test-width naming', function () {
  assert.deepEqual(responsive.validateLadder(null).widths,
    [1440, 1366, 1200, 1024, 880, 768, 600, 480, 390, 375, 360]);
  assert.deepEqual(responsive.validateLadder('wide').widths,
    [1920, 1600, 1440, 1366, 1280, 1200, 1024, 880, 768, 600, 480,
      390, 375, 360]);
  assert.deepEqual(responsive.validateLadder('compact').widths,
    [1440, 1024, 768, 480, 390]);
  var custom = responsive.validateLadder([2400, 430, 390, 320]);
  assert.deepEqual(custom.widths, [2400, 430, 390, 320]);
  assert.equal(custom.width_kind, 'test-widths');
  assert.match(custom.note, /not an authored breakpoint/);
  assert.deepEqual(custom.test_widths, custom.widths);
  var record = responsive.ladderRecord(custom);
  assert.equal(record.emulation_profile.name, 'fixed');
  assert.ok(!JSON.stringify(record).includes('"breakpoint_widths"'));
});

test('C2 invalid classes, redundancy and cap are recorded', function () {
  var config = responsive.validateLadder(
    ['wide-ish', 0, -5, 3000, 1440, 1440, 1448, 1024]);
  assert.deepEqual(config.widths, [1448, 1024],
    'widest of a redundant pair is kept, the other recorded');
  var codes = config.validation_notes.map(function (n) { return n.code; });
  ['invalid-width', 'out-of-range-width', 'duplicate-width',
    'redundant-width'].forEach(function (code) {
    assert.ok(codes.indexOf(code) !== -1, 'note recorded: ' + code);
  });
  assert.deepEqual(config.redundant_widths, [1440]);
  var kept = responsive.validateLadder([1440, 1448],
    { keepRedundant: true });
  assert.deepEqual(kept.widths, [1448, 1440]);
  assert.ok(kept.validation_notes.some(function (n) {
    return n.code === 'redundant-width-kept';
  }));
  var many = [];
  for (var w = 2400; w >= 300; w -= 100) many.push(w);
  var capped = responsive.validateLadder(many);
  assert.equal(capped.widths.length, 17);
  assert.equal(capped.cap.hit, true);
  assert.equal(capped.widths[capped.widths.length - 1], 300,
    'cap keeps the narrowest sample');
  assert.ok(capped.validation_notes.some(function (n) {
    return n.code === 'ladder-cap';
  }));
  var empty = responsive.normalizeLadderConfig(['nope']);
  assert.deepEqual(empty.widths, responsive.WIDTHS);
  assert.ok(empty.validation_notes.some(function (n) {
    return n.code === 'empty-ladder-fallback';
  }));
});

/* ---------------- C3: persistence + override ---------------- */

test('C3 ladder persists, override wins without changing the setting', async function () {
  var storage = harness.fakeStorage();
  var saved = await responsive.saveLadderSetting(
    [1500, 900, 400], storage);
  assert.deepEqual(saved.widths, [1500, 900, 400]);
  var loaded = await responsive.loadLadderSetting(storage);
  assert.deepEqual(loaded.widths, [1500, 900, 400]);
  assert.equal(loaded.source, 'saved-setting');
  await assert.rejects(
    responsive.saveLadderSetting(['nope'], storage),
    function (err) { return err.code === 'PF_INVALID_LADDER'; });
  var corrupt = harness.fakeStorage({
    pf_responsive_ladder: { widths: ['nope'] }
  });
  var fallback = await responsive.loadLadderSetting(corrupt);
  assert.deepEqual(fallback.widths, responsive.WIDTHS);
  assert.equal(fallback.source, 'saved-setting-invalid-fallback');

  var bp = stubBlueprint(1280);
  await runPass(bp, layoutFor([1440, 375], {}), {
    storage: storage, ladderOverride: [1440, 375]
  });
  assert.deepEqual(bp.responsive_capture.requested_widths,
    [1440, 375], 'capture records the override widths');
  assert.equal(bp.responsive_capture.ladder.source,
    'per-run-override');
  var after = await responsive.loadLadderSetting(storage);
  assert.deepEqual(after.widths, [1500, 900, 400],
    'saved setting unchanged by the override run');

  var bp2 = stubBlueprint(1280);
  await runPass(bp2, layoutFor([1500, 900, 400], {}),
    { storage: storage });
  assert.deepEqual(bp2.responsive_capture.requested_widths,
    [1500, 900, 400], 'saved setting used when no override');
  assert.equal(bp2.responsive_capture.ladder.source, 'saved-setting');
});

/* ---------------- C4: base viewport relationship ---------------- */

test('C4 narrow base capture references diffs to widest tested width', async function () {
  var bp = stubBlueprint(700);
  var widths = [1440, 1366, 1024, 375];
  var layout = layoutFor(widths, {
    1440: 1200, 1366: 1100, 1024: 900, 375: 340
  });
  await runPass(bp, layout, { ladder: widths });
  var rc = bp.responsive_capture;
  assert.equal(rc.base_viewport.width, 700);
  assert.equal(rc.base_viewport.tested, false);
  assert.equal(rc.base_viewport.desktop_reference_width, 1440);
  assert.equal(rc.base_viewport.desktop_reference_source,
    'widest-tested-width');
  var hero = bp.pages[0].sections[0];
  assert.equal(hero.responsive_reference.width, 1440);
  assert.equal(hero.responsive_variations.laptop.width, 1100,
    'laptop diff referenced to 1440 measured values, not narrow base');
  assert.equal(hero.root.measure.width, 700,
    'base measure evidence itself is not overwritten');

  var bp2 = stubBlueprint(1440);
  await runPass(bp2, layoutFor([1440, 375], {}),
    { ladder: [1440, 375] });
  assert.equal(bp2.responsive_capture.base_viewport.tested, true);
  assert.equal(
    bp2.responsive_capture.base_viewport.desktop_reference_source,
    'base-capture');
});

/* ---------------- D1/D2: conditions + profile ---------------- */

test('D1 mismatch labelled with actual width plus limitation', async function () {
  var bp = stubBlueprint(1280);
  await runPass(bp, layoutFor([1440, 375], {}),
    { ladder: [1440, 375] },
    { actualWidths: { 1440: 1425 },
      scrollbarWidths: { 1440: 15 } });
  var rec = bp.responsive_capture.per_width[0];
  assert.equal(rec.requested_width, 1440);
  assert.equal(rec.actual_width, 1425);
  assert.equal(rec.width_mismatch, true);
  assert.match(rec.mismatch_note, /actual inner width of 1425/);
  assert.equal(rec.scrollbar.present, true);
  assert.equal(rec.scrollbar.width_px, 15);
  assert.equal(bp.responsive_capture.by_width[1440][0].actual_width,
    1425);
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('1440px requested / 1425px actual');
  }));
  var viewport = bp.viewports.filter(function (vp) {
    return vp.kind === 'responsive-test-width';
  })[0];
  assert.equal(viewport.width, 1425);
  assert.equal(viewport.requested_width, 1440);
  assert.match(viewport.note, /not an authored breakpoint/);
});

test('D2 fixed profile per width class, documented in README', function () {
  assert.deepEqual(responsive.emulationProfileForWidth(1440), {
    requested_width: 1440, height: 900, device_scale_factor: 1,
    mobile: false, touch: false, profile_name: 'fixed'
  });
  assert.deepEqual(responsive.emulationProfileForWidth(768), {
    requested_width: 768, height: 900, device_scale_factor: 1,
    mobile: false, touch: false, profile_name: 'fixed'
  });
  assert.deepEqual(responsive.emulationProfileForWidth(767), {
    requested_width: 767, height: 800, device_scale_factor: 1,
    mobile: true, touch: true, profile_name: 'fixed'
  });
  assert.equal(responsive.emulationProfileForWidth(360).height, 800);
  var readme = fs.readFileSync(
    path.join(ROOT, 'extension', 'README.md'), 'utf8');
  assert.match(readme, /fixed profile: height 900px \(800px at widths up to 767px\), device scale factor 1/);
});

/* ---------------- D3: settle ---------------- */

test('D3 settle waits for stable layout; never-settling hits cap', async function () {
  var bp = stubBlueprint(1280);
  var result = await runPass(bp, layoutFor([1024], {}),
    { ladder: [1024], settleTimeoutMs: 1000 },
    { settleSignatures: { 1024: ['h1', 'h2', 'h2'] } });
  var rec = bp.responsive_capture.per_width[0];
  assert.equal(rec.settle.status, 'settled');
  assert.equal(rec.settle.probes, 3,
    'measured only after two agreeing signatures');
  assert.equal(rec.settle.fonts_status, 'ready');
  assert.equal(result.runner.settleCounts[1024], 3);

  var bp2 = stubBlueprint(1280);
  var tick = 0;
  await runPass(bp2, layoutFor([1024], {}), {
    ladder: [1024], settleTimeoutMs: 30, settlePollMs: 0,
    sleep: function () {
      tick += 20;
      return new Promise(function (resolve) {
        setTimeout(resolve, 20);
      });
    }
  }, { settleSignatures: { 1024: ['a', 'b', 'c', 'd', 'e', 'f'] } });
  var rec2 = bp2.responsive_capture.per_width[0];
  assert.equal(rec2.settle.status, 'timeout');
  assert.equal(rec2.status, 'measured',
    'measurement still proceeds after the cap');
  assert.match(rec2.settle.reason, /did not settle within 30ms/);
  assert.equal(rec2.confidence_level, 'Low');
});

/* ---------------- D4: scroll hygiene ---------------- */

test('D4 scroll snapshot, top state and restore on all paths', async function () {
  var bp = stubBlueprint(1280);
  var result = await runPass(bp, layoutFor([1440, 375], {}),
    { ladder: [1440, 375] },
    { snapshot: { scroll_x: 0, scroll_y: 480 } });
  assert.deepEqual(result.runner.scroll(), { x: 0, y: 480 },
    'scroll restored after success');
  assert.equal(bp.responsive_capture.scroll.restored, true);
  bp.responsive_capture.per_width.forEach(function (rec) {
    assert.equal(rec.scroll_state, 'top-of-page (scroll 0,0)',
      'sticky measured in the stated top state');
  });

  var bp2 = stubBlueprint(1280);
  var layout = layoutFor([1440, 375], {});
  layout[375] = function () { throw new Error('measure boom'); };
  var result2 = await runPass(bp2, layout,
    { ladder: [1440, 375] },
    { snapshot: { scroll_x: 0, scroll_y: 300 } });
  assert.deepEqual(result2.runner.scroll(), { x: 0, y: 300 },
    'scroll restored after per-width failure');
  assert.equal(bp2.responsive_capture.cleanup.detached, true);
  assert.equal(bp2.responsive_capture.cleanup.emulation_cleared,
    true);

  var bp3 = stubBlueprint(1280);
  var fake = harness.fakeChromeDebugger();
  var restore = harness.installFakeChrome(fake);
  var runner3 = harness.scriptedRunner(layoutFor([1440, 375], {}),
    { snapshot: { scroll_x: 0, scroll_y: 222 } });
  var progress = 0;
  try {
    await assert.rejects(
      freshResponsive().captureWidths(1, runner3, bp3, null, {
        ladder: [1440, 375], sleep: harness.instantSleep,
        settlePollMs: 0,
        onProgress: function () { progress++; },
        isCancelled: function () { return progress >= 1; }
      }),
      function (err) { return err.code === 'PF_CANCELLED'; });
  } finally { restore(); }
  assert.deepEqual(runner3.scroll(), { x: 0, y: 222 },
    'scroll restored after cancel');
  assert.ok(fake.calls.some(function (c) {
    return c.method === 'Emulation.clearDeviceMetricsOverride';
  }));
  assert.ok(fake.calls.some(function (c) {
    return c.method === 'detach';
  }));
});

/* ---------------- D5: failure/cancel granularity ---------------- */

test('D5 failure at width 3 of 5 continues; cancel after 2 keeps partial', async function () {
  var widths = [1440, 1200, 1024, 880, 375];
  var bp = stubBlueprint(1280);
  var layout = layoutFor(widths, {});
  layout[1024] = function () { throw new Error('width 3 failed'); };
  var result = await runPass(bp, layout, { ladder: widths });
  assert.equal(bp.responsive_capture.status, 'partial');
  assert.deepEqual(bp.responsive_capture.completed_widths,
    [1440, 1200, 880, 375]);
  assert.deepEqual(bp.responsive_capture.failed_widths, [1024]);
  var failedRec = bp.responsive_capture.per_width.filter(
    function (r) { return r.requested_width === 1024; })[0];
  assert.equal(failedRec.status, 'failed');
  assert.equal(failedRec.evidence, 'Not Detected');
  ['Emulation.clearDeviceMetricsOverride',
    'Emulation.setTouchEmulationEnabled',
    'Emulation.resetPageScaleFactor', 'detach'].forEach(
    function (method) {
      assert.ok(result.fake.calls.some(function (c) {
        return c.method === method;
      }), 'cleanup ran: ' + method);
    });

  var bp2 = stubBlueprint(1280);
  var fake = harness.fakeChromeDebugger();
  var restore = harness.installFakeChrome(fake);
  var seen = 0;
  try {
    await assert.rejects(
      freshResponsive().captureWidths(1,
        harness.scriptedRunner(layoutFor(widths, {})), bp2, null, {
          ladder: widths, sleep: harness.instantSleep,
          settlePollMs: 0,
          onProgress: function () { seen++; },
          isCancelled: function () { return seen >= 3; }
        }),
      function (err) {
        return err.code === 'PF_CANCELLED' &&
          err.completed_widths.length === 2;
      });
  } finally { restore(); }
  assert.equal(bp2.responsive_capture.status, 'cancelled');
  assert.deepEqual(bp2.responsive_capture.completed_widths,
    [1440, 1200]);
  assert.deepEqual(bp2.responsive_capture.not_tested_widths,
    [1024, 880, 375]);
  assert.ok(fake.calls.some(function (c) {
    return c.method === 'Emulation.clearDeviceMetricsOverride';
  }), 'emulation cleared on cancel');
  assert.ok(fake.calls.some(function (c) {
    return c.method === 'detach';
  }), 'detached on cancel');
});

test('D5 debugger-gone failure stops and records the rest not-tested', async function () {
  var widths = [1440, 1200, 1024, 375];
  var bp = stubBlueprint(1280);
  var layout = layoutFor(widths, {});
  layout[1200] = function () {
    throw new Error('Debugger detached from tab');
  };
  await runPass(bp, layout, { ladder: widths });
  assert.deepEqual(bp.responsive_capture.completed_widths, [1440]);
  assert.deepEqual(bp.responsive_capture.failed_widths, [1200]);
  assert.deepEqual(bp.responsive_capture.not_tested_widths,
    [1024, 375]);
  assert.equal(bp.responsive_capture.status, 'partial');
});

/* ---------------- D6: no-debugger fallback ---------------- */

test('D6 attach failure: Not Detected, limitation, nothing synthesized', async function () {
  var bp = await fabricatedBlueprint();
  var fake = harness.fakeChromeDebugger({
    attachError: new Error(
      'Cannot attach to this target: DevTools is open')
  });
  var restore = harness.installFakeChrome(fake);
  try {
    await assert.rejects(
      freshResponsive().captureWidths(1,
        harness.scriptedRunner({}), bp, null,
        { sleep: harness.instantSleep }),
      /DevTools/);
  } finally { restore(); }
  var rc = bp.responsive_capture;
  assert.equal(rc.status, 'failed');
  assert.equal(rc.evidence, 'Not Detected');
  assert.deepEqual(rc.by_width, {});
  assert.deepEqual(rc.widths, []);
  assert.match(rc.user_message, /were not measured because/);
  assert.match(rc.user_message, /base capture stands/);
  assert.ok(bp.limitations.some(function (l) {
    return l.startsWith('Responsive pass failed');
  }));
  assert.ok(bp.confidence_summary.not_detected.some(function (r) {
    return r.kind === 'responsive-variations';
  }));
  [bp.header].concat(bp.pages[0].sections, [bp.footer])
    .forEach(function (record) {
      assert.ok(!record.responsive_variations,
        'no responsive diff synthesized from the base viewport');
    });
  assert.deepEqual(validate(schema, bp), []);
  var source = fs.readFileSync(
    path.join(ROOT, 'extension', 'responsive.js'), 'utf8');
  assert.ok(!/\.value\b/.test(source.replace(/rawWidthValue/g, '')
    .replace(/from_value|to_value/g, '')
    .replace(/\b(m|mode|base|wide|best|entry|fromSource|wideMode)\.value/g, '')
    .replace(/baselineMode\(model, 'widescreen'\)\.value/g, '')),
    'responsive pass never reads form values');
});

/* ---------------- Capture-side modes + integration ---------------- */

test('capture measure/settle/scroll modes and not-run shape parity', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var conditioned = await loaded.capture.run('measure',
    { responsive: true, requested_width: 1024 });
  assert.equal(conditioned.roots.length, 5);
  assert.equal(conditioned.conditions.inner_width, 1280);
  assert.equal(conditioned.conditions.requested_width, 1024);
  assert.ok('scrollbar_present' in conditioned.conditions);
  var probe = await loaded.capture.run('responsive-settle',
    { requested_width: 1024, fonts_timeout_ms: 10 });
  assert.ok(probe.signature.includes('|'));
  assert.ok(probe.fonts_status);
  var snap = await loaded.capture.run('responsive-scroll-snapshot');
  assert.equal(snap.scroll_y, 0);
  var bp = await loaded.capture.run('capture');
  var captureKeys = Object.keys(bp.responsive_capture).sort();
  var responsiveKeys = Object.keys(
    responsive.responsiveNotRunRecord(bp)).sort();
  assert.deepEqual(captureKeys, responsiveKeys,
    'capture.js and responsive.js not-run shapes cannot drift');
});

test('popup/pill/service-worker ladder integration is wired', function () {
  var popup = fs.readFileSync(
    path.join(ROOT, 'extension', 'popup.js'), 'utf8');
  assert.ok(popup.includes("responsiveLadder: 'pf_responsive_ladder'"));
  assert.ok(popup.includes('loadLadderSetting'));
  assert.ok(popup.includes('ladderOverride'));
  assert.ok(popup.includes('saveResponsiveLadderSetting'));
  var pill = fs.readFileSync(
    path.join(ROOT, 'extension', 'pill', 'pill.js'), 'utf8');
  assert.ok(pill.includes('PF_RUN_RESPONSIVE_SCAN'),
    'pill runs the responsive pass automatically, no ladder UI');
  var sw = fs.readFileSync(path.join(
    ROOT, 'extension', 'background', 'service-worker.js'), 'utf8');
  assert.ok(sw.includes('message.ladder_override'));
  assert.ok(sw.includes('pf_responsive_ladder'));
  assert.ok(sw.includes('function swRunInPage(tabId, mode, opts)'),
    'worker runner passes opts so page-state modes work');
  assert.ok(sw.includes('responsive_capture.status'),
    'worker validates responsive pass state on store');
  var manifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
  assert.deepEqual(manifest.permissions,
    ['activeTab', 'scripting', 'storage', 'debugger']);
  assert.deepEqual(manifest.host_permissions,
    ['http://*/*', 'https://*/*']);
});

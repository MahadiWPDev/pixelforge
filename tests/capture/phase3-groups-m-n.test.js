'use strict';
/* Phase 3 Groups M-N: prompt knowledge honesty (M1-M5, interim
 * before the Phase 6 19-part export) and interface wiring
 * (N1-N5: popup target controls, pill parity, service-worker
 * storage/message contract, README, permissions untouched).
 * Fabricated components, local fixtures and fake Chrome stubs
 * only (LV, not CV). No client site, no network, no real Chrome:
 * popup/pill rendering goes to the D8 owner Chrome protocol. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var harness = require('./knowledge-harness');
var ROOT = harness.ROOT;
var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
global.PixelForgeMapper = mapper;
global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
var prompt = require(path.join(ROOT, 'extension',
  'prompt-generator.js'));
var pack = harness.loadRuntimePack();
var kb = global.PF_KNOWLEDGE;
var NOW = '2026-12-10T12:00:00.000Z';
var PACK_VERSION = pack.identity.pack_version;

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function comp(overrides) {
  return harness.fabricatedComponent(overrides);
}
function blueprintWithChildren(children, extra) {
  var bp = clone(harness.fabricatedBlueprints().hero);
  bp.pages[0].sections = [{ id: 'sec-mn', type: 'section',
    confidence: 0.9, root: comp({ id: 'cmp-root-mn',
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
function formComp() {
  return comp({ id: 'cmp-form-mn', type: 'form', tag: 'form',
    text: '', form: { fields: [{ type: 'text', name: 'name',
      label: 'Name' }], submit_text: 'Send' }, children: [] });
}
function headingComp() {
  return comp({ id: 'cmp-h-mn', type: 'heading', tag: 'h2',
    text: 'Honest heading' });
}
function gradientComp() {
  return comp({ id: 'cmp-grad-mn', type: 'heading', tag: 'h2',
    text: 'Gradient heading',
    styles: { color: 'transparent',
      'background-image':
        'linear-gradient(90deg, rgb(1,2,3), rgb(4,5,6))',
      '-webkit-background-clip': 'text',
      'font-size': '40px' } });
}
function assertNoDashes(md, label) {
  assert.ok(!/—|–/.test(md), label + ' has no em/en dashes');
}

/* ---------------- M1: traceability in widget blocks -------- */

test('M1 widget block states capability/limit source, pack version, coverage', function () {
  var md = prompt.generate(
    blueprintWithChildren([formComp(), headingComp()]), pack);
  assert.ok(md.includes('- Knowledge source: pack record ' +
    '"form" in Knowledge Pack ' + PACK_VERSION +
    '; behaviour coverage full'), 'form source line');
  assert.ok(md.includes('evidence source: baseline-dump'),
    'evidence sources named');
  assert.ok(md.includes('last validation 2026-12-10'),
    'validation date named');
  assert.ok(md.includes('[capability source: pack record ' +
    '"form" profile, Knowledge Pack ' + PACK_VERSION + ']'),
    'capability traced to profile');
  assert.ok(/- Known limits \(from the profile record named above; baseline facts, unverified for the target\):/.test(md),
    'limits header carries honesty label');
  assert.ok(/\(source: [^)]+, pack record "form"\)/.test(md),
    'each limitation carries its source');
  assert.ok(md.includes('- Knowledge source: container ' +
    'profile in Knowledge Pack ' + PACK_VERSION),
    'container block traced too');
  assert.ok(md.includes('Decision confidence:'),
    'decision confidence in block');
  assertNoDashes(md, 'M1 prompt');
});

test('M1 partial-coverage and absence blocks say so', function () {
  /* Partial: simulate the faq widget record as partial coverage
   * (harness pack simulation; real pack untouched). */
  var partialPack = harness.packWithPartialWidget(pack,
    'heading');
  var mdPartial = prompt.generate(
    blueprintWithChildren([headingComp()]), partialPack);
  assert.ok(mdPartial.includes('behaviour coverage partial'),
    'partial coverage stated');
  assert.ok(mdPartial.includes('PARTIAL coverage: this ' +
    'profile is incomplete'), 'partial warning in block');

  var crumbs = comp({ id: 'cmp-crumb-mn', type: 'breadcrumbs',
    tag: 'nav', text: 'Home / Shop', children: [] });
  var mdAbsence = prompt.generate(
    blueprintWithChildren([crumbs]), pack);
  assert.ok(mdAbsence.includes('known-absence record ' +
    '"breadcrumbs" in Knowledge Pack ' + PACK_VERSION),
    'absence record named in block');
  assert.ok(mdAbsence.includes('its capability is Not ' +
    'Detected and no profile, controls or limitations are ' +
    'fabricated'), 'no fabricated profile');
  assert.ok(mdAbsence.includes('the absent widget ' +
    'capability itself is Not Detected'),
    'capability line honest about absence');
  assertNoDashes(mdPartial, 'M1 partial prompt');
  assertNoDashes(mdAbsence, 'M1 absence prompt');
});

/* ---------------- M2: unverified flags, three states ------- */

function detectedFormOptions() {
  /* Designated-page detection fixture: a baseline-Pro form
   * widget and a Theme Builder header location rendered. */
  var detection = mapper.readTargetSignals({
    querySelectorAll: function (selector) {
      function el(attrs) {
        return { getAttribute: function (n) {
          return attrs[n] || null; } };
      }
      if (selector === '[data-widget_type]') {
        return [el({ 'data-widget_type': 'form.default' })];
      }
      if (selector === '[data-element_type]') {
        return [el({ 'data-element_type': 'container' }),
          el({ 'data-element_type': 'widget' })];
      }
      if (selector === '[data-elementor-type]') {
        return [el({ 'data-elementor-type': 'header' })];
      }
      return [];
    },
    body: { getAttribute: function () { return ''; } },
    styleSheets: []
  }, { designated: true, user_gesture: true, pack: pack,
    page_url: 'https://example.invalid/target/', now: NOW });
  return { targetDetection: detection, now: NOW };
}

test('M2 unknown/declared/detected produce three documented wordings', function () {
  function build() {
    return blueprintWithChildren([formComp(), gradientComp()],
      { header: clone(harness.fabricatedBlueprints().nav)
          .header });
  }
  var unknown = prompt.generate(build(), pack);
  assert.ok(unknown.includes('Its availability on the ' +
    'target is unverified'), 'unknown: Pro flag');
  assert.ok(unknown.includes('Custom CSS availability is ' +
    'unverified for the target'), 'unknown: CSS flag');
  assert.ok(unknown.includes('Theme Builder availability ' +
    'is unverified for the target'), 'unknown: TB flag');
  assert.ok(unknown.includes('baseline model unverified ' +
    'for the target') ||
    unknown.includes('not target settings'),
    'unknown: breakpoint baseline flag');

  var declared = prompt.generate(build(), pack, {
    target: { elementor_version: '4.4.3',
      elementor_pro: 'present', elementor_pro_version: '4.4.2',
      custom_css: 'available', theme_builder: 'available',
      enabled_breakpoints: { tablet: 1024, mobile: 767 } },
    now: NOW });
  assert.ok(declared.includes('Pro support is ' +
    'user-declared for the target (not detected)'),
    'declared: Pro source named, not upgraded');
  assert.ok(declared.includes('Custom CSS is user-declared ' +
    'available on the target (not detected'),
    'declared: CSS source named');
  assert.ok(declared.includes('Theme Builder is ' +
    'user-declared available on the target (not detected)'),
    'declared: TB source named');
  assert.ok(declared.includes('Declared target ' +
    'breakpoints: tablet enabled at 1024 px, mobile ' +
    'enabled at 767 px (user-declared)'),
    'declared: breakpoints with source');
  assert.ok(!declared.includes('Its availability on the ' +
    'target is unverified'),
    'declared: unverified Pro flag lost only with source');

  var detected = prompt.generate(build(), pack,
    detectedFormOptions());
  assert.ok(detected.includes('Pro presence was detected ' +
    'on the user-designated page'),
    'detected: Pro presence scoped to designated page');
  assert.ok(detected.includes('Theme Builder availability ' +
    'was detected on the user-designated page'),
    'detected: TB presence scoped');
  /* Custom CSS has no detection path: still unverified even
   * when Pro presence was detected. */
  assert.ok(detected.includes('Custom CSS availability is ' +
    'unverified for the target'),
    'detected: Custom CSS never claimed detected');
  [unknown, declared, detected].forEach(function (md, i) {
    assertNoDashes(md, 'M2 prompt ' + i);
  });
});

/* ---------------- M3: pack identity in setup --------------- */

test('M3 setup states pack identity, provenance, ask-to-confirm', function () {
  var md = prompt.generate(
    blueprintWithChildren([headingComp()]), pack);
  var part1 = md.split('## Part 2')[0];
  assert.ok(part1.includes('Knowledge Pack version: ' +
    PACK_VERSION), 'pack version in setup');
  assert.ok(part1.includes('separate from the PixelForge ' +
    'extension version'), 'identity not conflated');
  assert.ok(part1.includes('Baseline environment the pack ' +
    'was observed in: Elementor 4.4.3, Elementor Pro ' +
    '4.4.2'), 'baseline versions observed');
  assert.ok(part1.includes('Baseline facts are unverified ' +
    'for the target until target evidence exists'),
    'baseline honesty sentence');
  assert.ok(part1.includes('are not target settings'),
    'baseline never presented as target settings');
  assert.ok(part1.includes('Please confirm the target ' +
    'versions before building'),
    'ask-to-confirm when versions unknown');
  assert.ok(!/target (site )?(is|runs) Elementor 4\.4\.3/i
    .test(md), 'no baseline-as-target claim');

  /* Declared versions remove the ask for those versions. */
  var declared = prompt.generate(
    blueprintWithChildren([headingComp()]), pack, {
      target: { elementor_version: '4.4.3',
        elementor_pro: 'present',
        elementor_pro_version: '4.4.2' }, now: NOW });
  assert.ok(!declared.includes('Please confirm the target ' +
    'versions'), 'no ask once versions declared');
  assert.ok(declared.includes('Knowledge Pack version: ' +
    PACK_VERSION), 'identity still stated');
  assertNoDashes(md, 'M3 prompt');
});

/* ---------------- M4: decision summary --------------------- */

test('M4 summary counts recomputable from decision records', function () {
  var bp = blueprintWithChildren(
    [formComp(), headingComp(), gradientComp()]);
  var md = prompt.generate(bp, pack);
  var decisions = bp.mapping_decisions.decisions;
  assert.ok(decisions.length >= 3, 'decisions recorded');
  var widgets = decisions.filter(function (d) {
    return d.chosen.kind === 'widget';
  });
  var patterns = decisions.filter(function (d) {
    return d.chosen.kind !== 'widget' && d.chosen.pattern;
  });
  var gaps = decisions.reduce(function (n, d) {
    return n + (d.gap_classifications || []).length;
  }, 0);
  var unverified = decisions.filter(function (d) {
    return (d.target_availability.unknown_support || [])
      .length;
  }).length;
  var addons = decisions.filter(function (d) {
    return d.addon_justification;
  }).length;
  assert.ok(md.includes('**Mapping summary (from the ' +
    'decision records in the Blueprint)**'), 'summary present');
  assert.ok(md.includes('- Decisions recorded: ' +
    decisions.length), 'decision count matches records');
  widgets.forEach(function (d) {
    assert.ok(md.includes('`' + d.chosen.widget + ' (' +
      d.confidence + ')`'),
      'widget ' + d.chosen.widget + ' with confidence');
  });
  patterns.forEach(function (d) {
    assert.ok(md.includes('`' + d.chosen.pattern + '`'),
      'pattern ' + d.chosen.pattern + ' listed');
  });
  assert.ok(md.includes('- Addon dependencies: ' + addons +
    ' justified recommendation(s)'), 'addon count matches');
  assert.ok(md.includes('- Gaps left to scoped Custom CSS: ' +
    gaps + ' classified gap(s)'), 'gap count matches');
  assert.ok(md.includes('- Unverified for the target: ' +
    unverified + ' decision(s)'), 'unverified count matches');
  /* Interim structure only: no 19-part restructure. */
  assert.ok(!/## Part 19/.test(md), 'no Phase 6 structure');
  assertNoDashes(md, 'M4 prompt');
});

/* ---------------- M5: no invented widget/setting ----------- */

/* Output-level scanner. Scope, stated honestly: widget slugs
 * named in knowledge-source lines, capability-source lines and
 * the mapping summary; control ids named in parenthesised
 * native-setting lines inside element blocks. Every slug must
 * exist in the pack whitelist or absence records; every
 * control id must exist in that block widget record, the
 * container stack or the shared Advanced stack (device
 * suffixes stripped). The HTML widget is never recommended. */
function scanPromptForInvented(md, usePack) {
  var problems = [];
  var absenceNames = ((usePack.absence_records &&
    usePack.absence_records.records) || [])
    .map(function (r) { return r.name; });
  var advancedIds = {};
  ((usePack.advanced_shared &&
    usePack.advanced_shared.controls) || [])
    .forEach(function (c) { advancedIds[c.i] = true; });
  var containerIds = {};
  ((usePack.container && usePack.container.controls) || [])
    .forEach(function (c) { containerIds[c.i] = true; });
  function widgetKnown(slug) {
    return !!(usePack.widgets && usePack.widgets[slug]) ||
      absenceNames.indexOf(slug) !== -1;
  }
  var slugPatterns = [
    /pack record "([a-z0-9_-]+)"/g,
    /known-absence record "([a-z0-9_-]+)"/g,
    /^- Widgets chosen.*$/gm
  ];
  slugPatterns.slice(0, 2).forEach(function (re) {
    var m;
    while ((m = re.exec(md)) !== null) {
      if (!widgetKnown(m[1])) {
        problems.push('invented widget "' + m[1] + '"');
      }
      if (m[1] === 'html') {
        problems.push('HTML widget recommended');
      }
    }
  });
  var summaryLine = (md.match(/^- Widgets chosen.*$/m) ||
    [''])[0];
  var slugRe = /`([a-z0-9_-]+) \(/g;
  var sm;
  while ((sm = slugRe.exec(summaryLine)) !== null) {
    if (!widgetKnown(sm[1])) {
      problems.push('invented summary widget "' + sm[1] + '"');
    }
    if (sm[1] === 'html') {
      problems.push('HTML widget in summary');
    }
  }
  if (/- Widget: HTML\b/.test(md) ||
      /use the HTML widget/i.test(md.replace(
        /HTML widget is never used/g, ''))) {
    problems.push('HTML widget recommended in text');
  }
  /* Per-block control ids. */
  var blocks = md.split(/\n\*\*Element /);
  blocks.forEach(function (block) {
    var slugMatch = block.match(/pack record "([a-z0-9_-]+)"/);
    var slug = slugMatch ? slugMatch[1] : null;
    var entry = slug && usePack.widgets
      ? usePack.widgets[slug] : null;
    var ownIds = {};
    ((entry && entry.controls) || []).forEach(function (c) {
      ownIds[c.i] = true;
    });
    var lineRe = /^\s+- .*?\(([a-z][a-z0-9_]*)\)(?::| on | at )/gm;
    var lm;
    while ((lm = lineRe.exec(block)) !== null) {
      var id = lm[1];
      var base = id.replace(
        /_(widescreen|laptop|tablet_extra|tablet|mobile_extra|mobile)$/,
        '');
      if (ownIds[id] || ownIds[base] || containerIds[id] ||
          containerIds[base] || advancedIds[id] ||
          advancedIds[base]) {
        continue;
      }
      problems.push('invented control "' + id + '"' +
        (slug ? ' on widget "' + slug + '"' : ''));
    }
  });
  return problems;
}

test('M5 corpus prompts name only real widgets and controls', function () {
  var corpus = JSON.parse(fs.readFileSync(path.join(
    __dirname, 'decision-regression-corpus.json'), 'utf8'));
  function build(o) {
    var c = comp(clone(o));
    if (o.children) c.children = o.children.map(build);
    return c;
  }
  corpus.cases.forEach(function (testCase) {
    var usePack = pack;
    if (testCase.pack_simulation &&
        testCase.pack_simulation.indexOf('partial:') === 0) {
      usePack = harness.packWithPartialWidget(pack,
        testCase.pack_simulation.slice('partial:'.length));
    }
    var bp = blueprintWithChildren(
      [build(testCase.component)]);
    var md = prompt.generate(bp, usePack,
      testCase.target ? { target: testCase.target, now: NOW }
        : {});
    assert.deepEqual(scanPromptForInvented(md, usePack), [],
      testCase.name + ' prompt invents nothing');
    assertNoDashes(md, testCase.name);
  });
  /* Injecting an invented widget/control into a temp copy
   * trips the scanner. */
  var clean = prompt.generate(
    blueprintWithChildren([headingComp()]), pack);
  assert.deepEqual(scanPromptForInvented(clean, pack), []);
  var dirtyWidget = clean.replace('pack record "heading"',
    'pack record "magic-widget-9000"');
  assert.ok(scanPromptForInvented(dirtyWidget, pack)
    .some(function (p) {
      return /magic-widget-9000/.test(p);
    }), 'invented widget trips scanner');
  var dirtyControl = clean.replace('(title_color):',
    '(magic_control_xyz):');
  if (dirtyControl === clean) {
    dirtyControl = clean + '\n  - Magic (magic_control_xyz): 1\n';
  }
  assert.ok(scanPromptForInvented(dirtyControl, pack)
    .some(function (p) {
      return /magic_control_xyz/.test(p);
    }), 'invented control trips scanner');
  var dirtyHtml = clean.replace('pack record "heading"',
    'pack record "html"');
  assert.ok(scanPromptForInvented(dirtyHtml, pack)
    .some(function (p) {
      return /HTML widget/.test(p);
    }), 'HTML widget trips scanner');
});

/* ---------------- N1: popup declaration controls ----------- */

var targetUi = require(path.join(ROOT, 'extension',
  'target-ui.js'));

function fakeStorageArea() {
  var data = {};
  return {
    data: data,
    get: function (keys) {
      var out = {};
      keys.forEach(function (k) {
        if (k in data) out[k] = clone(data[k]);
      });
      return Promise.resolve(out);
    },
    set: function (items) {
      Object.keys(items).forEach(function (k) {
        data[k] = clone(items[k]);
      });
      return Promise.resolve();
    },
    remove: function (keys) {
      keys.forEach(function (k) { delete data[k]; });
      return Promise.resolve();
    }
  };
}

test('N1 declaration flow: unknown defaults, invalid rejected, summary', async function () {
  /* Unknown defaults: empty form is a valid unknown target. */
  var empty = targetUi.declarationInputFromValues({});
  assert.equal(empty.ok, true);
  var parsedEmpty = mapper.parseTargetDeclaration(
    empty.input, { pack: pack, now: NOW });
  assert.equal(parsedEmpty.ok, true);
  assert.equal(parsedEmpty.record.source, 'not-declared');
  var summaryUnknown = targetUi.targetSummaryLine(
    parsedEmpty.record, null);
  assert.ok(summaryUnknown.includes('Pro unverified'));
  assert.ok(summaryUnknown.includes(
    'Baseline pack facts stay unverified'));

  /* Valid declaration round-trips values -> record -> values. */
  var shaped = targetUi.declarationInputFromValues({
    elementor_version: '4.4.3', elementor_pro: 'present',
    elementor_pro_version: '4.4.2', custom_css: 'available',
    theme_builder: 'unknown', editor_mode: 'classic',
    breakpoints: 'mobile=767, tablet=1024, laptop=off',
    breakpoints_complete: true });
  assert.equal(shaped.ok, true, shaped.errors.join('; '));
  var parsed = mapper.parseTargetDeclaration(shaped.input,
    { pack: pack, now: NOW });
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  var values = targetUi.valuesFromRecord(parsed.record);
  assert.equal(values.elementor_version, '4.4.3');
  assert.equal(values.elementor_pro, 'present');
  assert.equal(values.breakpoints,
    'widescreen=off, laptop=off, tablet_extra=off, ' +
    'tablet=1024, mobile_extra=off, mobile=767',
    'complete set refills omitted modes as off');
  assert.equal(values.breakpoints_complete, true);
  var summary = targetUi.targetSummaryLine(parsed.record,
    null);
  assert.ok(summary.includes('Elementor 4.4.3 ' +
    '(user-declared)'), summary);
  assert.ok(summary.includes('Pro present (user-declared)'));
  assert.ok(summary.includes('Theme Builder unverified'));
  assert.ok(!/detected/.test(summary.replace(
    'No designated-page signal reading stored.', '')),
    'declared never called detected');

  /* Invalid input rejected with reasons before save. */
  var badText = targetUi.declarationInputFromValues({
    breakpoints: 'mobile soon' });
  assert.equal(badText.ok, false);
  assert.ok(/unreadable/.test(badText.errors.join(' ')));
  var badMode = targetUi.declarationInputFromValues({
    breakpoints: 'watch=200' });
  assert.equal(badMode.ok, false);
  var badVersion = mapper.parseTargetDeclaration(
    targetUi.declarationInputFromValues({
      elementor_version: 'banana' }).input,
    { pack: pack, now: NOW });
  assert.equal(badVersion.ok, false);
  assert.ok(/not a parseable version/.test(
    badVersion.errors.join(' ')));
  var badOrder = mapper.parseTargetDeclaration(
    targetUi.declarationInputFromValues({
      breakpoints: 'mobile=1024, tablet=767' }).input,
    { pack: pack, now: NOW });
  assert.equal(badOrder.ok, false);

  /* Popup markup carries the controls with unknown defaults;
   * rendering itself is LV pending the D8 Chrome protocol. */
  var html = fs.readFileSync(path.join(ROOT, 'extension',
    'popup.html'), 'utf8');
  ['target-summary', 'target-elementor-version', 'target-pro',
   'target-pro-version', 'target-custom-css',
   'target-theme-builder', 'target-editor-mode',
   'target-breakpoints', 'target-breakpoints-complete',
   'btn-target-save', 'btn-target-clear',
   'btn-target-detect'].forEach(function (id) {
    assert.ok(html.includes('id="' + id + '"'), id);
  });
  assert.ok(html.includes('<option value="unknown">Unknown' +
    '</option>'), 'unknown default option');
  assert.ok(html.includes('src="target-ui.js"'),
    'popup loads shared target module');
  var popupJs = fs.readFileSync(path.join(ROOT, 'extension',
    'popup.js'), 'utf8');
  assert.ok(popupJs.includes('PF_SAVE_TARGET_PROFILE'));
  assert.ok(popupJs.includes('PF_CLEAR_TARGET_PROFILE'));
  assert.ok(popupJs.includes('PF_SAVE_TARGET_DETECTION'));
  assert.ok(popupJs.includes('designated: true, ' +
    'user_gesture: true'),
    'detection only on designated gesture');
  assert.ok(!/—|–/.test(html), 'popup text has no dashes');
});

/* ---------------- N2: pill parity -------------------------- */

test('N2 popup/pill export parity over same capture and profile', async function () {
  var area = fakeStorageArea();
  var parsed = mapper.parseTargetDeclaration({
    elementor_version: '4.4.3', elementor_pro: 'present',
    elementor_pro_version: '4.4.2', custom_css: 'available',
    theme_builder: 'available',
    enabled_breakpoints: { tablet: 1024, mobile: 767 } },
    { pack: pack, now: NOW });
  assert.equal(parsed.ok, true);
  var saved = await targetUi.saveTargetProfile(area,
    parsed.record, { now: NOW });
  assert.equal(saved.ok, true);
  var envelope = await targetUi.loadTargetProfile(area);

  /* Both surfaces build export options through the same
   * target-ui snapshot function; the resulting Blueprint
   * snapshot and prompt target wording are identical. */
  function exportOnce() {
    var bp = blueprintWithChildren([formComp()]);
    var md = prompt.generate(bp, pack,
      targetUi.exportOptions(envelope));
    return { bp: bp, md: md };
  }
  var popupExport = exportOnce();
  var pillExport = exportOnce();
  assert.deepEqual(pillExport.bp.elementor_environment,
    popupExport.bp.elementor_environment,
    'same target snapshot in Blueprint');
  assert.deepEqual(
    pillExport.bp.mapping_decisions.target_status,
    popupExport.bp.mapping_decisions.target_status);
  assert.equal(
    pillExport.md.replace(/^Generated: .*$/m, ''),
    popupExport.md.replace(/^Generated: .*$/m, ''),
    'same prompt apart from generation time');

  /* Snapshot isolation: mutating the stored profile after
   * export never mutates the exported snapshot. */
  var options = targetUi.exportOptions(envelope);
  options.targetProfile.fields.elementor_pro.value =
    'absent';
  var reloaded = await targetUi.loadTargetProfile(area);
  assert.equal(reloaded.environment.fields.elementor_pro
    .value, 'present');

  /* Pill summary is the popup summary plus where to edit;
   * declaration editing popup-only is stated, not silent. */
  var pillSandbox = { console: console,
    process: process, module: { exports: {} } };
  pillSandbox.window = pillSandbox;
  pillSandbox.document = {
    addEventListener: function () {} };
  pillSandbox.chrome = { runtime: {
    onMessage: { addListener: function () {} } } };
  vm.createContext(pillSandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT,
    'extension', 'pill', 'pill.js'), 'utf8'),
    pillSandbox, { filename: 'pill.js' });
  var pill = pillSandbox.module.exports;
  var summary = targetUi.targetSummaryLine(
    envelope.environment, envelope.detection);
  assert.equal(pill.targetSummaryText(summary),
    summary + ' Change declared target facts in the ' +
    'PixelForge popup (Target Elementor site).');
  var pillJs = fs.readFileSync(path.join(ROOT, 'extension',
    'pill', 'pill.js'), 'utf8');
  assert.ok(pillJs.includes('PF_GET_TARGET_PROFILE'));
  assert.ok(pillJs.includes('PF_SAVE_TARGET_DETECTION'));
  assert.ok(pillJs.includes('Read Target Signals'));
  assert.ok(pillJs.includes('exportOptions'));
});

/* ---------------- N3: SW storage/message contract ---------- */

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
  function send(message) {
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
  }
  return send;
}

test('N3 profile/detection validated on store, prior kept, round-trip', async function () {
  var storageData = {};
  var send = loadServiceWorker(storageData);
  var parsed = mapper.parseTargetDeclaration({
    elementor_pro: 'present', custom_css: 'available' },
    { pack: pack, now: NOW });
  assert.equal(parsed.ok, true);

  var got0 = await send({ type: 'PF_GET_TARGET_PROFILE' });
  assert.equal(got0.ok, true);
  assert.equal(got0.envelope, null);
  assert.ok(/unverified/.test(got0.summary));

  var saved = await send({ type: 'PF_SAVE_TARGET_PROFILE',
    environment: parsed.record });
  assert.equal(saved.ok, true, saved.error);
  assert.ok(storageData[targetUi.TARGET_PROFILE_KEY],
    'stored under H3 key');

  /* Corrupt profile rejected, prior kept. */
  var corrupt = clone(parsed.record);
  corrupt.fields.elementor_pro.evidence = 'Source';
  var rejected = await send({
    type: 'PF_SAVE_TARGET_PROFILE', environment: corrupt });
  assert.equal(rejected.ok, false);
  assert.ok(/prior profile kept/.test(rejected.error));
  var got1 = await send({ type: 'PF_GET_TARGET_PROFILE' });
  assert.deepEqual(clone(got1.envelope.environment),
    parsed.record,
    'valid round-trip unchanged in meaning');

  /* Detection: valid stored beside declaration; a reading
   * without designation/gesture is rejected, prior kept. */
  var detection = detectedFormOptions().targetDetection;
  var savedDet = await send({
    type: 'PF_SAVE_TARGET_DETECTION',
    detection: detection });
  assert.equal(savedDet.ok, true, savedDet.error);
  assert.equal(savedDet.envelope.environment.fields
    .elementor_pro.value, 'present',
    'declaration kept beside detection');
  var badDet = clone(detection);
  badDet.designated_page.designated = false;
  badDet.designated_page.user_gesture = false;
  var rejectedDet = await send({
    type: 'PF_SAVE_TARGET_DETECTION', detection: badDet });
  assert.equal(rejectedDet.ok, false);
  var got2 = await send({ type: 'PF_GET_TARGET_PROFILE' });
  assert.equal(got2.envelope.detection.status,
    detection.status, 'prior detection kept');

  /* Clear removes and says so; second clear is honest. */
  var cleared = await send(
    { type: 'PF_CLEAR_TARGET_PROFILE' });
  assert.equal(cleared.ok, true);
  assert.equal(cleared.existed, true);
  assert.ok(/cleared from this device/.test(
    cleared.message));
  assert.ok(!storageData[targetUi.TARGET_PROFILE_KEY]);
  var cleared2 = await send(
    { type: 'PF_CLEAR_TARGET_PROFILE' });
  assert.equal(cleared2.existed, false);

  /* Decision records still validated on capture store:
   * malformed mapping payload cannot overwrite prior. */
  var bp = blueprintWithChildren([headingComp()]);
  bp.viewports = bp.viewports || [];
  bp.assets = bp.assets || [];
  bp.design_tokens = bp.design_tokens || {};
  prompt.generate(bp, pack);
  var okStore = await send({ type: 'PF_CAPTURE_RESULT',
    blueprint: bp });
  assert.equal(okStore.ok, true, okStore.error);
  var badBp = clone(bp);
  badBp.mapping_decisions.decisions[0].pack_version = '';
  var badStore = await send({ type: 'PF_CAPTURE_RESULT',
    blueprint: badBp });
  assert.equal(badStore.ok, false);
  var kept = await send({ type: 'PF_GET_CAPTURE' });
  assert.equal(kept.blueprint.capture_id, bp.capture_id,
    'prior capture kept');
});

/* ---------------- N4/N5: README and permissions ------------ */

test('N4 README traces to built behaviour, LV honest', function () {
  var readme = fs.readFileSync(path.join(ROOT, 'extension',
    'README.md'), 'utf8');
  [PACK_VERSION, 'unverified for the target',
   'Target Elementor site', 'Read Target Signals',
   'user-declared', 'pixelforge.targetProfile.v1',
   'Clear Target Profile', 'one addon pack',
   'justified', 'not Chrome-verified'].forEach(
    function (needle) {
      assert.ok(readme.includes(needle),
        'README states: ' + needle);
    });
  /* No feature described that this phase did not build. */
  assert.ok(!/19-part export is (built|available)/i
    .test(readme), 'Phase 6 export not claimed built');
  assert.ok(!/companion plugin (is|was) (built|updated)/i
    .test(readme), 'plugin not claimed built');
});

test('N5 manifest permissions and version untouched', function () {
  var manifest = JSON.parse(fs.readFileSync(path.join(ROOT,
    'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.2');
  assert.equal(manifest.version_name, '0.0.02');
  assert.deepEqual(manifest.permissions.slice().sort(),
    ['activeTab', 'debugger', 'scripting', 'storage'],
    'no permission added; storage already granted covers ' +
    'the target profile');
  assert.deepEqual(manifest.host_permissions.slice().sort(),
    ['http://*/*', 'https://*/*']);
});

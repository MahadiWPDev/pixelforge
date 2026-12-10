'use strict';
/* Phase 3 Groups I-J: target detection strategy (I1-I6, Q7/Q8)
 * and availability-aware recommendations (J1-J5).
 * Local fixture pages and fabricated components only (LV, not CV).
 * No network, no synthetic click, no login, no secret reading:
 * the reader is asserted passive and the classic fixture carries
 * privacy traps that must never appear in a detection record. */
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
var validate = require('./schema-validator').validate;
var domStub = require('./dom-stub');
var pack = harness.loadRuntimePack();
var kb = global.PF_KNOWLEDGE;
var NOW = '2026-12-10T12:00:00.000Z';
var FIXTURES = path.join(__dirname, '..', 'fixtures');

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function comp(overrides) {
  return harness.fabricatedComponent(overrides);
}
function mapOne(c, options) {
  return mapper.mapElement(c, 0, pack, kb, [], options);
}

/* Minimal fixture-page parser (test only): tags and attributes
 * into the dom-stub, <style> contents into fabricated stylesheet
 * objects. Fixtures are simple and local; this is not a browser
 * and claims no rendering behaviour. */
function fixtureDocument(file) {
  var html = fs.readFileSync(path.join(FIXTURES, file), 'utf8');
  var styleSheets = [];
  html = html.replace(
    /<style([^>]*)>([\s\S]*?)<\/style>/g,
    function (m, attrs, css) {
      var href = (attrs.match(/data-href="([^"]+)"/) || [])[1];
      var inaccessible = /data-inaccessible="true"/.test(attrs);
      var queries = [];
      css.replace(/@media\s*([^{]+)\{/g, function (mm, q) {
        queries.push(q.trim());
        return mm;
      });
      var sheet = { href: href || null };
      if (inaccessible) {
        Object.defineProperty(sheet, 'cssRules', {
          get: function () {
            throw new Error('fabricated cross-origin sheet');
          }
        });
      } else {
        sheet.cssRules = queries.map(function (q) {
          return { type: 4, conditionText: q };
        });
      }
      styleSheets.push(sheet);
      return '';
    });
  html = html.replace(/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/g,
    '');
  var voidTags = { meta: 1, link: 1, input: 1, br: 1, img: 1,
    hr: 1 };
  var root = domStub.h('div', { attrs: {} }, []);
  var stack = [root];
  var bodyAttrs = {};
  var tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[a-zA-Z0-9_-]+(?:="[^"]*")?)*)\s*(\/?)>/g;
  var match;
  while ((match = tagRe.exec(html)) !== null) {
    var closing = match[1] === '/';
    var tag = match[2].toLowerCase();
    if (tag === 'html' || tag === 'head') continue;
    var attrs = {};
    (match[3].match(/[a-zA-Z0-9_-]+(?:="[^"]*")?/g) || [])
      .forEach(function (pair) {
        var eq = pair.indexOf('=');
        if (eq === -1) attrs[pair] = '';
        else attrs[pair.slice(0, eq)] =
          pair.slice(eq + 2, -1);
      });
    if (closing) {
      for (var i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === tag.toUpperCase()) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    if (tag === 'body') { bodyAttrs = attrs; continue; }
    var el = domStub.h(tag, { attrs: attrs }, []);
    stack[stack.length - 1].appendChild(el);
    if (!voidTags[tag] && match[4] !== '/') stack.push(el);
  }
  var doc = domStub.makeDocument(root.children,
    { styleSheets: styleSheets });
  Object.keys(bodyAttrs).forEach(function (name) {
    doc.body.setAttribute(name, bodyAttrs[name]);
  });
  return doc;
}

function readFixture(file, extra) {
  return mapper.readTargetSignals(fixtureDocument(file),
    Object.assign({ designated: true, user_gesture: true,
      page_url: 'https://target.example.invalid/designated/' +
        '?token=FIXTURE-TOKEN-DO-NOT-KEEP',
      now: NOW, pack: pack }, extra || {}));
}

/* ---------------- I1: signal inventory ---------------- */

test('I1 inventory proves/suggests/cannot-prove per signal', function () {
  var doc = fs.readFileSync(path.join(ROOT, 'docs',
    'target-detection.md'), 'utf8');
  assert.ok(mapper.SIGNAL_INVENTORY.length >= 11);
  mapper.SIGNAL_INVENTORY.forEach(function (signal) {
    assert.ok(signal.proves && signal.suggests &&
      signal.cannot_prove, signal.id + ' three-part claim');
    assert.ok(signal.tested, signal.id + ' tested/untested');
    assert.ok(doc.indexOf(signal.id + '.') !== -1 ||
      doc.indexOf(signal.id) !== -1,
      'inventory document names ' + signal.id);
  });
  ['Proves:', 'Suggests:', 'Cannot prove:'].forEach(
    function (label) {
      assert.ok(doc.split(label).length > 8,
        'document repeats ' + label + ' per signal');
    });
  assert.ok(/No signal is collected from any other page/.test(doc));
  assert.ok(/Nothing here is\s+Chrome-verified/.test(doc) ||
    /not\s+Chrome-verified/.test(doc));
  /* Atomic slug table traces to the pack whitelist exactly. */
  var whitelist = JSON.parse(fs.readFileSync(path.join(ROOT,
    'knowledge-pack', 'whitelist.json'), 'utf8'));
  assert.deepEqual(mapper.ATOMIC_WIDGET_SLUGS.slice().sort(),
    whitelist.excluded_atomic.map(function (w) {
      return w.name;
    }).sort());
});

/* ---------------- I2: detection scope ---------------- */

test('I2 designated fixture pages: detected, not-detected, ambiguous', function () {
  var classic = readFixture('target-elementor-classic.html');
  assert.equal(classic.status, 'detected');
  assert.equal(classic.network_calls, 0);
  assert.equal(classic.synthetic_clicks, 0);
  assert.equal(classic.designated_page.url,
    'https://target.example.invalid/designated/',
    'query string never recorded');
  var slugs = classic.observed_widgets.map(function (w) {
    return w.slug + ':' + w.origin;
  });
  assert.ok(slugs.indexOf('heading:baseline-free') !== -1, slugs);
  assert.ok(slugs.indexOf('form:baseline-pro') !== -1, slugs);
  assert.ok(slugs.indexOf('nav-menu:baseline-pro') !== -1, slugs);
  assert.ok(slugs.indexOf('acme-slider:unknown-origin') !== -1,
    slugs);
  assert.ok(classic.observed_containers >= 2);
  assert.deepEqual(classic.theme_builder_locations.sort(),
    ['footer', 'header', 'wp-page']);
  assert.ok(classic.asset_hints.generated_css.length >= 2);
  assert.ok(classic.asset_hints.version_hints.some(
    function (h) { return h.ver === '4.4.3'; }));
  assert.ok(classic.breakpoint_media.queries.some(
    function (q) {
      return q.attributed_to_elementor_generated_css &&
        q.suggested_modes.indexOf('tablet') !== -1;
    }), 'generated-CSS media width suggests tablet only');
  assert.equal(classic.breakpoint_media
    .inaccessible_stylesheets, 1,
    'cross-origin sheet counted, never fetched');
  assert.ok(classic.not_detected.indexOf('custom_css') !== -1);
  assert.ok(classic.not_detected
    .indexOf('full_widget_registry') !== -1);
  /* Privacy traps in the fixture never enter the record. */
  var serialised = JSON.stringify(classic);
  ['FIXTURE-HIDDEN-VALUE-DO-NOT-READ',
   'FIXTURE-INLINE-SECRET-DO-NOT-READ',
   'fixture-prefilled@example.invalid',
   'FIXTURE-URL-TOKEN-DO-NOT-KEEP',
   'FIXTURE-TOKEN-DO-NOT-KEEP'].forEach(function (secret) {
    assert.equal(serialised.indexOf(secret), -1,
      secret + ' must not be read');
  });

  var plain = readFixture('target-non-elementor.html');
  assert.equal(plain.status, 'not-detected');
  assert.equal(plain.observed_widgets.length, 0);
  assert.ok(/never proof of absence/.test(plain.reason));
  assert.equal(plain.generator_meta, 'Fixture CMS 1.0');

  var ambiguous = readFixture('target-ambiguous.html');
  assert.equal(ambiguous.status, 'ambiguous');
  assert.equal(ambiguous.observed_widgets.length, 0,
    'class-only widgets are not observed widgets');
  assert.ok(ambiguous.warnings.some(function (w) {
    return /degrades to ask-and-label/.test(w);
  }));
  assert.ok(ambiguous.asset_hints.version_hints.some(
    function (h) { return h.ver === '3.25.1'; }),
    'version hint recorded as suggestion only');
});

test('I2 non-designated page is not read at all', function () {
  var explosive = {
    querySelectorAll: function () {
      throw new Error('must not be read');
    },
    body: null, styleSheets: []
  };
  [{}, { designated: true }, { user_gesture: true }]
    .forEach(function (options) {
      var record = mapper.readTargetSignals(explosive,
        Object.assign({ now: NOW, pack: pack }, options));
      assert.equal(record.status, 'not-read');
      assert.equal(record.network_calls, 0);
      assert.equal(record.synthetic_clicks, 0);
      assert.ok(/ask-and-label/.test(record.reason));
    });
  /* Reader source carries no network/click/login machinery. */
  var source = fs.readFileSync(path.join(ROOT, 'extension',
    'mapper.js'), 'utf8');
  var reader = source.slice(
    source.indexOf('function readTargetSignals'),
    source.indexOf('function detectedTargetField'));
  ['fetch(', 'XMLHttpRequest', '.click(', 'submit(',
   'document.cookie', 'localStorage'].forEach(function (bad) {
    assert.equal(reader.indexOf(bad), -1,
      'reader must not contain ' + bad);
  });
});

/* ---------------- I3: precedence ---------------- */

test('I3 detected, declared and baseline stay separate', function () {
  var detection = readFixture('target-elementor-classic.html');
  var merged = mapper.mergeTargetSources({
    declaration: { elementor_pro: 'absent',
      elementor_version: '3.20.0',
      theme_builder: 'unavailable',
      unavailable_widgets: ['form'],
      enabled_breakpoints: {
        tablet: { enabled: false, value: null },
        mobile: 767 } },
    detection: detection
  }, pack, { now: NOW });
  assert.equal(merged.source, 'declared-and-detected');
  /* Detected presence wins, loser visible. */
  assert.equal(merged.fields.elementor_pro.value, 'present');
  assert.equal(merged.fields.elementor_pro.source, 'detected');
  assert.equal(merged.fields.elementor_pro.sources.declared
    .value, 'absent');
  assert.equal(merged.fields.theme_builder.value, 'available');
  assert.equal(merged.fields.theme_builder.sources.declared
    .value, 'unavailable');
  /* Version hint never overwrites the declared version. */
  assert.equal(merged.fields.elementor_version.value, '3.20.0');
  assert.equal(merged.fields.elementor_version.source,
    'user-declared');
  /* Breakpoint suggestion never overwrites declared disabled. */
  assert.equal(merged.fields.enabled_breakpoints.value.tablet
    .enabled, false);
  assert.equal(merged.fields.enabled_breakpoints.source,
    'user-declared');
  assert.ok(merged.fields.enabled_breakpoints.sources.detected
    .value.suggested_modes.indexOf('tablet') !== -1);
  /* Custom CSS: no detection path, stays unknown. */
  assert.equal(merged.fields.custom_css.value, 'unknown');
  assert.equal(merged.fields.custom_css.sources.detected, null);
  /* Conflicts recorded with winning/losing sources. */
  var fields = merged.conflicts.map(function (c) {
    return c.field + ':' + c.winning_source;
  });
  assert.ok(fields.indexOf('elementor_pro:detected') !== -1,
    fields);
  assert.ok(fields.indexOf('theme_builder:detected') !== -1,
    fields);
  assert.ok(fields.indexOf('available_widgets:detected') !== -1,
    fields);
  assert.ok(fields.indexOf(
    'enabled_breakpoints:user-declared') !== -1, fields);
  /* Baseline untouched and separate. */
  assert.equal(merged.baseline.elementor_version, '4.4.3');
  assert.equal(merged.baseline.baseline_status,
    'unverified-for-target');
  /* Decision cites the winning source, loser visible. */
  var form = mapOne(comp({ type: 'form', tag: 'form', text: '',
    form: { fields: [{ type: 'email', name: 'e',
      label: 'Email' }], submit_text: 'Send' } }),
    { target: { elementor_pro: 'absent',
        unavailable_widgets: ['form'] },
      targetDetection: detection, now: NOW });
  assert.equal(form.widgetKey, 'form',
    'observed form wins over declared absent/unavailable');
  assert.equal(form.decision.availability_gate.outcome,
    'proceed-detected');
  assert.equal(form.decision.target_availability
    .target_conflict, true);
  assert.ok(form.decision.confidence !== 'High',
    'conflict caps confidence');
  assert.ok(form.decision.target_availability
    .support_sources.length >= 1);
});

/* ---------------- I4: registry honesty ---------------- */

test('I4 observed, not-observed and export widgets differ', function () {
  var detection = readFixture('target-elementor-classic.html');
  var target = mapper.normalizeTarget({
    target: { widget_registry_export: {
      format: 'slug-list',
      widgets: ['heading', 'tabs', 'form', 'nav-menu'] } },
    targetDetection: detection, now: NOW }, pack);
  assert.equal(mapper.widgetAvailability(target, 'heading')
    .status, 'observed-on-designated-page');
  assert.equal(mapper.widgetAvailability(target, 'tabs')
    .status, 'export-provided');
  assert.equal(mapper.widgetAvailability(target, 'counter')
    .status, 'absent-from-provided-export');
  var noExport = mapper.normalizeTarget({
    targetDetection: detection, now: NOW }, pack);
  var counter = mapper.widgetAvailability(noExport, 'counter');
  assert.equal(counter.status, 'not-detected');
  assert.ok(/never absent/.test(counter.detail));
  var declared = mapper.normalizeTarget({ target: {
    available_widgets: ['counter'] }, now: NOW }, pack);
  assert.equal(mapper.widgetAvailability(declared, 'counter')
    .status, 'declared-available');
  /* No output claims a full registry from page signals. */
  var bp = clone(harness.fabricatedBlueprints().hero);
  var md = prompt.generate(bp, pack, {
    targetDetection: detection, now: NOW });
  assert.ok(/not the full registry/.test(md));
  assert.ok(!/full registry (is|was) detected/.test(md));
  assert.ok(/Not Detected, not absent/.test(md));
  /* Export validation: shape, cap, conflicts. */
  var bad = mapper.parseTargetDeclaration({
    widget_registry_export: { format: 'json-dump',
      widgets: ['heading'] } }, { now: NOW, pack: pack });
  assert.equal(bad.ok, false);
  var conflict = mapper.parseTargetDeclaration({
    unavailable_widgets: ['form'],
    widget_registry_export: { format: 'slug-list',
      widgets: ['form'] } }, { now: NOW, pack: pack });
  assert.equal(conflict.ok, false);
});

/* ---------------- I5: feature detection limits ---------------- */

test('I5 atomic, breakpoints, Custom CSS and Theme Builder limits', function () {
  var classic = readFixture('target-elementor-classic.html');
  var classicTarget = mapper.normalizeTarget({
    targetDetection: classic, now: NOW }, pack);
  assert.equal(classicTarget.editor_mode, 'classic-observed');
  assert.equal(classicTarget.atomic_warning, null);
  assert.equal(classicTarget.theme_builder, 'available');
  assert.equal(classicTarget.theme_builder_source, 'detected');
  assert.equal(classicTarget.custom_css, 'unknown',
    'Custom CSS never detected');
  assert.equal(classicTarget.breakpoints, null,
    'media suggestions never become the enabled set');

  var atomic = readFixture('target-atomic.html');
  assert.equal(atomic.status, 'detected');
  assert.equal(atomic.atomic.observed, true);
  assert.equal(atomic.atomic.mixed_with_classic, true);
  var atomicTarget = mapper.normalizeTarget({
    targetDetection: atomic, now: NOW }, pack);
  assert.equal(atomicTarget.editor_mode, 'mixed-observed');
  assert.ok(atomicTarget.atomic_warning);

  var unknown = mapper.normalizeTarget({}, pack);
  assert.equal(unknown.editor_mode, 'unknown');
  assert.equal(unknown.atomic_warning, null);
  var md = prompt.generate(
    clone(harness.fabricatedBlueprints().hero), pack);
  assert.ok(/assumes classic containers and widgets, unverified/
    .test(md), 'unknown editor mode labels classic assumption');
});

/* ---------------- I6: Q7/Q8 restatement ---------------- */

test('I6 Q7 and Q8 partially answered, never solved', function () {
  var closeout = fs.readFileSync(path.join(ROOT, 'docs',
    'phase-3-closeout.md'), 'utf8');
  assert.ok(/Q7 is therefore partially answered, not solved/
    .test(closeout));
  assert.ok(/Q8 is therefore partially answered, not solved/
    .test(closeout));
  assert.ok(/target-detection\.md/.test(closeout));
  assert.ok(/user-provided registry export/.test(closeout));
  assert.ok(/owner Chrome session/.test(closeout));
  /* Group P finalized the draft to full A-P scope; Q7/Q8
   * restatement above is unchanged in substance. */
  assert.ok(/Groups A-P except P3 execution/.test(closeout),
    'final close-out scope stated');
});

/* ---------------- J1: Pro widget gating ---------------- */

test('J1 form and nav under present, absent, unknown, detected', function () {
  function formComp() {
    return comp({ type: 'form', tag: 'form', text: '',
      form: { fields: [{ type: 'email', name: 'e',
        label: 'Email' }], submit_text: 'Send' } });
  }
  function navComp() {
    return comp({ type: 'nav', tag: 'nav',
      text: 'Home About', children: [] });
  }
  var present = { target: { elementor_pro: 'present',
    source: 'user-declared' }, now: NOW };
  var absent = { target: { elementor_pro: 'absent',
    source: 'user-declared' }, now: NOW };
  /* Present: proceed labelled. */
  assert.equal(mapOne(formComp(), present).widgetKey, 'form');
  assert.equal(mapOne(formComp(), present).decision
    .availability_gate.outcome, 'proceed-declared');
  assert.equal(mapOne(navComp(), present).widgetKey, 'nav-menu');
  /* Unknown: proceed only flagged, fallback named. */
  var unknownForm = mapOne(formComp());
  assert.equal(unknownForm.widgetKey, 'form');
  assert.equal(unknownForm.decision.availability_gate.outcome,
    'proceed-unverified-with-fallback');
  assert.equal(unknownForm.decision.availability_gate
    .fallback.kind, 'addon-discussion');
  var unknownNav = mapOne(navComp());
  assert.equal(unknownNav.decision.availability_gate
    .fallback.name, 'menu-link-list');
  assert.ok(/fallback is pattern "menu-link-list"/
    .test(unknownNav.reason));
  /* Absent: documented reroute with trade-off. */
  var absentForm = mapOne(formComp(), absent);
  assert.equal(absentForm.kind, 'addon-discussion');
  assert.equal(absentForm.decision.availability_gate.outcome,
    'addon-discussion');
  assert.ok(absentForm.decision.dependency_record);
  var absentNav = mapOne(navComp(), absent);
  assert.equal(absentNav.kind, 'container');
  assert.equal(absentNav.pattern_name, 'menu-link-list');
  assert.equal(absentNav.decision.availability_gate.outcome,
    'rerouted-container-pattern');
  assert.ok(/no WordPress menu integration/.test(
    absentNav.decision.availability_gate.detail));
  assert.equal(absentNav.decision.target_availability.status,
    'known-absent');
  assert.equal(absentNav.decision.confidence, 'Low');
  /* Detected present: proceed-detected. */
  var detection = readFixture('target-elementor-classic.html');
  var detectedNav = mapOne(navComp(),
    { targetDetection: detection, now: NOW });
  assert.equal(detectedNav.widgetKey, 'nav-menu');
  assert.equal(detectedNav.decision.availability_gate.outcome,
    'proceed-detected');
  /* Prompt wording matches each state. */
  var navBp = clone(harness.fabricatedBlueprints().nav);
  /* Phase 6 (G1): nav element blocks live in the standalone
   * Header Builder Guide; the main guide references it. */
  var absentMd = prompt.generateHeaderGuide(clone(navBp),
    pack, absent);
  assert.ok(/Availability gate:/.test(absentMd));
  assert.ok(!/Widget: Nav Menu/.test(absentMd),
    'Pro nav widget not instructed on a no-Pro target');
  var unknownMd = prompt.generateHeaderGuide(clone(navBp),
    pack);
  assert.ok(/If Pro is absent there, the fallback is pattern "menu-link-list"/
    .test(unknownMd));
});

/* ---------------- J2: Custom CSS gating ---------------- */

test('J2 gradient text under the three Custom CSS states', function () {
  function gradientComp() {
    return comp({ type: 'heading', tag: 'h2',
      styles: { color: 'rgba(0, 0, 0, 0)',
        'background-image':
          'linear-gradient(90deg, red, blue)' } });
  }
  function gradientBp() {
    var bp = clone(harness.fabricatedBlueprints().hero);
    bp.pages[0].sections[0].root.children[0].styles = {
      color: 'rgba(0, 0, 0, 0)',
      'background-image': 'linear-gradient(90deg, red, blue)' };
    return bp;
  }
  var available = mapOne(gradientComp(), { target: {
    custom_css: 'available', source: 'user-declared' },
    now: NOW });
  var availGap = available.gaps.filter(function (g) {
    return g.classification.kind === 'gradient-text';
  })[0];
  assert.equal(availGap.classification.custom_css_gate.outcome,
    'proceed-declared');

  var unknown = mapOne(gradientComp());
  var unknownGap = unknown.gaps.filter(function (g) {
    return g.classification.kind === 'gradient-text';
  })[0];
  assert.equal(unknownGap.classification.custom_css_gate
    .outcome, 'proceed-unverified-with-fallback');
  assert.ok(/solid native text colour/.test(
    unknownGap.classification.custom_css_gate
      .native_approximation));

  var unavailableOptions = { target: {
    custom_css: 'unavailable', source: 'user-declared' },
    now: NOW };
  var unavailable = mapOne(gradientComp(), unavailableOptions);
  var unavailGap = unavailable.gaps.filter(function (g) {
    return g.classification.kind === 'gradient-text';
  })[0];
  assert.equal(unavailGap.classification.custom_css_gate
    .outcome, 'gap-unfillable-by-custom-css');
  assert.ok(unavailGap.classification.custom_css_gate
    .addon_alternative);
  var md = prompt.generate(gradientBp(), pack,
    unavailableOptions);
  assert.ok(/unfillable by Custom CSS on this target/.test(md));
  assert.ok(/do not paste the reference CSS/.test(md));
  assert.ok(!/Paste into this element: Advanced > Custom CSS/
    .test(md),
    'no paste instruction into a control the target lacks');
  assert.ok(/Native approximation:/.test(md));
  /* Pro absent alone also gates Custom CSS off. */
  var proAbsent = mapOne(gradientComp(), { target: {
    elementor_pro: 'absent', source: 'user-declared' },
    now: NOW });
  assert.equal(proAbsent.gaps[0].classification
    .custom_css_gate.state, 'unavailable');
  /* Unknown prompt keeps paste instruction plus fallback. */
  var unknownMd = prompt.generate(gradientBp(), pack);
  assert.ok(/Paste into this element: Advanced > Custom CSS/
    .test(unknownMd));
  assert.ok(/native approximation:/.test(unknownMd));
});

/* ---------------- J3: breakpoint gating ---------------- */

test('J3 tablet-only target, declaration change, scoped validity', function () {
  function responsiveComp() {
    return comp({ type: 'heading', tag: 'h2',
      styles: { 'font-size': '40px' },
      responsive: {
        laptop: { font_size: '36px' },
        tablet: { font_size: '32px' },
        mobile_extra: { font_size: '28px' },
        mobile: { font_size: '24px' }
      } });
  }
  var tabletOnly = mapOne(responsiveComp(), { target: {
    enabled_breakpoints: { tablet: 1024 },
    enabled_breakpoints_complete: true,
    source: 'user-declared' }, now: NOW });
  var lines = tabletOnly.native.style.join('\n');
  assert.ok(/Tablet/.test(lines));
  assert.ok(!/\[Laptop,/.test(lines),
    'no laptop native instruction on tablet-only target');
  assert.ok(!/\[Mobile Extra,/.test(lines),
    'no mobile-extra native instruction');
  assert.ok(!/\[Mobile,/.test(lines));
  tabletOnly.responsive_decisions.forEach(function (d) {
    assert.ok(d.gate, d.device_mode + ' gate recorded');
    if (d.device_mode !== 'tablet') {
      assert.equal(d.gate.mode_state, 'declared-disabled');
      /* Phase 4 Group G wording: the scoped CSS is now
       * generated, and stays valid regardless of enablement. */
      assert.ok(/generated scoped CSS, which stays valid regardless/
        .test(d.gate.user_task));
    }
  });
  assert.ok(tabletOnly.decision.user_tasks.some(function (t) {
    return /generated scoped CSS/.test(t);
  }));
  /* Enabling declaration changes the record, not baseline data. */
  var enabled = mapOne(responsiveComp(), { target: {
    enabled_breakpoints: { laptop: 1366, tablet: 1024,
      mobile_extra: 880, mobile: 767 },
    source: 'user-declared' }, now: NOW });
  assert.ok(/\[Laptop,/.test(enabled.native.style.join('\n')));
  assert.equal(pack.breakpoints.modes.laptop.is_enabled, false,
    'baseline data never adjusted');
  /* Baseline-only modes are flagged with the user task. */
  var baselineOnly = mapOne(responsiveComp());
  var laptop = baselineOnly.responsive_decisions.filter(
    function (d) { return d.device_mode === 'laptop'; })[0];
  assert.equal(laptop.mode_status, 'baseline-disabled');
  assert.ok(/Confirm or enable breakpoint "laptop"/
    .test(laptop.gate.user_task));
  assert.ok(baselineOnly.native.style.some(function (l) {
    return /Laptop/.test(l) && /conditional/.test(l);
  }), 'baseline-only instruction stays flagged');
  /* Detected media suggestion is conditional, not proof. */
  var detection = readFixture('target-elementor-classic.html');
  var suggested = mapOne(responsiveComp(),
    { targetDetection: detection, now: NOW });
  var tablet = suggested.responsive_decisions.filter(
    function (d) { return d.device_mode === 'tablet'; })[0];
  assert.equal(tablet.mode_status, 'target-detected-suggested');
  assert.ok(suggested.native.style.some(function (l) {
    return /Tablet/.test(l) &&
      /enablement is not proven/.test(l);
  }));
});

/* ---------------- J4: third-party and absence gating ---------------- */

test('J4 dependency records with fallbacks, nothing assumed', function () {
  var mega = mapOne(comp({ type: 'mega-menu', tag: 'nav',
    text: 'Products', mega_menu: true,
    children: [comp({ type: 'generic', tag: 'div',
      text: 'Column', children: [] })] }));
  assert.ok(mega.decision.dependency_record ||
    mega.decision.addon_justification,
    'mega-menu dependency recorded');
  var conditional = mapOne(comp({ type: 'form', tag: 'form',
    text: '', form: { conditional_logic: true,
      fields: [{ type: 'email', name: 'e', label: 'Email',
        conditional: true }], submit_text: 'Send' } }),
    { target: { elementor_pro: 'present',
        source: 'user-declared' }, now: NOW });
  assert.ok(conditional.decision.dependency_record);
  assert.equal(conditional.decision.dependency_record
    .assumed_installed, false);
  assert.ok(/conditional/.test(conditional.decision
    .dependency_record.needed));
  var product = mapOne(comp({ type: 'product-listing',
    tag: 'section', text: 'Products', children: [] }));
  assert.ok(product.decision.dependency_record);
  assert.equal(product.decision.availability_gate.outcome,
    'rerouted-container-pattern');
  var crumbs = mapOne(comp({ type: 'breadcrumbs', tag: 'nav',
    text: 'Home / Shop', children: [] }));
  assert.ok(crumbs.decision.dependency_record);
  [mega, conditional, product, crumbs].forEach(function (m) {
    var dep = m.decision.dependency_record;
    assert.ok(dep.needed && dep.why_native_cannot &&
      dep.fallback, 'dependency record complete');
    assert.equal(dep.assumed_installed, false);
  });
  /* Prompt surfaces the dependency, category first. */
  var formBp = clone(harness.fabricatedBlueprints().form);
  formBp.pages[0].sections[0].root.children[0].form
    .conditional_logic = true;
  var md = prompt.generate(formBp, pack, { target: {
    elementor_pro: 'present', source: 'user-declared' },
    now: NOW });
  assert.ok(/Dependency \(explicit, not assumed installed\)/
    .test(md));
});

/* ---------------- J5: Atomic target warning ---------------- */

test('J5 atomic declared/detected warn, classic does not', function () {
  var heroBp = function () {
    return clone(harness.fabricatedBlueprints().hero);
  };
  var declared = prompt.generate(heroBp(), pack, { target: {
    editor_mode: 'atomic', source: 'user-declared' },
    now: NOW });
  assert.ok(/Atomic editor warning:/.test(declared));
  assert.ok(/plans classic Elementor containers and widgets/
    .test(declared));
  assert.ok(/does not recommend Atomic widgets/.test(declared));
  assert.ok(/does not recommend enabling or disabling/
    .test(declared));
  assert.ok(/baseline history, not the target state/
    .test(declared),
    'baseline Atomic provenance cited correctly');
  assert.ok(!/enable the Atomic|disable the Atomic|turn on Atomic|turn off Atomic/
    .test(declared), 'warn only, never a setting instruction');

  var detection = readFixture('target-atomic.html');
  var detectedBp = heroBp();
  var detectedPlan = mapper.map(detectedBp, pack, kb,
    { targetDetection: detection, now: NOW });
  assert.ok(detectedPlan.mapping_decisions.atomic_warning);
  assert.equal(detectedBp.elementor_environment.fields
    .editor_mode.value, 'mixed-observed');
  detectedPlan.decisions.forEach(function (d) {
    assert.ok(!/^e-/.test(d.chosen.widget || ''),
      'no Atomic widget ever recommended');
    assert.ok(d.atomic_warning);
  });
  var detectedMd = prompt.generate(heroBp(), pack,
    { targetDetection: detection, now: NOW });
  assert.ok(/Atomic editor warning:/.test(detectedMd));

  var classicMd = prompt.generate(heroBp(), pack, { target: {
    editor_mode: 'classic', source: 'user-declared' },
    now: NOW });
  assert.ok(!/Atomic editor warning:/.test(classicMd));
  var classicDetection = readFixture(
    'target-elementor-classic.html');
  var classicDetectedMd = prompt.generate(heroBp(), pack,
    { targetDetection: classicDetection, now: NOW });
  assert.ok(!/Atomic editor warning:/.test(classicDetectedMd),
    'baseline Atomic provenance never confused with target');
});

/* ---------------- schema and storage validation ---------------- */

test('I/J records schema-validate and store safely', function () {
  var detection = readFixture('target-elementor-classic.html');
  var bp = clone(harness.fabricatedBlueprints().form);
  bp.viewports = [];
  bp.assets = [];
  var plan = mapper.map(bp, pack, kb, {
    target: { elementor_pro: 'absent' },
    targetDetection: detection, now: NOW });
  var schema = JSON.parse(fs.readFileSync(path.join(ROOT,
    'schemas', 'blueprint.schema.json'), 'utf8'));
  assert.deepEqual(validate(
    schema.properties.elementor_environment,
    bp.elementor_environment, schema), []);
  assert.deepEqual(validate(
    schema.properties.mapping_decisions,
    bp.mapping_decisions, schema), []);
  assert.equal(plan.mapping_decisions.target_status,
    'declared-and-detected');
  /* Service-worker storage validation. */
  var sandbox = { console: console, process: process,
    module: { exports: {} },
    chrome: {
      runtime: { onInstalled: { addListener: function () {} },
        onMessage: { addListener: function () {} },
        lastError: null, getURL: function (p) { return p; } },
      storage: { local: {
        set: function (d, cb) { if (cb) cb(); },
        get: function (k, cb) {
          if (cb) cb({}); return Promise.resolve({});
        } } },
      action: { setBadgeText: function () {},
        setBadgeBackgroundColor: function () {},
        onClicked: { addListener: function () {} } }
    } };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'extension',
    'background', 'service-worker.js'), 'utf8'), sandbox,
    { filename: 'service-worker.js' });
  var validateBlueprint = sandbox.module.exports
    .validateBlueprint;
  assert.equal(validateBlueprint(bp).ok, true,
    validateBlueprint(bp).errors.join('; '));
  var bad = clone(bp);
  bad.elementor_environment.fields.elementor_pro.evidence =
    'Not Detected';
  assert.equal(validateBlueprint(bad).ok, false,
    'detected source with Not Detected evidence rejected');
  var badExport = clone(bp);
  badExport.elementor_environment.fields.custom_css = {
    value: 'available', source: 'user-provided-export',
    evidence: 'Source', confidence: 'High', date: NOW };
  assert.equal(validateBlueprint(badExport).ok, false,
    'export claiming Source evidence rejected');
});

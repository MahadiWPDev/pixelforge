'use strict';
/* Phase 3 Groups G-H: property-to-control matching depth (G1-G5)
 * and target environment model / ask-and-label (H1-H5, G8).
 * Fabricated components, fabricated declarations and read-only pack
 * files only (LV, not CV). No credentials, no target site reads. */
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
var pack = harness.loadRuntimePack();
var kb = global.PF_KNOWLEDGE;
var NOW = '2026-12-10T12:00:00.000Z';

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function comp(overrides) {
  return harness.fabricatedComponent(overrides);
}
function mapOne(c, options) {
  return mapper.mapElement(c, 0, pack, kb, [], options);
}
function controlIds(entry) {
  return (entry.controls || []).map(function (c) { return c.i; });
}

/* ---------------- G1: audit and expansion ---------------- */

test('G1 audit counts native versus gap before and after', function () {
  var fixture = JSON.parse(fs.readFileSync(path.join(__dirname,
    'property-matching-audit.json'), 'utf8'));
  var audit = mapper.propertyMatchingAudit(pack);
  assert.equal(audit.pack_version, pack.identity.pack_version);
  assert.equal(audit.widget_count, 125);
  assert.equal(audit.properties.length, 34);
  assert.deepEqual(audit.total, fixture.after.total);
  assert.deepEqual(audit.per_property, fixture.after.per_property);
  assert.deepEqual(audit.per_widget, fixture.after.per_widget);
  assert.deepEqual(audit.container, fixture.after.container);
  assert.ok(fixture.after.total.native >
    fixture.before.total.native,
    'expansion moved pairs from gap to native');
  assert.equal(fixture.before.total.native +
    fixture.before.total.gap,
    fixture.after.total.native + fixture.after.total.gap);
  /* Every expanded route names a control that exists in the pack
   * record it claims (widget, container or Advanced). */
  var advancedIds = controlIds(pack.advanced_shared);
  Object.keys(audit.per_widget).forEach(function (name) {
    var ids = controlIds(pack.widgets[name]);
    Object.keys(audit.per_widget[name].routes).forEach(
      function (prop) {
        var route = audit.per_widget[name].routes[prop];
        var m = route.match(/^(.+) \((widget|advanced|container)\)$/);
        assert.ok(m, name + ' ' + prop + ' route shape ' + route);
        var pool = m[2] === 'advanced' ? advancedIds : ids;
        assert.ok(pool.indexOf(m[1]) !== -1,
          name + ' ' + prop + ' control ' + m[1] +
          ' exists in pack');
      });
  });
  /* Honest non-routes: no invented native route for these. */
  ['transform', 'clip-path', 'backdrop-filter', 'overflow']
    .forEach(function (prop) {
      assert.equal(audit.per_property[prop].native, 0, prop);
    });
});

test('G1 expanded matches are tested mappings, not guesses', function () {
  /* Image object-fit: pack id is hyphenated; the old underscore
   * candidate never matched. */
  var image = mapOne(comp({ type: 'image', tag: 'img', text: '',
    src: 'https://example.invalid/a.jpg', alt: 'A',
    styles: { 'object-fit': 'cover',
      'object-position': 'center', opacity: '0.9' } }));
  var imageAssign = {};
  image.property_assignments.forEach(function (a) {
    imageAssign[a.property] = a.control_id;
  });
  assert.equal(imageAssign['object-fit'], 'object-fit');
  assert.equal(imageAssign['object-position'], 'object-position');
  assert.equal(imageAssign.opacity, 'opacity');
  /* Nav menu typography/color use the real menu_ ids. */
  var nav = mapOne(comp({ type: 'nav', tag: 'nav',
    text: 'Home About', children: [],
    styles: { color: 'rgb(1, 2, 3)', 'font-size': '15px',
      'font-family': 'Inter' } }));
  var navAssign = {};
  nav.property_assignments.forEach(function (a) {
    navAssign[a.property] = a.control_id;
  });
  assert.equal(navAssign.color, 'color_menu_item');
  assert.equal(navAssign['font-size'], 'menu_typography_font_size');
  /* Button gradient is native in the baseline pack, not a gap. */
  var button = mapOne(comp({ type: 'button', tag: 'a',
    text: 'Go', href: 'https://example.invalid/',
    styles: { color: 'rgb(255,255,255)',
      'background-image':
        'linear-gradient(90deg, rgb(1,2,3), rgb(4,5,6))',
      padding: '10px 20px' } }));
  assert.ok(button.property_assignments.some(function (a) {
    return a.property === 'background-image' &&
      a.control_id === 'background_background';
  }), 'gradient assigned to verified gradient controls');
  assert.ok(!button.gaps.some(function (g) {
    return /gradient/i.test(g.name);
  }), 'no gradient gap where native controls exist');
  /* Specialized widget typography (icon box title group). */
  var route = mapper.nativeRouteFor('font-size', 'icon-box',
    pack.widgets['icon-box'], pack);
  assert.equal(route.control_id, 'title_typography_font_size');
  /* Single-function filter maps to the decomposed group. */
  var filtered = mapOne(comp({ type: 'image', tag: 'img', text: '',
    src: 'https://example.invalid/a.jpg',
    styles: { filter: 'blur(4px)' } }));
  assert.ok(filtered.property_assignments.some(function (a) {
    return a.property === 'filter' &&
      a.control_id === 'css_filters_blur';
  }));
  assert.ok(!filtered.gaps.some(function (g) {
    return /filter/i.test(g.name);
  }));
});

/* ---------------- G2: Advanced stack matching ---------------- */

test('G2 Advanced matching respects selector flavour', function () {
  var heading = mapOne(comp({ type: 'heading', tag: 'h2',
    styles: { color: 'rgb(1,2,3)',
      'background-color': 'rgb(240,240,240)',
      margin: '0px 0px 16px 0px', padding: '8px',
      position: 'absolute', 'z-index': '5' } }));
  assert.equal(heading.advanced_matching.flavour, 'wrapper');
  assert.equal(heading.advanced_matching.selector_target,
    'selector');
  assert.equal(heading.advanced_matching.applies, true);
  ['_background_color', '_margin', '_padding', '_position',
   '_z_index'].forEach(function (id) {
    assert.ok(heading.advanced_matching.matched_control_ids
      .indexOf(id) !== -1, id + ' matched through Advanced');
  });
  /* widget-container flavour (loop-grid in the baseline). */
  var loop = mapper.advancedMatchingRecord('loop-grid',
    pack.widgets['loop-grid'], [], null, pack);
  assert.equal(loop.flavour, 'widget-container');
  assert.equal(loop.selector_target,
    'selector > .elementor-widget-container');
  assert.equal(loop.applies, true);
  /* none flavour: no Advanced targeting assumed. */
  var none = mapper.advancedMatchingRecord('global',
    pack.widgets.global, [], null, pack);
  assert.equal(none.flavour, 'none');
  assert.equal(none.applies, false);
  assert.equal(none.selector_target, null);
  assert.equal(mapper.nativeRouteFor('margin', 'global',
    pack.widgets.global, pack), null);
  /* subset-239: subset not enumerated, matching not assumed. */
  var subset = mapper.advancedMatchingRecord('common-base',
    pack.widgets['common-base'], [], null, pack);
  assert.equal(subset.flavour, 'subset-239');
  assert.equal(subset.applies, false);
  assert.ok(/not assumed/.test(subset.meaning));
  /* Pro-only Advanced controls carry the target flag. */
  var sticky = mapOne(comp({ type: 'heading', tag: 'h2',
    styles: { position: 'sticky', top: '0px' } }));
  assert.ok(sticky.advanced_matching.pro_only_control_ids
    .indexOf('sticky') !== -1);
  assert.ok(/target-dependent/.test(
    sticky.advanced_matching.pro_only_target_flag));
  assert.equal(sticky.advanced_matching.custom_css.pro_required,
    true);
  assert.equal(sticky.advanced_matching.custom_css.availability,
    'unknown');
  assert.ok(/unverified for the target/.test(
    sticky.advanced_matching.custom_css.target_flag));
  assert.ok(mapper.isProOnlyAdvancedControl('custom_css'));
  assert.ok(mapper.isProOnlyAdvancedControl('motion_fx_blur_effect'));
  assert.ok(!mapper.isProOnlyAdvancedControl('_margin'));
});

/* ---------------- G3: responsive verification ---------------- */

test('G3 responsive decisions cite control and mode status', function () {
  var c = comp({ type: 'heading', tag: 'h2',
    styles: { 'font-size': '40px' },
    responsive: {
      tablet: { font_size: '32px' },
      laptop: { font_size: '36px' },
      mobile: { font_size: '24px' }
    } });
  var mapped = mapOne(c);
  var byMode = {};
  mapped.responsive_decisions.forEach(function (d) {
    byMode[d.device_mode] = d;
  });
  assert.equal(byMode.tablet.mode_status, 'baseline-enabled');
  assert.equal(byMode.tablet.baseline_status,
    'unverified-for-target');
  assert.ok(byMode.tablet.control_responsive_evidence);
  assert.equal(byMode.laptop.mode_status, 'baseline-disabled');
  var laptopLine = mapped.native.style.filter(function (l) {
    return /Laptop/.test(l);
  })[0];
  assert.ok(/conditional/.test(laptopLine) &&
    /disabled in the baseline/.test(laptopLine),
    'disabled-in-baseline mode never instructed as confirmed: ' +
    laptopLine);
  /* Declared enabled: target-declared, no conditional wording. */
  var declared = mapOne(clone(c), { target: {
    enabled_breakpoints: { laptop: 1366, tablet: 1024,
      mobile: 767 }, source: 'user-declared' } });
  var declaredLaptop = declared.responsive_decisions.filter(
    function (d) { return d.device_mode === 'laptop'; })[0];
  assert.equal(declaredLaptop.mode_status, 'target-declared');
  /* Declared disabled: no native setting instructed, gap instead. */
  var disabled = mapOne(clone(c), { target: {
    enabled_breakpoints: {
      laptop: { enabled: false, value: null },
      tablet: 1024, mobile: 767 },
    source: 'user-declared' } });
  assert.ok(!disabled.native.style.some(function (l) {
    return /Laptop/.test(l);
  }), 'no native line for a declared-disabled device');
  assert.ok(disabled.gaps.some(function (g) {
    return g.device_mode === 'laptop' &&
      /declared disabled/.test(g.reason);
  }));
  /* Phase 2 records consumed as context. Phase 4 Group G
   * deliberate change: a threshold-only scoped recommendation
   * gains a css_generation_note explaining why no CSS was
   * generated from it alone; every other field is untouched. */
  var bp = clone(harness.fabricatedBlueprints().hero);
  bp.responsive_capture = { status: 'complete',
    elementor_mappings: [{
      recommendation: 'scoped-css-media-query',
      baseline_status: 'unverified-for-target',
      css_generated: false }] };
  var plan = mapper.map(bp, pack, kb);
  var mapping = bp.responsive_capture.elementor_mappings[0];
  assert.equal(mapping.css_generated, false);
  assert.ok(mapping.css_generation_note
    .indexOf('threshold-only') !== -1);
  assert.equal(plan.responsive_context.mapping_count, 1);
  assert.equal(plan.responsive_context
    .scoped_media_query_recommendations, 1);
  assert.equal(plan.responsive_context.css_generated, false);
});

/* ---------------- G4: gap classification ---------------- */

test('G4 every known gap kind is classified with native check', function () {
  var cases = [
    ['gradient-text', comp({ type: 'heading', tag: 'h2',
      styles: { color: 'rgba(0, 0, 0, 0)',
        'background-image':
          'linear-gradient(90deg, red, blue)' } })],
    ['multi-layer-shadow', comp({ type: 'heading', tag: 'h2',
      styles: { 'box-shadow':
        '0 1px 2px rgba(0,0,0,.2), 0 4px 8px rgba(0,0,0,.2)' } })],
    ['elliptical-radius', comp({ type: 'button', tag: 'a',
      text: 'Go', styles: { 'border-radius': '20px / 10px' } })],
    ['backdrop-filter', comp({ type: 'heading', tag: 'h2',
      styles: { 'backdrop-filter': 'blur(8px)' } })],
    ['clip-path', comp({ type: 'image', tag: 'img', text: '',
      src: 'https://example.invalid/a.jpg',
      styles: { 'clip-path': 'polygon(0 0, 100% 0, 100% 80%, 0 100%)' } })],
    ['pseudo-decoration', comp({ type: 'heading', tag: 'h2',
      styles: {},
      pseudo: { before: { content: '""',
        background_color: 'rgb(1,2,3)' } } })],
    ['clamp-typography', comp({ type: 'heading', tag: 'h2',
      styles: { 'font-size': '40px' },
      hifi: { matched_rules: [{ selector: 'h2',
        declarations: { 'font-size': 'clamp(24px, 4vw, 40px)' } }] } })],
    ['hover-focus-state', comp({ type: 'heading', tag: 'h2',
      styles: {},
      hifi: { hover: { 'letter-spacing': '2px' },
        focus: { outline: '2px solid red' } } })]
  ];
  cases.forEach(function (pair) {
    var mapped = mapOne(pair[1]);
    var gap = mapped.gaps.filter(function (g) {
      return g.classification &&
        g.classification.kind === pair[0];
    })[0];
    assert.ok(gap, pair[0] + ' gap exists: ' +
      mapped.gaps.map(function (g) { return g.name; }).join(', '));
    var cl = gap.classification;
    assert.ok(cl.property, pair[0] + ' exact property');
    assert.ok(cl.evidence, pair[0] + ' evidence label');
    assert.ok(cl.why_native_cannot, pair[0] + ' why native cannot');
    assert.equal(cl.decision_step, 5);
    assert.ok(cl.native_check &&
      cl.native_check.outcome === 'gap' &&
      cl.native_check.detail,
      pair[0] + ' native-check record behind the gap');
    assert.ok('limitation_reference' in cl);
    assert.equal(cl.target_dependence, 'custom-css');
    assert.ok(cl.css_scope.scoped_with_selector);
    /* Decision record carries the classification too. */
    assert.ok(mapped.decision.gap_classifications.some(
      function (g) { return g.kind === pair[0]; }));
    assert.ok(mapped.decision.unsupported_properties.some(
      function (u) {
        return u.classification &&
          u.classification.kind === pair[0];
      }));
  });
  /* No gap anywhere in the fabricated Blueprints lacks a
   * classification or a native-check record. */
  Object.keys(harness.fabricatedBlueprints()).forEach(
    function (name) {
      var plan = mapper.map(
        clone(harness.fabricatedBlueprints()[name]), pack, kb);
      plan.decisions.forEach(function (d) {
        d.gap_classifications.forEach(function (g) {
          assert.ok(g.native_check && g.native_check.detail,
            name + ' gap native check');
        });
      });
    });
});

/* ---------------- G5: duplicate CSS prevention ---------------- */

test('G5 duplicate native plus gap CSS is caught or documented', function () {
  var fabricated = mapper.duplicateCssCheck(
    [{ property: 'color', control_id: 'title_color' }],
    [{ name: 'Sneaky color', css: 'selector { color: red; }',
       classification: { duplicate_reason: null } }]);
  assert.equal(fabricated.status, 'fail');
  assert.equal(fabricated.duplicates.length, 1);
  assert.ok(/Group L/.test(fabricated.detail));
  var documented = mapper.duplicateCssCheck(
    [{ property: 'font-size',
       control_id: 'typography_font_size' }],
    [{ name: 'clamp() fluid font size',
       css: 'selector { font-size: clamp(1rem, 2vw, 2rem); }',
       classification: { duplicate_reason: 'clamp override' } }]);
  assert.equal(documented.status, 'pass');
  assert.equal(documented.documented.length, 1);
  /* Clean fixture mappings: zero undocumented duplicates. */
  Object.keys(harness.fabricatedBlueprints()).forEach(
    function (name) {
      var plan = mapper.map(
        clone(harness.fabricatedBlueprints()[name]), pack, kb);
      assert.equal(plan.mapping_decisions.duplicate_css_failures,
        0, name);
      plan.decisions.forEach(function (d) {
        assert.equal(d.duplicate_css_check.status, 'pass',
          name + ' ' + d.id);
      });
    });
  /* Clamp case in a real mapping is documented, not a failure. */
  var clamp = mapOne(comp({ type: 'heading', tag: 'h2',
    styles: { 'font-size': '40px' },
    hifi: { matched_rules: [{ selector: 'h2',
      declarations: { 'font-size': 'clamp(24px, 4vw, 40px)' } }] } }));
  assert.equal(clamp.duplicate_css_check.status, 'pass');
  assert.ok(clamp.duplicate_css_check.documented.length >= 1);
});

/* ---------------- H1: record shape design ---------------- */

test('H1 target record shape designed and produced as designed', function () {
  var design = fs.readFileSync(path.join(ROOT, 'schemas',
    'README.md'), 'utf8');
  ['Target environment record (H1)', 'elementor_version',
   'available_widgets', 'experiments', 'enabled_breakpoints',
   'third_party_widgets', 'custom_css', 'theme_builder',
   'user-declared', 'not-detected', 'baseline-assumed'].forEach(
    function (field) {
      assert.ok(design.indexOf(field) !== -1,
        'design names ' + field);
    });
  var record = mapper.targetEnvironmentRecord({}, pack,
    { now: NOW });
  assert.equal(record.status, 'recorded');
  assert.equal(record.source, 'not-declared');
  Object.keys(record.fields).forEach(function (name) {
    var f = record.fields[name];
    assert.equal(f.source, 'not-detected', name);
    assert.equal(f.evidence, 'Not Detected', name);
    assert.equal(f.confidence, 'Not Detected', name);
  });
  assert.equal(record.baseline.baseline_status,
    'unverified-for-target');
  assert.equal(record.baseline.elementor_version, '4.4.3');
  assert.equal(record.fields.elementor_version.value, null,
    'baseline version never copied into target fields');
  var schema = JSON.parse(fs.readFileSync(path.join(ROOT,
    'schemas', 'blueprint.schema.json'), 'utf8'));
  assert.deepEqual(validate(
    schema.properties.elementor_environment, record, schema), []);
  assert.deepEqual(validate(
    schema.properties.elementor_environment,
    { status: 'unverified', kind: 'derived',
      evidence: 'Not Detected', value: null,
      reason: 'placeholder' }, schema), [],
    'placeholder shape still validates');
});

/* ---------------- H2: ask-and-label input ---------------- */

test('H2 valid, invalid and unknown declarations', function () {
  var valid = mapper.parseTargetDeclaration({
    elementor_version: '3.25.1', elementor_pro: 'present',
    elementor_pro_version: '3.25.0',
    enabled_breakpoints: { mobile: 767, tablet: 1024 },
    custom_css: 'available', theme_builder: 'available'
  }, { now: NOW, pack: pack });
  assert.equal(valid.ok, true, valid.errors.join('; '));
  assert.equal(valid.record.source, 'user-declared');
  assert.equal(valid.record.fields.elementor_version.value,
    '3.25.1');
  assert.equal(valid.record.fields.elementor_version.source,
    'user-declared');
  assert.equal(valid.record.fields.elementor_version.evidence,
    'Inferred', 'declared never upgraded to detected/Source');
  assert.equal(valid.record.fields.elementor_version.confidence,
    'Medium');
  assert.equal(valid.record.fields.elementor_version.date, NOW);
  assert.deepEqual(
    valid.record.fields.enabled_breakpoints.value.mobile,
    { enabled: true, value: 767 });
  assert.equal(valid.record.fields.third_party_widgets.value,
    null, 'unasked fields stay unknown');
  var unknown = mapper.parseTargetDeclaration({},
    { now: NOW, pack: pack });
  assert.equal(unknown.ok, true);
  assert.equal(unknown.record.source, 'not-declared');
  var invalid = [
    [{ elementor_version: 'latest' }, /not a parseable version/],
    [{ elementor_pro: 'absent',
       elementor_pro_version: '3.0.0' }, /Pro version/],
    [{ enabled_breakpoints: { mobile: 1024, tablet: 767 } },
      /out of order/],
    [{ enabled_breakpoints: { mobile: 767, tablet: 767 } },
      /out of order/],
    [{ enabled_breakpoints: { phablet: 600 } },
      /unknown breakpoint mode/],
    [{ enabled_breakpoints: { mobile: 50 } }, /200-4000/],
    [{ available_widgets: ['form'],
       unavailable_widgets: ['form'] }, /both available/],
    [{ source: 'detected', elementor_pro: 'present' },
      /cannot claim detected/],
    [{ custom_css: 'maybe' }, /not one of/]
  ];
  invalid.forEach(function (pair) {
    var parsed = mapper.parseTargetDeclaration(pair[0],
      { now: NOW, pack: pack });
    assert.equal(parsed.ok, false, JSON.stringify(pair[0]));
    assert.equal(parsed.record, null,
      'invalid input rejected whole before save');
    assert.ok(pair[1].test(parsed.errors.join(' ')),
      parsed.errors.join('; '));
  });
  /* Inconsistent but possible: kept as declared, with warning. */
  var odd = mapper.parseTargetDeclaration({
    elementor_pro: 'absent', custom_css: 'available'
  }, { now: NOW, pack: pack });
  assert.equal(odd.ok, true);
  assert.ok(odd.record.warnings.some(function (w) {
    return /without Elementor Pro/.test(w);
  }));
});

/* ---------------- H3: persistence and snapshot ---------------- */

test('H3 profile persists locally, clears, snapshots exports', function () {
  var data = {};
  var adapter = {
    get: function (k) { return data[k]; },
    set: function (k, v) { data[k] = v; },
    remove: function (k) { delete data[k]; }
  };
  var store = mapper.createTargetProfileStore(adapter);
  assert.equal(store.load(), null);
  var saved = store.save({ elementor_pro: 'present',
    custom_css: 'available' }, { now: NOW, pack: pack });
  assert.equal(saved.ok, true);
  assert.equal(saved.saved, true);
  var loaded = store.load();
  assert.equal(loaded.fields.elementor_pro.value, 'present');
  assert.equal(loaded.fields.elementor_pro.source,
    'user-declared');
  assert.equal(loaded.declared_at, NOW);
  /* Invalid save rejected, previous profile kept. */
  var bad = store.save({ elementor_version: 'banana' },
    { now: NOW, pack: pack });
  assert.equal(bad.ok, false);
  assert.equal(store.load().fields.elementor_pro.value,
    'present');
  /* Export snapshot: later profile change cannot mutate it. */
  var bp = clone(harness.fabricatedBlueprints().form);
  var plan = mapper.map(bp, pack, kb,
    { targetProfile: loaded, now: NOW });
  assert.equal(bp.elementor_environment.fields.elementor_pro
    .value, 'present');
  store.save({ elementor_pro: 'absent' },
    { now: NOW, pack: pack });
  assert.equal(bp.elementor_environment.fields.elementor_pro
    .value, 'present',
    'old export keeps the snapshot it used');
  assert.equal(plan.target_environment.fields.elementor_pro
    .value, 'present');
  /* Clear removes the profile and says so. */
  var cleared = store.clear();
  assert.equal(cleared.cleared, true);
  assert.equal(cleared.existed, true);
  assert.ok(/cleared/.test(cleared.message));
  assert.equal(store.load(), null);
  assert.equal(data[mapper.TARGET_PROFILE_KEY], undefined);
  var clearedAgain = store.clear();
  assert.equal(clearedAgain.existed, false);
  assert.ok(/No stored target profile/.test(
    clearedAgain.message));
  /* Corrupt stored value loads as no profile, never crashes. */
  data[mapper.TARGET_PROFILE_KEY] = '{not json';
  assert.equal(store.load(), null);
});

/* ---------------- H4: unverified labelling ---------------- */

test('H4 no-target run flags every target-dependent claim', function () {
  var bp = clone(harness.fabricatedBlueprints().form);
  bp.header = clone(harness.fabricatedBlueprints().nav.header);
  var md = prompt.generate(clone(bp), pack);
  assert.ok(/Target environment: not declared and not detected/
    .test(md));
  assert.ok(/not a live inspection of the destination site/
    .test(md));
  /* Every Pro widget block carries the flag. */
  var plan = mapper.map(clone(bp), pack, kb);
  var proDecisions = plan.decisions.filter(function (d) {
    return d.chosen.tier === 'pro';
  });
  assert.ok(proDecisions.length >= 1, 'form/nav are Pro');
  proDecisions.forEach(function (d) {
    assert.equal(d.target_availability.status,
      'unverified-for-target', d.id);
  });
  assert.ok(/Target flag: this is an Elementor Pro widget/.test(md));
  assert.ok(/availability on the target is unverified/.test(md));
  /* Theme Builder instruction flagged. */
  assert.ok(/Theme Builder availability is unverified/.test(md));
  /* Breakpoint baseline flagged (Phase 2 wording kept). */
  assert.ok(/baseline Elementor device model \(unverified/.test(md) ||
    /unverified for the target/.test(md));
  /* Custom CSS blocks flagged: fabricated gap case. */
  var gapBp = clone(harness.fabricatedBlueprints().hero);
  gapBp.pages[0].sections[0].root.children[0].styles = {
    color: 'rgba(0, 0, 0, 0)',
    'background-image': 'linear-gradient(90deg, red, blue)' };
  var gapMd = prompt.generate(gapBp, pack);
  var cssBlocks = gapMd.split('Custom CSS gap:').slice(1);
  assert.ok(cssBlocks.length >= 1);
  cssBlocks.forEach(function (block) {
    assert.ok(/Custom CSS availability is unverified/.test(
      block.split('\n')[0]), block.split('\n')[0]);
  });
  /* Motion Effects flagged. */
  var motion = mapOne(comp({ type: 'heading', tag: 'h2',
    styles: { position: 'sticky', top: '0px' } }));
  assert.equal(motion.decision.target_availability.status,
    'unverified-for-target');
  assert.ok(motion.decision.target_availability.unknown_support
    .some(function (s) { return /Motion/.test(s); }));
  /* Declared target: flags say declared, never detected. */
  var declaredMd = prompt.generate(clone(bp), pack, { target: {
    elementor_version: '4.4.3', elementor_pro: 'present',
    elementor_pro_version: '4.4.2', custom_css: 'available',
    theme_builder: 'available',
    enabled_breakpoints: { mobile: 767, tablet: 1024 },
    source: 'user-declared' }, now: NOW });
  assert.ok(/Target environment \(user-declared, not detected\)/
    .test(declaredMd));
  assert.ok(!/availability on the target is unverified/
    .test(declaredMd));
  assert.ok(/Declared target breakpoints/.test(declaredMd));
});

/* ---------------- H5: baseline-versus-target drift ---------------- */

test('H5 older, newer and no-Pro targets produce drift records', function () {
  function recordFor(input) {
    return mapper.parseTargetDeclaration(input,
      { now: NOW, pack: pack }).record;
  }
  var older = recordFor({ elementor_version: '3.20.0',
    elementor_pro: 'present', elementor_pro_version: '3.20.0' });
  assert.ok(older.drift.records.some(function (r) {
    return r.kind === 'elementor-version' &&
      /older/.test(r.detail);
  }));
  assert.ok(older.warnings.some(function (w) {
    return /older than the Knowledge Pack baseline/.test(w);
  }));
  var newer = recordFor({ elementor_version: '4.9.0',
    elementor_pro: 'present', elementor_pro_version: '4.9.0' });
  assert.ok(newer.drift.records.some(function (r) {
    return /newer/.test(r.detail);
  }));
  var noPro = recordFor({ elementor_pro: 'absent',
    custom_css: 'unavailable', theme_builder: 'unavailable',
    unavailable_widgets: ['form', 'nav-menu'],
    enabled_breakpoints: { mobile: 600, tablet: 1024,
      laptop: 1366 } });
  var kinds = noPro.drift.records.map(function (r) {
    return r.kind;
  });
  ['elementor-pro-absent', 'widget-declared-unavailable',
   'breakpoint-enablement', 'breakpoint-value',
   'custom-css-unavailable', 'theme-builder-unavailable']
    .forEach(function (kind) {
      assert.ok(kinds.indexOf(kind) !== -1,
        kind + ' in ' + kinds.join(', '));
    });
  assert.ok(noPro.warnings.length >= 4);
  /* Confidence effects through E5: declared support can reach
   * High; known-absent support drops to Low; unverified caps
   * at Medium. */
  var formComp = function () {
    return comp({ type: 'form', tag: 'form', text: '',
      form: { fields: [{ type: 'email', name: 'e',
        label: 'Email' }], submit_text: 'Send' } });
  };
  assert.equal(mapOne(formComp()).decision.confidence, 'Medium');
  assert.equal(mapOne(formComp(), { target: {
    elementor_pro: 'present', source: 'user-declared' } })
    .decision.confidence, 'High');
  var navAbsent = mapOne(comp({ type: 'nav', tag: 'nav',
    text: 'Home', children: [] }),
    { target: { elementor_pro: 'absent',
      source: 'user-declared' } });
  assert.equal(navAbsent.decision.target_availability.status,
    'known-absent');
  assert.equal(navAbsent.decision.confidence, 'Low');
  /* Baseline data never adjusted by drift. */
  assert.equal(noPro.baseline.elementor_pro_version, '4.4.2');
  assert.equal(noPro.baseline.enabled_breakpoints.mobile.value,
    767);
  /* Storage validation rejects declared-as-detected claims. */
  var sandbox = { console: console, process: process,
    module: { exports: {} },
    chrome: {
      runtime: { onInstalled: { addListener: function () {} },
        onMessage: { addListener: function () {} },
        lastError: null, getURL: function (p) { return p; } },
      storage: { local: { set: function (d, cb) { if (cb) cb(); },
        get: function (k, cb) { if (cb) cb({}); return Promise.resolve({}); } } },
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
  var validateBlueprint = sandbox.module.exports.validateBlueprint;
  var goodBp = clone(harness.fabricatedBlueprints().hero);
  goodBp.viewports = [];
  goodBp.assets = [];
  mapper.map(goodBp, pack, kb, { target: {
    elementor_pro: 'present', source: 'user-declared' },
    now: NOW });
  assert.equal(validateBlueprint(goodBp).ok, true,
    validateBlueprint(goodBp).errors.join('; '));
  var badBp = clone(goodBp);
  badBp.elementor_environment.fields.elementor_pro.evidence =
    'Source';
  assert.equal(validateBlueprint(badBp).ok, false,
    'declared claiming Source evidence rejected on store');
});

'use strict';
/* Phase 3 Groups K-L: addon recommendation rules (K1-K5, v4 8.4
 * step 4, 8.5, 8.6, owner D5) and Elementor mapping QA (L1-L4,
 * G11 remainder, v4 24.3). Fabricated components and local
 * fixtures only (LV, not CV). No client site, no network. */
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
var captureQa = require(path.join(ROOT, 'extension',
  'capture-qa.js'));
var validate = require('./schema-validator').validate;
var pack = harness.loadRuntimePack();
var kb = global.PF_KNOWLEDGE;
var NOW = '2026-12-10T12:00:00.000Z';
var PRESENT = { target: { elementor_pro: 'present',
  source: 'user-declared' }, now: NOW };
var ABSENT = { target: { elementor_pro: 'absent',
  source: 'user-declared' }, now: NOW };
var BRANDS = ['ElementsKit', 'Essential Addons', 'Fluent Forms',
  'Gravity Forms'];

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function comp(overrides) {
  return harness.fabricatedComponent(overrides);
}
function mapOne(c, options) {
  return mapper.mapElement(c, 0, pack, kb, [], options || {});
}
function megaComp() {
  return comp({ id: 'cmp-mega', type: 'mega-menu', tag: 'nav',
    text: 'Home Products',
    interaction: { kind: 'mega-menu', evidence: 'Inferred' },
    children: [] });
}
function formComp(conditional) {
  var field = { type: 'text', name: 'name', label: 'Name' };
  if (conditional) field.conditional = true;
  return comp({ id: 'cmp-form-k', type: 'form', tag: 'form',
    text: '', form: { fields: [field], submit_text: 'Send' },
    children: [] });
}
function sliderComp() {
  return comp({ id: 'cmp-slider-k', type: 'slider', tag: 'div',
    text: '', interaction: { kind: 'carousel',
      evidence: 'Inferred' },
    children: [
      comp({ id: 'cmp-slide-1', type: 'generic', tag: 'div',
        text: '', children: [comp({ type: 'heading', tag: 'h3',
          text: 'Slide 1' })] }),
      comp({ id: 'cmp-slide-2', type: 'generic', tag: 'div',
        text: '', children: [comp({ type: 'heading', tag: 'h3',
          text: 'Slide 2' })] })] });
}
function blueprintWithChildren(children, extra) {
  var bp = clone(harness.fabricatedBlueprints().hero);
  bp.pages[0].sections = [{ id: 'sec-k', type: 'section',
    confidence: 0.9, root: comp({ id: 'cmp-root-k',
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
function mappingChecks(bp) {
  return bp.capture_qa.checks.filter(function (c) {
    return c.group === 'mapping';
  });
}
function checkById(checks, id) {
  return checks.filter(function (c) { return c.id === id; })[0];
}

/* ---------------- K1: justification requirement ---------------- */

test('K1 unjustified recommendation is rejected, justified ' +
  'carries every field', function () {
  var justified = mapOne(megaComp()).decision.addon_justification;
  assert.ok(justified);
  ['reference', 'catalogue_id', 'capability_gap',
   'feature_needed', 'category', 'trigger_evidence',
   'native_checks_failed', 'dependency_cost', 'fallback',
   'no_addon_fallback', 'evidence', 'confidence', 'source',
   'pack_consistency'].forEach(function (field) {
    assert.ok(justified[field] !== undefined &&
      justified[field] !== null && justified[field] !== '',
      'field ' + field);
  });
  assert.equal(justified.assumed_installed, false);
  assert.equal(mapper.validateAddonJustification(justified).ok,
    true);
  /* No failed native check: rejected, and the builder emits
   * nothing instead of an unjustified record. */
  var noNative = clone(justified);
  noNative.native_checks_failed = [];
  assert.equal(mapper.validateAddonJustification(noNative).ok,
    false);
  assert.equal(mapper.buildAddonJustification('mega-menu-panel',
    { capability_gap: 'gap', feature_needed: 'panels',
      trigger_evidence: justified.trigger_evidence,
      native_checks_failed: [] }), null);
  /* No trigger evidence, unknown catalogue entry, assumed
   * installed, unverified-brand claim: all rejected. */
  var noTrigger = clone(justified);
  noTrigger.trigger_evidence = [];
  assert.equal(mapper.validateAddonJustification(noTrigger).ok,
    false);
  var unknown = clone(justified);
  unknown.catalogue_id = 'invented-addon';
  assert.equal(mapper.validateAddonJustification(unknown).ok,
    false);
  var assumed = clone(justified);
  assumed.assumed_installed = true;
  assert.equal(mapper.validateAddonJustification(assumed).ok,
    false);
  var brandClaim = clone(justified);
  brandClaim.examples = [{ name: 'ElementsKit',
    role: 'recommended', verified: true }];
  assert.equal(mapper.validateAddonJustification(brandClaim).ok,
    false);
  var inventedBrand = clone(justified);
  inventedBrand.examples = [{ name: 'InventedPack',
    role: 'example-only', verified: false }];
  assert.equal(
    mapper.validateAddonJustification(inventedBrand).ok, false);
  /* Step 4 is a gap exactly when a justified record exists. */
  var megaDecision = mapOne(megaComp()).decision;
  assert.equal(megaDecision.checks[3].outcome, 'gap');
  var headingDecision = mapOne(comp({ type: 'heading',
    tag: 'h2', text: 'Plain' })).decision;
  assert.equal(headingDecision.addon_justification, null);
  assert.equal(headingDecision.checks[3].outcome, 'pass');
});

/* ---------------- K2: catalogue ---------------- */

test('K2 catalogue is minimal, evidence-based, category first',
  function () {
    var ids = mapper.ADDON_CATALOGUE.map(function (e) {
      return e.id;
    });
    assert.deepEqual(ids, ['mega-menu-panel',
      'conditional-form-logic', 'form-without-pro',
      'search-without-pro', 'login-without-pro',
      'slider-beyond-native', 'absence-widget']);
    mapper.ADDON_CATALOGUE.forEach(function (entry) {
      assert.ok(entry.trigger_evidence_required, entry.id);
      assert.ok(entry.native_failure_required, entry.id);
      assert.ok(entry.category, entry.id);
      assert.ok(entry.dependency_cost, entry.id);
      assert.ok(entry.fallback, entry.id);
      assert.ok(entry.pack_family, entry.id);
      /* Category first: the category text names no brand. */
      BRANDS.forEach(function (brand) {
        assert.equal(entry.category.indexOf(brand), -1,
          entry.id + ' category names no brand');
      });
      /* No pricing, install or compatibility claim anywhere. */
      var text = JSON.stringify(entry);
      assert.ok(!/\$\d|per year|install .* from|compatible with/i
        .test(text), entry.id + ' no invented commercial claim');
    });
    /* Only the two pre-existing example sets name brands. */
    assert.deepEqual(mapper.addonCatalogueEntry(
      'mega-menu-panel').examples,
      ['ElementsKit', 'Essential Addons']);
    assert.deepEqual(mapper.addonCatalogueEntry(
      'conditional-form-logic').examples,
      ['Fluent Forms', 'Gravity Forms']);
    ['search-without-pro', 'login-without-pro',
     'slider-beyond-native', 'absence-widget']
      .forEach(function (id) {
        assert.deepEqual(
          mapper.addonCatalogueEntry(id).examples, [], id);
      });
    /* Every catalogue situation fires only with its trigger. */
    assert.equal(mapOne(formComp(true), PRESENT).decision
      .addon_justification.catalogue_id,
      'conditional-form-logic');
    assert.equal(mapOne(formComp(false), ABSENT).decision
      .addon_justification.catalogue_id, 'form-without-pro');
    assert.equal(mapOne(sliderComp(), ABSENT).decision
      .addon_justification.catalogue_id, 'slider-beyond-native');
    assert.equal(mapOne(sliderComp(), PRESENT).decision
      .addon_justification, null,
      'native slider present: no addon by default');
    assert.equal(mapOne(comp({ type: 'product-listing',
      tag: 'section', text: '', children: [] })).decision
      .addon_justification.catalogue_id, 'absence-widget');
  });

test('K2 old regex form note no longer fires without captured ' +
  'conditional evidence', function () {
  var plain = mapOne(formComp(false), PRESENT);
  assert.equal(plain.decision.addon_justification, null);
  assert.ok(!plain.notes.some(function (n) {
    return /Plugin recommendation|conditional/i.test(n);
  }), 'no conditional note from limitation text alone');
  var mapperSource = fs.readFileSync(path.join(ROOT,
    'extension', 'mapper.js'), 'utf8');
  assert.equal(mapperSource.indexOf(
    'Plugin recommendation: if the rebuilt form needs'), -1,
    'hard-coded regex note removed from mapper');
  var conditional = mapOne(formComp(true), PRESENT);
  assert.ok(conditional.notes.some(function (n) {
    return /Conditional field logic was captured/.test(n);
  }));
  assert.ok(!conditional.notes.some(function (n) {
    return BRANDS.some(function (b) {
      return n.indexOf(b) !== -1;
    });
  }), 'note itself names no brand; examples live on the record');
});

/* ---------------- K3: one-addon-pack consistency ---------------- */

test('K3 mega plus conditional form: justified two slots, ' +
  'never two silent packs', function () {
  var bp = blueprintWithChildren([megaComp(), formComp(true)]);
  var plan = mapper.map(bp, pack, kb, PRESENT);
  var summary = plan.addon_summary;
  assert.equal(summary.recommendation_count, 2);
  assert.equal(summary.dependency_count, 2);
  assert.equal(summary.one_pack_consistent, false);
  assert.equal(summary.native_coverage_sufficient, false);
  var slots = summary.pack_slots.map(function (s) {
    return s.slot;
  });
  assert.deepEqual(slots, ['primary-addon-pack',
    'dedicated-form-plugin']);
  assert.ok(summary.pack_slots[1].reason &&
    /no single pack is verified/.test(
      summary.pack_slots[1].reason));
  var justified = plan.decisions.filter(function (d) {
    return d.addon_justification;
  });
  assert.equal(justified.length, 2);
  justified.forEach(function (d) {
    var pc = d.addon_justification.pack_consistency;
    if (pc.consistency ===
        'justified-additional-dependency') {
      assert.ok(pc.second_pack_reason, d.id + ' reason recorded');
    }
    assert.deepEqual(
      d.dependency_record.pack_consistency, pc,
      d.id + ' dependency record mirrors consistency');
  });
  assert.deepEqual(bp.mapping_decisions.addon_summary, summary);
  /* Mega plus slider share the one primary pack slot. */
  var bp2 = blueprintWithChildren([megaComp(), sliderComp()]);
  var plan2 = mapper.map(bp2, pack, kb, ABSENT);
  assert.equal(plan2.addon_summary.recommendation_count, 2);
  assert.equal(plan2.addon_summary.dependency_count, 1);
  assert.equal(plan2.addon_summary.one_pack_consistent, true);
  assert.equal(plan2.addon_summary.pack_slots[0].slot,
    'primary-addon-pack');
  assert.deepEqual(
    plan2.addon_summary.pack_slots[0].catalogue_ids.sort(),
    ['mega-menu-panel', 'slider-beyond-native']);
});

/* ---------------- K4: no default recommendations ---------------- */

test('K4 clean page: zero recommendations, native coverage ' +
  'sufficient, no brand names', function () {
  var bp = blueprintWithChildren([
    comp({ id: 'cmp-h-k', type: 'heading', tag: 'h2',
      text: 'Clean heading' }),
    comp({ id: 'cmp-p-k', type: 'text', tag: 'p',
      text: 'Clean paragraph.' }),
    comp({ id: 'cmp-b-k', type: 'button', tag: 'a',
      text: 'Go', href: 'https://example.invalid' })]);
  var md = prompt.generate(bp, pack, {});
  assert.equal(bp.mapping_decisions.addon_summary
    .recommendation_count, 0);
  assert.equal(bp.mapping_decisions.addon_summary
    .native_coverage_sufficient, true);
  assert.ok(/Addon dependencies: none/.test(md));
  assert.ok(/Native coverage was sufficient/.test(md));
  BRANDS.forEach(function (brand) {
    assert.equal(md.indexOf(brand), -1,
      'no ' + brand + ' outside a justified block');
  });
  assert.ok(!/Addon recommendation \(justified/.test(md));
  /* A plain form page is also clean of addon marketing. */
  var formBp = clone(harness.fabricatedBlueprints().form);
  var formMd = prompt.generate(formBp, pack, PRESENT);
  BRANDS.forEach(function (brand) {
    assert.equal(formMd.indexOf(brand), -1, brand);
  });
  assert.ok(/Native coverage was sufficient/.test(formMd));
});

/* ---------------- K5: prompt surfacing ---------------- */

test('K5 justified recommendations in block and summary, ' +
  'traced to K1 records, no em/en dashes', function () {
  var bp = blueprintWithChildren([megaComp(), formComp(true)]);
  var md = prompt.generate(bp, pack, PRESENT);
  assert.ok(md.indexOf('Addon recommendation (justified, ' +
    'catalogue mega-menu-panel): a mega-menu addon pack ' +
    'category') !== -1);
  assert.ok(md.indexOf('Addon recommendation (justified, ' +
    'catalogue conditional-form-logic): a dedicated form ' +
    'plugin category') !== -1);
  assert.ok(md.indexOf('Examples of the category only ' +
    '(not verified compatibility') !== -1);
  assert.ok(/Addon dependency summary: 2 justified/.test(md));
  assert.ok(/mega-menu-panel \(dec-cmp-mega\)/.test(md));
  assert.ok(/conditional-form-logic \(dec-cmp-form-k\)/
    .test(md));
  assert.ok(/no-addon fallback:/i.test(md));
  assert.equal(md.indexOf('—'), -1, 'no em dash');
  assert.equal(md.indexOf('–'), -1, 'no en dash');
  /* Summary text traces to the records, not canned copy. */
  bp.mapping_decisions.decisions.forEach(function (d) {
    if (!d.addon_justification) return;
    assert.ok(md.indexOf(d.addon_justification
      .feature_needed) !== -1, d.id + ' feature in prompt');
    assert.ok(md.indexOf(d.addon_justification
      .capability_gap) !== -1, d.id + ' gap in prompt');
  });
});

/* ---------------- L1: mapping QA checks ---------------- */

test('L1 clean mapping passes; family shape is pass/fail/na',
  function () {
    var bp = blueprintWithChildren([
      comp({ id: 'cmp-h-l', type: 'heading', tag: 'h2',
        text: 'Clean' }),
      comp({ id: 'cmp-img-l', type: 'image', tag: 'img',
        text: '', src: 'https://example.invalid/a.jpg',
        alt: 'A' })]);
    mapper.map(bp, pack, kb, {});
    var checks = mappingChecks(bp);
    assert.deepEqual(checks.map(function (c) { return c.id; }),
      mapper.MAPPING_QA_IDS);
    checks.forEach(function (c) {
      assert.ok(['pass', 'fail', 'not-applicable']
        .indexOf(c.status) !== -1, c.id);
      assert.ok(c.detail, c.id + ' detail');
      assert.notEqual(c.status, 'fail',
        c.id + ': ' + c.detail);
    });
    assert.equal(bp.capture_qa.mapping_counts.fail, 0);
    /* No mapping run: not-applicable, never a soft pass. */
    var unmapped = blueprintWithChildren([]);
    var na = mapper.mappingQaChecks(unmapped, pack, null);
    assert.ok(na.every(function (c) {
      return c.status === 'not-applicable';
    }));
  });

test('L1 each check trips on its corrupted counterpart',
  function () {
    function corrupted(mutate) {
      var bp = blueprintWithChildren([megaComp(),
        comp({ id: 'cmp-h-l2', type: 'heading', tag: 'h2',
          text: 'Heading',
          styles: { color: 'rgb(1, 2, 3)',
            'font-size': '30px',
            'clip-path': 'circle(50%)' } })]);
      var plan = mapper.map(bp, pack, kb, {});
      var copy = clone(bp);
      var decisions = copy.mapping_decisions.decisions;
      mutate(decisions, copy, plan);
      return mapper.mappingQaChecks(copy, pack, null);
    }
    function trips(id, mutate) {
      var checks = corrupted(mutate);
      assert.equal(checkById(checks, id).status, 'fail',
        id + ' should fail: ' +
        checkById(checks, id).detail);
    }
    trips('mapping-widget-exists-in-pack', function (d) {
      d[1].chosen.widget = 'invented-widget';
    });
    trips('mapping-no-blacklisted-or-shared', function (d) {
      d[1].chosen.widget = 'html';
    });
    trips('mapping-no-blacklisted-or-shared', function (d) {
      d[1].chosen.widget = 'common';
    });
    trips('mapping-no-blacklisted-or-shared', function (d) {
      d[1].chosen.widget = 'e-heading';
    });
    trips('mapping-target-availability', function (d) {
      d[1].target_availability = { status: 'verified' };
    });
    trips('mapping-target-availability', function (d) {
      d[1].availability_gate = {
        outcome: 'proceed-unverified-with-fallback',
        fallback: null };
    });
    trips('mapping-native-preferred-over-css', function (d) {
      d[1].duplicate_css_check = { status: 'fail',
        duplicates: [{ property: 'color' }], documented: [] };
    });
    trips('mapping-native-preferred-over-css', function (d) {
      d[1].gap_classifications = [{ kind: 'clip-path',
        property: 'clip-path', why_native_cannot: '',
        native_check: null }];
    });
    trips('mapping-css-selector-scope', function (d) {
      d[1].gap_classifications = [{ kind: 'clip-path',
        property: 'clip-path', why_native_cannot: 'x',
        native_check: { outcome: 'gap', detail: 'x' },
        css_scope: { scoped_with_selector: false,
          target: '.some-class', selector_flavour: 'wrapper' } }];
    });
    trips('mapping-content-editable', function (d) {
      d[1].gap_classifications = [{ kind: 'pseudo-decoration',
        property: 'content', value: '"Buy now"',
        why_native_cannot: 'x',
        native_check: { outcome: 'gap', detail: 'x' },
        css_scope: { scoped_with_selector: true,
          target: 'selector::before',
          selector_flavour: 'wrapper' } }];
    });
    trips('mapping-addon-justified', function (d) {
      var mega = d.filter(function (x) {
        return x.addon_justification;
      })[0];
      mega.addon_justification.native_checks_failed = [];
    });
    trips('mapping-addon-pack-consistency', function (d) {
      var mega = d.filter(function (x) {
        return x.addon_justification;
      })[0];
      var second = clone(mega);
      second.id = 'dec-second-pack';
      second.addon_justification.pack_consistency
        .recommended_pack_slot = 'second-addon-pack';
      d.push(second);
    });
    trips('mapping-capability-claims-traceable', function (d) {
      d[1].capability_claims = [{ claim: 'Magic control.',
        reference: { kind: 'control', widget: 'heading',
          control_id: 'magic_control' }, evidence: 'Source' }];
    });
    trips('mapping-confidence-within-cap', function (d) {
      d[1].confidence = 'High';
      d[1].confidence_inputs = {
        profile_coverage: 'full', traceability: 'traced',
        target_availability: 'unverified',
        classification: 'Medium', conflict: false };
    });
  });

test('L1 checks refresh when target facts change', function () {
  var bp = blueprintWithChildren([formComp(false)]);
  mapper.map(bp, pack, kb, PRESENT);
  assert.equal(bp.capture_qa.mapping_counts.fail, 0);
  assert.equal(bp.mapping_decisions.addon_summary
    .recommendation_count, 0);
  /* Same Blueprint, Pro now declared absent: decisions, addon
   * summary and mapping QA all refresh, nothing stale. */
  mapper.map(bp, pack, kb, ABSENT);
  assert.equal(bp.mapping_decisions.addon_summary
    .recommendation_count, 1);
  assert.equal(bp.capture_qa.mapping_counts.fail, 0);
  assert.equal(checkById(mappingChecks(bp),
    'mapping-addon-justified').status, 'pass');
  assert.equal(mappingChecks(bp).length,
    mapper.MAPPING_QA_IDS.length,
    'refresh replaces, never duplicates, mapping checks');
});

/* ---------------- L2: failures mirrored ---------------- */

test('L2 failures in limitations, confidence summary and ' +
  'prompt counts; fixing prunes stale mirrors', function () {
  var bp = blueprintWithChildren([
    comp({ id: 'cmp-h-l3', type: 'heading', tag: 'h2',
      text: 'Heading' })]);
  var plan = mapper.map(bp, pack, kb, {});
  /* Corrupt a decision, then re-apply mapping QA. */
  plan.decisions[1].chosen.widget = 'html';
  mapper.applyMappingQa(bp, pack, plan);
  assert.ok(bp.limitations.some(function (line) {
    return line.indexOf('Mapping QA: ' +
      'mapping-no-blacklisted-or-shared failed') === 0;
  }), 'limitation mirror');
  assert.ok(bp.confidence_summary.not_detected.some(
    function (rec) {
      return rec.kind === 'mapping-qa' &&
        rec.examples[0].check_id ===
          'mapping-no-blacklisted-or-shared';
    }), 'confidence summary mirror');
  /* Prompt limitations part: render with the corrupted
   * Blueprint state (a fresh generate would re-map and prune
   * the stale failure, which is asserted below). */
  var realMap = mapper.map;
  mapper.map = function (blueprint) {
    return { header: null, sections: [], footer: null,
      forms: [], limitations: [], decisions: [],
      addon_summary: { recommendation_count: 0,
        dependency_count: 0, pack_slots: [],
        one_pack_consistent: true,
        native_coverage_sufficient: true, detail: 'none' },
      mapping_decisions: {} };
  };
  var md;
  try {
    md = prompt.generate(clone(bp), pack, {});
  } finally {
    mapper.map = realMap;
  }
  assert.ok(/Mapping QA self-checks: [0-9]+ pass, [0-9]+ fail/.test(md), 'prompt counts visible');
  assert.ok(/Mapping QA: mapping-/.test(md),
    'prompt limitations keep the failure visible');
  /* Capture QA refresh preserves mapping checks and mirrors. */
  captureQa.applyCaptureQa(bp);
  assert.ok(mappingChecks(bp).some(function (c) {
    return c.status === 'fail';
  }), 'capture refresh preserves mapping failures');
  assert.ok(bp.limitations.some(function (line) {
    return line.indexOf('Mapping QA:') === 0;
  }));
  /* Fix the input and re-run: stale mirrors are pruned. */
  plan.decisions[1].chosen.widget = 'heading';
  mapper.applyMappingQa(bp, pack, plan);
  assert.equal(bp.capture_qa.mapping_counts.fail, 0);
  assert.ok(!bp.limitations.some(function (line) {
    return line.indexOf('Mapping QA:') === 0;
  }), 'stale limitation mirror pruned');
  assert.ok(!bp.confidence_summary.not_detected.some(
    function (rec) { return rec.kind === 'mapping-qa'; }),
    'stale confidence mirror pruned');
});

/* ---------------- L3: decision regression corpus ---------------- */

test('L3 corpus green; deliberate change trips it', function () {
  var corpus = JSON.parse(fs.readFileSync(path.join(__dirname,
    'decision-regression-corpus.json'), 'utf8'));
  assert.equal(corpus.pack_version,
    pack.identity.pack_version);
  assert.ok(corpus.cases.length >= 25,
    'corpus covers 8.6 rows, partial, absence, gating, ' +
    'low-confidence');
  function build(o) {
    var c = comp(clone(o));
    if (o.children) c.children = o.children.map(build);
    return c;
  }
  function runCase(testCase) {
    var usePack = pack;
    if (testCase.pack_simulation &&
        testCase.pack_simulation.indexOf('partial:') === 0) {
      usePack = harness.packWithPartialWidget(pack,
        testCase.pack_simulation.slice('partial:'.length));
    }
    var mapped = mapper.mapElement(build(testCase.component),
      0, usePack, kb, [],
      testCase.target ? { target: testCase.target, now: NOW }
        : {});
    var d = mapped.decision;
    return { widget_key: mapped.widgetKey,
      chosen_kind: d.chosen.kind,
      chosen_widget: d.chosen.widget,
      pattern: d.chosen.pattern,
      confidence: d.confidence,
      addon_catalogue_id: d.addon_justification
        ? d.addon_justification.catalogue_id : null,
      gate_outcome: d.availability_gate
        ? d.availability_gate.outcome : null,
      target_status: d.target_availability.status };
  }
  corpus.cases.forEach(function (testCase) {
    assert.ok(testCase.reason, testCase.name + ' reason');
    assert.deepEqual(runCase(testCase), testCase.expected,
      testCase.name + ' decision changed; update the corpus ' +
      'expectation on purpose with the reason recorded');
  });
  /* A deliberate engine-output change in a temp copy trips. */
  var tampered = clone(corpus.cases[2]);
  tampered.expected.chosen_widget = 'text-editor';
  assert.notDeepEqual(runCase(tampered), tampered.expected);
});

/* ---------------- L4: schema validation ---------------- */

test('L4 schema: valid, placeholder and malformed shapes',
  function () {
    var schema = JSON.parse(fs.readFileSync(path.join(ROOT,
      'schemas', 'blueprint.schema.json'), 'utf8'));
    var bp = blueprintWithChildren([megaComp(),
      formComp(true)]);
    prompt.generate(bp, pack, PRESENT);
    assert.deepEqual(validate(
      schema.properties.mapping_decisions,
      bp.mapping_decisions, schema), []);
    assert.deepEqual(validate(
      schema.properties.elementor_environment,
      bp.elementor_environment, schema), []);
    assert.deepEqual(validate(schema.properties.capture_qa,
      bp.capture_qa, schema), []);
    /* Placeholders still validate. */
    var placeholder = { status: 'not-yet-produced',
      kind: 'derived', evidence: 'Not Detected', value: null,
      reason: 'not produced yet' };
    assert.deepEqual(validate(
      schema.properties.mapping_decisions, placeholder,
      schema), []);
    /* Malformed: decision without pack version. */
    var noPack = clone(bp.mapping_decisions);
    delete noPack.decisions[1].pack_version;
    assert.ok(validate(schema.properties.mapping_decisions,
      noPack, schema).length > 0);
    var nullPack = clone(bp.mapping_decisions);
    nullPack.pack_version = null;
    assert.ok(validate(schema.properties.mapping_decisions,
      nullPack, schema).length > 0);
    /* Malformed: availability claimed without source. */
    var noSource = clone(bp.mapping_decisions);
    delete noSource.decisions[1].target_availability.source;
    assert.ok(validate(schema.properties.mapping_decisions,
      noSource, schema).length > 0);
    /* Malformed: addon without justification fields. */
    var unjustified = clone(bp.mapping_decisions);
    var mega = unjustified.decisions.filter(function (d) {
      return d.addon_justification;
    })[0];
    mega.addon_justification.native_checks_failed = [];
    assert.ok(validate(schema.properties.mapping_decisions,
      unjustified, schema).length > 0);
    var assumed = clone(bp.mapping_decisions);
    assumed.decisions.filter(function (d) {
      return d.addon_justification;
    })[0].addon_justification.assumed_installed = true;
    assert.ok(validate(schema.properties.mapping_decisions,
      assumed, schema).length > 0);
  });

test('L4 service-worker store validator rejects malformed ' +
  'K/L records, keeps placeholder', function () {
  var code = fs.readFileSync(path.join(ROOT, 'extension',
    'background', 'service-worker.js'), 'utf8');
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
  vm.runInContext(code, sandbox,
    { filename: 'service-worker.js' });
  var validateBlueprint = sandbox.module.exports
    .validateBlueprint;
  assert.equal(typeof validateBlueprint, 'function',
    'validator exposed for tests');
  var bp = blueprintWithChildren([megaComp()]);
  bp.viewports = [];
  bp.assets = [];
  prompt.generate(bp, pack, {});
  var okResult = validateBlueprint(clone(bp));
  assert.equal(okResult.ok, true, okResult.errors.join('; '));
  var badAddon = clone(bp);
  badAddon.mapping_decisions.decisions.filter(function (d) {
    return d.addon_justification;
  })[0].addon_justification.trigger_evidence = [];
  assert.equal(validateBlueprint(badAddon).ok, false);
  var badPack = clone(bp);
  badPack.mapping_decisions.decisions[0].pack_version = null;
  assert.equal(validateBlueprint(badPack).ok, false);
  var badAvail = clone(bp);
  delete badAvail.mapping_decisions.decisions[0]
    .target_availability.source;
  assert.equal(validateBlueprint(badAvail).ok, false);
});

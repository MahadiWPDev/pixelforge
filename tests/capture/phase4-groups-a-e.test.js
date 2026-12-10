'use strict';
/* Phase 4 Groups A-E: CSS translation test foundation, translation
 * record and Blueprint field, authored/computed pairing, unsafe-rule
 * filtering, selector rewriting and step-11 validation. Fabricated
 * components and corpus entries only (LV, not CV). Owner decisions
 * applied: D1 drop-and-record, D2 unknown-origin URL kept labelled,
 * D5 importance stripped unless pairing-justified. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var harness = require('./knowledge-harness');
var cssHarness = require('./css-translation-harness');
var ROOT = harness.ROOT;
var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
global.PixelForgeMapper = mapper;
global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
var prompt = require(path.join(ROOT, 'extension',
  'prompt-generator.js'));
var ct = require(path.join(ROOT, 'extension', 'css-translation.js'));
var pack = harness.loadRuntimePack();
var kb = global.PF_KNOWLEDGE;
var validate = require('./schema-validator').validate;
var schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas',
  'blueprint.schema.json'), 'utf8'));

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function runCases(customCss) {
  return cssHarness.runComponentCases(mapper, pack, kb, customCss);
}
function caseByName(results, name) {
  return results.filter(function (r) { return r.name === name; })[0];
}

function fabricatedBlueprint(sections) {
  return {
    schema_version: '1.0',
    capture_id: 'pf-fabricated-phase4',
    source: { url: 'https://example.invalid/fabricated',
      title: 'Fabricated' },
    header: null, footer: null,
    pages: [{ source_path: '/', sections: sections }],
    viewports: [], assets: [],
    design_tokens: { colors: [], typography: [], spacing: [] },
    fonts: { families: [] },
    elementor_environment: { status: 'unverified', kind: 'derived',
      evidence: 'Not Detected', value: null,
      reason: 'Fabricated: target not detected.' },
    elementor_knowledge_version: { status: 'unverified',
      kind: 'derived', evidence: 'Not Detected', value: null,
      reason: 'Fabricated: knowledge version not recorded yet.' },
    limitations: []
  };
}

function blueprintWithGapCase(name, customCss) {
  var testCase = cssHarness.componentCases().filter(function (c) {
    return c.name === name;
  })[0];
  var bp = fabricatedBlueprint([{
    id: 'sec-fab', type: 'hero', suggested_name: 'Hero',
    root: harness.fabricatedComponent({
      id: 'cmp-root-' + name, type: 'hero', tag: 'section', text: '',
      styles: { display: 'flex', 'flex-direction': 'column',
        padding: '64px 24px' },
      children: [clone(testCase.component)]
    }),
    confidence: 0.9, confidence_level: 'Medium'
  }]);
  bp.css_translations = { status: 'not-yet-produced',
    kind: 'derived', evidence: 'Not Detected', value: null,
    reason: 'Derived in Phase 4.' };
  var options = cssHarness.targetOptions(customCss || 'unknown');
  var plan = mapper.map(bp, pack, kb, options);
  return { bp: bp, plan: plan };
}

/* ---------------- Group A ---------------- */

test('A1 harness fabricates every gap kind deterministically', function () {
  var a = runCases('unknown');
  var b = runCases('unknown');
  assert.deepEqual(
    a.map(function (r) { return [r.name, r.gaps]; }),
    b.map(function (r) { return [r.name, r.gaps]; }));
  var kinds = {};
  a.forEach(function (r) {
    r.gaps.forEach(function (g) { kinds[g.kind] = 1; });
  });
  ['gradient-text', 'multi-layer-shadow', 'elliptical-radius',
   'backdrop-filter', 'clip-path', 'pseudo-decoration',
   'clamp-typography', 'hover-focus-state', 'gradient-background',
   'responsive-property'].forEach(function (kind) {
    assert.ok(kinds[kind], 'gap kind fabricated: ' + kind);
  });
  var responsive = caseByName(a, 'responsive-css-null');
  /* Batch 2 Group G deliberate change: the responsive gap now
   * carries generated scoped CSS instead of css null. */
  assert.ok(responsive.gaps[0].css.indexOf(
    '@media (max-width: 767px)') !== -1);
  var fabricated = cssHarness.fabricatedGaps();
  assert.equal(fabricated[0].gap.recommendation.css_generated, false);
  assert.equal(fabricated[0].gap.recommendation.recommendation,
    'scoped-css-media-query');
  /* Target states injectable: gate follows the declaration. */
  ['available', 'unknown', 'unavailable'].forEach(function (state) {
    var results = runCases(state);
    var record = caseByName(results, 'gradient-text')
      .mapped.css_translations[0];
    assert.equal(record.custom_css_gate.state, state);
  });
  var unavailable = caseByName(runCases('unavailable'),
    'gradient-text').mapped.css_translations[0];
  assert.equal(unavailable.status, 'reference-only');
});

test('A2 baseline snapshot: benign identical, deliberate diffs named', function () {
  var snapshot = JSON.parse(read(
    'tests/capture/gap-css-baseline.json'));
  var diffs = cssHarness.compareSnapshot(snapshot, runCases('unknown'));
  /* Deliberate Batch 2 diffs, reasons recorded: transform and
   * compound-filter gaps now carry their own classified kinds
   * (F2); the plain form gradient is native via the Advanced
   * background gradient controls (F1 native-first);
   * responsive-css-null now generates scoped CSS (G1). The
   * gradient-blend is a new F1 harness case. The baseline
   * snapshot itself is not regenerated. */
  assert.deepEqual(diffs, [
    'pseudo-hostile: gap CSS differs from snapshot',
    'transform: gap CSS differs from snapshot',
    'compound-filter: gap CSS differs from snapshot',
    'gradient-form-submit: gap CSS differs from snapshot',
    'gradient-blend: not in snapshot',
    'responsive-css-null: gap CSS differs from snapshot',
    'media-scoped-authored: gap CSS differs from snapshot'
  ], 'only the named deliberate diffs drift from baseline');
  /* Perturbation in a scratch copy fails the comparison. */
  var perturbed = clone(snapshot);
  perturbed.cases[0].gaps[0].css += '\nselector { color: red; }';
  assert.ok(cssHarness.compareSnapshot(perturbed,
    runCases('unknown')).length > diffs.length);
});

test('A3 hostile corpus entries name expected verdict classes', function () {
  assert.ok(cssHarness.HOSTILE_CORPUS.length >= 25);
  cssHarness.HOSTILE_CORPUS.forEach(function (entry) {
    assert.ok(['drop', 'rewrite', 'label', 'keep']
      .indexOf(entry.verdict) !== -1, entry.id);
    assert.ok(entry.css && entry.id);
  });
});

test('A4 validation-status rows present, LV only for Phase 4', function () {
  var status = read('docs/validation-status.md');
  assert.ok(status.indexOf('extension/css-translation.js') !== -1);
  assert.ok(status.indexOf('Nothing Phase 4 is CV') !== -1);
  assert.ok(!/Phase 4[^\n]*\bCV\b(?!.*pending)/.test(
    status.split('Phase 4 Groups A-E')[1].split('\n')[0] || ''));
});

/* ---------------- Group B ---------------- */

test('B1 record shape documented, missing placement/limitation rejected', function () {
  var readme = read('schemas/README.md');
  assert.ok(readme.indexOf('Phase 4 Groups A-H') !== -1);
  assert.ok(readme.indexOf('cssTranslationRecord') !== -1);
  var record = caseByName(runCases('unknown'), 'gradient-text')
    .mapped.css_translations[0];
  assert.deepEqual(ct.validateTranslationRecord(clone(record)), []);
  var noPlacement = clone(record);
  delete noPlacement.placement;
  assert.ok(ct.validateTranslationRecord(noPlacement).some(
    function (e) { return /placement/.test(e); }));
  var noLimitation = clone(record);
  noLimitation.limitation = '';
  assert.ok(ct.validateTranslationRecord(noLimitation).some(
    function (e) { return /limitation/.test(e); }));
  ['id', 'decision_ref', 'component_ref', 'gap_kind', 'properties',
   'chosen_values', 'pairing', 'selector', 'placement',
   'responsive_behaviour', 'sanitization', 'validation',
   'custom_css_gate', 'confidence'].forEach(function (key) {
    assert.ok(key in record, 'record field ' + key);
  });
  assert.equal(record.placement.paste_location,
    'Advanced > Custom CSS');
  assert.equal(record.placement.uses_selector, true);
  assert.ok(Array.isArray(record.placement.left_to_native));
});

test('B2 schema union: placeholder, recorded, old shape, malformed', function () {
  var field = schema.properties.css_translations;
  assert.deepEqual(validate(field, {
    status: 'not-yet-produced', kind: 'derived',
    evidence: 'Not Detected', value: null,
    reason: 'Derived in Phase 4.'
  }, schema), []);
  var mapped = blueprintWithGapCase('gradient-text');
  assert.deepEqual(validate(field, mapped.bp.css_translations,
    schema), []);
  var baseline = JSON.parse(read(
    'tests/capture/baseline-blueprint.json'));
  assert.deepEqual(validate(field, baseline.css_translations,
    schema), [], 'old-shape placeholder validates unchanged');
  var malformed = clone(mapped.bp.css_translations);
  delete malformed.translations[0].placement;
  assert.ok(validate(field, malformed, schema).length > 0);
  var badStatus = clone(mapped.bp.css_translations);
  badStatus.translations[0].status = 'paste-anyway';
  assert.ok(validate(field, badStatus, schema).length > 0);
});

test('B3 mapping fills records cross-referenced both ways', function () {
  var mapped = blueprintWithGapCase('pseudo-hostile');
  var bp = mapped.bp;
  assert.equal(bp.css_translations.status, 'recorded');
  assert.equal(bp.css_translations.translation_count,
    bp.css_translations.translations.length);
  assert.ok(bp.css_translations.translations.length >= 1);
  var decisionIds = {};
  bp.mapping_decisions.decisions.forEach(function (d) {
    decisionIds[d.id] = d;
  });
  bp.css_translations.translations.forEach(function (record) {
    assert.ok(decisionIds[record.decision_ref],
      'record points back to a decision');
    assert.ok(decisionIds[record.decision_ref]
      .css_translation_ids.indexOf(record.id) !== -1,
      'decision points forward to the record');
    assert.ok(record.section_ref, 'section reference stamped');
    assert.ok(record.placement.hierarchy_path.indexOf('Hero') === 0,
      record.placement.hierarchy_path);
  });
  /* Every gap classification with CSS has exactly one record. */
  var gapIds = [];
  mapped.plan.sections.forEach(function (s) {
    [s.container].concat(s.elements).forEach(function (unit) {
      (unit.gaps || []).forEach(function (g) {
        assert.ok(g.translation_id, 'gap carries translation id');
        gapIds.push(g.translation_id);
      });
    });
  });
  assert.equal(new Set(gapIds).size, gapIds.length);
  assert.deepEqual(gapIds.slice().sort(),
    bp.css_translations.translations.map(function (r) {
      return r.id;
    }).sort());
  /* Raw capture fields are not rewritten by translation. */
  var child = bp.pages[0].sections[0].root.children[0];
  assert.ok(child.hifi.pseudo.after[0].declarations.behavior,
    'raw authored evidence stays in the capture tree');
});

test('B4 store and service worker reject unfiltered unsafe CSS', async function () {
  var mapped = blueprintWithGapCase('gradient-text');
  var good = clone(mapped.bp);
  var bad = clone(mapped.bp);
  bad.css_translations.translations[0].css =
    '@import url("https://evil.example.invalid/x.css");\n' +
    bad.css_translations.translations[0].css;
  /* Store validator. */
  var store = require(path.join(ROOT, 'extension',
    'capture-store.js'));
  assert.deepEqual(store.cssTranslationsErrors(good), []);
  assert.ok(store.cssTranslationsErrors(bad).some(function (e) {
    return /unsafe|@import/.test(e);
  }));
  var saved = await store.createStore({
    indexedDB: null, chromeStorage: null
  }).saveBlueprint(bad);
  assert.equal(saved.stored, 'none');
  assert.ok(/rejected/.test(saved.error));
  /* Service-worker validator, loaded alone in a vm (inline scan)
   * and with the css-translation core present. */
  function loadWorker(withCore) {
    var sandbox = { console: console, URL: URL,
      URLSearchParams: URLSearchParams,
      module: { exports: {} },
      process: { versions: { node: process.versions.node } },
      chrome: { runtime: { onInstalled: { addListener: function () {} },
        onMessage: { addListener: function () {} },
        getURL: function (f) { return f; } },
        action: { setBadgeText: function () {},
          setBadgeBackgroundColor: function () {} },
        storage: { local: { get: function () {
          return Promise.resolve({}); },
          set: function () { return Promise.resolve(); },
          remove: function () { return Promise.resolve(); } } } } };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    vm.createContext(sandbox);
    if (withCore) {
      vm.runInContext(read('extension/privacy.js'), sandbox);
      vm.runInContext(read('extension/css-translation.js'), sandbox);
    }
    vm.runInContext(read('extension/background/service-worker.js'),
      sandbox, { filename: 'service-worker.js' });
    return sandbox.module.exports;
  }
  [false, true].forEach(function (withCore) {
    var worker = loadWorker(withCore);
    assert.equal(worker.validateBlueprint(clone(good)).ok, true,
      'valid recorded translations storable, core=' + withCore);
    var verdict = worker.validateBlueprint(clone(bad));
    assert.equal(verdict.ok, false, 'core=' + withCore);
    assert.ok(verdict.errors.some(function (e) {
      return /css_translations/.test(e);
    }), verdict.errors.join('; '));
    var placeholder = clone(good);
    placeholder.css_translations = {
      status: 'not-yet-produced', kind: 'derived',
      evidence: 'Not Detected', value: null, reason: 'Phase 4.' };
    assert.equal(worker.validateBlueprint(placeholder).ok, true);
  });
});

/* ---------------- Group C ---------------- */

test('C1 pairing records: hifi, inline, computed-only, no evidence', function () {
  var results = runCases('unknown');
  var clamp = caseByName(results, 'clamp-font-size')
    .mapped.css_translations[0].pairing[0];
  assert.equal(clamp.property, 'font-size');
  assert.equal(clamp.authored[0].selector, '.fab-heading');
  assert.equal(clamp.authored[0].origin, 'author');
  assert.deepEqual(clamp.authored[0].media_queries, []);
  assert.equal(clamp.authored[0].cascade_index, 0);
  assert.equal(clamp.computed, '44px');
  assert.equal(clamp.chosen_value, 'clamp(28px, 4vw, 56px)');
  assert.equal(clamp.basis, 'authored-exact-expression');
  assert.equal(clamp.evidence, 'Source');
  var inline = caseByName(results, 'inline-authored')
    .mapped.css_translations[0].pairing[0];
  assert.equal(inline.authored[0].origin, 'inline');
  assert.equal(inline.basis, 'authored-exact-expression');
  var shadow = caseByName(results, 'multi-layer-shadow')
    .mapped.css_translations[0].pairing[0];
  assert.deepEqual(shadow.authored, []);
  assert.equal(shadow.authored_evidence, 'Not Detected');
  assert.equal(shadow.basis, 'computed-measured-value');
  assert.equal(shadow.evidence, 'Measured');
  var gradient = caseByName(results, 'gradient-text')
    .mapped.css_translations[0].pairing;
  var clip = gradient.filter(function (p) {
    return p.property === 'background-clip';
  })[0];
  assert.equal(clip.basis, 'generated-translation-value');
  assert.equal(clip.evidence, 'Inferred');
  var responsive = caseByName(results, 'responsive-css-null')
    .mapped.css_translations[0];
  assert.equal(responsive.pairing[0].chosen_value, 'hidden');
  /* Batch 2 Group G: generated, no longer no-css-yet. */
  assert.equal(responsive.status, 'emitted');
  assert.ok(responsive.css.indexOf('@media') !== -1);
});

test('C2 indeterminable conflict keeps both values, prompt names them', function () {
  var results = runCases('unknown');
  var record = caseByName(results, 'conflict-indeterminable')
    .mapped.css_translations[0];
  var pairing = record.pairing[0];
  assert.equal(pairing.conflict.determinable, false);
  assert.deepEqual(pairing.conflict.values.map(function (v) {
    return v.value;
  }), ['blur(8px)', 'blur(16px)']);
  assert.equal(pairing.conflict.chosen_value, 'blur(16px)');
  assert.ok(/cannot be determined/.test(pairing.conflict.why));
  assert.equal(record.confidence, 'Low');
  var mapped = blueprintWithGapCase('conflict-indeterminable');
  var md = prompt.generate(clone(mapped.bp), pack);
  assert.ok(md.indexOf('blur(8px)') !== -1 &&
    md.indexOf('blur(16px)') !== -1 &&
    /Authored conflict/.test(md), 'prompt names both values');
  assert.ok(md.indexOf('.fab-card') === -1 &&
    md.indexOf('#fab-card') === -1,
    'source selectors never printed in the prompt');
});

test('C3 source context recorded never-to-paste, CSS has no source fragment', function () {
  var results = runCases('unknown');
  results.forEach(function (r) {
    r.mapped.css_translations.forEach(function (record) {
      assert.equal(record.source_context.never_to_paste, true);
      assert.ok(record.source_context.owning_component.component_id);
      (record.css || '').split('\n').forEach(function (line) {
        assert.ok(!/\.fab-/.test(line),
          'no source class in CSS: ' + line);
      });
    });
  });
  var clamp = caseByName(results, 'clamp-font-size')
    .mapped.css_translations[0];
  assert.deepEqual(clamp.source_context.source_selectors,
    ['.fab-heading']);
  assert.ok(clamp.css.indexOf('fab-heading') === -1);
});

test('C4 media-scoped authored value never emitted bare', function () {
  var results = runCases('unknown');
  var record = caseByName(results, 'media-scoped-authored')
    .mapped.css_translations[0];
  assert.ok(record.css.indexOf('@media (max-width: 600px)') === 0,
    record.css);
  assert.deepEqual(record.media_wrapped,
    [{ property: 'font-size', media: '(max-width: 600px)' }]);
  assert.ok(/^media-scoped/.test(record.responsive_behaviour));
  assert.deepEqual(record.pairing[0].media_contexts,
    ['(max-width: 600px)']);
  var mapped = blueprintWithGapCase('media-scoped-authored');
  var md = prompt.generate(clone(mapped.bp), pack);
  assert.ok(/Responsive behaviour: media-scoped/.test(md));
});

/* ---------------- Group D ---------------- */

test('D1 sanitizer drops dangerous declarations, benign byte-identical', function () {
  cssHarness.HOSTILE_CORPUS.forEach(function (entry) {
    var result = ct.sanitizeCss(entry.css,
      { context: entry.context });
    var counts = result.counts;
    assert.equal(counts.kept + counts.rewritten + counts.dropped +
      counts.labelled, counts.input, entry.id + ' counts reconcile');
    if (entry.verdict === 'drop') {
      assert.ok(counts.dropped >= 1, entry.id + ' drops');
      result.verdicts.filter(function (v) {
        return v.verdict === 'dropped';
      }).forEach(function (v) {
        assert.ok(v.reasons.length, entry.id + ' drop has reason');
      });
    } else if (entry.verdict === 'rewrite') {
      assert.ok(counts.rewritten >= 1, entry.id + ' rewrites');
    } else if (entry.verdict === 'label') {
      assert.ok(counts.labelled >= 1 || counts.rewritten >= 1,
        entry.id + ' labels');
    } else if (entry.verdict === 'keep') {
      assert.equal(counts.dropped + counts.rewritten, 0,
        entry.id + ' keeps');
      assert.equal(result.css, entry.css,
        entry.id + ' benign byte-identical');
    }
    if (result.css) {
      assert.ok(!/@import|@keyframes|expression\(|behavior:|-moz-binding|javascript:/i
        .test(result.css), entry.id + ' output clean');
    }
  });
});

test('D2 URL labelling: unknown kept labelled, token stripped', function () {
  var unknown = ct.sanitizeCss(
    'selector { background-image: ' +
    'url("https://cdn.example.invalid/p.png"); }');
  assert.equal(unknown.url_labels[0].origin_class, 'unknown-origin');
  assert.equal(unknown.url_labels[0].asset_reference,
    'phase-5-asset-library');
  assert.ok(/explicit/.test(unknown.url_labels[0].label));
  var token = ct.sanitizeCss(
    'selector { background-image: url("https://cdn.' +
    'example.invalid/p.png?access_token=SECRETTOKEN&v=3"); }');
  assert.ok(token.css.indexOf('SECRETTOKEN') === -1);
  assert.ok(token.css.indexOf('v=3') !== -1);
  assert.deepEqual(token.url_labels[0].stripped_parameters,
    ['access_token']);
  var same = ct.sanitizeCss(
    'selector { background-image: ' +
    'url("https://example.invalid/p.png"); }',
    { source_origin: 'https://example.invalid' });
  assert.equal(same.url_labels[0].origin_class, 'same-origin');
  var data = ct.sanitizeCss(
    'selector { background-image: ' +
    'url("data:image/png;base64,iVBORw0KGgo="); }');
  assert.equal(data.url_labels[0].origin_class, 'data-image');
  assert.ok(data.css.indexOf('iVBORw0KGgo=') !== -1,
    'data image payload preserved');
  /* No harness block carries an unlabelled unknown-origin url. */
  runCases('unknown').forEach(function (r) {
    r.mapped.css_translations.forEach(function (record) {
      assert.deepEqual(ct.findUnsafeCss(record.css, record), [],
        record.id + ' stored CSS is sanitizer fixed point');
    });
  });
});

test('D3 importance stripped unless justified, hiding rules handled', function () {
  var storm = ct.sanitizeCss(
    'selector { color: rgb(1, 2, 3) !important; }');
  assert.equal(storm.css, 'selector {\n  color: rgb(1, 2, 3);\n}');
  var justified = ct.sanitizeCss(
    'selector { color: rgb(1, 2, 3) !important; }',
    { justified_important: ['color'] });
  assert.ok(justified.css.indexOf('!important') !== -1);
  assert.equal(justified.counts.labelled, 1);
  /* Pairing-justified through the mapper: determinable conflict
   * winner carrying importance keeps exactly one. */
  var comp = harness.fabricatedComponent({
    id: 'cmp-css-justified', type: 'card', tag: 'article', text: '',
    styles: { padding: '24px', 'backdrop-filter': 'blur(8px)' },
    children: [],
    hifi: {
      matched_rules: [
        cssHarness.matchedRule('.fab-card',
          { 'backdrop-filter': 'blur(8px)' },
          { cascade_index: 0, important: ['backdrop-filter'] }),
        cssHarness.matchedRule('.fab-other',
          { 'backdrop-filter': 'blur(16px)' }, { cascade_index: 1 })
      ],
      conflicts: [{
        property: 'backdrop-filter', determinable: true,
        winner_index: 0, evidence: 'Inferred',
        declarations: [
          { value: 'blur(8px)', selector: '.fab-card',
            origin: 'author', important: true, media_queries: [],
            cascade_index: 0 },
          { value: 'blur(16px)', selector: '.fab-other',
            origin: 'author', important: false, media_queries: [],
            cascade_index: 1 }
        ]
      }]
    }
  });
  var mapped = mapper.mapElement(comp, 0, pack, kb, [],
    cssHarness.targetOptions('unknown'));
  var record = mapped.css_translations[0];
  assert.deepEqual(record.sanitization.justified_important,
    ['backdrop-filter']);
  assert.equal((record.css.match(/!important/g) || []).length, 1,
    record.css);
  assert.equal(record.pairing[0].basis,
    'determinable-conflict-winner');
  /* Hiding page content dropped; pseudo layer hiding kept. */
  assert.equal(ct.sanitizeCss(
    'selector { display: none; }').css, null);
  var pseudo = ct.sanitizeCss(
    'selector::before { content: ""; display: none; }');
  assert.ok(pseudo.css.indexOf('display: none') !== -1);
});

test('D4 pseudo hostile authored emits only safe scoped remainder', function () {
  var record = caseByName(runCases('unknown'), 'pseudo-hostile')
    .mapped.css_translations[0];
  assert.ok(record.css.indexOf('behavior') === -1);
  assert.ok(record.css.indexOf('SECRETTOKEN') === -1);
  assert.ok(record.css.indexOf('!important') === -1);
  assert.ok(record.css.indexOf('url("https://cdn.example.invalid/' +
    'dot.png?v=2")') !== -1);
  assert.equal(record.sanitization.url_labels[0].origin_class,
    'unknown-origin');
  runCases('unknown').forEach(function (r) {
    r.mapped.gaps.forEach(function (g) {
      (g.css || '').split('\n').forEach(function (line) {
        var t = line.trim();
        if (t.slice(-1) === '{' && t.indexOf('@media') !== 0) {
          assert.ok(t.indexOf('selector') === 0,
            'scoped selector only: ' + t);
        }
      });
    });
  });
});

test('D5 emptied block becomes unfillable record and prompt wording', function () {
  var fabricated = cssHarness.fabricatedGaps()[1];
  var comp = harness.fabricatedComponent({ id: 'cmp-css-emptied' });
  var gap = clone(fabricated.gap);
  gap.classification = mapper.classifyGap(gap, 'heading',
    pack.widgets.heading, pack,
    mapper.knowledgeFor('heading', pack, kb).css_targets &&
      { main: 'selector .elementor-heading-title' },
    { custom_css: 'unknown' });
  var record = mapper.translateGap(comp, gap, 0, {
    flavour: 'wrapper',
    knowledge: mapper.knowledgeFor('heading', pack, kb),
    title: 'Heading', kind: 'widget', assignments: [],
    target: { custom_css: 'unknown' }
  });
  assert.equal(record.status, 'unfillable');
  assert.equal(record.css, null);
  assert.equal(gap.css, null);
  assert.ok(/unfillable/.test(record.unfillable_reason));
  var counts = record.sanitization.counts;
  assert.equal(counts.kept + counts.rewritten + counts.dropped +
    counts.labelled, counts.input);
  assert.equal(counts.dropped, 2);
  /* Prompt wording through a full blueprint run. */
  var bp = fabricatedBlueprint([{
    id: 'sec-fab', type: 'hero', suggested_name: 'Hero',
    root: harness.fabricatedComponent({
      id: 'cmp-root-emptied', type: 'hero', tag: 'section', text: '',
      styles: { display: 'flex', padding: '64px 24px' },
      children: [harness.fabricatedComponent({
        id: 'cmp-css-emptied-prompt',
        hifi: { pseudo: { before: [cssHarness.matchedRule(
          '.fab-heading::before', {
            behavior: 'url(https://evil.example.invalid/x.htc)'
          })] } }
      })]
    }),
    confidence: 0.9, confidence_level: 'Medium'
  }]);
  var md = prompt.generate(bp, pack);
  assert.ok(/Custom CSS gap \(unfillable\)/.test(md), md.slice(0, 400));
  assert.ok(md.indexOf('behavior:') === -1);
});

/* ---------------- Group E ---------------- */

test('E1 selector construction grammar and flavour fallback', function () {
  assert.equal(ct.buildSelector({ flavour: 'wrapper' }).selector,
    'selector');
  assert.equal(ct.buildSelector({ flavour: 'widget-container' })
    .selector, 'selector > .elementor-widget-container');
  assert.equal(ct.buildSelector({ flavour: 'wrapper',
    target: 'selector .elementor-button', state: 'hover' }).selector,
    'selector .elementor-button:hover');
  assert.equal(ct.buildSelector({ flavour: 'wrapper',
    target: 'selector .elementor-heading-title', pseudo: 'before' })
    .selector, 'selector .elementor-heading-title::before');
  var bad = ct.buildSelector({ flavour: 'widget-container',
    target: '.hero-card' });
  assert.equal(bad.selector,
    'selector > .elementor-widget-container');
  assert.equal(bad.fallback, true);
  assert.ok(/fidelity/.test(bad.fidelity_loss));
  var badSuffix = ct.buildSelector({ flavour: 'wrapper',
    target: 'selector', pseudo: 'first-line' });
  assert.equal(badSuffix.selector, 'selector');
  assert.equal(badSuffix.fallback, true);
  runCases('unknown').forEach(function (r) {
    r.mapped.css_translations.forEach(function (record) {
      record.selector.selectors.forEach(function (s) {
        assert.deepEqual(ct.selectorGrammarProblems(s), [],
          record.id + ' selector grammar: ' + s);
      });
    });
  });
});

test('E2 render-structure validation and unverified flag in prompt', function () {
  var results = runCases('unknown');
  var clip = caseByName(results, 'clip-path')
    .mapped.css_translations[0];
  assert.equal(clip.selector.verification_status,
    'hand-written-unverified');
  assert.equal(clip.selector.unverified, true);
  assert.equal(clip.validation.selector.status, 'pass');
  var mapped = blueprintWithGapCase('clip-path');
  var md = prompt.generate(clone(mapped.bp), pack);
  assert.ok(/Unverified inner class/.test(md));
  assert.ok(md.indexOf('hand-written-unverified') !== -1);
  /* Invented inner class fails against the widget record. */
  var knowledge = mapper.knowledgeFor('heading', pack, kb);
  var known = Object.keys(knowledge.css_targets).map(function (slot) {
    return knowledge.css_targets[slot];
  });
  var invented = ct.validateSelector(
    'selector .elementor-invented-thing',
    { flavour: 'wrapper', known_targets: known });
  assert.equal(invented.status, 'fail');
  assert.ok(/invented/.test(invented.problems.join(' ')));
  /* Flavour mismatch fails; suffix legality enforced. */
  var mismatch = ct.validateSelector('selector .elementor-button',
    { flavour: 'widget-container', known_targets: [] });
  assert.equal(mismatch.status, 'fail');
  assert.ok(ct.selectorGrammarProblems(
    'selector::before:hover').length > 0);
  assert.ok(ct.selectorGrammarProblems(
    'selector .elementor-button:visited').length > 0);
  /* No invented inner class in any harness block. */
  results.forEach(function (r) {
    r.mapped.css_translations.forEach(function (record) {
      assert.notEqual(record.validation.selector.status, 'fail',
        record.id + ': ' +
        record.validation.selector.problems.join('; '));
    });
  });
});

test('E3 syntax validation drops malformed captured values', function () {
  assert.equal(ct.validateCssSyntax(
    'selector { color: rgb(1, 2, 3); }').valid, true);
  assert.equal(ct.validateCssSyntax(
    'selector { color: rgb(1, 2, 3);').valid, false);
  assert.equal(ct.validateCssSyntax(
    'selector { made-up: 1px; }').valid, false);
  assert.equal(ct.validateCssSyntax('h2 { color: red; }').valid,
    false);
  var malformed = ct.sanitizeCss(
    'selector { width: calc(100% - ; color: rgb(1, 2, 3); }');
  assert.ok(!malformed.css || malformed.css.indexOf('calc') === -1);
  assert.ok(malformed.counts.dropped >= 1);
  runCases('unknown').forEach(function (r) {
    r.mapped.css_translations.forEach(function (record) {
      if (record.css) {
        assert.equal(ct.validateCssSyntax(record.css).valid, true,
          record.id);
        assert.equal(record.validation.syntax.valid, true);
      }
    });
  });
});

test('E4 duplicate re-check over final CSS incl state and responsive', function () {
  var planted = mapper.duplicateCssCheck(
    [{ property: 'color', control_id: 'title_color' }],
    [{ name: 'Planted gap',
       css: 'selector { color: rgb(1, 2, 3); }',
       classification: { duplicate_reason: null } }]);
  assert.equal(planted.status, 'fail');
  assert.equal(planted.duplicates.length, 1);
  var documented = mapper.duplicateCssCheck(
    [{ property: 'font-size', control_id: 'typography_font_size' }],
    [{ name: 'clamp() fluid font size',
       css: '@media (max-width: 600px) {\n  selector {\n' +
         '    font-size: clamp(20px, 6vw, 30px);\n  }\n}',
       classification: { duplicate_reason: 'documented clamp' } }]);
  assert.equal(documented.status, 'pass');
  assert.equal(documented.documented.length, 1);
  /* Harness runs carry the re-check on final CSS with no
   * undocumented duplicates. */
  runCases('unknown').forEach(function (r) {
    assert.equal(r.mapped.duplicate_css_check.status, 'pass',
      r.name + ': ' + r.mapped.duplicate_css_check.detail);
    r.mapped.css_translations.forEach(function (record) {
      assert.ok(Array.isArray(
        record.validation.duplicate_overlap));
    });
  });
});

test('wiring: css-translation loads before mapper everywhere', function () {
  var popup = read('extension/popup.html');
  assert.ok(popup.indexOf('privacy.js') <
    popup.indexOf('css-translation.js'));
  assert.ok(popup.indexOf('css-translation.js') <
    popup.indexOf('mapper.js'));
  var worker = read('extension/background/service-worker.js');
  var inject = worker.slice(worker.lastIndexOf('PF_INJECT_PROMPT_STACK'));
  assert.ok(inject.indexOf("'css-translation.js'") <
    inject.indexOf("'mapper.js'"));
  assert.ok(worker.indexOf("'../css-translation.js'") !== -1);
  var popupJs = read('extension/popup.js');
  assert.ok(popupJs.indexOf("'css-translation.js'") <
    popupJs.indexOf("'mapper.js'"));
  var manifest = JSON.parse(read('extension/manifest.json'));
  assert.equal(manifest.version, '0.0.2');
  assert.equal(manifest.version_name, '0.0.02');
});

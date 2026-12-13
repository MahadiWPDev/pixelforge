'use strict';
/* Phase 4 Groups I-M: prompt CSS honesty, CSS QA family, popup and
 * pill summary parity, privacy and provenance re-verification, and
 * the local validation and close-out contract. Fabricated
 * components only (LV, not CV). Owner decisions applied: D1
 * drop-and-record, D2 unknown-origin URL kept labelled, D3
 * authored threshold first, D4 selector plus flag, D5 importance
 * stripped unless justified, D6 combined Chrome session (Steps
 * 60-64 appended, execution pending-owner). */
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
var ct = require(path.join(ROOT, 'extension',
  'css-translation.js'));
var captureQa = require(path.join(ROOT, 'extension',
  'capture-qa.js'));
/* Popup and pill are browser scripts; load them in a vm with
 * stubbed document/window, the pattern earlier groups use. */
function loadUiFile(rel, extra) {
  var sandbox = { console: console, setTimeout: setTimeout,
    module: { exports: {} },
    process: { versions: { node: process.versions.node } },
    document: { addEventListener: function () {} },
    window: {} };
  sandbox.window = sandbox;
  Object.assign(sandbox, extra || {});
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'),
    sandbox, { filename: rel });
  return sandbox.module.exports;
}
var popup = loadUiFile('extension/popup.js');
var pill = loadUiFile('extension/pill/pill.js');
var scanner = require(path.join(ROOT, 'tools',
  'scan-knowledge-provenance.js'));
var pack = harness.loadRuntimePack();
var kb = global.PF_KNOWLEDGE;
var validate = require('./schema-validator').validate;
var schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas',
  'blueprint.schema.json'), 'utf8'));

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
function comp(overrides) {
  return harness.fabricatedComponent(overrides);
}
function fabricatedBlueprint(sections, extra) {
  var bp = {
    schema_version: '1.0',
    capture_id: 'pf-fabricated-phase4-im',
    source: { url: 'https://example.invalid/fabricated',
      title: 'Fabricated' },
    header: null, footer: null,
    pages: [{ source_path: '/', sections: sections }],
    viewports: [], assets: [],
    design_tokens: { colors: [], typography: [], spacing: [] },
    fonts: { families: [] },
    elementor_environment: { status: 'unverified',
      kind: 'derived', evidence: 'Not Detected', value: null,
      reason: 'Fabricated: target not detected.' },
    elementor_knowledge_version: { status: 'unverified',
      kind: 'derived', evidence: 'Not Detected', value: null,
      reason: 'Fabricated: knowledge version not recorded yet.' },
    limitations: [],
    confidence_summary: { not_detected: [] },
    css_translations: { status: 'not-yet-produced',
      kind: 'derived', evidence: 'Not Detected', value: null,
      reason: 'Derived in Phase 4.' }
  };
  Object.assign(bp, extra || {});
  return bp;
}
function section(root, name) {
  return { id: 'sec-' + root.id, type: 'hero',
    suggested_name: name || 'Hero', root: root,
    confidence: 0.9, confidence_level: 'Medium' };
}
function caseComponent(name) {
  return clone(cssHarness.componentCases().filter(function (c) {
    return c.name === name;
  })[0].component);
}
function promptFor(component, customCss) {
  var bp = fabricatedBlueprint([section(component)]);
  var md = prompt.generate(bp, pack, { target: {
    custom_css: customCss || 'unknown',
    custom_css_source: 'user-declared' } });
  return { bp: bp, md: md };
}
function gapLines(md) {
  return md.split('\n').filter(function (line) {
    return /^- Custom CSS gap/.test(line) ||
      /^  - (Placement|Class assignment|No class assignment|Selector:|Responsive behaviour|Left to native)/.test(line);
  });
}

/* ---------------- Group I ---------------- */

test('I1 placement-complete gap blocks in every gate state',
  function () {
    ['available', 'unknown', 'unavailable'].forEach(
      function (state) {
        var out = promptFor(caseComponent('pseudo-hostile'),
          state);
        var lines = gapLines(out.md);
        var text = lines.join('\n');
        assert.ok(/^- Custom CSS gap/.test(lines[0]), state);
        assert.ok(text.indexOf('gap classification:') !== -1,
          state + ' classification');
        assert.ok(text.indexOf('Covers this limitation:') !== -1,
          state + ' limitation');
        assert.ok(/Placement/.test(text) &&
          text.indexOf('Advanced > Custom CSS') !== -1,
          state + ' hierarchy path and paste location');
        assert.ok(/class assignment/i.test(text),
          state + ' class instruction');
        assert.ok(text.indexOf('Selector:') !== -1 &&
          text.indexOf('selector keyword') !== -1,
          state + ' selector statement');
        assert.ok(text.indexOf('Responsive behaviour:') !== -1,
          state + ' responsive behaviour');
        assert.ok(text.indexOf('Left to native controls') !== -1,
          state + ' left-to-native list');
        if (state === 'unavailable') {
          assert.ok(out.md.indexOf('reference only') !== -1 &&
            out.md.indexOf('do not paste') !== -1,
            'unavailable stays reference-only');
          assert.ok(out.md.indexOf(
            'Native approximation:') !== -1);
          assert.ok(text.indexOf(
            'Placement (reference only, do not paste)') !== -1,
            'placement line itself refuses the paste');
        }
        if (state === 'available') {
          assert.ok(out.md.indexOf(
            'user-declared available') !== -1);
        }
        if (state === 'unknown') {
          assert.ok(out.md.indexOf(
            'availability is unverified') !== -1);
        }
      });
    /* Unfillable block: placement-complete, nothing to paste. */
    var anim = comp({ id: 'i1-anim' });
    anim.hifi = { animation: { 'animation-name': 'fab-pulse',
      'animation-duration': '2s' } };
    var unfillable = promptFor(anim, 'available');
    assert.ok(unfillable.md.indexOf(
      'Custom CSS gap (unfillable)') !== -1);
    assert.ok(unfillable.md.indexOf(
      'nothing to paste') !== -1);
    assert.ok(unfillable.md.indexOf(
      'Left to native controls') !== -1);
  });

test('I2 translation summary recomputed from records; ' +
  'zero-gap honest', function () {
  var out = promptFor(caseComponent('pseudo-hostile'),
    'available');
  var records = out.bp.css_translations.translations;
  var summary = prompt.cssTranslationSummaryLines(
    out.bp.css_translations).join('\n');
  assert.ok(out.md.indexOf(
    '**CSS translation summary (recomputed from the ' +
    'translation records in the Blueprint)**') !== -1,
    'summary lands in the prompt');
  var drops = records.reduce(function (sum, r) {
    return sum + r.sanitization.counts.dropped;
  }, 0);
  assert.ok(summary.indexOf('Sanitization drops: ' + drops) !== -1);
  assert.ok(summary.indexOf('`pseudo-decoration` x1') !== -1,
    'count by kind');
  assert.ok(summary.indexOf('Unfillable gaps: 0') !== -1);
  assert.ok(summary.indexOf('Media-scoped blocks: 0') !== -1);
  /* Tampering with a stored summary cannot change the lines:
   * counts come from the records. */
  var tampered = clone(out.bp.css_translations);
  tampered.summary = { sanitization_drops: 999 };
  assert.equal(prompt.cssTranslationSummaryLines(tampered)
    .join('\n'), summary);
  /* Zero gaps and not-recorded both say so honestly. */
  var zero = prompt.cssTranslationSummaryLines([]).join('\n');
  assert.ok(zero.indexOf('Zero CSS gaps') !== -1);
  var none = prompt.cssTranslationSummaryLines(
    { status: 'not-yet-produced' }).join('\n');
  assert.ok(none.indexOf('Not Detected') !== -1 &&
    none.indexOf('no CSS block count is claimed') !== -1);
});

test('I3 conflict and pairing wording names both values',
  function () {
  var conflict = promptFor(caseComponent(
    'conflict-indeterminable'), 'available');
  assert.ok(conflict.md.indexOf(
    'Authored conflict for backdrop-filter') !== -1);
  assert.ok(conflict.md.indexOf('"blur(8px)"') !== -1 &&
    conflict.md.indexOf('"blur(16px)"') !== -1,
    'both conflicting values named');
  assert.ok(conflict.md.indexOf('confidence lowered') !== -1);
  /* Authored clamp vs computed pixels: both named with basis. */
  var clamp = promptFor(caseComponent('clamp-font-size'),
    'available');
  assert.ok(clamp.md.indexOf('Value choice for font-size') !== -1);
  assert.ok(clamp.md.indexOf(
    '"clamp(28px, 4vw, 56px)"') !== -1, 'authored value');
  assert.ok(clamp.md.indexOf('"44px"') !== -1,
    'computed value');
  assert.ok(clamp.md.indexOf(
    'basis authored-exact-expression') !== -1);
  /* Source selectors never printed in the wording. */
  assert.ok(clamp.md.indexOf('.fab-heading') === -1);
  assert.ok(conflict.md.indexOf('#fab-card') === -1);
});

test('I4 no-source-selector scanner passes corpus, fails ' +
  'planted leaks', function () {
  var fragments = ['.fab-heading', '.fab-hostile', '.fab-card',
    '#fab-card'];
  cssHarness.componentCases().forEach(function (testCase) {
    ['available', 'unavailable'].forEach(function (state) {
      var out = promptFor(clone(testCase.component), state);
      assert.deepEqual(
        prompt.scanCssSections(out.md, fragments), [],
        testCase.name + ' ' + state + ' CSS sections clean');
    });
  });
  var clean = promptFor(caseComponent('gradient-text'),
    'available').md;
  var planted = [
    clean + '\n```css\n.fab-heading { color: red; }\n```\n',
    clean + '\n```css\nh2 { color: red; }\n```\n',
    clean + '\n```css\n@import url("x.css");\n```\n',
    clean + '\n```css\n@keyframes fab { from { opacity: 0; } }\n```\n',
    clean.replace('Left to native controls',
      'Left to native controls —')
  ];
  planted.forEach(function (md, i) {
    assert.ok(prompt.scanCssSections(md, fragments).length > 0,
      'planted leak ' + i + ' fails the scanner');
  });
});

/* ---------------- Group J ---------------- */

function mappedBlueprint() {
  var bp = fabricatedBlueprint([
    section(caseComponent('pseudo-hostile')),
    section(caseComponent('responsive-css-null'), 'Body')
  ]);
  prompt.generate(bp, pack, { target: {
    custom_css: 'available',
    custom_css_source: 'user-declared' } });
  return bp;
}

test('J1 css QA family passes clean run; each planted ' +
  'violation fails its named check', function () {
  var bp = mappedBlueprint();
  var checks = bp.capture_qa.checks.filter(function (c) {
    return c.group === 'css';
  });
  assert.deepEqual(checks.map(function (c) { return c.id; }),
    mapper.CSS_QA_IDS);
  checks.forEach(function (c) {
    assert.equal(c.status, 'pass', c.id + ': ' + c.detail);
  });
  assert.deepEqual(bp.capture_qa.css_counts,
    { pass: 10, fail: 0, 'not-applicable': 0 });
  /* Not recorded yet: not-applicable, never a soft pass. */
  var fresh = fabricatedBlueprint([]);
  mapper.cssQaChecks(fresh, pack, null).forEach(function (c) {
    assert.equal(c.status, 'not-applicable', c.id);
  });

  function planted(mutate, expectedId) {
    var copy = clone(bp);
    mutate(copy.css_translations.translations[0], copy);
    var result = mapper.cssQaChecks(copy, pack, null);
    var failed = result.filter(function (c) {
      return c.status === 'fail';
    }).map(function (c) { return c.id; });
    assert.ok(failed.indexOf(expectedId) !== -1,
      expectedId + ' fails (got ' + failed.join(', ') + ')');
  }
  planted(function (r) {
    r.css = '.fab-hostile::after {\n  color: red;\n}';
    r.selector.text = '.fab-hostile::after';
  }, 'css-scoped-with-selector');
  planted(function (r) {
    r.selector.flavour = r.selector.flavour === 'wrapper'
      ? 'widget-container' : 'wrapper';
  }, 'css-flavour-match');
  planted(function (r) {
    r.css = 'selector {\n  behavior: url(x.htc);\n}';
  }, 'css-unsafe-filtered');
  planted(function (r) {
    delete r.placement.hierarchy_path;
  }, 'css-placement-complete');
  planted(function (r) { r.limitation = ''; },
    'css-limitation-labelled');
  planted(function (r) {
    r.validation.duplicate_overlap = [
      { property: 'padding', reason: null }];
  }, 'css-duplicate-documented');
  planted(function (r) {
    r.responsive_behaviour = 'media-scoped: claimed';
  }, 'css-media-labelled');
  planted(function (r) {
    r.css = 'selector {\n  content: "Buy now";\n}';
  }, 'css-content-not-in-css');
  planted(function (r) {
    r.css = 'selector {\n  background-image: ' +
      'url("https://cdn.example.invalid/x.png");\n}';
    r.sanitization.url_labels = [];
  }, 'css-url-labelled');
  planted(function (r) {
    r.css = 'selector {\n  color: red;\n';
  }, 'css-syntax-valid');
  /* Pseudo decoration exception is named in the pass detail. */
  var contentCheck = checks.filter(function (c) {
    return c.id === 'css-content-not-in-css';
  })[0];
  assert.ok(contentCheck.detail.indexOf(
    'pseudo-element decoration content') !== -1);
});

test('J2 QA failures mirror into limitations and confidence; ' +
  'mapping scope over final CSS', function () {
  var bp = mappedBlueprint();
  bp.css_translations.translations[0].limitation = '';
  mapper.applyMappingQa(bp, pack, null);
  assert.ok(bp.limitations.some(function (line) {
    return line.indexOf(
      'CSS QA: css-limitation-labelled failed') === 0;
  }), 'limitation mirror');
  assert.ok(bp.confidence_summary.not_detected.some(
    function (rec) {
      return rec.kind === 'css-qa' &&
        rec.examples[0].check_id ===
          'css-limitation-labelled';
    }), 'confidence mirror');
  assert.equal(bp.capture_qa.css_counts.fail, 1);
  /* Fixing the input prunes the stale mirrors on re-run. */
  bp.css_translations.translations[0].limitation =
    'Restored limitation.';
  mapper.applyMappingQa(bp, pack, null);
  assert.ok(!bp.limitations.some(function (line) {
    return line.indexOf('CSS QA:') === 0;
  }), 'stale CSS QA limitation pruned');
  assert.ok(!bp.confidence_summary.not_detected.some(
    function (rec) { return rec.kind === 'css-qa'; }));
  /* Capture refresh preserves the css family and its mirrors. */
  bp.css_translations.translations[0].limitation = '';
  mapper.applyMappingQa(bp, pack, null);
  captureQa.applyCaptureQa(bp);
  assert.ok(bp.capture_qa.checks.some(function (c) {
    return c.group === 'css' &&
      c.id === 'css-limitation-labelled' &&
      c.status === 'fail';
  }), 'css family survives capture refresh');
  assert.ok(bp.limitations.some(function (line) {
    return line.indexOf('CSS QA:') === 0;
  }), 'mirror survives capture refresh');
  /* Mapping scope reads the final CSS rule by rule: a block
   * that merely contains the word selector no longer passes. */
  var plan = { decisions: clone(
      bp.mapping_decisions.decisions),
    header: null, footer: null,
    sections: [{ container: { gaps: [], decision: null },
      elements: [{ widgetKey: 'heading',
        decision: { id: 'dec-x' },
        gaps: [{ name: 'Leaky', css:
          'h2 { color: red; }\nselector { color: blue; }',
          classification: { kind: 'x',
            css_scope: { scoped_with_selector: true,
              target: 'selector',
              selector_flavour: 'widget-container' } } }] }] }] };
  var scope = mapper.mappingQaChecks(bp, pack, plan).filter(
    function (c) {
      return c.id === 'mapping-css-selector-scope';
    })[0];
  assert.equal(scope.status, 'fail',
    'final-CSS scope check catches the global rule');
});

test('J3 regression corpus CSS cases exact', function () {
  var corpus = JSON.parse(read(
    'tests/capture/decision-regression-corpus.json'));
  assert.ok(Array.isArray(corpus.css_cases));
  assert.deepEqual(corpus.css_cases.map(function (c) {
    return c.name;
  }), ['css-pattern', 'css-responsive', 'css-hostile-pseudo',
    'css-conflict', 'css-unfillable']);
  corpus.css_cases.forEach(function (testCase) {
    assert.ok(testCase.reason, testCase.name + ' reason');
    var mapped = mapper.mapElement(
      comp(clone(testCase.component)), 0, pack, kb, [],
      { target: testCase.target });
    var actual = mapped.css_translations.map(function (r) {
      return { gap_kind: r.gap_kind, status: r.status,
        selector: r.selector.text, css: r.css,
        media_lines: (r.css || '').split('\n').filter(
          function (l) { return l.indexOf('@media') !== -1; }),
        sanitization_drops: r.sanitization.counts.dropped,
        responsive_behaviour: r.responsive_behaviour };
    });
    assert.deepEqual(actual, testCase.expected_records,
      testCase.name + ' translation changed; update the ' +
      'corpus expectation on purpose with the reason recorded');
  });
});

/* ---------------- Group K ---------------- */

test('K1 popup and pill CSS summary parity; manifest ' +
  'unchanged', function () {
  var bp = mappedBlueprint();
  var popupLine = popup.cssTranslationSummaryLine(bp);
  var pillLine = pill.cssTranslationSummaryLine(bp);
  assert.equal(popupLine, pillLine, 'identical strings');
  var records = bp.css_translations.translations;
  var blocks = records.filter(function (r) {
    return r.css;
  }).length;
  var unfillable = records.filter(function (r) {
    return r.status === 'unfillable';
  }).length;
  var drops = records.reduce(function (sum, r) {
    return sum + r.sanitization.counts.dropped;
  }, 0);
  assert.equal(popupLine, 'CSS translation: ' + blocks +
    ' CSS block(s), ' + unfillable + ' unfillable gap(s), ' +
    drops + ' sanitization drop(s).');
  assert.ok(popup.blueprintSummaryLines(bp)
    .indexOf(popupLine) !== -1, 'popup summary carries it');
  assert.ok(pill.pillCaptureSummary(bp).indexOf(pillLine) !== -1,
    'pill summary carries it');
  /* Before mapping: identical honest not-recorded line. */
  var fresh = fabricatedBlueprint([]);
  assert.equal(popup.cssTranslationSummaryLine(fresh),
    pill.cssTranslationSummaryLine(fresh));
  assert.ok(popup.cssTranslationSummaryLine(fresh)
    .indexOf('not recorded yet') !== -1);
  var manifest = JSON.parse(read('extension/manifest.json'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
  assert.deepEqual(manifest.permissions,
    ['activeTab', 'scripting', 'storage', 'debugger']);
  assert.deepEqual(manifest.host_permissions,
    ['http://*/*', 'https://*/*']);
});

test('K2 README CSS documentation matches behaviour, LV ' +
  'honest', function () {
  var readme = read('extension/README.md');
  ['## CSS translation engine (Phase 4 Groups A-M)',
   'reference-only', 'unfillable',
   'Unsafe-rule filtering on everything',
   'unknown-origin label',
   'Phase 5 Asset Library',
   'Left to native controls',
   'CSS translation summary recomputed from the records',
   'identical CSS line',
   'css` QA family',
   'locally verified only (LV',
   'not Chrome-verified',
   'Steps 1-64'].forEach(function (needle) {
    assert.ok(readme.indexOf(needle) !== -1,
      'README documents: ' + needle);
  });
  assert.ok(!/CSS translation[^\n]*Chrome-verified \(CV\)/
    .test(readme), 'no CV claim for the engine');
  assert.ok(readme.indexOf(
    'no CSS is generated in this phase') === -1,
    'stale Phase 4 deferral removed');
});

/* ---------------- Group L ---------------- */

test('L1 marker strings never reach records, CSS or prompt; ' +
  'token url stripped with counts', function () {
  var markers = ['PFMARKERFORMVALUE9', 'PFMARKERPASSWORD9',
    'PFMARKERTOKEN9', 'PFMARKERHIDDEN9'];
  var component = caseComponent('pseudo-hostile');
  component.hifi.pseudo.after[0].declarations[
    'background-image'] =
    'url("https://cdn.example.invalid/dot.png?token=' +
    markers[2] + '&v=2")';
  component.hifi.pseudo.after[0].declarations.content =
    '"' + markers[0] + '"';
  component.form = { fields: [{ type: 'password',
    name: 'pw', label: 'Password', required: true }],
    submit_text: 'Send' };
  var out = promptFor(component, 'available');
  var recordsJson = JSON.stringify(
    out.bp.css_translations.translations);
  var cssText = out.bp.css_translations.translations.map(
    function (r) { return r.css || ''; }).join('\n');
  markers.forEach(function (marker) {
    assert.ok(recordsJson.indexOf(marker) === -1,
      marker + ' absent from translation records');
    assert.ok(cssText.indexOf(marker) === -1,
      marker + ' absent from generated CSS');
    assert.ok(out.md.indexOf(marker) === -1,
      marker + ' absent from prompt');
  });
  var record = out.bp.css_translations.translations[0];
  var label = record.sanitization.url_labels.filter(
    function (u) {
      return u.origin_class === 'unknown-origin';
    })[0];
  assert.ok(label, 'unknown-origin label recorded');
  assert.deepEqual(label.stripped_parameters, ['token'],
    'stripped parameter named and counted in the record');
  assert.ok(label.url.indexOf('v=2') !== -1,
    'benign parameter kept');
  assert.ok(cssText.indexOf('dot.png?v=2') !== -1);
});

test('L2 provenance scan covers translation text, 0 findings',
  function () {
    var files = scanner.defaultFiles(ROOT);
    ['extension/css-translation.js',
     'extension/prompt-generator.js',
     'extension/capture-qa.js',
     'extension/popup.js',
     'extension/pill/pill.js',
     'extension/README.md',
     'docs/phase-4-todo.md',
     'docs/phase-4-closeout.md'].forEach(function (rel) {
      assert.ok(files.some(function (f) {
        return f.split(path.sep).join('/') === rel;
      }), 'scan covers ' + rel);
    });
    assert.ok(!files.some(function (f) {
      return f.indexOf('knowledge-pack') === 0 ||
        f.indexOf('plugin') === 0;
    }), 'pack and frozen plugin untouched');
    var result = scanner.scanFiles(files, ROOT);
    assert.deepEqual(result.findings, [],
      '0 findings over the extended file set');
    assert.equal(result.clean, true);
  });

/* ---------------- Group M ---------------- */

test('M2 protocol Phase 4 steps after Step 59 with Expected ' +
  'and Evidence', function () {
  var protocol = read('docs/chrome-validation-protocol.md');
  [60, 61, 62, 63, 64].forEach(function (n) {
    var start = protocol.indexOf('### Step ' + n + ':');
    assert.ok(start > protocol.indexOf('### Step 59:'),
      'Step ' + n + ' after Step 59');
    var slice = protocol.slice(start, start + 2600);
    assert.ok(slice.indexOf('Expected:') !== -1,
      'Step ' + n + ' Expected');
    assert.ok(slice.indexOf('Evidence to note:') !== -1,
      'Step ' + n + ' Evidence');
  });
  ['layered-backgrounds.html',
   'gradient-overlay-pseudo.html',
   'responsive-fluid.html',
   '**Capture Page**',
   '**Download Main Page Guide (.md)**',
   '**Download Blueprint**',
   '**Show PixelForge Bar**',
   '**Export Build Guides**',
   '**Custom CSS availability**',
   '**Save Target Profile**',
   '**Clear Target Profile**'].forEach(function (needle) {
    assert.ok(protocol.indexOf(needle) !== -1,
      'protocol names exact fixture or button: ' + needle);
  });
  assert.ok(protocol.indexOf(
    '## How to report a failure (Failure report template)') >
    protocol.indexOf('### Step 64:'),
    'failure template unchanged at the end');
});

test('M1/M4/M5 schema shapes, close-out verdicts and ' +
  'handoff present, no CV claim', function () {
  var bp = mappedBlueprint();
  assert.deepEqual(validate(schema.properties.css_translations,
    bp.css_translations, schema), [],
    'recorded translation shape validates');
  assert.deepEqual(validate(schema.properties.capture_qa,
    bp.capture_qa, schema), [],
    'capture_qa with css family validates');
  var closeout = read('docs/phase-4-closeout.md');
  ['No blind source-selector copy',
   'No global CSS leakage',
   'precise target and placement',
   'genuine native-control gaps',
   'G10', 'G7', 'G11', 'G18', 'Q9',
   'Phase 5 handoff',
   'pending-owner',
   'not Chrome-verified'].forEach(function (needle) {
    assert.ok(closeout.indexOf(needle) !== -1,
      'close-out carries: ' + needle);
  });
  var todo = read('docs/phase-4-todo.md');
  assert.ok(/### \[ \] M3\. Owner Chrome execution/.test(todo),
    'M3 stays unticked pending-owner');
  assert.ok(!/Chrome-verified \(CV\)[^\n]*Phase 4/.test(closeout),
    'no CV claim anywhere in the close-out');
  /* Translation record validator agrees with the schema. */
  bp.css_translations.translations.forEach(function (r) {
    assert.deepEqual(ct.validateTranslationRecord(r), [],
      r.id + ' record valid');
  });
});

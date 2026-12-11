'use strict';
/* Phase 3 Groups A-B: test foundation for knowledge work (A1-A4) and
 * Knowledge Pack identity/versioning (B1-B6). Fabricated components,
 * fabricated target records and read-only pack files only (LV, not
 * CV). Owner decisions applied here: D1 pack identity derived from
 * baseline versions + dump date + content fingerprint. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var os = require('os');
var path = require('path');

var harness = require('./knowledge-harness');
var ROOT = harness.ROOT;
var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
global.PixelForgeMapper = mapper;
global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
var prompt = require(path.join(ROOT, 'extension',
  'prompt-generator.js'));
var pack = harness.loadRuntimePack();

function clone(v) { return JSON.parse(JSON.stringify(v)); }

/* ---------------- A1: fabricated harness ---------------- */

test('A1 harness drives chooseWidget/mapElement without a Blueprint', function () {
  var notes = [];
  var chosen = mapper.chooseWidget(
    harness.fabricatedComponent({ type: 'heading', tag: 'h1' }),
    pack, notes);
  assert.equal(chosen.key, 'heading');
  assert.deepEqual(notes, []);
  var mapped = mapper.mapElement(
    harness.fabricatedComponent({
      type: 'heading', tag: 'h1', text: 'Harness heading',
      interaction: { kind: 'none', evidence: 'Not Detected' },
      responsive: { mobile: { font_size: '24px' } }
    }), 0, pack, global.PF_KNOWLEDGE, []);
  assert.equal(mapped.widgetKey, 'heading');
  assert.equal(mapped.kind, 'widget');
  assert.ok(mapped.reason.length > 20);
  assert.ok(mapped.native.content.some(function (l) {
    return l.indexOf('Harness heading') !== -1;
  }));
});

test('A1 missing widget falls back to container with a note', function () {
  var missing = harness.packWithoutWidget(pack, 'heading');
  var notes = [];
  assert.equal(mapper.chooseWidget(
    harness.fabricatedComponent({ type: 'heading' }), missing, notes),
    null);
  assert.ok(notes.some(function (n) {
    return /No whitelisted widget/.test(n);
  }), notes.join(' | '));
  var mapped = mapper.mapElement(
    harness.fabricatedComponent({ type: 'heading' }),
    0, missing, null, []);
  assert.equal(mapped.widgetKey, 'container');
  /* The untouched runtime pack still has the widget: simulations
   * never mutate the loaded pack. */
  assert.ok(pack.widgets.heading);
});

test('A1 blacklisted widget is refused; fallback table still applies', function () {
  /* The real blacklist record: html, no controls, refusal reason. */
  assert.equal(pack.widgets.html.blacklisted, true);
  assert.deepEqual(pack.widgets.html.controls, []);
  assert.ok(/never used/.test(pack.widgets.html.blacklisted_reason));
  /* Simulated blacklist on a mapped type: accordion blacklisted
   * falls back to toggle and records why. */
  var blocked = harness.packWithBlacklistedWidget(pack, 'accordion');
  var notes = [];
  var chosen = mapper.chooseWidget(
    harness.fabricatedComponent({ type: 'faq', tag: 'div' }),
    blocked, notes);
  assert.equal(chosen.key, 'toggle');
  assert.ok(notes.some(function (n) {
    return /first choice widget "accordion" is not available/.test(n);
  }), notes.join(' | '));
  /* Blacklisted with no fallback: container, never the widget. */
  var blockedForm = harness.packWithBlacklistedWidget(pack, 'form');
  var mapped = mapper.mapElement(
    harness.fabricatedComponent({ type: 'form', tag: 'form', text: '' }),
    0, blockedForm, null, []);
  assert.equal(mapped.widgetKey, 'container');
});

test('A1 partial-coverage widget: baseline behaviour recorded', function () {
  /* Real partial records exist in the runtime pack. */
  var partial = Object.keys(pack.widgets).filter(function (n) {
    return pack.widgets[n].behaviour_coverage === 'partial';
  });
  assert.ok(partial.length > 0, 'partial records present');
  assert.ok(partial.indexOf('common') !== -1);
  /* Baseline (pre-Group-C): a partial-coverage widget is still chosen
   * with no confidence penalty recorded. Group C9 changes this
   * deliberately; this assertion is the recorded starting point. */
  var partialPack = harness.packWithPartialWidget(pack, 'heading');
  var mapped = mapper.mapElement(
    harness.fabricatedComponent({ type: 'heading' }),
    0, partialPack, null, []);
  assert.equal(mapped.widgetKey, 'heading');
  assert.equal(partialPack.widgets.heading.behaviour_coverage,
    'partial');
});

test('A1 Pro widget against no-Pro target: baseline recorded', function () {
  var noPro = harness.fabricatedTargetEnvironment({
    elementor_version: '4.4.3', elementor_pro: 'absent',
    custom_css: 'unavailable',
    enabled_breakpoints: { mobile: 767, tablet: 1024 }
  });
  assert.equal(noPro.elementor_pro, 'absent');
  assert.equal(pack.widgets.form.pro, true);
  /* Baseline (pre-Groups H-J): the mapper does not consume a target
   * record yet, so the Pro form widget is chosen with no gating.
   * The harness carries the record so J1 can assert the change. */
  var mapped = mapper.mapElement(
    harness.fabricatedComponent({
      type: 'form', tag: 'form', text: '',
      form: { fields: [], submit_text: 'Send' }
    }), 0, pack, null, []);
  assert.equal(mapped.widgetKey, 'form');
  var unknown = harness.fabricatedTargetEnvironment();
  assert.equal(unknown.elementor_pro, 'unknown');
  assert.equal(unknown.custom_css, 'unknown');
  assert.equal(unknown.evidence, 'Not Detected');
});

test('A1 component type with no table entry maps to container', function () {
  assert.equal(mapper.TYPE_TO_WIDGET.tabs, undefined);
  var notes = [];
  assert.equal(mapper.chooseWidget(
    harness.fabricatedComponent({ type: 'tabs', tag: 'div' }),
    pack, notes), null);
  var mapped = mapper.mapElement(
    harness.fabricatedComponent({ type: 'tabs', tag: 'div', text: '' }),
    0, pack, null, []);
  assert.equal(mapped.widgetKey, 'container');
  assert.ok(mapped.notes.some(function (n) {
    return /No specific native widget matched/.test(n);
  }), mapped.notes.join(' | '));
});

/* ---------------- A2: baseline snapshot ---------------- */

test('A2 mapping baseline snapshot: choices, keys, prompt blocks', function () {
  var baseline = JSON.parse(fs.readFileSync(path.join(__dirname,
    'mapping-baseline.json'), 'utf8'));
  var blueprints = harness.fabricatedBlueprints();
  assert.deepEqual(Object.keys(baseline.cases).sort(),
    ['card-grid', 'faq', 'form', 'hero', 'nav']);
  Object.keys(baseline.cases).forEach(function (name) {
    var bp = blueprints[name];
    var plan = mapper.map(clone(bp), pack, global.PF_KNOWLEDGE);
    var mapped = [];
    function collect(label, m) {
      if (!m) return;
      mapped.push(Object.assign({ where: label + ':root' },
        harness.summariseMapped(mapper.mapElement(
          m.section.root, 0, pack, global.PF_KNOWLEDGE, []))));
      mapped.push({
        where: label + ':container',
        keys: Object.keys(m.container).sort(),
        native: m.container.native, gaps: m.container.gaps,
        notes: m.container.notes
      });
      m.elements.forEach(function (el) {
        mapped.push(Object.assign({ where: label },
          harness.summariseMapped(el)));
      });
    }
    plan.sections.forEach(function (s, i) { collect('section-' + i, s); });
    collect('header', plan.header);
    collect('footer', plan.footer);
    mapped = clone(mapped);
    var expected = baseline.cases[name];
    assert.deepEqual(
      mapped.filter(function (m) { return m.widgetKey; })
        .map(function (m) { return m.widgetKey; }),
      expected.widget_choices, name + ' widget choices');
    assert.deepEqual(mapped, expected.mapped,
      name + ' mapped output shape/content');
    var md = prompt.generate(clone(bp), pack)
      .replace(/^Generated: .*$/m, 'Generated: <normalised>')
      .replace(/-\d{8}-/g, '-<date>-');
    expected = Object.assign({}, expected, {
      prompt: expected.prompt.replace(/-\d{8}-/g, '-<date>-') });
    assert.equal(md, expected.prompt, name + ' prompt text');
    assert.ok(expected.prompt_widget_block_lines.length > 0,
      name + ' prompt widget blocks recorded');
    assert.ok(expected.prompt_widget_block_lines.some(function (l) {
      return /^- Why this /.test(l);
    }), name + ' why-chosen line recorded');
  });
});

/* ---------------- A3: pack integrity ---------------- */

var EXPECTED_PARTIAL = [
  'common-base', 'common', 'common-optimized', 'wp-widget-pages',
  'wp-widget-calendar', 'wp-widget-archives', 'wp-widget-media_audio',
  'wp-widget-media_image', 'wp-widget-media_gallery',
  'wp-widget-media_video', 'wp-widget-meta', 'wp-widget-search',
  'wp-widget-text', 'wp-widget-categories', 'wp-widget-recent-posts',
  'wp-widget-recent-comments', 'wp-widget-rss', 'wp-widget-tag_cloud',
  'wp-widget-nav_menu', 'wp-widget-custom_html', 'wp-widget-block',
  'wp-widget-forminator_widget', 'floating-bars-var-1'
];

test('A3 Knowledge Pack integrity: counts re-read from files', function () {
  var report = harness.packIntegrityReport();
  assert.deepEqual(report.errors, []);
  assert.equal(report.widget_files, 153);
  assert.equal(report.whitelist, 130);
  assert.equal(report.excluded_atomic, 23);
  assert.equal(report.behaviour_full, 130);
  assert.deepEqual(report.behaviour_partial, EXPECTED_PARTIAL);
  assert.equal(report.runtime_entries, 130);
  assert.equal(report.runtime_free, 58);
  assert.equal(report.runtime_pro, 71);
  assert.equal(report.runtime_blacklisted, 1);
  assert.equal(report.runtime_widget_controls, 10664);
  assert.equal(report.runtime_container_controls, 454);
  assert.equal(report.runtime_advanced_controls, 295);
  Object.keys(report.chunk_sizes).forEach(function (file) {
    assert.ok(report.chunk_sizes[file] <= harness.MAX_CHUNK_BYTES,
      file + ' under chunk cap');
  });
  /* Deliberate A3 update (Phase 3 Group C): profile records grew
   * the runtime knowledge from 10 to 15 chunks, each still under
   * the 105000-byte cap; widget/control totals unchanged. */
  assert.equal(Object.keys(report.chunk_sizes).length, 15);
});

test('A3 corrupting a temp copy of a chunk trips integrity', function () {
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-knowledge-'));
  try {
    fs.readdirSync(harness.KNOWLEDGE_DIR).forEach(function (f) {
      fs.copyFileSync(path.join(harness.KNOWLEDGE_DIR, f),
        path.join(tmp, f));
    });
    var chunk = path.join(tmp, 'pack-widgets-1.js');
    var body = fs.readFileSync(chunk, 'utf8');
    fs.writeFileSync(chunk, body.slice(0, Math.floor(body.length / 2)));
    var report = harness.packIntegrityReport(harness.PACK_DIR, tmp);
    assert.ok(report.errors.length > 0,
      'corrupted chunk must fail integrity');
    /* The real files are untouched and still pass. */
    assert.deepEqual(harness.packIntegrityReport().errors, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('A4 validation-status Phase 3 rows start LV, nothing CV', function () {
  var doc = fs.readFileSync(path.join(ROOT, 'docs',
    'validation-status.md'), 'utf8');
  ['tools/distill-knowledge.js` (Phase 3)',
    'Runtime knowledge files',
    'Hand-written knowledge base',
    'Mapper decision engine',
    'Target environment handling (Phase 3)',
    'Mapping QA (Phase 3)'].forEach(function (row) {
    var line = doc.split('\n').filter(function (l) {
      return l.indexOf(row) !== -1;
    })[0];
    assert.ok(line, 'row exists: ' + row);
    assert.ok(/\| none \| LV only \|$/.test(line.trim()),
      row + ' starts LV with no CV evidence: ' + line);
  });
  assert.ok(/combined\s+owner Chrome session/.test(doc));
  assert.ok(/still pending/.test(doc));
});

/* ---------------- B2/B3: pack identity + fingerprint ---------------- */

var distiller = require(path.join(ROOT, 'tools',
  'distill-knowledge.js'));

test('B2 loader carries pack identity, not the extension version', function () {
  var meta = JSON.parse(fs.readFileSync(path.join(harness.PACK_DIR,
    'meta.json'), 'utf8'));
  assert.equal(pack.version, undefined,
    'no field presents the extension version as the pack version');
  var loaderText = fs.readFileSync(path.join(harness.KNOWLEDGE_DIR,
    'pack-knowledge.js'), 'utf8');
  assert.ok(loaderText.indexOf('"version": "0.0.02"') === -1);
  var id = pack.identity;
  assert.ok(id, 'identity record present');
  assert.match(id.pack_version,
    /^kp-e4\.4\.3-pro4\.4\.2-20261210-[0-9a-f]{12}$/);
  assert.equal(id.pack_schema_version, '1.0');
  assert.equal(id.pack_schema_version,
    distiller.PACK_SCHEMA_VERSION);
  var env = id.baseline_environment;
  assert.equal(env.wordpress, meta.wordpress);
  assert.equal(env.php, meta.php);
  assert.equal(env.theme, meta.theme);
  assert.equal(env.theme_version, meta.theme_version);
  assert.equal(env.parent_theme, meta.parent_theme);
  assert.equal(env.parent_theme_version, null);
  assert.deepEqual(id.not_detected,
    ['baseline_environment.parent_theme_version']);
  assert.equal(env.elementor, meta.elementor);
  assert.equal(env.elementor_pro, meta.elementor_pro);
  assert.equal(env.kit_id, meta.kit_id);
  assert.equal(env.atomic_experiment.e_atomic_elements_active, true);
  assert.deepEqual(env.atomic_experiment.experiments,
    meta.atomic_editor.experiments);
  assert.equal(id.dump.generated_at, meta.generated_at);
  assert.equal(id.dump.date, '2026-12-10');
  assert.equal(id.dump.route, meta.dump_route);
  assert.equal(id.enrichment.date, meta.enrichment.date);
  assert.equal(id.enrichment.method, meta.enrichment.method);
  assert.equal(id.counts.widgets_total, 153);
  assert.equal(id.counts.whitelist_widgets, 130);
  assert.equal(id.counts.excluded_atomic_widgets, 23);
  assert.equal(id.evidence, 'Source');
  assert.equal(id.confidence, 'High');
  assert.equal(id.baseline_status, 'unverified-for-target');
  /* generated_from provenance completed (B2). */
  assert.equal(pack.generated_from.php, meta.php);
  assert.equal(pack.generated_from.theme_version, meta.theme_version);
  assert.equal(pack.generated_from.parent_theme, meta.parent_theme);
  assert.equal(pack.generated_from.kit_id, meta.kit_id);
  assert.equal(pack.generated_from.atomic_experiment_active, true);
  /* Runtime totals unchanged from A3 after regeneration. */
  var report = harness.packIntegrityReport();
  assert.deepEqual(report.errors, []);
  assert.equal(report.runtime_entries, 130);
  assert.equal(report.runtime_widget_controls, 10664);
  assert.equal(report.runtime_container_controls, 454);
  assert.equal(report.runtime_advanced_controls, 295);
});

test('B3 fingerprint recomputes from pack and is stable', function () {
  var first = distiller.computePackFingerprint(harness.PACK_DIR);
  var second = distiller.computePackFingerprint(harness.PACK_DIR);
  assert.equal(first.value, second.value,
    'stable across two runs on the untouched pack');
  assert.equal(first.value, pack.identity.fingerprint.value,
    'loader fingerprint matches recomputation (no drift)');
  assert.equal(first.file_count, pack.identity.fingerprint.file_count);
  assert.equal(first.files.length, first.file_count);
  assert.equal(pack.identity.fingerprint.algorithm, 'sha256');
  assert.equal(pack.identity.fingerprint.kind,
    'integrity-record-not-a-security-claim');
  assert.ok(pack.identity.pack_version.endsWith(
    first.value.slice(0, 12)));
});

test('B3 one changed byte in a temp pack copy trips fingerprint', function () {
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-pack-'));
  try {
    fs.cpSync(harness.PACK_DIR, tmp, { recursive: true });
    var before = distiller.computePackFingerprint(tmp);
    assert.equal(before.value, pack.identity.fingerprint.value);
    var widget = path.join(tmp, 'widgets', 'heading.json');
    var bytes = fs.readFileSync(widget);
    bytes[bytes.length - 2] = bytes[bytes.length - 2] ^ 1;
    fs.writeFileSync(widget, bytes);
    var after = distiller.computePackFingerprint(tmp);
    assert.notEqual(after.value, before.value,
      'one byte change must change the fingerprint');
    assert.notEqual(after.value, pack.identity.fingerprint.value,
      'drift against the shipped loader identity is detectable');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------------- B4/B5: Blueprint knowledge version ---------------- */

var validate = require('./schema-validator').validate;
var schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas',
  'blueprint.schema.json'), 'utf8'));

test('B4 mapping run fills elementor_knowledge_version', function () {
  var bp = harness.fabricatedBlueprints().hero;
  assert.equal(bp.elementor_knowledge_version.status, 'unverified');
  assert.equal(bp.elementor_knowledge_version.value, null);
  var plan = mapper.map(bp, pack, global.PF_KNOWLEDGE);
  var rec = bp.elementor_knowledge_version;
  assert.equal(rec.status, 'recorded');
  assert.equal(rec.kind, 'derived');
  assert.equal(rec.evidence, 'Source');
  assert.equal(rec.confidence, 'High');
  assert.equal(rec.pack_version, pack.identity.pack_version);
  assert.equal(rec.value, pack.identity.pack_version);
  assert.equal(rec.pack_schema_version, '1.0');
  assert.deepEqual(rec.fingerprint, {
    algorithm: 'sha256',
    value: pack.identity.fingerprint.value
  });
  assert.equal(rec.baseline_elementor_version, '4.4.3');
  assert.equal(rec.baseline_elementor_pro_version, '4.4.2');
  assert.equal(rec.baseline_status, 'unverified-for-target');
  assert.ok(/not the target versions/.test(rec.reason), rec.reason);
  assert.equal(plan.knowledge_version, rec);
  /* Prompt generation runs the mapper, so it stamps too. */
  var bp2 = harness.fabricatedBlueprints().form;
  prompt.generate(bp2, pack);
  assert.equal(bp2.elementor_knowledge_version.status, 'recorded');
  /* A pack without identity leaves the placeholder honest. */
  var bp3 = harness.fabricatedBlueprints().faq;
  var bare = harness.packWithWidgetChanges(pack, {});
  delete bare.identity;
  var plan3 = mapper.map(bp3, bare, null);
  assert.equal(plan3.knowledge_version, null);
  assert.equal(bp3.elementor_knowledge_version.status, 'unverified');
  assert.equal(mapper.knowledgeVersionRecord({}), null);
});

test('B5 schema: filled, placeholder and baseline validate', function () {
  var baseline = JSON.parse(fs.readFileSync(path.join(__dirname,
    'baseline-blueprint.json'), 'utf8'));
  assert.deepEqual(validate(schema, baseline), [],
    'pre-Phase-3 placeholder Blueprint validates unchanged');
  var filled = clone(baseline);
  filled.elementor_knowledge_version =
    mapper.knowledgeVersionRecord(pack);
  assert.deepEqual(validate(schema, filled), [],
    'filled record validates under schema_version 1.0');
  assert.equal(filled.schema_version, '1.0');
});

test('B5 schema rejects pack version without baseline provenance', function () {
  var baseline = JSON.parse(fs.readFileSync(path.join(__dirname,
    'baseline-blueprint.json'), 'utf8'));
  var claim = clone(baseline);
  claim.elementor_knowledge_version = {
    status: 'recorded', kind: 'derived', evidence: 'Source',
    confidence: 'High', reason: 'Trust me.',
    pack_version: pack.identity.pack_version,
    pack_schema_version: '1.0',
    fingerprint: { algorithm: 'sha256',
      value: pack.identity.fingerprint.value }
    /* baseline_elementor_version / _pro_version / baseline_status
     * deliberately missing */
  };
  var errors = validate(schema, claim);
  assert.ok(errors.length > 0,
    'provenance-free pack version claim must be rejected');
  var wrongStatus = clone(baseline);
  wrongStatus.elementor_knowledge_version =
    mapper.knowledgeVersionRecord(pack);
  wrongStatus.elementor_knowledge_version.baseline_status =
    'verified-for-target';
  assert.ok(validate(schema, wrongStatus).length > 0,
    'baseline can never claim verified-for-target');
  var extVersion = clone(baseline);
  extVersion.elementor_knowledge_version =
    mapper.knowledgeVersionRecord(pack);
  extVersion.elementor_knowledge_version.pack_version = '0.0.02';
  assert.ok(validate(schema, extVersion).length > 0,
    'extension version is not a pack version');
});

test('B6 pack update discipline documented, no client-live step', function () {
  var ext = fs.readFileSync(path.join(ROOT, 'extension',
    'README.md'), 'utf8');
  var sch = fs.readFileSync(path.join(ROOT, 'schemas',
    'README.md'), 'utf8');
  [ext, sch].forEach(function (doc) {
    assert.ok(/dev or explicitly authorized environment|dev\/authorized environment/.test(doc));
    assert.ok(/never\s+from a client live site|No step touches a client\s+live site/.test(doc));
    assert.ok(/distill-knowledge\.js/.test(doc));
    assert.ok(/fingerprint/.test(doc));
    assert.ok(/pack_schema_version/.test(doc));
    assert.ok(/unverified.for.target|unverified-for-target/.test(doc));
    assert.ok(/phase3-groups-a-b\.test\.js/.test(doc),
      'discipline names the A3 integrity test to update');
  });
  assert.ok(/no\s+update channel is built/.test(ext));
  /* Every documented step traces to an existing file. */
  ['tools/distill-knowledge.js',
    'tests/capture/phase3-groups-a-b.test.js',
    'knowledge-pack/meta.json',
    'docs/validation-status.md'].forEach(function (rel) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), rel + ' exists');
  });
});

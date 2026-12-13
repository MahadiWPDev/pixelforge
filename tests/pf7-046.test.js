'use strict';
/* PF7-046 Canonical Design Blueprint (cloning plan
 * Phase 1): stable element IDs deterministic from
 * section index + element path + type, per-property
 * confidence and evidence for size, spacing, typography,
 * colour, image box, radius and animation, three layers
 * capture/blueprint/build-spec summary in prompt and
 * report, deterministic measurement statement, Brain
 * updated per plan phases with the owner brain thinking
 * example. Version 0.0.44. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var db = require(path.join(ROOT, 'extension',
  'design-blueprint.js'));

function measuredSection() {
  return { id: 'sec-1', suggested_name: 'Hero',
    type: 'hero', confidence: 0.95,
    confidence_level: 'High',
    root: { id: 'root', type: 'container', tag: 'section',
      text: '', class_names: [], children: [
        { id: 'h', type: 'heading', tag: 'h1',
          text: 'Move with care', class_names: [],
          children: [],
          bbox: { x: 24, y: 80, width: 700, height: 60 },
          styles: { 'font-family': 'Inter, sans-serif',
            'font-size': '56px', 'font-weight': '800',
            'line-height': '64px',
            'letter-spacing': '-1px',
            'text-align': 'left',
            color: 'rgb(10, 20, 30)',
            'background-color': 'rgba(0, 0, 0, 0)',
            'margin-top': '0px', 'margin-right': '0px',
            'margin-bottom': '16px', 'margin-left': '0px',
            'padding-top': '0px', 'padding-right': '0px',
            'padding-bottom': '0px', 'padding-left': '0px',
            'border-top-left-radius': '0px',
            'border-top-right-radius': '0px',
            'border-bottom-right-radius': '0px',
            'border-bottom-left-radius': '0px',
            'transition-duration': '300ms',
            'transition-timing-function':
              'cubic-bezier(.22,1,.36,1)' },
          box_model: { margin: [0, 0, 16, 0],
            padding: [0, 0, 0, 0] },
          evidence: { bbox: 'Measured',
            styles: 'Measured', box_model: 'Measured' } },
        { id: 'img', type: 'image', tag: 'img', text: '',
          class_names: [], children: [],
          bbox: { x: 24, y: 160, width: 364, height: 180 },
          styles: { 'object-fit': 'cover',
            'object-position': '50% 50%',
            'border-top-left-radius': '18px',
            'border-top-right-radius': '18px',
            'border-bottom-right-radius': '0px',
            'border-bottom-left-radius': '0px',
            'transition-duration': '0s',
            'animation-name': 'none',
            'animation-duration': '0s' },
          media: { src: 'x.jpg',
            intrinsic: { width: 1600, height: 900 } },
          evidence: { bbox: 'Measured',
            styles: 'Measured' } },
        { id: 'bare', type: 'paragraph', tag: 'p',
          text: 'No styles captured', class_names: [],
          children: [], styles: {} }
      ],
      bbox: { x: 0, y: 0, width: 1140, height: 600 },
      styles: { 'background-color': 'rgb(255, 255, 255)',
        color: 'rgb(0, 0, 0)' },
      box_model: { margin: [0, 0, 0, 0],
        padding: [80, 24, 80, 24] },
      evidence: { bbox: 'Measured', styles: 'Measured',
        box_model: 'Measured' } } };
}

test('PF7-046 stable IDs deterministic from section ' +
  'index, path and type', function () {
  assert.equal(db.stableElementId(0, [], 'container'),
    'pf-s01-root-container');
  assert.equal(db.stableElementId(0, [0, 2], 'heading'),
    'pf-s01-0-2-heading');
  assert.equal(db.stableElementId(9, [1], 'button'),
    'pf-s10-1-button');
  assert.equal(db.stableElementId('header', [1], 'button'),
    'pf-header-1-button');
  /* Same input, same ID; different path, different ID. */
  assert.equal(db.stableElementId(2, [3, 1], 'card'),
    db.stableElementId(2, [3, 1], 'card'));
  assert.notEqual(db.stableElementId(2, [3, 1], 'card'),
    db.stableElementId(2, [3, 2], 'card'));
  var design = db.buildFromSections(
    [measuredSection(), measuredSection()]);
  var ids = design.elements.map(function (e) {
    return e.stable_id;
  });
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(design.summary.duplicate_stable_ids, 0);
  assert.equal(design.summary.unique_stable_ids,
    ids.length);
  assert.equal(design.sections[1].stable_root_id,
    'pf-s02-root-container');
});

test('PF7-046 per-property confidence and evidence',
  function () {
    var design = db.buildFromSections(
      [measuredSection()]);
    var byId = {};
    design.elements.forEach(function (e) {
      byId[e.source_id] = e;
    });
    var h = byId.h.properties;
    assert.deepEqual(Object.keys(h), db.PROPERTY_KEYS);
    assert.equal(h.size.confidence, 1);
    assert.equal(h.size.evidence, 'Measured');
    assert.equal(h.size.value.width_px, 700);
    assert.equal(h.spacing.confidence, 0.98);
    assert.equal(h.spacing.value.margin.bottom, 16);
    assert.equal(h.typography.confidence, 0.95);
    assert.equal(h.typography.value.font_size, '56px');
    assert.equal(h.colour.evidence, 'Measured');
    assert.equal(h.radius.value.pattern, 'none');
    assert.equal(h.animation.value.present, true);
    assert.equal(h.animation.value.transition_duration,
      '300ms');
    assert.equal(h.animation.value.transition_easing,
      'cubic-bezier(.22,1,.36,1)');
    /* Image box applies only to images. */
    assert.equal(h.image_box.applicable, false);
    assert.equal(h.image_box.confidence, null);
    var img = byId.img.properties;
    assert.equal(img.image_box.applicable, true);
    assert.equal(img.image_box.value.displayed_width_px,
      364);
    assert.equal(img.image_box.value.aspect_ratio, 2.02);
    assert.equal(img.image_box.value.object_fit, 'cover');
    assert.equal(img.image_box.value.intrinsic_width_px,
      1600);
    assert.ok(img.image_box.confidence >= 0.9);
    assert.match(img.radius.value.pattern, /2 corner/);
    /* Measured no-animation is high confidence none,
     * never invented motion. */
    assert.equal(img.animation.value.present, false);
    assert.equal(img.animation.confidence, 0.95);
    /* Missing capture is Not Detected at confidence 0. */
    var bare = byId.bare.properties;
    db.PROPERTY_KEYS.forEach(function (key) {
      if (key === 'image_box') return;
      assert.equal(bare[key].evidence, 'Not Detected',
        key);
      assert.equal(bare[key].confidence, 0, key);
    });
    /* Authored-only values are Source CSS, not Measured. */
    var authored = db.propertyRecords({
      type: 'heading', tag: 'h2', children: [],
      styles: {},
      inline_style: { declarations: {
        'font-size': '48px', color: 'rgb(1, 2, 3)',
        'border-radius': '12px 12px 0 0',
        'transition-duration': '500ms',
        width: '50%', 'margin-bottom': '16px' } } });
    assert.equal(authored.size.evidence, 'Source CSS');
    assert.equal(authored.spacing.evidence, 'Source CSS');
    assert.equal(authored.typography.evidence,
      'Source CSS');
    assert.equal(authored.colour.evidence, 'Source CSS');
    assert.equal(authored.radius.evidence, 'Source CSS');
    assert.equal(authored.animation.evidence,
      'Source CSS');
    assert.equal(db.normalizeEvidence('Source'),
      'Source CSS');
    assert.equal(db.normalizeEvidence(
      { label: 'Not Detected' }), 'Not Detected');
  });

test('PF7-046 three layers, counts, deterministic, ' +
  'capture never mutated', function () {
  var blueprint = { capture_id: 'cap-1',
    schema_version: '1.0', capture_status: 'complete',
    header: null, footer: null,
    pages: [{ sections: [measuredSection()] }] };
  var before = JSON.stringify(blueprint);
  var design = db.buildDesignBlueprint(blueprint);
  var again = db.buildDesignBlueprint(
    JSON.parse(before));
  assert.equal(JSON.stringify(blueprint), before);
  assert.equal(JSON.stringify(design),
    JSON.stringify(again));
  assert.equal(design.layers.capture.file, 'capture.json');
  assert.equal(design.layers.blueprint.file,
    'blueprint.json');
  assert.equal(design.layers.build_spec.file,
    'build-spec.json');
  assert.match(design.layers.capture.rule,
    /never overwritten/);
  assert.equal(design.layers.capture.elements, 4);
  assert.equal(design.layers.capture
    .source_ids_preserved, 4);
  assert.equal(design.summary.elements, 4);
  assert.equal(design.summary.property_records, 25);
  assert.equal(design.summary.not_applicable_records, 3);
  assert.equal(design.summary.by_property.image_box
    .applicable, 1);
  assert.ok(design.summary.by_evidence.Measured > 0);
  assert.ok(design.summary.by_evidence['Not Detected'] >
    0);
  assert.equal(design.layers.build_spec.build_targets
    .headings, 1);
  assert.equal(design.layers.build_spec.build_targets
    .images, 1);
  assert.match(design.deterministic_measurement,
    /deterministic code, not AI guessing/);
  var lines = db.summaryLines(design).join('\n');
  assert.match(lines, /DESIGN BLUEPRINT \(PF7-046/);
  assert.match(lines, /capture\.json raw evidence/);
  assert.match(lines, /blueprint\.json canonical/);
  assert.match(lines, /build-spec\.json Elementor/);
  assert.match(lines, /Stable element IDs: 4 unique of 4/);
  assert.match(lines, /Per-property confidence/);
  assert.match(lines, /image box 1 applicable/);
  assert.match(lines,
    /Deterministic measurement statement/);
  assert.doesNotMatch(lines, /—|–/);
});

function promptContext() {
  var harness = require('./capture/knowledge-harness');
  var assetHarness = require('./capture/asset-harness');
  global.PixelForgeMapper = require(path.join(ROOT,
    'extension', 'mapper.js'));
  global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
  require(path.join(ROOT, 'extension', 'privacy.js'));
  global.PixelForgeAssets = require(path.join(ROOT,
    'extension', 'asset-library.js'));
  global.PixelForgeDecisionPlaybook = require(path.join(
    ROOT, 'extension', 'decision-playbook.js'));
  global.PixelForgeBrain = require(path.join(ROOT,
    'extension', 'brain-architect.js'));
  global.PixelForgeDesignBlueprint = db;
  var prompt = require(path.join(ROOT, 'extension',
    'prompt-generator.js'));
  var pack = harness.loadRuntimePack();
  var bp = JSON.parse(JSON.stringify(
    assetHarness.fabricatedAssetBlueprint()));
  bp.header = null; bp.footer = null;
  bp.pages[0].sections = [measuredSection()];
  return { prompt: prompt, pack: pack, bp: bp };
}

test('PF7-046 prompt and report carry blueprint ' +
  'summary counts and updated Brain', function () {
  var c = promptContext();
  var text = c.prompt.generateSectionPrompt(c.bp,
    c.pack, { now: '2026-12-13T21:40:00.000Z' });
  assert.match(text, /DESIGN BLUEPRINT \(PF7-046/);
  assert.match(text, /Three layers: capture\.json/);
  assert.match(text, /blueprint\.json canonical/);
  assert.match(text, /build-spec\.json Elementor/);
  assert.match(text, /Stable element IDs: \d+ unique of/);
  assert.match(text, /pf-s01-root-container/);
  assert.match(text, /Per-property confidence/);
  assert.match(text, /size \d+ applicable/);
  assert.match(text, /animation \d+ applicable/);
  assert.match(text, new RegExp(
    'Deterministic measurement statement: measurement ' +
    'is deterministic code, not AI guessing'));
  /* Brain updated per plan plus owner example. */
  assert.match(text, /Cloning plan brain \(PF7-046/);
  assert.match(text, /Phase 1 measure like the browser/);
  assert.match(text, /Phase 2 the brain decides/);
  assert.match(text, /Phase 3 build with the loop/);
  assert.match(text, /Phase 4 knowledge compounds/);
  assert.match(text, /Phase 5 proof standard/);
  assert.match(text, /Owner brain thinking example/);
  assert.match(text, /third-person designer thinking/);
  assert.match(text, /section structure and exact counts/);
  assert.match(text, /limitation/);
  assert.match(text, /minimal, light and fast/);
  assert.match(text, /animation smooth/);
  assert.match(text, /BRAIN ARCHITECT \(PF7-045/);
  assert.doesNotMatch(text, /—|–/);
  var combined = c.prompt.generateCombinedPrompt(c.bp,
    c.pack, { now: '2026-12-13T21:40:00.000Z' });
  assert.match(combined.text, /DESIGN BLUEPRINT \(PF7-046/);
  assert.match(combined.text, /Cloning plan brain/);
  /* Scan report summary. */
  var report = require(path.join(ROOT, 'extension',
    'scan-report.js'));
  var reportText = report.buildReport(c.bp,
    { scope: 'section',
      generated_at: '2026-12-13T21:40:00.000Z' });
  assert.match(reportText, /DESIGN BLUEPRINT \(PF7-046/);
  assert.match(reportText, /Three layers: capture\.json/);
  assert.match(reportText, /Stable element IDs:/);
  assert.match(reportText, /Per-property confidence/);
  assert.match(reportText,
    /Deterministic measurement statement/);
  assert.doesNotMatch(reportText, /—|–/);
  /* Playbook carries the same brain update. */
  var playbook = require(path.join(ROOT, 'extension',
    'decision-playbook.js')).playbookLines().join('\n');
  assert.match(playbook, /Canonical Design Blueprint/);
  assert.match(playbook, /Owner example, every section/);
  assert.match(playbook, /third-person designer thinking/);
});

test('PF7-046 popup and pill load order, version ' +
  '0.0.44, previous features kept', function () {
  var html = fs.readFileSync(path.join(ROOT,
    'extension', 'popup.html'), 'utf8');
  assert.ok(html.indexOf('brain-architect.js') !== -1 &&
    html.indexOf('brain-architect.js') <
      html.indexOf('design-blueprint.js') &&
    html.indexOf('design-blueprint.js') <
      html.indexOf('prompt-generator.js') &&
    html.indexOf('design-blueprint.js') <
      html.indexOf('scan-report.js'));
  var sw = fs.readFileSync(path.join(ROOT, 'extension',
    'background', 'service-worker.js'), 'utf8');
  assert.ok(sw.indexOf("'brain-architect.js'") !== -1 &&
    sw.indexOf("'brain-architect.js'") <
      sw.indexOf("'design-blueprint.js'") &&
    sw.indexOf("'design-blueprint.js'") <
      sw.indexOf("'prompt-generator.js'") &&
    sw.indexOf("'design-blueprint.js'") <
      sw.indexOf("'scan-report.js'"));
  /* Previous features still wired, nothing deleted. */
  ['brain-architect.js', 'decision-playbook.js',
   'css-elementor-map.js', 'box-model-audit.js',
   'detail-audit.js', 'accuracy-engine.js',
   'confidence-gate.js', 'mapper.js',
   'prompt-generator.js', 'scan-report.js',
   'section-map.js'].forEach(function (f) {
    assert.ok(fs.existsSync(path.join(ROOT,
      'extension', f)), f);
    assert.ok(html.indexOf(f) !== -1, f + ' in popup');
  });
  var manifest = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
  var capture = fs.readFileSync(path.join(ROOT,
    'extension', 'content', 'capture.js'), 'utf8');
  assert.match(capture, /EXTENSION_VERSION = '0\.0\.44'/);
  var readme = fs.readFileSync(path.join(ROOT,
    'extension', 'README.md'), 'utf8');
  assert.match(readme, /Current release: 0\.0\.44/);
  assert.match(readme, /What is new in 0\.0\.42/);
  assert.match(readme, /Canonical Design Blueprint/);
});

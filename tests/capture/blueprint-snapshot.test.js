'use strict';
/* A4: baseline Blueprint snapshot (baseline-blueprint.json), captured from
 * the fabricated page, with capture_id and capture_environment.captured_at
 * normalised. Regenerated deliberately for the Phase 1 Groups B/C shape
 * change (2026-12-10): additive capture_environment, containers, derived
 * placeholders, confidence_summary, per-component/section evidence and
 * confidence_level, generated limitations, unique section ids.
 * Regenerated again for Groups D/E/F (2026-12-10): capture_status +
 * capture_record, per-component selector_evidence/child_ids/depth/
 * attributes, media/background/accessible_name where applicable, and
 * the expanded computed-style set. Regenerated again for Groups
 * G/H/I (2026-12-10): per-component box_model/geometry, container
 * layout and layout_item, inline_style where present, filled
 * page_geometry, and a geometry-consistent fabricated page.
 * Regenerated again for Groups R/S (2026-12-10): additive
 * capture_qa self-checks at the end of capture. Regenerated again
 * for Phase 2 Groups A-D (2026-12-10): additive responsive_capture
 * not-run record in every base capture (B4). Regenerated again
 * for Phase 2 Groups M-P (2026-12-10): capture_qa gains the 9
 * responsive checks (21 total), and the snapshot now also carries
 * the E-L root-measure expansion and responsive not-run inner
 * records that landed after the A-D regeneration. These
 * tests assert the CURRENT top-level, section and
 * component keys so a Phase 1 change that drops or renames a key fails
 * here and must update the snapshot deliberately, in the same change,
 * with the reason recorded in the phase-1 todo evidence note.
 *
 * Regenerate (only on a deliberate shape change):
 *   node -e "...loadCapture(buildFabricatedPage()).capture.run('capture')..."
 * See tests/README.md for the exact command. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var buildFabricatedPage = require('./fabricated-page').buildFabricatedPage;
var loadCapture = require('./load-capture').loadCapture;

var snapshot = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'baseline-blueprint.json'), 'utf8'));

function sortedKeys(obj) { return Object.keys(obj).sort(); }

function allComponents(bp) {
  var out = [];
  function walk(comp) {
    out.push(comp);
    comp.children.forEach(walk);
  }
  if (bp.header) walk(bp.header.root);
  bp.pages[0].sections.forEach(function (s) { walk(s.root); });
  if (bp.footer) walk(bp.footer.root);
  return out;
}

var BASE_COMPONENT_KEYS = [
  'attributes', 'bbox', 'box_model', 'child_ids', 'children',
  'class_names', 'confidence', 'confidence_level', 'depth', 'detail',
  'elementor_mapping', 'evidence', 'geometry', 'href', 'id',
  'parent_id', 'pseudo_status', 'role', 'selector_evidence', 'styles',
  'tag', 'text', 'type'
];

test('snapshot top-level keys are the current Blueprint shape', function () {
  assert.deepEqual(sortedKeys(snapshot), [
    'assets', 'capture_environment', 'capture_id', 'capture_qa',
    'capture_record',
    'capture_status', 'confidence_summary',
    'css_translations', 'design_tokens', 'elementor_environment',
    'elementor_knowledge_version', 'exports', 'fonts', 'footer', 'header',
    'interactions', 'landmark_detection', 'limitations',
    'mapping_decisions', 'overlays', 'page_geometry',
    'pages', 'responsive_capture', 'schema_version',
    'screenshots', 'source', 'viewports'
  ]);
  assert.equal(snapshot.schema_version, '1.0');
  assert.equal(snapshot.capture_id, 'pf-baseline-normalised');
  assert.equal(snapshot.capture_environment.captured_at,
    '2026-12-10T00:00:00.000Z');
  assert.deepEqual(sortedKeys(snapshot.source), ['title', 'url']);
  assert.deepEqual(sortedKeys(snapshot.viewports[0]),
    ['device_pixel_ratio', 'height', 'name', 'note', 'width']);
  assert.deepEqual(sortedKeys(snapshot.design_tokens), [
    'buttons', 'color_roles', 'colors', 'icon_family', 'icons', 'radius',
    'section_paddings', 'shadows', 'spacing', 'spacing_exceptions',
    'type_scale', 'typography', 'widths'
  ]);
  assert.deepEqual(sortedKeys(snapshot.pages[0]), ['sections', 'source_path']);
  assert.ok(Array.isArray(snapshot.assets));
  assert.ok(Array.isArray(snapshot.limitations));
});

test('snapshot section keys (header, page sections, footer)', function () {
  var expected = [
    'alignment', 'background', 'background_analysis', 'bbox', 'border',
    'boundary', 'child_ids', 'component_count', 'confidence',
    'confidence_level', 'content_width', 'dom_root', 'elementor_mapping',
    'evidence', 'gap', 'height', 'id', 'interactions_animations',
    'layout_direction', 'mapping_recommendation', 'margin', 'name_basis',
    'padding', 'position_overflow', 'responsive_variations', 'root',
    'root_index', 'screenshot_ref', 'shadow', 'suggested_name', 'type',
    'width'
  ];
  /* Header/footer additionally carry Group M selection + structure. */
  var landmarkExpected = expected.concat(['selection', 'structure']).sort();
  assert.deepEqual(sortedKeys(snapshot.header), landmarkExpected);
  assert.deepEqual(sortedKeys(snapshot.footer), landmarkExpected);
  snapshot.pages[0].sections.forEach(function (section) {
    assert.deepEqual(sortedKeys(section), expected);
  });
  assert.equal(snapshot.header.type, 'header');
  assert.equal(snapshot.footer.type, 'footer');
  assert.deepEqual(snapshot.pages[0].sections.map(function (s) { return s.type; }),
    ['hero', 'card-group', 'form']);
});

test('snapshot component keys: base set plus img/form/root extras only', function () {
  var components = allComponents(snapshot);
  assert.equal(components.length, 38);
  components.forEach(function (comp) {
    var extra = sortedKeys(comp).filter(function (key) {
      return BASE_COMPONENT_KEYS.indexOf(key) === -1;
    });
    /* Conditional extras only: media/accessible_name on media and
     * named elements, background where a background exists, form
     * structure, root measure, text_truncated flag. */
    var allowed = ['accessible_name', 'alt', 'asset_refs', 'background',
      'form', 'hifi', 'inline_style', 'layout', 'layout_item', 'measure',
      'media', 'overlays', 'poster', 'pseudo', 'shadow', 'src',
      'text_truncated'];
    extra.forEach(function (key) {
      assert.ok(allowed.indexOf(key) !== -1,
        comp.id + ' <' + comp.tag + '> has unexpected key ' + key);
    });
    if (comp.tag === 'img') {
      assert.ok('media' in comp && 'src' in comp && 'alt' in comp,
        comp.id + ' img carries media record');
    }
    if (comp.parent_id === null) {
      assert.ok('measure' in comp, comp.id + ' root carries measure');
    }
    BASE_COMPONENT_KEYS.forEach(function (key) {
      assert.ok(key in comp, comp.id + ' missing ' + key);
    });
    assert.deepEqual(sortedKeys(comp.bbox), ['height', 'width', 'x', 'y']);
  });
  /* Parent links resolve inside the snapshot. */
  var ids = {};
  components.forEach(function (c) { ids[c.id] = true; });
  components.forEach(function (c) {
    if (c.parent_id !== null) assert.ok(ids[c.parent_id], c.id + ' parent');
  });
});

test('fresh fabricated capture matches the snapshot shape exactly', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var bp = await loaded.capture.run('capture');
  assert.deepEqual(sortedKeys(bp), sortedKeys(snapshot),
    'top-level keys drifted from baseline; update snapshot deliberately');
  assert.deepEqual(
    bp.pages[0].sections.map(function (s) { return sortedKeys(s); }),
    snapshot.pages[0].sections.map(function (s) { return sortedKeys(s); }));
  var fresh = allComponents(bp);
  var base = allComponents(snapshot);
  assert.equal(fresh.length, base.length);
  fresh.forEach(function (comp, i) {
    assert.deepEqual(sortedKeys(comp), sortedKeys(base[i]),
      comp.id + ' key drift vs baseline');
    assert.equal(comp.type, base[i].type, comp.id + ' type drift');
    assert.equal(comp.tag, base[i].tag, comp.id + ' tag drift');
  });
  assert.deepEqual(sortedKeys(bp.design_tokens), sortedKeys(snapshot.design_tokens));
  assert.deepEqual(bp.limitations, snapshot.limitations);
});

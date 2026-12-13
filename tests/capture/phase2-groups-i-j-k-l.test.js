'use strict';
/* Phase 2 Groups I-L: layout-change classification, header/nav
 * behaviour and user-opened states, Elementor breakpoint mapping,
 * and width/state screenshots. Fabricated data, fake debugger and
 * scripted runners only (LV, not CV). Owner decisions: D3 the user
 * opens states by hand and the extension never clicks; D4 width
 * screenshots at key widths only, viewport plus header; D6 a
 * confirmed non-aligned threshold records a scoped CSS media query
 * recommendation with no CSS generated in Phase 2. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..', '..');
var responsive = require(path.join(ROOT, 'extension', 'responsive.js'));
var harness = require('./responsive-harness');
var stub = require('./dom-stub');
var loadCapture = require('./load-capture').loadCapture;
var validate = require('./schema-validator').validate;
var schema = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'schemas', 'blueprint.schema.json'), 'utf8'));
var screenshots = require(path.join(ROOT, 'extension',
  'screenshots.js'));
var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));

function loadPack() {
  global.window = globalThis;
  require(path.join(ROOT, 'extension', 'knowledge',
    'pack-knowledge.js'));
  for (var i = 1; i <= 15; i++) /* chunk count synced with PF_PACK.knowledge_files (Phase 3 C) */ {
    require(path.join(ROOT, 'extension', 'knowledge',
      'pack-widgets-' + i + '.js'));
  }
  return globalThis.PF_PACK;
}
var pack = loadPack();

function descriptor(keyId, componentId, type, reasons, opts) {
  opts = opts || {};
  return {
    key_id: keyId, component_id: componentId,
    section_id: opts.section_id || 'sec-1',
    section_type: opts.section_type || 'hero',
    root_index: opts.root_index !== undefined ? opts.root_index : 1,
    type: type, tag: opts.tag || 'div', role: opts.role || 'generic',
    selector_evidence: opts.selector || ('body > .' + keyId),
    selection_reasons: reasons,
    anchor: { class_names: opts.class_names || [] }
  };
}

function entry(desc, measure, opts) {
  opts = opts || {};
  return {
    key_id: desc.key_id, component_id: desc.component_id,
    section_id: desc.section_id, root_index: desc.root_index,
    type: desc.type, tag: desc.tag, role: desc.role,
    selection_reasons: desc.selection_reasons,
    selector_evidence: desc.selector_evidence,
    expected_selector_evidence: desc.selector_evidence,
    present: opts.present !== false,
    visibility_state: opts.visibility_state || 'visible',
    hidden_by: opts.hidden_by || null,
    measure: Object.assign({
      width: 300, height: 100, x: 0, y: 0,
      padding_top: '0px', padding_right: '0px',
      padding_bottom: '0px', padding_left: '0px',
      margin_top: '0px', margin_right: '0px',
      margin_bottom: '0px', margin_left: '0px',
      gap: '24px', flex_direction: 'row', flex_wrap: 'nowrap',
      font_size: '16px', line_height: '24px',
      letter_spacing: 'normal', text_align: 'start',
      display: 'block', visibility: 'visible',
      position: 'static', order: '0',
      justify_content: 'normal', align_items: 'normal',
      grid_template_columns: 'none',
      overflow_x: 'visible', overflow_y: 'visible',
      border_radius: '0px', object_fit: 'fill',
      object_position: '50% 50%'
    }, measure || {}),
    children_positions: opts.children_positions ||
      { children: [], child_count: 0, truncated_count: 0, cap: 24 },
    text_metrics: opts.text_metrics || {
      font_size: (measure && measure.font_size) || '16px',
      line_count: 1,
      truncation: { detected: false, mechanism: null }
    },
    width_ratio: opts.width_ratio !== undefined
      ? opts.width_ratio : 0.5,
    evidence: 'Measured', confidence_level: 'Medium'
  };
}

function detect(widths, byWidth, selection, extra) {
  return responsive.detectLayoutChanges(Object.assign({
    widths: widths,
    componentsByWidth: byWidth,
    rootsByWidth: {},
    pageGeometryByWidth: {},
    selection: { selection: selection || [] },
    visibilityChanges: [],
    recordsMeta: {}
  }, extra || {}));
}

function findChange(changes, property, keyId) {
  return changes.filter(function (c) {
    return c.property === property &&
      (keyId === undefined || c.key_id === keyId);
  })[0];
}

/* ---------------- I1: exact detection, tolerance ---------------- */

test('I1 identical widths emit nothing; tolerance boundary held', function () {
  var desc = descriptor('k-h1', 'cmp-h1', 'heading',
    ['heading'], { tag: 'h1' });
  var same = detect([1440, 1024, 768], {
    1440: [entry(desc, { font_size: '48px' })],
    1024: [entry(desc, { font_size: '48px' })],
    768: [entry(desc, { font_size: '48.4px' })]
  }, [desc]);
  assert.equal(same.changes.length, 0,
    'identical and sub-tolerance (0.4px font) widths emit nothing');
  var stepped = detect([1440, 1024], {
    1440: [entry(desc, { font_size: '48px' })],
    1024: [entry(desc, { font_size: '32px' })]
  }, [desc]);
  var change = findChange(stepped.changes, 'font_size');
  assert.ok(change, 'exact known change detected');
  assert.equal(change.from_value, '48px');
  assert.equal(change.to_value, '32px');
  assert.equal(change.last_width_before, 1440);
  assert.equal(change.first_width_after, 1024);
  assert.equal(change.category, 'typography');
  assert.equal(change.classification, 'step');
  assert.ok(!('exact_value' in change),
    'no exact breakpoint claimed from sampled widths');
});

/* ---------------- I2/J1: header, nav modes ---------------- */

test('I2/J1 nav mode per width, one bounded transition, ambiguous Low', function () {
  var nav = descriptor('k-nav', 'cmp-nav', 'nav',
    ['nav-container'], { tag: 'nav', role: 'navigation',
      section_id: 'sec-0', section_type: 'header', root_index: 0 });
  var toggle = descriptor('k-toggle', 'cmp-toggle', 'button',
    ['nav-toggle'], { tag: 'button', section_id: 'sec-0',
      section_type: 'header', root_index: 0 });
  var logo = descriptor('k-logo', 'cmp-logo', 'image', ['logo'],
    { tag: 'img', section_id: 'sec-0', section_type: 'header',
      root_index: 0 });
  var cta = descriptor('k-cta', 'cmp-cta', 'button',
    ['header-cta'], { tag: 'a', section_id: 'sec-0',
      section_type: 'header', root_index: 0 });
  function at(width, navVisible, toggleVisible, logoWidth, ctaVisible) {
    return [
      entry(nav, { height: width > 768 ? 40 : 0 },
        { visibility_state: navVisible ? 'visible' : 'hidden',
          measure: undefined }),
      entry(toggle, {},
        { visibility_state: toggleVisible ? 'visible' : 'hidden' }),
      entry(logo, { width: logoWidth, height: 40, x: 24, y: 16 }),
      entry(cta, {},
        { visibility_state: ctaVisible ? 'visible' : 'hidden' })
    ].map(function (e, i) {
      if (i === 0) e.measure.height = width > 768 ? 40 : 0;
      return e;
    });
  }
  var result = detect([1440, 1024, 768, 375], {
    1440: at(1440, true, false, 180, true),
    1024: at(1024, true, false, 180, true),
    768: at(768, false, true, 120, false),
    375: at(375, false, true, 120, false)
  }, [nav, toggle, logo, cta], {
    headerSectionId: 'sec-0', headerRootIndex: 0,
    recordsMeta: { 0: { section_id: 'sec-0',
      section_type: 'header', selector_evidence: 'body > header' } },
    rootsByWidth: {
      1440: [{ index: 0, measure: { height: 80 } }],
      1024: [{ index: 0, measure: { height: 80 } }],
      768: [{ index: 0, measure: { height: 60 } }],
      375: [{ index: 0, measure: { height: 60 } }]
    }
  });
  assert.deepEqual(result.nav_modes.map(function (n) {
    return n.mode;
  }), ['full-nav', 'full-nav', 'toggle', 'toggle']);
  var navChanges = result.changes.filter(function (c) {
    return c.property === 'nav_mode';
  });
  assert.equal(navChanges.length, 1, 'one bounded transition');
  assert.equal(navChanges[0].last_width_before, 1024);
  assert.equal(navChanges[0].first_width_after, 768);
  assert.equal(navChanges[0].classification, 'nav-mode-transition');
  assert.equal(navChanges[0].category, 'header-nav');
  assert.ok(findChange(result.changes, 'logo_width'),
    'logo size change recorded');
  assert.ok(findChange(result.changes, 'header_root_height'),
    'header height change recorded');
  var ambiguous = responsive.deriveNavModes({
    widths: [768],
    componentsByWidth: { 768: [
      entry(nav, {}), entry(toggle, {})
    ] },
    selection: { selection: [nav, toggle] }
  });
  assert.equal(ambiguous[0].mode, 'ambiguous');
  assert.equal(ambiguous[0].confidence_level, 'Low');
  var none = responsive.deriveNavModes({
    widths: [768], componentsByWidth: { 768: [] },
    selection: { selection: [] }
  });
  assert.equal(none[0].mode, 'not-detected');
  assert.equal(none[0].evidence, 'Not Detected');
});

/* ---------------- I3: grid/flex/footer ---------------- */

test('I3 grid columns, flex wrap/direction, footer stacking', function () {
  var grid = descriptor('k-grid', 'cmp-grid', 'card-group',
    ['card-grid']);
  var footer = descriptor('k-footer', 'cmp-footer', 'footer',
    ['footer-root'], { section_id: 'sec-4',
      section_type: 'footer', root_index: 4 });
  function kids(xs) {
    return { children: xs.map(function (x, i) {
      return { index: i, x: x, y: 0, width: 300, height: 100 };
    }), child_count: xs.length, truncated_count: 0, cap: 24 };
  }
  var result = detect([1440, 768, 375], {
    1440: [
      entry(grid, { display: 'grid',
        grid_template_columns: '300px 300px 300px' },
        { children_positions: kids([0, 324, 648]) }),
      entry(footer, { flex_direction: 'row' },
        { children_positions: kids([0, 400]) })
    ],
    768: [
      entry(grid, { display: 'grid',
        grid_template_columns: '300px 300px' },
        { children_positions: kids([0, 324]) }),
      entry(footer, { flex_direction: 'row' },
        { children_positions: kids([0, 400]) })
    ],
    375: [
      entry(grid, { display: 'grid',
        grid_template_columns: '300px', flex_wrap: 'wrap' },
        { children_positions: kids([0]) }),
      entry(footer, { flex_direction: 'column' },
        { children_positions: kids([0]) })
    ]
  }, [grid, footer]);
  var categories = result.changes.map(function (c) {
    return c.property + ':' + c.category;
  });
  assert.ok(result.changes.some(function (c) {
    return c.category === 'grid-flex';
  }), 'grid/flex category present: ' + categories.join(', '));
  assert.ok(result.changes.some(function (c) {
    return c.category === 'footer-layout';
  }), 'footer layout category present: ' + categories.join(', '));
});

/* ---------------- I4: fluid collapse + stepped ---------------- */

test('I4 fluid run collapses to one record; stepped stays stepped', function () {
  var desc = descriptor('k-h1', 'cmp-h1', 'heading', ['heading'],
    { tag: 'h1' });
  var widths = [1440, 1200, 1024, 768, 480, 375];
  var sizes = ['64px', '56px', '48px', '40px', '32px', '28px'];
  var byWidth = {};
  widths.forEach(function (w, i) {
    byWidth[w] = [entry(desc, { font_size: sizes[i],
      padding_top: w > 768 ? '80px' : '40px' })];
  });
  var result = detect(widths, byWidth, [desc]);
  var fluid = result.changes.filter(function (c) {
    return c.classification === 'fluid';
  });
  assert.equal(fluid.length, 1, 'one fluid record, not a stack');
  assert.equal(fluid[0].property, 'font_size');
  assert.ok(fluid[0].observed_range);
  assert.equal(fluid[0].observed_range.intervals.length, 5);
  var padding = result.changes.filter(function (c) {
    return c.property === 'padding_top';
  });
  assert.equal(padding.length, 1);
  assert.equal(padding[0].classification, 'step');
});

/* ---------------- I5: visibility/overflow/button/form/image --- */

test('I5 overflow onset, button full width, image crop, no form values', function () {
  var btn = descriptor('k-btn', 'cmp-btn', 'button', ['button'],
    { tag: 'a' });
  var img = descriptor('k-img', 'cmp-img', 'image', ['hero-image'],
    { tag: 'img' });
  var form = descriptor('k-form', 'cmp-form', 'form',
    ['form-container'], { tag: 'form' });
  var result = detect([1440, 375], {
    1440: [
      entry(btn, {}, { width_ratio: 0.2 }),
      entry(img, { object_fit: 'cover' }),
      entry(form, { flex_direction: 'row' })
    ],
    375: [
      entry(btn, {}, { width_ratio: 1 }),
      entry(img, { object_fit: 'contain' }),
      entry(form, { flex_direction: 'column' })
    ]
  }, [btn, img, form], {
    pageGeometryByWidth: {
      1440: { horizontal_overflow: { present: false,
        amount_px: 0 }, sticky_fixed: [] },
      375: { horizontal_overflow: { present: true,
        amount_px: 40 }, sticky_fixed: [] }
    }
  });
  var overflow = findChange(result.changes,
    'horizontal_overflow_present');
  assert.ok(overflow, 'overflow onset recorded');
  assert.equal(overflow.classification, 'overflow-onset');
  assert.equal(overflow.category, 'visibility-overflow');
  assert.ok(result.changes.some(function (c) {
    return c.category === 'button-form';
  }), 'button/form category present');
  assert.ok(result.changes.some(function (c) {
    return c.category === 'image';
  }), 'image category present');
  var serialized = JSON.stringify(result.changes);
  assert.ok(!/SECRET|password-value|field_value/.test(serialized),
    'no form values in change records');
});

/* ---------------- I6: attach to sections ---------------- */

test('I6 changes attach to sections and components', function () {
  var bp = {
    header: null, footer: null,
    pages: [{ sections: [{
      id: 'sec-1', type: 'hero', root_index: 1,
      root: { id: 'cmp-root', children: [
        { id: 'cmp-h1', children: [] }
      ] }
    }] }]
  };
  responsive.attachChangesToSections(bp, [{
    id: 'chg-1', section_id: 'sec-1', component_id: 'cmp-h1'
  }]);
  var section = bp.pages[0].sections[0];
  assert.deepEqual(section.responsive_changes.change_refs, ['chg-1']);
  assert.deepEqual(section.root.children[0].responsive_change_refs,
    ['chg-1']);
});

/* ---------------- K1/K2/K3/K4 mapping ---------------- */

function changeRecord(overrides) {
  return Object.assign({
    id: 'chg-1', property: 'font_size', category: 'typography',
    classification: 'step', summary: 'font_size changes',
    section_id: 'sec-1', component_id: 'cmp-h1',
    last_width_before: 1024, first_width_after: 768,
    evidence: 'Measured', confidence_level: 'Medium',
    state: 'top-of-page'
  }, overrides || {});
}

test('K1 baseline labelled unverified on every mapping', function () {
  var built = responsive.buildElementorMappings({
    changes: [changeRecord()], thresholds: [],
    testedWidths: [1440, 1024, 768, 375],
    desktopReferenceWidth: 1440
  });
  assert.equal(built.baseline.baseline_status,
    'unverified-for-target');
  built.mappings.forEach(function (m) {
    assert.equal(m.baseline_status, 'unverified-for-target');
    assert.ok(/unverified/.test(m.baseline_assumption));
    assert.equal(m.css_generated, false);
  });
  var promptSource = fs.readFileSync(path.join(ROOT, 'extension',
    'prompt-generator.js'), 'utf8');
  assert.ok(/baseline Elementor device model/.test(promptSource));
  assert.ok(/unverified for the target/.test(promptSource));
  assert.ok(!/target site needs the same device modes/.test(
    promptSource), 'baseline never presented as target settings');
});

test('K2 straddling bound flagged, no silent assignment', function () {
  var built = responsive.buildElementorMappings({
    changes: [changeRecord()], thresholds: [],
    testedWidths: [1024, 768], desktopReferenceWidth: 1440
  });
  var mapping = built.mappings[0];
  assert.equal(mapping.straddling, true);
  assert.equal(mapping.device_mode, null);
  assert.ok(mapping.candidate_device_mode);
  assert.equal(mapping.recommendation,
    'flagged-straddling-device-boundary');
  assert.equal(mapping.assignment_basis, 'bounded-range');
});

test('K3 confirmed 900px threshold: scoped query rec, no CSS', function () {
  var threshold = {
    id: 'thr-1', status: 'confirmed', exact_value: 900,
    direction: 'max-width', evidence: 'Source',
    behaviour_evidence: 'Measured', confidence_level: 'High',
    observed_change_refs: ['chg-1'],
    range: { last_width_before: 1024, first_width_after: 880 },
    viewport_width: 880, state: 'top-of-page'
  };
  var built = responsive.buildElementorMappings({
    changes: [changeRecord({ last_width_before: 1024,
      first_width_after: 880 })],
    thresholds: [threshold],
    testedWidths: [1440, 1024, 880, 375],
    desktopReferenceWidth: 1440
  });
  var scoped = built.mappings.filter(function (m) {
    return m.recommendation === 'scoped-css-media-query';
  });
  assert.ok(scoped.length >= 1);
  scoped.forEach(function (m) {
    assert.equal(m.css_generated, false);
    assert.equal(m.evidence, 'Source');
    assert.equal(m.threshold_evidence.exact_value, 900);
    assert.ok(!/@media/.test(JSON.stringify(m)),
      'no CSS text generated in Phase 2');
  });
  /* Aligned confirmed threshold assigns natively. */
  var aligned = responsive.buildElementorMappings({
    changes: [changeRecord()],
    thresholds: [Object.assign({}, threshold, {
      exact_value: 1024 })],
    testedWidths: [1440, 1024, 768],
    desktopReferenceWidth: 1440
  });
  assert.equal(aligned.mappings[0].recommendation,
    'native-device-override');
  assert.equal(aligned.mappings[0].device_mode, 'tablet');
  assert.equal(aligned.mappings[0].assignment_basis,
    'authored-threshold');
});

test('K4 widescreen candidates separate; standard ladder ND', function () {
  var wide = responsive.buildElementorMappings({
    changes: [changeRecord({ last_width_before: 2400,
      first_width_after: 1920 })],
    thresholds: [], testedWidths: [2400, 1920, 1440, 375],
    desktopReferenceWidth: 1440
  });
  assert.equal(wide.widescreen.status, 'captured');
  assert.equal(wide.widescreen.candidates.length, 1);
  assert.equal(wide.widescreen.candidates[0].direction, 'min-width');
  var standard = responsive.buildElementorMappings({
    changes: [], thresholds: [],
    testedWidths: [1440, 1024, 768, 375],
    desktopReferenceWidth: 1440
  });
  assert.equal(standard.widescreen.status, 'not-detected');
  assert.equal(standard.widescreen.evidence, 'Not Detected');
});

test('K6 inheritance: equal-to-wider skipped, return-to-base kept', function () {
  var overrides = responsive.inheritanceAwareDiffs('48px', [
    { mode: 'tablet', value: '32px' },
    { mode: 'mobile_extra', value: '32px' },
    { mode: 'mobile', value: '48px' }
  ]);
  assert.equal(overrides.length, 2);
  assert.equal(overrides[1].mode, 'mobile');
  assert.equal(overrides[1].returns_to_base, true);
});

/* ---------------- K5 mapper ---------------- */

test('K5 mapper names only pack-verified controls, gaps for rest', function () {
  var heading = {
    id: 'cmp-h1', type: 'heading', tag: 'h1', text: 'Title',
    bbox: { x: 0, y: 0, width: 600, height: 60 },
    styles: { 'font-size': '48px' },
    responsive: {
      tablet: { font_size: '32px', display: 'none',
        overflow_x: 'hidden' },
      mobile: { font_size: '32px' }
    },
    children: []
  };
  var mapped = mapper.mapElement(heading, 0, pack, null, []);
  assert.equal(mapped.widgetKey, 'heading');
  var styleText = mapped.native.style.join('\n');
  assert.ok(/typography_font_size_tablet/.test(styleText),
    'verified typography control named: ' + styleText);
  assert.ok(!/typography_font_size_mobile/.test(styleText),
    'K6 equal-to-wider emits no mobile line');
  assert.ok(mapped.responsive_gaps.some(function (g) {
    return g.property === 'overflow_x';
  }), 'unverifiable diff becomes a gap, not dropped');
  assert.ok(!/html/i.test(mapped.widgetKey),
    'HTML widget never used');
  var container = {
    id: 'cmp-c', type: 'container', tag: 'div', text: '',
    bbox: { x: 0, y: 0, width: 1200, height: 400 },
    styles: { display: 'flex', 'flex-direction': 'row' },
    responsive: {
      mobile: { flex_direction: 'column', gap: '12px',
        padding_top: '24px', padding_right: '16px',
        padding_bottom: '24px', padding_left: '16px' }
    },
    children: []
  };
  var mappedContainer = mapper.mapElement(container, 0, pack,
    null, []);
  var allText = JSON.stringify(mappedContainer.native);
  assert.ok(/flex_direction_mobile/.test(allText), allText);
  assert.ok(/flex_gap_mobile/.test(allText), allText);
});

/* ---------------- L1 plan ---------------- */

test('L1 plan is exactly D4 key widths intersected with tested', function () {
  var plan = responsive.planWidthScreenshots(
    [1440, 1366, 1024, 880, 768, 390, 375, 360],
    { headerPresent: true });
  assert.deepEqual(plan.shots.map(function (s) { return s.id; }), [
    'shot-w1440-viewport', 'shot-w1440-header',
    'shot-w1024-viewport', 'shot-w1024-header',
    'shot-w768-viewport', 'shot-w768-header',
    'shot-w390-viewport', 'shot-w390-header'
  ]);
  var none = responsive.planWidthScreenshots([1366, 880], {});
  assert.equal(none.shots.length, 0);
  assert.equal(none.status, 'not-planned');
});

/* ---------------- L2/L3/L4 screenshot engine ---------------- */

function fakeCropper() {
  return {
    inspect: function () {
      return Promise.resolve({ width: 1440, height: 900 });
    },
    resize: function (dataUrl, maxWidth) {
      return Promise.resolve({
        dataUrl: 'data:image/jpeg;base64,' +
          Buffer.alloc(200).toString('base64'),
        width: maxWidth, height: 600, resized: true
      });
    }
  };
}

test('L2/L3 width shots under emulation, failure ND, normalization per width', async function () {
  var stored = {};
  var engine = screenshots.createEngine({
    cropper: fakeCropper(),
    store: { putScreenshot: function (ref, record) {
      stored[ref] = record;
      return Promise.resolve();
    } },
    now: function () { return '2026-12-10T00:00:00.000Z'; }
  });
  var bp = {
    capture_id: 'pf-test',
    header: { id: 'sec-0' },
    screenshots: { entries: [], normalizations: [] }
  };
  var normWidths = [];
  function runInPage(mode) {
    if (mode === 'screenshot-normalize') {
      normWidths.push(mode);
      return Promise.resolve({
        fonts: { status: 'ready' }, images: { total: 2 },
        animations: { running: 0 }, carousels: [],
        visible_overlays: []
      });
    }
    if (mode === 'screenshot-hide-ui') {
      return Promise.resolve({ masked: ['pixelforge-pill'] });
    }
    return Promise.resolve({});
  }
  var okDebugger = { sendCommand: function (target, method, params) {
    assert.equal(method, 'Page.captureScreenshot');
    return Promise.resolve({ data: Buffer.alloc(300)
      .toString('base64') });
  } };
  var entries = await engine.captureWidthShots({
    tabId: 1, debuggerApi: okDebugger, runInPage: runInPage,
    blueprint: bp, width: 1440,
    shots: [
      { id: 'shot-w1440-viewport', type: 'width-viewport',
        test_width: 1440 },
      { id: 'shot-w1440-header', type: 'width-header',
        test_width: 1440 }
    ],
    roots: [{ type: 'header',
      bbox: { x: 0, y: 0, width: 1440, height: 80 } }],
    actualWidth: 1440, actualHeight: 900,
    headerSectionId: 'sec-0'
  });
  assert.equal(entries.length, 2);
  entries.forEach(function (e) {
    assert.equal(e.status, 'captured');
    assert.equal(e.method, 'CDP-emulation');
    assert.equal(e.normalization_ref, 'norm-w1440');
    assert.ok(e.storage && e.storage.ref);
  });
  assert.equal(bp.screenshots.normalizations.length, 1);
  assert.deepEqual(bp.screenshots.normalizations[0].masks,
    ['pixelforge-pill'], 'only PixelForge UI masked');
  var failDebugger = { sendCommand: function () {
    return Promise.reject(new Error('CDP boom'));
  } };
  var failed = await engine.captureWidthShots({
    tabId: 1, debuggerApi: failDebugger, runInPage: runInPage,
    blueprint: bp, width: 375,
    shots: [{ id: 'shot-w375-viewport', type: 'width-viewport',
      test_width: 375 }],
    roots: [], actualWidth: 375, actualHeight: 800,
    headerSectionId: 'sec-0'
  });
  assert.equal(failed[0].status, 'not-detected');
  assert.ok(/measurements at this width are unaffected/.test(
    failed[0].reason));
  assert.equal(failed[0].normalization_ref, 'norm-w375');
  assert.equal(bp.screenshots.normalizations.length, 2,
    'normalization recorded per width');
});

test('L4 budget degradation keeps metadata, refs resolve', async function () {
  var engine = screenshots.createEngine({
    cropper: fakeCropper(),
    store: { putScreenshot: function () {
      return Promise.resolve();
    } },
    now: function () { return '2026-12-10T00:00:00.000Z'; }
  });
  var bp = {
    capture_id: 'pf-test', header: { id: 'sec-0' },
    screenshots: {
      entries: [],
      normalizations: [],
      storage: { kind: 'indexeddb', budget_bytes: 10,
        stored_bytes: 0, stored_count: 0, not_stored_count: 0,
        degraded: false, degradation: null }
    },
    responsive_capture: {
      tested_widths: [1440],
      observed_changes: [Object.assign(changeRecord(), {
        last_width_before: 1440, first_width_after: 1024 })],
      thresholds: [], per_width: [{ requested_width: 1440 }],
      open_states: { captures: [] }
    },
    pages: [{ sections: [{ id: 'sec-1', type: 'hero',
      root: { id: 'cmp-root', children: [] } }] }],
    header: { id: 'sec-0', type: 'header',
      root: { id: 'cmp-header', children: [] } },
    footer: null
  };
  var entries = await engine.captureWidthShots({
    tabId: 1,
    debuggerApi: { sendCommand: function () {
      return Promise.resolve({ data: Buffer.alloc(5000)
        .toString('base64') });
    } },
    runInPage: function () { return Promise.resolve({}); },
    blueprint: bp, width: 1440, budgetBytes: 10,
    shots: [{ id: 'shot-w1440-viewport', type: 'width-viewport',
      test_width: 1440 }],
    roots: [], actualWidth: 1440, actualHeight: 900,
    headerSectionId: 'sec-0'
  });
  assert.equal(entries[0].status, 'captured-not-stored',
    'over-budget shot degrades to metadata-only, never silent');
  assert.ok(entries[0].reason);
  responsive.applyWidthScreenshotEntries(bp, entries,
    responsive.planWidthScreenshots([1440], {}), null);
  var change = bp.responsive_capture.observed_changes[0];
  assert.equal(change.screenshot_evidence.status, 'referenced');
  assert.deepEqual(change.screenshot_evidence.refs,
    ['shot-w1440-viewport']);
  assert.ok(bp.screenshots.entries.some(function (e) {
    return e.id === 'shot-w1440-viewport';
  }), 'reference resolves to an entry');
  assert.ok(bp.screenshots.entries.some(function (e) {
    return e.id === 'shot-w1440-header' &&
      e.status === 'not-detected';
  }), 'planned-but-not-run header shot is explicit ND');
});

/* ---------------- J2-J6 open states ---------------- */

function openStatePage() {
  var h = stub.h;
  var mega = h('div', {
    attrs: { 'class': 'mega-menu', id: 'mega' },
    rect: { left: 0, top: 80, width: 1200, height: 320 },
    styles: { position: 'absolute', display: 'flex',
      'flex-direction': 'row', 'z-index': '50' }
  }, [
    h('div', { attrs: { 'class': 'mega-col' },
      rect: { left: 24, top: 100, width: 300, height: 280 } }, [
      h('h3', { text: 'Services',
        rect: { left: 24, top: 100, width: 200, height: 24 } }),
      h('a', { attrs: { href: '/a' }, text: 'Web Design',
        rect: { left: 24, top: 140, width: 200, height: 24 } }),
      h('a', { attrs: { href: '/b' }, text: 'SEO',
        rect: { left: 24, top: 170, width: 200, height: 24 } })
    ]),
    h('div', { attrs: { 'class': 'mega-col' },
      rect: { left: 400, top: 100, width: 300, height: 280 } }, [
      h('h3', { text: 'Company',
        rect: { left: 400, top: 100, width: 200, height: 24 } }),
      h('a', { attrs: { href: '/c' }, text: 'About',
        rect: { left: 400, top: 140, width: 200, height: 24 } }),
      h('img', { attrs: { src: '/images/featured.jpg',
          alt: 'Featured' },
        rect: { left: 400, top: 180, width: 260, height: 140 } })
    ])
  ]);
  var header = h('header', {
    attrs: { 'class': 'site-header' },
    rect: { left: 0, top: 0, width: 1280, height: 80 },
    styles: { position: 'sticky' }
  }, [
    h('button', {
      attrs: { 'class': 'menu-toggle', 'aria-expanded': 'true',
        'aria-controls': 'mega' },
      text: 'Services',
      rect: { left: 24, top: 20, width: 120, height: 40 }
    }),
    mega
  ]);
  var accordion = h('details', {
    attrs: { 'class': 'accordion-item', open: '' },
    rect: { left: 24, top: 500, width: 800, height: 160 }
  }, [
    h('summary', { text: 'Question one',
      rect: { left: 24, top: 500, width: 800, height: 40 } }),
    h('p', { text: 'Answer one.',
      rect: { left: 24, top: 550, width: 800, height: 60 } })
  ]);
  var closedMenu = h('div', {
    attrs: { 'class': 'dropdown-menu' },
    rect: { left: 0, top: 80, width: 300, height: 200 },
    styles: { display: 'none' }
  }, [
    h('a', { attrs: { href: '/x' }, text: 'Hidden link',
      rect: { left: 0, top: 80, width: 200, height: 24 } })
  ]);
  var doc = stub.makeDocument([header,
    h('main', {}, [accordion, closedMenu])]);
  var win = stub.makeWindow(doc, { innerWidth: 1280,
    innerHeight: 800 });
  return { document: doc, window: win };
}

test('J3/J5 mega menu + accordion captured; closed menu not open', async function () {
  var loaded = loadCapture(openStatePage());
  var result = await loaded.capture.run('open-state',
    { state_name: 'Services mega menu' });
  assert.equal(result.status, 'captured');
  assert.equal(result.extension_clicked, false);
  assert.equal(result.synthetic_events_dispatched, false);
  var kinds = result.states.map(function (s) { return s.kind; });
  assert.ok(kinds.indexOf('mega-menu') !== -1, kinds.join(','));
  assert.ok(kinds.indexOf('accordion') !== -1, kinds.join(','));
  assert.ok(!result.states.some(function (s) {
    return s.structure.links.some(function (l) {
      return l.label === 'Hidden link';
    });
  }), 'closed menu never reported open');
  var megaState = result.states.filter(function (s) {
    return s.kind === 'mega-menu';
  })[0];
  assert.ok(megaState.structure.column_count >= 2);
  assert.ok(megaState.structure.groups.length >= 2);
  assert.equal(megaState.structure.featured_content_present, true);
  assert.equal(megaState.presentation.mode, 'overlay');
  assert.equal(megaState.keyboard.esc_handling, 'Not Detected');
  assert.equal(megaState.keyboard.focus_order, 'Not Detected');
  assert.ok(megaState.trigger);
  assert.equal(megaState.trigger.aria_expanded, 'true');
});

test('J2 captureOpenState flow, changed mid-capture, no-click grep', async function () {
  var bp = {
    interactions: { items: [
      { id: 'int-1', kind: 'mega-menu', section_id: 'sec-0',
        trigger: { selector_evidence: 'body > header > button' } },
      { id: 'int-2', kind: 'modal', section_id: 'sec-1',
        trigger: { selector_evidence: 'body > main > button' } }
    ] },
    responsive_capture: responsive.responsiveNotRunRecord({
      capture_environment: { viewport: { width: 1280,
        height: 800 } }
    }),
    limitations: [],
    screenshots: { entries: [] },
    pages: [{ sections: [] }], header: null, footer: null,
    confidence_summary: null
  };
  var signatures = ['sig-a', 'sig-b'];
  var runner = function (tabId, mode) {
    if (mode === 'open-state-probe') {
      return Promise.resolve({ signature: signatures.shift() });
    }
    if (mode === 'open-state') {
      return Promise.resolve({
        status: 'captured', states: [{
          kind: 'mega-menu',
          selector_evidence: 'body > header > div',
          trigger: { selector_evidence: 'body > header > button' }
        }],
        viewport: { width: 1280, height: 800 },
        scroll: { x: 0, y: 0 }, changed_mid_capture: false
      });
    }
    return Promise.reject(new Error('unknown mode ' + mode));
  };
  var capture = await responsive.captureOpenState(1, runner, bp,
    { stateName: 'Services' });
  assert.equal(capture.changed_mid_capture, true);
  assert.equal(capture.confidence_level, 'Low');
  assert.equal(capture.extension_clicked, false);
  assert.equal(bp.responsive_capture.open_states.not_captured.length,
    1, 'modal inventory remains not captured');
  assert.equal(
    bp.responsive_capture.open_states.not_captured[0].kind, 'modal');
  ['extension/content/capture.js', 'extension/responsive.js',
    'extension/background/service-worker.js'].forEach(function (f) {
    var source = fs.readFileSync(path.join(ROOT, f), 'utf8');
    var openSection = source.slice(
      source.indexOf('open-state') - 2000);
    assert.ok(!/dispatchEvent|\.click\(\)/.test(
      source.slice(source.indexOf('Group J'),
        source.indexOf('Group J') + 20000)),
      f + ' open-state flow dispatches no synthetic events');
    assert.ok(openSection.length > 0);
  });
});

test('J6 state capture with and without screenshot validates shape', async function () {
  var engine = screenshots.createEngine({
    cropper: fakeCropper(),
    captureVisibleTab: function () {
      return Promise.resolve('data:image/png;base64,' +
        Buffer.alloc(300).toString('base64'));
    },
    store: { putScreenshot: function () {
      return Promise.resolve();
    } },
    now: function () { return '2026-12-10T00:00:00.000Z'; }
  });
  var bp = { capture_id: 'pf-test',
    screenshots: { entries: [], normalizations: [] } };
  var entry = await engine.captureStateShot({
    tab: { id: 1, windowId: 1 }, blueprint: bp,
    stateName: 'Services mega menu', stateKind: 'mega-menu',
    width: 1280, height: 800,
    runInPage: function () { return Promise.resolve({}); }
  });
  assert.equal(entry.type, 'state');
  assert.equal(entry.id, 'shot-state-1');
  assert.equal(entry.state_name, 'Services mega menu');
  assert.equal(entry.test_width, 1280);
  assert.equal(entry.status, 'captured');
});

/* ---------------- Full pass + manifest/version ---------------- */

test('full I-L pass: mappings, plan, refs, schema-valid, manifest unchanged', async function () {
  var bp = await loadCapture(
    require('./fabricated-page').buildFabricatedPage())
    .capture.run('capture');
  var widths = [1440, 1024, 768, 390];
  var rootSelectors = [bp.header].concat(
    bp.pages[0].sections, [bp.footer]).map(function (record) {
      return record.dom_root.selector_evidence;
    });
  var layout = {};
  widths.forEach(function (w) {
    layout[w] = rootSelectors.map(function (selector, index) {
      return harness.rootEntry(index, {
        width: w,
        font_size: w > 768 ? '16px' : '14px',
        padding_top: w > 768 ? '40px' : '20px',
        padding_bottom: w > 768 ? '40px' : '20px'
      }, selector);
    });
  });
  var fake = harness.fakeChromeDebugger();
  var restore = harness.installFakeChrome(fake);
  var runner = harness.scriptedRunner(layout);
  try {
    await responsive.captureWidths(1, runner, bp, null, {
      sleep: harness.instantSleep, settlePollMs: 0,
      ladderOverride: widths,
      captureWidthScreenshots: function (width, shots, ctx) {
        return Promise.resolve(shots.map(function (shot) {
          return {
            id: shot.id, type: shot.type, status: 'captured',
            evidence: 'Measured', confidence_level: 'Medium',
            method: 'CDP-emulation',
            viewport: { width: width, height: 900,
              device_pixel_ratio: 1 },
            test_width: width,
            section_id: shot.type === 'width-header'
              ? (bp.header && bp.header.id) : null,
            component_id: null, bbox: null, crop: null,
            image: { width: width, height: 900, format: 'png',
              bytes: 100 },
            storage: { kind: 'indexeddb',
              ref: 'shot:' + bp.capture_id + ':' + shot.id,
              stored: true, bytes: 100 },
            normalization_ref: 'norm-w' + width,
            seams: [], sticky_interference: [],
            captured_at: '2026-12-10T00:00:00.000Z',
            reason: null, state: 'top-of-page'
          };
        }));
      }
    });
  } finally {
    restore();
  }
  var rc = bp.responsive_capture;
  assert.equal(rc.status, 'complete');
  assert.ok(rc.elementor_mappings.length > 0);
  assert.equal(rc.elementor_baseline.baseline_status,
    'unverified-for-target');
  assert.equal(rc.screenshot_plan.shots.length, 8);
  assert.equal(rc.screenshot_refs.length, 8);
  assert.equal(rc.analysis_status.width_screenshots.status,
    'captured');
  assert.ok(rc.nav_modes.length === 4);
  assert.ok(rc.classification_summary.change_count > 0);
  var detach = fake.calls.filter(function (c) {
    return c.method === 'detach';
  });
  assert.equal(detach.length, 1, 'debugger detached');
  assert.deepEqual(validate(schema, bp, schema), [],
    'full I-L Blueprint is schema-valid');
  var manifest = JSON.parse(fs.readFileSync(path.join(ROOT,
    'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.44');
  assert.equal(manifest.version_name, '0.0.44');
  assert.deepEqual(manifest.permissions.slice().sort(),
    ['activeTab', 'debugger', 'scripting', 'storage']);
});

test('J4/J5 mobile nav, tab panel and modal records tied to width', async function () {
  var h = stub.h;
  var panel = h('nav', {
    attrs: { 'class': 'mobile-nav', id: 'mobile-nav' },
    rect: { left: 0, top: 60, width: 320, height: 600 },
    styles: { position: 'fixed', display: 'block',
      'z-index': '60' }
  }, [
    h('button', { attrs: { 'class': 'close-menu',
        'aria-label': 'Close menu' }, text: 'Close',
      rect: { left: 260, top: 70, width: 48, height: 40 } }),
    h('a', { attrs: { href: '/' }, text: 'Home',
      rect: { left: 24, top: 130, width: 200, height: 32 } }),
    h('button', { attrs: { 'aria-expanded': 'false' },
      text: 'Services submenu',
      rect: { left: 24, top: 180, width: 200, height: 32 } }),
    h('a', { attrs: { href: '/about' }, text: 'About',
      rect: { left: 24, top: 230, width: 200, height: 32 } })
  ]);
  var header = h('header', {
    rect: { left: 0, top: 0, width: 375, height: 60 }
  }, [
    h('button', { attrs: { 'class': 'menu-toggle',
        'aria-expanded': 'true', 'aria-controls': 'mobile-nav' },
      text: 'Menu',
      rect: { left: 16, top: 10, width: 64, height: 40 } }),
    panel
  ]);
  var tabPanel = h('div', {
    attrs: { role: 'tabpanel', id: 'panel-1',
      'aria-labelledby': 'tab-1' },
    rect: { left: 16, top: 700, width: 343, height: 180 }
  }, [
    h('p', { text: 'Tab panel content.',
      rect: { left: 16, top: 720, width: 300, height: 60 } })
  ]);
  var tab = h('button', {
    attrs: { role: 'tab', id: 'tab-1', 'aria-selected': 'true' },
    text: 'Details',
    rect: { left: 16, top: 660, width: 100, height: 36 }
  });
  var modal = h('dialog', {
    attrs: { open: '', 'aria-label': 'Offer' },
    rect: { left: 24, top: 200, width: 327, height: 240 },
    styles: { position: 'fixed', display: 'block' }
  }, [
    h('h2', { text: 'Special offer',
      rect: { left: 48, top: 224, width: 260, height: 32 } }),
    h('p', { text: 'Modal body text.',
      rect: { left: 48, top: 270, width: 260, height: 60 } })
  ]);
  var doc = stub.makeDocument([header,
    h('main', {}, [tab, tabPanel, modal])]);
  var win = stub.makeWindow(doc, { innerWidth: 375,
    innerHeight: 800 });
  var loaded = loadCapture({ document: doc, window: win });
  var result = await loaded.capture.run('open-state', {});
  var kinds = result.states.map(function (s) { return s.kind; });
  assert.ok(kinds.indexOf('mobile-nav') !== -1, kinds.join(','));
  assert.ok(kinds.indexOf('tabs') !== -1, kinds.join(','));
  assert.ok(kinds.indexOf('modal') !== -1, kinds.join(','));
  var mobile = result.states.filter(function (s) {
    return s.kind === 'mobile-nav';
  })[0];
  assert.equal(mobile.viewport_width, 375);
  assert.equal(mobile.presentation.mode, 'overlay');
  assert.equal(mobile.submenu_state.collapsed_count, 1,
    'submenu expansion state as left by the user');
  assert.ok(mobile.structure.links.length >= 2);
});

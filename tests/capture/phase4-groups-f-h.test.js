'use strict';
/* Phase 4 Groups F, G, H: background/mask/filter/transform/text
 * effect translation with native-first split, responsive scoped
 * CSS generation (owner decision D3), placement completion
 * (owner decision D4). Fabricated components only (LV, not CV). */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var harness = require('./knowledge-harness');
var ROOT = harness.ROOT;
var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
global.PixelForgeMapper = mapper;
global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
var prompt = require(path.join(ROOT, 'extension',
  'prompt-generator.js'));
var ct = require(path.join(ROOT, 'extension',
  'css-translation.js'));
var pack = harness.loadRuntimePack();
var kb = global.PF_KNOWLEDGE;
var validate = require('./schema-validator').validate;
var schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas',
  'blueprint.schema.json'), 'utf8'));

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function comp(overrides) {
  return harness.fabricatedComponent(overrides);
}
function map1(component, options, customPack) {
  return mapper.mapElement(component, 0, customPack || pack, kb,
    [], options || { target: { custom_css: 'unknown' } });
}
function gapKinds(mapped) {
  return (mapped.gaps || []).map(function (g) {
    return g.classification && g.classification.kind;
  });
}
function assignedProps(mapped) {
  return (mapped.property_assignments || []).map(function (a) {
    return a.property;
  });
}
function fabricatedBlueprint(sections, extra) {
  var bp = {
    schema_version: '1.0',
    capture_id: 'pf-fabricated-phase4-fh',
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
    limitations: [],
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
var PATTERN = 'radial-gradient(circle, rgb(37, 99, 235) 1.5px, ' +
  'transparent 1.5px)';

/* ---------------- Group F ---------------- */

test('F1 radial-dot pattern: pattern declarations only, ' +
  'padding and radius stay native', function () {
  var mapped = map1(comp({ id: 'f1-pattern', type: 'hero',
    tag: 'section', text: '',
    styles: { display: 'flex', 'flex-direction': 'column',
      padding: '64px 24px', 'border-radius': '24px',
      'background-image': PATTERN, 'background-size': '24px 24px',
      'background-color': 'rgb(248, 250, 252)' } }));
  assert.equal(mapped.gaps.length, 1);
  var gap = mapped.gaps[0];
  assert.equal(gap.classification.kind, 'background-pattern');
  assert.ok(gap.css.indexOf('background-image: ' + PATTERN) !== -1);
  assert.ok(gap.css.indexOf('background-size: 24px 24px') !== -1);
  assert.ok(gap.css.indexOf('padding') === -1);
  assert.ok(gap.css.indexOf('border-radius') === -1);
  assert.ok(gap.css.indexOf('background-color') === -1);
  var props = assignedProps(mapped);
  assert.ok(props.indexOf('padding') !== -1);
  assert.ok(props.indexOf('border-radius') !== -1);
  assert.ok(props.indexOf('background-color') !== -1);
  assert.equal(mapped.duplicate_css_check.status, 'pass');
  var record = mapped.css_translations[0];
  assert.equal(record.status, 'emitted');
  assert.ok(record.placement.left_to_native
    .indexOf('padding') !== -1);
  assert.ok(record.placement.left_to_native
    .indexOf('border-radius') !== -1);
});

test('F1 multi-layer, blend and overlay opacity gaps; single ' +
  'native layer emits no duplicate CSS', function () {
  var multi = map1(comp({ id: 'f1-multi',
    styles: { 'background-image':
      'url("https://example.invalid/a.png"), ' +
      'linear-gradient(90deg, rgb(1, 2, 3), rgb(4, 5, 6))',
      'background-size': 'cover, cover' } }));
  assert.ok(gapKinds(multi).indexOf('multi-layer-background') !== -1);
  assert.ok(multi.gaps[0].css.indexOf('cover, cover') !== -1);

  var blend = map1(comp({ id: 'f1-blend',
    styles: { 'background-image':
      'linear-gradient(90deg, rgb(37, 99, 235), rgb(16, 185, 129))',
      'background-blend-mode': 'multiply' } }));
  assert.ok(gapKinds(blend).indexOf('gradient-background') !== -1);
  assert.ok(blend.gaps[0].css
    .indexOf('background-blend-mode: multiply') !== -1);

  var opacity = map1(comp({ id: 'f1-opacity',
    styles: { opacity: '0.72' } }));
  assert.ok(gapKinds(opacity).indexOf('opacity') !== -1);
  assert.ok(opacity.gaps[0].css.indexOf('opacity: 0.72') !== -1);

  var single = map1(comp({ id: 'f1-single',
    styles: { 'background-image':
      'linear-gradient(90deg, rgb(37, 99, 235), rgb(16, 185, 129))' } }));
  assert.equal(single.gaps.length, 0,
    'smooth single gradient is native, no gap CSS');
  assert.ok(assignedProps(single)
    .indexOf('background-image') !== -1);
});

test('F2 mask, filter and transform native-vs-gap split per ' +
  'pack controls', function () {
  var maskNative = map1(comp({ id: 'f2-mask-native',
    styles: { 'mask-image': 'url("https://example.invalid/m.png")',
      'mask-size': 'cover' } }));
  assert.equal(maskNative.gaps.length, 0);
  assert.ok(assignedProps(maskNative).indexOf('mask-image') !== -1);

  var maskGradient = map1(comp({ id: 'f2-mask-gradient',
    styles: { 'mask-image':
      'linear-gradient(180deg, rgb(0, 0, 0), transparent)' } }));
  assert.ok(gapKinds(maskGradient).indexOf('mask-layer') !== -1);

  var maskContainer = map1(comp({ id: 'f2-mask-container',
    type: 'hero', tag: 'section', text: '',
    styles: { display: 'flex',
      'mask-image': 'url("https://example.invalid/m.png")' } }));
  assert.ok(gapKinds(maskContainer).indexOf('mask-layer') !== -1,
    'container record has no mask control, so it is a gap');

  var filterNative = map1(comp({ id: 'f2-filter-native',
    type: 'image', tag: 'img', text: '',
    styles: { filter: 'blur(2px)' },
    image: { src: 'https://example.invalid/i.png', alt: 'x' } }));
  assert.equal(filterNative.gaps.length, 0);
  assert.ok(assignedProps(filterNative).indexOf('filter') !== -1);

  var filterGap = map1(comp({ id: 'f2-filter-gap',
    styles: { filter: 'blur(2px)' } }));
  assert.ok(gapKinds(filterGap).indexOf('css-filter') !== -1);

  var authored = comp({ id: 'f2-transform-authored',
    styles: { transform: 'rotate(-2deg)' } });
  authored.hifi = { matched_rules: [{ selector: '.fab',
    origin: 'author', media_queries: [], cascade_index: 0,
    declarations: { transform: 'rotate(-2deg)' } }] };
  var transformNative = map1(authored);
  assert.equal(transformNative.gaps.length, 0);
  assert.ok(assignedProps(transformNative)
    .indexOf('transform') !== -1);

  var computed = map1(comp({ id: 'f2-transform-computed',
    styles: { transform: 'matrix(1, 0.03, -0.03, 1, 0, 0)' } }));
  assert.ok(gapKinds(computed).indexOf('transform') !== -1);
  assert.ok(computed.gaps[0].css
    .indexOf('matrix(1, 0.03, -0.03, 1, 0, 0)') !== -1);
});

test('F3 text stroke, border-image and shadow spread with ' +
  'fidelity labels, never silence', function () {
  var strokeNative = map1(comp({ id: 'f3-stroke-native',
    styles: { '-webkit-text-stroke': '2px rgb(1, 2, 3)' } }));
  assert.equal(strokeNative.gaps.length, 0);
  assert.ok(assignedProps(strokeNative)
    .indexOf('-webkit-text-stroke') !== -1);

  var strokeGap = map1(comp({ id: 'f3-stroke-gap',
    type: 'paragraph', tag: 'p', text: 'Hello world text',
    styles: { '-webkit-text-stroke': '1px rgb(1, 2, 3)' } }));
  assert.ok(gapKinds(strokeGap).indexOf('text-stroke') !== -1);
  assert.ok(strokeGap.css_translations[0].fidelity.label
    .indexOf('vendor-prefixed') !== -1);
  assert.ok(strokeGap.css_translations[0].fidelity.alternative);

  var borderImage = map1(comp({ id: 'f3-border-image',
    styles: { 'border-image':
      'url("https://example.invalid/b.png") 30 round',
      'border-width': '12px', 'border-style': 'solid',
      'border-color': 'rgb(1, 2, 3)' } }));
  assert.ok(gapKinds(borderImage).indexOf('border-image') !== -1);
  assert.ok(borderImage.gaps[0].css
    .indexOf('30 round') !== -1);
  assert.ok(borderImage.css_translations[0].fidelity.alternative);

  var singleSpread = map1(comp({ id: 'f3-shadow-single',
    styles: { 'box-shadow':
      '0px 8px 24px 4px rgba(0, 0, 0, 0.2)' } }));
  assert.equal(singleSpread.gaps.length, 0,
    'single spread shadow stays native where the group exists');
  assert.ok(assignedProps(singleSpread)
    .indexOf('box-shadow') !== -1);

  var multiSpread = map1(comp({ id: 'f3-shadow-multi',
    styles: { 'box-shadow':
      '0px 8px 24px 4px rgba(0, 0, 0, 0.2), ' +
      '0px 2px 6px 1px rgba(0, 0, 0, 0.1)' } }));
  assert.ok(gapKinds(multiSpread)
    .indexOf('multi-layer-shadow') !== -1);
  assert.ok(multiSpread.gaps[0].css.indexOf('24px 4px') !== -1,
    'spread preserved exactly');
});

test('F4 sticky native check first; CSS only for the genuine ' +
  'remainder, overlap risk labelled', function () {
  var sticky = map1(comp({ id: 'f4-sticky',
    styles: { position: 'sticky', top: '24px',
      'z-index': '10' } }));
  assert.equal(sticky.gaps.length, 0);
  var props = assignedProps(sticky);
  assert.ok(props.indexOf('sticky') !== -1);
  assert.ok(props.indexOf('sticky-offset') !== -1);
  assert.ok(props.indexOf('z-index') !== -1);

  var fixed = map1(comp({ id: 'f4-fixed',
    styles: { position: 'fixed', left: '0px', right: '0px',
      top: '0px' } }));
  assert.ok(gapKinds(fixed).indexOf('positioning') !== -1);
  assert.ok(fixed.gaps[0].css.indexOf('position: fixed') !== -1);
  assert.ok(fixed.css_translations[0].fidelity.label
    .indexOf('overlap risk') !== -1);
  assert.ok(fixed.css_translations[0].classification ===
    undefined);
  assert.ok(fixed.gaps[0].classification.native_check,
    'native check recorded before the gap');
});

test('F5 keyframe and GSAP fidelity labels and alternatives; ' +
  'no keyframe CSS generated', function () {
  var component = comp({ id: 'f5-anim' });
  component.hifi = { animation: {
    'animation-name': 'fab-pulse', 'animation-duration': '2s',
    gsap_present_on_page: true } };
  var mapped = map1(component);
  assert.equal(mapped.gaps.length, 2);
  mapped.css_translations.forEach(function (record) {
    assert.equal(record.status, 'unfillable');
    assert.equal(record.css, null);
    assert.equal(record.fidelity.label,
      'not reproducible natively');
    assert.ok(record.fidelity.alternative);
    assert.ok(record.unfillable_reason);
  });
  var allCss = mapped.gaps.map(function (g) {
    return g.css || '';
  }).join('\n');
  assert.ok(allCss.indexOf('@keyframes') === -1);
  assert.equal(mapped.unsupported_effects.length, 2);
});

/* ---------------- Group G ---------------- */

test('G1 responsive gap CSS: exact value, baseline query ' +
  'labelled unverified, desktop base stays native', function () {
  var mapped = map1(comp({ id: 'g1-resp',
    styles: { 'overflow-x': 'visible' },
    responsive: { mobile: { overflow_x: 'hidden' } } }));
  assert.equal(mapped.gaps.length, 1);
  var record = mapped.css_translations[0];
  assert.equal(record.status, 'emitted');
  assert.ok(record.css.indexOf('@media (max-width: 767px)') !== -1);
  assert.ok(record.css.indexOf('overflow-x: hidden') !== -1);
  assert.ok(record.responsive_behaviour
    .indexOf('unverified for the target') !== -1);
  assert.equal(record.responsive_generation.basis,
    'baseline-device');
  assert.equal(record.responsive_generation.base_value, 'visible');
});

test('G2 confirmed 900px threshold: exact scoped media query, ' +
  'css_generated true with record reference; bounded never ' +
  'exact', function () {
  var heading = comp({ id: 'g2-heading', text: 'Welcome',
    styles: { 'overflow-x': 'visible' },
    responsive: { tablet: { overflow_x: 'hidden' } } });
  var root = comp({ id: 'g2-root', type: 'hero', tag: 'section',
    text: '', styles: { display: 'flex' }, children: [heading] });
  var bp = fabricatedBlueprint([section(root)], {
    responsive_capture: { elementor_mappings: [
      { id: 'map-g2', recommendation: 'scoped-css-media-query',
        component_id: 'g2-heading', property: 'overflow_x',
        behaviour: 'overflow_x changes at 900px',
        evidence: 'Measured', confidence_level: 'Medium',
        css_generated: false,
        threshold_evidence: { status: 'confirmed',
          exact_value: 900, direction: 'max-width',
          evidence: 'Source' } },
      { id: 'map-threshold-only',
        recommendation: 'scoped-css-media-query',
        kind: 'threshold', behaviour: 'layout threshold',
        evidence: 'Measured', confidence_level: 'Medium',
        css_generated: false,
        threshold_evidence: { status: 'confirmed',
          exact_value: 900, direction: 'max-width',
          evidence: 'Source' } }
    ] } });
  mapper.map(bp, pack, kb, { target: { custom_css: 'unknown' } });
  var mappings = bp.responsive_capture.elementor_mappings;
  assert.equal(mappings[0].css_generated, true);
  assert.ok(mappings[0].css_translation_id);
  var record = bp.css_translations.translations.filter(
    function (r) {
      return r.id === mappings[0].css_translation_id;
    })[0];
  assert.ok(record.css.indexOf('@media (max-width: 900px)') !== -1);
  assert.equal(record.responsive_generation.basis,
    'confirmed-authored-threshold');
  assert.equal(record.responsive_generation.evidence, 'Source');
  assert.equal(mappings[1].css_generated, false);
  assert.ok(mappings[1].css_generation_note
    .indexOf('threshold-only') !== -1);
  assert.equal(bp.css_translations.summary.no_css_yet, 0);

  var bounded = map1(comp({ id: 'g2-bounded',
    styles: { 'overflow-x': 'visible' },
    responsive: { tablet: { overflow_x: 'hidden' } } }),
    { target: { custom_css: 'unknown' },
      responsive_mappings: [
        { id: 'map-bounded',
          recommendation: 'scoped-css-media-query',
          component_id: 'g2-bounded', property: 'overflow_x',
          threshold_evidence: { status: 'bounded',
            range: { min: 880, max: 1024 } } }] });
  assert.ok(bounded.gaps[0].css
    .indexOf('@media (max-width: 1024px)') !== -1,
    'bounded threshold falls back to the baseline device query');
  assert.ok(bounded.gaps[0].css.indexOf('880px') === -1);
  assert.equal(bounded.css_translations[0]
    .responsive_generation.bounded_threshold_never_exact, true);
});

test('G3 return-to-base emits explicitly; equal inherited ' +
  'value emits nothing with the skip recorded', function () {
  var returning = map1(comp({ id: 'g3-return',
    styles: { 'overflow-x': 'visible' },
    responsive: { tablet: { overflow_x: 'hidden' },
      mobile: { overflow_x: 'visible' } } }));
  assert.equal(returning.gaps.length, 2);
  var mobile = returning.css_translations.filter(function (r) {
    return r.responsive_generation &&
      r.responsive_generation.device_mode === 'mobile';
  })[0];
  assert.ok(mobile.css.indexOf('@media (max-width: 767px)') !== -1);
  assert.ok(mobile.css.indexOf('overflow-x: visible') !== -1);
  assert.equal(mobile.responsive_generation.returns_to_base, true);
  assert.ok(mobile.responsive_behaviour
    .indexOf('returns to the desktop base') !== -1);

  var equal = map1(comp({ id: 'g3-equal',
    styles: { 'overflow-x': 'visible' },
    responsive: { tablet: { overflow_x: 'hidden' },
      mobile: { overflow_x: 'hidden' } } }));
  assert.equal(equal.gaps.length, 1,
    'equal mobile value emits no second block');
  assert.equal(equal.responsive_inherited_skip_records.length, 1);
  assert.equal(equal.responsive_inherited_skip_records[0]
    .outcome, 'inherited-equal-skip');
});

test('G4 per-device state and pseudo rules carry media ' +
  'context; hover touch-labelled', function () {
  var component = comp({ id: 'g4-device',
    styles: { color: 'rgb(1, 2, 3)' } });
  component.responsive_state = { mobile: {
    hover: { opacity: '0.8' } } };
  component.responsive_pseudo = { mobile: {
    before: { content: '""', width: '12px' } } };
  var mapped = map1(component);
  var css = mapped.gaps.map(function (g) { return g.css; })
    .join('\n');
  assert.ok(css.indexOf('@media (max-width: 767px)') !== -1);
  assert.ok(css.indexOf(':hover') !== -1);
  assert.ok(css.indexOf('::before') !== -1);
  var hover = mapped.css_translations.filter(function (r) {
    return r.gap_name.indexOf('Hover') !== -1;
  })[0];
  assert.ok(hover.responsive_behaviour
    .indexOf('unverified for the target') !== -1);
  var hoverGap = mapped.gaps.filter(function (g) {
    return g.name.indexOf('Hover') !== -1;
  })[0];
  assert.ok(hoverGap.reason.indexOf('touch') !== -1);
});

/* ---------------- Group H ---------------- */

function nestedBlueprint() {
  var heading = comp({ id: 'h-heading', text: 'Welcome home',
    styles: { 'overflow-x': 'visible' },
    responsive: { tablet: { overflow_x: 'hidden' } } });
  var column = comp({ id: 'h-column', type: 'column', tag: 'div',
    text: '', styles: { display: 'flex',
      'flex-direction': 'column' }, children: [heading] });
  var root = comp({ id: 'h-root', type: 'hero', tag: 'section',
    text: '', styles: { display: 'flex', padding: '64px 24px',
      'border-radius': '24px', 'background-image': PATTERN,
      'background-size': '24px 24px' }, children: [column] });
  var headerRoot = comp({ id: 'h-header-root', type: 'header',
    tag: 'header', text: '', styles: { display: 'flex',
      'background-image': PATTERN,
      'background-size': '16px 16px' }, children: [] });
  var footerRoot = comp({ id: 'h-footer-root', type: 'footer',
    tag: 'footer', text: '', styles: { display: 'flex',
      'background-image': PATTERN,
      'background-size': '16px 16px' }, children: [] });
  return fabricatedBlueprint([section(root, 'Hero')], {
    header: section(headerRoot, 'Header'),
    footer: section(footerRoot, 'Footer'),
    responsive_capture: { elementor_mappings: [
      { id: 'map-h', recommendation: 'scoped-css-media-query',
        component_id: 'h-heading', property: 'overflow_x',
        behaviour: 'overflow_x changes at 900px',
        evidence: 'Measured', confidence_level: 'Medium',
        css_generated: false,
        threshold_evidence: { status: 'confirmed',
          exact_value: 900, direction: 'max-width',
          evidence: 'Source' } }] } });
}

test('H1 hierarchy paths nested and Theme Builder header and ' +
  'footer, in record and prompt', function () {
  var bp = nestedBlueprint();
  mapper.map(bp, pack, kb, { target: { custom_css: 'unknown' } });
  var paths = bp.css_translations.translations.map(function (r) {
    return r.placement.hierarchy_path;
  });
  assert.ok(paths.some(function (p) {
    return p.indexOf('Theme Builder Header') === 0;
  }), paths.join(' | '));
  assert.ok(paths.some(function (p) {
    return p.indexOf('Theme Builder Footer') === 0;
  }));
  assert.ok(paths.some(function (p) {
    return p === 'Hero > Flexbox Container > Flexbox ' +
      'Container > Heading "Welcome home"';
  }), paths.join(' | '));
  var md = prompt.generate(clone(bp), pack,
    { target: { custom_css: 'unknown' } });
  assert.ok(md.indexOf('Placement: Hero > Flexbox Container') !== -1);
  assert.ok(md.indexOf('Theme Builder Header') !== -1);
  assert.ok(md.indexOf('Advanced > Custom CSS') !== -1);
});

test('H2 class assignment only where no inner target exists; ' +
  'selector-only blocks state no class needed', function () {
  var noButtonPack = clone(pack);
  delete noButtonPack.widgets.form.hand_written_overlay
    .css_targets.button;
  var form = comp({ id: 'h2-form', type: 'form', tag: 'form',
    text: '', styles: { 'background-image':
      'linear-gradient(90deg, rgb(1, 2, 3), rgb(4, 5, 6))',
      'background-blend-mode': 'multiply' },
    form: { fields: [{ type: 'email', name: 'email',
      label: 'Email', placeholder: '', required: true }],
      submit_text: 'Send' }, children: [] });
  var mapped = map1(form, null, noButtonPack);
  var record = mapped.css_translations[0];
  assert.equal(record.placement.class_assignment.required, true);
  assert.equal(record.placement.class_assignment.class_name,
    'pf-h2-form-submit-button');
  assert.equal(record.placement.class_assignment
    .source_copied, false);
  assert.ok(record.css
    .indexOf('selector .pf-h2-form-submit-button') !== -1);
  assert.equal(record.selector.unverified, false,
    'suggested class is labelled, not flagged as invented');

  var plain = map1(comp({ id: 'h2-plain',
    styles: { opacity: '0.72' } }));
  assert.equal(plain.css_translations[0].placement
    .class_assignment.required, false);
});

test('H3 left-to-native reconciles with assignments; H4 ' +
  'prompt responsive wording matches the record', function () {
  var bp = nestedBlueprint();
  mapper.map(bp, pack, kb, { target: { custom_css: 'unknown' } });
  var pattern = bp.css_translations.translations.filter(
    function (r) {
      return r.gap_kind === 'background-pattern' &&
        r.placement.hierarchy_path.indexOf('Hero') === 0;
    })[0];
  assert.ok(pattern.placement.left_to_native
    .indexOf('padding') !== -1);
  assert.ok(pattern.placement.left_to_native
    .indexOf('border-radius') !== -1);
  assert.ok(pattern.placement.left_to_native
    .indexOf('background-image') === -1,
    'gap property is not also listed as left to native');
  var md = prompt.generate(clone(bp), pack,
    { target: { custom_css: 'unknown' } });
  assert.ok(md.indexOf('Left to native controls') !== -1);
  assert.ok(md.indexOf('No class assignment is needed') !== -1);
  assert.ok(md.indexOf('Responsive behaviour: media-scoped: ' +
    'applies only inside @media (max-width: 900px)') !== -1);
  assert.ok(md.indexOf('Responsive behaviour: applies at ' +
    'all widths') !== -1);
  assert.ok(md.indexOf('scoped CSS generated in the element ' +
    'block below') !== -1);
  assert.ok(md.indexOf('Phase 4 generates the CSS') === -1);
});

test('F-H records validate against the Blueprint schema and ' +
  'generated CSS stays clean', function () {
  var bp = nestedBlueprint();
  mapper.map(bp, pack, kb, { target: { custom_css: 'unknown' } });
  assert.deepEqual(validate(schema.$defs.cssTranslationsRecord,
    bp.css_translations, schema), []);
  bp.css_translations.translations.forEach(function (record) {
    if (!record.css) return;
    assert.ok(record.css.indexOf('@import') === -1);
    assert.ok(record.css.indexOf('@keyframes') === -1);
    assert.ok(!/[–—]/.test(record.css));
    assert.equal(ct.validateCssSyntax(record.css).valid, true);
  });
  var manifest = JSON.parse(fs.readFileSync(path.join(ROOT,
    'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version_name, '0.0.02');
});

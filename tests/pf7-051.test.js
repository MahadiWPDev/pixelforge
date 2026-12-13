'use strict';
/* PF7-051 (0.0.50, owner order 2026-12-14): same
 * step-by-step order for EVERY widget: (1) insert the
 * native widget first, place content basic (carousel
 * slides, image, text); (2) Elementor settings fully
 * (size, margin, padding, gap, alignment, typography,
 * background, per-corner radius, responsive per
 * device), exact measured values; (3) Custom CSS only
 * at a named limitation the settings cannot reach, in
 * that widget/container Advanced > Custom CSS,
 * rewritten from source, selector-scoped. STEP 5
 * previously read CSS-early ("build image box and
 * paste its ready CSS"); image detail said place the
 * image last. Both rewritten settings-first. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

var seq = 0;
function comp(type, tag, bbox, extra) {
  seq++;
  return Object.assign({
    id: 'cmp-pf051-' + seq, type: type, tag: tag,
    text: '', class_names: [], children: [],
    bbox: bbox, styles: {}, attributes: {}
  }, extra || {});
}
function fixture() {
  var harness = require('./capture/knowledge-harness');
  var assetHarness = require('./capture/asset-harness');
  global.PixelForgeMapper = require(path.join(ROOT,
    'extension', 'mapper.js'));
  global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
  require(path.join(ROOT, 'extension', 'privacy.js'));
  global.PixelForgeAssets = require(path.join(ROOT,
    'extension', 'asset-library.js'));
  global.PixelForgeBrainUpgrade = require(path.join(
    ROOT, 'extension', 'brain-upgrade.js'));
  var prompt = require(path.join(ROOT, 'extension',
    'prompt-generator.js'));
  var pack = harness.loadRuntimePack();
  var bp = JSON.parse(JSON.stringify(
    assetHarness.fabricatedAssetBlueprint()));
  bp.header = null; bp.footer = null;
  bp.viewport = { width: 1140, height: 900 };
  bp.page_geometry = { document: { width: 1140,
    height: 1600 } };

  /* Carousel section with image cards. */
  var track = comp('container', 'div',
    { x: 0, y: 100, width: 1600, height: 320 },
    { class_names: ['carousel-track'],
      styles: { 'overflow-x': 'auto',
        'scroll-snap-type': 'x mandatory' } });
  track.children = [0, 384, 768, 1152].map(function (x) {
    var card = comp('card', 'div',
      { x: x, y: 100, width: 360, height: 320 },
      { class_names: ['slide-card'],
        styles: { 'background-color': 'rgb(255,255,255)',
          'border-radius': '16px' } });
    card.children = [
      comp('image', 'img',
        { x: x + 20, y: 120, width: 320, height: 180 },
        { alt: 'Slide photo',
          styles: { 'object-fit': 'cover',
            'border-radius': '12px' },
          media: { kind: 'image',
            intrinsic: { width: 640, height: 360 },
            rendered: { width: 320, height: 180 } } }),
      comp('heading', 'h3',
        { x: x + 20, y: 316, width: 320, height: 24 },
        { text: 'Slide title',
          styles: { 'font-size': '18px' } })];
    return card;
  });
  var carouselRoot = comp('section', 'section',
    { x: 0, y: 0, width: 1140, height: 500 },
    { styles: { 'background-color': 'rgb(255,255,255)',
      'padding-top': '48px', 'padding-bottom': '48px' } });
  carouselRoot.children = [
    comp('heading', 'h2',
      { x: 0, y: 48, width: 700, height: 40 },
      { text: 'Our work', styles: { 'font-size': '36px' } }),
    track];

  /* Heading, paragraph, button, icon, image section. */
  var heroRoot = comp('section', 'section',
    { x: 0, y: 500, width: 1140, height: 560 },
    { styles: { 'background-color': 'rgb(247,249,252)',
      'padding-top': '64px', 'padding-bottom': '64px' } });
  var iconBox = comp('container', 'div',
    { x: 0, y: 564, width: 64, height: 64 },
    { class_names: ['icon-box'],
      styles: { 'background-color': 'rgb(232,240,254)',
        'border-radius': '50%',
        'border-top-left-radius': '50%',
        'border-top-right-radius': '50%',
        'border-bottom-right-radius': '50%',
        'border-bottom-left-radius': '50%',
        'padding-top': '16px', 'padding-right': '16px',
        'padding-bottom': '16px',
        'padding-left': '16px' } });
  iconBox.children = [comp('icon', 'svg',
    { x: 16, y: 580, width: 32, height: 32 },
    { class_names: ['icon'],
      styles: { fill: 'rgb(21,101,192)',
        stroke: 'rgb(13,71,161)', 'stroke-width': '2px' },
      media: { kind: 'svg', svg_role: 'icon' } })];
  heroRoot.children = [iconBox,
    comp('heading', 'h1',
      { x: 0, y: 644, width: 700, height: 52 },
      { text: 'Move with confidence',
        styles: { 'font-size': '44px',
          'font-weight': '700' } }),
    comp('text', 'p',
      { x: 0, y: 712, width: 620, height: 52 },
      { text: 'Measured paragraph copy for the hero.',
        styles: { 'font-size': '16px',
          'line-height': '26px' } }),
    comp('button', 'a',
      { x: 0, y: 788, width: 218, height: 58 },
      { class_names: ['btn'], text: 'Get a quote',
        styles: { 'background-color': 'rgb(228,35,33)',
          color: 'rgb(255,255,255)',
          'font-size': '16px',
          'border-radius': '29px' } }),
    comp('image', 'img',
      { x: 760, y: 564, width: 360, height: 240 },
      { alt: 'Hero photo',
        styles: { 'object-fit': 'cover',
          'border-radius': '16px' },
        media: { kind: 'image',
          intrinsic: { width: 720, height: 480 },
          rendered: { width: 360, height: 240 } } })];

  bp.pages[0].sections = [
    { id: 'sec-carousel', suggested_name: 'Work carousel',
      type: 'section', confidence: 0.95,
      confidence_level: 'high', root: carouselRoot },
    { id: 'sec-hero', suggested_name: 'Hero',
      type: 'section', confidence: 0.95,
      confidence_level: 'high', root: heroRoot }];
  bp.interactions = {
    status: 'captured', item_count: 1,
    counts_by_kind: { carousel: 1 },
    items: [{ kind: 'carousel',
      section_id: 'sec-carousel', label: 'Work',
      trigger: { component_id: 'cmp-track',
        selector_evidence: 'div.carousel-track',
        label: 'Work carousel' },
      state_captured: false,
      behaviour: { mechanism:
          'horizontal scroll with scroll-snap',
        horizontal_scroll: true, overflow_x: 'auto',
        scroll_snap_type: 'x mandatory',
        scroll_snap_align: 'start',
        cards_visible_fully: 2, peek_px: 348,
        gap_px: 24, arrow_count: 2, dot_count: 4,
        active_dot_index: 0 } }],
    libraries: [] };
  return { prompt: prompt, pack: pack, bp: bp };
}
function orderOk(text, first, second, third, label) {
  var a = text.indexOf(first);
  var b = text.indexOf(second, a + 1);
  var c = text.indexOf(third, b + 1);
  assert.ok(a !== -1, label + ': first present: ' + first);
  assert.ok(b !== -1, label + ': settings after native: ' +
    second);
  assert.ok(c !== -1, label + ': CSS last: ' + third);
}
function stepLine(text, step) {
  var lines = text.split('\n').filter(function (l) {
    return l.indexOf('STEP ' + step + ':') !== -1;
  });
  assert.ok(lines.length, 'STEP ' + step + ' present');
  return lines.join('\n');
}

test('PF7-051 universal widget order in strict rule, ' +
  'steps header, standing and limitation rules',
  function () {
    var ctx = fixture();
    var text = ctx.prompt.generate(ctx.bp, ctx.pack,
      { now: '2026-12-14T00:30:00.000Z' });
    assert.match(text,
      /WIDGET ORDER, same for EVERY widget: \(1\) insert the native widget first and place the content basic \(carousel slides, image, heading, paragraph, button, icon\); \(2\) use the Elementor settings fully, size, margin, padding, gap, alignment, typography, background, per-corner radius and responsive values per device/);
    assert.match(text,
      /\(3\) only when the settings cannot reach the design, at a named limitation, add Custom CSS in that widget or container Advanced > Custom CSS, rewritten from the source and selector-scoped\. Never start a widget with Custom CSS/);
    assert.match(text,
      /WIDGET ORDER for EVERY widget, no exceptions/);
    assert.match(text,
      /every widget in the same order, native widget and content basic first, Elementor settings fully/);
    assert.match(text,
      /Limitation rule, same order for EVERY widget/);
    /* Section-wise primary and breakpoints retained. */
    assert.match(text,
      /SECTION-BY-SECTION IS THE PRIMARY BUILD STRUCTURE/);
    assert.match(text, /tablet 1024, mobile 767/);
    assert.match(text, /880\/1200\/1366\/2400/);
  });

test('PF7-051 carousel step order: widget, settings, ' +
  'then CSS', function () {
  var ctx = fixture();
  var text = ctx.prompt.generate(ctx.bp, ctx.pack,
    { now: '2026-12-14T00:30:00.000Z' });
  var step3 = stepLine(text, 3);
  orderOk(step3,
    'insert the native Carousel / Slides widget FIRST, add slides basic',
    'then use the widget settings fully: slides to show, gap, arrows, dots, size, margin, padding, alignment, background, per-corner radius, responsive per device',
    'only then, for the named limitation the settings cannot reach, Advanced > Custom CSS',
    'carousel STEP 3');
  assert.match(text,
    /insert the native Elementor Pro Carousel \/ Slides widget FIRST, add the slides basic \(image, title, text, rating per slide\), then use the widget settings fully/);
});

test('PF7-051 image step order: place image, settings ' +
  'box, CSS only aspect limitation', function () {
  var ctx = fixture();
  var text = ctx.prompt.generate(ctx.bp, ctx.pack,
    { now: '2026-12-14T00:30:00.000Z' });
  var step5 = stepLine(text, 5);
  orderOk(step5,
    'insert the Image widget and place the image FIRST',
    'then set the exact BUILD SPEC box through the Image settings fully: width, max-width, height, object-fit, object-position, alignment, margin, padding, background, per-corner radius, responsive per device',
    'Only when the settings cannot hold the design (named limitation: aspect-ratio lock / max-height) paste the ready CSS',
    'image STEP 5');
  assert.ok(text.indexOf(
    'Build each image box at the exact BUILD SPEC size and paste') === -1,
    'CSS-early STEP 5 wording gone');
  assert.ok(text.indexOf('Place the image last') === -1,
    'place-image-last wording gone');
  assert.match(text,
    /Place the image first: insert the Image widget, place the image, then set the measured box size/);
  assert.match(text,
    /Image order: insert the Image widget and place the image FIRST, then set the measured box through the Image settings/);
});

test('PF7-051 heading/button/icon step order',
  function () {
    var ctx = fixture();
    var text = ctx.prompt.generate(ctx.bp, ctx.pack,
      { now: '2026-12-14T00:30:00.000Z' });
    var step4 = stepLine(text, 4);
    orderOk(step4,
      'Insert heading, paragraph and button native widgets FIRST and place the text and label basic',
      'then use the settings fully at the exact measured values in the BUILD SPEC: size, margin, padding, gap, alignment, typography',
      'Custom CSS only where a named limitation stops the settings reaching the design',
      'heading/button STEP 4');
    orderOk(step4,
      'Icons same order: insert the Icon / Icon Box widget first, place the icon basic',
      'then settings fully at its ICON spec hard cap',
      'Custom CSS only at a named limitation; never let an icon render huge',
      'icon STEP 4');
    var step6 = stepLine(text, 6);
    assert.match(step6,
      /each one in the same widget order: native widget and content basic first, settings fully \(size, margin, padding, gap, alignment, typography, background, per-corner radius, responsive per device\), Custom CSS only at its named limitation/);
  });

test('PF7-051 brain guide and playbook carry the order',
  function () {
    var ctx = fixture();
    var text = ctx.prompt.generate(ctx.bp, ctx.pack,
      { now: '2026-12-14T00:30:00.000Z' });
    assert.match(text,
      /Same order for EVERY widget: insert the native widget first, content basic \(carousel slides, image, text\), then settings fully/);
    assert.match(text,
      /Only after every widget above is placed and its settings fully set, apply the limitation analysis/);
    assert.ok(text.indexOf(
      'by the BUILD SPEC ready CSS') === -1,
      'brain image CSS-early wording gone');
  });

test('PF7-051 version 0.0.50, permissions unchanged',
  function () {
    var manifest = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'extension', 'manifest.json'),
      'utf8'));
    assert.equal(manifest.version, '0.0.50');
    assert.equal(manifest.version_name, '0.0.50');
    assert.deepEqual(manifest.permissions,
      ['activeTab', 'scripting', 'storage', 'debugger']);
    assert.match(fs.readFileSync(path.join(ROOT,
      'extension', 'content', 'capture.js'), 'utf8'),
      /EXTENSION_VERSION = '0\.0\.50'/);
  });

test('PF7-051 radius cap, shape consistent, no huge px',
  function () {
    var ctx = fixture();
    /* Pill icon with scientific-notation computed radius. */
    var hero = ctx.bp.pages[0].sections[1];
    hero.root.children[0].styles = {
      'background-color': 'rgb(232,240,254)',
      'border-radius': '2.68435e+07px',
      'border-top-left-radius': '2.68435e+07px',
      'border-top-right-radius': '2.68435e+07px',
      'border-bottom-right-radius': '2.68435e+07px',
      'border-bottom-left-radius': '2.68435e+07px',
      'padding-top': '16px', 'padding-right': '16px',
      'padding-bottom': '16px', 'padding-left': '16px' };
    ctx.bp.design_tokens = { colors: [], typography: [],
      spacing: [], shadows: [], widths: [],
      radius: [{ corners: ['2.68435e+07px',
        '2.68435e+07px', '2.68435e+07px',
        '2.68435e+07px'], count: 56 }],
      buttons: [], icons: [{ width: 32, height: 32,
        radius: ['2.68435e+07px', '2.68435e+07px',
          '2.68435e+07px', '2.68435e+07px'], count: 3 }] };
    var text = ctx.prompt.generate(ctx.bp, ctx.pack,
      { now: '2026-12-14T00:30:00.000Z' });
    assert.ok(text.indexOf('2.68435e+07') === -1,
      'no scientific huge radius');
    assert.ok(!/\d{5,}px/.test(
      text.split('\n').filter(function (l) {
        return /radius/i.test(l);
      }).join('\n')), 'no radius over 999px');
    assert.doesNotMatch(text, /999px|9999px/);
    assert.match(text, /shape circle/);
  });

test('PF7-051 merge separation Gestalt, notifications ' +
  'excluded', function () {
  var sectionMap = require(path.join(ROOT, 'extension',
    'section-map.js'));
  function sec(name, score, heading) {
    return { id: 's-' + name.replace(/\W+/g, '-'),
      suggested_name: name, type: 'section',
      confidence: score,
      boundary: { score: score, candidate: score < 0.6,
        kind: heading ? 'heading-led' : 'generic',
        evidence_weights: heading
          ? [{ signal: 'heading-change', weight: 0.08 }]
          : [] },
      bbox: { x: 0, y: 0, width: 1400, height: 300 },
      root: { bbox: { x: 0, y: 0, width: 1400,
          height: 300 },
        styles: { 'background-color': 'rgb(255,255,255)' },
        children: heading
          ? [{ type: 'heading', tag: 'h2', text: name,
              bbox: { x: 0, y: 0, width: 600,
                height: 40 }, styles: {},
              children: [] }] : [] } };
  }
  var bp = { source: { url: 'https://mtsmoving.com/' },
    header: null, footer: null,
    pages: [{ sections: [
      sec('Verified Google Review', 0.54, true),
      sec('Why is MTS Moving different?', 0.62, true),
      sec('Frequently Asked Questions', 0.62, true),
      sec('The Expert Guide', 0.40, true),
      sec('Service Areas', 0.54, true),
      sec('Notifications alt+T', 0.34, false)
    ] }] };
  var plan = sectionMap.autoMergePlan(bp);
  assert.equal(plan.merge_indexes.length, 0,
    'distinct heading/purpose sections never merge');
  assert.deepEqual(plan.excluded_indexes, [5]);
  assert.match(plan.kept_reasons[1],
    /Gestalt Common Region \+ Proximity/);
  assert.match(plan.kept_reasons[3],
    /distinct heading and distinct purpose/);
  assert.match(plan.excluded_reasons[5],
    /never merged into a section/);
  var playbook = require(path.join(ROOT, 'extension',
    'decision-playbook.js'));
  var lines = playbook.playbookLines().join('\n');
  ['Law of Proximity', 'Common Region', 'Similarity',
   'Uniform Connectedness', 'Praegnanz', 'Von Restorff',
   'Progressive Disclosure'].forEach(function (law) {
    assert.ok(lines.indexOf(law) !== -1, law + ' wired');
  });
  var docs = fs.readFileSync(path.join(ROOT, 'docs',
    'decision-playbook.md'), 'utf8');
  assert.match(docs, /Gestalt grouping laws/);
  assert.match(docs, /Zeigarnik/);
  assert.match(docs, /prompt does not bloat/);
});

test('PF7-051 accordion from interaction graph in ' +
  'BUILD SPEC', function () {
  var ctx = fixture();
  var faqRoot = comp('section', 'section',
    { x: 0, y: 1060, width: 1140, height: 520 },
    { styles: { 'background-color': 'rgb(255,255,255)',
      'padding-top': '64px', 'padding-bottom': '64px' } });
  faqRoot.children = [
    comp('heading', 'h2',
      { x: 0, y: 1124, width: 700, height: 40 },
      { text: 'Frequently Asked Questions',
        styles: { 'font-size': '36px' } })];
  for (var i = 0; i < 7; i++) {
    faqRoot.children.push(comp('button', 'button',
      { x: 0, y: 1200 + i * 64, width: 940, height: 56 },
      { text: 'Question ' + (i + 1) + '?',
        attributes: { 'aria-expanded': i === 0
          ? 'true' : 'false' },
        styles: { 'background-color': 'rgb(255,255,255)',
          'font-size': '18px',
          'padding-top': '16px',
          'padding-bottom': '16px',
          'padding-left': '24px',
          'padding-right': '24px',
          'border-radius': '12px' } }));
  }
  ctx.bp.pages[0].sections.push(
    { id: 'sec-faq', suggested_name:
        'Frequently Asked Questions', type: 'faq',
      confidence: 0.62, confidence_level: 'medium',
      root: faqRoot });
  ctx.bp.interactions.items = [];
  for (var j = 0; j < 7; j++) {
    ctx.bp.interactions.items.push({ kind: 'accordion',
      section_id: 'sec-faq',
      trigger: { label: 'Question ' + (j + 1) + '?' },
      state_captured: false });
  }
  ctx.bp.interactions.counts_by_kind = { accordion: 7 };
  ctx.bp.interactions.item_count = 7;
  var text = ctx.prompt.generate(ctx.bp, ctx.pack,
    { now: '2026-12-14T00:30:00.000Z' });
  assert.match(text,
    /ACCORDION \/ FAQ \(build this, not a card grid\): 7 items/);
});

test('PF7-051 hero heading from child spans and frame ' +
  'arithmetic', function () {
  var ctx = fixture();
  var hero = ctx.bp.pages[0].sections[1];
  /* Wide source: content 1376, columns 896 + 60 + 420. */
  hero.root.bbox = { x: 0, y: 500, width: 1440,
    height: 560 };
  hero.root.styles['padding-left'] = '32px';
  hero.root.styles['padding-right'] = '32px';
  var left = comp('container', 'div',
    { x: 32, y: 564, width: 896, height: 400 },
    { styles: {} });
  var h1 = comp('heading', 'h1',
    { x: 32, y: 600, width: 768, height: 160 },
    { text: '', styles: { 'font-size': '75px',
      'font-weight': '700', color: 'rgb(10,10,10)' } });
  h1.children = [
    comp('text', 'span',
      { x: 32, y: 600, width: 700, height: 80 },
      { text: "Canada's Most Trusted", styles: {} }),
    comp('text', 'span',
      { x: 32, y: 680, width: 700, height: 80 },
      { text: 'Long-Distance Movers', styles: {} })];
  left.children = [h1];
  var right = comp('container', 'div',
    { x: 988, y: 564, width: 420, height: 400 },
    { styles: {} });
  right.children = [comp('text', 'p',
    { x: 988, y: 600, width: 380, height: 60 },
    { text: 'Quote form intro copy here.',
      styles: { 'font-size': '16px' } })];
  hero.root.children = [left, right];
  ctx.bp.pages[0].sections = [hero];
  ctx.bp.interactions = { status: 'captured',
    item_count: 0, counts_by_kind: {}, items: [],
    libraries: [] };
  var text = ctx.prompt.generate(ctx.bp, ctx.pack,
    { now: '2026-12-14T00:30:00.000Z' });
  assert.match(text,
    /- Heading \(h1\): "Canada's Most Trusted Long-Distance Movers"/);
  assert.match(text,
    /Container: content width 1140px \+ padding \d+px left \+ \d+px right = total width \d+px; set container max-width \d+px/);
  var m = /column 1 \([^)]*\) (\d+)px wide, column gap (\d+)px, column 2 \([^)]*\) (\d+)px wide \(column 1 \+ gap \+ column 2 = (\d+)px = 1140px content width\)/
    .exec(text);
  assert.ok(m, 'columns line with arithmetic present');
  assert.equal(Number(m[1]) + Number(m[2]) +
    Number(m[3]), 1140);
  assert.equal(Number(m[4]), 1140);
});

test('PF7-051 confidence completeness, honest gate',
  function () {
    var gate = require(path.join(ROOT, 'extension',
      'confidence-gate.js'));
    function complete(score) {
      return { boundary: { score: score,
          evidence_weights: [{ signal: 'a' },
            { signal: 'b' }] },
        root: { bbox: { width: 1140, height: 400 },
          styles: { 'background-color': 'rgb(255,255,255)',
            'padding-top': '48px',
            'padding-bottom': '48px' },
          text: '', children: [
            { text: 'Heading text', children: [] },
            { text: 'Body copy here', children: [] },
            { text: 'More copy', children: [] }] } };
    }
    assert.ok(gate.sectionScore(complete(0.32)) >= 0.4,
      'complete 32% section no longer blocked');
    assert.equal(gate.bandOf(
      gate.sectionScore(complete(0.54))),
      'minor-uncertainty');
    assert.ok(gate.sectionScore(complete(0.62)) < 0.9,
      'completeness alone never verified');
    assert.equal(gate.sectionScore(
      { boundary: { score: 0.32 } }), 0.32,
      'no measurements, no bonus, gate honest');
  });

test('PF7-051 font-size inherit gives computed px',
  function () {
    var cssMap = require(path.join(ROOT, 'extension',
      'css-elementor-map.js'));
    var rows = cssMap.elementRows({
      tag: 'h1', type: 'heading', text: 'Hero',
      styles: { 'font-size': '75px' },
      hifi: { matched_rules: [{ declarations:
        { 'font-size': 'inherit' } }] },
      children: [] }, null);
    var row = rows.filter(function (r) {
      return r.property === 'font-size';
    })[0];
    assert.ok(row, 'font-size row present');
    assert.equal(row.value, '75px',
      'builder gets px value, not inherit');
    assert.match(row.source_css, /computed 75px/);
  });

test('PF7-051 all 20 UX laws in docs, applicable only ' +
  'per section in prompt', function () {
  var docs = fs.readFileSync(path.join(ROOT, 'docs',
    'decision-playbook.md'), 'utf8');
  ['Aesthetic-Usability', 'Proximity', 'Von Restorff',
   'Zeigarnik', "Tesler's Law", 'Praegnanz',
   'Serial Position', 'Progressive Disclosure',
   'Common Region', 'Goal-Gradient', 'Similarity',
   'Recognition over Recall', 'Pareto',
   "Occam's Razor", "Parkinson's Law",
   'Uniform Connectedness',
   'Paradox of the Active User', 'Cognitive Load',
   'Default Effect', 'Peak-End'].forEach(function (law) {
    assert.ok(docs.indexOf(law) !== -1,
      law + ' recorded in docs');
  });
  var ctx = fixture();
  var text = ctx.prompt.generate(ctx.bp, ctx.pack,
    { now: '2026-12-14T00:30:00.000Z' });
  assert.match(text,
    /UX laws applicable to this section \(evidence, not decoration\): Proximity/);
  assert.match(text, /Similarity \(same size\/style cards/);
  assert.match(text, /Von Restorff \(distinct icon\/badge/);
  assert.ok(text.indexOf('Zeigarnik') === -1,
    'non-applicable laws do not bloat prompt');
  assert.ok(text.indexOf('Peak-End') === -1);
});

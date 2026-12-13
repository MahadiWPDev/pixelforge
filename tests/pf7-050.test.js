'use strict';
/* PF7-050 (0.0.50, owner orders 2026-12-14): rebuild
 * regressions. Carousel cards broken/thin, reviews
 * broken, Why icon huge, accordion design missing,
 * icon tokens [object Object], icon size/bg/shape/
 * fill-stroke missing, and the 0.0.43 page-layer method
 * displaced section-wise building. Fixes: readable
 * token/trigger formatting with a global guard,
 * BUILD SPEC foreground for carousel/review/icon/
 * accordion (no card-grid tree for carousel/FAQ),
 * icon hard cap, section-by-section primary with page
 * totals as one reference line only. Breakpoint
 * knowledge retained. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

var seq = 0;
function comp(type, tag, bbox, extra) {
  seq++;
  return Object.assign({
    id: 'cmp-pf050-' + seq, type: type, tag: tag,
    text: '', class_names: [], children: [],
    bbox: bbox, styles: {}, attributes: {}
  }, extra || {});
}
function reviewCard(x, name) {
  var card = comp('card', 'div',
    { x: x, y: 100, width: 360, height: 420 },
    { class_names: ['review-card'],
      styles: { overflow: 'hidden',
        'background-color': 'rgb(255, 255, 255)',
        'border-radius': '16px',
        'border-top-left-radius': '16px',
        'border-top-right-radius': '16px',
        'border-bottom-right-radius': '16px',
        'border-bottom-left-radius': '16px' } });
  card.children = [
    comp('container', 'div',
      { x: x, y: 100, width: 360, height: 40 },
      { class_names: ['badge-bar'],
        text: 'Verified review',
        styles: {
          'background-color': 'rgb(21, 101, 192)',
          'border-top-left-radius': '16px',
          'border-top-right-radius': '16px',
          'border-bottom-right-radius': '0px',
          'border-bottom-left-radius': '0px' } }),
    comp('image', 'img',
      { x: x + 20, y: 156, width: 320, height: 180 },
      { alt: 'Customer photo',
        styles: { 'object-fit': 'cover',
          'border-radius': '12px' },
        media: { kind: 'image',
          intrinsic: { width: 640, height: 360 },
          rendered: { width: 320, height: 180 } } }),
    comp('text', 'span',
      { x: x + 20, y: 348, width: 90, height: 20 },
      { class_names: ['stars'], text: '★★★★★',
        styles: { 'font-size': '18px',
          color: 'rgb(245, 166, 35)' } }),
    comp('text', 'span',
      { x: x + 300, y: 348, width: 40, height: 20 },
      { class_names: ['rating'], text: '4.9',
        styles: { 'font-size': '14px' } }),
    comp('heading', 'h3',
      { x: x + 20, y: 374, width: 160, height: 22 },
      { text: name, styles: { 'font-size': '16px',
        'font-weight': '700' } }),
    comp('text', 'span',
      { x: x + 20, y: 398, width: 120, height: 18 },
      { text: 'December 2026',
        styles: { 'font-size': '13px',
          color: 'rgb(120, 120, 120)' } }),
    comp('text', 'p',
      { x: x + 20, y: 420, width: 320, height: 66 },
      { text: 'The crew arrived on time and moved ' +
          'everything carefully without any damage ' +
          'at all to our furniture or walls.',
        styles: { 'font-size': '15px',
          'line-height': '22px',
          '-webkit-line-clamp': '3' } })
  ];
  return card;
}
function whyCard(x, title) {
  var card = comp('card', 'div',
    { x: x, y: 100, width: 340, height: 260 },
    { class_names: ['feature-card'],
      styles: { 'animation-name': 'fadeInUp',
        'animation-duration': '600ms',
        'animation-delay': (x / 400 * 150) + 'ms',
        'animation-timing-function': 'ease-out' } });
  var iconBox = comp('container', 'div',
    { x: x + 24, y: 124, width: 64, height: 64 },
    { class_names: ['icon-box'],
      styles: {
        'background-color': 'rgb(232, 240, 254)',
        'border-radius': '50%',
        'border-top-left-radius': '50%',
        'border-top-right-radius': '50%',
        'border-bottom-right-radius': '50%',
        'border-bottom-left-radius': '50%',
        'padding-top': '16px', 'padding-right': '16px',
        'padding-bottom': '16px',
        'padding-left': '16px' } });
  iconBox.children = [
    comp('icon', 'svg',
      { x: x + 40, y: 140, width: 32, height: 32 },
      { class_names: ['icon'],
        styles: { fill: 'rgb(21, 101, 192)',
          stroke: 'rgb(13, 71, 161)',
          'stroke-width': '2px',
          color: 'rgb(21, 101, 192)' },
        media: { kind: 'svg', svg_role: 'icon' } })
  ];
  card.children = [iconBox,
    comp('heading', 'h3',
      { x: x + 24, y: 208, width: 292, height: 26 },
      { text: title, styles: { 'font-size': '20px' } }),
    comp('text', 'p',
      { x: x + 24, y: 242, width: 292, height: 66 },
      { text: 'Measured feature text for the why ' +
          'section card body copy here.',
        styles: { 'font-size': '15px' } })];
  return card;
}
function faqItem(y, q, open) {
  var item = comp('container', 'div',
    { x: 100, y: y, width: 940,
      height: open ? 190 : 64 },
    { class_names: ['accordion-item'] });
  var title = comp('button', 'button',
    { x: 100, y: y, width: 940, height: 64 },
    { class_names: ['accordion-title'], text: q,
      attributes: {
        'aria-expanded': open ? 'true' : 'false' },
      styles: {
        'background-color': open
          ? 'rgb(232, 240, 254)' : 'rgb(255, 255, 255)',
        'border-radius': '12px',
        'border-top-left-radius': '12px',
        'border-top-right-radius': '12px',
        'border-bottom-right-radius': '12px',
        'border-bottom-left-radius': '12px',
        'padding-top': '20px', 'padding-right': '24px',
        'padding-bottom': '20px',
        'padding-left': '24px',
        'font-size': '18px', 'font-weight': '600',
        color: 'rgb(21, 22, 26)' } });
  title.children = [
    comp('icon', 'svg',
      { x: 988, y: y + 22, width: 20, height: 20 },
      { class_names: ['chevron-icon'],
        styles: { fill: 'none',
          stroke: 'rgb(21, 101, 192)',
          'stroke-width': '2px' },
        media: { kind: 'svg', svg_role: 'icon' } })
  ];
  var panel = comp('container', 'div',
    { x: 100, y: y + 64, width: 940,
      height: open ? 126 : 0 },
    { class_names: ['accordion-panel'],
      text: open ? 'Answer text for the open item, ' +
        'measured in the capture.' : '',
      styles: {
        'padding-top': '16px', 'padding-right': '24px',
        'padding-bottom': '16px',
        'padding-left': '24px',
        'font-size': '16px',
        display: open ? 'block' : 'none' } });
  item.children = [title, panel];
  return item;
}
function section(id, name, type, root) {
  return { id: id, suggested_name: name, type: type,
    confidence: 0.95, confidence_level: 'high',
    root: root };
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
    height: 2400 } };

  var track = comp('container', 'div',
    { x: 0, y: 100, width: 1600, height: 420 },
    { class_names: ['reviews-carousel-track'],
      styles: { 'overflow-x': 'auto',
        'scroll-snap-type': 'x mandatory' } });
  track.children = [0, 384, 768, 1152].map(
    function (x, i) {
      return reviewCard(x, 'Customer ' + (i + 1));
    });
  var reviewRoot = comp('section', 'section',
    { x: 0, y: 0, width: 1140, height: 580 },
    { styles: {
      'background-color': 'rgb(255, 255, 255)',
      'padding-top': '48px', 'padding-bottom': '48px',
      'padding-left': '0px', 'padding-right': '0px' } });
  reviewRoot.children = [
    comp('heading', 'h2',
      { x: 0, y: 48, width: 700, height: 40 },
      { text: 'What our customers say',
        styles: { 'font-size': '36px' } }),
    track];

  var whyRoot = comp('section', 'section',
    { x: 0, y: 580, width: 1140, height: 460 },
    { styles: {
      'background-color': 'rgb(247, 249, 252)',
      'flex-direction': 'column',
      'justify-content': 'center',
      'align-items': 'center', gap: '32px',
      'padding-top': '64px', 'padding-bottom': '64px',
      'padding-left': '0px', 'padding-right': '0px' } });
  var whyRow = comp('container', 'div',
    { x: 0, y: 680, width: 1140, height: 260 },
    { class_names: ['features-row'] });
  whyRow.children = [whyCard(0, 'Licensed'),
    whyCard(400, 'Insured'), whyCard(800, 'On time')];
  whyRoot.children = [
    comp('container', 'div',
      { x: 1020, y: 600, width: 80, height: 80 },
      { class_names: ['deco-shape'],
        styles: { position: 'absolute', 'z-index': '2',
          'background-color': 'rgb(245, 166, 35)',
          'border-radius': '50%' } }),
    comp('text', 'p',
      { x: 0, y: 600, width: 300, height: 24 },
      { text: 'Desktop only promo line',
        styles: { 'font-size': '14px' },
        responsive: { mobile: { display: 'none' } } }),
    comp('heading', 'h2',
      { x: 0, y: 644, width: 700, height: 40 },
      { text: 'Why choose us',
        styles: { 'font-size': '36px' } }),
    whyRow];

  var faqRoot = comp('section', 'section',
    { x: 0, y: 1040, width: 1140, height: 560 },
    { class_names: ['faq-accordion'],
      styles: {
        'background-color': 'rgb(255, 255, 255)',
        'padding-top': '64px',
        'padding-bottom': '64px',
        'padding-left': '100px',
        'padding-right': '100px' } });
  faqRoot.children = [
    comp('heading', 'h2',
      { x: 100, y: 1104, width: 700, height: 40 },
      { text: 'Frequently Asked Questions',
        styles: { 'font-size': '36px' } }),
    faqItem(1180, 'How much does it cost?', true),
    faqItem(1386, 'Are you insured?', false),
    faqItem(1466, 'Which areas do you cover?', false)];

  bp.pages[0].sections = [
    section('sec-reviews', 'Reviews', 'section',
      reviewRoot),
    section('sec-why', 'Why choose us', 'section',
      whyRoot),
    section('sec-faq', 'FAQ', 'faq', faqRoot)];
  bp.design_tokens = {
    colors: [], typography: [], spacing: [],
    radius: [{ value: '16px',
      corners: ['16px', '16px', '0px', '0px'],
      asymmetric: true, count: 8 }],
    shadows: [{ value: '0 2px 8px rgba(0,0,0,0.12)',
      count: 4 }],
    buttons: [{ padding: [14, 28, 14, 28],
      radius: ['29px', '29px', '29px', '29px'],
      background_color: 'rgb(228, 35, 33)',
      color: 'rgb(255, 255, 255)',
      typography: { font_size: '16px',
        font_weight: '700' },
      sample_dimensions: { width: 218, height: 58 },
      count: 19 }],
    icons: [{ width: 32, height: 32, type: 'svg',
      background_color: 'rgb(232, 240, 254)',
      radius: ['50%', '50%', '50%', '50%'],
      fill: 'rgb(21, 101, 192)',
      stroke: 'rgb(13, 71, 161)',
      stroke_width: '2px', count: 105 },
      { width: 20, height: 20, count: 24 }],
    widths: [{ value_px: 1140, kind: 'max-width',
      count: 6 }]
  };
  bp.interactions = {
    status: 'captured', item_count: 3,
    counts_by_kind: { carousel: 1, accordion: 1,
      dropdown: 1 },
    items: [
      { kind: 'carousel', section_id: 'sec-reviews',
        label: 'Reviews',
        trigger: { component_id: 'cmp-track',
          selector_evidence: 'div.reviews-carousel',
          label: 'Reviews carousel' },
        state_captured: false,
        behaviour: { mechanism:
            'horizontal scroll with scroll-snap',
          horizontal_scroll: true,
          overflow_x: 'auto',
          scroll_snap_type: 'x mandatory',
          scroll_snap_align: 'start',
          cards_visible_fully: 2, peek_px: 348,
          gap_px: 24, arrow_count: 2, dot_count: 4,
          active_dot_index: 0 } },
      { kind: 'accordion', section_id: 'sec-faq',
        trigger: { component_id: 'cmp-faq-1',
          selector_evidence: 'button.accordion-title',
          label: 'How much does it cost?' },
        state_captured: false },
      { kind: 'dropdown',
        trigger: { component_id: 'cmp-menu',
          selector_evidence: 'a.nav-link',
          label: 'Services' },
        state_captured: false }
    ],
    libraries: []
  };
  return { prompt: prompt, pack: pack, bp: bp };
}
function specBlock(text, marker) {
  var at = text.indexOf(marker);
  assert.ok(at !== -1, marker + ' present');
  var rest = text.slice(at);
  var end = rest.indexOf('**MANDATORY BUILD STEPS');
  return end === -1 ? rest.slice(0, 6000)
    : rest.slice(0, end);
}

test('PF7-050 no [object Object], tokens and trigger ' +
  'readable', function () {
  var ctx = fixture();
  var text = ctx.prompt.generate(ctx.bp, ctx.pack,
    { now: '2026-12-14T00:20:00.000Z' });
  assert.ok(text.indexOf('[object Object]') === -1,
    'no [object Object] anywhere');
  assert.match(text,
    /icons tokens \(Measured\): 32x32px, svg, background rgb\(232, 240, 254\)/);
  assert.match(text, /fill rgb\(21, 101, 192\)/);
  assert.match(text, /stroke rgb\(13, 71, 161\)/);
  assert.match(text, /20x20px x24/);
  assert.match(text,
    /buttons tokens \(Measured\): padding 14px \/ 28px \/ 14px \/ 28px/);
  assert.match(text, /background rgb\(228, 35, 33\)/);
  assert.match(text, /font-size 16px/);
  assert.match(text,
    /radius tokens \(Measured\): radius TL\/TR\/BR\/BL 16px \/ 16px \/ 0px \/ 0px/);
  assert.match(text, /widths tokens \(Measured\): max-width 1140px/);
  assert.match(text,
    /dropdown: trigger "Services", selector a\.nav-link, component cmp-menu/);
  assert.match(text,
    /accordion: trigger "How much does it cost\?"/);
});

test('PF7-050 carousel + review foreground in BUILD ' +
  'SPEC, no grid squeeze', function () {
  var ctx = fixture();
  var text = ctx.prompt.generate(ctx.bp, ctx.pack,
    { now: '2026-12-14T00:20:00.000Z' });
  var spec = specBlock(text, '): Reviews (section)');
  assert.match(spec, /CAROUSEL \(build this, not a grid\)/);
  assert.match(spec, /card width 360px \(31\.6% of the 1140px/);
  assert.match(spec, /min-width 360px on every card \(hard floor, cards never thin/);
  assert.match(spec, /gap 24px/);
  assert.match(spec, /cards fully visible 2/);
  assert.match(spec, /next card peek 348px/);
  assert.match(spec, /overflow-x auto/);
  assert.match(spec, /scroll-snap-type x mandatory/);
  assert.match(spec, /arrows 2, dots 4/);
  assert.match(spec, /flex: 0 0 360px; min-width: 360px/);
  assert.ok(spec.indexOf('Card grid:') === -1,
    'carousel not classified as card grid');
  assert.match(spec, /REVIEW CARD anatomy/);
  assert.match(spec, /badge bar 360px x 40px high, background rgb\(21, 101, 192\)/);
  assert.match(spec, /full-bleed flush to the card top/);
  assert.match(spec, /photo box 320px x 180px, aspect 1\.78 \/ 1/);
  assert.match(spec, /stars 5 at 18px, colour rgb\(245, 166, 35\)/);
  assert.match(spec, /rating pill "4\.9"/);
  assert.match(spec, /name "Customer 1" font-size 16px/);
  assert.match(spec, /date "December 2026" font-size 13px/);
  assert.match(spec, /3 line\(s\) line-clamp/);
  assert.match(spec,
    /insert the native Elementor Pro Carousel \/ Slides widget FIRST, add the slides basic/);
  assert.match(spec,
    /only THEN, for the named limitation, paste the ready CSS into that widget Advanced > Custom CSS for the design limitation/);
  assert.match(text,
    /STEP 3: CAROUSEL section: insert the native Carousel \/ Slides widget FIRST/);
  assert.match(text, /Carousel cards keep min-width 360px/);
  assert.match(text,
    /STEP 9, VERIFY[\s\S]*carousel card width\/min-width\/gap\/peek/);
});

test('PF7-050 why icon hard cap with bg shape fill ' +
  'stroke', function () {
  var ctx = fixture();
  var text = ctx.prompt.generate(ctx.bp, ctx.pack,
    { now: '2026-12-14T00:20:00.000Z' });
  var spec = specBlock(text, '): Why choose us (section)');
  assert.match(spec, /ICON 1 spec \(x3 in this section\): type svg/);
  assert.match(spec,
    /displayed box 32px x 32px HARD CAP \(never larger; Icon widget size setting = 32px, max-width 32px, max-height 32px/);
  assert.match(spec, /container\/box 64px x 64px/);
  assert.match(spec, /background rgb\(232, 240, 254\)/);
  assert.match(spec, /shape circle/);
  assert.match(spec, /fill rgb\(21, 101, 192\), stroke rgb\(13, 71, 161\), stroke-width 2px/);
  assert.match(spec, /centred in its container/);
  assert.match(text,
    /every icon rendered size against its hard cap/);
});

test('PF7-050 accordion foreground, native route, ' +
  'no grid cards', function () {
  var ctx = fixture();
  var text = ctx.prompt.generate(ctx.bp, ctx.pack,
    { now: '2026-12-14T00:20:00.000Z' });
  var spec = specBlock(text, '): FAQ (faq)');
  assert.match(spec,
    /ACCORDION \/ FAQ \(build this, not a card grid\): 3 items, 1 open at capture, 2 closed/);
  assert.match(spec, /Title bar box 940px x 64px/);
  assert.match(spec, /padding \(top \/ right \/ bottom \/ left\) 20px \/ 24px \/ 20px \/ 24px/);
  assert.match(spec, /title font-size 18px, weight 600/);
  assert.match(spec, /Toggle icon: chevron, size 20px x 20px hard cap, position right end/);
  assert.match(spec, /Content panel box 940px x 126px/);
  assert.match(spec, /Gap between items 16px/);
  assert.match(spec, /native Elementor Pro Accordion widget/);
  assert.match(spec, /Never build FAQ items as grid cards/);
  assert.ok(spec.indexOf('Card grid:') === -1,
    'accordion not classified as card grid');
  assert.match(text, /STEP 3:[\s\S]*?ACCORDION section/);
});

test('PF7-050 section-by-section primary, layer ' +
  'reference only', function () {
  var ctx = fixture();
  var text = ctx.prompt.generate(ctx.bp, ctx.pack,
    { now: '2026-12-14T00:20:00.000Z' });
  var blocks = ctx.prompt.sectionCopyBlocks(text);
  assert.equal(blocks.length, 3,
    'one copy block per section');
  blocks.forEach(function (b) {
    assert.match(b.text, /## BUILD SPEC/);
    assert.match(b.text,
      /section-by-section build: this section is self-contained/);
    assert.match(b.text, /Container tree|CAROUSEL|ACCORDION/);
  });
  assert.match(text,
    /SECTION-BY-SECTION IS THE PRIMARY BUILD STRUCTURE/);
  assert.match(text, /never build the homepage as one layer/);
  assert.ok(text.indexOf('one total layer') === -1,
    'page-layer organising wording removed');
  assert.ok(text.indexOf('Layer vision') === -1);
  assert.ok(text.indexOf('- layer ') === -1,
    'per-element layer entries removed from prompt');
  var refs = text.split(
    'Page size reference only (not a build instruction)')
    .length - 1;
  assert.equal(refs, 3,
    'one small reference line per section block');
  /* Breakpoint knowledge retained per section. */
  assert.match(text, /tablet 1024, mobile 767/);
  assert.match(text, /880\/1200\/1366\/2400/);
  var combined = ctx.prompt.generateCombinedPrompt(
    ctx.bp, ctx.pack,
    { now: '2026-12-14T00:20:00.000Z' });
  assert.equal(combined.section_prompts.length, 3);
  combined.section_prompts.forEach(function (sp) {
    assert.match(sp.text.split('\n')[0],
      /^## BUILD SPEC/);
    assert.ok(sp.text.indexOf('[object Object]') === -1);
  });
});

test('PF7-050 capture icon paint props and tokens',
  function () {
    var capture = fs.readFileSync(path.join(ROOT,
      'extension', 'content', 'capture.js'), 'utf8');
    ['fill', 'stroke', 'stroke-width'].forEach(
      function (prop) {
        assert.ok(capture.indexOf("'" + prop + "'") !== -1,
          prop + ' captured');
      });
    assert.match(capture, /background_color: iconBg/);
    assert.match(capture, /stroke_width:/);
    var stub = fs.readFileSync(path.join(ROOT,
      'tests', 'capture', 'dom-stub.js'), 'utf8');
    assert.match(stub, /fill: 'rgb\(0, 0, 0\)'/);
  });

test('PF7-050 version 0.0.50, permissions unchanged',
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

test('PF7-050 YouTube craft wired into section steps',
  function () {
    var ctx = fixture();
    var text = ctx.prompt.generate(ctx.bp, ctx.pack,
      { now: '2026-12-14T00:20:00.000Z' });
    var why = specBlock(text, '): Why choose us (section)');
    /* Container direction/justify/align measured. */
    assert.match(why,
      /direction column, justify-content center, align-items center, gap 32px/);
    assert.match(text,
      /STEP 2:[\s\S]*?Set its direction, justify-content, align-items and gap/);
    /* Icon Box sizing. */
    assert.match(why,
      /native Icon Box widget[\s\S]*?set the Icon Box icon size setting to the measured px/);
    /* Absolute offset + z-index. */
    assert.match(why,
      /ABSOLUTE decoration \(YouTube craft\): container box 80px x 80px, offset 1020px from section left, 20px from section top, z-index 2/);
    assert.match(text,
      /Absolute decorations: relative mother, Advanced Positioning offsets and z-index/);
    /* Entrance duration + stagger. */
    assert.match(why,
      /ENTRANCE animation \(YouTube craft, measured only\): 3 element\(s\), animation fadeInUp, duration 600ms, delays 0ms, 150ms, 300ms/);
    assert.match(text,
      /Entrance animation: Motion Effects with the measured duration and staggered/);
    /* Hide on mobile, never delete. */
    assert.match(why,
      /HIDE ON DEVICE \(YouTube craft\): text "Desktop only promo line" is hidden at mobile/);
    assert.match(why, /Advanced > Responsive Hide On mobile/);
    assert.match(text, /Hide on device: Advanced > Responsive/);
    /* Duplicate reuse for repeated cards/items. */
    assert.match(text,
      /Duplicate reuse \(YouTube craft\): finish the first card\/item completely, then duplicate it/);
    /* Overflow hidden clipping on review cards. */
    var reviews = specBlock(text, '): Reviews (section)');
    assert.match(reviews,
      /OVERFLOW HIDDEN clipping \(YouTube craft\): card box 360px x 420px/);
    assert.match(reviews,
      /Carousel track is the exception: overflow-x auto there, never hidden/);
    assert.match(text,
      /Set Overflow Hidden on the measured clipped container\/card/);
    /* Responsive inheritance downward in steps. */
    assert.match(text,
      /Responsive edits inherit downward: override only what changes at Tablet \(1024\), then Mobile \(767\)/);
  });

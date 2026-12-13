'use strict';
/* Owner order 2026-12-12: layout discipline thinking in the
 * prompt, from reviewing a rebuild: images stretched tall and
 * cropped, section side spacing lost to full-bleed, vertical
 * gaps larger than the source, review cards tall and uneven.
 * Local evidence only (LV). */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');

function comp(id, extra) {
  return Object.assign({
    id: id, type: 'container', tag: 'div', text: '',
    children: [], class_names: [], styles: {}
  }, extra || {});
}

test('prompt carries layout discipline with measured values',
  function () {
    var harness = require('./capture/knowledge-harness');
    var assetHarness = require('./capture/asset-harness');
    global.PixelForgeMapper = require(path.join(ROOT,
      'extension', 'mapper.js'));
    global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
    require(path.join(ROOT, 'extension', 'privacy.js'));
    global.PixelForgeAssets = require(path.join(ROOT,
      'extension', 'asset-library.js'));
    var prompt = require(path.join(ROOT, 'extension',
      'prompt-generator.js'));
    var pack = harness.loadRuntimePack();
    var bp = JSON.parse(JSON.stringify(
      assetHarness.fabricatedAssetBlueprint()));
    bp.header = null;
    bp.footer = null;
    bp.viewport = { width: 1280, height: 900 };
    bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
    var section = bp.pages[0].sections[0];

    var heading = comp('cmp-h', {
      type: 'heading', tag: 'h2', text: 'Service areas',
      parent_id: section.root.id,
      bbox: { x: 80, y: 64, width: 1120, height: 40 },
      styles: { 'font-family': 'Poppins, sans-serif',
        'font-size': '36px', 'font-weight': '700',
        'line-height': '44px', 'letter-spacing': '-0.5px',
        'text-transform': 'none', 'text-align': 'left',
        color: 'rgb(10, 40, 90)',
        'background-image':
          'linear-gradient(90deg, rgb(10,40,90), rgb(200,30,30))',
        'background-size': 'cover',
        'background-position': 'center',
        'background-repeat': 'no-repeat',
        'box-shadow': '0px 8px 24px rgba(0, 0, 0, 0.12)',
        'border-radius': '12px' }
    });
    var img = comp('cmp-map', {
      type: 'image', tag: 'img', alt: 'Service area map',
      parent_id: section.root.id,
      bbox: { x: 80, y: 128, width: 800, height: 450 },
      styles: { 'object-fit': 'cover',
        'border-radius': '16px', 'max-width': '800px' },
      media: { kind: 'image',
        intrinsic: { width: 1600, height: 900 },
        rendered: { width: 800, height: 450 } }
    });
    var button = comp('cmp-btn', {
      type: 'button', tag: 'a', text: 'Load interactive map',
      parent_id: section.root.id,
      bbox: { x: 80, y: 594, width: 260, height: 48 }
    });
    var note = comp('cmp-note', {
      type: 'text', tag: 'p',
      text: 'Small note under the button.',
      parent_id: section.root.id,
      bbox: { x: 80, y: 654, width: 600, height: 20 }
    });
    function card(id, x, y, text) {
      return comp(id, {
        type: 'container', tag: 'article',
        class_names: ['review-card'],
        parent_id: 'cmp-reviews',
        bbox: { x: x, y: y, width: 360, height: 300 },
        styles: { 'padding-top': '24px',
          'padding-right': '24px', 'padding-bottom': '24px',
          'padding-left': '24px',
          'border-top-width': '1px',
          'border-top-style': 'solid',
          'border-top-color': 'rgb(221, 221, 221)',
          'border-radius': '16px' },
        children: [
          comp(id + '-badge', {
            type: 'container', tag: 'div',
            class_names: ['review-badge'],
            parent_id: id,
            bbox: { x: x, y: y, width: 360, height: 36 },
            styles: { 'background-color': 'rgb(200, 30, 30)',
              'border-radius': '16px 16px 0px 0px' },
            children: [comp(id + '-badge-t', {
              type: 'text', tag: 'span',
              text: 'Verified review', parent_id: id + '-badge',
              bbox: { x: x + 16, y: y + 8, width: 200,
                height: 20 }
            })]
          }),
          comp(id + '-rating', {
            type: 'text', tag: 'span', text: '5.0',
            parent_id: id,
            bbox: { x: x + 296, y: y + 160, width: 40,
              height: 20 }
          }),
          comp(id + '-img', {
            type: 'image', tag: 'img', alt: 'Review photo',
            parent_id: id,
            bbox: { x: x + 24, y: y + 24, width: 312,
              height: 140 },
            styles: { 'object-fit': 'cover',
              'border-radius': '12px' },
            media: { kind: 'image',
              intrinsic: { width: 624, height: 280 },
              rendered: { width: 312, height: 140 } }
          }),
          comp(id + '-p', {
            type: 'text', tag: 'p', text: text, parent_id: id,
            bbox: { x: x + 24, y: y + 180, width: 312,
              height: 96 },
            styles: { '-webkit-line-clamp': '4',
              overflow: 'hidden', 'font-size': '16px',
              'line-height': '24px' }
          })
        ]
      });
    }
    var reviews = comp('cmp-reviews', {
      type: 'container', tag: 'div',
      class_names: ['reviews', 'carousel'],
      parent_id: section.root.id,
      bbox: { x: 80, y: 714, width: 1120, height: 624 },
      children: [
        card('cmp-card-1', 80, 714, 'Short review that is brief.'),
        card('cmp-card-2', 464, 714,
          'A much longer review that keeps going with detail ' +
          'about packing, timing, communication, care with ' +
          'furniture, stairs, parking, weather and every last ' +
          'box without a single scratch anywhere at all.'),
        card('cmp-card-3', 848, 714,
          'Medium review with a few sentences about the move.'),
        card('cmp-card-4', 80, 1038, 'Another short review.'),
        card('cmp-card-5', 464, 1038,
          'Second row review with moderate length text here.'),
        card('cmp-card-6', 848, 1038, 'Last review in the grid.')
      ]
    });
    section.root.bbox = { x: 0, y: 0, width: 1280,
      height: 1402 };
    section.root.styles = {
      'max-width': '1200px', 'padding-left': '40px',
      'padding-right': '40px', 'padding-top': '64px',
      'padding-bottom': '64px'
    };
    section.root.children = [heading, img, button, note,
      reviews];
    bp.interactions = { status: 'captured', item_count: 1,
      counts_by_kind: { carousel: 1 },
      items: [{ kind: 'carousel', section_id: section.id,
        slide_count: 6, active_slide_index: 0,
        behaviour: {
          mechanism: 'horizontal scroll with scroll-snap',
          horizontal_scroll: true, overflow_x: 'auto',
          scroll_snap_type: 'x mandatory',
          scroll_snap_align: 'start',
          scroll_behavior: 'smooth', arrow_count: 2,
          arrows: [{ direction: 'previous', label: 'Prev' },
            { direction: 'next', label: 'Next' }],
          dot_count: 3, active_dot_index: 0,
          autoplay: { hint: 'data-autoplay=4000',
            evidence: 'Source' },
          drag_swipe: true,
          drag_swipe_hints: ['touch-action: pan-x'],
          cards_visible_fully: 3, peek_px: 48, gap_px: 24,
          loop: 'data-loop=true'
        } }] };

    var text = prompt.generateSectionPrompt(bp, pack,
      { now: '2026-12-12T12:00:00.000Z' });

    assert.ok(text.includes('Layout discipline'),
      'standing layout discipline block present');
    assert.ok(text.includes('aspect ratio 1.78:1'),
      '16:9 image ratio stated');
    assert.ok(text.includes('Aspect ratio hard constraint'),
      'ratio is a hard constraint');
    assert.ok(text.includes('max-width 800px'),
      'measured max-width stated');
    assert.ok(text.includes('Wide image: this is a wide 1.78:1'),
      'wide image box stated');
    assert.ok(text.includes('max-height 450px'),
      'wide image measured max-height stated');
    assert.ok(text.includes(
      'Object-fit cover fills this box and crops'),
      'cover wide image: fills and crops, not full-visible');
    assert.ok(!text.includes('full image stays visible'),
      'no contradictory full-visible line for cover');
    assert.ok(text.includes(
      'Centred container: left inset 80px equals right inset 80px'),
      'centred container equal insets stated');
    assert.ok(text.includes('never leave it left-flush'),
      'centred container never left-flush');
    assert.ok(text.includes('Carousel behaviour'),
      'carousel behaviour block present');
    assert.ok(text.includes('scroll-snap-type x mandatory'),
      'carousel scroll-snap stated');
    assert.ok(text.includes('cards fully visible 3'),
      'carousel visible count stated');
    assert.ok(text.includes('next card peek 48px'),
      'carousel peek stated');
    assert.ok(text.includes('Arrows: 2'),
      'carousel arrows stated');
    assert.ok(text.includes('dots: 3'),
      'carousel dots stated');
    assert.ok(text.includes('Autoplay: data-autoplay=4000'),
      'carousel autoplay hint stated');
    assert.ok(text.includes('drag/swipe: yes'),
      'carousel drag/swipe stated');
    assert.ok(text.includes('loop: data-loop=true'),
      'carousel loop stated');
    assert.ok(text.includes('Elementor rebuild route'),
      'carousel Elementor route stated');
    assert.ok(text.includes('Never stretch the image'),
      'never stretch instruction');
    assert.ok(text.includes('Container max-width: 1200px'),
      'section container max-width measured');
    assert.ok(text.includes('padding left 40px'),
      'side padding measured');
    assert.ok(text.includes('Content inset inside the section: 80px'),
      'content inset from section edge measured');
    assert.ok(text.includes('never full-bleed'),
      'side spacing kept, not full-bleed');
    assert.ok(text.includes(
      'Gap between "Load interactive map" and ' +
      '"Small note under the button.": 12px'),
      'measured button-to-note gap named with px value');
    assert.ok(text.includes('every card the same size, 360px x 300px'),
      'equal card size with measured dimensions');
    assert.ok(text.includes('card aspect ratio 1.20:1'),
      'card aspect ratio stated');
    assert.ok(text.includes('truncate with ellipsis using line-clamp at 4 lines'),
      'truncation with measured line count');
    assert.ok(text.includes('Read More toggle'),
      'read more toggle instruction');
    assert.ok(text.includes('never make all cards tall'),
      'cards never grow tall');
    assert.ok(text.includes('column gap 24px'),
      'derived column gap matches fixture geometry');
    assert.ok(text.includes('row gap 24px'),
      'derived row gap matches fixture geometry');
    assert.ok(text.includes(
      'inner padding (top / right / bottom / left) ' +
      '24px / 24px / 24px / 24px'),
      'card inner padding per side stated');
    assert.ok(text.includes('border 1px solid rgb(221, 221, 221)'),
      'card border width/style/colour stated');
    assert.ok(text.includes('border radius 16px'),
      'card border radius stated');
    assert.ok(text.includes('Image inside card: 312px x 140px'),
      'image size inside card stated');
    assert.ok(text.includes('Text inside card: block 312px x 96px, 4 line(s)'),
      'text block size and line count stated');
    assert.ok(text.includes(
      'Gap between card image and card text: 16px'),
      'image to text gap stated');
    assert.ok(text.includes('Pixel accounting: occupies'),
      'per-element pixel accounting present');
    assert.ok(text.includes('Review card badge bar (REQUIRED element') &&
      text.includes('360px x 36px'),
      'badge bar measured size stated');
    assert.ok(text.includes(
      'full-bleed bar attached flush to the card'),
      'badge attachment stated as full-bleed top bar');
    assert.ok(text.includes(
      'do not make it a detached rounded pill'),
      'detached pill mistake named');
    assert.ok(text.includes('Review card photo aspect ratio 2.23:1'),
      'card photo aspect ratio hard constraint');
    assert.ok(text.includes('rating pill "5.0" on the right'),
      'name row rating pill measured');
    assert.ok(text.includes(
      'Card width against viewport: 360px in a 1280px viewport (28%'),
      'card width relative to viewport stated');
    assert.ok(text.includes('next card peeks in'),
      'carousel peek standing rule present');
    assert.ok(text.includes('per corner (top-left / top-right'),
      'per-corner radius stated');
    assert.ok(text.includes('border per side: top 1px solid'),
      'border per side stated');
    assert.ok(text.includes('box shadow'),
      'card shadow stated or Not Detected');
    assert.ok(text.includes('Card element map:'),
      'internal element map with px positions');
    assert.ok(text.includes('Card gap Custom CSS'),
      'scoped gap CSS block present');
    assert.ok(text.includes(
      'selector .pf-card-badge { margin: 0; width: 100%;'),
      'full-bleed badge CSS generated from measured values');
    assert.ok(text.includes('border-radius: 16px 16px 0 0'),
      'badge only top corners rounded in CSS');
    assert.ok(text.includes('-webkit-line-clamp: 4'),
      'line-clamp CSS with measured lines');
    assert.ok(text.includes(
      'Typography exact: font family Poppins, sans-serif'),
      'per-element font family stated');
    assert.ok(text.includes('weight 700'),
      'per-element font weight stated');
    assert.ok(text.includes('letter spacing -0.5px'),
      'per-element letter spacing stated');
    assert.ok(text.includes('colour rgb(10, 40, 90)'),
      'per-element text colour stated');
    assert.ok(text.includes('background image/gradient/pattern'),
      'per-element background gradient stated');
    assert.ok(text.includes(
      'box shadow 0px 8px 24px rgba(0, 0, 0, 0.12)'),
      'per-element shadow stated');
    assert.ok(text.includes(
      'Every section and element is measured pixel by pixel'),
      'standing pixel-by-pixel rule present');
    assert.ok(text.includes('Rating pill alignment (exact)'),
      'rating pill measured alignment stated');
    assert.ok(text.includes('optically centred inside'),
      'pill text centred rule stated');
    assert.ok(text.includes('align-items: center'),
      'pill flex centring CSS stated');
    assert.ok(text.includes('required element of the card'),
      'badge bar mandatory stated');
    assert.ok(text.includes('Tight card spacing'),
      'tight internal spacing stated');
    assert.ok(text.includes('Responsive steps for this section'),
      'responsive step-by-step stated');
    assert.ok(text.includes('Tablet device mode'),
      'tablet step stated');
    assert.ok(text.includes('Mobile device mode'),
      'mobile step stated');
  });

test('capture records line-clamp and aspect-ratio styles',
  function () {
    var capture = fs.readFileSync(path.join(ROOT, 'extension',
      'content', 'capture.js'), 'utf8');
    ['-webkit-line-clamp', 'line-clamp', 'text-overflow',
     'aspect-ratio'].forEach(function (prop) {
      assert.ok(capture.includes("'" + prop + "'"),
        prop + ' in computed style capture');
    });
    assert.ok(capture.includes('line_clamp'),
      'truncation record carries line_clamp');
    var fixture = fs.readFileSync(path.join(ROOT, 'tests',
      'fixtures', 'layout-discipline.html'), 'utf8');
    assert.ok(fixture.includes('-webkit-line-clamp:4'));
    assert.ok(fixture.includes('padding:64px 40px'));
  });

test('two-column ratio, crop, offset, gap and QA block',
  function () {
    var harness = require('./capture/knowledge-harness');
    var assetHarness = require('./capture/asset-harness');
    global.PixelForgeMapper = require(path.join(ROOT,
      'extension', 'mapper.js'));
    global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
    require(path.join(ROOT, 'extension', 'privacy.js'));
    global.PixelForgeAssets = require(path.join(ROOT,
      'extension', 'asset-library.js'));
    var prompt = require(path.join(ROOT, 'extension',
      'prompt-generator.js'));
    var pack = harness.loadRuntimePack();
    var bp = JSON.parse(JSON.stringify(
      assetHarness.fabricatedAssetBlueprint()));
    bp.header = null;
    bp.footer = null;
    bp.viewport = { width: 1280, height: 900 };
    bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
    var section = bp.pages[0].sections[0];
    var shape = comp('cmp-shape', {
      type: 'container', tag: 'div', parent_id: 'cmp-col-img',
      bbox: { x: 104, y: 88, width: 648, height: 364.5 },
      styles: { 'background-color': 'rgb(200, 30, 30)',
        'border-radius': '16px', 'z-index': '0' }
    });
    var img = comp('cmp-photo', {
      type: 'image', tag: 'img', alt: 'Team photo',
      parent_id: 'cmp-col-img',
      bbox: { x: 80, y: 64, width: 648, height: 364.5 },
      styles: { 'object-fit': 'cover',
        'object-position': '50% 50%',
        'border-radius': '16px', 'z-index': '1' },
      media: { kind: 'image',
        intrinsic: { width: 1600, height: 900 },
        rendered: { width: 648, height: 364.5 } }
    });
    var colImg = comp('cmp-col-img', {
      type: 'container', tag: 'div',
      parent_id: 'cmp-cols',
      bbox: { x: 80, y: 64, width: 672, height: 500 },
      children: [shape, img]
    });
    var heading = comp('cmp-h2', {
      type: 'heading', tag: 'h2', text: 'Service Areas',
      parent_id: 'cmp-col-text',
      bbox: { x: 792, y: 114, width: 408, height: 48 },
      styles: { 'font-size': '40px' }
    });
    var cropImg = comp('cmp-crop', {
      type: 'image', tag: 'img', alt: 'Cropped photo',
      parent_id: 'cmp-col-text',
      bbox: { x: 792, y: 200, width: 408, height: 300 },
      styles: { 'object-fit': 'cover',
        'object-position': '50% 50%' },
      media: { kind: 'image',
        intrinsic: { width: 1600, height: 900 },
        rendered: { width: 408, height: 300 } }
    });
    var colText = comp('cmp-col-text', {
      type: 'container', tag: 'div',
      parent_id: 'cmp-cols',
      bbox: { x: 792, y: 114, width: 408, height: 400 },
      children: [heading, cropImg]
    });
    var cols = comp('cmp-cols', {
      type: 'container', tag: 'div',
      parent_id: section.root.id,
      bbox: { x: 80, y: 64, width: 1120, height: 500 },
      styles: { 'align-items': 'center' },
      children: [colImg, colText]
    });
    section.root.bbox = { x: 0, y: 0, width: 1280,
      height: 628 };
    section.root.styles = {
      'max-width': '1200px', 'padding-left': '40px',
      'padding-right': '40px', 'padding-top': '64px',
      'padding-bottom': '64px'
    };
    section.root.children = [cols];
    var text = prompt.generateSectionPrompt(bp, pack,
      { now: '2026-12-12T12:00:00.000Z' });
    assert.ok(text.includes('Two-column layout ratio'),
      'two-column ratio block present');
    assert.ok(text.includes('Column 1 (image column): 672px'),
      'image column width px stated');
    assert.ok(text.includes('60% of the container content'),
      'image column percent stated');
    assert.ok(text.includes('Column 2 (text column): 408px'),
      'text column width px stated');
    assert.ok(text.includes('36.4% of the container content'),
      'text column percent stated');
    assert.ok(text.includes('Column gap 40px'),
      'mandatory column gap px stated');
    assert.ok(text.includes('never collapse the measured ' +
      'column gap'), 'gap never collapsed rule present');
    assert.ok(text.includes('centre-aligned'),
      'vertical alignment stated');
    assert.ok(text.includes('section max-width 1200px'),
      'section max-width in ratio line');
    assert.ok(text.includes('never let the image column ' +
      'swallow the text column'), 'ratio balance rule');
    assert.ok(text.includes('Image crop analysis'),
      'crop analysis present');
    assert.ok(text.includes('full image is visible with ' +
      'no crop'), 'matching aspect means full image');
    assert.ok(text.includes('crops the left and right ' +
      'sides'), 'cover crop sides stated');
    assert.ok(text.includes('23.5% of the image width'),
      'crop amount percent stated');
    assert.ok(text.includes('Offset exact'),
      'offset exact line present');
    assert.ok(text.includes('right peek 24px'),
      'right peek thickness stated');
    assert.ok(text.includes('bottom peek 24px'),
      'bottom peek thickness stated');
    assert.ok(text.includes('colour rgb(200, 30, 30)'),
      'offset colour stated');
    assert.ok(text.includes('Z-order behind the image'),
      'z-order stated');
    assert.ok(text.includes('Build this offset shape first'),
      'build shape first instruction');
    assert.ok(text.includes('Visual QA self-check'),
      'QA self-check block present');
    assert.ok(text.includes('image aspect ratio within ' +
      '2 percent'), 'QA image tolerance');
    assert.ok(text.includes('column ratio within 2 percent'),
      'QA column tolerance');
    assert.ok(text.includes('within 4px'),
      'QA offset/gap tolerance');
    assert.ok(text.includes('font sizes exact'),
      'QA font exact');
    assert.ok(text.includes('section padding exact'),
      'QA padding exact');
    assert.ok(text.includes('Proportion and visual weight'),
      'proportion principle present');
    assert.ok(text.includes('Container structure (exact ' +
      'tree, total 3 containers): ONE mother container, ' +
      'direction row'),
      'structure choice stated per section');
    assert.ok(text.includes('TWO child containers directly ' +
      'inside it'), 'mother plus two child containers chosen');
    assert.ok(text.includes('never 4'),
      'never four containers stated');
    assert.ok(text.includes('stacks 2 blocks vertically'),
      'child container reason stated');
    assert.ok(text.includes('each child container width ' +
      'to its measured percentage'),
      'child widths instruction present');
    assert.ok(text.includes('On mobile the two sides stack ' +
      'in measured order'), 'mobile stack order stated');
    assert.ok(text.includes('Container structure, section ' +
      'by section (exact tree): each section is ONE ' +
      'mother container'),
      'standing structure rule present');
    assert.ok(text.includes('no extra wrapper container'),
      'no wrapper rule present');
    assert.ok(text.includes('Content width frame: target ' +
      'content width 1140px'), '1140 frame stated per section');
    assert.ok(text.includes('scaling ratio to the 1140 ' +
      'frame is'), 'frame scaling ratio stated');
    assert.ok(text.includes('Content width frame 1140px'),
      'standing 1140 frame rule present');
    assert.ok(text.includes('Card size sense'),
      'card size sense rule present');
    assert.ok(text.includes('label See More where the ' +
      'source uses See More'), 'See More label rule present');
    assert.ok(text.includes('expands that card ' +
      'accordion-style'), 'accordion expand rule present');
    assert.ok(text.includes('plain text only: no button ' +
      'background, no pill, no border, no shadow'),
      'See More plain text rule present');
    assert.ok(text.includes('clicking the text itself ' +
      'expands the card'), 'click text expands rule');
    assert.ok(text.includes('cursor pointer'),
      'See More cursor pointer rule');
  });

test('container structure prefers lightest nesting (PF7-012)',
  function () {
    var harness = require('./capture/knowledge-harness');
    var assetHarness = require('./capture/asset-harness');
    global.PixelForgeMapper = require(path.join(ROOT,
      'extension', 'mapper.js'));
    global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
    require(path.join(ROOT, 'extension', 'privacy.js'));
    global.PixelForgeAssets = require(path.join(ROOT,
      'extension', 'asset-library.js'));
    var prompt = require(path.join(ROOT, 'extension',
      'prompt-generator.js'));
    var pack = harness.loadRuntimePack();
    function freshBp() {
      var bp = JSON.parse(JSON.stringify(
        assetHarness.fabricatedAssetBlueprint()));
      bp.header = null;
      bp.footer = null;
      bp.viewport = { width: 1280, height: 900 };
      bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
      return bp;
    }
    /* Two sides, neither needs its own background, padding
     * or stack: one row mother container, no children. */
    var bp = freshBp();
    var section = bp.pages[0].sections[0];
    var img = comp('cmp-solo-img', {
      type: 'image', tag: 'img', alt: 'Solo photo',
      parent_id: 'cmp-side-img',
      bbox: { x: 80, y: 64, width: 600, height: 400 },
      media: { kind: 'image',
        intrinsic: { width: 1200, height: 800 },
        rendered: { width: 600, height: 400 } }
    });
    var sideImg = comp('cmp-side-img', {
      type: 'container', tag: 'div', parent_id: 'cmp-sides',
      bbox: { x: 80, y: 64, width: 600, height: 400 },
      children: [img]
    });
    var heading = comp('cmp-solo-h', {
      type: 'heading', tag: 'h2', text: 'One heading side',
      parent_id: 'cmp-side-text',
      bbox: { x: 720, y: 64, width: 440, height: 400 },
      styles: { 'font-size': '40px' }
    });
    var sideText = comp('cmp-side-text', {
      type: 'container', tag: 'div', parent_id: 'cmp-sides',
      bbox: { x: 720, y: 64, width: 440, height: 400 },
      children: [heading]
    });
    var sides = comp('cmp-sides', {
      type: 'container', tag: 'div',
      parent_id: section.root.id,
      bbox: { x: 80, y: 64, width: 1080, height: 400 },
      children: [sideImg, sideText]
    });
    section.root.bbox = { x: 0, y: 0, width: 1280,
      height: 528 };
    section.root.children = [sides];
    var text = prompt.generateSectionPrompt(bp, pack,
      { now: '2026-12-12T12:00:00.000Z' });
    assert.ok(text.includes('total 3 containers): ONE ' +
      'mother container, direction row'),
      'mother plus two children chosen');
    assert.ok(text.includes('left child = Column 1, right ' +
      'child = Column 2'), 'left right children stated');
    assert.ok(text.includes('gap 40px (Measured)'),
      'structure gap stated');
    assert.ok(text.includes('no extra wrapper container ' +
      'between mother and children'),
      'no wrapper instruction');
    /* Plain stacked section: one mother, column direction. */
    var bp2 = freshBp();
    var section2 = bp2.pages[0].sections[0];
    var h2 = comp('cmp-plain-h', {
      type: 'heading', tag: 'h2', text: 'Plain section',
      parent_id: section2.root.id,
      bbox: { x: 80, y: 64, width: 800, height: 48 },
      styles: { 'font-size': '36px' }
    });
    section2.root.bbox = { x: 0, y: 0, width: 1280,
      height: 300 };
    section2.root.children = [h2];
    var text2 = prompt.generateSectionPrompt(bp2, pack,
      { now: '2026-12-12T12:00:00.000Z' });
    assert.ok(text2.includes('total 1 container): ONE ' +
      'mother container for this section, direction ' +
      'column'), 'plain section single mother container');
    assert.ok(text2.includes('no child containers and no ' +
      'wrapper container'),
      'single column no children stated');
    assert.ok(text2.includes('scaling ratio to the 1140 ' +
      'frame is 1.425'), 'frame ratio computed from source');
    assert.ok(text2.includes('TARGET pixel values') &&
      text2.includes('never recalculate'),
      'oversize guard stated as explicit target px');
  });

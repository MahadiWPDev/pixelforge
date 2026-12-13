'use strict';
/* PF7-003: long marketing homepage band detection. Mirrors
 * tests/fixtures/long-marketing-homepage.html in the DOM stub:
 * header + 10 content bands + footer = 12 sections, all bands in
 * generic nested divs with alternating backgrounds. */
var test = require('node:test');
var assert = require('node:assert/strict');
var stub = require('./dom-stub');
var loadCapture = require('./load-capture').loadCapture;
var h = stub.h;

function band(cls, top, height, bg, kids) {
  return h('div', {
    attrs: { 'class': 'band ' + cls },
    styles: { 'background-color': bg },
    rect: { x: 0, y: top, top: top, left: 0, width: 1280, height: height,
      right: 1280, bottom: top + height }
  }, kids);
}
function heading(tag, text, top) {
  return h(tag, { text: text, rect: { x: 100, y: top, top: top, left: 100,
    width: 600, height: 40, right: 700, bottom: top + 40 } });
}
function card(title, left, top) {
  return h('div', { attrs: { 'class': 'card' },
    rect: { x: left, y: top, top: top, left: left, width: 360, height: 180,
      right: left + 360, bottom: top + 180 } },
    [heading('h3', title, top + 10),
     h('p', { text: 'Card text.', rect: { x: left, y: top + 60, top: top + 60,
       left: left, width: 320, height: 60, right: left + 320, bottom: top + 120 } })]);
}

function marketingPage() {
  var y = 80;
  function next(height) { var top = y; y += height; return top; }
  var bands = [
    band('hero', next(520), 520, 'rgb(18, 58, 109)', [
      heading('h1', 'Move anywhere with confidence', 140),
      h('form', { rect: { x: 100, y: 300, top: 300, left: 100, width: 700,
        height: 200, right: 800, bottom: 500 } },
        [h('input', { attrs: { type: 'text', placeholder: 'City' } }),
         h('button', { attrs: { type: 'submit' }, text: 'Get quote' })])]),
    band('logos', next(160), 160, 'rgb(255, 255, 255)',
      [heading('h2', 'Trusted by', 640)]),
    band('services', next(480), 480, 'rgb(238, 243, 249)', [
      heading('h2', 'Our services', 800),
      h('div', { attrs: { 'class': 'cards' },
        rect: { x: 100, y: 880, top: 880, left: 100, width: 1080, height: 200,
          right: 1180, bottom: 1080 } },
        [card('Local', 100, 880), card('Long distance', 480, 880),
         card('Storage', 860, 880)])]),
    band('why', next(420), 420, 'rgb(255, 255, 255)',
      [heading('h2', 'Why choose us', 1280)]),
    band('carousel-band', next(460), 460, 'rgb(18, 58, 109)', [
      heading('h2', 'Recent moves', 1700),
      h('div', { attrs: { 'class': 'carousel' },
        rect: { x: 100, y: 1780, top: 1780, left: 100, width: 1080,
          height: 260, right: 1180, bottom: 2040 } },
        [h('div', { attrs: { 'class': 'slide' }, text: 'Slide one' }),
         h('div', { attrs: { 'class': 'slide' }, text: 'Slide two' })])]),
    band('steps', next(420), 420, 'rgb(247, 247, 247)',
      [heading('h2', 'How it works', 2160)]),
    band('stories', next(480), 480, 'rgb(255, 255, 255)', [
      heading('h2', 'Customer stories', 2580),
      h('div', { attrs: { 'class': 'cards' },
        rect: { x: 100, y: 2660, top: 2660, left: 100, width: 1080,
          height: 200, right: 1180, bottom: 2860 } },
        [card('Ana', 100, 2660), card('Ben', 480, 2660), card('Cid', 860, 2660)])]),
    band('pricing', next(420), 420, 'rgb(238, 243, 249)',
      [heading('h2', 'Pricing', 3060)]),
    band('faq', next(460), 460, 'rgb(255, 255, 255)', [
      heading('h2', 'Questions', 3480),
      h('details', {}, [h('summary', { text: 'How much?' }),
        h('p', { text: 'It depends.' })]),
      h('details', {}, [h('summary', { text: 'How long?' }),
        h('p', { text: 'A few days.' })])]),
    band('cta', next(300), 300, 'rgb(245, 158, 11)',
      [heading('h2', 'Ready to move?', 3880)])
  ];
  var content = h('div', { attrs: { 'class': 'content-wrap' },
    rect: { x: 0, y: 80, top: 80, left: 0, width: 1280, height: y - 80,
      right: 1280, bottom: y } }, bands);
  var header = h('header', { attrs: { 'class': 'topbar' },
    rect: { x: 0, y: 0, top: 0, left: 0, width: 1280, height: 80,
      right: 1280, bottom: 80 } },
    [h('nav', { text: 'Home Services About Contact' })]);
  var footer = h('footer', { attrs: { 'class': 'site-footer' },
    rect: { x: 0, y: y, top: y, left: 0, width: 1280, height: 240,
      right: 1280, bottom: y + 240 } },
    [h('p', { text: 'Copyright 2026 Fixture Movers' })]);
  var shell = h('div', { attrs: { 'class': 'page-shell' },
    rect: { x: 0, y: 0, top: 0, left: 0, width: 1280, height: y + 240,
      right: 1280, bottom: y + 240 } }, [header, content, footer]);
  var wrap = h('div', { attrs: { 'class': 'site-wrap' },
    rect: { x: 0, y: 0, top: 0, left: 0, width: 1280, height: y + 240,
      right: 1280, bottom: y + 240 } }, [shell]);
  var doc = stub.makeDocument([wrap], { scrollHeight: y + 240 });
  return { document: doc, window: stub.makeWindow(doc) };
}

test('long marketing homepage yields its 12 bands as sections in order', function () {
  var loaded = loadCapture(marketingPage());
  var entries = loaded.helpers.sectionRootEntries();
  assert.ok(entries.length >= 11,
    'expected at least 11 of 12 bands, got ' + entries.length + ': ' +
    entries.map(function (e) { return e.selector_evidence; }).join(' | '));
  assert.equal(entries[0].tag, 'header');
  assert.equal(entries[entries.length - 1].tag, 'footer');
});

test('cards inside a band do not become sections', function () {
  var loaded = loadCapture(marketingPage());
  var entries = loaded.helpers.sectionRootEntries();
  entries.forEach(function (e) {
    assert.ok(!/\.card($|[^a-z-])/.test(e.selector_evidence.split('>').pop()),
      'card leaked as section: ' + e.selector_evidence);
  });
});


/* PF7-009: card-group + unnamed fragment merge into the headed
 * section above; Notifications toast excluded; genuine headed
 * band with cards inside stays a section. */
function mergePage() {
  var header = h('header', { attrs: { 'class': 'topbar' },
    rect: { x: 0, y: 0, top: 0, left: 0, width: 1280, height: 80,
      right: 1280, bottom: 80 } },
    [h('nav', { text: 'Home Reviews Services' })]);
  var hero = band('hero', 80, 420, 'rgb(18, 58, 109)',
    [heading('h1', 'Move anywhere', 140)]);
  var reviewsHead = band('reviews-head', 500, 200,
    'rgb(255, 255, 255)',
    [heading('h2', 'Verified Google Review', 560)]);
  var reviewsCards = h('div', {
    attrs: { 'class': 'reviews-cards' },
    styles: { 'background-color': 'rgb(255, 255, 255)' },
    rect: { x: 0, y: 700, top: 700, left: 0, width: 1280,
      height: 260, right: 1280, bottom: 960 } },
    [h('div', { attrs: { 'class': 'cards' },
      rect: { x: 100, y: 720, top: 720, left: 100, width: 1080,
        height: 200, right: 1180, bottom: 920 } },
      [card('Ana', 100, 720), card('Ben', 480, 720),
       card('Cid', 860, 720)])]);
  var fragment = h('div', {
    attrs: { 'class': 'reviews-note' },
    styles: { 'background-color': 'rgb(255, 255, 255)' },
    rect: { x: 0, y: 960, top: 960, left: 0, width: 1280,
      height: 80, right: 1280, bottom: 1040 } },
    [h('p', { text: 'Reviews from verified customers.',
      rect: { x: 100, y: 980, top: 980, left: 100, width: 600,
        height: 24, right: 700, bottom: 1004 } })]);
  var services = band('services', 1040, 480, 'rgb(238, 243, 249)', [
    heading('h2', 'Our services', 1100),
    h('div', { attrs: { 'class': 'cards' },
      rect: { x: 100, y: 1180, top: 1180, left: 100, width: 1080,
        height: 200, right: 1180, bottom: 1380 } },
      [card('Local', 100, 1180), card('Storage', 480, 1180),
       card('Packing', 860, 1180)])]);
  var footer = h('footer', { attrs: { 'class': 'site-footer' },
    rect: { x: 0, y: 1520, top: 1520, left: 0, width: 1280,
      height: 240, right: 1280, bottom: 1760 } },
    [h('p', { text: 'Copyright 2026 Fixture Movers' })]);
  var toast = h('div', {
    attrs: { 'id': 'notifications', 'class': 'toast',
      'role': 'status', 'aria-live': 'polite' },
    styles: { position: 'fixed' },
    text: 'Saved',
    rect: { x: 980, y: 700, top: 700, left: 980, width: 260,
      height: 60, right: 1240, bottom: 760 } });
  var doc = stub.makeDocument(
    [header, hero, reviewsHead, reviewsCards, fragment, services,
     footer, toast], { scrollHeight: 1760 });
  return { document: doc, window: stub.makeWindow(doc) };
}

test('PF7-009 card-group and fragment merge, toast excluded',
  async function () {
    var loaded = loadCapture(mergePage());
    var entries = loaded.helpers.sectionRootEntries();
    assert.equal(entries.length, 5,
      'header, hero, reviews, services, footer: ' +
      entries.map(function (e) {
        return e.selector_evidence;
      }).join(' | '));
    var reviews = entries[2];
    assert.ok(/card-group/.test(
      reviews.boundary.basis.join(' ')));
    assert.equal(reviews.els.length, 3,
      'heading band + card-group + fragment merged');
    assert.equal(reviews.merged.length, 2);
    assert.ok(/card-group/.test(reviews.merged[0].reason));
    assert.ok(/fragment/.test(reviews.merged[1].reason));
    assert.ok(entries.every(function (e) {
      return !/notifications/.test(e.selector_evidence);
    }), 'toast is not a section');
    var bp = await loaded.capture.run('capture');
    var names = bp.pages[0].sections.map(function (sec) {
      return sec.suggested_name;
    });
    assert.ok(names.some(function (n) {
      return /Verified Google Review/.test(n);
    }), 'reviews section keeps its name: ' + names.join(', '));
    assert.ok(!names.some(function (n) {
      return /card group/i.test(n);
    }), 'no card-group section: ' + names.join(', '));
    var reviewsSection = bp.pages[0].sections.filter(
      function (sec) {
        return /Verified Google Review/.test(sec.suggested_name);
      })[0];
    var texts = [];
    (function walk(comp) {
      if (comp.text) texts.push(comp.text);
      comp.children.forEach(walk);
    })(reviewsSection.root);
    assert.ok(texts.indexOf('Ana') !== -1,
      'cards captured as components inside reviews section');
    assert.ok(bp.limitations.some(function (line) {
      return /Excluded overlay/.test(line) &&
        /notifications/.test(line);
    }), 'excluded overlay recorded in limitations');
  });

test('card carousel behaviour captured from styles and DOM',
  async function () {
    function reviewCard(title, left) {
      return h('div', { attrs: { 'class': 'review-card' },
        styles: { 'scroll-snap-align': 'start' },
        rect: { x: left, y: 200, top: 200, left: left,
          width: 360, height: 300, right: left + 360,
          bottom: 500 } },
        [heading('h3', title, 220)]);
    }
    var carousel = h('div', {
      attrs: { 'class': 'reviews-carousel',
        'data-autoplay': '4000', 'data-loop': 'true' },
      styles: { 'overflow-x': 'auto',
        'scroll-snap-type': 'x mandatory',
        'scroll-behavior': 'smooth',
        'touch-action': 'pan-x' },
      rect: { x: 0, y: 160, top: 160, left: 0, width: 1280,
        height: 420, right: 1280, bottom: 580 } },
      [reviewCard('Ana', 80), reviewCard('Ben', 464),
       reviewCard('Cid', 848), reviewCard('Dee', 1232),
       h('button', { attrs: { 'aria-label': 'Previous reviews',
         'class': 'carousel-prev' }, text: 'Prev' }),
       h('button', { attrs: { 'aria-label': 'Next reviews',
         'class': 'carousel-next' }, text: 'Next' }),
       h('span', { attrs: { 'class': 'dot active' } }),
       h('span', { attrs: { 'class': 'dot' } }),
       h('span', { attrs: { 'class': 'dot' } })]);
    var section = band('reviews', 80, 560, 'rgb(255, 255, 255)',
      [heading('h2', 'Customer reviews', 100), carousel]);
    var doc = stub.makeDocument([section],
      { scrollHeight: 800 });
    var loaded = loadCapture(
      { document: doc, window: stub.makeWindow(doc) });
    var bp = await loaded.capture.run('capture');
    var item = bp.interactions.items.filter(function (i) {
      return i.kind === 'carousel';
    })[0];
    assert.ok(item, 'carousel inventoried');
    var b = item.behaviour;
    assert.equal(b.mechanism,
      'horizontal scroll with scroll-snap');
    assert.equal(b.horizontal_scroll, true);
    assert.equal(b.scroll_snap_type, 'x mandatory');
    assert.equal(b.scroll_snap_align, 'start');
    assert.equal(b.arrow_count, 2);
    assert.equal(b.dot_count, 3);
    assert.equal(b.active_dot_index, 0);
    assert.ok(b.autoplay && /4000/.test(b.autoplay.hint));
    assert.equal(b.drag_swipe, true);
    assert.equal(b.cards_visible_fully, 3);
    assert.equal(b.peek_px, 48);
    assert.equal(b.gap_px, 24);
    assert.ok(/data-loop/.test(b.loop));
  });

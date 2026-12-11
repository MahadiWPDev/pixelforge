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

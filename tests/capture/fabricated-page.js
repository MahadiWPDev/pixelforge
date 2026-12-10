'use strict';
/*
 * One fabricated page shared by the mode-shape tests and the A4 baseline
 * Blueprint snapshot, so both describe exactly the same input.
 *
 * Structure (body children): header.site-header (nav with 2 links),
 * main (hero section, card-grid section with 3 cards, form section),
 * footer.site-footer. Geometry/styles are invented but fixed and
 * internally consistent (children sit inside their parents at the
 * offsets the padding/gap values imply, per-side longhands match the
 * shorthands), so Groups H/I geometry reasoning has realistic input.
 * The baseline snapshot records the Blueprint shape this produces.
 *
 * The form deliberately includes a hidden field and a password field with
 * NO value attributes in the stub: capture must record structure only.
 * (The HTML form fixture carries pre-filled values for the Group Q
 * privacy assertions; nothing here reads field values.)
 */
var stub = require('./dom-stub');
var h = stub.h;

function paddingSides(top, right, bottom, left) {
  return {
    padding: top + 'px ' + right + 'px',
    'padding-top': top + 'px', 'padding-right': right + 'px',
    'padding-bottom': bottom + 'px', 'padding-left': left + 'px'
  };
}

function card(title, x) {
  return h('article', {
    attrs: { 'class': 'card' },
    rect: { left: x, top: 760, width: 300, height: 320 },
    styles: Object.assign({
      'background-color': 'rgb(255, 255, 255)',
      'border-radius': '12px',
      'border-top-left-radius': '12px', 'border-top-right-radius': '12px',
      'border-bottom-right-radius': '12px',
      'border-bottom-left-radius': '12px',
      'box-shadow': '0 2px 8px rgba(0, 0, 0, 0.1)'
    }, paddingSides(20, 20, 20, 20))
  }, [
    h('img', {
      attrs: { src: '/images/' + title.toLowerCase() + '.jpg', alt: title + ' photo' },
      rect: { left: x + 20, top: 780, width: 260, height: 160 },
      currentSrc: 'http://localhost:8931/images/' + title.toLowerCase() + '.jpg'
    }),
    h('h3', { text: title, rect: { left: x + 20, top: 952, width: 260, height: 28 },
      styles: { 'font-size': '20px', 'font-weight': '700' } }),
    h('p', { text: 'Short description of ' + title + '.',
      rect: { left: x + 20, top: 988, width: 260, height: 36 } }),
    h('a', { attrs: { href: '/services/' + title.toLowerCase() },
      text: 'Learn more', rect: { left: x + 20, top: 1032, width: 110, height: 24 } })
  ]);
}

function buildFabricatedPage() {
  var header = h('header', {
    attrs: { 'class': 'site-header' },
    rect: { left: 0, top: 0, width: 1280, height: 72 },
    styles: { position: 'sticky', top: '0px',
      'background-color': 'rgb(20, 33, 61)' }
  }, [
    h('nav', { attrs: { 'class': 'main-nav' },
      rect: { left: 24, top: 16, width: 600, height: 40 } }, [
      h('a', { attrs: { href: '/' }, text: 'Home',
        rect: { left: 24, top: 24, width: 60, height: 24 } }),
      h('a', { attrs: { href: '/about' }, text: 'About',
        rect: { left: 100, top: 24, width: 60, height: 24 } })
    ])
  ]);

  var hero = h('section', {
    attrs: { 'class': 'hero' },
    rect: { left: 0, top: 72, width: 1280, height: 560 },
    styles: Object.assign(
      { 'background-color': 'rgb(241, 245, 249)' },
      paddingSides(80, 24, 80, 24))
  }, [
    h('h1', { text: 'We build fast websites',
      rect: { left: 24, top: 152, width: 700, height: 60 },
      styles: { 'font-size': '48px', 'font-weight': '800', 'line-height': '56px' } }),
    h('p', { text: 'A short supporting sentence for the hero.',
      rect: { left: 24, top: 228, width: 560, height: 52 },
      styles: { 'font-size': '18px' } }),
    h('a', {
      attrs: { 'class': 'cta', href: '/contact' },
      text: 'Start a project',
      rect: { left: 24, top: 296, width: 190, height: 52 },
      styles: Object.assign({
        display: 'inline-block',
        'background-color': 'rgb(252, 163, 17)',
        color: 'rgb(20, 33, 61)',
        'border-radius': '999px',
        'border-top-left-radius': '999px',
        'border-top-right-radius': '999px',
        'border-bottom-right-radius': '999px',
        'border-bottom-left-radius': '999px'
      }, paddingSides(14, 28, 14, 28))
    })
  ]);

  var cards = h('section', {
    attrs: { 'class': 'services' },
    rect: { left: 0, top: 632, width: 1280, height: 560 },
    styles: paddingSides(64, 24, 64, 24)
  }, [
    h('h2', { text: 'Services', rect: { left: 24, top: 696, width: 400, height: 40 },
      styles: { 'font-size': '32px', 'font-weight': '700' } }),
    h('div', {
      attrs: { 'class': 'card-grid' },
      rect: { left: 24, top: 760, width: 948, height: 320 },
      styles: {
        display: 'grid', gap: '24px',
        'row-gap': '24px', 'column-gap': '24px',
        'grid-template-columns': '300px 300px 300px',
        'grid-template-rows': '320px'
      }
    }, [card('Alpha', 24), card('Beta', 348), card('Gamma', 672)])
  ]);

  var formSection = h('section', {
    attrs: { 'class': 'contact' },
    rect: { left: 0, top: 1192, width: 1280, height: 420 }
  }, [
    h('h2', { text: 'Contact', rect: { left: 24, top: 1216, width: 400, height: 40 },
      styles: { 'font-size': '32px', 'font-weight': '700' } }),
    h('form', {
      attrs: { action: '/contact', method: 'post' },
      rect: { left: 24, top: 1272, width: 560, height: 300 }
    }, [
      h('label', { attrs: { 'for': 'field-name' }, text: 'Your name',
        rect: { left: 24, top: 1272, width: 200, height: 22 } }),
      h('input', {
        attrs: { id: 'field-name', type: 'text', name: 'name', placeholder: 'Full name' },
        rect: { left: 24, top: 1300, width: 520, height: 44 }, required: true
      }),
      h('label', { attrs: { 'for': 'field-email' }, text: 'Email',
        rect: { left: 24, top: 1356, width: 200, height: 22 } }),
      h('input', {
        attrs: { id: 'field-email', type: 'email', name: 'email', placeholder: 'you@example.com' },
        rect: { left: 24, top: 1384, width: 520, height: 44 }, required: true
      }),
      h('input', { attrs: { type: 'hidden', name: 'form_token' },
        rect: { width: 0, height: 0 }, styles: { display: 'none' } }),
      h('input', {
        attrs: { type: 'password', name: 'password', placeholder: 'Password' },
        rect: { left: 24, top: 1440, width: 520, height: 44 }
      }),
      h('button', { attrs: { type: 'submit' }, text: 'Send message',
        rect: { left: 24, top: 1496, width: 180, height: 48 },
        styles: { 'background-color': 'rgb(20, 33, 61)', color: 'rgb(255, 255, 255)' } })
    ])
  ]);

  var main = h('main', { rect: { left: 0, top: 72, width: 1280, height: 1540 } },
    [hero, cards, formSection]);

  var footer = h('footer', {
    attrs: { 'class': 'site-footer' },
    rect: { left: 0, top: 1612, width: 1280, height: 180 },
    styles: { 'background-color': 'rgb(20, 33, 61)', color: 'rgb(255, 255, 255)' }
  }, [
    h('p', { text: 'Copyright 2026 Fabricated Co.',
      rect: { left: 24, top: 1636, width: 400, height: 24 } }),
    h('a', { attrs: { href: '/privacy' }, text: 'Privacy',
      rect: { left: 24, top: 1676, width: 80, height: 24 } })
  ]);

  var document = stub.makeDocument([header, main, footer], {
    title: 'Fabricated Fixture Page',
    scrollHeight: 1792
  });
  var window = stub.makeWindow(document, {
    url: 'http://localhost:8931/fixture.html',
    innerWidth: 1280,
    innerHeight: 800
  });
  return { document: document, window: window };
}

module.exports = { buildFabricatedPage: buildFabricatedPage };

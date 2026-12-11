'use strict';
/* Phase 1 Groups M (header/footer detection and structure),
 * N (shadow DOM, iframes, embeds, overlays) and O (interaction and
 * motion inventory). LV only: fabricated pages via the DOM stub and
 * fake CDP payloads; nothing here is Chrome-verified. Capture never
 * clicks, opens or advances page components in these tests. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var stub = require('./dom-stub');
var h = stub.h;
var buildFabricatedPage = require('./fabricated-page').buildFabricatedPage;
var loadCapture = require('./load-capture').loadCapture;
var validate = require('./schema-validator').validate;

var ROOT = path.join(__dirname, '..', '..');
var schema = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'schemas', 'blueprint.schema.json'), 'utf8'));

function pageWith(bodyChildren, opts) {
  opts = opts || {};
  var doc = stub.makeDocument(bodyChildren, {
    title: opts.title || 'M/N/O Fixture',
    scrollHeight: opts.scrollHeight || 1600
  });
  var win = stub.makeWindow(doc, {
    url: opts.url || 'http://localhost:8931/mno.html',
    innerWidth: 1280,
    innerHeight: 800
  });
  return { document: doc, window: win };
}
async function capturePage(bodyChildren, opts) {
  return loadCapture(pageWith(bodyChildren, opts)).capture.run('capture');
}
function allSections(bp) {
  var out = [];
  if (bp.header) out.push(bp.header);
  bp.pages[0].sections.forEach(function (s) { out.push(s); });
  if (bp.footer) out.push(bp.footer);
  return out;
}
function allComponents(bp) {
  var out = [];
  allSections(bp).forEach(function (section) {
    (function walk(comp) {
      out.push(comp);
      comp.children.forEach(walk);
    })(section.root);
  });
  return out;
}
function byClass(bp, cls) {
  return allComponents(bp).filter(function (c) {
    return c.class_names.indexOf(cls) !== -1;
  })[0];
}
function ndByKind(bp, kind) {
  return bp.confidence_summary.not_detected.filter(function (rec) {
    return rec.kind === kind;
  })[0];
}
function tick() {
  return new Promise(function (resolve) { setImmediate(resolve); });
}
function navWithLinks() {
  return h('nav', { attrs: { 'class': 'main-nav' },
    rect: { left: 300, top: 16, width: 600, height: 40 } }, [
    h('a', { attrs: { href: '/' }, text: 'Home',
      rect: { left: 300, top: 24, width: 60, height: 24 } }),
    h('a', { attrs: { href: '/about' }, text: 'About',
      rect: { left: 380, top: 24, width: 60, height: 24 } })
  ]);
}

/* ---------------- M1: detection beyond first-child ---------------- */

test('M1 wrapped sticky header that is not the first root is found and ranked', async function () {
  var topbar = h('div', { attrs: { 'class': 'announcement-bar' },
    rect: { left: 0, top: 0, width: 1280, height: 36 } }, [
    h('p', { text: 'Sale ends soon', rect: { width: 300, height: 20 } })
  ]);
  var header = h('header', { attrs: { 'class': 'site-header' },
    rect: { left: 0, top: 36, width: 1280, height: 76 },
    styles: { position: 'sticky', top: '0px' } }, [
    h('a', { attrs: { 'class': 'logo', href: '/' }, text: 'Brand',
      rect: { left: 24, top: 56, width: 120, height: 36 },
      styles: { 'font-size': '24px', 'font-weight': '800' } }),
    navWithLinks()
  ]);
  var wrap = h('div', { attrs: { 'class': 'masthead-wrap' },
    rect: { left: 0, top: 36, width: 1280, height: 76 } }, [header]);
  var main = h('main', { rect: { left: 0, top: 112, width: 1280, height: 900 } }, [
    h('section', { rect: { left: 0, top: 112, width: 1280, height: 900 } }, [
      h('h1', { text: 'Wrapped header page', rect: { width: 600, height: 48 } })
    ])
  ]);
  var footer = h('footer', { attrs: { 'class': 'site-footer' },
    rect: { left: 0, top: 1420, width: 1280, height: 180 } }, [
    h('p', { text: 'Copyright 2026 Brand.', rect: { width: 400, height: 24 } })
  ]);
  var bp = await capturePage([topbar, wrap, main, footer],
    { scrollHeight: 1600 });
  assert.ok(bp.header, 'header detected despite wrapper and topbar');
  assert.equal(bp.header.type, 'header');
  assert.equal(bp.header.selection.method, 'auto-detected');
  var detection = bp.landmark_detection.header;
  assert.match(detection.chosen_selector_evidence, /> header$/);
  assert.equal(detection.candidates[0].chosen, true);
  assert.ok(detection.candidates[0].basis.some(function (b) {
    return /sticky at top/.test(b);
  }), 'sticky behaviour in ranking basis');
  /* PF7-003: band expansion now promotes the wrapped header to a
   * section root itself, so the old "wrapped inside a root" basis
   * no longer applies; the header being a root is the stronger
   * outcome and is what is asserted instead. */
  assert.ok(!bp.pages[0].sections.some(function (s) {
    return s.root.class_names.indexOf('masthead-wrap') !== -1;
  }), 'masthead wrapper no longer swallows the header as a section');
  assert.ok(bp.pages[0].sections.some(function (s) {
    return s.root.class_names.indexOf('announcement-bar') !== -1;
  }), 'announcement bar stays a section, not the header');
  assert.equal(bp.header.structure.navigation.present, true);
  assert.deepEqual(validate(schema, bp), []);
});

test('M1 mid-page footer-like block is not mischosen; Low candidate listed', async function () {
  var header = h('header', { attrs: { 'class': 'site-header' },
    rect: { left: 0, top: 0, width: 1280, height: 72 } }, [navWithLinks()]);
  var footerCta = h('div', { attrs: { 'class': 'footer-cta' },
    rect: { left: 0, top: 900, width: 1280, height: 200 } }, [
    h('h2', { text: 'Ready to start?', rect: { width: 500, height: 40 } }),
    h('p', { text: 'Copyright talk is cheap; start today.',
      rect: { width: 500, height: 24 } }),
    h('a', { attrs: { href: '/contact' }, text: 'Contact',
      rect: { width: 120, height: 24 } })
  ]);
  var main = h('main', { rect: { left: 0, top: 72, width: 1280, height: 2100 } }, [
    h('section', { rect: { left: 0, top: 72, width: 1280, height: 800 } }, [
      h('h1', { text: 'Long page', rect: { width: 500, height: 48 } })
    ]),
    footerCta,
    h('section', { rect: { left: 0, top: 1200, width: 1280, height: 900 } }, [
      h('h2', { text: 'More content', rect: { width: 500, height: 40 } })
    ])
  ]);
  var footer = h('footer', { attrs: { 'class': 'site-footer' },
    rect: { left: 0, top: 2220, width: 1280, height: 180 } }, [
    h('p', { text: 'Copyright 2026 Brand. All rights reserved.',
      rect: { width: 500, height: 24 } }),
    h('a', { attrs: { href: '/privacy' }, text: 'Privacy',
      rect: { width: 80, height: 24 } })
  ]);
  var bp = await capturePage([header, main, footer],
    { scrollHeight: 2400 });
  assert.ok(bp.footer, 'real footer chosen');
  assert.match(bp.landmark_detection.footer.chosen_selector_evidence,
    /> footer$/);
  var ctaCandidate = bp.landmark_detection.footer.candidates.filter(
    function (c) { return c.basis.some(function (b) { return /mid-page/.test(b); }); })[0];
  assert.ok(ctaCandidate, 'mid-page footer-like block listed as candidate');
  assert.equal(ctaCandidate.chosen, false);
  assert.equal(ctaCandidate.confidence_level, 'Low');
  assert.ok(ctaCandidate.basis.some(function (b) {
    return /mid-page/.test(b);
  }));
  assert.ok(bp.pages[0].sections.some(function (s) {
    return s.root.class_names.indexOf('footer-cta') !== -1;
  }), 'footer-like block remains a page section');
  assert.deepEqual(validate(schema, bp), []);
});

test('M1 only a weak mid-page candidate: no footer guessed, Low recorded', async function () {
  var section = h('section', { rect: { width: 1280, height: 2000 } }, [
    h('h1', { text: 'Page', rect: { width: 400, height: 48 } }),
    h('div', { attrs: { 'class': 'footer-note' },
      rect: { left: 0, top: 900, width: 1280, height: 120 } }, [
      h('p', { text: 'Copyright 2026 Someone.',
        rect: { width: 400, height: 24 } })
    ])
  ]);
  var bp = await capturePage([section], { scrollHeight: 2400 });
  assert.equal(bp.footer, null);
  assert.equal(bp.landmark_detection.footer.chosen_selector_evidence, null);
  assert.equal(bp.landmark_detection.footer.confidence_level, 'Low');
  assert.ok(bp.landmark_detection.footer.candidates.length >= 1);
  assert.ok(bp.limitations.some(function (l) {
    return /No footer element was detected/.test(l);
  }));
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- M2: logo capture ---------------- */

test('M2 image logo: intrinsic/rendered, alt, link, position', async function () {
  var header = h('header', { attrs: { 'class': 'site-header' },
    rect: { left: 0, top: 0, width: 1280, height: 76 } }, [
    h('a', { attrs: { 'class': 'logo', href: '/' },
      rect: { left: 24, top: 14, width: 180, height: 48 } }, [
      h('img', { attrs: { src: '/logo.png', alt: 'Brand logo' },
        rect: { left: 24, top: 14, width: 180, height: 48 },
        currentSrc: 'http://localhost:8931/logo.png',
        props: { naturalWidth: 360, naturalHeight: 96 } })
    ]),
    navWithLinks()
  ]);
  var bp = await capturePage([header,
    h('section', { rect: { top: 76, width: 1280, height: 600 } }, [
      h('h1', { text: 'Page', rect: { width: 400, height: 48 } })
    ])]);
  var logo = bp.header.structure.logo;
  assert.equal(logo.kind, 'image');
  assert.deepEqual(logo.intrinsic, { width: 360, height: 96 });
  assert.deepEqual(logo.rendered, { width: 180, height: 48 });
  assert.equal(logo.alt, 'Brand logo');
  assert.equal(logo.accessible_name, 'Brand logo');
  assert.equal(logo.link_href, '/');
  assert.equal(logo.position.relative, 'left');
  assert.equal(logo.evidence, 'Inferred');
  assert.deepEqual(validate(schema, bp), []);
});

test('M2 SVG logo and text logo recorded as such, not missing images', async function () {
  var svgHeader = h('header', { attrs: { 'class': 'site-header' },
    rect: { left: 0, top: 0, width: 1280, height: 76 } }, [
    h('a', { attrs: { 'class': 'brand', href: '/' },
      rect: { left: 24, top: 14, width: 220, height: 48 } }, [
      h('svg', { attrs: { 'class': 'logo-svg', viewBox: '0 0 220 60',
          role: 'img', 'aria-label': 'Fixture logo' },
        rect: { left: 24, top: 14, width: 220, height: 48 },
        props: { outerHTML: '<svg viewBox="0 0 220 60"><rect x="2" y="8" width="44" height="44"></rect></svg>' } })
    ]),
    navWithLinks()
  ]);
  var bp = await capturePage([svgHeader,
    h('section', { rect: { top: 76, width: 1280, height: 600 } }, [
      h('h1', { text: 'Page', rect: { width: 400, height: 48 } })
    ])]);
  assert.equal(bp.header.structure.logo.kind, 'svg');
  assert.equal(bp.header.structure.logo.view_box, '0 0 220 60');
  assert.deepEqual(bp.header.structure.logo.intrinsic,
    { width: 220, height: 60 });
  assert.equal(bp.header.structure.logo.accessible_name, 'Fixture logo');

  var textHeader = h('header', { attrs: { 'class': 'site-header' },
    rect: { left: 0, top: 0, width: 1280, height: 76 } }, [
    h('a', { attrs: { 'class': 'logo', href: '/' }, text: 'PixelForge',
      rect: { left: 24, top: 20, width: 180, height: 36 },
      styles: { 'font-size': '24px', 'font-weight': '800',
        'font-family': 'Poppins, sans-serif', color: 'rgb(20, 33, 61)' } }),
    navWithLinks()
  ]);
  var bp2 = await capturePage([textHeader,
    h('section', { rect: { top: 76, width: 1280, height: 600 } }, [
      h('h1', { text: 'Page', rect: { width: 400, height: 48 } })
    ])]);
  var logo = bp2.header.structure.logo;
  assert.equal(logo.kind, 'text');
  assert.equal(logo.text, 'PixelForge');
  assert.equal(logo.typography.font_size, '24px');
  assert.equal(logo.typography.font_weight, '800');
  assert.match(logo.typography.font_family, /Poppins/);
  assert.deepEqual(validate(schema, bp2), []);
});

/* ---------------- M3: navigation structure ---------------- */

test('M3 nested nav levels, dropdown/mega flags, toggle and CTAs; flat nav invents none', async function () {
  var mega = h('div', { attrs: { 'class': 'mega-menu' },
    rect: { left: 200, top: 76, width: 900, height: 300 } }, [
    h('div', { rect: { width: 280, height: 260 } }, [
      h('h3', { text: 'Design', rect: { width: 200, height: 28 } }),
      h('a', { attrs: { href: '/web-design' }, text: 'Web design',
        rect: { width: 180, height: 24 } })
    ]),
    h('div', { rect: { width: 280, height: 260 } }, [
      h('h3', { text: 'Stores', rect: { width: 200, height: 28 } }),
      h('a', { attrs: { href: '/stores' }, text: 'Online stores',
        rect: { width: 180, height: 24 } })
    ])
  ]);
  var nav = h('nav', { attrs: { 'class': 'main-nav',
      'aria-label': 'Primary' },
    rect: { left: 300, top: 16, width: 700, height: 44 } }, [
    h('ul', { rect: { width: 700, height: 44 } }, [
      h('li', { rect: { width: 80, height: 44 } }, [
        h('a', { attrs: { href: '/' }, text: 'Home',
          rect: { width: 60, height: 24 } })
      ]),
      h('li', { attrs: { 'class': 'has-dropdown' },
        rect: { width: 120, height: 44 } }, [
        h('a', { attrs: { href: '#services', 'aria-haspopup': 'true' },
          text: 'Services', rect: { width: 100, height: 24 } }),
        h('ul', { attrs: { 'class': 'dropdown' },
          rect: { left: 400, top: 76, width: 230, height: 150 } }, [
          h('li', { rect: { width: 200, height: 36 } }, [
            h('a', { attrs: { href: '/design' }, text: 'Web design',
              rect: { width: 180, height: 24 } }),
            h('ul', { rect: { width: 200, height: 80 } }, [
              h('li', { rect: { width: 180, height: 36 } }, [
                h('a', { attrs: { href: '/design/branding' },
                  text: 'Branding', rect: { width: 160, height: 24 } })
              ])
            ])
          ]),
          h('li', { rect: { width: 200, height: 36 } }, [
            h('a', { attrs: { href: '/care' }, text: 'Care plans',
              rect: { width: 180, height: 24 } })
          ])
        ])
      ]),
      h('li', { attrs: { 'class': 'has-mega' },
        rect: { width: 120, height: 44 } }, [
        h('a', { attrs: { href: '#products', 'aria-haspopup': 'true' },
          text: 'Products', rect: { width: 100, height: 24 } }),
        mega
      ])
    ])
  ]);
  var header = h('header', { attrs: { 'class': 'site-header' },
    rect: { left: 0, top: 0, width: 1280, height: 76 } }, [
    h('a', { attrs: { 'class': 'logo', href: '/' }, text: 'Brand',
      rect: { left: 24, top: 20, width: 120, height: 36 } }),
    nav,
    h('button', { attrs: { 'class': 'menu-toggle', type: 'button',
        'aria-expanded': 'false', 'aria-controls': 'mobile-menu',
        'aria-label': 'Menu' },
      rect: { left: 1100, top: 18, width: 48, height: 40 } }),
    h('a', { attrs: { 'class': 'header-cta', href: '#contact' },
      text: 'Get a quote',
      rect: { left: 1020, top: 16, width: 150, height: 44 },
      styles: { display: 'inline-block',
        'background-color': 'rgb(252, 163, 17)' } })
  ]);
  var bp = await capturePage([header,
    h('section', { rect: { top: 76, width: 1280, height: 600 } }, [
      h('h1', { text: 'Page', rect: { width: 400, height: 48 } })
    ])]);
  var structure = bp.header.structure;
  var navRecord = structure.navigation.navs[0];
  assert.equal(navRecord.accessible_name, 'Primary');
  assert.equal(navRecord.max_level, 3, 'exact nesting levels');
  assert.equal(navRecord.has_dropdown, true);
  assert.equal(navRecord.has_mega_menu, true);
  var services = navRecord.items[1];
  assert.equal(services.label, 'Services');
  assert.equal(services.level, 1);
  assert.equal(services.has_dropdown, true);
  assert.equal(services.dropdown_state, 'captured-visible');
  assert.equal(services.children[0].level, 2);
  assert.equal(services.children[0].children[0].label, 'Branding');
  assert.equal(services.children[0].children[0].level, 3);
  assert.equal(navRecord.items[2].has_mega_menu, true);
  assert.ok(structure.mobile_toggle);
  assert.equal(structure.mobile_toggle.current_state, 'collapsed');
  assert.equal(structure.mobile_toggle.aria_controls, 'mobile-menu');
  assert.equal(structure.ctas.length, 1);
  assert.equal(structure.ctas[0].label, 'Get a quote');
  assert.deepEqual(validate(schema, bp), []);

  var flat = await loadCapture(buildFabricatedPage()).capture.run('capture');
  var flatNav = flat.header.structure.navigation.navs[0];
  assert.equal(flatNav.max_level, 1);
  assert.equal(flatNav.has_dropdown, false, 'no invented dropdowns');
  assert.equal(flatNav.has_mega_menu, false);
  assert.equal(flat.header.structure.mobile_toggle, null);
});

test('M3 hidden dropdown inventoried, contents Not Detected and not harvested', async function () {
  var nav = h('nav', { attrs: { 'class': 'main-nav' },
    rect: { left: 300, top: 16, width: 600, height: 44 } }, [
    h('ul', { rect: { width: 600, height: 44 } }, [
      h('li', { attrs: { 'class': 'has-dropdown' },
        rect: { width: 140, height: 44 } }, [
        h('a', { attrs: { href: '#services', 'aria-haspopup': 'true' },
          text: 'Services', rect: { width: 110, height: 24 } }),
        h('ul', { attrs: { 'class': 'dropdown' },
          styles: { display: 'none' },
          rect: { width: 230, height: 150 } }, [
          h('li', {}, [h('a', { attrs: { href: '/secret' },
            text: 'Hidden dropdown link',
            rect: { width: 180, height: 24 } })])
        ])
      ])
    ])
  ]);
  var header = h('header', { attrs: { 'class': 'site-header' },
    rect: { left: 0, top: 0, width: 1280, height: 76 } }, [nav]);
  var bp = await capturePage([header,
    h('section', { rect: { top: 76, width: 1280, height: 600 } }, [
      h('h1', { text: 'Page', rect: { width: 400, height: 48 } })
    ])]);
  var item = bp.header.structure.navigation.navs[0].items[0];
  assert.equal(item.has_dropdown, true);
  assert.equal(item.dropdown_state, 'hidden-not-detected');
  assert.deepEqual(item.children, []);
  assert.ok(!JSON.stringify(bp).includes('Hidden dropdown link'),
    'hidden dropdown text never harvested');
  var dropdownItems = bp.interactions.items.filter(function (i) {
    return i.kind === 'dropdown';
  });
  assert.ok(dropdownItems.length >= 1);
  assert.equal(dropdownItems[0].tested, false);
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- M4: footer structure ---------------- */

test('M4 footer columns, link groups, copyright, social, newsletter; absent stays absent', async function () {
  function column(heading, links, x) {
    return h('div', { rect: { left: x, top: 1100, width: 260, height: 260 } },
      [h('h3', { text: heading, rect: { width: 200, height: 28 } }),
       h('ul', { rect: { width: 220, height: 140 } },
         links.map(function (link) {
           return h('li', { rect: { width: 200, height: 32 } }, [
             h('a', { attrs: { href: link[1] }, text: link[0],
               rect: { width: 180, height: 24 } })
           ]);
         }))]);
  }
  var footer = h('footer', { attrs: { 'class': 'site-footer' },
    rect: { left: 0, top: 1040, width: 1280, height: 560 } }, [
    h('div', { attrs: { 'class': 'footer-grid' },
      rect: { left: 40, top: 1100, width: 1200, height: 300 },
      styles: { display: 'grid',
        'grid-template-columns': '2fr 1fr 1fr 1.4fr',
        gap: '40px', 'row-gap': '40px', 'column-gap': '40px' } }, [
      h('div', { rect: { left: 40, top: 1100, width: 340, height: 260 } }, [
        h('div', { attrs: { 'class': 'brand' }, text: 'PixelForge',
          rect: { width: 220, height: 36 } }),
        h('p', { text: 'Short brand blurb.', rect: { width: 300, height: 48 } }),
        h('a', { attrs: { href: 'https://facebook.com/pixelforge',
            'aria-label': 'Facebook' },
          rect: { width: 36, height: 36 } }),
        h('a', { attrs: { href: 'https://instagram.com/pixelforge',
            'aria-label': 'Instagram' },
          rect: { width: 36, height: 36 } })
      ]),
      column('Services', [['Web design', '/design'],
        ['Online stores', '/stores'], ['Care plans', '/care']], 420),
      column('Company', [['About', '/about'], ['Work', '/work'],
        ['Contact', '/contact']], 720),
      h('div', { rect: { left: 1020, top: 1100, width: 300, height: 260 } }, [
        h('h3', { text: 'Newsletter', rect: { width: 200, height: 28 } }),
        h('p', { text: 'One practical email a month.',
          rect: { width: 280, height: 24 } }),
        h('form', { attrs: { 'class': 'newsletter', action: '#',
            method: 'post' },
          rect: { width: 300, height: 52 } }, [
          h('input', { attrs: { type: 'email', name: 'newsletter_email',
              placeholder: 'Email address', 'aria-label': 'Email address' },
            rect: { width: 200, height: 48 } }),
          h('button', { attrs: { type: 'submit' }, text: 'Join',
            rect: { width: 80, height: 48 } })
        ])
      ])
    ]),
    h('div', { attrs: { 'class': 'footer-bar' },
      rect: { left: 40, top: 1480, width: 1200, height: 60 } }, [
      h('span', { text: 'Copyright 2026 PixelForge Studio. All rights reserved.',
        rect: { width: 520, height: 24 } }),
      h('a', { attrs: { href: '/privacy' }, text: 'Privacy',
        rect: { width: 80, height: 24 } })
    ])
  ]);
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 1000 } }, [
      h('h1', { text: 'Page', rect: { width: 400, height: 48 } })
    ]), footer], { scrollHeight: 1600 });
  assert.ok(bp.footer);
  var structure = bp.footer.structure;
  assert.equal(structure.columns.count, 4);
  assert.equal(structure.columns.items[1].heading, 'Services');
  var headings = structure.link_groups.map(function (g) { return g.heading; });
  assert.ok(headings.indexOf('Services') !== -1);
  assert.ok(headings.indexOf('Company') !== -1);
  var services = structure.link_groups.filter(function (g) {
    return g.heading === 'Services';
  })[0];
  assert.equal(services.link_count, 3);
  assert.equal(services.links[0].label, 'Web design');
  assert.match(structure.copyright.text, /Copyright 2026/);
  assert.equal(structure.social.present, true);
  assert.deepEqual(structure.social.links.map(function (s) {
    return s.network;
  }).sort(), ['facebook', 'instagram']);
  assert.ok(structure.newsletter);
  assert.equal(structure.newsletter.heading, 'Newsletter');
  assert.equal(structure.newsletter.form.fields[0].type, 'email');
  assert.equal(structure.newsletter.form.submit_text, 'Join');
  assert.deepEqual(validate(schema, bp), []);

  var flat = await loadCapture(buildFabricatedPage()).capture.run('capture');
  assert.equal(flat.footer.structure.newsletter, null,
    'absent newsletter is null, not invented');
  assert.equal(flat.footer.structure.social.present, false);
  assert.match(flat.footer.structure.copyright.text, /Copyright 2026/);
});

/* ---------------- M5: user override evidence ---------------- */

test('M5 user override carries Source evidence and detection disagreement', async function () {
  var topbar = h('div', { attrs: { 'class': 'topbar' },
    rect: { left: 0, top: 0, width: 1280, height: 60 } }, [
    h('p', { text: 'Brand bar', rect: { width: 200, height: 24 } })
  ]);
  var header = h('header', { attrs: { 'class': 'site-header' },
    rect: { left: 0, top: 60, width: 1280, height: 76 } }, [navWithLinks()]);
  var page = pageWith([topbar, header,
    h('section', { rect: { top: 136, width: 1280, height: 600 } }, [
      h('h1', { text: 'Page', rect: { width: 400, height: 48 } })
    ])]);
  var loaded = loadCapture(page);
  var picked = null;
  loaded.rawCapture.armPicker({
    target: 'header',
    onResult: function (bp) { picked = bp; }
  });
  page.document._listeners.mousemove.slice().forEach(function (fn) {
    fn({ target: topbar });
  });
  page.document._listeners.click.slice().forEach(function (fn) {
    fn({ target: topbar, preventDefault: function () {},
      stopPropagation: function () {} });
  });
  await tick(); await tick(); await tick();
  assert.ok(picked && picked.header);
  var selection = picked.header.selection;
  assert.equal(selection.method, 'user-selected');
  assert.equal(selection.evidence, 'Source');
  assert.equal(selection.detection_agrees, false);
  assert.match(selection.disagreement, /detection chose/);
  assert.match(selection.detection.chosen_selector_evidence,
    /> header$/);
  assert.ok(picked.landmark_detection.header);
  assert.deepEqual(validate(schema, picked), []);
});

/* ---------------- N1/N2: shadow DOM ---------------- */

test('N1 open shadow root walked with parentage, caps and privacy rules', async function () {
  var host = h('promo-card', { rect: { left: 24, top: 200, width: 600, height: 220 } },
    [h('span', { text: 'Light child', rect: { width: 120, height: 24 } })]);
  host.shadowRoot = null;
  var card = h('div', { attrs: { 'class': 'card' },
    rect: { left: 24, top: 200, width: 600, height: 220 } }, [
    h('h2', { text: 'Inside the shadow root', rect: { width: 400, height: 36 } }),
    h('p', { text: 'Rendered from the shadow tree.',
      rect: { width: 500, height: 28 } }),
    h('form', { attrs: { action: '/join', method: 'post' },
      rect: { width: 420, height: 60 } }, [
      h('input', { attrs: { type: 'hidden', name: 'shadow_token' },
        styles: { display: 'none' }, rect: { width: 0, height: 0 } }),
      h('button', { attrs: { type: 'submit' }, text: 'Shadow button',
        rect: { width: 180, height: 44 } })
    ]),
    h('div', { attrs: { 'class': 'shadow-hidden' },
      styles: { display: 'none' }, rect: { width: 200, height: 80 } }, [
      h('p', { text: 'Hidden shadow text', rect: { width: 180, height: 24 } })
    ])
  ]);
  var shadowRoot = { mode: 'open', host: host, children: [card] };
  card.parentNode = shadowRoot;
  host.shadowRoot = shadowRoot;
  var section = h('section', { rect: { width: 1280, height: 900 } }, [
    h('h1', { text: 'Shadow page', rect: { width: 500, height: 48 } }),
    host
  ]);
  var bp = await capturePage([section]);
  var hostComp = byClass(bp, 'card') &&
    allComponents(bp).filter(function (c) { return c.tag === 'promo-card'; })[0];
  assert.equal(hostComp.shadow.mode, 'open');
  assert.equal(hostComp.shadow.captured_child_count, 1);
  assert.equal(hostComp.evidence.shadow_content.label, 'Source');
  var cardComp = byClass(bp, 'card');
  assert.equal(cardComp.parent_id, hostComp.id,
    'shadow children linked under the host');
  assert.match(cardComp.selector_evidence, />> shadow >>/);
  assert.ok(hostComp.child_ids.indexOf(cardComp.id) !== -1);
  var heading = allComponents(bp).filter(function (c) {
    return c.text === 'Inside the shadow root';
  })[0];
  assert.ok(heading, 'shadow heading captured as a component');
  var button = allComponents(bp).filter(function (c) {
    return c.text === 'Shadow button';
  })[0];
  assert.ok(button, 'shadow button captured');
  assert.ok(!JSON.stringify(bp).includes('shadow_token'),
    'hidden shadow form field name never recorded (privacy parity)');
  assert.ok(!JSON.stringify(bp).includes('Hidden shadow text'),
    'hidden shadow subtree text not harvested');
  assert.ok(bp.capture_record.hidden_elements.some(function (e) {
    return e.class_names && e.class_names.indexOf('shadow-hidden') !== -1;
  }), 'hidden shadow element inventoried like light DOM');
  assert.deepEqual(validate(schema, bp), []);
});

test('N2 closed/unreachable shadow labelled Not Detected with ambiguity noted', async function () {
  var empty = h('closed-widget', { rect: { width: 300, height: 120 } });
  var withLight = h('mixed-widget', { rect: { width: 300, height: 120 } }, [
    h('p', { text: 'Light content', rect: { width: 200, height: 24 } })
  ]);
  var section = h('section', { rect: { width: 1280, height: 700 } },
    [empty, withLight]);
  var bp = await capturePage([section]);
  var emptyComp = allComponents(bp).filter(function (c) {
    return c.tag === 'closed-widget';
  })[0];
  assert.equal(emptyComp.shadow.mode, 'unknown-possible-closed');
  assert.equal(emptyComp.shadow.interior, 'Not Detected');
  assert.match(emptyComp.shadow.note, /cannot be distinguished/);
  assert.equal(emptyComp.evidence.shadow_content.label, 'Not Detected');
  assert.equal(ndByKind(bp, 'possible-closed-shadow-root').count, 1);
  var mixedComp = allComponents(bp).filter(function (c) {
    return c.tag === 'mixed-widget';
  })[0];
  assert.equal(mixedComp.shadow.mode, 'unknown-possible-closed');
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('custom-element-shadow-unknown (1)');
  }), 'non-empty custom element shadow ambiguity recorded');
  assert.ok(allComponents(bp).some(function (c) {
    return c.text === 'Light content';
  }), 'light DOM still captured');
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- N3: iframes record-only (D7) ---------------- */

test('N3 same/cross-origin and srcdoc iframes record-only; interior never read', async function () {
  var reads = 0;
  var same = h('iframe', { attrs: { src: '/local.html',
      title: 'Local embed', loading: 'lazy' },
    rect: { width: 600, height: 300 } });
  Object.defineProperty(same, 'contentDocument', {
    get: function () { reads++; throw new Error('interior read'); }
  });
  var cross = h('iframe', { attrs: {
      src: 'https://example.com/embed', title: 'Cross embed' },
    rect: { width: 600, height: 300 } });
  Object.defineProperty(cross, 'contentDocument', {
    get: function () { reads++; throw new Error('interior read'); }
  });
  var srcdoc = h('iframe', { attrs: {
      srcdoc: '<p>secret srcdoc body</p>', title: 'Srcdoc embed' },
    rect: { width: 400, height: 200 } });
  var section = h('section', { rect: { width: 1280, height: 1100 } },
    [same, cross, srcdoc]);
  var bp = await capturePage([section], { scrollHeight: 1300 });
  assert.equal(reads, 0, 'contentDocument never touched (D7)');
  var frames = allComponents(bp).filter(function (c) {
    return c.tag === 'iframe';
  });
  assert.equal(frames.length, 3);
  var byTitle = {};
  frames.forEach(function (f) { byTitle[f.media.title] = f; });
  assert.equal(byTitle['Local embed'].media.origin_class, 'same-origin');
  assert.equal(byTitle['Local embed'].media.same_origin, true);
  assert.equal(byTitle['Cross embed'].media.origin_class, 'cross-origin');
  assert.equal(byTitle['Cross embed'].media.same_origin, false);
  assert.equal(byTitle['Srcdoc embed'].media.origin_class, 'srcdoc');
  assert.equal(byTitle['Srcdoc embed'].media.srcdoc_present, true);
  frames.forEach(function (frame) {
    assert.equal(frame.media.interior, 'Not Detected');
    assert.equal(frame.media.traversal, 'record-only');
    assert.deepEqual(frame.media.rendered,
      { width: frame.bbox.width, height: frame.bbox.height });
    assert.equal(frame.evidence.iframe_interior.label, 'Not Detected');
  });
  assert.ok(!JSON.stringify(bp).includes('secret srcdoc body'),
    'srcdoc value never recorded');
  assert.equal(ndByKind(bp, 'same-origin-iframe-interior').count, 2);
  assert.equal(ndByKind(bp, 'cross-origin-iframe-interior').count, 1);
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- N4: canvas, SVG, video ---------------- */

test('N4 canvas/WebGL presence, SVG markup rules, video playback attrs', async function () {
  var bigSvg = '<svg viewBox="0 0 24 24">' +
    '<path d="' + 'M0 0 '.repeat(600) + '"></path></svg>';
  var section = h('section', { rect: { width: 1280, height: 1400 } }, [
    h('canvas', { attrs: { id: 'chart', width: '640', height: '300',
        role: 'img', 'aria-label': 'Bar chart' },
      rect: { width: 640, height: 300 },
      props: { width: 640, height: 300 } }),
    h('canvas', { attrs: { 'class': 'webgl-scene', width: '800',
        height: '450' },
      rect: { width: 800, height: 450 },
      props: { width: 800, height: 450 } }),
    h('svg', { attrs: { 'class': 'logo-svg', viewBox: '0 0 220 60',
        role: 'img', 'aria-label': 'Fixture logo' },
      rect: { width: 220, height: 60 },
      props: { outerHTML: '<svg viewBox="0 0 220 60"><rect x="2" y="8" width="44" height="44"></rect></svg>' } }),
    h('svg', { attrs: { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      rect: { width: 34, height: 34 },
      props: { outerHTML: bigSvg } }),
    h('svg', { attrs: { viewBox: '0 0 24 24' },
      rect: { width: 34, height: 34 },
      props: { outerHTML: '<svg viewBox="0 0 24 24"><script>alert(1)</script></svg>' } }),
    h('video', { attrs: { src: '/clip.mp4', poster: '/poster.jpg',
        controls: '', autoplay: '', muted: '', loop: '',
        playsinline: '', preload: 'metadata' },
      rect: { width: 640, height: 360 },
      currentSrc: 'http://localhost:8931/clip.mp4',
      props: { videoWidth: 1280, videoHeight: 720 } })
  ]);
  var bp = await capturePage([section], { scrollHeight: 1600 });
  var canvases = allComponents(bp).filter(function (c) {
    return c.tag === 'canvas';
  });
  assert.equal(canvases[0].media.kind, 'canvas');
  assert.deepEqual(canvases[0].media.intrinsic, { width: 640, height: 300 });
  assert.equal(canvases[0].media.reconstructable, false);
  assert.equal(canvases[0].media.context_type, null);
  assert.equal(canvases[0].media.context_evidence, 'Not Detected');
  assert.equal(canvases[1].media.context_type, 'possible-webgl');
  assert.equal(canvases[1].media.context_evidence, 'Inferred');
  var svgs = allComponents(bp).filter(function (c) { return c.tag === 'svg'; });
  assert.equal(svgs[0].media.svg_role, 'logo');
  assert.equal(svgs[0].media.view_box, '0 0 220 60');
  assert.equal(svgs[0].media.markup_status, 'recorded');
  assert.match(svgs[0].media.markup, /<rect/);
  assert.equal(svgs[1].media.svg_role, 'icon');
  assert.equal(svgs[1].media.markup_status, 'asset-reference',
    'oversized markup withheld');
  assert.ok(!('markup' in svgs[1].media));
  assert.ok(svgs[1].asset_refs && svgs[1].asset_refs.length >= 1);
  assert.ok(bp.assets.some(function (a) {
    return a.type === 'svg-inline' && a.component_id === svgs[1].id;
  }), 'withheld SVG referenced as an asset for Phase 5');
  assert.equal(svgs[2].media.markup_status, 'asset-reference',
    'script-bearing markup withheld');
  assert.ok(!JSON.stringify(bp).includes('alert(1)'));
  var video = allComponents(bp).filter(function (c) {
    return c.tag === 'video';
  })[0];
  assert.equal(video.media.src, '/clip.mp4');
  assert.equal(video.media.poster, '/poster.jpg');
  assert.deepEqual(video.media.intrinsic, { width: 1280, height: 720 });
  assert.equal(video.media.controls, true);
  assert.equal(video.media.autoplay, true);
  assert.equal(video.media.muted, true);
  assert.equal(video.media.loop, true);
  assert.equal(video.media.plays_inline, true);
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- N5: overlay inventory ---------------- */

test('N5 cookie/chat/modal overlays inventoried separately, never removed', async function () {
  var main = h('main', { rect: { width: 1280, height: 900 } }, [
    h('section', { rect: { width: 1280, height: 900 } }, [
      h('h1', { text: 'Overlay page', rect: { width: 500, height: 48 } })
    ])
  ]);
  var banner = h('div', { attrs: { 'class': 'cookie-banner',
      role: 'region', 'aria-label': 'Cookie consent' },
    rect: { left: 24, top: 640, width: 1232, height: 120 },
    styles: { position: 'fixed', bottom: '24px', 'z-index': '100' } }, [
    h('p', { text: 'We use cookies.', rect: { width: 600, height: 28 } }),
    h('button', { attrs: { type: 'button' }, text: 'Accept',
      rect: { width: 140, height: 48 } })
  ]);
  var chat = h('button', { attrs: { 'class': 'chat-widget',
      type: 'button', 'aria-label': 'Open chat' }, text: '?',
    rect: { left: 1150, top: 520, width: 64, height: 64 },
    styles: { position: 'fixed', 'z-index': '101' } });
  var modal = h('div', { attrs: { 'class': 'modal', role: 'dialog',
      'aria-modal': 'true', 'aria-label': 'Subscribe' },
    styles: { display: 'none', position: 'fixed' },
    rect: { width: 520, height: 360 } }, [
    h('p', { text: 'Hidden modal body', rect: { width: 400, height: 28 } })
  ]);
  var page = pageWith([main, banner, chat, modal],
    { scrollHeight: 1200 });
  var beforeCount = page.document.body.children.length;
  var bp = await loadCapture(page).capture.run('capture');
  assert.equal(page.document.body.children.length, beforeCount,
    'source page untouched: nothing hidden or removed');
  var kinds = bp.overlays.items.map(function (o) { return o.kind; });
  assert.ok(kinds.indexOf('cookie-banner') !== -1);
  assert.ok(kinds.indexOf('chat-widget') !== -1);
  assert.ok(kinds.indexOf('modal') !== -1);
  var cookie = bp.overlays.items.filter(function (o) {
    return o.kind === 'cookie-banner';
  })[0];
  assert.equal(cookie.current_state, 'visible');
  assert.equal(cookie.position, 'fixed');
  assert.equal(cookie.z_index, '100');
  assert.ok(cookie.bbox.width > 0);
  assert.ok(cookie.component_id, 'overlay references its component');
  assert.ok(allComponents(bp).some(function (c) {
    return c.id === cookie.component_id;
  }), 'overlay component remains in the captured tree');
  var modalItem = bp.overlays.items.filter(function (o) {
    return o.kind === 'modal';
  })[0];
  assert.equal(modalItem.current_state, 'hidden');
  assert.ok(!JSON.stringify(bp).includes('Hidden modal body'));
  assert.ok(bp.interactions.items.some(function (i) {
    return i.kind === 'modal' && i.tested === false;
  }), 'modal also in interaction inventory, untested');
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- O1: forced states via hifi ---------------- */

test('O1 hover/focus/active forced, tested and no-difference recorded', async function () {
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 600 } }, [
      h('a', { attrs: { 'class': 'cta', href: '/go' }, text: 'Go',
        rect: { width: 160, height: 48 },
        styles: { display: 'inline-block', color: 'rgb(0, 0, 0)',
          'background-color': 'rgb(252, 163, 17)' } })
    ])]);
  assert.equal(bp.interactions.state_capture.hover.tested, false,
    'base capture states untested');
  assert.equal(bp.interactions.state_capture.active.evidence,
    'Not Detected');
  var cta = byClass(bp, 'cta');
  var forced = [];
  var releases = 0;
  global.chrome = {
    runtime: { lastError: null },
    debugger: {
      attach: function (t, v, cb) { cb(); },
      detach: function (t, cb) { cb(); },
      sendCommand: function (t, method, params, cb) {
        if (method === 'DOM.getDocument') return cb({ root: { nodeId: 1 } });
        if (method === 'DOM.querySelector') return cb({ nodeId: 2 });
        if (method === 'CSS.forcePseudoState') {
          if (params.forcedPseudoClasses.length) {
            forced.push(params.forcedPseudoClasses[0]);
          } else releases++;
          return cb({});
        }
        if (method === 'CSS.getMatchedStylesForNode') {
          return cb({ matchedCSSRules: [{
            rule: {
              selectorList: { text: '.cta',
                selectors: [{ text: '.cta' }] },
              origin: 'regular',
              style: { cssProperties: [
                { name: 'animation-name', value: 'pulseGlow' },
                { name: 'transition-duration', value: '0.3s' }
              ] }
            },
            matchingSelectors: [0]
          }], pseudoElements: [] });
        }
        if (method === 'CSS.getComputedStyleForNode') {
          var current = forced[forced.length - 1];
          var color = current === 'hover' ? 'rgb(255, 0, 0)'
            : current === 'active' ? 'rgb(0, 0, 255)' : 'rgb(0, 0, 0)';
          return cb({ computedStyle: [
            { name: 'color', value: color },
            { name: 'background-color', value: 'rgb(252, 163, 17)' }
          ] });
        }
        if (method === 'Runtime.evaluate') {
          return cb({ result: { value: '{}' } });
        }
        return cb({});
      }
    }
  };
  delete require.cache[require.resolve(
    path.join(ROOT, 'extension', 'hifi.js'))];
  var hifi = require(path.join(ROOT, 'extension', 'hifi.js'));
  try {
    await hifi.capture(1, bp, function (tabId, mode) {
      if (mode === 'hifi-tag') {
        return Promise.resolve([{ id: cta.id, tag: 'a', depth: 1 }]);
      }
      return Promise.resolve({ removed: 1 });
    }, {});
  } finally {
    delete global.chrome;
  }
  var updated = byClass(bp, 'cta');
  assert.deepEqual(forced, ['hover', 'focus', 'active']);
  assert.ok(releases >= 3, 'every forced state released');
  assert.equal(updated.hifi.states.hover.tested, true);
  assert.equal(updated.hifi.states.hover.difference.color, 'rgb(255, 0, 0)');
  assert.equal(updated.hifi.states.focus.tested, true);
  assert.equal(updated.hifi.states.focus.difference, null,
    'honest no-difference record');
  assert.match(updated.hifi.states.focus.note, /no difference/);
  assert.equal(updated.hifi.states.active.difference.color, 'rgb(0, 0, 255)');
  assert.equal(updated.detail.state.tested.active, true);
  assert.equal(updated.detail.state.difference.focus, false);
  assert.equal(bp.interactions.state_capture.hover.tested, true);
  assert.equal(bp.interactions.state_capture.active.tested_count, 1);
  assert.ok(bp.interactions.keyframe_names.indexOf('pulseGlow') !== -1,
    'authored keyframe name widened into interactions (O4)');
  assert.equal(bp.interactions.authored_keyframes.label, 'Source');
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- O2/O3/O5: inventory ---------------- */

test('O2/O3/O5 accordion, tabs, carousel, modal, mobile nav inventoried untested', async function () {
  var clicks = 0;
  function noClick(el) {
    el.click = function () { clicks++; };
    return el;
  }
  var carousel = h('div', { attrs: { 'class': 'carousel',
      'aria-roledescription': 'carousel', 'aria-label': 'Featured' },
    rect: { width: 960, height: 420 } }, [
    h('div', { attrs: { 'class': 'track' },
      rect: { width: 3840, height: 360 },
      styles: { display: 'flex', 'transition-property': 'transform',
        'transition-duration': '0.45s',
        'transition-timing-function': 'ease' } }, [
      h('div', { attrs: { 'class': 'slide' },
        rect: { width: 960, height: 360 } }, [
        h('h2', { text: 'Slide 1', rect: { width: 400, height: 40 } })]),
      h('div', { attrs: { 'class': 'slide active' },
        rect: { width: 960, height: 360 } }, [
        h('h2', { text: 'Slide 2', rect: { width: 400, height: 40 } })]),
      h('div', { attrs: { 'class': 'slide' },
        rect: { width: 960, height: 360 } }, [
        h('h2', { text: 'Slide 3', rect: { width: 400, height: 40 } })])
    ]),
    noClick(h('button', { attrs: { type: 'button',
        'aria-label': 'Previous slide' }, text: '<',
      rect: { width: 48, height: 48 } })),
    noClick(h('button', { attrs: { type: 'button',
        'aria-label': 'Next slide' }, text: '>',
      rect: { width: 48, height: 48 } }))
  ]);
  var section = h('section', { rect: { width: 1280, height: 2200 } }, [
    h('div', { attrs: { 'class': 'faq' }, rect: { width: 820, height: 420 } }, [
      h('details', { attrs: { open: '' }, rect: { width: 820, height: 140 } }, [
        noClick(h('summary', { text: 'Open question',
          rect: { width: 780, height: 56 } })),
        h('p', { text: 'Open answer.', rect: { width: 780, height: 60 } })
      ]),
      h('details', { rect: { width: 820, height: 80 } }, [
        noClick(h('summary', { text: 'Closed question',
          rect: { width: 780, height: 56 } })),
        h('p', { text: 'Closed answer in DOM.',
          rect: { width: 780, height: 60 } })
      ])
    ]),
    h('div', { attrs: { 'class': 'tablist', role: 'tablist',
        'aria-label': 'Details' },
      rect: { width: 900, height: 56 } }, [
      noClick(h('button', { attrs: { 'class': 'tab', role: 'tab',
          id: 'tab-a', 'aria-selected': 'true',
          'aria-controls': 'panel-a', type: 'button' }, text: 'Overview',
        rect: { width: 180, height: 52 } })),
      noClick(h('button', { attrs: { 'class': 'tab', role: 'tab',
          id: 'tab-b', 'aria-selected': 'false',
          'aria-controls': 'panel-b', type: 'button' }, text: 'Pricing',
        rect: { width: 180, height: 52 } }))
    ]),
    h('section', { attrs: { 'class': 'panel', role: 'tabpanel',
        id: 'panel-a' }, rect: { width: 900, height: 200 } }, [
      h('h2', { text: 'Overview panel', rect: { width: 400, height: 36 } })
    ]),
    carousel,
    h('button', { attrs: { 'class': 'menu-toggle', type: 'button',
        'aria-expanded': 'false', 'aria-controls': 'mobile-menu',
        'aria-label': 'Menu' },
      rect: { width: 56, height: 48 } }),
    h('nav', { attrs: { 'class': 'mobile-menu', id: 'mobile-menu',
        'aria-label': 'Mobile' },
      styles: { display: 'none' }, rect: { width: 360, height: 420 } }, [
      h('a', { attrs: { href: '/home' }, text: 'Home',
        rect: { width: 200, height: 32 } })
    ])
  ]);
  var bp = await capturePage([section], { scrollHeight: 2400 });
  assert.equal(clicks, 0, 'nothing was clicked or opened');
  var byKind = {};
  bp.interactions.items.forEach(function (item) {
    byKind[item.kind] = byKind[item.kind] || [];
    byKind[item.kind].push(item);
  });
  assert.equal(byKind.accordion.length, 2);
  assert.deepEqual(byKind.accordion.map(function (i) {
    return i.current_state;
  }).sort(), ['closed', 'open']);
  assert.equal(byKind.tabs.length, 1);
  assert.equal(byKind.tabs[0].tabs.length, 2);
  assert.equal(byKind.tabs[0].tabs[0].selected, true);
  assert.equal(byKind.carousel.length, 1);
  assert.equal(byKind.carousel[0].active_slide_index, 1,
    'active slide recorded at capture time (O3)');
  assert.equal(byKind.carousel[0].slide_count, 3);
  assert.equal(byKind.carousel[0].duration, '0.45s');
  assert.ok(byKind['mobile-nav'].length >= 1);
  bp.interactions.items.forEach(function (item) {
    assert.equal(item.tested, false, item.kind + ' untested');
    assert.ok(item.trigger_type, item.kind + ' trigger type');
    assert.ok(item.current_state, item.kind + ' current state');
    assert.ok('duration' in item, item.kind + ' duration field');
    assert.ok(['Source', 'Measured', 'Inferred', 'Not Detected']
      .indexOf(item.evidence) !== -1, item.kind + ' evidence label');
    assert.equal(item.open_state_evidence.label, 'Not Detected');
  });
  assert.equal(bp.interactions.status, 'captured');
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- O4: animation evidence ---------------- */

test('O4 transitions, keyframes, scroll-triggered and library presence; static records none', async function () {
  var animated = h('section', { rect: { width: 1280, height: 900 } }, [
    h('div', { attrs: { 'class': 'hero-card', 'data-aos': 'fade-up',
        'data-aos-duration': '800' },
      rect: { width: 600, height: 300 },
      styles: { 'animation-name': 'fadeInUp',
        'animation-duration': '0.8s',
        'animation-timing-function': 'ease-out',
        'transition-property': 'transform, opacity',
        'transition-duration': '0.3s' } }, [
      h('h2', { text: 'Animated', rect: { width: 400, height: 40 } })
    ]),
    h('script', { attrs: {
      src: 'https://cdn.example.com/gsap.min.js?token=should-not-store' } }),
    h('script', { attrs: { src: '/js/aos.js' } })
  ]);
  var page = pageWith([animated]);
  page.window.gsap = {};
  var bp = await loadCapture(page).capture.run('capture');
  var kinds = bp.interactions.counts_by_kind;
  assert.ok(kinds.animation >= 1);
  assert.ok(kinds['scroll-triggered'] >= 1);
  var anim = bp.interactions.items.filter(function (i) {
    return i.kind === 'animation';
  })[0];
  assert.equal(anim.animation.name, 'fadeInUp');
  assert.equal(anim.duration, '0.8s');
  assert.equal(anim.evidence, 'Measured');
  assert.ok(bp.interactions.keyframe_names.indexOf('fadeInUp') !== -1);
  var names = bp.interactions.libraries.map(function (l) { return l.name; });
  assert.ok(names.indexOf('GSAP') !== -1);
  assert.ok(names.indexOf('AOS') !== -1);
  bp.interactions.libraries.forEach(function (lib) {
    assert.match(lib.note, /Presence evidence only/);
  });
  assert.ok(!JSON.stringify(bp).includes('should-not-store'),
    'script src query strings (possible tokens) never recorded');
  assert.deepEqual(validate(schema, bp), []);

  var staticBp = await capturePage([
    h('section', { rect: { width: 1280, height: 600 } }, [
      h('h1', { text: 'Static', rect: { width: 400, height: 48 } }),
      h('p', { text: 'No motion here.', rect: { width: 500, height: 28 } })
    ])]);
  assert.deepEqual(staticBp.interactions.libraries, []);
  assert.deepEqual(staticBp.interactions.keyframe_names, []);
  assert.ok(!staticBp.interactions.counts_by_kind.animation);
  assert.ok(!staticBp.interactions.counts_by_kind['scroll-triggered']);
  assert.deepEqual(validate(schema, staticBp), []);
});

/* ---------------- mapper/prompt smoke on M/N/O shape ---------------- */

test('mapper and prompt generator run on the M/N/O Blueprint shape', async function () {
  var bp = await loadCapture(buildFabricatedPage()).capture.run('capture');
  global.PF_PACK = require(path.join(
    ROOT, 'extension', 'knowledge', 'pack-knowledge.js'));
  for (var i = 1; i <= 15; i++) /* chunk count synced with PF_PACK.knowledge_files (Phase 3 C) */ {
    require(path.join(ROOT, 'extension', 'knowledge',
      'pack-widgets-' + i + '.js'));
  }
  global.PF_KNOWLEDGE = require(path.join(
    ROOT, 'extension', 'knowledge', 'elementor-knowledge.js'));
  var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
  global.PixelForgeMapper = mapper;
  try {
    var plan = mapper.map(bp, global.PF_PACK, global.PF_KNOWLEDGE);
    assert.ok(plan && plan.header && plan.footer);
    delete require.cache[require.resolve(
      path.join(ROOT, 'extension', 'prompt-generator.js'))];
    var prompt = require(path.join(
      ROOT, 'extension', 'prompt-generator.js'));
    var text = prompt.generate(bp, global.PF_PACK);
    assert.match(text, /Master Build Prompt/);
    assert.ok(!text.includes('—') && !text.includes('–'),
      'no em/en dashes in generated prompt');
  } finally {
    delete global.PixelForgeMapper;
  }
  assert.deepEqual(validate(schema, bp), []);
});

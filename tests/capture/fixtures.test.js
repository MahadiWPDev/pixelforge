'use strict';
/* A2: fixture pages are well-formed and carry the cases they claim.
 * This is a structure check only (LV): balanced tags, document shell,
 * per-fixture markers, no external resources, README coverage. Whether
 * each page RENDERS as intended in real Chrome is pending the owner-run
 * Group T protocol and is not claimed here. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var FIXTURES_DIR = path.join(__dirname, '..', 'fixtures');

/* file -> substrings that must be present for the fixture to exercise
 * its documented case. Keep in sync with tests/fixtures/README.md. */
var EXPECTED = {
  'index.html': ['hero-card-grid.html', 'tabs.html',
    'device-view-hamburger.html', 'device-view-no-toggle.html',
    'assets-rich-media.html', 'assets-tracking-hidden.html'],
  'hero-card-grid.html': ['class="hero"', 'card-grid', 'alt="Alpha service illustration"',
    '@media (max-width:760px)'],
  'long-marketing-homepage.html': ['band hero', 'band services',
    'band carousel-band', 'band faq', 'band cta', 'site-footer'],
  'layout-discipline.html': ['review-card', '-webkit-line-clamp:4',
    'padding:64px 40px', 'Load interactive map'],
  'dark-hero-gradient.html': ['radial-gradient', 'class="badge"',
    'Quote number', 'class="note"', 'TRACKING PORTAL'],
  'header-dropdown-nav.html': ['<header', 'main-nav', 'dropdown', 'aria-haspopup'],
  'footer-columns.html': ['<footer', 'footer-grid', 'newsletter', 'Copyright 2026'],
  'form.html': ['type="hidden"', 'type="password"', 'placeholder="Full name"',
    'FIXTURE-HIDDEN-VALUE-DO-NOT-CAPTURE', 'fixture-password-do-not-capture',
    'Fixture Prefilled Name', '<select', '<textarea', 'type="checkbox"'],
  'gradient-overlay-pseudo.html': ['linear-gradient', '.hero::before', '.hero::after',
    '.quote::before', '.badge::after'],
  'sticky-header.html': ['position:sticky', 'top:0'],
  'accordion.html': ['<details open>', '<details>', 'aria-expanded="false"', 'panel open'],
  'shadow-dom.html': ["attachShadow({ mode: 'open' })", '<promo-card>',
    "attachShadow({ mode: 'closed' })", '<closed-card>'],
  'iframe-inner.html': ['Embedded same-origin content'],
  'iframe-same-origin.html': ['src="iframe-inner.html"', 'title="Same-origin embedded fixture"'],
  'iframe-cross-origin.html': ['cross-origin-placeholder.invalid',
    'title="Cross-origin embed placeholder"'],
  'asymmetric-border-radius.html': ['border-radius:64px 12px 48px 8px',
    'border-radius:0 56px 0 56px', 'padding:18px 44px 52px 26px'],
  'flex-row.html': ['justify-content:space-between', 'flex:2 1 0', 'flex-wrap:wrap',
    'flex-direction:row-reverse'],
  'css-grid.html': ['grid-template-areas', 'grid-area:content', 'grid-column:span 2',
    'grid-row:span 2'],
  'hidden-menu.html': ['mobile-menu', 'display:none', 'visibility:hidden',
    'class="zero"', 'sr-only'],
  'layered-backgrounds.html': ['radial-gradient', 'repeating-linear-gradient',
    'background-blend-mode', 'background-size:cover,600px 600px,cover'],
  'typography.html': ['<h1>', '<h4>', 'text-transform:uppercase',
    'letter-spacing:.14em', 'text-align:center', 'blockquote'],
  'long-text.html': ['id="long-paragraph"'],
  'privacy-url-contact.html': ['token=FIXTURE-TOKEN-DO-NOT-KEEP',
    'session=FIXTURE-SESSION-DO-NOT-KEEP', 'hello@fixture-studio.example',
    '+1 (555) 010-2030', 'utm_source=fixture'],
  'canvas-svg.html': ['<canvas', 'viewBox="0 0 220 60"', 'aria-label="Fixture logo"'],
  'cookie-banner-overlay.html': ['cookie-banner', 'position:fixed', 'chat-widget',
    'aria-label="Cookie consent"'],
  'carousel.html': ['aria-roledescription="carousel"', 'slide active',
    'aria-label="Previous slide"', 'dot active'],
  'tabs.html': ['role="tablist"', 'role="tab"', 'role="tabpanel"',
    'aria-selected="true"', 'hidden'],
  'responsive-nav.html': ['main-nav', 'nav-toggle',
    '@media (max-width:900px)', '@media (max-width:640px)',
    '@media (max-width:520px)', 'position:sticky'],
  'responsive-grid-flex.html': ['card-grid', 'split',
    '@media (max-width:900px)', '@media (max-width:700px)',
    '@media (max-width:560px)', 'flex-direction:column'],
  'responsive-footer-type.html': ['footer-grid',
    '@media (max-width:900px)', '@media (max-width:700px)',
    '@media (max-width:520px)', 'font-size:34px'],
  'responsive-media-buttons.html': ['hero-media', 'promo-note',
    'button-row', '@media (max-width:900px)',
    '@media (max-width:700px)', '@media (max-width:520px)',
    'object-fit:cover'],
  'responsive-overflow.html': ['wide-strip',
    '@media (max-width:700px)', 'min-width:640px'],
  'responsive-fluid.html': ['fluid-grid', 'clamp(', 'auto-fit'],
  'responsive-mobile-first.html': ['card-grid',
    '@media (min-width:560px)', '@media (min-width:900px)',
    '@media (min-width:1100px)'],
  'device-view-hamburger.html': ['menu-toggle', 'aria-expanded="false"',
    'aria-controls="mobile-menu"', 'Expected toggle behaviour'],
  'device-view-mega-menu.html': ['mega-menu-toggle', 'mega-panel',
    'aria-controls="mega-menu"', 'Expected toggle behaviour'],
  'device-view-navigating-toggle.html': ['nav-toggle',
    'device-view-no-toggle.html', 'must abort'],
  'device-view-no-toggle.html': ['No toggle header', 'Not Detected',
    'must not guess-click'],
  'target-elementor-classic.html': [
    'data-widget_type="heading.default"',
    'data-widget_type="form.default"',
    'data-elementor-type="header"',
    'FIXTURE-INLINE-SECRET-DO-NOT-READ'],
  'target-non-elementor.html': ['Plain fixture page',
    'name="generator"'],
  'target-ambiguous.html': ['elementor-widget-heading',
    'no data attributes'],
  'target-atomic.html': ['data-e-type="e-heading"',
    'data-e-type="e-button"',
    'data-widget_type="heading.default"'],
  'assets-rich-media.html': ['srcset="assets-hero-600.jpg 600w',
    'poster="assets-demo-poster.jpg"', 'assets-sprite.svg#check',
    'mask-image: url("assets-mask.png")',
    'border-image-source: url("assets-border.png")',
    'list-style-image: url("assets-bullet.png")',
    'cursor: url("assets-cursor.cur")', 'type="image"',
    '<object data="assets-brochure.pdf"', '<embed src="assets-diagram.svg"',
    '.hero::before', 'linear-gradient'],
  'assets-head-metadata.html': ['rel="icon"', 'rel="apple-touch-icon"',
    'rel="mask-icon"', 'rel="preload" as="image"',
    'property="og:image"', 'name="twitter:image"',
    'FIXTURE-TOKEN-DO-NOT-KEEP', 'assets-sprite.svg#check',
    'href="#local-check"'],
  'assets-font-face.html': ['@font-face', 'Fixture Sans',
    'fonts/fixture-sans.woff2', 'data:font/woff2',
    'Fixture Icons', 'fonts/fixture-icons.woff'],
  'replay-original.html': ['class="hero"', 'class="cards"',
    '@media (max-width: 1024px)', '@media (max-width: 767px)',
    'Get Your Moving Quote'],
  'assets-tracking-hidden.html': ['assets-tracker.gif',
    'width="1" height="1"', 'assets-zero-spacer.gif',
    'assets-invisible.png', 'mobile-menu',
    'assets-menu-promo.jpg', 'assets-visible.jpg']
};

var VOID_TAGS = {
  meta: 1, link: 1, img: 1, input: 1, br: 1, hr: 1, source: 1,
  wbr: 1, col: 1, area: 1, base: 1, embed: 1, track: 1, param: 1
};

function assertBalancedTags(file, html) {
  var withoutCode = html
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  var stack = [];
  var tagPattern = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)(\/?)>/g;
  var match;
  while ((match = tagPattern.exec(withoutCode)) !== null) {
    var closing = match[1] === '/';
    var tag = match[2].toLowerCase();
    var selfClosing = match[4] === '/' || VOID_TAGS[tag];
    if (closing) {
      assert.equal(stack.pop(), tag,
        file + ': unexpected closing </' + tag + '>');
    } else if (!selfClosing) {
      stack.push(tag);
    }
  }
  assert.deepEqual(stack, [], file + ': unclosed tags remain');
}

function fixtureFiles() {
  return fs.readdirSync(FIXTURES_DIR)
    .filter(function (name) { return name.endsWith('.html'); })
    .sort();
}

test('every expected fixture exists and no undocumented fixture sneaks in', function () {
  assert.deepEqual(fixtureFiles(), Object.keys(EXPECTED).sort());
});

test('fixtures README documents every fixture file', function () {
  var readme = fs.readFileSync(path.join(FIXTURES_DIR, 'README.md'), 'utf8');
  fixtureFiles().forEach(function (file) {
    assert.ok(readme.includes('`' + file + '`'), 'README missing ' + file);
  });
});

fixtureFiles().forEach(function (file) {
  test('fixture ' + file + ' is well-formed and carries its case', function () {
    var html = fs.readFileSync(path.join(FIXTURES_DIR, file), 'utf8');
    assert.ok(html.startsWith('<!DOCTYPE html>'), file + ' doctype');
    assert.ok(html.includes('<html lang="en">'), file + ' html lang');
    assert.ok(html.includes('<meta charset="utf-8">'), file + ' charset');
    assert.match(html, /<title>PixelForge fixture: [^<]+<\/title>/, file + ' title');
    assert.ok(html.trimEnd().endsWith('</html>'), file + ' closing html');
    assertBalancedTags(file, html);
    EXPECTED[file].forEach(function (marker) {
      assert.ok(html.includes(marker),
        file + ' missing marker: ' + marker);
    });
    /* No external resources: the only absolute URLs allowed are the
     * .invalid privacy/placeholder markers, which load nothing. */
    var external = html.match(/(?:src|href)="https?:\/\/[^"]+"/g) || [];
    external.forEach(function (attr) {
      assert.ok(attr.includes('.invalid'),
        file + ' loads an external resource: ' + attr);
    });
    assert.ok(!/<form[^>]+action="https?:/i.test(html),
      file + ' form must not post anywhere external');
  });
});

test('long-text paragraph really exceeds the 500-char capture cap', function () {
  var html = fs.readFileSync(path.join(FIXTURES_DIR, 'long-text.html'), 'utf8');
  var match = html.match(/<p id="long-paragraph">([\s\S]*?)<\/p>/);
  assert.ok(match, 'long paragraph present');
  var text = match[1].replace(/\s+/g, ' ').trim();
  assert.ok(text.length > 700,
    'expected >700 chars so truncation is unambiguous, got ' + text.length);
});

test('form fixture pre-filled markers exist for later privacy assertions', function () {
  var html = fs.readFileSync(path.join(FIXTURES_DIR, 'form.html'), 'utf8');
  ['FIXTURE-HIDDEN-VALUE-DO-NOT-CAPTURE', 'fixture-password-do-not-capture',
   'Fixture Prefilled Name', 'prefilled@example.invalid',
   'Fixture prefilled message text'].forEach(function (marker) {
    assert.ok(html.includes(marker), 'missing privacy marker ' + marker);
  });
});

'use strict';
/* PF7-021 real MTS report 0.0.16: 20 sections, auto-merge
 * not applied, duplicate hero bands, carousels/icons/links
 * undercounted, duplicate review slides, 8MB prompt.
 * Plus badge bar top-corners-only radius. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var sectionMap = require(path.join(ROOT, 'extension',
  'section-map.js'));
var report = require(path.join(ROOT, 'extension',
  'scan-report.js'));

function comp(id, tag, type, x, y, w, h, opts) {
  opts = opts || {};
  return { id: id, tag: tag, type: type,
    text: opts.text || '', class_names: opts.classes || [],
    bbox: { x: x, y: y, width: w, height: h },
    styles: opts.styles || {}, children: opts.children || [],
    confidence: 0.9, confidence_level: 'High' };
}
function sec(name, score, y, h, opts) {
  opts = opts || {};
  var kids = opts.kids || [];
  return {
    id: 's-' + name.replace(/\W+/g, '-').toLowerCase() +
      '-' + y,
    suggested_name: opts.unnamed ? null : name,
    name: opts.unnamed ? null : name,
    type: opts.type || 'section', confidence: score,
    confidence_level: score < 0.6 ? 'Low' : 'Medium',
    boundary: { score: score, candidate: score < 0.6,
      kind: opts.heading ? 'heading-led' : 'generic',
      evidence_weights: opts.bgTransition
        ? [{ signal: 'background-transition', weight: 0.26 },
           { signal: 'heading-change', weight: 0.08 }]
        : [{ signal: 'heading-change', weight: 0.08 }],
      basis: [] },
    bbox: { x: 0, y: y, width: 1520, height: h },
    component_count: kids.length + 1,
    root: comp('root-' + y, 'section', 'container',
      0, y, 1520, h, { children: kids,
        styles: { 'background-color':
          opts.bg || 'rgb(255, 255, 255)' } })
  };
}
function reviewCards(n, y) {
  var cards = [];
  for (var i = 0; i < n; i++) {
    cards.push(comp('rc' + y + '-' + i, 'div', 'card',
      i * 320, y, 300, 420, { classes: ['review-card'],
        children: [
          comp('badge' + y + '-' + i, 'div', 'container',
            i * 320, y, 300, 36, {
              classes: ['badge-bar'], text: 'Verified',
              styles: { 'background-color': 'rgb(228,35,33)',
                'border-radius': '18px' } }),
          comp('txt' + y + '-' + i, 'p', 'text',
            i * 320 + 20, y + 60, 260, 80,
            { text: 'Great move story ' + (i % 3) })
        ],
        styles: { 'border-radius': '18px',
          'background-color': 'rgb(255,255,255)' } }));
  }
  return cards;
}
function fixture() {
  var W = 'rgb(255, 255, 255)', G = 'rgb(248,248,248)';
  var heroKids = [];
  for (var i = 0; i < 20; i++) {
    heroKids.push(comp('hk' + i, 'div', 'container',
      0, 0, 400, 40));
  }
  heroKids.push(comp('hl', 'a', 'button', 0, 0, 160, 48,
    { text: 'Get quote' }));
  heroKids.push(comp('hi', 'svg', 'image', 0, 0, 24, 24));
  heroKids.push(comp('hi2', 'i', 'container', 0, 0, 20, 20,
    { classes: ['icon-star'] }));
  var carouselKids = reviewCards(9, 2000);
  carouselKids.push(comp('prev', 'button', 'button',
    0, 1900, 44, 44, { classes: ['carousel-prev'] }));
  carouselKids.push(comp('next', 'button', 'button',
    60, 1900, 44, 44, { classes: ['carousel-next'] }));
  var sections = [
    sec('Section 1 (unnamed)', 0.08, 0, 0, { unnamed: true }),
    sec('Hero section', 0.5, 0, 601.6,
      { bgTransition: true, kids: [comp('a', 'div',
        'container', 0, 0, 10, 10)] }),
    sec('Section 5 (unnamed)', 0.46, 0, 601.6,
      { unnamed: true, bgTransition: true,
        kids: [comp('b', 'div', 'container', 0, 0, 10, 10),
          comp('b2', 'div', 'container', 0, 0, 10, 10)] }),
    sec('Section 6 (unnamed)', 0.46, 0, 601.6,
      { unnamed: true, bgTransition: true,
        kids: [comp('c', 'div', 'container', 0, 0, 10, 10)] }),
    sec('Hero section', 0.54, 0, 601.6,
      { heading: true, kids: heroKids }),
    sec('Card group section', 0.8, 700, 160,
      { type: 'card-group', bgTransition: true, bg: G }),
    sec('What our customers say', 0.54, 900, 170,
      { heading: true, bgTransition: true }),
    sec('Card group section', 0.46, 1100, 607,
      { type: 'card-group', kids: carouselKids }),
    sec('Verified Google Review', 0.32, 1750, 639,
      { type: 'card-group', kids: reviewCards(12, 1800) }),
    sec('Why is MTS Moving different?', 0.62, 2450, 954,
      { heading: true, type: 'card-group',
        bgTransition: true, bg: G }),
    sec('Long-distance moving', 0.54, 3450, 170,
      { heading: true, bgTransition: true }),
    sec('Card group section', 0.46, 3650, 607,
      { type: 'card-group' }),
    sec('The MTS', 0.32, 4300, 687,
      { heading: true, bgTransition: true, bg: G }),
    sec('#1 Rated Long Distance Movers', 0.62, 5050, 732,
      { bg: G }),
    sec('Our', 0.62, 5850, 918,
      { heading: true, type: 'card-group',
        bgTransition: true }),
    sec('Frequently Asked Questions', 0.62, 6800, 753,
      { heading: true, bgTransition: true, bg: G }),
    sec('The Expert', 0.4, 7600, 952,
      { heading: true, type: 'card-group',
        bgTransition: true }),
    sec('Service', 0.32, 8600, 583,
      { heading: true, bgTransition: true, bg: G,
        kids: [comp('truck', 'img', 'image', 277, 8700,
          746, 419, { styles: { 'object-fit': 'cover' } })] }),
    sec('Card group section', 0.2, 9250, 807,
      { type: 'card-group', bg: G }),
    sec('Notifications alt+T', 0.34, 10100, 0, { bg: G })
  ];
  return { schema_version: '1.0',
    source: { url: 'https://mtsmoving.com/',
      title: 'Long Distance Movers Canada' },
    capture_status: 'complete',
    capture_environment: { extension_version: '0.0.44',
      viewport: { width: 1536, height: 730 } },
    header: null, footer: null,
    interactions: { items: [], counts_by_kind: {} },
    pages: [{ sections: sections }] };
}

test('auto-merge before report: 20 detected to 10', function () {
  var bp = fixture();
  var merged = sectionMap.applyAutoMerge(bp);
  assert.equal(merged.section_map.detected_count, 20);
  assert.ok(merged.section_map.deduped_count >= 3,
    'duplicate hero bands + zero-height dropped: ' +
    merged.section_map.deduped_count);
  assert.equal(merged.pages[0].sections.length, 10,
    merged.pages[0].sections.map(function (s) {
      return s.suggested_name;
    }).join(' | '));
  assert.equal(bp.pages[0].sections.length, 20);
  var text = report.buildReport(fixture(),
    { scope: 'full' });
  assert.ok(/Sections: 10 after auto-merge \(20 detected/
    .test(text), text.slice(0, 1200));
  assert.ok(/AUTO-MERGED/.test(text));
});

test('report counts carousels icons links unique cards',
  function () {
    var text = report.buildReport(fixture(),
      { scope: 'full' });
    assert.ok(/Carousels: [1-9]/.test(text),
      text.match(/Carousels: \d+/)[0]);
    assert.ok(/Icons: [2-9]/.test(text),
      text.match(/Icons: \d+/)[0]);
    assert.ok(/Links: [1-9]/.test(text));
    assert.ok(/unique card patterns:/.test(text));
    assert.ok(/duplicate slides\/cards: [1-9]/.test(text));
  });

test('prompt auto-merged, badge radius, size, copy blocks',
  function () {
    global.PixelForgeMapper = require(path.join(ROOT,
      'extension', 'mapper.js'));
    global.PF_PACK = require(path.join(ROOT, 'extension',
      'knowledge', 'pack-knowledge.js'));
    /* pack chunks register widgets */
    for (var i = 1; i <= 15; i++) {
      try {
        require(path.join(ROOT, 'extension', 'knowledge',
          'pack-widgets-' + i + '.js'));
      } catch (e) { /* chunk optional in test */ }
    }
    var promptGen = require(path.join(ROOT, 'extension',
      'prompt-generator.js'));
    var combined = promptGen.generateCombinedPrompt(
      fixture(), global.PF_PACK, {});
    assert.ok(/10 after auto-merge/.test(combined.text),
      combined.text.slice(0, 3000));
    assert.ok(/border-radius: 18px 18px 0 0/
      .test(combined.text), 'badge top corners only');
    assert.ok(/bottom.*radius are\s+exactly 0|bottom corners 0/
      .test(combined.text), 'QA bottom radius zero');
    assert.ok(!/pf-card-badge \{[^}]*border-radius: 18px;/
      .test(combined.text), 'never all-corner badge radius');
    assert.ok(combined.section_blocks.length >= 10,
      'per-section copy blocks: ' +
      combined.section_blocks.length);
    assert.ok(/Repeated pattern:/.test(combined.text) ||
      /repeat \d+ of/.test(combined.text),
      'repeated cards described once');
  });

test('long homepage prompt full detail, section copy blocks', function () {
  /* PF7-034 owner order: no automatic prompt shrinking,
   * every detail stays; section-wise copy solves size.
   * The old 500KB cap is superseded by that order. */
  var bp = fixture();
  /* Inflate: 12 sections x many repeated elements. */
  bp.pages[0].sections.forEach(function (sec, si) {
    for (var i = 0; i < 80; i++) {
      sec.root.children.push(comp(
        'x' + si + '-' + i, 'div', 'card',
        i * 320, sec.bbox.y, 300, 420,
        { classes: ['review-card'],
          children: [comp('xt' + si + '-' + i, 'p', 'text',
            0, 0, 260, 80,
            { text: 'Story variation ' + i })],
          styles: { 'border-radius': '18px',
            'background-color': 'rgb(255,255,255)',
            'font-size': '16px' } }));
    }
  });
  var promptGen = require(path.join(ROOT, 'extension',
    'prompt-generator.js'));
  var combined = promptGen.generateCombinedPrompt(
    bp, global.PF_PACK, {});
  assert.ok(combined.text.length < 1500000,
    'prompt bytes ' + combined.text.length);
  assert.ok(/PF-COPY-SECTION 1 START/.test(combined.text),
    'per-section copy blocks present');
  assert.ok(/CSS to Elementor mapping table/.test(
    combined.text), 'mapping table full detail');
});

test('version 0.0.50', function () {
  var manifest = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.50');
  assert.equal(manifest.version_name, '0.0.50');
});

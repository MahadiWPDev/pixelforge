'use strict';
/* Owner order 2026-12-12 (PF7-007): reviews hero rebuilt from
 * prompt wrapped heading to 2 lines, paragraph stretched full
 * width, huge vertical gaps, eyebrow decorative lines lost,
 * background tinted. Prompt must state text measure, line
 * count, section vertical padding, exact background, eyebrow
 * pseudo lines, link style. Local evidence only (LV). */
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

test('prompt states text measure, lines, padding, background, eyebrow lines',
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
    bp.viewport = { width: 1440, height: 900 };
    bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
    var section = bp.pages[0].sections[0];

    var eyebrow = comp('cmp-eyebrow', {
      type: 'text', tag: 'p', text: 'REAL MOVES, REAL PEOPLE',
      parent_id: section.root.id,
      bbox: { x: 520, y: 80, width: 400, height: 20 },
      styles: { 'font-size': '13px', 'font-weight': '700',
        'line-height': '20px', 'letter-spacing': '2px',
        'text-transform': 'uppercase', 'text-align': 'center',
        color: 'rgb(220, 30, 40)' },
      pseudo: {
        before: { content: '""',
          background_color: 'rgb(220, 30, 40)',
          styles: { width: '32px', height: '2px',
            'background-color': 'rgb(220, 30, 40)',
            'margin-right': '12px', position: 'static' } },
        after: { content: '""',
          background_color: 'rgb(220, 30, 40)',
          styles: { width: '32px', height: '2px',
            'background-color': 'rgb(220, 30, 40)',
            'margin-left': '12px', position: 'static' } }
      }
    });
    var heading = comp('cmp-h', {
      type: 'heading', tag: 'h1',
      text: 'What our customers say about us',
      parent_id: section.root.id,
      bbox: { x: 270, y: 124, width: 900, height: 58 },
      styles: { 'font-size': '48px', 'font-weight': '800',
        'line-height': '58px', 'text-align': 'center',
        color: 'rgb(20, 20, 30)' }
    });
    var para = comp('cmp-p', {
      type: 'text', tag: 'p',
      text: 'Rated highly from many reviews and top rated ' +
        'on several platforms. Every review below is real.',
      parent_id: section.root.id,
      bbox: { x: 340, y: 206, width: 760, height: 90 },
      styles: { 'font-size': '18px', 'line-height': '30px',
        'text-align': 'center', 'max-width': '760px',
        color: 'rgb(90, 90, 100)' }
    });
    var link = comp('cmp-link', {
      type: 'link', tag: 'a', text: 'Read all reviews',
      parent_id: section.root.id,
      bbox: { x: 620, y: 320, width: 200, height: 24 },
      styles: { 'font-size': '16px', 'font-weight': '600',
        'line-height': '24px', 'text-align': 'center',
        'text-decoration-line': 'none',
        color: 'rgb(220, 30, 40)' }
    });
    section.root.bbox = { x: 0, y: 0, width: 1440,
      height: 440 };
    section.root.styles = {
      'max-width': '1200px', 'padding-left': '40px',
      'padding-right': '40px', 'padding-top': '80px',
      'padding-bottom': '72px',
      'background-color': 'rgb(255, 255, 255)'
    };
    var button = comp('cmp-btn', {
      type: 'button', tag: 'a', text: 'Get Free Quote',
      parent_id: section.root.id,
      bbox: { x: 630, y: 360, width: 180, height: 48 },
      styles: { display: 'inline-flex', 'font-size': '16px',
        'font-weight': '700', 'line-height': '24px',
        'padding-top': '12px', 'padding-right': '24px',
        'padding-bottom': '12px', 'padding-left': '24px',
        'background-color': 'rgb(245, 166, 35)',
        color: 'rgb(20, 20, 30)' }
    });
    section.root.children = [eyebrow, heading, para, link,
      button];

    var text = prompt.generateSectionPrompt(bp, pack,
      { now: '2026-12-12T12:00:00.000Z' });

    assert.ok(text.includes('Text measure and line count'),
      'standing text measure rule present');
    assert.ok(text.includes('same number of lines'),
      'same line count instruction present');
    assert.ok(text.includes('measure 900px rendered width'),
      'heading measure stated');
    assert.ok(text.includes('occupies line count 1'),
      'heading one line stated');
    assert.ok(text.includes('measure 760px max-width'),
      'paragraph measure stated');
    assert.ok(text.includes('occupies line count 3'),
      'paragraph three lines stated');
    assert.ok(text.includes('align center'),
      'alignment stated');
    assert.ok(text.includes(
      'Section vertical padding (exact, no added ' +
      'default spacing): top 80px, bottom 72px'),
      'section top/bottom padding exact');
    assert.ok(text.includes(
      'Section background (exact, no substitution): ' +
      'background colour rgb(255, 255, 255)'),
      'section background exact measured');
    assert.ok(text.includes(
      'Decorative ::before line beside the text: ' +
      'width 32px, height 2px'),
      'eyebrow before line measured');
    assert.ok(text.includes(
      'Decorative ::after line beside the text'),
      'eyebrow after line measured');
    assert.ok(text.includes('gap to text: margin 12px'),
      'eyebrow line gap measured');
    assert.ok(text.includes('Link style exact: font size 16px'),
      'link style stated');
    assert.ok(text.includes('weight 600'),
      'link weight stated');
    assert.ok(text.includes('colour rgb(220, 30, 40)'),
      'link colour stated');
    assert.ok(text.includes('Design knowledge'),
      'design knowledge block present');
    assert.ok(text.includes('measured values always win'),
      'measured values win over principles');
    assert.ok(text.includes('Elementor layout conventions'),
      'layout conventions block present');
    assert.ok(text.includes(
      'practice, not official rules; measured source ' +
      'values always win'),
      'conventions labelled, measured wins');
    assert.ok(text.includes(
      'only as a fallback when a value is Not Detected'),
      'conventions fallback only');
    assert.ok(text.includes('Desktop means above 1024px'),
      'desktop definition stated');
    assert.ok(text.includes('Content Width default 1140px'),
      'content width convention stated');
    assert.ok(text.includes('Tablet 1024px, Mobile 767px'),
      'breakpoint convention stated');
    assert.ok(text.includes('min-height 90vh or 100vh'),
      'hero min-height convention stated');
    assert.ok(text.includes(
      'desktop 80-120px, tablet 60-80px, mobile 40-60px'),
      'section padding convention stated');
    assert.ok(text.includes('desktop 24-32px, mobile 16-20px'),
      'inner gap convention stated');
    assert.ok(text.includes(
      'H1 desktop 56-72px, mobile 34-44px; body text 16-18px'),
      'typography convention stated');
    assert.ok(text.includes('1440px, 1024px and 390px'),
      'preview widths stated');
    assert.ok(text.includes('Never import another brand'),
      'no other brand colours or fonts');
    assert.ok(text.includes('Limitation rule'),
      'limitation custom CSS rule present');
    assert.ok(text.includes('Advanced > Custom CSS'),
      'scoped custom CSS placement stated');
    assert.ok(text.includes(
      'Button/link size exact: measured 180px x 48px'),
      'button measured size stated');
    assert.ok(text.includes('display inline-flex'),
      'button display type stated');
    assert.ok(text.includes('never stretch it edge to edge'),
      'inline button never stretched rule');
    assert.ok(text.includes('Read More toggle'),
      'read more standing rule present');
    assert.ok(text.includes(
      'Gap between "REAL MOVES, REAL PEOPLE" and ' +
      '"What our customers say about us": 24px'),
      'eyebrow to heading gap exact');
  });

test('capture records pseudo margins for eyebrow lines',
  function () {
    var capture = fs.readFileSync(path.join(ROOT,
      'extension', 'content', 'capture.js'), 'utf8');
    assert.ok(capture.includes("'margin-right'"),
      'pseudo margin captured');
    assert.ok(capture.includes("'vertical-align'"),
      'pseudo vertical-align captured');
  });

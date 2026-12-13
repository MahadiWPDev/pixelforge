'use strict';
/* PF7-055 (0.0.50): strict validation ruler loops,
 * no impossible radius/pill literal, hero bg url layer,
 * form submit association, full section name. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var seq = 0;
function comp(type, tag, bbox, extra) {
  seq++;
  return Object.assign({ id: 'cmp-pf055-' + seq,
    type: type, tag: tag, text: '', class_names: [],
    children: [], bbox: bbox, styles: {},
    attributes: {} }, extra || {});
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
  global.PixelForgeAtomicMixer = require(path.join(
    ROOT, 'extension', 'atomic-mixer.js'));
  global.PixelForgeConfidenceGate = require(path.join(
    ROOT, 'extension', 'confidence-gate.js'));
  var prompt = require(path.join(ROOT, 'extension',
    'prompt-generator.js'));
  var pack = harness.loadRuntimePack();
  var bp = JSON.parse(JSON.stringify(
    assetHarness.fabricatedAssetBlueprint()));
  bp.header = null; bp.footer = null;
  bp.viewport = { width: 1521, height: 900 };
  var form = comp('form', 'form',
    { x: 800, y: 140, width: 348, height: 406 },
    { styles: { 'background-color': 'rgb(255,255,255)' },
      form: { fields: [
        { tag: 'input', type: 'text', label: 'Moving from',
          placeholder: 'Select origin city', required: true,
          width_percent: 86,
          bbox: { x: 24, y: 80, width: 300, height: 40 } }],
        submit_text: '', submit_bbox: null,
        layout: { arrangement: 'stacked', rows: [[0]],
          column_gap_px: null, row_gap_px: 20,
          surface: { kind: 'card' } } } });
  var root = comp('section', 'section',
    { x: 0, y: 0, width: 1521, height: 571 },
    { styles: {
        'background-image':
          'linear-gradient(rgba(0,0,0,0.4), rgba(0,0,0,0))',
        'background-size': 'cover',
        'background-position': 'center center',
        'background-repeat': 'no-repeat',
        'padding-top': '46px', 'padding-bottom': '46px',
        'padding-left': '36px', 'padding-right': '36px',
        display: 'flex', 'flex-direction': 'row',
        gap: '50px' },
      background: { layers: [
        { image: 'url("https://example.com/truck.jpg")',
          size: 'cover', position: 'center',
          repeat: 'no-repeat' }] } });
  root.children = [
    comp('heading', 'h1',
      { x: 36, y: 60, width: 636, height: 140 },
      { text: 'Canada Most Trusted',
        styles: { 'font-size': '62px' },
        children: [comp('text', 'span',
          { x: 36, y: 130, width: 400, height: 60 },
          { text: 'Long-Distance Movers' })] }),
    comp('button', 'a',
      { x: 36, y: 280, width: 120, height: 22 },
      { text: 'Rated 5 star',
        styles: { 'border-radius': '999px',
          'border-top-left-radius': '999px',
          'border-top-right-radius': '999px',
          'border-bottom-right-radius': '999px',
          'border-bottom-left-radius': '999px' } }),
    form,
    comp('button', 'button',
      { x: 824, y: 470, width: 300, height: 48 },
      { text: 'Get Your Moving Quote',
        styles: { 'font-size': '15px' } })];
  bp.pages[0].sections = [
    { id: 'sec-hero',
      suggested_name: 'Canada Most Trusted Long-Distance Movers',
      type: 'hero', confidence: 0.5,
      confidence_level: 'low', root: root }];
  return { prompt: prompt, pack: pack, bp: bp };
}

test('PF7-055 validator loops clean impossible values',
  function () {
    var prompt = require(path.join(ROOT, 'extension',
      'prompt-generator.js'));
    var dirty = [
      '- Rating pill box 59px x 22px, border radius 999px',
      '- Card box 56px x 56px, radius 2.68435e+07px',
      '- Gap: 5000px, value: undefined, other: NaN',
      '- Atomic wording in classic',
      '- [object Object]'
    ].join('\n');
    var r = prompt.validatePromptText(dirty, 'classic');
    assert.equal(r.clean, true, r.issues.join(','));
    assert.ok(r.loops >= 1 && r.loops <= 5);
    assert.doesNotMatch(r.text, /999px|9999px/);
    assert.match(r.text, /border radius 11px/);
    assert.match(r.text, /radius 28px/);
    assert.doesNotMatch(r.text, /\bAtomic\b/);
    assert.doesNotMatch(r.text, /\[object Object\]/);
  });

test('PF7-055 generated prompt no 999, footer loops',
  function () {
    var ctx = fixture();
    var combined = ctx.prompt.generateCombinedPrompt(
      ctx.bp, ctx.pack,
      { now: '2026-12-14T02:30:00.000Z' });
    assert.doesNotMatch(combined.classic_text,
      /999px|9999px/);
    assert.doesNotMatch(combined.atomic_text,
      /999px|9999px/);
    assert.match(combined.classic_text,
      /Strict validation ruler \(PF7-055\): checked in \d+ loop\(s\), clean/);
    assert.equal((combined.classic_text
      .match(/\bAtomic\b/g) || []).length, 0);
  });

test('PF7-055 hero bg url layer and submit association',
  function () {
    var ctx = fixture();
    var classic = ctx.prompt.generateCombinedPrompt(
      ctx.bp, ctx.pack,
      { now: '2026-12-14T02:30:00.000Z' }).classic_text;
    assert.match(classic, /BACKGROUND IMAGE 1/);
    assert.match(classic, /truck\.jpg/);
    assert.doesNotMatch(classic, /no url layer/);
    assert.match(classic,
      /submit button "Get Your Moving Quote"/);
  });

test('PF7-055 full section name and capture fallbacks',
  function () {
    var capture = fs.readFileSync(path.join(ROOT,
      'extension', 'content', 'capture.js'), 'utf8');
    assert.match(capture, /PF7-055 full heading/);
    assert.match(capture, /collectText/);
    assert.match(capture, /PF7-055: submit may be/);
    var ctx = fixture();
    var classic = ctx.prompt.generateCombinedPrompt(
      ctx.bp, ctx.pack,
      { now: '2026-12-14T02:30:00.000Z' }).classic_text;
    assert.match(classic,
      /Section 1: Canada Most Trusted Long-Distance Movers/);
    assert.match(classic, /build confidence \d+%/);
  });

test('PF7-055 version 0.0.50 permissions unchanged',
  function () {
    var manifest = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'extension', 'manifest.json'),
      'utf8'));
    assert.equal(manifest.version, '0.0.50');
    assert.equal(manifest.version_name, '0.0.50');
    assert.deepEqual(manifest.permissions.sort(),
      ['activeTab', 'debugger', 'scripting', 'storage']);
  });

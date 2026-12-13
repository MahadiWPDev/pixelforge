'use strict';
/* PF7-053 (0.0.50): Classic prompt problems from MTS
 * prompt 2026-12-14: hero background missing, form as
 * paragraph/button, container width incoherent, Not
 * Detected redundancy, 999px radius, overflow hidden
 * on text, low confidence, Atomic mentions in Classic. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var seq = 0;
function comp(type, tag, bbox, extra) {
  seq++;
  return Object.assign({ id: 'cmp-pf053-' + seq,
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
    { class_names: ['quote-form'],
      styles: { 'background-color': 'rgb(255,255,255)',
        'border-radius': '18px', overflow: 'hidden' },
      form: { title: 'Get Your Moving Quote',
        fields: [
          { tag: 'input', type: 'text',
            label: 'Moving from',
            placeholder: 'Moving from', required: true,
            width_percent: 86,
            bbox: { x: 24, y: 80, width: 300,
              height: 40 } },
          { tag: 'input', type: 'date',
            label: 'Select moving date',
            placeholder: 'Select moving date',
            required: false, width_percent: 86,
            bbox: { x: 24, y: 140, width: 300,
              height: 40 } }],
        submit_text: 'Get Your Moving Quote',
        submit_bbox: { x: 24, y: 320, width: 300,
          height: 48 },
        layout: { arrangement: 'stacked', rows: [[0], [1]],
          column_gap_px: null, row_gap_px: 20,
          surface: { kind: 'card' } } } });
  form.children = [
    comp('text', 'p', { x: 824, y: 164, width: 300,
      height: 24 }, { text: 'Get Your Moving Quote',
      styles: { 'font-size': '20px' } }),
    comp('button', 'button', { x: 824, y: 280,
      width: 300, height: 40 },
      { text: 'Select moving date',
        styles: { 'font-size': '13px',
          'border-radius': '12px' } })];

  var root = comp('section', 'section',
    { x: 0, y: 0, width: 1521, height: 571 },
    { styles: {
      'background-image':
        'linear-gradient(rgba(0,0,0,0.35), ' +
        'rgba(0,0,0,0.35)), ' +
        'url("https://example.com/truck.jpg")',
      'background-size': 'cover',
      'background-position': 'center center',
      'background-repeat': 'no-repeat',
      'background-color': 'rgb(21,22,26)',
      'padding-top': '46px', 'padding-bottom': '46px',
      'padding-left': '36px', 'padding-right': '36px',
      'max-width': '1521px', display: 'flex',
      'flex-direction': 'row', gap: '50px' } });
  root.children = [
    comp('container', 'div',
      { x: 36, y: 46, width: 742, height: 400 },
      { styles: { display: 'flex',
          'flex-direction': 'column' },
        children: [
          comp('heading', 'h1',
            { x: 36, y: 60, width: 636, height: 140 },
            { text: 'Canada Most Trusted Movers',
              styles: { 'font-size': '62px',
                'font-weight': '600',
                color: 'rgb(255,255,255)',
                'line-height': '74px' } }),
          comp('text', 'p',
            { x: 36, y: 220, width: 118, height: 19 },
            { text: 'Rated excellent',
              styles: { overflow: 'hidden',
                'font-size': '13px' } }),
          comp('button', 'a',
            { x: 36, y: 280, width: 120, height: 36 },
            { class_names: ['btn'], text: 'Call now',
              styles: { 'background-color':
                  'rgb(228,35,33)',
                color: 'rgb(255,255,255)',
                'font-size': '14px',
                'border-radius': '999px',
                'border-top-left-radius': '999px',
                'border-top-right-radius': '999px',
                'border-bottom-right-radius': '999px',
                'border-bottom-left-radius': '999px' } })] }),
    form];
  bp.pages[0].sections = [
    { id: 'sec-hero', suggested_name: 'Hero section',
      type: 'hero', confidence: 0.5,
      confidence_level: 'low', root: root }];
  return { prompt: prompt, pack: pack, bp: bp,
    root: root };
}

test('PF7-053 hero background and form in BUILD SPEC',
  function () {
    var ctx = fixture();
    var combined = ctx.prompt.generateCombinedPrompt(
      ctx.bp, ctx.pack,
      { now: '2026-12-14T01:50:00.000Z' });
    var classic = combined.classic_text;
    assert.match(classic, /BACKGROUND IMAGE 1/);
    assert.match(classic, /truck\.jpg/);
    assert.match(classic, /background-size cover/);
    assert.match(classic, /background-position center/);
    assert.doesNotMatch(classic,
      /Images: none measured/);
    assert.match(classic, /FORM 1 \(build as a form/);
    assert.match(classic, /field 1: type text, label "Moving from"/);
    assert.match(classic, /type date/);
    assert.match(classic, /submit button "Get Your Moving Quote"/);
    assert.match(classic, /layout stacked/);
    assert.doesNotMatch(classic,
      /- Paragraph: "Get Your Moving Quote", font-size/);
    assert.doesNotMatch(classic,
      /- Button: "Select moving date", box/);
  });

test('PF7-053 coherent container math, radius, overflow',
  function () {
    var ctx = fixture();
    var classic = ctx.prompt.generateCombinedPrompt(
      ctx.bp, ctx.pack,
      { now: '2026-12-14T01:50:00.000Z' }).classic_text;
    var m = /content width (\d+)px \+ padding (\d+)px left \+ (\d+)px right = total width (\d+)px; set container max-width (\d+)px/
      .exec(classic);
    assert.ok(m, 'coherent container math line');
    assert.equal(+m[1] + +m[2] + +m[3], +m[4]);
    assert.equal(+m[4], +m[5]);
    /* 120x36 pill button radius capped at half height */
    assert.doesNotMatch(classic, /TL 999px/);
    /* small text box gets no overflow hidden line */
    assert.doesNotMatch(classic,
      /OVERFLOW HIDDEN clipping[^]*text box 118px/);
    assert.doesNotMatch(classic,
      /authored margin\/padding Not Detected/);
  });

test('PF7-053 classic zero Atomic, atomic clean',
  function () {
    var ctx = fixture();
    var combined = ctx.prompt.generateCombinedPrompt(
      ctx.bp, ctx.pack,
      { now: '2026-12-14T01:50:00.000Z' });
    assert.equal((combined.classic_text
      .match(/\bAtomic\b/g) || []).length, 0);
    assert.match(combined.atomic_text, /ATOMIC BRAIN/);
    assert.doesNotMatch(combined.atomic_text,
      /identical to the Classic prompt/);
  });

test('PF7-053 confidence complete section, honest empty',
  function () {
    var gate = require(path.join(ROOT, 'extension',
      'confidence-gate.js'));
    var ctx = fixture();
    var score = gate.sectionScore(
      ctx.bp.pages[0].sections[0]);
    assert.ok(score >= 0.7, 'complete hero ' + score);
    assert.ok(score <= 0.89);
    var empty = gate.sectionScore({ confidence: 0.5,
      root: { bbox: { width: 0, height: 0 },
        children: [], styles: {} } });
    assert.equal(empty, 0.5);
  });

test('PF7-053 version 0.0.50 permissions unchanged',
  function () {
    var manifest = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'extension', 'manifest.json'),
      'utf8'));
    assert.equal(manifest.version, '0.0.50');
    assert.equal(manifest.version_name, '0.0.50');
    assert.deepEqual(manifest.permissions.sort(),
      ['activeTab', 'debugger', 'scripting', 'storage']);
  });

test('PF7-053 Elementor page splits, Angie excluded',
  function () {
    var sectionMap = require(path.join(ROOT,
      'extension', 'section-map.js'));
    function esec(name, classes, y) {
      return { id: 's-' + y, suggested_name: name,
        name: name, type: 'section', confidence: 0.5,
        boundary: { score: 0.5, candidate: true,
          kind: 'generic', evidence_weights: [],
          basis: [] },
        bbox: { x: 0, y: y, width: 1400, height: 400 },
        root: { tag: 'div', class_names: classes,
          bbox: { x: 0, y: y, width: 1400,
            height: 400 },
          styles: { 'background-color':
            'rgb(255,255,255)' },
          children: [{ type: 'heading', tag: 'h2',
            text: name, children: [] }] } };
    }
    var names = ['Hero', 'Reviews', 'Why different',
      'Services', 'FAQ', 'Service Areas'];
    var sections = [esec('Angie',
      ['angie-panel'], 0)].concat(names.map(
      function (n, i) {
        return esec(n, ['elementor-element', 'e-con',
          'e-parent', 'e-con-full'], (i + 1) * 400);
      }));
    var bp = { schema_version: '1.0',
      source: { url: 'https://www.globaltransport.info/' },
      header: null, footer: null,
      pages: [{ sections: sections }] };
    var plan = sectionMap.autoMergePlan(bp);
    assert.deepEqual(plan.excluded_indexes, [0]);
    assert.equal(plan.merge_indexes.length, 0);
    assert.equal(plan.result_count, 6);
    var capture = fs.readFileSync(path.join(ROOT,
      'extension', 'content', 'capture.js'), 'utf8');
    assert.match(capture, /isElementorTopLevel/);
    assert.match(capture, /wpadminbar/);
    assert.match(capture,
      /Elementor top-level container\/section/);
  });

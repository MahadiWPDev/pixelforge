'use strict';
/* PF7-045 Brain architect: third-person designer decision
 * per section, exact counts, limitation analysis with
 * ready CSS, lightweight, animation smoothness, Full
 * Page auto-locked with no extra options. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

function gridBlueprint() {
  var harness = require('./capture/knowledge-harness');
  var assetHarness = require('./capture/asset-harness');
  global.PixelForgeMapper = require(path.join(ROOT,
    'extension', 'mapper.js'));
  global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
  require(path.join(ROOT, 'extension', 'privacy.js'));
  global.PixelForgeAssets = require(path.join(ROOT,
    'extension', 'asset-library.js'));
  global.PixelForgeDecisionPlaybook = require(path.join(
    ROOT, 'extension', 'decision-playbook.js'));
  global.PixelForgeBrain = require(path.join(ROOT,
    'extension', 'brain-architect.js'));
  var prompt = require(path.join(ROOT, 'extension',
    'prompt-generator.js'));
  var pack = harness.loadRuntimePack();
  var bp = JSON.parse(JSON.stringify(
    assetHarness.fabricatedAssetBlueprint()));
  bp.header = null; bp.footer = null;
  bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
  var section = bp.pages[0].sections[0];
  section.suggested_name = 'Our Services';
  section.root.bbox = { x: 0, y: 0, width: 1140,
    height: 900 };
  section.root.styles = {
    'padding-top': '80px', 'padding-bottom': '80px',
    'padding-left': '0px', 'padding-right': '0px',
    'background-color': 'rgb(255, 255, 255)' };
  var kids = [{ id: 'h', type: 'heading', tag: 'h2',
    text: 'Our Services', parent_id: section.root.id,
    class_names: [], children: [],
    bbox: { x: 0, y: 80, width: 1140, height: 58 },
    styles: { 'font-size': '48px', 'font-weight': '800',
      'transition-duration': '300ms' } },
  { id: 'p', type: 'paragraph', tag: 'p',
    text: 'What we do', parent_id: section.root.id,
    class_names: [], children: [],
    bbox: { x: 0, y: 140, width: 600, height: 28 },
    styles: { 'font-size': '18px' } }];
  var gridKids = [];
  for (var i = 0; i < 6; i++) {
    var col = i % 3, row = Math.floor(i / 3);
    gridKids.push({ id: 'card' + i, type: 'card',
      tag: 'div', text: 'Service ' + (i + 1),
      parent_id: 'grid', class_names: ['service-card'],
      children: [{ id: 'img' + i, type: 'image',
        tag: 'img', text: '', parent_id: 'card' + i,
        class_names: [], children: [],
        bbox: { x: col * 388, y: 178 + row * 324,
          width: 364, height: 180 },
        styles: { 'margin-top': '0px', 'margin-right': '0px',
          'margin-bottom': '16px', 'margin-left': '0px',
          'padding-top': '8px', 'padding-right': '8px',
          'padding-bottom': '8px', 'padding-left': '8px',
          'object-fit': 'cover' },
        media: { src: 'x.jpg',
          intrinsic: { width: 1600, height: 900 } } }],
      bbox: { x: col * 388, y: 178 + row * 324,
        width: 364, height: 300 },
      styles: { 'border-radius': '18px',
        'transition-duration': '500ms' } });
  }
  kids.push({ id: 'grid', type: 'container', tag: 'div',
    text: '', parent_id: section.root.id,
    class_names: ['cards-grid'], children: gridKids,
    bbox: { x: 0, y: 178, width: 1140, height: 624 },
    styles: {} });
  kids.push({ id: 'b', type: 'button', tag: 'button',
    text: 'Get a quote', parent_id: section.root.id,
    class_names: ['btn'], children: [],
    bbox: { x: 0, y: 830, width: 200, height: 52 },
    styles: {} });
  section.root.children = kids;
  return { prompt: prompt, pack: pack, bp: bp };
}

test('PF7-045 brain block counts, tree, steps in prompt',
  function () {
    var c = gridBlueprint();
    var text = c.prompt.generateSectionPrompt(c.bp,
      c.pack, { now: '2026-12-13T16:52:00.000Z' });
    assert.match(text, /BRAIN ARCHITECT \(PF7-045/);
    assert.match(text, /third-person designer/);
    assert.match(text, /structure kind grid/);
    assert.match(text,
      /8 container\(s\) total \(2 structural \+ 6 card/);
    assert.match(text, /1 heading widget\(s\)/);
    assert.match(text,
      /1 paragraph\(s\) built as 1 text editor/);
    assert.match(text, /1 button widget\(s\)/);
    assert.match(text, /6 card\(s\), 6 image widget\(s\)/);
    assert.match(text, /Image brain \(full resolution/);
    assert.match(text, /full resolution 1600 x 900px/);
    assert.match(text, /displayed box 364px x 180px/);
    assert.match(text, /margin \(top 0px, right 0px, bottom 16px/);
    assert.match(text, /padding \(top 8px/);
    assert.match(text, /Brain Core completeness/);
    assert.match(text, /130 classic whitelisted widgets/);
    assert.match(text, /10,664/);
    assert.match(text, /454 container controls/);
    assert.match(text, /295/);
    assert.match(text, /99\.9 percent accuracy/);
    assert.match(text, /Box constraint: however large/);
    assert.match(text, /measured box px only/);
    assert.doesNotMatch(text, /Knowledge Pack/);
    assert.match(text, /Limitation analysis:/);
    assert.match(text, /Lightweight decision:/);
    assert.match(text, /minimal containers \(8 total/);
    assert.match(text, /Animation smoothness decision:/);
    assert.match(text, /300ms, 500ms|500ms, 300ms/);
    assert.match(text, /transform and opacity only/);
    assert.match(text,
      /Brain step-by-step build guide/);
    assert.match(text, /7\. Verify against the BUILD SPEC/);
    assert.doesNotMatch(text, /—|–/);
  });

test('PF7-045 limitation analysis ready CSS per widget',
  function () {
    var brain = require(path.join(ROOT, 'extension',
      'brain-architect.js'));
    var mapped = { section: { suggested_name: 'Hero',
      type: 'hero', root: { id: 'r', children: [] } },
      container: { gaps: [] },
      elements: [{ title: 'Heading', widgetKey: 'heading',
        comp: { text: 'Move with care' },
        gaps: [{ name: 'gradient text',
          reason: 'native heading colour is flat only',
          css: 'selector .elementor-heading-title ' +
            '{ background: linear-gradient(red, blue); }' }] }] };
    var lines = brain.brainLines(mapped,
      { kind: 'single', structural_containers: 1,
        tree: '1 mother container only' }).join('\n');
    assert.match(lines, /Gap 1 on Heading "Move with care" widget/);
    assert.match(lines, /Where native stops: native heading/);
    assert.match(lines,
      /Ready CSS for Heading .* Advanced > Custom CSS/);
    assert.match(lines, /linear-gradient\(red, blue\)/);
    var clean = brain.brainLines({ section: {
      suggested_name: 'Plain', root: { children: [] } },
      container: { gaps: [] }, elements: [] },
      { kind: 'single', structural_containers: 1,
        tree: '1 mother container only' }).join('\n');
    assert.match(clean, /no measured gap/);
    assert.match(clean, /no Custom CSS is needed/);
  });

test('PF7-045 Full Page brain, lock UI stays, optimize',
  function () {
    var c = gridBlueprint();
    var combined = c.prompt.generateCombinedPrompt(c.bp,
      c.pack, { now: '2026-12-13T16:52:00.000Z' });
    assert.match(combined.text,
      /Brain architect auto-lock \(PF7-045\)/);
    assert.match(combined.text, /auto-locked by the extension brain/);
    assert.match(combined.text,
      /Section Map lock UI stays available as before/);
    assert.match(combined.text, /BRAIN ARCHITECT \(PF7-045/);
    var popup = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.js'), 'utf8');
    var pill = fs.readFileSync(path.join(ROOT,
      'extension', 'pill', 'pill.js'), 'utf8');
    /* Section lock UI stays as is (owner addition). */
    assert.match(popup, /Section Map: auto-merged, undo exceptions/);
    assert.match(popup, /'Lock ' \+ locked \+ ' sections'/);
    assert.match(pill, /'Lock ' \+ locked \+ ' sections'/);
    assert.match(pill, /'Edit map'/);
    /* Optimize button disabled before, enabled after
     * Full Page prompt generated. */
    var html2 = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.html'), 'utf8');
    assert.match(html2,
      /id="btn-optimize"[^>]*disabled>Optimize This Prompt/);
    assert.match(popup, /var fullPromptReady = false/);
    assert.match(popup, /fullPromptReady = true/);
    assert.match(popup, /onOptimizePrompt/);
    assert.match(popup, /optimized: true/);
    assert.match(pill, /Optimize This Prompt/);
    assert.match(pill,
      /buttons\.optimize\.disabled = !fullPromptReady/);
    var optimized = c.prompt.generateCombinedPrompt(
      c.bp, c.pack, { now: '2026-12-13T16:52:00.000Z',
        optimized: true });
    assert.match(optimized.text,
      /OPTIMIZED BUILD \(brain in control, PF7-045\)/);
    assert.match(optimized.text, /Lightning fast:/);
    assert.match(optimized.text, /Pro motion and animation, smooth/);
    assert.match(optimized.text,
      /timing choices are under brain control/);
    assert.match(optimized.text,
      /Visually better than the reference where possible/);
    assert.match(optimized.text, /identity unchanged/);
    assert.doesNotMatch(combined.text, /OPTIMIZED BUILD/);
    var html = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.html'), 'utf8');
    assert.ok(html.indexOf('brain-architect.js') !== -1 &&
      html.indexOf('brain-architect.js') <
      html.indexOf('prompt-generator.js'));
    var sw = fs.readFileSync(path.join(ROOT, 'extension',
      'background', 'service-worker.js'), 'utf8');
    assert.ok(sw.indexOf("'brain-architect.js'") !== -1 &&
      sw.indexOf("'brain-architect.js'") <
      sw.indexOf("'prompt-generator.js'"));
    var manifest = JSON.parse(fs.readFileSync(path.join(
      ROOT, 'extension', 'manifest.json'), 'utf8'));
    assert.equal(manifest.version, '0.0.44');
    assert.equal(manifest.version_name, '0.0.44');
  });

'use strict';
/* PF7-035 (owner order 2026-12-12): builder ignored the
 * Service Areas image aspect because correct values were
 * buried in a huge section prompt. Every section prompt
 * now STARTS with a BUILD SPEC box in the first 30 lines
 * (section, container, columns and gap target px, image
 * box target size, aspect, object-fit and ready CSS that
 * locks width, max-width, max-height and aspect-ratio,
 * heading, paragraph, button, colours), then full detail.
 * Standing rules stated once per section prompt, not
 * repeated. STRICT RULE at the top of every prompt. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

function mtsBlueprint() {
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
  bp.header = null; bp.footer = null;
  bp.viewport = { width: 1440, height: 900 };
  bp.pages[0].sections = bp.pages[0].sections.slice(0, 1);
  var section = bp.pages[0].sections[0];
  section.suggested_name = 'Service Areas';
  section.root.bbox = { x: 0, y: 0, width: 1400,
    height: 560 };
  section.root.styles = {
    'max-width': '1400px',
    'padding-top': '80px', 'padding-bottom': '80px',
    'padding-left': '24px', 'padding-right': '24px',
    'background-color': 'rgb(255, 255, 255)'
  };
  var imgCol = {
    id: 'cmp-imgcol', type: 'container', tag: 'div',
    text: '', parent_id: section.root.id,
    class_names: [],
    bbox: { x: 24, y: 80, width: 746, height: 443 },
    styles: {},
    children: [
      { id: 'cmp-img', type: 'image', tag: 'img',
        text: '', alt: 'Truck',
        parent_id: 'cmp-imgcol', class_names: [],
        children: [],
        bbox: { x: 24, y: 80, width: 746, height: 419 },
        styles: { 'object-fit': 'cover',
          'object-position': 'center',
          'border-radius': '12px' },
        media: { kind: 'image',
          intrinsic: { width: 1492, height: 838 },
          rendered: { width: 746, height: 419 } } }
    ]
  };
  var textCol = {
    id: 'cmp-textcol', type: 'container', tag: 'div',
    text: '', parent_id: section.root.id,
    class_names: [],
    bbox: { x: 914, y: 80, width: 461, height: 419 },
    styles: {},
    children: [
      { id: 'cmp-h', type: 'heading', tag: 'h2',
        text: 'Service Areas', parent_id: 'cmp-textcol',
        class_names: [], children: [],
        bbox: { x: 914, y: 80, width: 461, height: 58 },
        styles: { 'font-size': '48px',
          'line-height': '58px', 'font-weight': '800',
          color: 'rgb(21, 22, 26)',
          'text-align': 'left' } },
      { id: 'cmp-p', type: 'text', tag: 'p',
        text: 'Trusted long-distance moving.',
        parent_id: 'cmp-textcol', class_names: [],
        children: [],
        bbox: { x: 914, y: 160, width: 461, height: 56 },
        styles: { 'font-size': '18px',
          'line-height': '28px',
          color: 'rgb(108, 109, 111)',
          'text-align': 'left' } },
      { id: 'cmp-btn', type: 'button', tag: 'a',
        text: 'Request a Callback',
        parent_id: 'cmp-textcol', class_names: ['btn'],
        children: [],
        bbox: { x: 914, y: 420, width: 218, height: 58 },
        styles: { 'font-size': '16px',
          'background-color': 'rgb(228, 35, 33)',
          color: 'rgb(255, 255, 255)',
          'border-radius': '29px' } }
    ]
  };
  section.root.children = [imgCol, textCol];
  return { prompt: prompt, pack: pack, bp: bp };
}

function count(text, needle) {
  return text.split(needle).length - 1;
}

test('PF7-035 section prompt starts with BUILD SPEC',
  function () {
    var ctx = mtsBlueprint();
    var text = ctx.prompt.generateSectionPrompt(ctx.bp,
      ctx.pack, { now: '2026-12-12T12:00:00.000Z' });
    var lines = text.split('\n');
    assert.match(lines[0], /^## BUILD SPEC/);
    assert.match(lines[1], /STRICT RULE, whoever builds/);
    assert.match(lines[1], /No approximation/);
    assert.match(lines[1], /no default substitution/);
    assert.match(lines[1],
      /verify the built section against the BUILD SPEC/);
    assert.match(lines[1], /mismatch.*redo/);
    var head = lines.slice(0, 30).join('\n');
    /* content extent 24..1375 = 1351px, ratio 0.844 */
    assert.match(head, /section-by-section build[\s\S]*Service Areas/);
    assert.match(head, /TARGET px on the 1140 frame/);
    assert.match(head, /Container: content width 1140px \+ padding \d+px left \+ \d+px right = total width \d+px; set container max-width \d+px/);
    assert.match(head, /column 1 \(image column\) 629px/);
    assert.match(head, /column gap 12[12]px/);
    assert.match(head, /column 2 \(text column\) 38[89]px/);
    assert.match(head,
      /Image 1 box: 629px x 35[34]px, aspect-ratio 1\.78 \/ 1, object-fit cover/);
    assert.match(head,
      /selector img \{ width: min\(629px, 100%\); max-width: 629px; height: auto; max-height: 35[34]px; aspect-ratio: 1\.78 \/ 1; object-fit: cover;/);
    assert.match(head, /never stretch taller or wider/);
    assert.match(head, /Heading \(h2\): "Service Areas", font-size 4[01]px/);
    assert.match(head, /Paragraph: "Trusted long-distance moving\."/);
    assert.match(head, /Button: "Request a Callback", box 184px x 49px/);
    assert.match(head, /Colours measured: rgb\(255, 255, 255\)/);
    assert.match(head, /rgb\(228, 35, 33\)/);
    /* Numbered mandatory steps, in order, tick each,
     * verify last, all inside the first 30 lines. */
    assert.match(head, /MANDATORY BUILD STEPS \(take your time/);
    assert.match(head, /skip none/);
    var stepAt = [];
    for (var s = 1; s <= 9; s++) {
      var at = head.indexOf('- [ ] STEP ' + s);
      assert.ok(at !== -1, 'STEP ' + s + ' present');
      stepAt.push(at);
    }
    assert.deepEqual(stepAt, stepAt.slice().sort(
      function (a, b) { return a - b; }));
    assert.match(head, /STEP 9, VERIFY \(mandatory final step\)/);
    assert.match(head, /Any mismatch means redo/);
    /* Full detail still follows, nothing removed. */
    assert.ok(text.length > head.length * 5);
    assert.match(text, /Image geometry spec/);
    assert.ok(text.indexOf('—') === -1);
  });

test('PF7-035 standing rules stated once per section',
  function () {
    var ctx = mtsBlueprint();
    var text = ctx.prompt.generateSectionPrompt(ctx.bp,
      ctx.pack, { now: '2026-12-12T12:00:00.000Z' });
    assert.equal(count(text, 'STRICT RULE, whoever builds'),
      1);
    assert.equal(count(text, '**Build rules (read first):**'),
      1);
    assert.equal(count(text,
      'Content replacement (standing rule'), 1);
    assert.equal(count(text, '## BUILD SPEC'), 1);
  });

test('PF7-035 strict rule top of every prompt, spec in ' +
  'copy block', function () {
    var ctx = mtsBlueprint();
    var opts = { now: '2026-12-12T12:00:00.000Z' };
    var main = ctx.prompt.generate(ctx.bp, ctx.pack, opts);
    var mainHead = main.split('\n').slice(0, 10).join('\n');
    assert.match(mainHead, /STRICT RULE, whoever builds/);
    assert.match(mainHead, /curves \(border-radius/);
    var marker = main.indexOf('PF-COPY-SECTION 1 START');
    assert.ok(marker !== -1);
    var blockHead = main.slice(marker).split('\n')
      .slice(0, 30).join('\n');
    assert.match(blockHead, /## BUILD SPEC/);
    assert.match(blockHead, /Image 1 box: 629px/);
    var header = ctx.prompt.generateHeaderGuide(ctx.bp,
      ctx.pack, opts);
    assert.match(header.split('\n').slice(0, 10)
      .join('\n'), /STRICT RULE, whoever builds/);
    var footer = ctx.prompt.generateFooterGuide(ctx.bp,
      ctx.pack, opts);
    assert.match(footer.split('\n').slice(0, 10)
      .join('\n'), /STRICT RULE, whoever builds/);
    var combined = ctx.prompt.generateCombinedPrompt(
      ctx.bp, ctx.pack, opts);
    assert.equal(combined.section_prompts.length, 1);
    assert.match(combined.section_prompts[0].text
      .split('\n')[0], /^## BUILD SPEC/);
  });

test('PF7-035 version 0.0.50', function () {
  var manifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.0.50');
  assert.equal(manifest.version_name, '0.0.50');
  assert.match(fs.readFileSync(path.join(ROOT,
    'extension', 'content', 'capture.js'), 'utf8'),
    /EXTENSION_VERSION = '0\.0\.50'/);
});

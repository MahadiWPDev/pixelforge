'use strict';
/* PF7-034 owner order: inspect highlight on Section Map
 * hover (blue section, orange fragment, label, leave
 * clears, popup and pill), merge beside highlighted
 * section, box-model hardening (all sides computed and
 * authored, parent geometry verify, mismatch flagged),
 * version 0.0.44. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var inspect = require(path.join(ROOT, 'extension',
  'inspect-highlight.js'));
var boxModel = require(path.join(ROOT, 'extension',
  'box-model-audit.js'));
var sectionMap = require(path.join(ROOT, 'extension',
  'section-map.js'));

function blueprint() {
  return { pages: [{ sections: [
    { id: 's1', suggested_name: 'Hero', type: 'hero',
      bbox: { x: 0, y: 0, width: 1440, height: 600 },
      boundary: { score: 0.92 },
      root: { type: 'section',
        bbox: { x: 0, y: 0, width: 1440, height: 600 },
        styles: { 'padding-top': '80px',
          'padding-right': '24px',
          'padding-bottom': '80px',
          'padding-left': '24px',
          'margin-top': '0px', 'margin-right': '0px',
          'margin-bottom': '0px', 'margin-left': '0px',
          'border-top-width': '0px',
          'border-right-width': '0px',
          'border-bottom-width': '0px',
          'border-left-width': '0px' },
        children: [
          { type: 'heading', tag: 'h1', text: 'Main',
            bbox: { x: 24, y: 80, width: 700,
              height: 60 },
            styles: { 'padding-top': '0px',
              'padding-right': '0px',
              'padding-bottom': '0px',
              'padding-left': '0px',
              'margin-top': '0px',
              'margin-right': '0px',
              'margin-bottom': '16px',
              'margin-left': '0px',
              'border-top-width': '0px',
              'border-right-width': '0px',
              'border-bottom-width': '0px',
              'border-left-width': '0px' },
            inline_style: { declarations: {
              margin: '0 0 16px' } },
            children: [] },
          { type: 'text', text: 'Bleed',
            bbox: { x: 24, y: 200, width: 1500,
              height: 40 },
            styles: { 'padding-top': '10px',
              'padding-right': '10px',
              'padding-bottom': '10px',
              'padding-left': '10px',
              'margin-top': '0px',
              'margin-right': '0px',
              'margin-bottom': '0px',
              'margin-left': '0px',
              'border-top-width': '0px',
              'border-right-width': '0px',
              'border-bottom-width': '0px',
              'border-left-width': '0px' },
            hifi: { matched_rules: [{ declarations: {
              padding: '20px 10px' } }] },
            children: [] }
        ] } },
    { id: 's2', type: 'section',
      bbox: { x: 0, y: 600, width: 1440, height: 120 },
      boundary: { score: 0.32, candidate: true },
      root: { type: 'section',
        bbox: { x: 0, y: 600, width: 1440,
          height: 120 }, children: [] } }
  ] }] };
}

test('PF7-034 section map entries carry highlight box',
  function () {
    var map = sectionMap.buildSectionMap(blueprint());
    assert.equal(map.entries[0].fragment, false);
    assert.equal(map.entries[0].bbox.height, 600);
    assert.equal(map.entries[1].unnamed, true);
    assert.equal(map.entries[1].fragment, true);
    assert.equal(map.entries[1].can_merge, true);
  });

test('PF7-034 highlight spec colours and label',
  function () {
    var map = sectionMap.buildSectionMap(blueprint());
    var sec = inspect.highlightSpec(map.entries[0]);
    assert.equal(sec.colour, inspect.SECTION_COLOUR);
    assert.equal(sec.kind, 'section');
    assert.match(sec.label, /1\. Hero/);
    assert.match(sec.label, /confidence 92%/);
    assert.match(sec.label, /1440 x 600px/);
    var frag = inspect.highlightSpec(map.entries[1]);
    assert.equal(frag.colour, inspect.FRAGMENT_COLOUR);
    assert.equal(frag.kind, 'unnamed fragment');
    assert.match(frag.label, /unnamed fragment/);
    assert.equal(inspect.highlightSpec(
      { name: 'No box' }), null);
    assert.ok(sec.label.indexOf('—') === -1);
  });

test('PF7-034 overlay show and clear in page',
  function () {
    var removed = [];
    var body = { children: [],
      appendChild: function (el) {
        el.parentNode = body;
        body.children.push(el);
      },
      removeChild: function (el) {
        removed.push(el.id);
        body.children = body.children.filter(
          function (c) { return c !== el; });
      } };
    var doc = { body: body,
      documentElement: body,
      createElement: function () {
        return { style: {}, children: [],
          setAttribute: function (k, v) {
            this[k] = v;
          },
          appendChild: function (c) {
            this.children.push(c);
          } };
      },
      getElementById: function (id) {
        return body.children.filter(function (c) {
          return c.id === id;
        })[0] || null;
      } };
    var spec = inspect.highlightSpec({
      index: 0, name: 'Hero', type: 'hero',
      score: 0.92,
      bbox: { x: 0, y: 100, width: 1440,
        height: 600 } });
    assert.equal(inspect.showHighlight(spec, doc,
      { scrollY: 0, innerHeight: 900 }), true);
    var box = doc.getElementById(inspect.OVERLAY_ID);
    assert.ok(box);
    assert.equal(box['data-pixelforge-ui'],
      'inspect-highlight');
    assert.match(box.style.cssText,
      /pointer-events:none/);
    assert.match(box.style.cssText, /top:100px/);
    assert.equal(box.children[0].textContent,
      spec.label);
    assert.equal(inspect.clearHighlight(doc), true);
    assert.equal(doc.getElementById(
      inspect.OVERLAY_ID), null);
    assert.deepEqual(removed, [inspect.OVERLAY_ID]);
  });

test('PF7-034 box model sides authored vs computed',
  function () {
    assert.deepEqual(
      boxModel.expandShorthand('10px 20px'),
      ['10px', '20px', '10px', '20px']);
    assert.deepEqual(
      boxModel.expandShorthand('1px 2px 3px'),
      ['1px', '2px', '3px', '2px']);
    assert.equal(boxModel.expandShorthand(
      'clamp(1px, 2vw, 3px)'), null);
    var bp = blueprint();
    var root = bp.pages[0].sections[0].root;
    var heading = root.children[0];
    var audit = boxModel.auditComponent(heading, root);
    assert.deepEqual(audit.margin_computed,
      ['0px', '0px', '16px', '0px']);
    assert.deepEqual(audit.margin_authored,
      ['0', '0', '16px', '0']);
    assert.equal(audit.flags.length, 0);
    var line = boxModel.boxModelLine(heading, root);
    assert.match(line, /padding computed/);
    assert.match(line, /authored margin/);
    assert.match(line, /content box 700 x 60px/);
  });

test('PF7-034 mismatch and parent overflow flagged',
  function () {
    var bp = blueprint();
    var root = bp.pages[0].sections[0].root;
    var bleed = root.children[1];
    var audit = boxModel.auditComponent(bleed, root);
    var kinds = audit.flags.map(function (f) {
      return f.kind + ':' + f.property;
    });
    assert.ok(kinds.indexOf(
      'authored-computed-mismatch:padding-top') !== -1);
    assert.ok(kinds.indexOf(
      'parent-overflow:margin-box-right') !== -1);
    var line = boxModel.boxModelLine(bleed, root);
    assert.match(line, /BOX MODEL FLAG/);
    assert.match(line, /authored 20px but computed 10px/);
    var summary = boxModel.auditBlueprint(bp);
    assert.equal(summary.checked, 4);
    assert.ok(summary.mismatch_count >= 1);
    assert.ok(summary.overflow_count >= 1);
    var lines = boxModel.auditLines(bp).join('\n');
    assert.match(lines, /Box model hardening/);
    assert.match(lines, /element\(s\) checked/);
    assert.ok(lines.indexOf('—') === -1);
  });

test('PF7-034 wiring popup pill worker prompt report',
  function () {
    var manifest = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'extension', 'manifest.json'),
      'utf8'));
    assert.equal(manifest.version, '0.0.50');
    assert.equal(manifest.version_name, '0.0.50');
    function read(f) {
      return fs.readFileSync(path.join(ROOT, f),
        'utf8');
    }
    assert.match(read('extension/popup.html'),
      /inspect-highlight\.js/);
    assert.match(read('extension/popup.html'),
      /box-model-audit\.js/);
    assert.match(read('extension/popup.js'),
      /PF_HIGHLIGHT_SECTION/);
    assert.match(read('extension/popup.js'),
      /PF_CLEAR_HIGHLIGHT/);
    assert.match(read('extension/popup.js'),
      /mouseenter/);
    assert.match(read('extension/pill/pill.js'),
      /PixelForgeInspect\.showHighlight/);
    assert.match(read('extension/pill/pill.js'),
      /PixelForgeInspect\.clearHighlight/);
    assert.match(read(
      'extension/background/service-worker.js'),
      /PF_HIGHLIGHT_SECTION/);
    assert.match(read(
      'extension/background/service-worker.js'),
      /inspect-highlight\.js/);
    assert.match(read('extension/prompt-generator.js'),
      /boxModelLine/);
    assert.match(read('extension/scan-report.js'),
      /box-model-audit/);
    assert.match(read('extension/content/capture.js'),
      /EXTENSION_VERSION = '0\.0\.50'/);
    /* Merge up stays beside the highlighted row. */
    assert.match(read('extension/popup.js'),
      /Undo merge' : 'Merge up'/);
    assert.match(read('extension/pill/pill.js'),
      /Undo merge' : 'Merge up'/);
  });

var cssMap = require(path.join(ROOT, 'extension',
  'css-elementor-map.js'));
var harness = require(path.join(ROOT, 'tests',
  'capture', 'knowledge-harness'));

test('PF7-034 CSS to Elementor mapping table', function () {
  var pack = harness.loadRuntimePack();
  var section = {
    suggested_name: 'Hero',
    root: { tag: 'section', type: 'section',
      bbox: { x: 0, y: 0, width: 1440, height: 600 },
      styles: { display: 'flex',
        'flex-direction': 'row', gap: '40px',
        'row-gap': '40px', 'column-gap': '40px',
        'justify-content': 'space-between',
        'align-items': 'center',
        'padding-top': '80px', 'padding-left': '24px',
        'background-color': 'rgb(255, 255, 255)',
        position: 'static', 'z-index': 'auto' },
      inline_style: { declarations: {
        padding: '80px 24px' } },
      children: [
        { tag: 'h1', type: 'heading', text: 'Main',
          bbox: { x: 24, y: 80, width: 700,
            height: 60 },
          styles: { 'font-size': '56px', color: '#111',
            'text-align': 'left',
            'margin-bottom': '16px',
            transform: 'translateY(4px)' },
          children: [] }
      ] }
  };
  var lines = cssMap.sectionTableLines(section, pack);
  var text = lines.join('\n');
  assert.match(text, /HTML structure first/);
  assert.match(text, /<section> section/);
  assert.match(text, /<h1> heading "Main"/);
  assert.match(text,
    /\| Element \| Source CSS \| Elementor setting \| Value \| Route \|/);
  assert.match(text, /flex-direction: row/);
  assert.match(text, /Direction \(flex_direction\)/);
  assert.match(text, /Items Gap \(flex_gap/);
  assert.match(text, /Padding top \(padding dimensions/);
  assert.match(text, /padding-top: 80px \(Source authored\)/);
  assert.match(text, /Typography size \(typography_font_size\)/);
  assert.match(text, /Text Color \(title_color\)/);
  assert.match(text, /Margin bottom \(_margin dimensions/);
  assert.match(text, /transform: translateY\(4px\)/);
  assert.match(text, /gap CSS \(no native setting/);
  assert.match(text,
    /native \(Brain Core control verified\)/);
  /* Noise defaults skipped, authored kept. */
  assert.ok(text.indexOf('position: static') === -1);
  assert.ok(text.indexOf('z-index: auto') === -1);
  assert.ok(text.indexOf('—') === -1);
  /* Pack verification is real. */
  assert.equal(cssMap.controlExists(pack, null,
    'flex_direction'), true);
  assert.equal(cssMap.controlExists(pack, 'heading',
    'title_color'), true);
  assert.equal(cssMap.controlExists(pack, 'heading',
    'no_such_control_xyz'), false);
  assert.equal(cssMap.controlExists(null, null,
    'flex_direction'), null);
});

test('PF7-034 css map wiring', function () {
  function read(f) {
    return fs.readFileSync(path.join(ROOT, f), 'utf8');
  }
  assert.match(read('extension/popup.html'),
    /css-elementor-map\.js/);
  assert.match(read(
    'extension/background/service-worker.js'),
    /css-elementor-map\.js/);
  assert.match(read('extension/prompt-generator.js'),
    /sectionTableLines/);
  assert.match(read('extension/prompt-generator.js'),
    /CSS to Elementor translation/);
});

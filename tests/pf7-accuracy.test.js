'use strict';
/* PF7-023..032 accuracy roadmap + owner additions:
 * verify loop, authored CSS, breakpoint discovery,
 * deterministic capture, image geometry, section fusion,
 * interaction graph, recalibration, per-section prompts,
 * drag-select region filter. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var acc = require(path.join(ROOT, 'extension',
  'accuracy-engine.js'));

test('PF7-023 verify thresholds and diff', function () {
  assert.equal(acc.verifyVerdict(0.5), 'excellent');
  assert.equal(acc.verifyVerdict(1), 'good');
  assert.equal(acc.verifyVerdict(3), 'good');
  assert.equal(acc.verifyVerdict(3.1), 'redo');
  var a = new Array(400).fill(255);
  var same = acc.pixelDiff(a, a.slice());
  assert.equal(same.diff_percent, 0);
  assert.equal(same.ssim, 1);
  assert.equal(same.verdict, 'excellent');
  var b = a.slice();
  for (var i = 0; i < 40; i++) b[i * 4] = 0;
  assert.equal(acc.pixelDiff(a, b).verdict, 'redo');
  assert.equal(acc.pixelDiff(null, a).status,
    'not-detected');
  var v = acc.verifySection({ section: 'Hero',
    source_pixels: a, rebuilt_pixels: a.slice(),
    source_bbox: { x: 0, y: 0, width: 100, height: 50 },
    rebuilt_bbox: { x: 5, y: 0, width: 100, height: 50 },
    source_lines: 2, rebuilt_lines: 3 });
  assert.equal(v.verdict, 'redo');
  assert.match(acc.verifyLines()[0], /over 3 percent/);
});

test('PF7-024 authored fluid preservation', function () {
  var r = acc.authoredRecord('font-size',
    'clamp(2rem, 5vw, 4rem)', '64px');
  assert.equal(r.authored_kind, 'clamp');
  assert.equal(r.fluid, true);
  assert.equal(r.authored_evidence, 'Source');
  assert.match(r.instruction, /Never freeze/);
  var missing = acc.authoredRecord('width', null, '300px');
  assert.equal(missing.authored_evidence, 'Not Detected');
  assert.equal(acc.fluidDeclarations([
    { property: 'width', value: '50%' },
    { property: 'color', value: 'red' }]).length, 1);
});

test('PF7-025 breakpoint discovery and ladder', function () {
  var d = acc.discoverBreakpoints([
    { condition: '(max-width: 900px)' },
    { condition: '(min-width: 48em)', type: 'container' },
    { condition: '(max-width: 767px)' }
  ], { inaccessibleSheets: 2 });
  assert.deepEqual(d.breakpoints.map(function (b) {
    return b.width;
  }), [767, 768, 900]);
  var ladder = acc.ladderFromBreakpoints(d);
  assert.ok(ladder.widths.indexOf(900) !== -1);
  assert.ok(ladder.widths.indexOf(1024) !== -1);
  var unaligned = acc.unalignedBands(d);
  assert.ok(unaligned.some(function (b) {
    return b.width === 900;
  }));
  assert.ok(!unaligned.some(function (b) {
    return b.width === 767;
  }));
  assert.equal(acc.discoverBreakpoints([]).status,
    'not-detected');
});

test('PF7-026 deterministic capture plan and stability',
  function () {
    assert.equal(acc.deterministicPlan().length, 6);
    assert.match(acc.FREEZE_CSS, /animation-play-state/);
    var rects = [{ x: 0, y: 0, width: 100, height: 50 }];
    assert.equal(acc.stabilityRecord(rects, rects).stable,
      true);
    assert.equal(acc.stabilityRecord(rects,
      [{ x: 0, y: 9, width: 100, height: 50 }]).stable,
      false);
  });

test('PF7-027 image geometry', function () {
  var cover = acc.visibleSourceRect(
    { width: 400, height: 400 },
    { width: 1600, height: 900 }, 'cover', '50% 50%');
  assert.equal(cover.status, 'measured');
  assert.ok(cover.cropped_percent.x > 40);
  var contain = acc.visibleSourceRect(
    { width: 400, height: 400 },
    { width: 1600, height: 900 }, 'contain', '50% 50%');
  assert.equal(contain.cropped_percent.x, 0);
  assert.ok(contain.letterbox.y > 0);
  assert.equal(acc.visibleSourceRect(
    { width: 10, height: 10 }, null, 'cover').status,
    'not-detected');
  var clip = acc.clippingIntersection(
    { x: 0, y: 0, width: 800, height: 400 },
    [{ x: 0, y: 0, width: 460, height: 400 }]);
  assert.equal(clip.visible.width, 460);
  var bg = acc.backgroundLayers({
    'background-image':
      'linear-gradient(red, blue), url(hero.jpg)',
    'background-size': 'cover',
    'background-position': 'center',
    'background-repeat': 'no-repeat' });
  assert.equal(bg.layers.length, 2);
  assert.equal(bg.layers[0].kind, 'gradient');
  assert.equal(bg.layers[1].size, 'cover');
});

test('PF7-028 section fusion signals', function () {
  assert.equal(acc.whitespaceBands([
    { y: 0, height: 100 }, { y: 180, height: 100 }
  ]).length, 1);
  assert.equal(acc.backgroundDiscontinuity(
    { background: 'rgb(255,255,255)' },
    { background: 'rgb(0,0,0)' }).discontinuity, true);
  assert.equal(acc.repeatedSiblings([
    { type: 'card', bbox: { width: 300 } },
    { type: 'card', bbox: { width: 305 } },
    { type: 'card', bbox: { width: 298 } }
  ]).length, 1);
  var fused = acc.fusedScore(0.54, {
    whitespace_gap_px: 64,
    background_discontinuity: true });
  assert.equal(fused.score, 0.68);
  assert.equal(acc.fusedScore(null, {}).status,
    'not-detected');
});

test('PF7-029 interaction state graph', function () {
  var g = acc.interactionGraph([{ id: 'btn',
    base: { color: 'red', background: 'white' },
    states: { hover: { color: 'blue',
      background: 'white' },
      focus: { color: 'red', background: 'white' } } }]);
  assert.equal(g.summary.states_tested, 2);
  assert.equal(g.summary.states_changed, 1);
  assert.equal(g.edges[0].changes[0].property, 'color');
  var c = acc.componentStates([
    { kind: 'carousel', unique_slide_count: 5 },
    { kind: 'accordion' }]);
  assert.equal(c.counts.carousel, 1);
  assert.equal(c.counts.accordion, 1);
});

test('PF7-030 recalibration hooks', function () {
  assert.equal(acc.recalibrate([]).status, 'not-detected');
  var cal = acc.recalibrate([
    { predicted: 0.95, diff_percent: 0.5 },
    { predicted: 0.95, diff_percent: 6 }]);
  assert.equal(cal.status, 'measured');
  var adj = acc.applyRecalibration(0.95, cal);
  assert.equal(adj.adjusted, true);
  assert.ok(adj.score < 0.95);
  assert.equal(acc.applyRecalibration(0.95, null).adjusted,
    false);
});

test('PF7-032 region filter keeps intersecting only',
  function () {
    var bp = { pages: [{ sections: [
      { suggested_name: 'Hero',
        bbox: { x: 0, y: 0, width: 1000, height: 400 },
        root: { bbox: { x: 0, y: 0, width: 1000,
          height: 400 }, children: [
          { bbox: { x: 100, y: 50, width: 200,
            height: 100 }, children: [] },
          { bbox: { x: 800, y: 50, width: 100,
            height: 100 }, children: [] }] } },
      { suggested_name: 'Far',
        bbox: { x: 0, y: 2000, width: 1000, height: 400 },
        root: { bbox: { x: 0, y: 2000, width: 1000,
          height: 400 }, children: [] } }
    ] }] };
    var r = acc.regionFilter(bp,
      { x: 50, y: 0, width: 400, height: 400 });
    assert.equal(r.status, 'measured');
    assert.equal(r.sections_kept, 1);
    var sec = r.blueprint.pages[0].sections[0];
    assert.equal(sec.root.children.length, 1);
    assert.equal(sec.root.children[0].bbox.x, 50);
    assert.equal(sec.root.children[0].bbox.page_x, 100);
    assert.equal(acc.regionFilter(bp,
      { x: 0, y: 0, width: 4, height: 4 }).status,
      'not-detected');
    assert.match(acc.regionLines(r.blueprint)[0],
      /Region capture/);
  });

test('PF7-031/032 UI wiring present popup and pill',
  function () {
    var popupHtml = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.html'), 'utf8');
    var popupJs = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.js'), 'utf8');
    var pillJs = fs.readFileSync(path.join(ROOT,
      'extension', 'pill', 'pill.js'), 'utf8');
    assert.match(popupHtml, /btn-select-region/);
    assert.match(popupHtml, /section-prompts/);
    assert.match(popupJs, /renderSectionPrompts/);
    assert.match(pillJs, /Select Region/);
    assert.match(pillJs, /renderSectionPrompts/);
    assert.match(pillJs, /regionFilter/);
    var manifest = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'extension', 'manifest.json'),
      'utf8'));
    assert.deepEqual(manifest.permissions.sort(),
      ['activeTab', 'debugger', 'scripting', 'storage']);
  });

/*
 * PF7-049 (0.0.44): per-widget capability decide
 * engine, in-extension Diff Verify loop, replay
 * accuracy proof. Owner order 2026-12-13: implement
 * the three areas the other agent build was ahead
 * on, same way, into our extension. Breakpoint
 * knowledge retained in full.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
global.window = global;
for (const f of ['extension/knowledge/pack-knowledge.js',
  ...Array.from({ length: 15 }, (_, i) =>
    'extension/knowledge/pack-widgets-' + (i + 1) + '.js')]) {
  eval(fs.readFileSync(path.join(ROOT, f), 'utf8'));
}
const capability = require(
  '../extension/capability-engine.js');
const diff = require('../extension/diff-verify.js');

test('capability: per widget, not global', function () {
  /* Heading has native text-shadow, Price Table
   * does not. A global answer is wrong for one. */
  assert.equal(capability.decide(
    'text-shadow', '0 2px 4px rgba(0,0,0,.3)',
    'heading').outcome, 'native');
  const pt = capability.decide(
    'text-shadow', '0 2px 4px rgba(0,0,0,.3)',
    'price-table');
  assert.equal(pt.outcome, 'customCSS');
  assert.match(pt.css, /^selector/);
  assert.match(pt.placement, /Advanced > Custom CSS/);
  assert.equal(capability.decide(
    'object-fit', 'cover', 'image').outcome, 'native');
  assert.equal(capability.decide(
    'aspect-ratio', '16/9', 'video').outcome, 'native');
});

test('capability: compensate, multi-layer, refusals',
  function () {
    const gap = capability.decide('gap', '24px',
      'container');
    assert.equal(gap.outcome, 'compensate');
    assert.match(gap.compensation, /20px/);
    const mb = capability.decide('margin-bottom',
      '20px', 'heading');
    assert.equal(mb.outcome, 'compensate');
    assert.match(mb.compensation, /kit widget spacing/);
    const multi = capability.decide('box-shadow',
      '0 1px 2px #000, 0 8px 24px rgba(0,0,0,.2)',
      'heading');
    assert.equal(multi.outcome, 'customCSS');
    assert.match(multi.limitation, /multi-layer/);
    assert.equal(capability.decide('color', '#fff',
      'html').outcome, 'notDetected');
    assert.equal(capability.decide('color', '#fff',
      'atomic-heading').outcome, 'notDetected');
    assert.equal(capability.decide('color', '',
      'heading').outcome, 'notDetected');
    assert.equal(capability.decide('color', '#fff',
      'no-such-widget').outcome, 'notDetected');
    const clip = capability.decide('clip-path',
      'circle(50%)', 'image');
    assert.equal(clip.outcome, 'customCSS');
    assert.match(clip.limitation, /clip-path/);
  });

test('capability: CSS sanitised and selector ' +
  'validated against render structure', function () {
  assert.equal(capability.safeCssValue(
    'url(javascript:alert(1))'), null);
  assert.equal(capability.safeCssValue(
    'red; } body { display:none'), null);
  const bad = capability.decide('clip-path',
    'url(evil)', 'image');
  assert.equal(bad.outcome, 'notDetected');
  const widget = global.PF_PACK.widgets.image;
  assert.equal(capability.validateSelector(
    'selector .invented-class', widget).ok, false);
  const rw = capability.rewriteCss('object-fit',
    'cover', widget);
  assert.equal(rw, 'selector img { object-fit: cover; }');
});

test('capability: section lines name outcomes and ' +
  'retain breakpoints', function () {
  const brain = require('../extension/brain-upgrade.js');
  const section = { root: { tag: 'section',
    styles: {}, children: [
      { tag: 'h1', type: 'heading',
        styles: { color: '#ffffff',
          'text-shadow': '0 1px 2px #000, 0 4px 8px #000' },
        children: [] },
      { tag: 'img', type: 'image',
        styles: { 'object-fit': 'cover',
          'clip-path': 'inset(0 round 16px)' },
        children: [] }] } };
  const lines = capability.sectionLines(section,
    brain.mapWidget).join('\n');
  assert.match(lines, /CAPABILITY DECISIONS \(PF7-049/);
  assert.match(lines, /customCSS/);
  assert.match(lines, /tablet 1024, mobile 767/);
  assert.match(lines, /880, 1200, 1366 and 2400/);
});

function frame(w, h, painter) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const c = painter(x, y);
      data[i] = c[0]; data[i + 1] = c[1];
      data[i + 2] = c[2]; data[i + 3] = 255;
    }
  }
  return data;
}

test('diff verify: identical passes, wrong region ' +
  'fails local gate, shift detected', function () {
  const w = 200, h = 160;
  const a = frame(w, h, (x, y) =>
    y < 80 ? [16, 24, 40] : [242, 244, 247]);
  const same = diff.comparePixels(a, a, w, h, {});
  assert.equal(same.verdict, 'PASS');
  assert.equal(same.pixelDiffPercent, 0);
  assert.equal(same.ssim, 1);
  /* One quadrant recoloured: average stays modest,
   * local region gate must fail it. */
  const b = frame(w, h, (x, y) =>
    (x >= 100 && y >= 80) ? [247, 144, 9]
      : (y < 80 ? [16, 24, 40] : [242, 244, 247]));
  const wrong = diff.comparePixels(a, b, w, h,
    { sections: [{ name: 'cards', y: 80, height: 80 }] });
  assert.equal(wrong.verdict, 'FAIL');
  assert.equal(wrong.localGateFailed, true);
  const prompt = diff.deltaPrompt(wrong, '1440px');
  assert.match(prompt, /DELTA FIX PROMPT/);
  assert.match(prompt, /cards/);
  assert.match(prompt, /tablet 1024, mobile 767/);
  /* Uniform 6px vertical offset of a band. */
  const c = frame(w, h, (x, y) =>
    (y >= 46 && y < 86) ? [247, 144, 9]
      : [255, 255, 255]);
  const d = frame(w, h, (x, y) =>
    (y >= 40 && y < 80) ? [247, 144, 9]
      : [255, 255, 255]);
  const shifted = diff.comparePixels(d, c, w, h, {});
  assert.ok(shifted.maxShiftPx > 2,
    'shift ' + shifted.maxShiftPx);
  assert.equal(shifted.verdict, 'FAIL');
  assert.ok(shifted.heatmap.length === w * h * 4);
});

test('replay fixture: spec covers 1440/1024/390 ' +
  'with breakpoint geometry', function () {
  const spec = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'tests/fixtures/replay-spec.json'), 'utf8'));
  assert.deepEqual(Object.keys(spec.widths).sort(),
    ['1024', '1440', '390']);
  for (const w of Object.keys(spec.widths)) {
    const els = spec.widths[w].elements;
    assert.ok(els.length >= 13);
    els.forEach(function (e) {
      assert.ok(e.x + e.width <= +w,
        e.name + ' inside ' + w);
    });
  }
  const tool = fs.readFileSync(path.join(ROOT,
    'tools/replay-accuracy.js'), 'utf8');
  assert.match(tool, /measurement fidelity/);
  assert.match(tool, /tablet 1024, mobile 767/);
  const original = fs.readFileSync(path.join(ROOT,
    'tests/fixtures/replay-original.html'), 'utf8');
  assert.match(original, /max-width: 1024px/);
  assert.match(original, /max-width: 767px/);
});

test('wiring: popup, pill, prompt stack, version',
  function () {
    const popup = fs.readFileSync(path.join(ROOT,
      'extension/popup.html'), 'utf8');
    assert.ok(popup.indexOf('capability-engine.js') <
      popup.indexOf('prompt-generator.js'));
    assert.ok(popup.indexOf('diff-verify.js') <
      popup.indexOf('prompt-generator.js'));
    assert.match(popup, /btn-verify/);
    assert.match(popup, /tablet 1024, mobile 767/);
    const pill = fs.readFileSync(path.join(ROOT,
      'extension/pill/pill.js'), 'utf8');
    assert.match(pill, /Diff Verify/);
    assert.match(pill, /PixelForgeDiffVerify/);
    const sw = fs.readFileSync(path.join(ROOT,
      'extension/background/service-worker.js'), 'utf8');
    assert.match(sw, /'capability-engine\.js'/);
    assert.match(sw, /'diff-verify\.js'/);
    const manifest = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'extension/manifest.json'),
      'utf8'));
    assert.equal(manifest.version, '0.0.44');
    assert.equal(manifest.version_name, '0.0.44');
    assert.deepEqual(manifest.permissions,
      ['activeTab', 'scripting', 'storage', 'debugger']);
  });

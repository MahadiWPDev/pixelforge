/*
 * PixelForge replay accuracy proof (PF7-049).
 *
 * Rebuilds the fixture page from scan/spec data only
 * (tests/fixtures/replay-spec.json: measured boxes,
 * colours, type per breakpoint width), renders the
 * original fixture and the spec rebuild in headless
 * Chromium at 1440 / 1024 / 390, and diffs the
 * screenshots with the extension Diff Verify module.
 *
 * This proves measurement fidelity: the captured
 * numbers are sufficient to reproduce the layout.
 * It does not prove real Elementor renders
 * identically; that needs a WordPress + Elementor
 * harness and the in-extension Diff Verify loop on
 * the rebuilt site, per device (tablet 1024, mobile
 * 767). Stated plainly, never glossed over.
 *
 * Usage: node tools/replay-accuracy.js
 * Chrome binary: PF_CHROME env, else the Playwright
 * Chromium cache, else google-chrome on PATH.
 * PNG decoding uses python3 + PIL when available.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const diff = require('../extension/diff-verify.js');

const ROOT = path.join(__dirname, '..');
const spec = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests/fixtures/replay-spec.json'),
  'utf8'));

function esc(s) {
  return String(s).replace(/&/g, '&amp;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function rebuildHtml(widthData) {
  const parts = ['<!DOCTYPE html><html><head>' +
    '<meta charset="utf-8"><style>' +
    '*{box-sizing:border-box}' +
    'body{margin:0;font-family:Arial,Helvetica,' +
    'sans-serif;background:#ffffff;position:relative}' +
    '.el{position:absolute;overflow:hidden}' +
    '</style></head><body>'];
  widthData.elements.forEach(function (e) {
    let style = 'left:' + e.x + 'px;top:' + e.y +
      'px;width:' + e.width + 'px;height:' + e.height +
      'px;border-radius:' + (e.radius || 0) + 'px;' +
      'text-align:' + (e.align || 'left') + ';';
    if (e.background) style += 'background:' + e.background + ';';
    if (e.color) style += 'color:' + e.color + ';';
    if (e.fontSize) style += 'font-size:' + e.fontSize + 'px;';
    if (e.fontWeight) style += 'font-weight:' + e.fontWeight + ';';
    if (e.lineHeight) style += 'line-height:' + e.lineHeight + 'px;';
    parts.push('<div class="el" style="' + style + '">' +
      (e.text ? esc(e.text) : '') + '</div>');
  });
  parts.push('</body></html>');
  return parts.join('');
}

function findChrome() {
  if (process.env.PF_CHROME) return process.env.PF_CHROME;
  const cache = path.join(os.homedir(),
    '.cache/ms-playwright');
  try {
    const dirs = fs.readdirSync(cache)
      .filter(d => d.startsWith('chromium-')).sort();
    for (const d of dirs.reverse()) {
      const bin = path.join(cache, d,
        'chrome-linux64/chrome');
      if (fs.existsSync(bin)) return bin;
    }
  } catch (e) { /* fall through */ }
  return 'google-chrome';
}

function screenshot(chrome, htmlPath, outPng, w, h) {
  execFileSync(chrome, ['--headless=new',
    '--disable-gpu', '--no-sandbox',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--window-size=' + w + ',' + h,
    '--screenshot=' + outPng,
    'file://' + htmlPath],
    { stdio: 'pipe', timeout: 60000 });
}

function pngPixels(pngPath) {
  const raw = execFileSync('python3', ['-c',
    'import sys;from PIL import Image;' +
    'im=Image.open(sys.argv[1]).convert("RGBA");' +
    'sys.stdout.write("%d %d\\n"%(im.width,im.height));' +
    'sys.stdout.flush();' +
    'sys.stdout.buffer.write(im.tobytes())',
    pngPath], { maxBuffer: 64 * 1024 * 1024 });
  const nl = raw.indexOf(10);
  const dims = raw.slice(0, nl).toString().split(' ');
  return { width: +dims[0], height: +dims[1],
    data: new Uint8ClampedArray(raw.slice(nl + 1)) };
}

function main() {
  const chrome = findChrome();
  const tmp = fs.mkdtempSync(
    path.join(os.tmpdir(), 'pf-replay-'));
  const original = path.join(ROOT,
    'tests/fixtures/replay-original.html');
  const results = [];
  Object.keys(spec.widths).forEach(function (wKey) {
    const w = +wKey;
    const data = spec.widths[wKey];
    const rebuildPath = path.join(tmp,
      'rebuild-' + w + '.html');
    fs.writeFileSync(rebuildPath, rebuildHtml(data));
    const origPng = path.join(tmp, 'orig-' + w + '.png');
    const rebPng = path.join(tmp, 'reb-' + w + '.png');
    screenshot(chrome, original, origPng, w, data.height);
    screenshot(chrome, rebuildPath, rebPng, w, data.height);
    const a = pngPixels(origPng);
    const b = pngPixels(rebPng);
    const height = Math.min(a.height, b.height,
      data.height);
    const sections = data.elements
      .filter(e => e.name === 'hero' ||
        e.name.startsWith('card-') &&
        !e.name.includes('title') &&
        !e.name.includes('body'))
      .map(e => ({ name: e.name, y: e.y,
        height: e.height }));
    const r = diff.comparePixels(a.data, b.data,
      w, height, { sections: sections });
    results.push({ width: w, height: height,
      pixelDiffPercent: r.pixelDiffPercent,
      ssim: r.ssim, maxShiftPx: r.maxShiftPx,
      worstRegionPercent: r.worstRegions[0]
        ? r.worstRegions[0].pixelDiffPercent : 0,
      verdict: r.verdict });
    console.log(w + 'px: pixel diff ' +
      r.pixelDiffPercent + '%, SSIM ' + r.ssim +
      ', max shift ' + r.maxShiftPx + 'px, worst ' +
      'region ' + results[results.length - 1]
        .worstRegionPercent + '%, ' + r.verdict);
  });
  console.log(JSON.stringify(results, null, 2));
  console.log('Proves measurement fidelity from ' +
    'spec data only. Does not prove real Elementor ' +
    'renders identically; verify on the rebuilt ' +
    'site per device (tablet 1024, mobile 767) ' +
    'with Diff Verify.');
}

if (require.main === module) main();
module.exports = { rebuildHtml: rebuildHtml, spec: spec };

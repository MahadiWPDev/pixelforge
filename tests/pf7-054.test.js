const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
function read(p){return fs.readFileSync(path.join(ROOT,p),'utf8');}

test('PF7-054 UI: Copy Prompt classic, Copy Atomic in Report place, no Report/Classic buttons', () => {
  const html = read('extension/popup.html');
  assert.match(html, /id="btn-copy"[^>]*>Copy Prompt</);
  assert.ok(html.indexOf('btn-copy-atomic') > html.indexOf('btn-copy"'));
  assert.ok(html.indexOf('btn-copy-atomic') < html.indexOf('btn-optimize'));
  assert.doesNotMatch(html, /btn-report|Copy Classic|Download Classic|Download Atomic|>Report</);
  assert.match(html, /id="btn-download-md"/);
  const popup = read('extension/popup.js');
  const pill = read('extension/pill/pill.js');
  for (const src of [popup, pill]) {
    assert.doesNotMatch(src, /Copy Classic Prompt|Download Classic|Download Atomic|onCopyReport|onModelPrompt/);
    assert.match(src, /Copy Atomic Prompt/);
    assert.match(src, /Optimizing Atomic\.\.\./);
    assert.match(src, /optimized: true|opts\.optimized = true/);
    assert.match(src, /lastPromptViews\.classic|lastPromptViews &&\s*\n?\s*lastPromptViews\.classic/);
  }
  assert.match(pill, /buttons\.copyAtomic = makeButton/);
  assert.ok(pill.indexOf('appendChild(buttons.copyAtomic)') >
    pill.indexOf('appendChild(buttons.copy)'));
});

test('PF7-054 version 0.0.50', () => {
  const m = JSON.parse(read('extension/manifest.json'));
  assert.equal(m.version, '0.0.50');
  assert.equal(m.version_name, '0.0.50');
});

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const extDir = path.join(__dirname, '..', 'extension');
const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));

test('manifest has no default_locale without a _locales subtree', () => {
  if (manifest.default_locale) {
    const messages = path.join(extDir, '_locales', manifest.default_locale, 'messages.json');
    assert.ok(fs.existsSync(messages), 'default_locale set but ' + messages + ' missing; Chrome refuses to load');
  }
});

test('manifest referenced files exist', () => {
  const refs = [
    manifest.action && manifest.action.default_popup,
    manifest.background && manifest.background.service_worker,
    ...Object.values(manifest.icons || {}),
    ...Object.values((manifest.action && manifest.action.default_icon) || {})
  ].filter(Boolean);
  for (const ref of refs) {
    assert.ok(fs.existsSync(path.join(extDir, ref)), 'missing manifest-referenced file: ' + ref);
  }
});

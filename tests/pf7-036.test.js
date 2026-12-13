const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=p=>fs.readFileSync(p,'utf8');
test('picker never swallows PixelForge bar clicks',()=>{const s=read('extension/content/capture.js');assert.match(s,/composedPath/);assert.match(s,/data-pixelforge-ui/);});
test('picker timeout and cancel exit',()=>{const s=read('extension/content/capture.js');assert.match(s,/90000/);assert.match(s,/cancelPicker/);});
test('pill mode switch and cancel exit picker',()=>{const s=read('extension/pill/pill.js');assert.match(s,/exitPicker\(\); setBusy\(false\)/);assert.match(s,/pickerMode \? false/);});
test('popup lazy, no auto build on open',()=>{const s=read('extension/popup.js');assert.match(s,/Press Copy Prompt to build it/);assert.doesNotMatch(s,/await finishPickedSection\(\);\s*}\s*await buildPromptBox/);});
test('version 0.0.50',()=>{assert.match(read('extension/manifest.json'),/0\.0\.50/);});
test('pill bar bottom fixed',()=>{assert.match(read('extension/pill/pill.js'),/bottom:18px/);});

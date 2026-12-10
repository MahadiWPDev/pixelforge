'use strict';
/* Phase 5 Group M: validation and close-out. Protocol Steps
 * 65-70 cover Asset Library behaviour; close-out verdicts cite
 * evidence and stay LV honest; M3 owner execution stays
 * unticked pending-owner. Fabricated/local evidence only. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..', '..');
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

test('M2 protocol Steps 65-70 cover Phase 5 behaviour', function () {
  var protocol = read('docs/chrome-validation-protocol.md');
  var steps = protocol.match(/^### Step (\d+):/gm) || [];
  /* Phase 6 L2 appended Steps 71-76 (Phase 6 decision D8),
   * so the combined count is now 76. */
  assert.equal(steps.length, 76, 'combined protocol step count');
  for (var n = 65; n <= 70; n++) {
    var start = protocol.indexOf('### Step ' + n + ':');
    assert.ok(start !== -1, 'Step ' + n + ' exists');
    var next = protocol.indexOf('### Step ', start + 1);
    var end = next === -1
      ? protocol.indexOf('## How to report a failure', start)
      : next;
    var body = protocol.slice(start, end);
    assert.ok(body.includes('Expected:'),
      'Step ' + n + ' has Expected result');
    assert.ok(body.includes('Evidence to note:'),
      'Step ' + n + ' has Evidence to note');
  }
  assert.ok(protocol.indexOf('### Step 65:') >
    protocol.indexOf('### Step 64:'),
    'Phase 5 steps follow Phase 4 steps');
});

test('M4/M5 close-out verdicts, gap statuses, M3 pending-owner',
  function () {
    var todo = read('docs/phase-5-todo.md');
    var ticked = (todo.match(/^### \[x\]/gm) || []).length;
    var unticked = todo.match(/^### \[ \] .*/gm) || [];
    assert.equal(ticked, 43, '43 of 44 items ticked');
    assert.equal(unticked.length, 1, 'one unticked item');
    assert.ok(unticked[0].includes('M3. Owner Chrome execution'),
      'sole unticked item is M3');
    var closeout = read('docs/phase-5-closeout.md');
    assert.ok(closeout.includes('pending-owner'));
    assert.ok(closeout.includes('LV only, not Chrome-verified'));
    assert.ok(closeout.includes(
      'Phase 5 is CV until that session is run'),
      'close-out claims no CV');
    ['Download status is accurate',
     'Original URLs and usage locations are preserved: met on',
     'Every asset in the guide has a manifest entry: met on',
     'G3', 'Phase 6 handoff'].forEach(function (needle) {
      assert.ok(closeout.includes(needle),
        'close-out covers: ' + needle);
    });
    var status = read('docs/validation-status.md');
    /* Phase 6 supersedes the protocol count: 76-step. */
    assert.ok(status.includes('76-step'));
    assert.ok(status.includes('nothing Phase 5 is CV') ||
      status.includes('Nothing Phase 5 is CV'));
  });

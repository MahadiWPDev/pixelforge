'use strict';
/* PF7-019 auto-merge (owner order: permanent solution for
 * over-segmentation). 21-fragment MTS-shaped fixture must
 * collapse to 12 by rule, owner only undoes exceptions.
 * Stored per-origin corrections reapply on rescan. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var sectionMap = require(path.join(ROOT, 'extension',
  'section-map.js'));

function sec(name, score, opts) {
  opts = opts || {};
  var weights = [];
  if (opts.bgTransition) {
    weights.push({ signal: 'background-transition',
      weight: 0.26, detail: 'background changes' });
  }
  if (opts.heading) {
    weights.push({ signal: 'heading-change',
      weight: 0.08, detail: 'led by its own heading' });
  }
  return {
    id: 's-' + name.replace(/\W+/g, '-').toLowerCase(),
    suggested_name: opts.unnamed ? null : name,
    name: opts.unnamed ? null : name,
    type: 'section', confidence: score,
    boundary: { score: score, candidate: score < 0.6,
      kind: opts.heading ? 'heading-led' : 'generic',
      review_status: score < 0.6 ? 'need-review'
        : 'high-confidence',
      evidence_weights: weights, basis: [] },
    bbox: { x: 0, y: 0, width: 1400, height: 300 },
    component_count: 5,
    root: { id: 'root-' + name.replace(/\W+/g, '-')
        .toLowerCase(),
      bbox: { x: 0, y: 0, width: 1400, height: 300 },
      styles: { 'background-color':
        opts.bg || 'rgb(255, 255, 255)' },
      children: [], child_ids: [] }
  };
}

function fixture21() {
  var W = 'rgb(255, 255, 255)';
  var sections = [
    sec('Section 1 (unnamed)', 0.08, { unnamed: true }),
    sec('Hero section', 0.50, {}),
    sec('Logo strip', 0.72, { bgTransition: true,
      bg: 'rgb(248, 248, 248)' }),
    sec('Video carousel', 0.72, { bgTransition: true }),
    sec('Hero section', 0.54, {}),
    sec('Card group section', 0.80,
      { bgTransition: true, bg: 'rgb(248, 248, 248)' }),
    sec('What our customers say', 0.54,
      { heading: true }),
    sec('Card group section', 0.46, {}),
    sec('Verified Google Review', 0.32, {}),
    sec('Why is MTS Moving different?', 0.62,
      { heading: true, bgTransition: true,
        bg: 'rgb(248, 248, 248)' }),
    sec('Long-distance moving explained', 0.54,
      { heading: true }),
    sec('Card group section', 0.46, {}),
    sec('The MTS Journey', 0.32, { heading: true,
      bgTransition: true, bg: 'rgb(248, 248, 248)' }),
    sec('#1 Rated Long Distance Movers', 0.62,
      { bg: 'rgb(248, 248, 248)' }),
    sec('Our Services', 0.62, { heading: true,
      bgTransition: true }),
    sec('Frequently Asked Questions', 0.62,
      { heading: true, bgTransition: true,
        bg: 'rgb(248, 248, 248)' }),
    sec('Section 19 (unnamed)', 0.28, { unnamed: true,
      bg: 'rgb(248, 248, 248)' }),
    sec('The Expert Guide', 0.40, { heading: true,
      bgTransition: true }),
    sec('Service Areas', 0.32, { heading: true,
      bgTransition: true, bg: 'rgb(248, 248, 248)' }),
    sec('Card group section', 0.20,
      { bg: 'rgb(248, 248, 248)' }),
    sec('Notifications alt+T', 0.34,
      { bg: 'rgb(248, 248, 248)' })
  ];
  sections.forEach(function (s, i) {
    s.bbox.y = i * 300;
    s.root.bbox.y = i * 300;
  });
  return {
    schema_version: '1.0',
    source: { url: 'https://mtsmoving.com/' },
    header: null, footer: null,
    pages: [{ sections: sections }]
  };
}

test('21 fragments auto-merge to 12 by rule', function () {
  var bp = fixture21();
  var plan = sectionMap.autoMergePlan(bp);
  assert.equal(plan.detected_count, 21);
  assert.equal(plan.auto_count, 8);
  assert.equal(plan.result_count, 12);
  assert.deepEqual(plan.merge_indexes,
    [1, 4, 7, 8, 11, 13, 16, 19]);
  assert.ok(plan.reasons[7].includes(
    'heading-content binding'));
  assert.deepEqual(plan.excluded_indexes, [20]);
  assert.ok(/never merged/.test(plan.excluded_reasons[20]));
  assert.ok(plan.reasons[16].length > 0);
  var locked = sectionMap.applyAutoMerge(bp);
  assert.equal(locked.pages[0].sections.length, 12,
    '8 merged + notifications overlay excluded');
  assert.equal(locked.section_map.auto_merged_count, 8);
  assert.ok(locked.section_map.merges.every(
    function (m) { return m.auto && m.reason; }));
  assert.equal(bp.pages[0].sections.length, 21,
    'original untouched, undo exact');
});

test('background transition protects a candidate band',
  function () {
    var bp = fixture21();
    /* Logo strip is strong with a separator: kept. */
    var plan = sectionMap.autoMergePlan(bp);
    assert.ok(plan.merge_indexes.indexOf(2) === -1);
    assert.ok(plan.merge_indexes.indexOf(5) === -1,
      'strong card group with separator kept');
  });

test('stored per-origin pattern reapplies on rescan',
  function () {
    var bp = fixture21();
    var plan = sectionMap.autoMergePlan(bp);
    /* Owner undoes the Verified Google Review merge and
     * additionally merges Logo strip by hand. */
    var selection = plan.merge_indexes.filter(
      function (i) { return i !== 8; }).concat([2]);
    var pattern = sectionMap.patternFromSelection(bp,
      selection, plan.merge_indexes);
    assert.equal(pattern.origin, 'https://mtsmoving.com');
    assert.ok(pattern.kept.includes(
      'Verified Google Review'));
    assert.ok(pattern.merges.some(function (m) {
      return m.merged_name === 'Logo strip';
    }));
    var rescan = sectionMap.autoMergePlan(fixture21(),
      pattern);
    assert.ok(rescan.merge_indexes.indexOf(8) === -1,
      'owner-kept section stays unmerged');
    assert.ok(rescan.merge_indexes.indexOf(2) !== -1,
      'owner merge reapplies');
    assert.ok(rescan.reasons[2].includes(
      'stored owner correction'));
    assert.equal(sectionMap.patternKey(pattern.origin),
      'pf_section_map_https://mtsmoving.com');
  });

test('report states auto-merged count and reasons',
  function () {
    var report = require(path.join(ROOT, 'extension',
      'scan-report.js'));
    var bp = fixture21();
    var plan = sectionMap.autoMergePlan(bp);
    var locked = sectionMap.applySectionMap(bp,
      plan.merge_indexes, { auto_reasons: plan.reasons });
    var text = report.buildReport(locked, {});
    assert.ok(text.includes('8 auto-merged by rule'));
    assert.ok(text.includes('AUTO-MERGED:'));
    assert.ok(text.includes('heading-content binding'));
  });

test('auto-merge wired in popup, pill and worker',
  function () {
    var popup = fs.readFileSync(path.join(ROOT,
      'extension', 'popup.js'), 'utf8');
    assert.ok(popup.includes('autoMergePlan'));
    assert.ok(popup.includes('loadStoredMapPattern'));
    assert.ok(popup.includes('saveStoredMapPattern'));
    assert.ok(popup.includes('chrome.storage.local'));
    var pill = fs.readFileSync(path.join(ROOT,
      'extension', 'pill', 'pill.js'), 'utf8');
    assert.ok(pill.includes('autoMergePlan'));
    assert.ok(pill.includes(
      'PF_GET_SECTION_MAP_PATTERN'));
    assert.ok(pill.includes(
      'PF_SAVE_SECTION_MAP_PATTERN'));
    var sw = fs.readFileSync(path.join(ROOT, 'extension',
      'background', 'service-worker.js'), 'utf8');
    assert.ok(sw.includes('PF_GET_SECTION_MAP_PATTERN'));
    assert.ok(sw.includes('pf_section_map_'));
  });

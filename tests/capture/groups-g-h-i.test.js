'use strict';
/* Phase 1 Groups G (authored CSS capture), H (box model and geometry)
 * and I (parent/child layout reasoning). LV only: fabricated pages via
 * the DOM stub and fake CDP payloads; nothing here is Chrome-verified.
 * Real CDP payload shapes, layout and debugger behaviour stay pending
 * the Group T protocol. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var stub = require('./dom-stub');
var h = stub.h;
var buildFabricatedPage = require('./fabricated-page').buildFabricatedPage;
var loadCapture = require('./load-capture').loadCapture;
var validate = require('./schema-validator').validate;

var ROOT = path.join(__dirname, '..', '..');
var schema = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'schemas', 'blueprint.schema.json'), 'utf8'));

function pageWith(bodyChildren, opts) {
  opts = opts || {};
  var doc = stub.makeDocument(bodyChildren, {
    title: opts.title || 'G/H/I Fixture',
    scrollHeight: opts.scrollHeight || 1600
  });
  var win = stub.makeWindow(doc, {
    url: 'http://localhost:8931/ghi.html',
    innerWidth: opts.innerWidth || 1280,
    innerHeight: 800,
    devicePixelRatio: opts.devicePixelRatio || 1
  });
  return { document: doc, window: win };
}

async function capturePage(bodyChildren, opts) {
  return loadCapture(pageWith(bodyChildren, opts)).capture.run('capture');
}

function allSections(bp) {
  var out = [];
  if (bp.header) out.push(bp.header);
  bp.pages[0].sections.forEach(function (s) { out.push(s); });
  if (bp.footer) out.push(bp.footer);
  return out;
}
function allComponents(bp) {
  var out = [];
  allSections(bp).forEach(function (section) {
    (function walk(comp) {
      out.push(comp);
      comp.children.forEach(walk);
    })(section.root);
  });
  return out;
}
function byClass(bp, cls) {
  return allComponents(bp).filter(function (c) {
    return c.class_names.indexOf(cls) !== -1;
  })[0];
}
function sides(prefix, top, right, bottom, left) {
  var out = {};
  out[prefix + '-top'] = top + 'px';
  out[prefix + '-right'] = right + 'px';
  out[prefix + '-bottom'] = bottom + 'px';
  out[prefix + '-left'] = left + 'px';
  return out;
}

/* Fake CDP harness: handler(method, params) returns a result object,
 * or { __error: 'message' } to fail the command like chrome.runtime
 * .lastError does. Records every call for cleanup assertions. */
function installFakeCdp(handler) {
  var calls = [];
  global.chrome = {
    runtime: { lastError: null },
    debugger: {
      attach: function (target, version, cb) {
        calls.push({ method: 'attach' });
        var result = handler('attach', {});
        if (result && result.__error) {
          global.chrome.runtime.lastError = { message: result.__error };
          cb();
          global.chrome.runtime.lastError = null;
        } else cb();
      },
      detach: function (target, cb) {
        calls.push({ method: 'detach' });
        cb();
      },
      sendCommand: function (target, method, params, cb) {
        calls.push({ method: method, params: params || {} });
        var result = handler(method, params || {});
        if (result && result.__error) {
          global.chrome.runtime.lastError = { message: result.__error };
          cb();
          global.chrome.runtime.lastError = null;
        } else cb(result || {});
      }
    }
  };
  delete require.cache[require.resolve(path.join(ROOT, 'extension', 'hifi.js'))];
  var hifi = require(path.join(ROOT, 'extension', 'hifi.js'));
  return {
    hifi: hifi,
    calls: calls,
    restore: function () { delete global.chrome; }
  };
}

function runInPageFor(entries, state) {
  return function (tabId, mode) {
    if (mode === 'hifi-tag') return Promise.resolve(entries);
    if (mode === 'hifi-untag') {
      if (state) state.untagged = true;
      return Promise.resolve({ removed: entries.length });
    }
    return Promise.resolve({});
  };
}

function ruleMatch(selector, declarations, extra) {
  extra = extra || {};
  var rule = {
    selectorList: {
      text: selector,
      selectors: [{ text: selector }]
    },
    origin: extra.origin || 'regular',
    style: {
      cssProperties: Object.keys(declarations).map(function (name) {
        var entry = { name: name, value: declarations[name] };
        if (extra.important && extra.important.indexOf(name) !== -1) {
          entry.important = true;
        }
        return entry;
      })
    }
  };
  if (extra.media) {
    rule.media = extra.media.map(function (text) {
      return { text: text, source: 'mediaRule' };
    });
  }
  if (extra.supports) rule.supports = extra.supports;
  if (extra.layers) rule.layers = extra.layers;
  return { rule: rule, matchingSelectors: [0] };
}

/* ---------------- G1/G4: media, origin, units, conflicts ---------------- */

test('G1/G4 matched rules keep media context, origin, exact units, cascade order and conflict winners', async function () {
  var bp = await loadCapture(buildFabricatedPage()).capture.run('capture');
  var heroTitle = bp.pages[0].sections[0].root.children[0];
  var entries = [{ id: heroTitle.id, tag: 'h1', depth: 1 }];
  var fake = installFakeCdp(function (method) {
    if (method === 'DOM.getDocument') return { root: { nodeId: 1 } };
    if (method === 'DOM.querySelector') return { nodeId: 2 };
    if (method === 'CSS.getMatchedStylesForNode') {
      return {
        matchedCSSRules: [
          ruleMatch('h1', { 'font-size': '2em' }, { origin: 'user-agent' }),
          ruleMatch('.title', {
            'font-size': 'clamp(2rem, 5vw, 3rem)',
            color: 'rgb(255, 0, 0)',
            padding: '10px 20px',
            'letter-spacing': '2px'
          }, { media: ['(max-width: 768px)'] }),
          ruleMatch('#main .title', { 'font-size': '48px' }),
          ruleMatch('.title', {
            color: 'rgb(0, 0, 255)',
            'padding-top': '4px'
          }),
          ruleMatch(':is(.title, .heading)', { 'letter-spacing': '1px' })
        ],
        inlineStyle: {
          cssProperties: [{ name: 'color', value: 'rgb(0, 128, 0)' }]
        },
        pseudoElements: []
      };
    }
    if (method === 'CSS.getComputedStyleForNode') return { computedStyle: [] };
    if (method === 'Runtime.evaluate') return { result: { value: '{}' } };
    return {};
  });
  try {
    var stats = await fake.hifi.capture(1, bp, runInPageFor(entries));
    assert.equal(stats.authored, 1);
  } finally {
    fake.restore();
  }
  var rules = heroTitle.hifi.matched_rules;
  assert.equal(rules.length, 5);
  assert.deepEqual(rules.map(function (r) { return r.cascade_index; }),
    [0, 1, 2, 3, 4], 'cascade order preserved');
  assert.equal(rules[0].origin, 'user-agent');
  assert.deepEqual(rules[0].media_queries, [], 'no media query is explicit');
  assert.equal(rules[1].origin, 'author');
  assert.deepEqual(rules[1].media_queries, ['(max-width: 768px)'],
    'media context attached to the right rule');
  assert.equal(rules[1].declarations['font-size'],
    'clamp(2rem, 5vw, 3rem)', 'exact authored units preserved');
  assert.equal(heroTitle.hifi.inline_style.origin, 'inline');
  assert.equal(heroTitle.evidence.authored_styles, 'Source');

  var conflicts = {};
  heroTitle.hifi.conflicts.forEach(function (c) { conflicts[c.property] = c; });
  /* Specificity: #main .title beats .title and the UA rule. */
  assert.equal(conflicts['font-size'].determinable, true);
  assert.equal(
    conflicts['font-size'].declarations[conflicts['font-size'].winner_index].value,
    '48px');
  assert.equal(conflicts['font-size'].evidence, 'Inferred');
  /* Inline normal beats author normal for color. */
  assert.equal(conflicts.color.determinable, true);
  assert.equal(
    conflicts.color.declarations[conflicts.color.winner_index].origin,
    'inline');
  /* Functional pseudo-class specificity is not guessed. */
  assert.equal(conflicts['letter-spacing'].determinable, false);
  assert.equal(conflicts['letter-spacing'].winner_index, null);
  assert.deepEqual(
    conflicts['letter-spacing'].declarations.map(function (d) { return d.value; }),
    ['2px', '1px'], 'both values preserved');
  /* Shorthand against longhand stays an Inferred conflict. */
  assert.equal(conflicts.padding.determinable, false);
  assert.deepEqual(conflicts.padding.related_properties, ['padding-top']);
  assert.deepEqual(validate(schema, bp), []);
});

test('G4 specificity counter refuses functional pseudo-classes and lists', function () {
  var fake = installFakeCdp(function () { return {}; });
  try {
    assert.deepEqual(fake.hifi.specificityOf('#main .title'), [1, 1, 0]);
    assert.deepEqual(fake.hifi.specificityOf('section.hero > h1'), [0, 1, 2]);
    assert.equal(fake.hifi.specificityOf(':is(.a, .b)'), null);
    assert.equal(fake.hifi.specificityOf('.a, .b'), null);
  } finally {
    fake.restore();
  }
});

/* ---------------- G2: inline style in base capture ---------------- */

test('G2 inline style captured in base capture, design only, section 27 checked', async function () {
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 400 } }, [
      h('div', {
        attrs: {
          'class': 'styled',
          style: 'width: 50%; margin-top: clamp(1rem, 2vw, 2rem); ' +
            '--brand-token: abc123; content: "hi"; ' +
            'background-image: url(/img/hero.jpg?token=secret123); ' +
            'color: rgb(255, 0, 0) !important; color: rgb(0, 0, 255)'
        },
        rect: { width: 640, height: 100 }
      }),
      h('p', { text: 'Plain', rect: { top: 120, width: 300, height: 24 } }),
      h('div', {
        attrs: { 'class': 'filtered-only', style: '--config: xyz; content: "x"' },
        rect: { top: 160, width: 300, height: 40 }
      })
    ])
  ]);
  var styled = byClass(bp, 'styled');
  assert.equal(styled.inline_style.declarations.width, '50%');
  assert.equal(styled.inline_style.declarations['margin-top'],
    'clamp(1rem, 2vw, 2rem)', 'exact authored units preserved');
  assert.equal(styled.inline_style.declarations.color, 'rgb(255, 0, 0)',
    'important beats the later normal declaration');
  assert.deepEqual(styled.inline_style.important, ['color']);
  assert.ok(styled.inline_style.filtered_count >= 2,
    'custom property and content filtered');
  assert.equal(styled.inline_style.redacted_count, 1,
    'token-bearing url dropped and counted');
  assert.equal(styled.evidence.inline_style, 'Source');
  assert.ok(!JSON.stringify(bp).includes('secret123'),
    'secret value never reaches the Blueprint');
  assert.ok(!JSON.stringify(bp).includes('abc123'));
  var plain = allComponents(bp).filter(function (c) { return c.tag === 'p'; })[0];
  assert.ok(!('inline_style' in plain),
    'no inline style records none, not an empty guess');
  var filteredOnly = byClass(bp, 'filtered-only');
  assert.deepEqual(filteredOnly.inline_style.declarations, {});
  assert.ok(filteredOnly.inline_style.filtered_count >= 2);
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- G3: coverage policy and truncation flags ---------------- */

test('G3 coverage caps truncate with per-component flags and aggregate counts', async function () {
  var kids = [];
  for (var i = 0; i < 130; i++) {
    kids.push(h('h2', {
      text: 'Heading ' + i,
      rect: { top: i * 30, width: 400, height: 24 }
    }));
  }
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 4000 } }, kids)
  ]);
  var entries = allComponents(bp).map(function (comp) {
    return { id: comp.id, tag: comp.tag, depth: comp.depth };
  });
  var matchedCalls = 0;
  var fake = installFakeCdp(function (method) {
    if (method === 'DOM.getDocument') return { root: { nodeId: 1 } };
    if (method === 'DOM.querySelector') return { nodeId: 2 };
    if (method === 'CSS.getMatchedStylesForNode') {
      matchedCalls++;
      if (matchedCalls === 1) {
        /* First node: 15 rules, first rule with 30 declarations. */
        var manyDecls = {};
        for (var d = 0; d < 30; d++) manyDecls['padding-' + d] = d + 'px';
        var rules = [ruleMatch('.big', manyDecls)];
        for (var r = 0; r < 14; r++) {
          rules.push(ruleMatch('.r' + r, { color: 'rgb(' + r + ', 0, 0)' }));
        }
        return { matchedCSSRules: rules, pseudoElements: [] };
      }
      return {
        matchedCSSRules: [ruleMatch('h2', { color: 'rgb(1, 2, 3)' })],
        pseudoElements: []
      };
    }
    if (method === 'CSS.getComputedStyleForNode') return { computedStyle: [] };
    if (method === 'Runtime.evaluate') return { result: { value: '{}' } };
    return {};
  });
  try {
    await fake.hifi.capture(1, bp, runInPageFor(entries));
  } finally {
    fake.restore();
  }
  var coverage = bp.hifi_capture.coverage;
  assert.equal(coverage.policy.max_nodes, 120);
  assert.equal(coverage.policy.max_depth, 5);
  assert.equal(coverage.policy.max_rules_per_node, 12);
  assert.equal(coverage.policy.max_declarations_per_rule, 24);
  assert.equal(coverage.targeted_nodes, 120);
  assert.ok(coverage.truncated_by_node_cap >= 10,
    'eligible nodes beyond the cap counted: ' + coverage.truncated_by_node_cap);
  var truncated = allComponents(bp).filter(function (c) {
    return c.hifi && c.hifi.coverage && c.hifi.coverage.truncated;
  });
  assert.equal(truncated.length, coverage.truncated_by_node_cap,
    'every cap-cut component is flagged');
  assert.equal(truncated[0].hifi.coverage.reason, 'node-cap');
  var first = allComponents(bp)[0];
  assert.equal(first.hifi.coverage.matched_rules_returned, 15);
  assert.equal(first.hifi.coverage.matched_rules_kept, 12);
  assert.equal(first.hifi.coverage.rules_truncated, true);
  assert.equal(first.hifi.coverage.declarations_truncated, true);
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('cut by the per-section node budget');
  }));
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- G5: honest fallback off / on / forced-fail ---------------- */

test('G5 toggle off, on and forced-fail produce three correctly labelled outcomes', async function () {
  /* Off: base capture only. */
  var off = await loadCapture(buildFabricatedPage()).capture.run('capture');
  assert.ok(!off.hifi_capture, 'no hifi record when the pass never ran');
  allComponents(off).forEach(function (comp) {
    assert.equal(comp.evidence.authored_styles.label, 'Not Detected', comp.id);
    assert.equal(comp.evidence.styles, 'Measured', comp.id);
    assert.ok(!comp.hifi, comp.id + ' has no authored rules presented');
  });

  /* On: fake CDP success fills Source on targeted components only. */
  var on = await loadCapture(buildFabricatedPage()).capture.run('capture');
  var entries = allComponents(on).slice(0, 2).map(function (comp) {
    return { id: comp.id, tag: comp.tag, depth: 0 };
  });
  var fake = installFakeCdp(function (method) {
    if (method === 'DOM.getDocument') return { root: { nodeId: 1 } };
    if (method === 'DOM.querySelector') return { nodeId: 2 };
    if (method === 'CSS.getMatchedStylesForNode') {
      return {
        matchedCSSRules: [ruleMatch('.x', { width: '50%' })],
        pseudoElements: []
      };
    }
    if (method === 'CSS.getComputedStyleForNode') return { computedStyle: [] };
    if (method === 'Runtime.evaluate') return { result: { value: '{}' } };
    return {};
  });
  try {
    await fake.hifi.capture(1, on, runInPageFor(entries));
  } finally {
    fake.restore();
  }
  assert.equal(on.capture_environment.high_fidelity, 'captured');
  assert.equal(on.hifi_capture.status, 'captured');
  assert.equal(allComponents(on)[0].evidence.authored_styles, 'Source');
  assert.equal(allComponents(on)[5].evidence.authored_styles.label,
    'Not Detected', 'untargeted components stay Not Detected');

  /* Forced fail: attach error keeps the base capture plus limitation. */
  var failed = await loadCapture(buildFabricatedPage()).capture.run('capture');
  var state = {};
  var fakeFail = installFakeCdp(function (method) {
    if (method === 'attach') return { __error: 'Debugger already attached' };
    return {};
  });
  try {
    await assert.rejects(
      fakeFail.hifi.capture(1, failed, runInPageFor(entries, state)),
      /Debugger already attached/);
  } finally {
    fakeFail.restore();
  }
  assert.equal(failed.capture_environment.high_fidelity, 'failed');
  assert.equal(failed.hifi_capture.status, 'failed');
  assert.ok(state.untagged, 'tags removed even when attach fails');
  assert.ok(failed.limitations.some(function (l) {
    return l.includes('High-fidelity capture failed') &&
      l.includes('Not Detected');
  }));
  allComponents(failed).forEach(function (comp) {
    assert.equal(comp.evidence.authored_styles.label, 'Not Detected', comp.id);
    assert.equal(comp.evidence.styles, 'Measured', comp.id);
  });
  assert.deepEqual(validate(schema, failed), []);
});

/* ---------------- G6: forced pseudo-state safety ---------------- */

test('G6 forced pseudo-states released on success, node error and cancel; detach always', async function () {
  async function runScenario(mode) {
    var bp = await loadCapture(buildFabricatedPage()).capture.run('capture');
    var links = allComponents(bp).filter(function (c) { return c.tag === 'a'; });
    var entries = links.slice(0, 3).map(function (comp) {
      return { id: comp.id, tag: 'a', depth: 1 };
    });
    var forced = null;
    var computedAfterForce = 0;
    var state = {};
    var fake = installFakeCdp(function (method, params) {
      if (method === 'DOM.getDocument') return { root: { nodeId: 1 } };
      if (method === 'DOM.querySelector') return { nodeId: 2 };
      if (method === 'CSS.getMatchedStylesForNode') {
        return { matchedCSSRules: [], pseudoElements: [] };
      }
      if (method === 'CSS.forcePseudoState') {
        forced = params.forcedPseudoClasses;
        return {};
      }
      if (method === 'CSS.getComputedStyleForNode') {
        if (forced && forced.length) {
          computedAfterForce++;
          if (mode === 'error' && computedAfterForce === 1) {
            return { __error: 'Node was removed' };
          }
          return { computedStyle: [{ name: 'color', value: 'rgb(9, 9, 9)' }] };
        }
        return { computedStyle: [] };
      }
      if (method === 'Runtime.evaluate') return { result: { value: '{}' } };
      return {};
    });
    var checks = 0;
    var outcome = null;
    try {
      await fake.hifi.capture(1, bp, runInPageFor(entries, state), {
        isCancelled: function () {
          checks++;
          return mode === 'cancel' && checks > 1;
        }
      });
      outcome = 'resolved';
    } catch (err) {
      outcome = err.code || err.message;
    } finally {
      fake.restore();
    }
    return { bp: bp, calls: fake.calls, state: state, outcome: outcome };
  }

  for (var i = 0; i < 3; i++) {
    var mode = ['success', 'error', 'cancel'][i];
    var result = await runScenario(mode);
    var forceCalls = result.calls.filter(function (c) {
      return c.method === 'CSS.forcePseudoState';
    });
    assert.ok(forceCalls.length >= 2, mode + ': states were forced');
    assert.deepEqual(
      forceCalls[forceCalls.length - 1].params.forcedPseudoClasses, [],
      mode + ': last forced state released');
    /* No force is left dangling: every non-empty force is followed
     * by a release before the next querySelector. */
    var pendingForce = false;
    result.calls.forEach(function (call) {
      if (call.method === 'CSS.forcePseudoState') {
        pendingForce = call.params.forcedPseudoClasses.length > 0;
      }
      if (call.method === 'DOM.querySelector') {
        assert.equal(pendingForce, false,
          mode + ': no forced state carried into the next node');
      }
    });
    assert.ok(result.state.untagged, mode + ': untagged');
    assert.ok(result.calls.some(function (c) { return c.method === 'detach'; }),
      mode + ': debugger detached');
    assert.equal(result.bp.hifi_capture.cleanup.debugger_detached, true, mode);
    assert.equal(result.bp.hifi_capture.cleanup.untagged, true, mode);
    assert.equal(result.bp.hifi_capture.cleanup.emulation,
      'not-used by this pass', mode + ': emulation state honest');
    if (mode === 'cancel') {
      assert.equal(result.outcome, 'PF_CANCELLED');
      assert.equal(result.bp.hifi_capture.status, 'cancelled');
    } else {
      assert.equal(result.outcome, 'resolved', mode);
      assert.equal(result.bp.hifi_capture.status, 'captured', mode);
    }
    if (mode === 'error') {
      assert.ok(result.bp.hifi_capture.failures >= 1,
        'node error counted, pass continued');
    }
  }
});

/* ---------------- H1/H2: box model and parent/child geometry ---------------- */

test('H1 box-model split recomputes content box exactly; indeterminable is Not Detected', async function () {
  var bp = await capturePage([
    h('section', {
      attrs: { 'class': 'boxed' },
      rect: { left: 100, top: 50, width: 400, height: 300 },
      styles: Object.assign({ 'box-sizing': 'border-box' },
        sides('padding', 20, 30, 20, 30),
        sides('margin', 10, 0, 10, 0),
        {
          'border-top-width': '5px', 'border-right-width': '5px',
          'border-bottom-width': '5px', 'border-left-width': '5px'
        })
    }, [
      h('p', { text: 'Inside', rect: { left: 135, top: 75, width: 330, height: 40 } })
    ]),
    h('section', { rect: { top: 400, width: 1280, height: 200 } }, [
      h('div', {
        attrs: { 'class': 'tilted' },
        rect: { left: 100, top: 450, width: 200, height: 100 },
        styles: { transform: 'rotate(3deg)' }
      }),
      h('div', {
        attrs: { 'class': 'percent-pad' },
        rect: { left: 400, top: 450, width: 200, height: 100 },
        styles: { 'padding-top': '5%' }
      })
    ])
  ]);
  var boxed = byClass(bp, 'boxed');
  assert.equal(boxed.box_model.box_sizing, 'border-box');
  assert.deepEqual(boxed.box_model.outer_box, [100, 50, 400, 300]);
  assert.deepEqual(boxed.box_model.padding, [20, 30, 20, 30]);
  assert.deepEqual(boxed.box_model.margin, [10, 0, 10, 0]);
  assert.deepEqual(boxed.box_model.border_width, [5, 5, 5, 5]);
  assert.deepEqual(boxed.box_model.content_box, [135, 75, 330, 250]);
  assert.equal(boxed.evidence.box_model, 'Measured');

  /* H2: child offset and share recompute from parent content box. */
  var child = boxed.children[0];
  assert.deepEqual(child.geometry.parent_inner_box, [135, 75, 330, 250]);
  assert.deepEqual(child.geometry.offset, [0, 0]);
  assert.equal(child.geometry.share_of_parent_inner_width, 1);
  assert.equal(child.evidence.geometry, 'Measured');

  var tilted = byClass(bp, 'tilted');
  assert.equal(tilted.box_model.content_box, null);
  assert.match(tilted.box_model.content_box_not_detected_reason, /transformed/);
  var percentPad = byClass(bp, 'percent-pad');
  assert.equal(percentPad.box_model.content_box, null);
  assert.match(percentPad.box_model.content_box_not_detected_reason,
    /not reported in pixels/);
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- H3/H4: spacing attribution and caveats ---------------- */

test('H3 spacing attributed to padding, margin, gap or Inferred visual space', async function () {
  var bp = await capturePage([
    h('section', {
      attrs: { 'class': 'pad-parent' },
      rect: { width: 600, height: 120 },
      styles: sides('padding', 0, 0, 0, 40)
    }, [h('p', { text: 'A', rect: { left: 40, top: 0, width: 200, height: 24 } })]),
    h('section', {
      attrs: { 'class': 'margin-parent' },
      rect: { top: 140, width: 600, height: 160 }
    }, [
      h('p', {
        attrs: { 'class': 'first' }, text: 'B',
        rect: { left: 30, top: 140, width: 200, height: 24 },
        styles: Object.assign(sides('margin', 0, 0, 10, 30))
      }),
      h('p', {
        attrs: { 'class': 'second' }, text: 'C',
        rect: { left: 30, top: 184, width: 200, height: 24 },
        styles: sides('margin', 20, 0, 0, 30)
      })
    ]),
    h('section', {
      attrs: { 'class': 'gap-parent' },
      rect: { top: 320, width: 600, height: 80 },
      styles: {
        display: 'flex', 'flex-direction': 'row', gap: '24px',
        'row-gap': '24px', 'column-gap': '24px'
      }
    }, [
      h('div', { rect: { left: 0, top: 320, width: 100, height: 40 } }),
      h('div', {
        attrs: { 'class': 'gap-second' },
        rect: { left: 124, top: 320, width: 100, height: 40 }
      })
    ]),
    h('section', {
      attrs: { 'class': 'visual-parent' },
      rect: { top: 420, width: 600, height: 160 }
    }, [
      h('p', { text: 'D', rect: { top: 420, width: 200, height: 24 } }),
      h('p', {
        attrs: { 'class': 'visual-second' }, text: 'E',
        rect: { top: 481, width: 200, height: 24 }
      })
    ])
  ]);
  var padChild = byClass(bp, 'pad-parent').children[0];
  assert.equal(padChild.geometry.spacing_parent_edge.left.by, 'padding');
  assert.equal(padChild.geometry.spacing_parent_edge.left.px, 40);
  assert.equal(padChild.geometry.spacing_parent_edge.left.evidence, 'Measured');

  var first = byClass(bp, 'first');
  assert.equal(first.geometry.spacing_parent_edge.left.by, 'margin');
  var second = byClass(bp, 'second');
  assert.equal(second.geometry.spacing_before.axis, 'y');
  assert.equal(second.geometry.spacing_before.px, 20,
    'collapsed vertical margin is the max, not the sum');
  assert.equal(second.geometry.spacing_before.by, 'margin');
  assert.ok(second.geometry.caveats.some(function (c) {
    return c.kind === 'margin-collapse-possible';
  }), 'H4 margin-collapse caveat recorded');

  var gapSecond = byClass(bp, 'gap-second');
  assert.equal(gapSecond.geometry.spacing_before.axis, 'x');
  assert.equal(gapSecond.geometry.spacing_before.by, 'gap');
  assert.equal(gapSecond.geometry.spacing_before.px, 24);

  var visualSecond = byClass(bp, 'visual-second');
  assert.equal(visualSecond.geometry.spacing_before.px, 37);
  assert.equal(visualSecond.geometry.spacing_before.by,
    'inferred-visual-space');
  assert.equal(visualSecond.geometry.spacing_before.evidence, 'Inferred');
});

test('H4 transform caveat rides on geometry', async function () {
  var bp = await capturePage([
    h('section', { rect: { width: 600, height: 200 } }, [
      h('div', {
        attrs: { 'class': 'tilted' },
        rect: { left: 50, top: 50, width: 100, height: 50 },
        styles: { transform: 'translateX(10px)' }
      })
    ])
  ]);
  var tilted = byClass(bp, 'tilted');
  assert.ok(tilted.geometry.caveats.some(function (c) {
    return c.kind === 'transform';
  }));
});

/* ---------------- H5: page geometry ---------------- */

test('H5 boxed layout reports detected max-width and gutters; full-width invents none', async function () {
  var bp = await capturePage([
    h('section', {
      attrs: { 'class': 'band' },
      rect: { width: 1280, height: 300 }
    }, [
      h('div', {
        attrs: { 'class': 'inner' },
        rect: { left: 40, top: 0, width: 1200, height: 300 },
        styles: Object.assign({ 'max-width': '1200px' },
          sides('margin', 0, 0, 0, 0),
          { 'margin-left': 'auto', 'margin-right': 'auto' })
      }, [h('h2', { text: 'Boxed', rect: { left: 40, width: 400, height: 40 } })])
    ]),
    h('section', {
      attrs: { 'class': 'boxed-root' },
      rect: { left: 140, top: 340, width: 1000, height: 200 }
    }, [h('p', { text: 'Root boxed', rect: { left: 140, top: 340, width: 400, height: 24 } })])
  ], { devicePixelRatio: 2 });
  var geometry = bp.page_geometry;
  assert.equal(geometry.status, 'captured');
  assert.deepEqual(geometry.viewport, { width: 1280, height: 800 });
  assert.equal(geometry.device_scale_factor, 2);
  assert.equal(geometry.content.max_width_px, 1200);
  assert.equal(geometry.content.max_width_evidence, 'Inferred');
  assert.ok(geometry.content.max_width_detail.sample_component_ids.length >= 1);
  assert.equal(geometry.content.actual_width_px, 1200);
  assert.equal(geometry.content.left_gutter_px, 40);
  assert.equal(geometry.content.right_gutter_px, 40);
  assert.equal(geometry.sections[0].classification, 'full-width');
  assert.equal(geometry.sections[0].content_boxed, true);
  assert.equal(geometry.sections[0].nested_content_widths[0].max_width_px, 1200);
  assert.equal(geometry.sections[0].distance_to_next_px, 40);
  assert.equal(geometry.sections[1].classification, 'boxed');
  assert.equal(geometry.sections[1].order, 1);
  assert.equal(geometry.sections[1].top, 340);
  assert.deepEqual(validate(schema, bp), []);

  var full = await loadCapture(buildFabricatedPage()).capture.run('capture');
  assert.equal(full.page_geometry.content.max_width_px, null);
  assert.equal(full.page_geometry.content.max_width_evidence, 'Not Detected');
  assert.ok(full.page_geometry.sections.every(function (s) {
    return s.classification === 'full-width';
  }));
  assert.equal(full.page_geometry.sections.length, 5);
  assert.equal(full.page_geometry.sections[0].distance_to_next_px, 0);
});

/* ---------------- H6/H7: inventories and consistency ---------------- */

test('H6 sticky/fixed, overlap and horizontal overflow inventory', async function () {
  var bp = await capturePage([
    h('header', {
      attrs: { 'class': 'sticky-head' },
      rect: { width: 1280, height: 60 },
      styles: { position: 'sticky', top: '0px', 'z-index': '50' }
    }, [h('nav', { rect: { width: 400, height: 30 } })]),
    h('section', { rect: { top: 60, width: 1280, height: 400 } }, [
      h('div', {
        attrs: { 'class': 'card' },
        rect: { left: 100, top: 100, width: 300, height: 200 }
      }),
      h('div', {
        attrs: { 'class': 'badge' },
        rect: { left: 350, top: 80, width: 80, height: 40 },
        styles: { position: 'absolute', top: '20px', right: '10px', 'z-index': '5' }
      }),
      h('div', {
        attrs: { 'class': 'too-wide' },
        rect: { left: 0, top: 340, width: 1400, height: 40 }
      })
    ])
  ]);
  var geometry = bp.page_geometry;
  assert.equal(geometry.sticky_fixed_count, 1);
  assert.equal(geometry.sticky_fixed[0].position, 'sticky');
  assert.equal(geometry.sticky_fixed[0].offsets.top, '0px');
  assert.match(geometry.sticky_fixed[0].selector_evidence, /header/);
  assert.ok(geometry.overlaps.some(function (o) {
    return o.position === 'absolute' && o.overlap_area_px2 > 0;
  }), 'positioned badge overlap listed');
  assert.equal(geometry.horizontal_overflow.detected, true);
  assert.ok(geometry.horizontal_overflow.offenders.some(function (o) {
    return o.overflow_right_px === 120 &&
      /div/.test(o.selector_evidence);
  }), 'overflow offender flagged with selector evidence');
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('Horizontal overflow detected');
  }));
});

test('H7 consistency violations listed; explained overflow separated; clean page has none', async function () {
  var bp = await capturePage([
    h('section', {
      attrs: { 'class': 'leaky' },
      rect: { width: 400, height: 200 }
    }, [
      h('div', {
        attrs: { 'class': 'escapes' },
        rect: { left: 300, top: 50, width: 300, height: 50 }
      })
    ]),
    h('section', {
      attrs: { 'class': 'clipped' },
      rect: { top: 220, width: 400, height: 200 },
      styles: { overflow: 'hidden', 'overflow-x': 'hidden', 'overflow-y': 'hidden' }
    }, [
      h('div', {
        attrs: { 'class': 'clipped-child' },
        rect: { left: 300, top: 270, width: 300, height: 50 }
      })
    ])
  ]);
  var consistency = bp.page_geometry.consistency;
  assert.equal(consistency.violation_count, 1);
  assert.equal(consistency.violations[0].component_id,
    byClass(bp, 'escapes').id);
  assert.equal(consistency.violations[0].overflow_px.right, 200);
  assert.equal(consistency.explained_count, 1);
  assert.deepEqual(consistency.explained_examples[0].explained_by,
    ['parent-overflow']);
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('Geometry consistency');
  }));

  var clean = await loadCapture(buildFabricatedPage()).capture.run('capture');
  assert.equal(clean.page_geometry.consistency.violation_count, 0);
  assert.ok(clean.page_geometry.consistency.checked_child_count > 0);
});

/* ---------------- I1-I4: layout classification and rules ---------------- */

test('I1/I4 containers classify row, column, grid, block and inline with evidence and summaries', async function () {
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 900 } }, [
      h('div', {
        attrs: { 'class': 'row-box' },
        rect: { width: 600, height: 60 },
        styles: {
          display: 'flex', 'flex-direction': 'row',
          'justify-content': 'space-between', 'align-items': 'center',
          'flex-wrap': 'wrap', gap: '16px', 'row-gap': '16px',
          'column-gap': '16px'
        }
      }, [
        h('div', { rect: { width: 100, height: 40 } }),
        h('div', { rect: { left: 500, width: 100, height: 40 } })
      ]),
      h('div', {
        attrs: { 'class': 'col-box' },
        rect: { top: 80, width: 300, height: 200 },
        styles: {
          display: 'flex', 'flex-direction': 'column',
          'justify-content': 'flex-start', 'align-items': 'stretch'
        }
      }, [
        h('div', { rect: { top: 80, width: 300, height: 40 } }),
        h('div', { rect: { top: 140, width: 300, height: 40 } })
      ]),
      h('div', {
        attrs: { 'class': 'grid-box' },
        rect: { top: 300, width: 640, height: 200 },
        styles: {
          display: 'grid',
          'grid-template-columns': '200px 200px 200px',
          'grid-template-rows': '90px 90px',
          gap: '20px', 'row-gap': '20px', 'column-gap': '20px',
          'justify-items': 'center', 'align-items': 'center'
        }
      }, [
        h('div', { rect: { left: 50, top: 325, width: 100, height: 40 } }),
        h('div', { rect: { left: 270, top: 325, width: 100, height: 40 } })
      ]),
      h('div', {
        attrs: { 'class': 'block-box' },
        rect: { top: 520, width: 400, height: 120 }
      }, [
        h('p', { text: 'One', rect: { top: 520, width: 200, height: 24 } }),
        h('p', { text: 'Two', rect: { top: 560, width: 200, height: 24 } })
      ]),
      h('span', {
        attrs: { 'class': 'inline-box' },
        rect: { top: 660, width: 300, height: 30 },
        styles: { display: 'inline-block' }
      }, [
        h('span', { text: 'a', rect: { top: 660, width: 40, height: 20 },
          styles: { display: 'inline' } }),
        h('span', { text: 'b', rect: { left: 50, top: 660, width: 40, height: 20 },
          styles: { display: 'inline' } })
      ])
    ])
  ]);
  var row = byClass(bp, 'row-box');
  assert.equal(row.layout.kind, 'row');
  assert.equal(row.layout.evidence, 'Inferred');
  assert.equal(row.evidence.layout, 'Inferred');
  assert.equal(row.layout.basis.display, 'flex');
  assert.equal(row.layout.basis.flex_direction, 'row');
  assert.match(row.layout.summary, /distributed with space-between/);
  assert.match(row.layout.summary, /centred on the cross axis/);
  assert.match(row.layout.summary, /Wrap: wrap/);

  var col = byClass(bp, 'col-box');
  assert.equal(col.layout.kind, 'column');
  assert.match(col.layout.summary, /Children in a column/);

  var grid = byClass(bp, 'grid-box');
  assert.equal(grid.layout.kind, 'grid');
  assert.equal(grid.layout.grid.template_columns, '200px 200px 200px');
  assert.equal(grid.layout.grid.column_gap_px, 20);
  assert.match(grid.layout.summary, /grid-template-columns: 200px 200px 200px/);

  assert.equal(byClass(bp, 'block-box').layout.kind, 'block');
  assert.equal(byClass(bp, 'inline-box').layout.kind, 'inline');
  assert.deepEqual(validate(schema, bp), []);
});

test('I4 summary never claims a value that was Not Detected', function () {
  var loaded = loadCapture(buildFabricatedPage());
  var layout = loaded.helpers.layoutOf({
    children: [{}, {}],
    styles: { display: 'flex', 'flex-direction': 'row' }
  });
  assert.ok(!layout.summary.includes('justify-content'),
    'absent justify-content is not claimed: ' + layout.summary);
  assert.ok(!layout.summary.includes('align-items'));
});

test('I2 flex item rules record grow, shrink, basis, wrap, alignment and order', async function () {
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 300 } }, [
      h('div', {
        attrs: { 'class': 'flex-parent' },
        rect: { width: 900, height: 100 },
        styles: {
          display: 'flex', 'flex-direction': 'row',
          'flex-wrap': 'wrap', 'align-items': 'center'
        }
      }, [
        h('div', {
          attrs: { 'class': 'grower' },
          rect: { width: 500, height: 60 },
          styles: {
            'flex-grow': '2', 'flex-shrink': '1', 'flex-basis': '40%',
            'align-self': 'flex-end', order: '3'
          }
        }),
        h('div', {
          attrs: { 'class': 'fixed' },
          rect: { left: 520, width: 200, height: 60 },
          styles: {
            'flex-grow': '0', 'flex-shrink': '0', 'flex-basis': '200px',
            'align-self': 'auto', order: '0'
          }
        })
      ])
    ])
  ]);
  var grower = byClass(bp, 'grower');
  assert.equal(grower.layout_item.kind, 'flex-item');
  assert.equal(grower.layout_item.grow, 2);
  assert.equal(grower.layout_item.shrink, 1);
  assert.equal(grower.layout_item.basis, '40%');
  assert.equal(grower.layout_item.align_self, 'flex-end');
  assert.equal(grower.layout_item.effective_align, 'flex-end');
  assert.equal(grower.layout_item.parent_wrap, 'wrap');
  assert.equal(grower.layout_item.order, 3);
  assert.equal(grower.evidence.layout_item, 'Measured');
  var fixed = byClass(bp, 'fixed');
  assert.equal(fixed.layout_item.effective_align, 'center',
    'align-self auto falls back to parent align-items');
  assert.ok(!('order' in fixed.layout_item),
    'default order is omitted, non-default recorded');
});

test('I3 grid structure exact; explicit placement Measured, auto-placement Inferred', async function () {
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 500 } }, [
      h('div', {
        attrs: { 'class': 'grid-parent' },
        rect: { width: 660, height: 240 },
        styles: {
          display: 'grid',
          'grid-template-columns': '200px 200px 200px',
          'grid-template-rows': '100px 100px',
          'grid-template-areas': '"a b c" "d e f"',
          gap: '30px', 'row-gap': '30px', 'column-gap': '30px',
          'grid-auto-flow': 'row'
        }
      }, [
        h('div', {
          attrs: { 'class': 'placed' },
          rect: { left: 460, top: 130, width: 200, height: 100 },
          styles: {
            'grid-column-start': '3', 'grid-column-end': '4',
            'grid-row-start': '2', 'grid-row-end': '3'
          }
        }),
        h('div', {
          attrs: { 'class': 'auto-a' },
          rect: { left: 0, top: 0, width: 200, height: 100 }
        }),
        h('div', {
          attrs: { 'class': 'auto-b' },
          rect: { left: 230, top: 0, width: 200, height: 100 }
        })
      ])
    ])
  ]);
  var parent = byClass(bp, 'grid-parent');
  assert.equal(parent.layout.grid.template_areas, '"a b c" "d e f"');
  assert.equal(parent.layout.grid.row_gap_px, 30);
  assert.equal(parent.layout.grid.placement, 'explicit-template');
  var placed = byClass(bp, 'placed');
  assert.equal(placed.layout_item.placement_evidence, 'Measured');
  assert.equal(placed.layout_item.placement['grid-column-start'], '3');
  assert.equal(placed.layout_item.placement['grid-row-start'], '2');
  var autoA = byClass(bp, 'auto-a');
  assert.equal(autoA.layout_item.placement_evidence, 'Inferred');
  assert.deepEqual(autoA.layout_item.cell, { column: 1, row: 1 });
  assert.deepEqual(byClass(bp, 'auto-b').layout_item.cell,
    { column: 2, row: 1 });
});

/* ---------------- I5: repeated-pattern exceptions ---------------- */

test('I5 one different card records exactly its exceptions; identical cards record none', async function () {
  function card(cls, x, extraStyles) {
    return h('article', {
      attrs: { 'class': 'card' },
      rect: { left: x, width: 300, height: 320 },
      styles: Object.assign({
        'background-color': 'rgb(255, 255, 255)',
        'border-radius': '12px',
        'border-top-left-radius': '12px',
        'border-top-right-radius': '12px',
        'border-bottom-right-radius': '12px',
        'border-bottom-left-radius': '12px',
        'box-shadow': '0 2px 8px rgba(0, 0, 0, 0.1)',
        'font-size': '16px'
      }, sides('padding', 20, 20, 20, 20), extraStyles || {})
    }, [h('h3', { text: cls, rect: { left: x + 20, top: 20, width: 200, height: 28 } })]);
  }
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 400 } }, [
      h('div', {
        attrs: { 'class': 'cards' },
        rect: { width: 948, height: 320 },
        styles: {
          display: 'grid', gap: '24px', 'row-gap': '24px',
          'column-gap': '24px',
          'grid-template-columns': '300px 300px 300px'
        }
      }, [
        card('One', 0),
        card('Two', 324),
        card('Three', 648, Object.assign(
          sides('padding', 32, 20, 20, 20),
          {
            'border-radius': '4px',
            'border-top-left-radius': '4px',
            'border-top-right-radius': '4px',
            'border-bottom-right-radius': '4px',
            'border-bottom-left-radius': '4px',
            'box-shadow': 'none',
            'font-size': '18px'
          }))
      ])
    ])
  ]);
  var pattern = byClass(bp, 'cards').layout.repeated_pattern;
  assert.equal(pattern.member_ids.length, 3);
  var odd = pattern.member_ids[2];
  var exceptionProps = pattern.exceptions.map(function (e) {
    assert.equal(e.component_id, odd, 'only the different card is flagged');
    return e.property;
  }).sort();
  assert.deepEqual(exceptionProps,
    ['border_radius', 'box_shadow', 'font_size', 'padding']);
  pattern.exceptions.forEach(function (e) {
    assert.equal(e.evidence, 'Measured');
    assert.ok('group_value' in e && 'value' in e);
  });

  var clean = await loadCapture(buildFabricatedPage()).capture.run('capture');
  var cleanGrid = clean.pages[0].sections[1].root.children[1];
  assert.deepEqual(cleanGrid.layout.repeated_pattern.exceptions, [],
    'identical cards compared, no exceptions invented');
});

/* ---------------- Mapper / prompt smoke on the new shape ---------------- */

test('mapper and prompt generator run on the G/H/I Blueprint shape', async function () {
  var bp = await loadCapture(buildFabricatedPage()).capture.run('capture');
  /* Load the real knowledge pack the way popup.html does, so the
   * mapper runs against actual widget data, not an empty stub. */
  global.PF_PACK = require(path.join(
    ROOT, 'extension', 'knowledge', 'pack-knowledge.js'));
  for (var i = 1; i <= 15; i++) /* chunk count synced with PF_PACK.knowledge_files (Phase 3 C) */ {
    require(path.join(ROOT, 'extension', 'knowledge',
      'pack-widgets-' + i + '.js'));
  }
  global.PF_KNOWLEDGE = require(path.join(
    ROOT, 'extension', 'knowledge', 'elementor-knowledge.js'));
  var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
  global.PixelForgeMapper = mapper;
  try {
    var plan = mapper.map(bp, global.PF_PACK, global.PF_KNOWLEDGE);
    assert.ok(plan && Array.isArray(plan.sections));
    delete require.cache[require.resolve(
      path.join(ROOT, 'extension', 'prompt-generator.js'))];
    var prompt = require(path.join(ROOT, 'extension', 'prompt-generator.js'));
    var text = prompt.generate(bp, global.PF_PACK);
    assert.match(text, /Master Build Prompt/);
    assert.match(text, /Page geometry:/);
  } finally {
    delete global.PixelForgeMapper;
    delete global.PF_PACK;
    delete global.PF_KNOWLEDGE;
  }
  assert.deepEqual(validate(schema, bp), []);
});

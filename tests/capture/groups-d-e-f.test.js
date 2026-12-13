'use strict';
/* Phase 1 Groups D (capture scope/selection), E (DOM hierarchy, ids,
 * attributes) and F (computed style completeness). LV only: fabricated
 * pages via the DOM stub, vm-loaded extension files with stubbed
 * chrome/document. UI rendering and real Chrome interaction stay
 * pending the Group T protocol; nothing here is Chrome-verified. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var vm = require('vm');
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
    title: opts.title || 'D/E/F Fixture',
    scrollHeight: opts.scrollHeight || 1200
  });
  var win = stub.makeWindow(doc, {
    url: 'http://localhost:8931/def.html',
    innerWidth: 1280, innerHeight: 800
  });
  return { document: doc, window: win };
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
function ndByKind(bp, kind) {
  return bp.confidence_summary.not_detected.filter(function (r) {
    return r.kind === kind;
  })[0];
}
function loadExtensionFile(relPath, sandboxExtra) {
  var sandbox = {
    console: console,
    setTimeout: setTimeout,
    module: { exports: {} },
    process: { versions: { node: process.versions.node } }
  };
  Object.assign(sandbox, sandboxExtra || {});
  vm.createContext(sandbox);
  vm.runInContext(
    fs.readFileSync(path.join(ROOT, relPath), 'utf8'), sandbox,
    { filename: relPath });
  Object.keys(sandbox.module.exports).forEach(function (name) {
    var fn = sandbox.module.exports[name];
    if (typeof fn === 'function') {
      sandbox.module.exports[name] = function () {
        var result = fn.apply(null, arguments);
        return result === undefined ? result
          : JSON.parse(JSON.stringify(result));
      };
    }
  });
  return sandbox;
}
function tick() {
  return new Promise(function (resolve) { setTimeout(resolve, 0); });
}

/* ---------------- D1: pre-capture controls summary ---------------- */

test('D1 controls summary carries url/title/mode/viewport/hifi/target/categories', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var controls = await loaded.capture.run('controls', {
    mode: 'header', target: 'header', high_fidelity: true
  });
  assert.equal(controls.url, 'http://localhost:8931/fixture.html');
  assert.equal(controls.title, 'Fabricated Fixture Page');
  assert.equal(controls.mode, 'header');
  assert.equal(controls.target, 'header');
  assert.deepEqual(controls.viewport, { width: 1280, height: 800 });
  assert.equal(controls.high_fidelity, true);
  assert.ok(controls.data_categories.length >= 5);
  assert.ok(controls.never_collected.some(function (l) {
    return /passwords/i.test(l) && /cookies/i.test(l);
  }));

  var popup = loadExtensionFile('extension/popup.js', {
    document: { addEventListener: function () {} }, window: {}
  }).module.exports;
  var pill = loadExtensionFile('extension/pill/pill.js', {
    window: {}, document: {}
  }).module.exports;
  var popupLines = popup.captureControlsLines(controls);
  var pillLines = pill.captureControlsLines(controls);
  assert.deepEqual(popupLines, pillLines, 'popup/pill copies identical');
  var joined = popupLines.join('\n');
  ['Fabricated Fixture Page', 'fixture.html', 'Mode: header',
   'Target: header', 'Viewport: 1280 x 800', 'High-fidelity: on',
   'Will inspect:', 'Never collects:'].forEach(function (needle) {
    assert.ok(joined.includes(needle), needle);
  });
  /* UI wiring present in code paths (rendering is Group T, LV). */
  var popupHtml = fs.readFileSync(path.join(ROOT, 'extension/popup.html'), 'utf8');
  ['id="btn-scan-section"', 'Scan Section',
   'id="btn-scan-full"', 'Scan Full Page',
   'id="btn-scan-header"', 'Scan Header',
   'id="btn-scan-footer"', 'Scan Footer', 'id="btn-cancel"',
   'id="prompt-box"', 'id="btn-copy"', 'Copy Prompt']
    .forEach(function (needle) {
      assert.ok(popupHtml.includes(needle), needle);
    });
  var pillCode = fs.readFileSync(path.join(ROOT, 'extension/pill/pill.js'), 'utf8');
  ['Scan Section', 'Scan Full Page', 'Scan Header',
   'Scan Footer', 'Copy Prompt', 'Cancel',
   'pf-prompt', 'data-pixelforge-ui'].forEach(function (needle) {
    assert.ok(pillCode.includes(needle), needle);
  });
});

/* ---------------- D2: progress reporting ---------------- */

test('D2 progress callbacks fire through scroll/walk/assemble/complete with counts', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var events = [];
  var bp = await loaded.capture.run('capture', {
    onProgress: function (m) { events.push(m); }
  });
  assert.equal(bp.capture_status, 'complete');
  var phases = events.map(function (e) { return e.phase; });
  ['scroll', 'walk', 'assemble', 'complete'].forEach(function (phase) {
    assert.ok(phases.includes(phase), phase + ' reported');
  });
  events.forEach(function (e) {
    assert.equal(e.type, 'PF_CAPTURE_PROGRESS');
  });
  var walkEvents = events.filter(function (e) { return e.phase === 'walk'; });
  assert.ok(walkEvents.some(function (e) { return e.roots_total === 5; }));
  assert.ok(walkEvents.some(function (e) { return e.elements_captured === 38; }));
  var scrollEvents = events.filter(function (e) { return e.phase === 'scroll'; });
  assert.ok(scrollEvents.some(function (e) { return e.steps_taken >= 1; }));

  var popup = loadExtensionFile('extension/popup.js', {
    document: { addEventListener: function () {} }, window: {}
  }).module.exports;
  var pill = loadExtensionFile('extension/pill/pill.js', {
    window: {}, document: {}
  }).module.exports;
  [
    { type: 'PF_CAPTURE_PROGRESS', phase: 'scroll', target: 'full page', steps_taken: 3, max_steps: 40 },
    { type: 'PF_CAPTURE_PROGRESS', phase: 'walk', target: 'header', elements_captured: 120, roots_done: 1, roots_total: 2 },
    { type: 'PF_CAPTURE_PROGRESS', phase: 'screenshot', detail: 'Source visible tab' },
    { type: 'PF_CAPTURE_PROGRESS', phase: 'debugger-responsive', width: 768, index: 6, total: 10 },
    { type: 'PF_CAPTURE_PROGRESS', phase: 'debugger-hifi', nodes_done: 40, nodes_total: 90 }
  ].forEach(function (message) {
    assert.equal(popup.progressText(message), pill.progressText(message),
      'popup/pill progress copies identical: ' + message.phase);
    assert.ok(popup.progressText(message).length > 10);
  });
  assert.match(popup.progressText({ type: 'PF_CAPTURE_PROGRESS', phase: 'screenshot', detail: 'x' }),
    /screenshot/i);
});

test('D2/D3 responsive pass reports progress, cancels, always clears emulation and detaches', async function () {
  var calls = [];
  global.chrome = {
    runtime: { lastError: null },
    debugger: {
      attach: function (t, v, cb) { calls.push('attach'); cb(); },
      detach: function (t, cb) { calls.push('detach'); cb(); },
      sendCommand: function (t, method, params, cb) {
        calls.push(method);
        cb({});
      }
    }
  };
  try {
    delete require.cache[require.resolve(path.join(ROOT, 'extension', 'responsive.js'))];
    var responsive = require(path.join(ROOT, 'extension', 'responsive.js'));
    var progress = [];
    var widthsSeen = 0;
    await assert.rejects(
      responsive.measureWidths(1, function () {
        widthsSeen++;
        return Promise.resolve([]);
      }, {
        onProgress: function (m) { progress.push(m); },
        isCancelled: function () { return widthsSeen >= 2; }
      }),
      function (err) { return err.code === 'PF_CANCELLED'; });
    assert.equal(progress.length, 2);
    assert.equal(progress[0].phase, 'debugger-responsive');
    assert.ok(calls.includes('Emulation.clearDeviceMetricsOverride'),
      'emulation cleared on cancel');
    assert.ok(calls.includes('detach'), 'debugger detached on cancel');
  } finally {
    delete global.chrome;
  }
});

test('D2/D3 hifi pass reports progress, cancels, releases pseudo-states, untags, detaches', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var bp = await loaded.capture.run('capture');
  var calls = [];
  global.chrome = {
    runtime: { lastError: null },
    debugger: {
      attach: function (t, v, cb) { calls.push('attach'); cb(); },
      detach: function (t, cb) { calls.push('detach'); cb(); },
      sendCommand: function (t, method, params, cb) {
        calls.push(method + ':' + JSON.stringify(params.forcedPseudoClasses || ''));
        if (method === 'DOM.getDocument') cb({ root: { nodeId: 1 } });
        else if (method === 'DOM.querySelector') cb({ nodeId: 2 });
        else if (method === 'CSS.getMatchedStylesForNode') {
          cb({ matchedCSSRules: [], pseudoElements: [] });
        } else if (method === 'CSS.getComputedStyleForNode') {
          cb({ computedStyle: [{ name: 'color', value: 'rgb(1, 1, 1)' }] });
        } else if (method === 'Runtime.evaluate') cb({ result: { value: '{}' } });
        else cb({});
      }
    }
  };
  try {
    delete require.cache[require.resolve(path.join(ROOT, 'extension', 'hifi.js'))];
    var hifi = require(path.join(ROOT, 'extension', 'hifi.js'));
    var entries = allComponents(bp).slice(0, 12).map(function (comp) {
      return { id: comp.id, tag: comp.tag, depth: 0 };
    });
    var untagged = false;
    var runInPage = function (tabId, mode) {
      if (mode === 'hifi-tag') return Promise.resolve(entries);
      untagged = true;
      return Promise.resolve({ removed: entries.length });
    };
    var progress = [];
    var checks = 0;
    await assert.rejects(
      hifi.capture(1, bp, runInPage, {
        onProgress: function (m) { progress.push(m); },
        isCancelled: function () { checks++; return checks > 3; }
      }),
      function (err) { return err.code === 'PF_CANCELLED'; });
    assert.ok(progress.length >= 1);
    assert.equal(progress[0].phase, 'debugger-hifi');
    assert.ok(untagged, 'hifi tags removed on cancel');
    assert.ok(calls.includes('detach'), 'debugger detached on cancel');
    /* Every forced pseudo-state was released with an empty list. */
    var forced = calls.filter(function (c) {
      return c.indexOf('CSS.forcePseudoState') === 0;
    });
    assert.ok(forced.length >= 1);
    assert.ok(forced[forced.length - 1].endsWith(':[]'),
      'last forced state released: ' + forced.join(', '));
  } finally {
    delete global.chrome;
  }
});

/* ---------------- D3: cancellation honesty ---------------- */

test('D3 cancel mid-walk stores explicit partial/cancelled, restores scroll', async function () {
  var kids = [];
  for (var i = 0; i < 600; i++) {
    kids.push(h('p', { text: 'item ' + i, rect: { width: 100, height: 20 } }));
  }
  var page = pageWith([h('section', { rect: { width: 1280, height: 900 } }, kids)],
    { scrollHeight: 900 });
  page.window.scrollY = 120;
  var loaded = loadCapture(page);
  var bp = await loaded.capture.run('capture', {
    onProgress: function (m) {
      if (m.phase === 'walk' && m.elements_captured >= 100) {
        loaded.rawCapture.cancel();
      }
    }
  });
  assert.equal(bp.capture_status, 'cancelled');
  assert.equal(bp.capture_record.status, 'cancelled');
  assert.equal(bp.capture_record.partial, true);
  assert.equal(bp.capture_record.cancelled_phase, 'walk');
  assert.ok(bp.confidence_summary.overall.component_count < 601,
    'walk actually stopped early');
  assert.ok(bp.limitations.some(function (l) {
    return /cancelled/i.test(l) && /partial/i.test(l);
  }));
  assert.equal(page.window.scrollY, 120, 'scroll restored');
  assert.deepEqual(validate(schema, bp), []);
});

test('D3 cancel during scroll restores scroll and never fakes completion', async function () {
  var page = pageWith(
    [h('section', { rect: { width: 1280, height: 400 } },
      [h('p', { text: 'hi', rect: { width: 100, height: 20 } })])],
    { scrollHeight: 20000 });
  page.window.scrollY = 55;
  var loaded = loadCapture(page);
  var scrollEvents = 0;
  var bp = await loaded.capture.run('capture', {
    onProgress: function (m) {
      if (m.phase === 'scroll' && ++scrollEvents >= 3) {
        loaded.rawCapture.cancel();
      }
    }
  });
  assert.equal(bp.capture_status, 'cancelled');
  assert.equal(bp.capture_record.cancelled_phase, 'scroll');
  assert.equal(bp.capture_record.scroll.cancelled, true);
  assert.equal(bp.capture_record.scroll.scroll_restored, true);
  assert.equal(page.window.scrollY, 55);
  assert.equal(bp.pages[0].sections.length, 0, 'no sections faked');
});

test('D3 service worker validates partial/cancelled, rejects bad status, ignores progress', function () {
  var stored = {};
  var listeners = [];
  var sandbox = loadExtensionFile('extension/background/service-worker.js', {
    chrome: {
      runtime: {
        lastError: null,
        onInstalled: { addListener: function () {} },
        onMessage: { addListener: function (fn) { listeners.push(fn); } },
        getURL: function (p) { return p; }
      },
      storage: { local: {
        set: function (data, cb) { Object.assign(stored, data); if (cb) cb(); },
        get: function (keys, cb) { cb({}); }
      } },
      action: {
        setBadgeText: function () {},
        setBadgeBackgroundColor: function () {},
        onClicked: { addListener: function () {} }
      },
      scripting: { executeScript: function () { return Promise.resolve([]); } },
      tabs: { sendMessage: function () {} }
    }
  });
  var worker = sandbox.module.exports;
  var base = {
    schema_version: '1.0', capture_id: 'pf-1',
    source: { url: 'http://localhost/', title: 't' },
    viewports: [], design_tokens: {}, assets: [],
    header: null, footer: null,
    pages: [{ source_path: '/', sections: [] }], limitations: []
  };
  assert.equal(worker.validateBlueprint(
    Object.assign({}, base, { capture_status: 'cancelled', capture_record: {} })).ok, true);
  assert.equal(worker.validateBlueprint(
    Object.assign({}, base, { capture_status: 'done-ish' })).ok, false);
  /* Progress messages are not stored as captures or errors. */
  listeners.forEach(function (fn) {
    fn({ type: 'PF_CAPTURE_PROGRESS', phase: 'walk' }, {}, function () {});
  });
  assert.deepEqual(stored, {});
});

/* ---------------- D4: picker ancestor control ---------------- */

test('D4 picker label, expand/shrink, click captures the expanded candidate', async function () {
  var inner = h('span', { attrs: { 'class': 'inner-label' }, text: 'Buy now',
    rect: { width: 80, height: 20 } });
  var card = h('article', { attrs: { 'class': 'card', id: 'hero-card' },
    rect: { width: 300, height: 200 } }, [inner]);
  var section = h('section', { attrs: { 'class': 'hero' },
    rect: { width: 1280, height: 400 } }, [card]);
  var page = pageWith([section]);
  var loaded = loadCapture(page);

  assert.match(loaded.helpers.pickerCandidateLabel(card),
    /article#hero-card\.card 300x200/);
  assert.equal(loaded.helpers.expandCandidate(inner).tagName, 'ARTICLE');

  var result = null;
  var armed = loaded.rawCapture.armPicker({
    target: 'section',
    onResult: function (bp) { result = bp; }
  });
  assert.equal(armed.armed, true);
  var listeners = page.document._listeners;
  function fire(type, ev) {
    (listeners[type] || []).slice().forEach(function (fn) { fn(ev); });
  }
  function pickerLabel() {
    return page.document.documentElement.children.filter(function (el) {
      return el.getAttribute('data-pixelforge-ui') === 'picker-label';
    })[0];
  }
  fire('mousemove', { target: inner });
  assert.match(pickerLabel().textContent, /span\.inner-label 80x20/);
  fire('keydown', { key: 'ArrowUp', preventDefault: function () {} });
  assert.match(pickerLabel().textContent, /article#hero-card\.card 300x200/);
  fire('keydown', { key: 'ArrowUp', preventDefault: function () {} });
  assert.match(pickerLabel().textContent, /section\.hero 1280x400/);
  fire('keydown', { key: 'ArrowDown', preventDefault: function () {} });
  assert.match(pickerLabel().textContent, /article#hero-card/);
  fire('click', {
    target: inner,
    preventDefault: function () {}, stopPropagation: function () {}
  });
  await tick(); await tick(); await tick();
  assert.ok(result, 'picker produced a Blueprint');
  assert.equal(result.capture_status, 'complete');
  assert.equal(result.pages[0].sections[0].root.tag, 'article',
    'expanded candidate captured, not the hovered child');
  assert.equal(result.pages[0].sections[0].selection.method, 'user-selected');
  assert.equal(result.pages[0].sections[0].selection.evidence, 'Source');
  assert.equal(result.pages[0].sections[0].picked, true);
});

/* ---------------- D5: Scan Header / Scan Footer ---------------- */

test('D5 scan header/footer auto-detect, user-pick override, honest Not Detected', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var detected = await loaded.capture.run('detect-header');
  assert.equal(detected.found, true);
  assert.equal(detected.tag, 'header');
  assert.match(detected.selector_evidence, /header/);

  var headerBp = await loaded.capture.run('header');
  assert.equal(headerBp.capture_environment.mode, 'header');
  assert.ok(headerBp.header);
  assert.equal(headerBp.header.type, 'header');
  assert.equal(headerBp.header.selection.method, 'auto-detected');
  assert.equal(headerBp.header.selection.evidence, 'Inferred');
  assert.ok(headerBp.header.selection.confidence >= 0.9);
  assert.equal(headerBp.pages[0].sections.length, 0);
  assert.deepEqual(validate(schema, headerBp), []);

  var footerBp = await loaded.capture.run('footer');
  assert.ok(footerBp.footer);
  assert.equal(footerBp.footer.selection.method, 'auto-detected');

  /* No landmark on the page: honest Not Detected, nothing guessed. */
  var bare = pageWith([h('section', { rect: { width: 1280, height: 400 } },
    [h('p', { text: 'Only content', rect: { width: 300, height: 24 } })])]);
  var bareLoaded = loadCapture(bare);
  var missing = await bareLoaded.capture.run('header');
  assert.equal(missing.header, null);
  assert.equal(missing.capture_status, 'complete',
    'a completed scan with no candidate is complete, not partial');
  assert.ok(ndByKind(missing, 'header-not-detected'));
  assert.ok(missing.limitations.some(function (l) {
    return /Scan Header: no header candidate/.test(l);
  }));
  assert.deepEqual(validate(schema, missing), []);

  /* User-pick override lands in blueprint.header as Source. */
  var pickPage = pageWith([
    h('div', { attrs: { 'class': 'topbar' }, rect: { width: 1280, height: 60 } },
      [h('p', { text: 'Brand', rect: { width: 200, height: 24 } })]),
    h('section', { rect: { width: 1280, height: 400 } },
      [h('p', { text: 'Body', rect: { width: 300, height: 24 } })])
  ]);
  var pickLoaded = loadCapture(pickPage);
  var picked = null;
  pickLoaded.rawCapture.armPicker({
    target: 'header',
    onResult: function (bp) { picked = bp; }
  });
  var topbar = pickPage.document.body.children[0];
  pickPage.document._listeners.mousemove.slice().forEach(function (fn) {
    fn({ target: topbar });
  });
  pickPage.document._listeners.click.slice().forEach(function (fn) {
    fn({ target: topbar, preventDefault: function () {}, stopPropagation: function () {} });
  });
  await tick(); await tick(); await tick();
  assert.ok(picked && picked.header, 'picked header stored as header');
  assert.equal(picked.header.type, 'header');
  assert.equal(picked.header.selection.method, 'user-selected');
  assert.equal(picked.header.selection.evidence, 'Source');
  assert.equal(picked.capture_environment.mode, 'header');
});

/* ---------------- D6: full-page scroll honesty ---------------- */

test('D6 growing page: cap hit, possible infinite scroll, limitation, restore', async function () {
  var page = pageWith(
    [h('section', { rect: { width: 1280, height: 400 } },
      [h('p', { text: 'feed', rect: { width: 300, height: 24 } })])],
    { scrollHeight: 2000 });
  var originalScrollTo = page.window.scrollTo;
  page.window.scrollTo = function (x, y) {
    originalScrollTo(x, y);
    if (y > 0) {
      page.document.documentElement.scrollHeight += 1500;
      page.document.body.scrollHeight += 1500;
    }
  };
  var loaded = loadCapture(page);
  var bp = await loaded.capture.run('capture');
  var scroll = bp.capture_record.scroll;
  assert.equal(scroll.steps_taken, 40);
  assert.equal(scroll.cap_hit, true);
  assert.equal(scroll.height_grew, true);
  assert.equal(scroll.possible_infinite_scroll, true);
  assert.ok(scroll.final_page_height > scroll.initial_page_height);
  assert.equal(scroll.scroll_restored, true);
  assert.equal(page.window.scrollY, 0);
  assert.ok(bp.limitations.some(function (l) {
    return /infinite scroll/i.test(l);
  }));
  assert.ok(bp.limitations.some(function (l) {
    return /Auto-scroll hit the 40-step cap/.test(l);
  }));
});

test('D6 normal page: steps, bottom reached, no cap, no growth flags', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var bp = await loaded.capture.run('capture');
  var scroll = bp.capture_record.scroll;
  assert.equal(scroll.reached_bottom, true);
  assert.equal(scroll.cap_hit, false);
  assert.equal(scroll.height_grew, false);
  assert.equal(scroll.possible_infinite_scroll, false);
  assert.equal(scroll.scroll_restored, true);
  assert.ok(scroll.steps_taken >= 1 && scroll.steps_taken < 40);
});

/* ---------------- D7: exclude PixelForge UI ---------------- */

test('D7 pill/picker UI excluded by explicit identity, counted', async function () {
  var pillButton = h('button', { text: 'Scan Full Page',
    rect: { width: 120, height: 32 } });
  var pillHost = h('div', {
    attrs: { id: 'pf-pill-host', 'data-pixelforge-ui': 'pill' },
    rect: { width: 600, height: 60 }
  }, [pillButton]);
  var nestedOverlay = h('div', {
    attrs: { 'data-pixelforge-ui': 'progress-overlay' },
    rect: { width: 300, height: 40 }
  }, [h('span', { text: 'PixelForge progress secret label',
    rect: { width: 200, height: 20 } })]);
  var section = h('section', { attrs: { 'class': 'hero' },
    rect: { width: 1280, height: 400 } }, [
    h('h1', { text: 'Real heading', rect: { width: 400, height: 48 } }),
    nestedOverlay
  ]);
  var page = pageWith([pillHost, section]);
  var loaded = loadCapture(page);
  var bp = await loaded.capture.run('capture');
  var json = JSON.stringify(bp);
  assert.ok(!json.includes('pf-pill-host'), 'pill host absent');
  assert.ok(!json.includes('Scan Full Page'), 'pill button absent');
  assert.ok(!json.includes('PixelForge progress secret label'),
    'nested overlay absent');
  assert.ok(json.includes('Real heading'));
  assert.ok(bp.capture_record.excluded_pixelforge_ui_count >= 1,
    'nested exclusion counted');
  assert.equal(loaded.helpers.isPixelForgeUI(pillHost), true);
  assert.equal(loaded.helpers.isPixelForgeUI(pillButton), true,
    'descendant of pill host excluded by identity');
  assert.equal(loaded.helpers.isPixelForgeUI(section), false);
});

/* ---------------- E1: stable ids + selector evidence ---------------- */

function resolveSelector(document, selector) {
  var segments = selector.split(' > ');
  var current = [document.documentElement];
  segments.forEach(function (segment) {
    var match = segment.match(/^([a-z0-9-]+)(?:#([^:]+))?(?::nth-of-type\((\d+)\))?$/);
    assert.ok(match, 'segment parses: ' + segment);
    var tag = match[1].toUpperCase();
    var id = match[2] ? match[2].replace(/\\(.)/g, '$1') : null;
    var nth = match[3] ? parseInt(match[3], 10) : null;
    var next = [];
    current.forEach(function (parent) {
      var kids = parent.children.filter(function (c) { return c.tagName === tag; });
      /* :nth-of-type counts among same-tag siblings; #id must match
       * that same element (CSS semantics). */
      if (nth) kids = kids[nth - 1] ? [kids[nth - 1]] : [];
      if (id) {
        kids = kids.filter(function (c) { return c.getAttribute('id') === id; });
      }
      kids.forEach(function (c) { next.push(c); });
    });
    current = next.filter(Boolean);
  });
  return current;
}

test('E1 selector paths re-resolve to the same elements; child_ids/depth consistent', async function () {
  var page = buildFabricatedPage();
  var loaded = loadCapture(page);
  var bp = await loaded.capture.run('capture');
  var comps = allComponents(bp);
  var byId = {};
  comps.forEach(function (c) { byId[c.id] = c; });
  comps.forEach(function (comp) {
    assert.match(comp.id, /^cmp-\d+$/);
    assert.ok(comp.selector_evidence.startsWith('body'),
      comp.id + ' selector: ' + comp.selector_evidence);
    var resolved = resolveSelector(page.document, comp.selector_evidence);
    assert.equal(resolved.length, 1,
      comp.id + ' resolves uniquely: ' + comp.selector_evidence);
    assert.equal(resolved[0].tagName.toLowerCase(), comp.tag);
    assert.deepEqual(comp.child_ids, comp.children.map(function (c) { return c.id; }),
      comp.id + ' child_ids match children');
    comp.children.forEach(function (child) {
      assert.equal(child.parent_id, comp.id);
      assert.equal(child.depth, comp.depth + 1);
    });
    if (comp.parent_id) assert.ok(byId[comp.parent_id], comp.id + ' parent exists');
    assert.equal(comp.evidence.selector_evidence, 'Source');
  });
  assert.equal(bp.header.root.depth, 0);
});

/* ---------------- E2: attributes + accessible name ---------------- */

test('E2 only allowlisted attributes recorded; accessible name sources; no secrets', async function () {
  var section = h('section', { attrs: { 'class': 'hero' },
    rect: { width: 1280, height: 400 } }, [
    h('div', {
      attrs: {
        id: 'hero-box', role: 'region', 'aria-label': 'Hero region',
        'data-aos': 'fade-up', 'data-aos-duration': '600',
        'data-token': 'should-never-appear',
        'data-config': '{"apiKey":"should-never-appear"}',
        'data-tracking': 'x'.repeat(80),
        onclick: 'steal()', style: 'color:red'
      },
      rect: { width: 600, height: 200 }
    }, [h('p', { text: 'Inside', rect: { width: 300, height: 24 } })]),
    h('span', { attrs: { id: 'cta-label' }, text: 'Start now',
      rect: { width: 120, height: 24 } }),
    h('a', {
      attrs: {
        href: '/go', target: '_blank', rel: 'noopener noreferrer',
        'aria-labelledby': 'cta-label', 'data-hover': 'lift'
      },
      text: 'Go', rect: { width: 120, height: 32 }
    }),
    h('img', {
      attrs: { src: '/x.jpg', alt: 'Team photo', title: 'Our team' },
      rect: { width: 300, height: 200 }
    })
  ]);
  var loaded = loadCapture(pageWith([section]));
  var bp = await loaded.capture.run('capture');
  var comps = allComponents(bp);
  var box = comps.filter(function (c) { return c.attributes.id === 'hero-box'; })[0];
  assert.deepEqual(box.attributes, {
    id: 'hero-box', role: 'region',
    'data-aos': 'fade-up', 'data-aos-duration': '600'
  });
  assert.equal(box.accessible_name, 'Hero region');
  assert.equal(box.evidence.attributes, 'Source');
  assert.equal(box.evidence.accessible_name, 'Source');
  var link = comps.filter(function (c) { return c.tag === 'a'; })[0];
  assert.equal(link.attributes.target, '_blank');
  assert.equal(link.attributes.rel, 'noopener noreferrer');
  assert.equal(link.attributes['data-hover'], 'lift');
  assert.equal(link.accessible_name, 'Start now', 'aria-labelledby resolved');
  var img = comps.filter(function (c) { return c.tag === 'img'; })[0];
  assert.equal(img.accessible_name, 'Team photo', 'alt as accessible name');
  var json = JSON.stringify(bp);
  assert.ok(!json.includes('should-never-appear'), 'secret-bearing attrs absent');
  assert.ok(!json.includes('steal()'), 'event handler attrs absent');
  assert.ok(!json.includes('data-token'));
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- E3: media candidates ---------------- */

test('E3 image/picture/video/iframe candidates, intrinsic and rendered sizes', async function () {
  var picture = h('picture', { rect: { width: 800, height: 450 } }, [
    h('source', { attrs: {
      srcset: '/hero-480.webp 480w, /hero-960.webp 960w',
      sizes: '(max-width: 600px) 480px, 960px',
      type: 'image/webp', media: '(min-width: 1px)'
    } }),
    h('img', {
      attrs: {
        src: '/hero.jpg',
        srcset: '/hero-480.jpg 480w, /hero-960.jpg 960w, /hero-1440.jpg 1440w',
        sizes: '(max-width: 600px) 480px, 960px',
        alt: 'Hero image', loading: 'lazy'
      },
      rect: { width: 800, height: 450 },
      currentSrc: 'http://localhost:8931/hero-960.jpg',
      props: { naturalWidth: 1440, naturalHeight: 810 }
    })
  ]);
  var video = h('video', {
    attrs: { poster: '/poster.jpg', preload: 'metadata' },
    rect: { width: 640, height: 360 },
    currentSrc: 'http://localhost:8931/clip.mp4',
    props: { videoWidth: 1280, videoHeight: 720 }
  }, [
    h('source', { attrs: { src: '/clip.mp4', type: 'video/mp4' } }),
    h('source', { attrs: { src: '/clip.webm', type: 'video/webm' } })
  ]);
  var iframe = h('iframe', {
    attrs: { src: 'https://example.com/embed', title: 'Map embed', loading: 'lazy' },
    rect: { width: 600, height: 400 }
  });
  var section = h('section', { rect: { width: 1280, height: 1200 } },
    [picture, video, iframe]);
  var loaded = loadCapture(pageWith([section], { scrollHeight: 1400 }));
  var bp = await loaded.capture.run('capture');
  var comps = allComponents(bp);

  var img = comps.filter(function (c) { return c.tag === 'img'; })[0];
  assert.equal(img.media.kind, 'image');
  assert.equal(img.media.src, '/hero.jpg');
  assert.equal(img.media.current_src, 'http://localhost:8931/hero-960.jpg');
  assert.deepEqual(img.media.srcset_candidates, [
    { url: '/hero-480.jpg', descriptor: '480w' },
    { url: '/hero-960.jpg', descriptor: '960w' },
    { url: '/hero-1440.jpg', descriptor: '1440w' }
  ]);
  assert.equal(img.media.sizes, '(max-width: 600px) 480px, 960px');
  assert.equal(img.media.loading, 'lazy');
  assert.deepEqual(img.media.intrinsic, { width: 1440, height: 810 });
  assert.deepEqual(img.media.rendered, { width: 800, height: 450 });
  assert.equal(img.media.picture_sources.length, 1);
  assert.equal(img.media.picture_sources[0].type, 'image/webp');
  assert.equal(img.media.picture_sources[0].candidates.length, 2);
  assert.equal(img.evidence.src, 'Measured', 'currentSrc is Measured');
  assert.ok(bp.assets.some(function (a) {
    return a.url === '/hero-1440.jpg' && a.context === 'srcset';
  }));

  var vid = comps.filter(function (c) { return c.tag === 'video'; })[0];
  assert.equal(vid.media.poster, '/poster.jpg');
  assert.deepEqual(vid.media.intrinsic, { width: 1280, height: 720 });
  assert.deepEqual(vid.media.rendered, { width: 640, height: 360 });
  assert.equal(vid.media.sources.length, 2);

  var frame = comps.filter(function (c) { return c.tag === 'iframe'; })[0];
  assert.equal(frame.media.kind, 'iframe');
  assert.equal(frame.media.src, 'https://example.com/embed');
  assert.equal(frame.media.title, 'Map embed');
  assert.deepEqual(frame.media.rendered, { width: 600, height: 400 });
  assert.equal(frame.evidence.iframe_interior.label, 'Not Detected');
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- E4: hidden inventory ---------------- */

test('E4 hidden inventory with reasons and likely roles; no hidden text/values', async function () {
  var section = h('section', { rect: { width: 1280, height: 600 } }, [
    h('h1', { text: 'Visible heading', rect: { width: 400, height: 48 } }),
    h('nav', {
      attrs: { 'class': 'mobile-menu' },
      styles: { display: 'none' }, rect: { width: 300, height: 400 }
    }, [h('a', { attrs: { href: '/secret-menu' }, text: 'Hidden menu link text',
      rect: { width: 200, height: 24 } })]),
    h('div', {
      attrs: { 'class': 'tooltip-box' },
      styles: { visibility: 'hidden' }, rect: { width: 200, height: 60 }
    }, [h('p', { text: 'Hidden tooltip text', rect: { width: 180, height: 20 } })]),
    h('div', { attrs: { 'class': 'zero-box' }, rect: { width: 0, height: 0 } }),
    h('input', {
      attrs: { type: 'hidden', name: 'csrf_token', id: 'csrf-field' },
      styles: { display: 'none' }, rect: { width: 0, height: 0 }
    })
  ]);
  var loaded = loadCapture(pageWith([section]));
  var bp = await loaded.capture.run('capture');
  var inventory = bp.capture_record.hidden_elements;
  assert.equal(bp.capture_record.hidden_elements_total, 4);
  assert.equal(inventory.length, 4);
  var byReason = {};
  inventory.forEach(function (entry) { byReason[entry.reason] = entry; });
  var menu = inventory.filter(function (e) { return e.tag === 'nav'; })[0];
  assert.equal(menu.reason, 'display-none');
  assert.equal(menu.likely_role, 'menu');
  assert.equal(menu.likely_role_evidence, 'Inferred');
  assert.match(menu.selector_evidence, /nav/);
  assert.deepEqual(menu.class_names, ['mobile-menu']);
  var tooltip = inventory.filter(function (e) {
    return e.likely_role === 'tooltip';
  })[0];
  assert.equal(tooltip.reason, 'visibility-hidden');
  assert.ok(inventory.some(function (e) { return e.reason === 'zero-size'; }));
  var hiddenInput = inventory.filter(function (e) { return e.tag === 'input'; })[0];
  assert.equal(hiddenInput.likely_role, 'form-field');
  assert.ok(!('class_names' in hiddenInput));
  assert.ok(!hiddenInput.selector_evidence.includes('csrf'),
    'hidden field id redacted from selector');
  var json = JSON.stringify(bp);
  assert.ok(!json.includes('Hidden menu link text'));
  assert.ok(!json.includes('Hidden tooltip text'));
  assert.ok(!json.includes('csrf_token'));
  assert.ok(!json.includes('csrf-field'));
  assert.ok(json.includes('Visible heading'), 'visible capture unchanged');
  var hiddenRecords = bp.confidence_summary.not_detected.filter(function (r) {
    return r.kind === 'hidden-element';
  });
  assert.equal(hiddenRecords.reduce(function (sum, r) { return sum + r.count; }, 0), 4,
    'aggregate records split by reason, counts sum to the inventory total');
  assert.deepEqual(validate(schema, bp), []);
});

/* ---------------- E5: text rules ---------------- */

test('E5 own-text rule, exact 500-char truncation flag', async function () {
  var longText = 'word '.repeat(160).trim(); /* 799 chars */
  var section = h('section', { rect: { width: 1280, height: 600 } }, [
    h('div', { attrs: { 'class': 'mixed' }, rect: { width: 600, height: 100 } },
      ['Direct text ', h('span', { text: 'nested text',
        rect: { width: 200, height: 24 } }), ' tail']),
    h('p', { attrs: { 'class': 'long' }, text: longText,
      rect: { width: 700, height: 200 } }),
    h('p', { attrs: { 'class': 'exact' }, text: 'x'.repeat(500),
      rect: { width: 700, height: 100 } })
  ]);
  var loaded = loadCapture(pageWith([section]));
  var bp = await loaded.capture.run('capture');
  var comps = allComponents(bp);
  var mixed = comps.filter(function (c) { return c.class_names.includes('mixed'); })[0];
  assert.equal(mixed.text, 'Direct text tail',
    'descendant text not duplicated onto ancestor');
  var span = mixed.children[0];
  assert.equal(span.text, 'nested text');
  var long = comps.filter(function (c) { return c.class_names.includes('long'); })[0];
  assert.equal(long.text.length, 500, 'exact truncation length');
  assert.equal(long.text_truncated, true);
  var exact = comps.filter(function (c) { return c.class_names.includes('exact'); })[0];
  assert.equal(exact.text.length, 500);
  assert.ok(!exact.text_truncated, 'exactly 500 is not truncated');
  assert.equal(bp.capture_record.caps.text.hit, true);
  assert.equal(bp.capture_record.caps.text.count, 1);
});

/* ---------------- E6: cap honesty ---------------- */

test('E6 depth and element caps recorded with counts; normal page reports none', async function () {
  var deep = h('p', { text: 'bottom', rect: { width: 100, height: 20 } });
  for (var i = 0; i < 20; i++) {
    deep = h('div', { rect: { width: 500, height: 300 } }, [deep]);
  }
  var deepBp = await loadCapture(pageWith([
    h('section', { rect: { width: 1280, height: 500 } }, [deep])
  ])).capture.run('capture');
  assert.equal(deepBp.capture_record.caps.depth.hit, true);
  assert.ok(deepBp.capture_record.caps.depth.count >= 1);
  assert.equal(deepBp.capture_record.caps.depth.limit, 14);
  assert.ok(ndByKind(deepBp, 'depth-cap'));
  assert.ok(deepBp.limitations.some(function (l) { return l.includes('depth-cap'); }));

  var kids = [];
  for (var j = 0; j < 5050; j++) {
    kids.push(h('p', { text: 'item ' + j, rect: { width: 100, height: 20 } }));
  }
  var bigBp = await loadCapture(pageWith([
    h('section', { rect: { width: 1280, height: 900 } }, kids)
  ])).capture.run('capture');
  assert.equal(bigBp.capture_record.caps.elements.hit, true);
  assert.ok(bigBp.capture_record.caps.elements.count >= 1);
  assert.equal(bigBp.capture_record.caps.elements.limit, 5000);
  assert.ok(bigBp.limitations.some(function (l) { return l.includes('element-cap'); }));

  var normalBp = await loadCapture(buildFabricatedPage()).capture.run('capture');
  Object.keys(normalBp.capture_record.caps).forEach(function (key) {
    assert.equal(normalBp.capture_record.caps[key].hit, false, key + ' not hit');
    assert.equal(normalBp.capture_record.caps[key].count, 0, key + ' count 0');
  });
});

/* ---------------- F1-F6: computed styles ---------------- */

test('F1 expanded property list: flex/grid/positioning values captured', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var props = loaded.helpers.STYLE_PROPS;
  ['min-width', 'max-width', 'min-height', 'max-height', 'top', 'right',
   'bottom', 'left', 'float', 'clear', 'flex-wrap', 'flex-grow',
   'flex-shrink', 'flex-basis', 'grid-template-columns',
   'grid-template-rows', 'grid-template-areas', 'align-self',
   'justify-self', 'justify-items', 'text-transform',
   'text-decoration-line', 'text-align', 'visibility', 'box-sizing',
   'overflow-x', 'overflow-y', 'filter', 'transition-property',
   'animation-name', 'cursor', 'background-size', 'background-position',
   'background-repeat', 'background-attachment', 'background-blend-mode',
   'text-shadow'].forEach(function (prop) {
    assert.ok(props.includes(prop), prop + ' in STYLE_PROPS');
  });

  var section = h('section', { rect: { width: 1280, height: 500 } }, [
    h('div', {
      attrs: { 'class': 'toolbar' },
      rect: { width: 1200, height: 80 },
      styles: {
        display: 'flex', 'flex-wrap': 'wrap', 'justify-content': 'space-between',
        position: 'relative', top: '10px', 'min-height': '64px',
        'max-width': '1200px', 'box-sizing': 'border-box', cursor: 'grab'
      }
    }, [
      h('div', { attrs: { 'class': 'grower' }, rect: { width: 400, height: 40 },
        styles: { 'flex-grow': '2', 'flex-shrink': '0', 'flex-basis': '240px',
          'align-self': 'center', order: '2' } })
    ]),
    h('div', {
      attrs: { 'class': 'grid' }, rect: { width: 1200, height: 300 },
      styles: {
        display: 'grid',
        'grid-template-columns': '240px 1fr 1fr',
        'grid-template-rows': '80px auto',
        'grid-template-areas': '"side main main"',
        'justify-items': 'stretch'
      }
    }, [h('div', { text: 'cell', rect: { width: 240, height: 80 },
      styles: { 'justify-self': 'start' } })])
  ]);
  var bp = await loadCapture(pageWith([section])).capture.run('capture');
  var comps = allComponents(bp);
  var toolbar = comps.filter(function (c) { return c.class_names.includes('toolbar'); })[0];
  assert.equal(toolbar.styles['flex-wrap'], 'wrap');
  assert.equal(toolbar.styles.top, '10px');
  assert.equal(toolbar.styles['min-height'], '64px');
  assert.equal(toolbar.styles['max-width'], '1200px');
  assert.equal(toolbar.styles['box-sizing'], 'border-box');
  assert.equal(toolbar.styles.cursor, 'grab');
  var grower = comps.filter(function (c) { return c.class_names.includes('grower'); })[0];
  assert.equal(grower.styles['flex-grow'], '2');
  assert.equal(grower.styles['flex-basis'], '240px');
  assert.equal(grower.styles['align-self'], 'center');
  var grid = comps.filter(function (c) { return c.class_names.includes('grid'); })[0];
  assert.equal(grid.styles['grid-template-columns'], '240px 1fr 1fr');
  assert.equal(grid.styles['grid-template-areas'], '"side main main"');
});

test('F2 per-side spacing and per-corner radius exact, shorthand kept as copy', async function () {
  var section = h('section', { rect: { width: 1280, height: 400 } }, [
    h('div', {
      attrs: { 'class': 'asym' }, rect: { width: 400, height: 200 },
      styles: {
        margin: '10px 20px 30px 40px', padding: '4px 8px 12px 16px',
        'margin-top': '10px', 'margin-right': '20px',
        'margin-bottom': '30px', 'margin-left': '40px',
        'padding-top': '4px', 'padding-right': '8px',
        'padding-bottom': '12px', 'padding-left': '16px',
        'border-radius': '4px 16px 32px 8px',
        'border-top-left-radius': '4px', 'border-top-right-radius': '16px',
        'border-bottom-right-radius': '32px', 'border-bottom-left-radius': '8px'
      }
    }, [h('p', { text: 'asym', rect: { width: 200, height: 24 } })])
  ]);
  var bp = await loadCapture(pageWith([section])).capture.run('capture');
  var asym = allComponents(bp).filter(function (c) {
    return c.class_names.includes('asym');
  })[0];
  assert.equal(asym.styles['margin-top'], '10px');
  assert.equal(asym.styles['margin-left'], '40px');
  assert.equal(asym.styles['padding-bottom'], '12px');
  assert.equal(asym.styles['border-top-left-radius'], '4px');
  assert.equal(asym.styles['border-top-right-radius'], '16px');
  assert.equal(asym.styles['border-bottom-right-radius'], '32px');
  assert.equal(asym.styles['border-bottom-left-radius'], '8px');
  assert.equal(asym.styles['border-radius'], '4px 16px 32px 8px',
    'shorthand convenience copy kept, longhands authoritative');
});

test('F3 typography set per text element, labelled Measured', async function () {
  var section = h('section', { rect: { width: 1280, height: 400 } }, [
    h('h1', {
      text: 'Display heading', rect: { width: 800, height: 72 },
      styles: {
        'font-family': 'Georgia, "Times New Roman", serif',
        'font-size': '56px', 'font-weight': '700', 'font-style': 'italic',
        'line-height': '60px', 'letter-spacing': '-1px',
        'text-transform': 'uppercase', 'text-decoration-line': 'underline',
        color: 'rgb(20, 33, 61)', opacity: '0.92',
        'text-align': 'center', 'max-width': '820px'
      }
    })
  ]);
  var bp = await loadCapture(pageWith([section])).capture.run('capture');
  var heading = allComponents(bp).filter(function (c) { return c.tag === 'h1'; })[0];
  assert.equal(heading.styles['font-family'], 'Georgia, "Times New Roman", serif');
  assert.equal(heading.styles['font-size'], '56px');
  assert.equal(heading.styles['letter-spacing'], '-1px');
  assert.equal(heading.styles['text-transform'], 'uppercase');
  assert.equal(heading.styles['text-decoration-line'], 'underline');
  assert.equal(heading.styles['text-align'], 'center');
  assert.equal(heading.styles['max-width'], '820px');
  assert.equal(heading.styles.opacity, '0.92');
  assert.equal(heading.evidence.styles, 'Measured');
});

test('F4 layered backgrounds recorded per layer in order, clip-path presence', async function () {
  var section = h('section', {
    attrs: { 'class': 'layered' }, rect: { width: 1280, height: 500 },
    styles: {
      'background-color': 'rgb(20, 33, 61)',
      'background-image':
        'linear-gradient(rgba(0, 0, 0, 0.5), rgba(0, 0, 0, 0)), ' +
        'url("/pattern.png"), url("/photo.jpg")',
      'background-size': 'cover, 120px 120px, cover',
      'background-position': 'center, left top, center bottom',
      'background-repeat': 'no-repeat, repeat, no-repeat',
      'background-attachment': 'scroll, scroll, fixed',
      'background-blend-mode': 'multiply, normal, normal',
      'clip-path': 'polygon(0 0, 100% 0, 100% 92%, 0 100%)'
    }
  }, [h('h2', { text: 'Layered', rect: { width: 400, height: 40 } })]);
  var bp = await loadCapture(pageWith([section])).capture.run('capture');
  var layered = allComponents(bp).filter(function (c) {
    return c.class_names.includes('layered');
  })[0];
  assert.equal(layered.background.color, 'rgb(20, 33, 61)');
  assert.equal(layered.background.layers.length, 3);
  assert.match(layered.background.layers[0].image, /linear-gradient/);
  assert.equal(layered.background.layers[0].blend_mode, 'multiply');
  assert.equal(layered.background.layers[1].image, 'url("/pattern.png")');
  assert.equal(layered.background.layers[1].size, '120px 120px');
  assert.equal(layered.background.layers[1].repeat, 'repeat');
  assert.equal(layered.background.layers[2].attachment, 'fixed');
  assert.equal(layered.background.layers[2].position, 'center bottom');
  assert.match(layered.background.clip_path, /polygon/);
  assert.equal(layered.evidence.background, 'Measured');
  assert.ok(bp.assets.some(function (a) { return a.url === '/pattern.png'; }));
  assert.ok(bp.assets.some(function (a) { return a.url === '/photo.jpg'; }));
});

test('F5 border and shadow detail exact, inset and multi-layer', async function () {
  var section = h('section', { rect: { width: 1280, height: 400 } }, [
    h('div', {
      attrs: { 'class': 'card' }, rect: { width: 400, height: 240 },
      styles: {
        'border-top-width': '1px', 'border-right-width': '2px',
        'border-bottom-width': '3px', 'border-left-width': '4px',
        'border-top-style': 'solid', 'border-right-style': 'dashed',
        'border-bottom-style': 'solid', 'border-left-style': 'dotted',
        'border-top-color': 'rgb(1, 2, 3)', 'border-left-color': 'rgb(4, 5, 6)',
        'box-shadow': 'inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 12px 32px rgba(10, 16, 32, 0.35)',
        'text-shadow': '0 1px 2px rgba(0, 0, 0, 0.4)'
      }
    }, [h('p', { text: 'card', rect: { width: 200, height: 24 } })])
  ]);
  var bp = await loadCapture(pageWith([section])).capture.run('capture');
  var card = allComponents(bp).filter(function (c) {
    return c.class_names.includes('card');
  })[0];
  assert.equal(card.styles['border-right-width'], '2px');
  assert.equal(card.styles['border-left-style'], 'dotted');
  assert.equal(card.styles['border-top-color'], 'rgb(1, 2, 3)');
  assert.equal(card.styles['box-shadow'],
    'inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 12px 32px rgba(10, 16, 32, 0.35)');
  assert.equal(card.styles['text-shadow'], '0 1px 2px rgba(0, 0, 0, 0.4)');
});

test('F6 normalization: none/auto/transparent/zero kept, absence means Not Detected', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var styles = loaded.helpers.stylesOf({
    getPropertyValue: function (prop) {
      var values = {
        'max-width': 'none', top: 'auto', 'background-color': 'transparent',
        'margin-top': '0px', 'flex-wrap': 'nowrap', opacity: ''
      };
      return values[prop] || '';
    }
  });
  assert.deepEqual(styles, {
    'max-width': 'none', top: 'auto', 'background-color': 'transparent',
    'margin-top': '0px', 'flex-wrap': 'nowrap'
  }, 'none/auto/transparent/zero kept verbatim; empty value absent');

  var bp = await loaded.capture.run('capture');
  var hero = bp.pages[0].sections[0].root;
  assert.equal(hero.styles['max-width'], 'none');
  assert.equal(hero.styles.top, 'auto');
  assert.equal(hero.styles['background-image'], 'none');
  var heading = hero.children[0];
  assert.equal(heading.styles['background-color'], 'rgba(0, 0, 0, 0)',
    'transparent computed color kept, not omitted');
  assert.equal(Object.keys(hero.styles).length,
    loaded.helpers.STYLE_PROPS.length,
    'every listed property present on the fabricated page');
});

test('F1 Blueprint size on the fabricated page measured and bounded', async function () {
  var bp = await loadCapture(buildFabricatedPage()).capture.run('capture');
  var bytes = JSON.stringify(bp).length;
  /* Recorded in schemas/README.md (2026-12-10): 209,741 bytes
   * compact after Groups J/K/L, ~221 KB after Groups M/N/O
   * (detection/structure/overlays/interactions are page-level
   * records, not per-component). Phase 4 Group J adds the css
   * QA counts field and note wording to capture_qa (measured
   * 235,018 bytes), so the bound moves deliberately to 240,000.
   * PF7-009 adds five carousel-behaviour computed props
   * (scroll-snap-type/align, scroll-behavior, touch-action,
   * overscroll-behavior-x) per component, measured 244,603
   * bytes, so the bound moves deliberately to 250,000.
   * PF7-047 adds measurement-hardening computed props
   * per component, measured 263,181 bytes, bound moves
   * deliberately to 275,000.
   * The bound catches silent bloat regressions, not exact
   * bytes. */
  assert.ok(bytes > 50000, 'size sanity: ' + bytes);
  assert.ok(bytes < 275000, 'no silent bloat: ' + bytes + ' bytes');
  assert.deepEqual(validate(schema, bp), []);
});

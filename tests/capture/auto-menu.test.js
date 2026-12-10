'use strict';
/* Auto-menu add-on (owner order 2026-12-10, D3 reversed for menu
 * toggles only; Device View preview deferred by owner, not built).
 * Fabricated descriptors/runners and local fixtures only (LV, not
 * CV); no client site, no form values or secrets. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var autoMenu = require('../../extension/auto-menu.js');

function confidentDescriptor(overrides) {
  return Object.assign({
    candidate_index: 0,
    selector_evidence: 'header > button.menu-toggle',
    tag: 'button', type: 'button', role: null,
    classes: ['menu-toggle', 'hamburger-toggle'],
    id_attr: null,
    aria_expanded: false, aria_controls: 'mobile-menu',
    aria_haspopup: null, aria_label: 'Open menu', text: 'Menu',
    title: null, href_kind: 'none', in_form: false,
    in_header: true, in_nav: false, visible: true,
    disabled: false,
    bbox: { x: 300, y: 10, width: 64, height: 40 },
    panel_exists: true, panel_visible: false,
    panel_selector_evidence: 'nav#mobile-menu'
  }, overrides || {});
}

test('B1 confident hamburger: aria + class + header signals select one toggle', function () {
  var rec = autoMenu.selectToggle([confidentDescriptor()],
    { width: 375 });
  assert.equal(rec.status, 'confident');
  assert.equal(rec.evidence, 'Measured');
  assert.equal(rec.confidence_level, 'High');
  assert.equal(rec.selected.selector_evidence,
    'header > button.menu-toggle');
  assert.ok(rec.selected.score >= autoMenu.CONFIDENT_SCORE);
  assert.ok(rec.selected.signals.some(function (s) {
    return s.includes('aria-expanded');
  }));
  assert.ok(rec.selected.signals.some(function (s) {
    return s.includes('aria-controls');
  }));
  assert.ok(rec.selected.identification.includes('Identified by'));
});

test('B1 class-only toggle without ARIA can still be confident in header', function () {
  var rec = autoMenu.selectToggle([confidentDescriptor({
    aria_expanded: null, aria_controls: null, panel_exists: false,
    panel_visible: null, panel_selector_evidence: null
  })], { width: 768 });
  assert.equal(rec.status, 'confident');
  assert.equal(rec.confidence_level, 'Medium');
});

test('B1 weak candidate below threshold is Not Detected, never guess-clicked', function () {
  var rec = autoMenu.selectToggle([confidentDescriptor({
    classes: ['icon-btn'], aria_expanded: null,
    aria_controls: null, aria_label: null, text: '',
    panel_exists: false, panel_visible: null
  })], { width: 375 });
  assert.equal(rec.status, 'not-detected');
  assert.equal(rec.evidence, 'Not Detected');
  assert.equal(rec.selected, null);
  assert.match(rec.reason, /below the confident threshold/);
  assert.match(rec.reason, /nothing was guess-clicked/);
});

test('B1 two equally strong toggles are ambiguous and neither is selected', function () {
  var a = confidentDescriptor({ candidate_index: 0 });
  var b = confidentDescriptor({
    candidate_index: 1,
    selector_evidence: 'header > button.nav-toggle',
    classes: ['nav-toggle']
  });
  var rec = autoMenu.selectToggle([a, b], { width: 480 });
  assert.equal(rec.status, 'ambiguous');
  assert.equal(rec.confidence_level, 'Low');
  assert.equal(rec.selected, null);
  assert.match(rec.reason, /neither was clicked/);
});

test('B1 no candidates is Not Detected with reason', function () {
  var rec = autoMenu.selectToggle([], { width: 375 });
  assert.equal(rec.status, 'not-detected');
  assert.equal(rec.evidence, 'Not Detected');
  assert.match(rec.reason, /No menu toggle candidate/);
});

test('B2 links are refused even with perfect toggle signals', function () {
  var rec = autoMenu.selectToggle([confidentDescriptor({
    tag: 'a', type: null, href_kind: 'path'
  })], { width: 375 });
  assert.equal(rec.status, 'not-detected');
  assert.equal(rec.selected, null);
  assert.ok(rec.refused[0].refusal_reasons.some(function (r) {
    return r.includes('link element');
  }));
});

test('B2 submit, form controls and in-form buttons are refused', function () {
  [
    confidentDescriptor({ type: 'submit' }),
    confidentDescriptor({ tag: 'input', type: 'button' }),
    confidentDescriptor({ in_form: true }),
    confidentDescriptor({ tag: 'select', type: null })
  ].forEach(function (d) {
    var scored = autoMenu.scoreCandidate(d);
    assert.equal(scored.refused, true, JSON.stringify(d.tag));
  });
});

test('B2 consent, login, purchase and search patterns are refused', function () {
  ['Accept all cookies', 'Log in', 'Add to cart', 'Search',
   'Checkout', 'Subscribe'].forEach(function (label) {
    var scored = autoMenu.scoreCandidate(confidentDescriptor({
      aria_label: label, text: label
    }));
    assert.equal(scored.refused, true, label);
    assert.ok(scored.refusal_reasons.some(function (r) {
      return r.includes('never-click pattern');
    }), label);
  });
});

test('B2 invisible, disabled and already-expanded candidates are refused', function () {
  assert.equal(autoMenu.scoreCandidate(
    confidentDescriptor({ visible: false })).refused, true);
  assert.equal(autoMenu.scoreCandidate(
    confidentDescriptor({ disabled: true })).refused, true);
  assert.equal(autoMenu.scoreCandidate(
    confidentDescriptor({ aria_expanded: true })).refused, true);
});

test('B3 detection record shape: signals, confidence, evidence, refusals', function () {
  var rec = autoMenu.selectToggle([
    confidentDescriptor(),
    confidentDescriptor({
      candidate_index: 1, tag: 'a', href_kind: 'fragment',
      selector_evidence: 'header > a.login',
      aria_label: 'Log in', text: 'Log in'
    })
  ], { width: 600 });
  assert.equal(rec.method, 'auto-toggle-detection');
  assert.equal(rec.test_width, 600);
  assert.equal(rec.candidate_count, 2);
  assert.equal(rec.eligible_count, 1);
  assert.equal(rec.refused.length, 1);
  assert.ok(Array.isArray(rec.candidates));
  assert.ok(rec.candidates[0].signals.length >= 4);
  assert.equal(rec.selected.aria_controls, 'mobile-menu');
  /* No full href ever travels in the record. */
  assert.ok(!JSON.stringify(rec).includes('href_kind'));
});

test('B collapsed widths are tablet and below only', function () {
  assert.equal(autoMenu.isCollapsedWidth(1024), true);
  assert.equal(autoMenu.isCollapsedWidth(375), true);
  assert.equal(autoMenu.isCollapsedWidth(1200), false);
  assert.equal(autoMenu.isCollapsedWidth(1440), false);
});

/* ---- C1 page-side modes over the hand-rolled DOM stub ---- */
var domStub = require('./dom-stub');
var loadCapture = require('./load-capture').loadCapture;

function togglePage() {
  var h = domStub.h;
  var clicks = [];
  var panel = h('nav', {
    attrs: { id: 'mobile-menu', 'class': 'mobile-panel' },
    styles: { display: 'none' },
    rect: { left: 0, top: 60, width: 375, height: 180 }
  }, [
    h('a', { attrs: { href: '#services' }, text: 'Services' }),
    h('a', { attrs: { href: '#work' }, text: 'Work' })
  ]);
  var toggle = h('button', {
    attrs: {
      'class': 'menu-toggle hamburger-toggle', type: 'button',
      'aria-expanded': 'false', 'aria-controls': 'mobile-menu',
      'aria-label': 'Open menu'
    },
    rect: { left: 300, top: 10, width: 64, height: 40 },
    text: 'Menu',
    props: {
      click: function () {
        clicks.push('toggle');
        var open = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(open));
        panel._styles.display = open ? 'block' : 'none';
      }
    }
  });
  var login = h('a', {
    attrs: { href: '/login', 'class': 'login-link' },
    text: 'Log in',
    props: { click: function () { clicks.push('login'); } }
  });
  var header = h('header', { attrs: { 'class': 'site-header' } },
    [login, toggle]);
  var main = h('main', {}, [h('h1', { text: 'Fixture' })]);
  var doc = domStub.makeDocument([header, panel, main]);
  var win = domStub.makeWindow(doc, { innerWidth: 375 });
  return {
    page: { document: doc, window: win },
    clicks: clicks, toggle: toggle, panel: panel
  };
}

test('C1 candidates mode describes toggle and refused login, clicks nothing', async function () {
  var built = togglePage();
  var loaded = loadCapture(built.page);
  var result = await loaded.capture.run('menu-toggle-candidates');
  assert.equal(built.clicks.length, 0);
  var toggle = result.candidates.filter(function (c) {
    return c.tag === 'button';
  })[0];
  assert.ok(toggle);
  assert.equal(toggle.aria_expanded, false);
  assert.equal(toggle.aria_controls, 'mobile-menu');
  assert.equal(toggle.panel_exists, true);
  assert.equal(toggle.panel_visible, false);
  assert.equal(toggle.in_header, true);
  var rec = autoMenu.selectToggle(result.candidates,
    { width: 375 });
  assert.equal(rec.status, 'confident');
  assert.equal(rec.selected.candidate_index,
    toggle.candidate_index);
  var login = result.candidates.filter(function (c) {
    return c.tag === 'a';
  })[0];
  assert.equal(login.href_kind, 'path');
  assert.ok(!JSON.stringify(result).includes('/login'),
    'full href never recorded');
});

test('C1 click mode clicks only the selected toggle, open then close verified', async function () {
  var built = togglePage();
  var loaded = loadCapture(built.page);
  var candidates = await loaded.capture.run(
    'menu-toggle-candidates');
  var rec = autoMenu.selectToggle(candidates.candidates,
    { width: 375 });
  var opened = await loaded.capture.run('menu-toggle-click', {
    candidate_index: rec.selected.candidate_index,
    expect: 'open'
  });
  assert.equal(opened.clicked, true);
  assert.equal(opened.before.aria_expanded, false);
  assert.equal(opened.after.aria_expanded, true);
  assert.equal(opened.after.panel_visible, true);
  assert.equal(opened.navigated, false);
  var state = await loaded.capture.run('menu-toggle-state', {
    candidate_index: rec.selected.candidate_index
  });
  assert.equal(state.aria_expanded, true);
  assert.equal(state.panel_visible, true);
  var pageCapture = await loaded.capture.run('open-state', {});
  assert.ok(pageCapture.states.length >= 1,
    'open panel captured by existing open-state mode');
  var closed = await loaded.capture.run('menu-toggle-click', {
    candidate_index: rec.selected.candidate_index,
    expect: 'close'
  });
  assert.equal(closed.clicked, true);
  assert.equal(closed.after.aria_expanded, false);
  assert.equal(closed.after.panel_visible, false);
  assert.deepEqual(built.clicks, ['toggle', 'toggle'],
    'only the toggle was ever clicked');
  var cleanup = await loaded.capture.run('menu-toggle-cleanup');
  assert.ok(cleanup.removed >= 1);
  assert.equal(built.toggle.getAttribute(
    'data-pixelforge-toggle-candidate'), null);
});

test('C1 click mode refuses a link candidate page-side', async function () {
  var built = togglePage();
  var loaded = loadCapture(built.page);
  var candidates = await loaded.capture.run(
    'menu-toggle-candidates');
  var login = candidates.candidates.filter(function (c) {
    return c.tag === 'a';
  })[0];
  var result = await loaded.capture.run('menu-toggle-click', {
    candidate_index: login.candidate_index, expect: 'open'
  });
  assert.equal(result.clicked, false);
  assert.match(result.refusal_reason, /never auto-clicked/);
  assert.equal(built.clicks.length, 0);
});

/* ---- C2/C3/C4/E1 fabricated responsive pass ---- */
var responsive = require('../../extension/responsive.js');
var harness = require('./responsive-harness');
var validate = require('./schema-validator').validate;
var schema = JSON.parse(fs.readFileSync(path.join(__dirname,
  '..', '..', 'schemas', 'blueprint.schema.json'), 'utf8'));
globalThis.PixelForgeAutoMenu = autoMenu;

function autoRunner(layout, behavior) {
  behavior = behavior || {};
  var base = harness.scriptedRunner(layout);
  var state = { open: false, url: 'http://localhost:8931/fixture.html',
    clicks: [], modes: [] };
  function runner(tabId, mode, opts) {
    state.modes.push(mode);
    if (mode === 'menu-toggle-candidates') {
      var candidates = behavior.candidates
        ? behavior.candidates()
        : [confidentDescriptor()];
      return Promise.resolve({
        candidates: candidates,
        candidate_count: candidates.length,
        viewport: { width: opts.requested_width, height: 800 },
        url: state.url, evidence: 'Measured'
      });
    }
    if (mode === 'open-state-probe') {
      return Promise.resolve({
        signature: state.open ? 'open' : 'closed',
        kinds: state.open ? ['mobile-nav'] : []
      });
    }
    if (mode === 'menu-toggle-click') {
      state.clicks.push(opts.expect);
      var before = {
        aria_expanded: state.open, panel_visible: state.open,
        url: state.url
      };
      if (opts.expect === 'open' && behavior.navigate) {
        state.url = 'http://localhost:8931/other.html';
      } else if (opts.expect === 'open') {
        state.open = true;
      } else if (opts.expect === 'close' &&
          !behavior.closeFails) {
        state.open = false;
      }
      if (behavior.onClick) behavior.onClick(opts.expect, state);
      return Promise.resolve({
        clicked: true, candidate_index: opts.candidate_index,
        selector_evidence: 'header > button.menu-toggle',
        expect: opts.expect, before: before,
        after: {
          aria_expanded: state.open,
          panel_visible: state.open, url: state.url
        },
        navigated: before.url !== state.url,
        evidence: 'Measured'
      });
    }
    if (mode === 'menu-toggle-state') {
      return Promise.resolve({
        found: true, candidate_index: opts.candidate_index,
        selector_evidence: 'header > button.menu-toggle',
        aria_expanded: state.open, panel_visible: state.open,
        url: state.url,
        open_state_signature: state.open ? 'open' : 'closed',
        open_state_kinds: state.open ? ['mobile-nav'] : [],
        evidence: 'Measured'
      });
    }
    if (mode === 'menu-toggle-cleanup') {
      return Promise.resolve({ removed: 1 });
    }
    if (mode === 'open-state') {
      if (behavior.openStateError) {
        return Promise.reject(new Error('fabricated capture error'));
      }
      return Promise.resolve({
        status: state.open ? 'captured' : 'no-open-state-detected',
        states: state.open ? [{
          kind: 'mobile-nav',
          selector_evidence: 'body > nav#mobile-menu',
          trigger: {
            selector_evidence: 'header > button.menu-toggle',
            aria_expanded: 'true', aria_controls: 'mobile-menu'
          },
          bbox: { x: 0, y: 60, width: 375, height: 180 },
          structure: { link_count: 3, links: [] },
          evidence: 'Measured', confidence_level: 'Medium'
        }] : [],
        viewport: { width: 375, height: 800 },
        scroll: { x: 0, y: 0 }, changed_mid_capture: false
      });
    }
    return base(tabId, mode, opts);
  }
  runner.state = state;
  runner.calls = base.calls;
  return runner;
}

async function fabricatedBlueprint() {
  return loadCapture(
    require('./fabricated-page').buildFabricatedPage())
    .capture.run('capture');
}
function layoutFor(bp, widths) {
  var selectors = [bp.header].concat(bp.pages[0].sections,
    [bp.footer]).map(function (r) {
      return r.dom_root.selector_evidence;
    });
  var layout = {};
  widths.forEach(function (w) {
    layout[w] = selectors.map(function (selector, index) {
      return harness.rootEntry(index, { width: w }, selector);
    });
  });
  return layout;
}
function autoShot(width) {
  return Promise.resolve({
    id: 'shot-state-auto-' + width, type: 'state',
    status: 'captured', evidence: 'Measured',
    confidence_level: 'Medium', method: 'CDP-emulation',
    viewport: { width: width, height: 800,
      device_pixel_ratio: 1 },
    test_width: width, section_id: null, component_id: null,
    bbox: null, crop: null,
    image: { width: width, height: 800, format: 'png',
      bytes: 100 },
    storage: { kind: 'indexeddb', ref: 'shot:x:auto-' + width,
      stored: true, bytes: 100 },
    normalization_ref: 'norm-auto-' + width,
    seams: [], sticky_interference: [],
    captured_at: '2026-12-10T00:00:00.000Z', reason: null,
    state: 'auto-opened', state_name: 'auto-menu-' + width,
    state_kind: 'mobile-nav'
  });
}

test('E1/C2/C3 one scan: desktop/tablet/mobile, auto menu captured+closed+screenshotted', async function () {
  var bp = await fabricatedBlueprint();
  var widths = [1440, 1024, 768, 375];
  var runner = autoRunner(layoutFor(bp, widths));
  var fake = harness.fakeChromeDebugger();
  var restore = harness.installFakeChrome(fake);
  try {
    await responsive.captureWidths(1, runner, bp, null, {
      sleep: harness.instantSleep, settlePollMs: 0,
      ladderOverride: widths,
      autoMenuModule: autoMenu,
      captureAutoMenuScreenshot: function (width) {
        return autoShot(width);
      },
      restoreUrl: function () { return Promise.resolve(); }
    });
  } finally { restore(); }
  var rc = bp.responsive_capture;
  assert.equal(rc.status, 'complete');
  assert.deepEqual(rc.tested_widths, widths);
  var attempts = rc.open_states.auto_attempts;
  assert.deepEqual(attempts.map(function (a) {
    return a.test_width;
  }), [1024, 768, 375], 'collapsed widths attempted');
  assert.ok(attempts.every(function (a) {
    return a.status === 'captured' && a.close_verified === true;
  }));
  assert.equal(rc.open_states.captures.length, 3);
  rc.open_states.captures.forEach(function (capture) {
    assert.equal(capture.method, 'auto-toggle');
    assert.equal(capture.extension_clicked, true);
    assert.equal(capture.user_opened, false);
    assert.equal(capture.opened_by, 'pixelforge-auto-toggle');
    assert.equal(capture.close_verified, true);
    assert.ok(capture.detection.selected.signals.length >= 4);
    assert.ok(capture.screenshot_id.startsWith('shot-state-auto-'));
    assert.ok(capture.screenshot_refs.length >= 1);
  });
  assert.equal(rc.open_states.extension_clicked, true);
  assert.equal(rc.open_states.user_opened_only, false);
  assert.match(rc.open_states.reason, /auto-opened menu/);
  var desktop = rc.per_width.filter(function (r) {
    return r.requested_width === 1440;
  })[0];
  assert.equal(desktop.auto_menu.status, 'not-attempted');
  assert.equal(runner.state.open, false, 'menu left closed');
  assert.deepEqual(runner.state.clicks,
    ['open', 'close', 'open', 'close', 'open', 'close'],
    'only toggle open/close clicks');
  assert.equal(rc.cleanup.emulation_cleared, true);
  assert.equal(rc.cleanup.detached, true);
  assert.equal(rc.cleanup.auto_menus_closed, true);
  assert.ok(fake.calls.some(function (c) {
    return c.method === 'Emulation.clearDeviceMetricsOverride';
  }));
  assert.ok(fake.calls.some(function (c) {
    return c.method === 'detach';
  }));
  var summary = responsive.responsiveCompletionSummary(bp)
    .join(' ');
  assert.match(summary, /Mobile\/tablet menu: 3 open-menu/);
  assert.deepEqual(validate(schema, bp, schema), [],
    'auto-menu Blueprint is schema-valid');
  /* Manual Capture Open State still works after auto captures. */
  var manualRunner = function (tabId, mode) {
    if (mode === 'open-state-probe') {
      return Promise.resolve({ signature: 'manual' });
    }
    if (mode === 'open-state') {
      return Promise.resolve({
        status: 'captured',
        states: [{ kind: 'accordion',
          selector_evidence: 'body > div.accordion',
          trigger: { selector_evidence: 'body > button.acc' } }],
        viewport: { width: 375, height: 800 },
        scroll: { x: 0, y: 0 }, changed_mid_capture: false
      });
    }
    return Promise.reject(new Error('unknown ' + mode));
  };
  var manual = await responsive.captureOpenState(
    1, manualRunner, bp, { stateName: 'FAQ' });
  assert.equal(manual.method, 'user-opened');
  assert.equal(manual.extension_clicked, false);
  assert.equal(bp.responsive_capture.open_states.captures.length, 4);
  assert.match(bp.responsive_capture.open_states.reason,
    /1 user-opened/);
});

test('C2 no-toggle and ambiguous: Not Detected, zero clicks', async function () {
  for (const behavior of [
    { candidates: function () { return []; } },
    { candidates: function () {
        return [confidentDescriptor(),
          confidentDescriptor({ candidate_index: 1,
            selector_evidence: 'header > button.nav-toggle',
            classes: ['nav-toggle'] })];
      } }
  ]) {
    var bp = await fabricatedBlueprint();
    var widths = [1024, 375];
    var runner = autoRunner(layoutFor(bp, widths), behavior);
    var fake = harness.fakeChromeDebugger();
    var restore = harness.installFakeChrome(fake);
    try {
      await responsive.captureWidths(1, runner, bp, null, {
        sleep: harness.instantSleep, settlePollMs: 0,
        ladderOverride: widths, autoMenuModule: autoMenu
      });
    } finally { restore(); }
    assert.equal(runner.state.clicks.length, 0);
    assert.equal(
      bp.responsive_capture.open_states.captures.length, 0);
    assert.ok(bp.responsive_capture.open_states.auto_attempts
      .every(function (a) {
        return a.status === 'not-detected' ||
          a.status === 'ambiguous';
      }));
    assert.equal(bp.responsive_capture.cleanup.detached, true);
  }
});

test('C2 navigating toggle: abort, record, restore, no capture', async function () {
  var bp = await fabricatedBlueprint();
  var widths = [375];
  var runner = autoRunner(layoutFor(bp, widths),
    { navigate: true });
  var restored = [];
  var fake = harness.fakeChromeDebugger();
  var restore = harness.installFakeChrome(fake);
  try {
    await responsive.captureWidths(1, runner, bp, null, {
      sleep: harness.instantSleep, settlePollMs: 0,
      ladderOverride: widths, autoMenuModule: autoMenu,
      restoreUrl: function (tabId, url) {
        restored.push(url);
        runner.state.url = url;
        return Promise.resolve();
      }
    });
  } finally { restore(); }
  var attempt = bp.responsive_capture.open_states
    .auto_attempts[0];
  assert.equal(attempt.status, 'navigation-aborted');
  assert.equal(attempt.navigation.restored, true);
  assert.deepEqual(restored,
    ['http://localhost:8931/fixture.html']);
  assert.equal(bp.responsive_capture.open_states.captures.length, 0);
  assert.match(attempt.reason, /aborted/);
  assert.equal(bp.responsive_capture.cleanup.detached, true);
  assert.equal(bp.responsive_capture.cleanup
    .emulation_cleared, true);
});

test('C2 close failure is recorded unverified after one retry', async function () {
  var runner = autoRunner({}, { closeFails: true });
  var attempt = await responsive.captureAutoMenuAtWidth(
    1, runner, 375, {
      autoMenuModule: autoMenu,
      sleep: harness.instantSleep, settlePollMs: 0
    }, {});
  assert.equal(attempt.status, 'captured-close-unverified');
  assert.equal(attempt.close_verified, false);
  assert.equal(attempt.close_retry, true);
  assert.deepEqual(runner.state.clicks,
    ['open', 'close', 'close']);
});

test('C4 cancel and error after open still close the menu', async function () {
  var cancelled = false;
  var runner1 = autoRunner({}, {
    onClick: function (expect) {
      if (expect === 'open') cancelled = true;
    }
  });
  var attempt1 = await responsive.captureAutoMenuAtWidth(
    1, runner1, 375, {
      autoMenuModule: autoMenu,
      sleep: harness.instantSleep, settlePollMs: 0,
      isCancelled: function () { return cancelled; }
    }, {});
  assert.equal(attempt1.status, 'cancelled');
  assert.equal(runner1.state.open, false);
  assert.deepEqual(runner1.state.clicks, ['open', 'close']);

  var runner2 = autoRunner({}, { openStateError: true });
  var attempt2 = await responsive.captureAutoMenuAtWidth(
    1, runner2, 375, {
      autoMenuModule: autoMenu,
      sleep: harness.instantSleep, settlePollMs: 0
    }, {});
  assert.equal(attempt2.status, 'error');
  assert.equal(runner2.state.open, false);
  assert.deepEqual(runner2.state.clicks, ['open', 'close']);
});

test('C4 cancel mid-scan: partial kept, emulation cleared, detached, menu closed', async function () {
  var bp = await fabricatedBlueprint();
  var widths = [1440, 1024, 768, 375];
  var runner = autoRunner(layoutFor(bp, widths));
  var cancel = false;
  var fake = harness.fakeChromeDebugger();
  var restore = harness.installFakeChrome(fake);
  try {
    await assert.rejects(
      responsive.captureWidths(1, runner, bp, null, {
        sleep: harness.instantSleep, settlePollMs: 0,
        ladderOverride: widths, autoMenuModule: autoMenu,
        isCancelled: function () { return cancel; },
        captureAutoMenuScreenshot: function (width) {
          cancel = true;
          return autoShot(width);
        }
      }),
      function (err) { return err.code === 'PF_CANCELLED'; });
  } finally { restore(); }
  var rc = bp.responsive_capture;
  assert.equal(rc.status, 'cancelled');
  assert.equal(runner.state.open, false);
  assert.equal(rc.cleanup.emulation_cleared, true);
  assert.equal(rc.cleanup.detached, true);
  assert.equal(rc.cleanup.auto_menus_closed, true);
  assert.ok(rc.open_states.auto_attempts.length >= 1);
});

test('C3 prompt device table and lines mention auto-captured menu', async function () {
  global.window = globalThis;
  global.PixelForgeMapper = require('../../extension/mapper.js');
  require('../../extension/knowledge/pack-knowledge.js');
  for (var i = 1; i <= 15; i++) /* chunk count synced with PF_PACK.knowledge_files (Phase 3 C) */ {
    require('../../extension/knowledge/pack-widgets-' + i + '.js');
  }
  var promptGen = require('../../extension/prompt-generator.js');
  var bp = await fabricatedBlueprint();
  var widths = [1440, 1024, 768, 375];
  var runner = autoRunner(layoutFor(bp, widths));
  var fake = harness.fakeChromeDebugger();
  var restore = harness.installFakeChrome(fake);
  try {
    await responsive.captureWidths(1, runner, bp, null, {
      sleep: harness.instantSleep, settlePollMs: 0,
      ladderOverride: widths, autoMenuModule: autoMenu,
      captureAutoMenuScreenshot: function (width) {
        return autoShot(width);
      }
    });
  } finally { restore(); }
  var md = promptGen.generate(bp, globalThis.PF_PACK);
  /* Phase 6 (G1): the header device table lives in the
   * standalone Header Builder Guide, not the main guide. */
  var headerMd = promptGen.generateHeaderGuide(bp,
    globalThis.PF_PACK);
  assert.match(headerMd, /\| Menu state \|/);
  assert.match(headerMd, /auto-opened menu captured, close verified/);
  assert.match(md, /Mobile\/tablet menu \(auto-captured\)/);
  assert.ok(!md.includes('Open states are captured only when'));
  assert.ok(!/—|–/.test(md), 'no em/en dashes in prompt');
});

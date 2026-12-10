'use strict';
/*
 * Phase 2 A2: fabricated per-width measurement harness.
 *
 * Lets Node tests drive responsive.js merge, ladder, settle, scroll
 * hygiene, failure granularity and bound/honesty records without
 * Chrome. A scripted page answers 'measure' differently per
 * emulated test width (width-to-layout map) and can simulate:
 * identity shift between widths, a root disappearing at a width, a
 * root appearing only below a width, measure failure at one width,
 * actual-width mismatch, layout that settles after changing, and
 * layout that never settles. The fake debugger records every CDP
 * call so restore/detach can be asserted on every path.
 *
 * Local fabricated data only; nothing here proves Chrome behaviour
 * (LV, not CV).
 */

function rootEntry(index, measure, selector) {
  return {
    index: index,
    selector_evidence: selector || ('body > section.root-' + index),
    measure: Object.assign({
      width: 1000, height: 200,
      padding_top: '40px', padding_right: '24px',
      padding_bottom: '40px', padding_left: '24px',
      margin_top: '0px', margin_right: '0px',
      margin_bottom: '0px', margin_left: '0px',
      gap: 'normal', flex_direction: 'row',
      font_size: '16px', line_height: '24px',
      text_align: 'start', display: 'block',
      border_radius: '0px'
    }, measure || {})
  };
}

/* Fake chrome.debugger. opts.attachError: Error to fail attach.
 * opts.failCommands: {method: Error} to fail specific CDP calls. */
function fakeChromeDebugger(opts) {
  opts = opts || {};
  var calls = [];
  var chrome = {
    runtime: { lastError: null },
    debugger: {
      attach: function (target, version, cb) {
        calls.push({ method: 'attach', version: version });
        if (opts.attachError) {
          chrome.runtime.lastError =
            { message: opts.attachError.message };
          cb();
          chrome.runtime.lastError = null;
        } else cb();
      },
      detach: function (target, cb) {
        calls.push({ method: 'detach' });
        if (cb) cb();
      },
      sendCommand: function (target, method, params, cb) {
        calls.push({ method: method, params: params || {} });
        var fail = opts.failCommands && opts.failCommands[method];
        if (fail) {
          chrome.runtime.lastError = { message: fail.message };
          cb();
          chrome.runtime.lastError = null;
        } else cb({});
      }
    }
  };
  return { chrome: chrome, calls: calls };
}

function installFakeChrome(fake) {
  var previous = global.chrome;
  global.chrome = fake.chrome;
  return function restore() {
    if (previous === undefined) delete global.chrome;
    else global.chrome = previous;
  };
}

/*
 * Scripted page runner with the three-argument shape popup and the
 * service worker use, so page-state modes are exercised.
 *
 * layoutByWidth: {width: entries | function(width) -> entries}
 *   A function may throw to simulate measure failure at that width,
 *   return shifted selectors (identity shift), omit a root
 *   (disappearing), or add one only at narrow widths (appearing).
 * opts.actualWidths: {width: actualInnerWidth} mismatch simulation.
 * opts.settleSignatures: {width: [sig, sig, ...]} probe sequence;
 *   the last signature repeats. Default settles on the second probe.
 * opts.snapshot: starting scroll position.
 * opts.failModes: {mode: Error} page-mode failures.
 * Phase 2 E-H: a layout entry may be {roots, components,
 * page_geometry} instead of a roots array; opts.componentsByWidth
 * and opts.pageGeometryByWidth supply those per width directly;
 * opts.authoredMedia is the fabricated extraction answer for the
 * 'responsive-authored-media' mode (default: captured, no rules).
 */
function scriptedRunner(layoutByWidth, opts) {
  opts = opts || {};
  var calls = [];
  var scroll = {
    x: (opts.snapshot && opts.snapshot.scroll_x) || 0,
    y: (opts.snapshot && opts.snapshot.scroll_y) || 0
  };
  var settleCounts = {};
  function runner(tabId, mode, runOpts) {
    calls.push({ mode: mode, opts: runOpts || null });
    if (opts.failModes && opts.failModes[mode]) {
      return Promise.reject(opts.failModes[mode]);
    }
    if (mode === 'responsive-scroll-snapshot') {
      return Promise.resolve({
        scroll_x: scroll.x, scroll_y: scroll.y,
        inner_width: 1280, inner_height: 800
      });
    }
    if (mode === 'responsive-prepare') {
      scroll = { x: 0, y: 0 };
      return Promise.resolve({
        scroll_x: 0, scroll_y: 0, inner_width: 1280, inner_height: 800
      });
    }
    if (mode === 'responsive-restore') {
      var snap = (runOpts && runOpts.snapshot) || {};
      scroll = { x: snap.scroll_x || 0, y: snap.scroll_y || 0 };
      return Promise.resolve({
        scroll_x: scroll.x, scroll_y: scroll.y,
        inner_width: 1280, inner_height: 800
      });
    }
    if (mode === 'responsive-settle') {
      var w = runOpts && runOpts.requested_width;
      settleCounts[w] = (settleCounts[w] || 0) + 1;
      var signatures = (opts.settleSignatures &&
        opts.settleSignatures[w]) || ['stable', 'stable'];
      var signature = signatures[Math.min(
        settleCounts[w] - 1, signatures.length - 1)];
      return Promise.resolve({
        signature: signature,
        document_height: 2000,
        root_boxes: [],
        fonts_status: opts.fontsStatus || 'ready',
        conditions: {}
      });
    }
    if (mode === 'responsive-authored-media') {
      if (opts.authoredMediaError) {
        return Promise.reject(opts.authoredMediaError);
      }
      return Promise.resolve(JSON.parse(JSON.stringify(
        opts.authoredMedia || {
          status: 'captured', evidence: 'Source',
          confidence_level: 'Medium', viewport_width: 1280,
          state: 'top-of-page', root_font_size_px: 16,
          root_font_size_basis: 'computed font-size of the ' +
            'document element at extraction time',
          sheets_total: 1, sheets_accessible: 1,
          sheets_inaccessible: 0, inaccessible_sheets: [],
          media_rules: [], conditional_rules: [],
          import_rules: [],
          caps: { sheet_cap: 200, rule_scan_cap: 20000,
            media_record_cap: 500, rules_scanned: 0,
            truncated_count: 0 },
          privacy: { declaration_values_read: false,
            stylesheet_urls_fetched: false }
        })));
    }
    if (mode === 'measure') {
      var width = runOpts && runOpts.requested_width;
      var layout = layoutByWidth[width];
      var entries;
      var components = null;
      var pageGeometry = null;
      try {
        var produced = typeof layout === 'function'
          ? layout(width) : (layout || []);
        if (produced && !Array.isArray(produced)) {
          entries = produced.roots || [];
          components = produced.components || null;
          pageGeometry = produced.page_geometry || null;
        } else {
          entries = produced;
        }
      } catch (err) {
        return Promise.reject(err);
      }
      if (!components && opts.componentsByWidth) {
        components = typeof opts.componentsByWidth === 'function'
          ? opts.componentsByWidth(width, runOpts)
          : opts.componentsByWidth[width];
      }
      if (!pageGeometry && opts.pageGeometryByWidth) {
        pageGeometry = typeof opts.pageGeometryByWidth === 'function'
          ? opts.pageGeometryByWidth(width)
          : opts.pageGeometryByWidth[width];
      }
      var actual = (opts.actualWidths &&
        opts.actualWidths[width] !== undefined)
        ? opts.actualWidths[width] : width;
      var scrollbar = (opts.scrollbarWidths &&
        opts.scrollbarWidths[width]) || 0;
      var response = {
        roots: JSON.parse(JSON.stringify(entries)),
        conditions: {
          requested_width: width,
          inner_width: actual,
          inner_height: width <= 767 ? 800 : 900,
          device_pixel_ratio: 1,
          scrollbar_present: scrollbar > 0,
          scrollbar_width: scrollbar,
          scroll_x: scroll.x,
          scroll_y: scroll.y,
          document_width: actual,
          document_height: 2000,
          visual_viewport_scale: 1
        }
      };
      if (components) {
        response.components = JSON.parse(
          JSON.stringify(components));
      }
      if (pageGeometry) {
        response.page_geometry = JSON.parse(
          JSON.stringify(pageGeometry));
      }
      response.root_set = {
        count: entries.length,
        root_indices: entries.map(function (e) { return e.index; }),
        selector_evidence: entries.map(function (e) {
          return e.selector_evidence || null;
        }),
        evidence: 'Measured', confidence_level: 'Medium'
      };
      return Promise.resolve(response);
    }
    return Promise.reject(new Error('scriptedRunner: unknown mode ' +
      mode));
  }
  runner.calls = calls;
  runner.scroll = function () { return { x: scroll.x, y: scroll.y }; };
  runner.settleCounts = settleCounts;
  return runner;
}

/* In-memory chrome.storage.local-shaped adapter for ladder
 * persistence tests (callback style, like the real API). */
function fakeStorage(initial) {
  var data = Object.assign({}, initial || {});
  return {
    data: data,
    get: function (keys, cb) {
      var out = {};
      (Array.isArray(keys) ? keys : [keys]).forEach(function (key) {
        if (key in data) out[key] = data[key];
      });
      if (cb) cb(out);
      return Promise.resolve(out);
    },
    set: function (values, cb) {
      Object.assign(data, values);
      if (cb) cb();
      return Promise.resolve();
    }
  };
}

/* Sleep that never actually waits, for settle-cap tests. */
function instantSleep() { return Promise.resolve(); }

module.exports = {
  rootEntry: rootEntry,
  fakeChromeDebugger: fakeChromeDebugger,
  installFakeChrome: installFakeChrome,
  scriptedRunner: scriptedRunner,
  fakeStorage: fakeStorage,
  instantSleep: instantSleep
};

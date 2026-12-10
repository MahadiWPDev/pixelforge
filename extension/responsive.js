/*
 * PixelForge: shared multi-breakpoint capture (Chrome debugger emulation).
 *
 * Used by popup.js (after Capture Page) and by the service worker (when the
 * in-page pill bar asks for a Breakpoints pass). The debugger overrides the
 * viewport at a ladder of widths; at each width the content script
 * re-measures the section roots (mode 'measure'). The merge keeps the
 * desktop values as the base and stores, per Elementor device mode, only
 * the properties that differ from the next wider mode.
 *
 * The original viewport is always restored and the debugger always
 * detached, including on errors. An attach failure throws, so the caller
 * can degrade to the base capture and note the limitation.
 *
 * No DOM access at load time: safe for the service worker (importScripts)
 * and for Node tests (module.exports at the bottom).
 */
(function (root) {
  'use strict';

  var WIDTHS = [1440, 1366, 1200, 1024, 880, 768, 600, 480, 375, 360];
  var MODES = [
    { key: 'laptop', width: 1366 },
    { key: 'tablet_extra', width: 1200 },
    { key: 'tablet', width: 1024 },
    { key: 'mobile_extra', width: 880 },
    { key: 'mobile', width: 375 }
  ];
  var MEASURE_PROPS = ['width', 'height',
    'padding_top', 'padding_right', 'padding_bottom', 'padding_left',
    'margin_top', 'margin_right', 'margin_bottom', 'margin_left',
    'gap', 'flex_direction', 'font_size', 'line_height', 'text_align',
    'display', 'border_radius'];

  function sleepMs(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function debuggerAttach(tabId) {
    return new Promise(function (resolve, reject) {
      chrome.debugger.attach({ tabId: tabId }, '1.3', function () {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve();
      });
    });
  }

  function debuggerCommand(tabId, method, params) {
    return new Promise(function (resolve, reject) {
      chrome.debugger.sendCommand({ tabId: tabId }, method, params || {}, function (result) {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve(result);
      });
    });
  }

  function debuggerDetach(tabId) {
    return new Promise(function (resolve) {
      chrome.debugger.detach({ tabId: tabId }, function () { resolve(); });
    });
  }

  /*
   * Run the width ladder against a tab. runInPage(tabId, 'measure') must
   * resolve to the content script measure list. Resolves to the byWidth
   * map. Throws when the debugger cannot attach.
   */
  async function measureWidths(tabId, runInPage) {
    await debuggerAttach(tabId);
    var byWidth = {};
    try {
      for (var i = 0; i < WIDTHS.length; i++) {
        var w = WIDTHS[i];
        await debuggerCommand(tabId, 'Emulation.setDeviceMetricsOverride', {
          width: w,
          height: w <= 767 ? 800 : 900,
          deviceScaleFactor: 1,
          mobile: w <= 767
        });
        await sleepMs(350);
        byWidth[w] = await runInPage(tabId, 'measure');
      }
    } finally {
      try { await debuggerCommand(tabId, 'Emulation.clearDeviceMetricsOverride', {}); } catch (e) { /* best effort */ }
      await debuggerDetach(tabId);
    }
    return byWidth;
  }

  /*
   * Merge a byWidth measure map into a Blueprint. breakpointsSource is
   * optional and may be PF_PACK.breakpoints or PF_KNOWLEDGE.BREAKPOINTS;
   * only labels and suffixes are read.
   */
  function mergeResponsive(blueprint, byWidth, breakpointsSource) {
    var records = [];
    if (blueprint.header) records.push(blueprint.header);
    var sections = (blueprint.pages && blueprint.pages[0] && blueprint.pages[0].sections) || [];
    sections.forEach(function (s) { records.push(s); });
    if (blueprint.footer) records.push(blueprint.footer);

    records.forEach(function (record) {
      var rootComp = record.root;
      if (!rootComp || !rootComp.measure || record.root_index === undefined) return;
      var effective = {};
      MEASURE_PROPS.forEach(function (p) { effective[p] = rootComp.measure[p]; });
      var responsive = {};
      MODES.forEach(function (mode) {
        var list = byWidth[mode.width] || [];
        var entry = null;
        for (var i = 0; i < list.length; i++) {
          if (list[i].index === record.root_index) { entry = list[i]; break; }
        }
        if (!entry || !entry.measure) return;
        var diff = {};
        MEASURE_PROPS.forEach(function (p) {
          var v = entry.measure[p];
          if (v !== undefined && String(v) !== String(effective[p])) {
            diff[p] = v;
            effective[p] = v;
          }
        });
        if (Object.keys(diff).length) responsive[mode.key] = diff;
      });
      if (Object.keys(responsive).length) {
        rootComp.responsive = responsive;
        record.responsive = responsive;
      }
    });

    var modesInfo = {};
    var modes = (breakpointsSource && breakpointsSource.modes) || {};
    Object.keys(modes).forEach(function (k) {
      var m = modes[k];
      modesInfo[k] = {
        label: m.label, suffix: m.suffix || '',
        always_on: m.always_on !== undefined ? m.always_on : !!m.is_enabled,
        max_width: m.max_width || m.value || null, min_width: m.min_width || null
      };
    });
    blueprint.responsive_capture = {
      widths: WIDTHS.slice(),
      modes: modesInfo,
      by_width: byWidth
    };
    var baseViewport = (blueprint.viewports && blueprint.viewports[0]) || null;
    blueprint.viewports = (baseViewport ? [baseViewport] : []).concat(
      WIDTHS.map(function (w) {
        return { name: 'width-' + w, width: w, note: 'Responsive pass via Chrome debugger emulation.' };
      })
    );
    blueprint.limitations = (blueprint.limitations || []).filter(function (l) {
      return l.indexOf('Single viewport base capture') !== 0;
    });
    if (!blueprint.limitations.some(function (l) { return l.indexOf('Responsive capture: geometry') === 0; })) {
      blueprint.limitations.push('Responsive capture: geometry and key styles measured at ' +
        WIDTHS.join(', ') + ' px widths and merged into Elementor device modes ' +
        '(laptop, tablet extra, tablet, mobile extra, mobile). Hover and focus states are still not captured.');
    }
  }

  async function captureWidths(tabId, runInPage, blueprint, breakpointsSource) {
    var byWidth = await measureWidths(tabId, runInPage);
    mergeResponsive(blueprint, byWidth, breakpointsSource);
    return byWidth;
  }

  var PixelForgeResponsive = {
    WIDTHS: WIDTHS,
    MODES: MODES,
    MEASURE_PROPS: MEASURE_PROPS,
    debuggerAttach: debuggerAttach,
    debuggerCommand: debuggerCommand,
    debuggerDetach: debuggerDetach,
    measureWidths: measureWidths,
    mergeResponsive: mergeResponsive,
    captureWidths: captureWidths
  };
  root.PixelForgeResponsive = PixelForgeResponsive;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeResponsive;
  }
})(typeof window !== 'undefined' ? window : globalThis);

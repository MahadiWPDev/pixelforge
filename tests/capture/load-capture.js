'use strict';
/*
 * Loads extension/content/capture.js into a Node vm context wired to the
 * hand-rolled DOM stub (owner decision D4: vm loading + minimal stub, no
 * dev-only DOM library, no new dependency).
 *
 * Two flavours:
 *   loadCapture(page)                  test harness: a CommonJS `module`
 *                                      object and a Node-shaped `process`
 *                                      are present, so capture.js exposes
 *                                      its pure helpers via module.exports
 *                                      (the A3 guarded export).
 *   loadCapture(page, { pageLike: 1 }) page-like: no module/process at
 *                                      all, exactly like a real page, so
 *                                      tests can prove the export guard is
 *                                      inert and only
 *                                      window.__pixelForgeCapture appears.
 *
 * setTimeout is immediate in the sandbox so autoScroll's dwell sleeps do
 * not slow the suite; scroll behaviour itself is still exercised.
 */
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var CAPTURE_PATH = path.join(__dirname, '..', '..', 'extension', 'content', 'capture.js');

function loadCapture(page, opts) {
  opts = opts || {};
  var sandbox = {
    window: page.window,
    document: page.document,
    CSS: {
      escape: function (value) {
        return String(value).replace(/["\\]/g, '\\$&');
      }
    },
    console: console,
    setTimeout: function (fn) { fn(); return 0; },
    URL: URL,
    URLSearchParams: URLSearchParams
  };
  if (!opts.pageLike) {
    sandbox.module = { exports: {} };
    sandbox.process = { versions: { node: process.versions.node } };
  }
  vm.createContext(sandbox);
  var code = fs.readFileSync(CAPTURE_PATH, 'utf8');
  vm.runInContext(code, sandbox, { filename: 'extension/content/capture.js' });

  /* Values returned from the vm context carry that realm's prototypes,
   * which assert/strict deepEqual rejects. Clone results through JSON:
   * the Blueprint must survive exactly that trip in Chrome messaging and
   * storage anyway, so this also proves serializability. `rawCapture`
   * keeps the untouched page API for identity/global-leak assertions. */
  function plain(value) {
    return value === undefined ? value : JSON.parse(JSON.stringify(value));
  }
  var rawCapture = page.window.__pixelForgeCapture;
  var capture = rawCapture && {
    run: function (mode, opts) { return rawCapture.run(mode, opts).then(plain); },
    armPicker: function (opts) { return plain(rawCapture.armPicker(opts)); },
    cancel: function () { return plain(rawCapture.cancel()); }
  };
  var helpers = null;
  if (sandbox.module) {
    helpers = {};
    Object.keys(sandbox.module.exports).forEach(function (name) {
      var value = sandbox.module.exports[name];
      /* newState returns a live Set, so it stays uncloned. */
      helpers[name] = typeof value === 'function' &&
          name !== 'newState' && name !== 'autoScroll' &&
          name !== 'expandCandidate' && name !== 'screenshotNormalize' &&
          name !== 'screenshotScroll'
        ? function () { return plain(value.apply(null, arguments)); }
        : value;
    });
  }
  return {
    sandbox: sandbox,
    window: page.window,
    document: page.document,
    capture: capture,
    rawCapture: rawCapture,
    helpers: helpers
  };
}

module.exports = { loadCapture: loadCapture, CAPTURE_PATH: CAPTURE_PATH };

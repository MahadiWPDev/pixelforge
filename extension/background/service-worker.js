/*
 * PixelForge service worker.
 *
 * Receives capture results from the click-to-pick section picker and
 * the pill bar. The popup closes as soon as the user clicks on the
 * page, so the picker in content/capture.js cannot return its
 * Blueprint to the popup. It sends it here instead; the worker runs
 * the Group P screenshot pass for that tab and stores the Blueprint
 * plus screenshot bytes in IndexedDB (capture-store.js, D2), where
 * popup.js picks it up on the next open. A small meta record in
 * chrome.storage.local tells an open popup that a capture landed.
 * Also serves PF_GET_CAPTURE / PF_CLEAR_CAPTURE for the pill bar,
 * which runs in page context and must not touch IndexedDB itself
 * (there it would belong to the visited site's origin).
 *
 * Message catalogue (Group S3; every payload that stores data is
 * validated first, B6):
 *   PF_CAPTURE_PROGRESS  progress for popup/pill status; never stored
 *   PF_PRE_CAPTURE_SHOT  pill asks for the pre-scroll viewport shot
 *                        (popup parity); held in memory per tab,
 *                        consumed by the next capture result
 *   PF_CAPTURE_RESULT    {blueprint} picker/pill capture; validated,
 *                        screenshot pass, stored, badge set
 *   PF_CAPTURE_ERROR     {error} picker failure note
 *   PF_GET_CAPTURE       pill reads the stored Blueprint
 *   PF_CLEAR_CAPTURE     D8 clear: Blueprint, screenshots, compare
 *   PF_CANCEL_SCREENSHOTS / PF_CANCEL_BREAKPOINTS  D3 cancel flags
 *   PF_ENSURE_CAPTURE / PF_INJECT_PROMPT_STACK / PF_RUN_BREAKPOINTS
 *
 * Storage keys (retention per D8: kept until overwritten by a newer
 * capture or deleted by Clear Stored Capture; no expiry, nothing
 * leaves the device):
 *   IndexedDB "pixelforge": blueprints/last, screenshots/<ref>
 *   chrome.storage.local: pf_last_capture (legacy fallback copy),
 *     pf_last_capture_meta (capture-landed bell for an open popup),
 *     pf_last_capture_error, pf_shot_source/pf_shot_clone (manual
 *     compare marks), pf_hifi, pf_wp_url/pf_wp_token (deferred
 *     WordPress settings, kept across clear).
 * Badge behaviour is deliberate: "1" means a picker/pill capture
 * was stored while the popup was closed; opening the popup and
 * loading it, or clearing the capture, removes the badge. Popup
 * captures do not set it because the user is already looking at
 * the result.
 */
'use strict';

/* Group P/Q modules. Guarded so Node vm tests can load this file
 * without a worker global; in Chrome importScripts always exists. */
if (typeof importScripts === 'function' &&
    typeof PixelForgeCaptureStore === 'undefined') {
  try {
    importScripts('../privacy.js', '../capture-store.js',
      '../capture-qa.js', '../screenshots.js');
  } catch (e) { /* storage falls back to chrome.storage.local */ }
}

var LAST_CAPTURE_KEY = 'pf_last_capture';
var LAST_ERROR_KEY = 'pf_last_capture_error';

/* Schema-version acceptance (Phase 1 B5, owner decision D1): additive
 * fields ship under "1.0"; old-shape and new-shape "1.0" Blueprints
 * are both accepted, a future additive 1.x is accepted, a breaking
 * 2.x or garbled version is not. Copied into popup.js, pill/pill.js
 * and content/capture.js; keep the copies identical. */
function acceptsSchemaVersion(version) {
  return typeof version === 'string' && /^1\.\d+$/.test(version);
}

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/* Blueprint validation before storage (Phase 1 B6, audit G12 flag 4).
 * Required keys are the core capture shape every accepted "1.0"
 * Blueprint carries (old shape included, per D1); the Phase 1
 * additive containers are type-checked when present so a corrupt
 * payload cannot overwrite a good stored capture. This mirrors the
 * required/type rules in schemas/blueprint.schema.json; the full
 * schema is validated in Node tests, not shipped to the worker. */
function validateBlueprint(blueprint) {
  var errors = [];
  if (!isPlainObject(blueprint)) {
    return { ok: false, errors: ['blueprint is not an object'] };
  }
  if (!acceptsSchemaVersion(blueprint.schema_version)) {
    errors.push('schema_version missing or not an accepted 1.x version');
  }
  if (typeof blueprint.capture_id !== 'string' || !blueprint.capture_id) {
    errors.push('capture_id missing or not a non-empty string');
  }
  if (!isPlainObject(blueprint.source) ||
      typeof blueprint.source.url !== 'string') {
    errors.push('source missing or source.url is not a string');
  }
  if (!Array.isArray(blueprint.viewports)) {
    errors.push('viewports missing or not an array');
  }
  if (!isPlainObject(blueprint.design_tokens)) {
    errors.push('design_tokens missing or not an object');
  }
  if (!Array.isArray(blueprint.assets)) {
    errors.push('assets missing or not an array');
  }
  if (!(blueprint.header === null || isPlainObject(blueprint.header))) {
    errors.push('header is neither null nor an object');
  }
  if (!(blueprint.footer === null || isPlainObject(blueprint.footer))) {
    errors.push('footer is neither null nor an object');
  }
  if (!Array.isArray(blueprint.pages) || !blueprint.pages.length ||
      !blueprint.pages.every(function (page) {
        return isPlainObject(page) && Array.isArray(page.sections);
      })) {
    errors.push('pages missing, empty, or a page has no sections array');
  }
  if (!Array.isArray(blueprint.limitations) ||
      !blueprint.limitations.every(function (item) {
        return typeof item === 'string';
      })) {
    errors.push('limitations missing or not an array of strings');
  }
  if ('capture_status' in blueprint &&
      ['complete', 'partial', 'cancelled'].indexOf(blueprint.capture_status) === -1) {
    errors.push('capture_status present but not complete/partial/cancelled');
  }
  ['capture_environment', 'page_geometry', 'fonts', 'interactions',
   'overlays', 'screenshots', 'elementor_environment',
   'elementor_knowledge_version', 'mapping_decisions',
   'css_translations', 'exports', 'confidence_summary',
   'capture_record', 'capture_qa'].forEach(function (key) {
    if (key in blueprint && !isPlainObject(blueprint[key])) {
      errors.push(key + ' present but not an object');
    }
  });
  if (isPlainObject(blueprint.screenshots) &&
      'entries' in blueprint.screenshots &&
      !Array.isArray(blueprint.screenshots.entries)) {
    errors.push('screenshots.entries present but not an array');
  }
  if ('landmark_detection' in blueprint &&
      !(blueprint.landmark_detection === null ||
        isPlainObject(blueprint.landmark_detection))) {
    errors.push('landmark_detection present but not an object or null');
  }
  return { ok: errors.length === 0, errors: errors };
}

chrome.runtime.onInstalled.addListener(function () {
  // Phase 0: no setup needed. Storage keys are created on first capture.
});

function captureStore() {
  return typeof PixelForgeCaptureStore !== 'undefined'
    ? PixelForgeCaptureStore.defaultStore() : null;
}

function swRunInPageWithOpts(tabId, mode, opts) {
  return chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: function (m, o) { return window.__pixelForgeCapture.run(m, o); },
    args: [mode, opts || null]
  }).then(function (results) {
    if (!results || !results.length) {
      throw new Error('No result came back from the page.');
    }
    return results[0].result;
  });
}

/* Group P screenshot pass for picker/pill captures. Per-shot
 * failures are Not Detected entries; a whole-pass failure degrades
 * to a limitation. Never fails the capture. */
var pendingPreShots = {};
var screenshotsCancelled = false;

async function runScreenshotPassForTab(tab, blueprint) {
  if (!tab || !tab.id || typeof PixelForgeScreenshots === 'undefined') {
    return;
  }
  if (blueprint.capture_status &&
      blueprint.capture_status !== 'complete') return;
  /* Consume the pill's pre-scroll viewport shot when it is fresh;
   * a stale shot from an earlier, abandoned capture is dropped
   * rather than presented as this capture's viewport. */
  var preShot = pendingPreShots[tab.id] || null;
  delete pendingPreShots[tab.id];
  if (preShot && Date.now() - preShot.requestedAt > 180000) {
    preShot = null;
  }
  screenshotsCancelled = false;
  try {
    var settings = await chrome.storage.local.get(['pf_hifi']);
    var result = await PixelForgeScreenshots.capture(
      { id: tab.id, windowId: tab.windowId }, blueprint, {
        highFidelity: !!(settings && settings.pf_hifi),
        viewportDataUrl: preShot ? preShot.dataUrl : null,
        viewportCapturedAt: preShot ? preShot.capturedAt : null,
        normalization: preShot ? preShot.normalization : null,
        isCancelled: function () { return screenshotsCancelled; },
        onProgress: function (progress) {
          try { chrome.tabs.sendMessage(tab.id, progress); }
          catch (e) { /* pill may be closed; progress is best effort */ }
        },
        runInPage: function (mode, opts) {
          return swRunInPageWithOpts(tab.id, mode, opts);
        }
      });
    if (result && result.cancelled) {
      blueprint.capture_status = 'cancelled';
      if (blueprint.capture_record) {
        blueprint.capture_record.status = 'cancelled';
        blueprint.capture_record.partial = true;
        blueprint.capture_record.cancelled_phase = 'screenshot';
      }
      blueprint.limitations = blueprint.limitations || [];
      blueprint.limitations.push('Capture was cancelled during ' +
        'the screenshot pass; this Blueprint is partial, not complete.');
    }
  } catch (err) {
    if (blueprint.capture_environment) {
      blueprint.capture_environment.screenshots_pass = 'failed';
    }
    blueprint.limitations = blueprint.limitations || [];
    blueprint.limitations.push('Screenshot pass failed (' +
      err.message + '); the Blueprint holds the base capture.');
  }
}

async function storeBlueprintEverywhere(blueprint) {
  /* Group R QA refresh last, so stored capture_qa matches the
   * Blueprint exactly as stored. */
  if (typeof PixelForgeCaptureQa !== 'undefined') {
    PixelForgeCaptureQa.applyCaptureQa(blueprint);
  }
  var store = captureStore();
  if (store) return store.saveBlueprint(blueprint);
  /* No IndexedDB module: legacy chrome.storage.local path. */
  var data = {};
  data[LAST_CAPTURE_KEY] = blueprint;
  await chrome.storage.local.set(data);
  return { stored: 'chrome-storage', error: null };
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || !message.type) return;

  /* Progress (D2) is for popup/pill status lines; never stored. */
  if (message.type === 'PF_CAPTURE_PROGRESS') return;

  if (message.type === 'PF_CAPTURE_RESULT') {
    /* Validate before storing (B6): an invalid payload stores an
     * error and leaves any previously stored capture untouched,
     * instead of persisting a corrupt Blueprint. */
    var validation = validateBlueprint(message.blueprint);
    if (!validation.ok) {
      var invalid = {};
      invalid[LAST_ERROR_KEY] =
        'Invalid Blueprint rejected and not stored: ' +
        validation.errors.join('; ');
      chrome.storage.local.set(invalid, function () {
        if (sendResponse) {
          sendResponse({ ok: false, error: invalid[LAST_ERROR_KEY] });
        }
      });
      return true;
    }
    (async function () {
      try {
        await runScreenshotPassForTab(
          sender && sender.tab, message.blueprint);
        var result = await storeBlueprintEverywhere(message.blueprint);
        chrome.action.setBadgeText({ text: '1' });
        chrome.action.setBadgeBackgroundColor({ color: '#047857' });
        if (sendResponse) {
          sendResponse({
            ok: result.stored !== 'none',
            stored: result.stored,
            error: result.error || null
          });
        }
      } catch (err) {
        if (sendResponse) {
          sendResponse({ ok: false, error: err.message });
        }
      }
    })();
    return true;
  }

  if (message.type === 'PF_GET_CAPTURE') {
    (async function () {
      try {
        var store = captureStore();
        if (store) {
          var loaded = await store.loadBlueprint();
          sendResponse({ ok: true, blueprint: loaded.blueprint });
        } else {
          var data = await chrome.storage.local.get([LAST_CAPTURE_KEY]);
          sendResponse({
            ok: true, blueprint: data[LAST_CAPTURE_KEY] || null
          });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === 'PF_CLEAR_CAPTURE') {
    /* Clear-capture control (D8/Q5) for the pill bar. */
    (async function () {
      try {
        var store = captureStore();
        var report = store ? await store.clearCapture() : null;
        if (!store) {
          await chrome.storage.local.remove(
            [LAST_CAPTURE_KEY, LAST_ERROR_KEY,
             'pf_last_capture_meta', 'pf_shot_source', 'pf_shot_clone']);
        }
        chrome.action.setBadgeText({ text: '' });
        sendResponse({ ok: true, report: report });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === 'PF_PRE_CAPTURE_SHOT') {
    /* Pill parity with the popup pre-scroll viewport shot: wait
     * for fonts/images in the page, then captureVisibleTab,
     * before the pill starts the base capture scroll. Failure is
     * not fatal; the screenshot engine retries after capture and
     * records Not Detected if that also fails. */
    var preTab = sender && sender.tab;
    if (!preTab || !preTab.id) {
      sendResponse({ ok: false, error: 'No tab for pre-capture shot.' });
      return;
    }
    (async function () {
      var normalization = null;
      try {
        normalization = await swRunInPageWithOpts(preTab.id,
          'screenshot-normalize', { timeout_ms: 3000 });
      } catch (e) { /* engine records the normalization outcome */ }
      chrome.tabs.captureVisibleTab(preTab.windowId,
        { format: 'png' }, function (dataUrl) {
          if (chrome.runtime.lastError || !dataUrl) {
            sendResponse({ ok: false,
              error: chrome.runtime.lastError
                ? chrome.runtime.lastError.message
                : 'captureVisibleTab returned no image.' });
            return;
          }
          pendingPreShots[preTab.id] = {
            dataUrl: dataUrl,
            capturedAt: new Date().toISOString(),
            normalization: normalization,
            requestedAt: Date.now()
          };
          sendResponse({ ok: true });
        });
    })();
    return true;
  }

  if (message.type === 'PF_CANCEL_SCREENSHOTS') {
    screenshotsCancelled = true;
    sendResponse({ ok: true });
    return;
  }

  if (message.type === 'PF_CAPTURE_ERROR') {
    var err = {};
    err[LAST_ERROR_KEY] = String(message.error || 'Section capture failed.');
    chrome.storage.local.set(err);
  }
});

/* ------------------------------------------------------------------ */
/* In-page pill bar support                                            */
/*                                                                     */
/* The pill bar (pill/pill.js) runs as a content script and cannot use */
/* chrome.scripting or chrome.debugger. It asks the worker instead:    */
/*   PF_ENSURE_CAPTURE     inject content/capture.js into the tab      */
/*   PF_INJECT_PROMPT_STACK inject knowledge + mapper + prompt files   */
/*   PF_RUN_BREAKPOINTS    run the debugger breakpoint pass on the     */
/*                         tab and merge it into the stored Blueprint  */
/* ------------------------------------------------------------------ */
var responsiveLoaded = false;
var packLoaded = false;
var breakpointsCancelled = false;

function ensureResponsive() {
  if (!responsiveLoaded && typeof PixelForgeResponsive === 'undefined') {
    importScripts(chrome.runtime.getURL('responsive.js'));
  }
  responsiveLoaded = true;
}

function breakpointsSource() {
  try {
    if (!packLoaded && typeof PF_PACK === 'undefined') {
      // The loader alone is enough here: this only reads PF_PACK.breakpoints,
      // which lives in the loader's core data. The widget chunks are loaded
      // in page context by PF_INJECT_PROMPT_STACK, not in the worker.
      importScripts(chrome.runtime.getURL('knowledge/pack-knowledge.js'));
    }
    packLoaded = true;
  } catch (e) { /* Labels are optional; the merge works without them. */ }
  return (typeof PF_PACK !== 'undefined' && PF_PACK.breakpoints) ? PF_PACK.breakpoints : null;
}

function swRunInPage(tabId, mode) {
  return chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: function (m) { return window.__pixelForgeCapture.run(m); },
    args: [mode]
  }).then(function (results) {
    if (!results || !results.length) throw new Error('No result came back from the page.');
    return results[0].result;
  });
}

function injectFiles(tabId, files) {
  return chrome.scripting.executeScript({ target: { tabId: tabId }, files: files });
}

async function showPill(tabId) {
  var cssText = '';
  try {
    var res = await fetch(chrome.runtime.getURL('pill/pill-ui.css'));
    cssText = await res.text();
  } catch (e) { /* The bar still renders unstyled rather than not at all. */ }
  await injectFiles(tabId, ['content/capture.js', 'pill/pill.js']);
  await chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: function (css) { return window.__pixelForgePill.show(css); },
    args: [cssText]
  });
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || !message.type) return;
  var tabId = sender && sender.tab && sender.tab.id;

  if (message.type === 'PF_ENSURE_CAPTURE') {
    if (!tabId) { sendResponse({ ok: false, error: 'No tab to inject into.' }); return; }
    injectFiles(tabId, ['content/capture.js'])
      .then(function () { sendResponse({ ok: true }); })
      .catch(function (err) { sendResponse({ ok: false, error: err.message }); });
    return true;
  }

  if (message.type === 'PF_INJECT_PROMPT_STACK') {
    if (!tabId) { sendResponse({ ok: false, error: 'No tab to inject into.' }); return; }
    injectFiles(tabId, [
      'knowledge/elementor-knowledge.js',
      'knowledge/pack-knowledge.js',
      'knowledge/pack-widgets-1.js',
      'knowledge/pack-widgets-2.js',
      'knowledge/pack-widgets-3.js',
      'knowledge/pack-widgets-4.js',
      'knowledge/pack-widgets-5.js',
      'knowledge/pack-widgets-6.js',
      'knowledge/pack-widgets-7.js',
      'knowledge/pack-widgets-8.js',
      'knowledge/pack-widgets-9.js',
      'knowledge/pack-widgets-10.js',
      'mapper.js',
      'prompt-generator.js'
    ])
      .then(function () { sendResponse({ ok: true }); })
      .catch(function (err) { sendResponse({ ok: false, error: err.message }); });
    return true;
  }

  if (message.type === 'PF_CANCEL_BREAKPOINTS') {
    /* D3: the responsive loop checks this between widths; emulation
     * clear + debugger detach run in its finally block regardless. */
    breakpointsCancelled = true;
    sendResponse({ ok: true });
    return;
  }

  if (message.type === 'PF_RUN_BREAKPOINTS') {
    if (!tabId) { sendResponse({ ok: false, error: 'No tab to run the pass on.' }); return; }
    (async function () {
      try {
        ensureResponsive();
        var store = captureStore();
        var blueprint = store
          ? (await store.loadBlueprint()).blueprint
          : (await chrome.storage.local.get([LAST_CAPTURE_KEY]))[LAST_CAPTURE_KEY];
        if (!blueprint) {
          sendResponse({ ok: false, error: 'No capture is stored yet. Run Scan Full Page first.' });
          return;
        }
        await injectFiles(tabId, ['content/capture.js']);
        breakpointsCancelled = false;
        await PixelForgeResponsive.captureWidths(tabId, swRunInPage, blueprint, breakpointsSource(), {
          isCancelled: function () { return breakpointsCancelled; },
          onProgress: function (progress) {
            try { chrome.tabs.sendMessage(tabId, progress); } catch (e) { /* best effort */ }
          }
        });
        var mergedValidation = validateBlueprint(blueprint);
        if (!mergedValidation.ok) {
          throw new Error('Merged Blueprint failed validation and was not stored: ' +
            mergedValidation.errors.join('; '));
        }
        await storeBlueprintEverywhere(blueprint);
        sendResponse({ ok: true, widths: PixelForgeResponsive.WIDTHS.slice() });
      } catch (err) {
        if (err.code === 'PF_CANCELLED') {
          try {
            var store2 = captureStore();
            var bp2 = store2
              ? (await store2.loadBlueprint()).blueprint
              : (await chrome.storage.local.get([LAST_CAPTURE_KEY]))[LAST_CAPTURE_KEY];
            if (bp2) {
              bp2.capture_status = 'cancelled';
              if (bp2.capture_record) {
                bp2.capture_record.status = 'cancelled';
                bp2.capture_record.partial = true;
                bp2.capture_record.cancelled_phase = 'debugger-responsive';
              }
              bp2.limitations = bp2.limitations || [];
              bp2.limitations.push('Breakpoints pass was cancelled; responsive data is partial and this Blueprint is marked cancelled, not complete.');
              await storeBlueprintEverywhere(bp2);
            }
          } catch (e) { /* best effort */ }
          sendResponse({ ok: false, error: 'Breakpoints capture cancelled. The stored Blueprint is marked partial/cancelled.' });
        } else {
          sendResponse({ ok: false, error: err.message });
        }
      }
    })();
    return true;
  }
});

/*
 * When the extension action is clicked in a context where no popup is
 * shown, show the pill bar directly. (With the popup configured this
 * event does not fire; the popup has its own Show PixelForge Bar button
 * doing the same thing.)
 */
if (chrome.action && chrome.action.onClicked) {
  chrome.action.onClicked.addListener(function (tab) {
    if (tab && tab.id) {
      showPill(tab.id).catch(function () { /* Page cannot be injected. */ });
    }
  });
}

/* Node test export (Phase 1 B5/B6): inert in the service worker,
 * which has no Node process or CommonJS module. */
if (typeof module !== 'undefined' && module && module.exports &&
    typeof process !== 'undefined' && process.versions && process.versions.node) {
  module.exports = {
    acceptsSchemaVersion: acceptsSchemaVersion,
    validateBlueprint: validateBlueprint
  };
}

/*
 * PixelForge service worker (Phase 0).
 *
 * One job: receive capture results from the click-to-pick section picker.
 * The popup closes as soon as the user clicks on the page, so the picker in
 * content/capture.js cannot return its Blueprint to the popup. It sends it
 * here instead, and the worker stores it in chrome.storage.local under
 * "pf_last_capture", where popup.js picks it up on the next open.
 */
'use strict';

var LAST_CAPTURE_KEY = 'pf_last_capture';
var LAST_ERROR_KEY = 'pf_last_capture_error';

chrome.runtime.onInstalled.addListener(function () {
  // Phase 0: no setup needed. Storage keys are created on first capture.
});

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || !message.type) return;

  if (message.type === 'PF_CAPTURE_RESULT' && message.blueprint) {
    var data = {};
    data[LAST_CAPTURE_KEY] = message.blueprint;
    chrome.storage.local.set(data, function () {
      if (sendResponse) sendResponse({ ok: !chrome.runtime.lastError });
    });
    chrome.action.setBadgeText({ text: '1' });
    chrome.action.setBadgeBackgroundColor({ color: '#047857' });
    return true;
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

  if (message.type === 'PF_RUN_BREAKPOINTS') {
    if (!tabId) { sendResponse({ ok: false, error: 'No tab to run the pass on.' }); return; }
    (async function () {
      try {
        ensureResponsive();
        var data = await chrome.storage.local.get([LAST_CAPTURE_KEY]);
        var blueprint = data[LAST_CAPTURE_KEY];
        if (!blueprint) {
          sendResponse({ ok: false, error: 'No capture is stored yet. Run Scan Full Page first.' });
          return;
        }
        await injectFiles(tabId, ['content/capture.js']);
        await PixelForgeResponsive.captureWidths(tabId, swRunInPage, blueprint, breakpointsSource());
        var out = {};
        out[LAST_CAPTURE_KEY] = blueprint;
        await chrome.storage.local.set(out);
        sendResponse({ ok: true, widths: PixelForgeResponsive.WIDTHS.slice() });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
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

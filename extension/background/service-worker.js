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

chrome.runtime.onMessage.addListener(function (message) {
  if (!message || !message.type) return;

  if (message.type === 'PF_CAPTURE_RESULT' && message.blueprint) {
    var data = {};
    data[LAST_CAPTURE_KEY] = message.blueprint;
    chrome.storage.local.set(data);
    chrome.action.setBadgeText({ text: '1' });
    chrome.action.setBadgeBackgroundColor({ color: '#047857' });
  }

  if (message.type === 'PF_CAPTURE_ERROR') {
    var err = {};
    err[LAST_ERROR_KEY] = String(message.error || 'Section capture failed.');
    chrome.storage.local.set(err);
  }
});

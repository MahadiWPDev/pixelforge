/*
 * PixelForge popup (Phase 0).
 *
 * Wires the pill bar in popup.html:
 *   btn-scan     -> lightweight summary of the active page
 *   btn-capture  -> full Blueprint capture (content/capture.js, mode "capture")
 *   btn-section  -> arms the click-to-pick overlay; the result is stored by the
 *                   service worker in chrome.storage.local and picked up here
 *                   the next time the popup opens (the popup closes as soon as
 *                   the user clicks on the page).
 *   btn-download -> saves the current Blueprint as a JSON file
 *   btn-prompt   -> generates the Master Build Prompt v2 (mapper.js plus
 *                   prompt-generator.js, driven by the distilled Knowledge
 *                   Pack: knowledge/pack-knowledge.js loader plus its
 *                   pack-widgets-N.js chunks) from the current Blueprint
 *                   and downloads it as pixelforge-prompt.md
 *   btn-pill     -> injects the in-page floating pill bar (pill/pill.js)
 *   chk-hifi     -> when on, Capture Page also runs the high-fidelity
 *                   CDP pass (hifi.js): matched author rules, pseudo
 *                   elements, hover and focus states, animations
 *   Capture Page also runs multi-breakpoint measurement passes through
 *   chrome.debugger viewport emulation and merges them into the Blueprint
 *   as Elementor device mode differences (responsive.js).
 *   btn-send     -> POST {wpUrl}/wp-json/pixelforge/v1/blueprint with the
 *                   X-PixelForge-Token header
 *   btn-mark-source / btn-mark-clone -> store a downscaled screenshot of the
 *                   visible tab as the source / clone side of a comparison
 *   btn-compare  -> simple Phase 0 pixel compare of the two stored
 *                   screenshots (logic in compare.js, PixelForgeCompare;
 *                   a separate manual tool, not the Group P engine)
 *   Capture Page / Scan Header / Scan Footer also run the Group P
 *   screenshot engine (screenshots.js): viewport shot at capture
 *   time, header/section/footer crops, CDP full-page when the
 *   high-fidelity toggle is on. Image bytes and the Blueprint live
 *   in IndexedDB (capture-store.js, D2); chrome.storage.local holds
 *   settings, compare marks and a small last-capture meta record.
 *   btn-clear    -> clear-capture control (D8): deletes the stored
 *                   Blueprint, screenshot bytes and compare marks.
 * Settings (wp-url, wp-token) persist in chrome.storage.local.
 */
'use strict';

var STORAGE_KEYS = {
  wpUrl: 'pf_wp_url',
  wpToken: 'pf_wp_token',
  lastCapture: 'pf_last_capture',
  shotSource: 'pf_shot_source',
  shotClone: 'pf_shot_clone',
  hifi: 'pf_hifi',
  lastCaptureMeta: 'pf_last_capture_meta'
};

/* Schema-version acceptance (Phase 1 B5, owner decision D1): additive
 * fields ship under "1.0", so old-shape and new-shape "1.0" Blueprints
 * are both accepted; a future additive 1.x is accepted, a breaking 2.x
 * or a missing/garbled version is not. Copied into pill/pill.js,
 * background/service-worker.js and content/capture.js because each
 * runs in a separate context; keep the copies identical. */
function acceptsSchemaVersion(version) {
  return typeof version === 'string' && /^1\.\d+$/.test(version);
}

/* Pre-capture controls summary lines (Group D1). Pure shaping, copied
 * into pill/pill.js; keep the copies identical. The data comes from
 * capture.js mode 'controls'. */
function captureControlsLines(controls) {
  if (!controls) return [];
  var lines = [
    'Before capture',
    'Page: ' + (controls.title || '(untitled)') + ' - ' + (controls.url || ''),
    'Mode: ' + controls.mode + '  Target: ' + controls.target,
    'Viewport: ' + (controls.viewport
      ? controls.viewport.width + ' x ' + controls.viewport.height
      : 'unknown until the page is read'),
    'High-fidelity: ' + (controls.high_fidelity ? 'on' : 'off'),
    'Will inspect: ' + (controls.data_categories || []).join('; '),
    'Never collects: ' + (controls.never_collected || []).join('; ')
  ];
  return lines;
}

/* Progress status text (Group D2). Pure shaping, copied into
 * pill/pill.js; keep the copies identical. */
function progressText(message) {
  if (!message || message.type !== 'PF_CAPTURE_PROGRESS') return '';
  var phase = message.phase;
  if (phase === 'scroll') {
    return 'Capturing ' + (message.target || 'page') + ': scrolling to load lazy content (step ' +
      (message.steps_taken || 0) + ' of up to ' + (message.max_steps || 40) + ')...';
  }
  if (phase === 'walk') {
    return 'Capturing ' + (message.target || 'page') + ': reading page structure (' +
      (message.elements_captured || 0) + ' elements' +
      (message.roots_total ? ', section ' + (message.roots_done || 0) + ' of ' + message.roots_total : '') + ')...';
  }
  if (phase === 'assemble') return 'Assembling the Blueprint (' + (message.elements_captured || 0) + ' elements)...';
  if (phase === 'screenshot') return 'Taking screenshot: ' + (message.detail || 'visible tab') + '...';
  if (phase === 'debugger-responsive') {
    return 'Measuring responsive breakpoints: ' + message.width + ' px (' +
      message.index + ' of ' + message.total + ', Chrome debugging banner is expected)...';
  }
  if (phase === 'debugger-hifi') {
    return 'High-fidelity pass: ' + (message.nodes_done || 0) + ' of ' +
      (message.nodes_total || 0) + ' key elements...';
  }
  if (phase === 'cancelled') return 'Capture cancelled during ' + (message.phase_cancelled || 'capture') + '.';
  if (phase === 'complete') return 'Capture complete.';
  return 'Capturing: ' + phase + '...';
}

var els = {};
var lastBlueprint = null;
var shotSource = null;
var shotClone = null;
var busy = false;
var cancelRequested = false;
var controlsTarget = { mode: 'capture', target: 'full page' };

document.addEventListener('DOMContentLoaded', init);

function init() {
  ['btn-scan', 'btn-capture', 'btn-section', 'btn-header', 'btn-footer',
   'btn-pick-header', 'btn-pick-footer', 'btn-cancel', 'controls',
   'btn-download', 'btn-prompt', 'btn-send',
   'btn-pill', 'chk-hifi',
   'btn-mark-source', 'btn-mark-clone', 'btn-compare', 'compare-info',
   'btn-clear',
   'compare-result', 'wp-url', 'wp-token', 'status', 'summary'].forEach(function (id) {
    els[id] = document.getElementById(id);
  });

  els['btn-scan'].addEventListener('click', onScan);
  els['btn-capture'].addEventListener('click', onCapture);
  els['btn-section'].addEventListener('click', onSection);
  els['btn-header'].addEventListener('click', function () { onScanLandmark('header'); });
  els['btn-footer'].addEventListener('click', function () { onScanLandmark('footer'); });
  els['btn-pick-header'].addEventListener('click', function () { onPickLandmark('header'); });
  els['btn-pick-footer'].addEventListener('click', function () { onPickLandmark('footer'); });
  els['btn-cancel'].addEventListener('click', onCancelCapture);
  [['btn-capture', 'capture', 'full page'],
   ['btn-section', 'pick', 'section'],
   ['btn-header', 'header', 'header'],
   ['btn-footer', 'footer', 'footer'],
   ['btn-pick-header', 'pick-header', 'header (user-picked)'],
   ['btn-pick-footer', 'pick-footer', 'footer (user-picked)']
  ].forEach(function (entry) {
    ['mouseenter', 'focus'].forEach(function (eventName) {
      els[entry[0]].addEventListener(eventName, function () {
        controlsTarget = { mode: entry[1], target: entry[2] };
        refreshControls();
      });
    });
  });
  /* Progress from the content capture / debugger passes (D2). */
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(function (message) {
      if (busy && message && message.type === 'PF_CAPTURE_PROGRESS') {
        setStatus(progressText(message));
      }
    });
  }
  refreshControls();
  els['btn-download'].addEventListener('click', onDownload);
  els['btn-prompt'].addEventListener('click', onDownloadPrompt);
  els['btn-send'].addEventListener('click', onSend);
  els['btn-pill'].addEventListener('click', onShowPill);
  els['chk-hifi'].addEventListener('change', function () {
    var data = {};
    data[STORAGE_KEYS.hifi] = !!els['chk-hifi'].checked;
    chrome.storage.local.set(data);
    refreshControls();
  });
  els['btn-clear'].addEventListener('click', onClearCapture);
  els['btn-mark-source'].addEventListener('click', function () { onMarkShot('source'); });
  els['btn-mark-clone'].addEventListener('click', function () { onMarkShot('clone'); });
  els['btn-compare'].addEventListener('click', onCompare);
  els['wp-url'].addEventListener('input', saveSettings);
  els['wp-token'].addEventListener('input', saveSettings);

  chrome.storage.local.get(
    [STORAGE_KEYS.wpUrl, STORAGE_KEYS.wpToken,
     STORAGE_KEYS.shotSource, STORAGE_KEYS.shotClone, STORAGE_KEYS.hifi],
    function (data) {
      if (data[STORAGE_KEYS.wpUrl]) els['wp-url'].value = data[STORAGE_KEYS.wpUrl];
      if (data[STORAGE_KEYS.wpToken]) els['wp-token'].value = data[STORAGE_KEYS.wpToken];
      els['chk-hifi'].checked = !!data[STORAGE_KEYS.hifi];
      shotSource = data[STORAGE_KEYS.shotSource] || null;
      shotClone = data[STORAGE_KEYS.shotClone] || null;
      refreshCompareInfo();
    }
  );
  /* The Blueprint itself lives in IndexedDB (D2); a legacy
   * chrome.storage.local copy is still honoured as fallback. */
  PixelForgeCaptureStore.defaultStore().loadBlueprint()
    .then(function (loaded) {
      if (loaded.blueprint) {
        setBlueprint(loaded.blueprint);
        setStatus('Loaded the last captured Blueprint. You can download it or send it to WordPress.', 'ok');
        if (chrome.action && chrome.action.setBadgeText) {
          chrome.action.setBadgeText({ text: '' });
        }
      }
    }).catch(function () { /* no stored capture */ });

  // A section picked while the popup was closed lands in storage; if the
  // popup happens to still be open, refresh live as well.
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local') return;
    if (changes[STORAGE_KEYS.lastCaptureMeta] &&
        changes[STORAGE_KEYS.lastCaptureMeta].newValue) {
      /* Picker/pill capture landed in IndexedDB; meta is the bell. */
      PixelForgeCaptureStore.defaultStore().loadBlueprint()
        .then(function (loaded) {
          if (loaded.blueprint) {
            setBlueprint(loaded.blueprint);
            setStatus('Section captured. You can download the Blueprint or send it to WordPress.', 'ok');
          }
        }).catch(function () { /* ignore */ });
    } else if (changes[STORAGE_KEYS.lastCapture] &&
        changes[STORAGE_KEYS.lastCapture].newValue) {
      setBlueprint(changes[STORAGE_KEYS.lastCapture].newValue);
      setStatus('Section captured. You can download the Blueprint or send it to WordPress.', 'ok');
    }
  });
}

/* ------------------------------------------------------------------ */
/* Status and summary                                                  */
/* ------------------------------------------------------------------ */
function setStatus(message, kind) {
  els.status.textContent = message;
  els.status.className = 'status' + (kind ? ' ' + kind : '');
}

function showSummary(lines) {
  if (!lines || !lines.length) {
    els.summary.hidden = true;
    els.summary.textContent = '';
    return;
  }
  els.summary.textContent = lines.join('\n');
  els.summary.hidden = false;
}

function setBusy(value) {
  busy = value;
  if (!value) cancelRequested = false;
  ['btn-scan', 'btn-capture', 'btn-section', 'btn-header', 'btn-footer',
   'btn-pick-header', 'btn-pick-footer', 'btn-pill', 'btn-clear',
   'btn-mark-source',
   'btn-mark-clone', 'btn-compare'].forEach(function (id) {
    els[id].disabled = value;
  });
  els['btn-cancel'].disabled = !value;
  updateActionButtons();
}

/* Pre-capture controls summary (D1): page URL/title, mode, viewport,
 * high-fidelity state, target and data categories, shown before the
 * user starts. Read from the page via capture.js mode 'controls';
 * honest fallback when the page cannot be read. */
async function refreshControls() {
  if (!els.controls) return;
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    var controls = await runInPage(tab.id, 'controls', {
      mode: controlsTarget.mode,
      target: controlsTarget.target,
      high_fidelity: !!(els['chk-hifi'] && els['chk-hifi'].checked)
    });
    els.controls.textContent = captureControlsLines(controls).join('\n');
  } catch (err) {
    els.controls.textContent = [
      'Before capture',
      'Open a normal http or https website to see its URL, title and viewport here.',
      'Mode: ' + controlsTarget.mode + '  Target: ' + controlsTarget.target,
      'High-fidelity: ' + (els['chk-hifi'] && els['chk-hifi'].checked ? 'on' : 'off')
    ].join('\n');
  }
}

/* Cancellation (D3): flag for the debugger passes running in this
 * popup, plus a cancel message into the page for the scroll/walk. */
async function onCancelCapture() {
  if (!busy) return;
  cancelRequested = true;
  setStatus('Cancelling capture...');
  try {
    var tab = await getActiveTab();
    await runInPage(tab.id, 'cancel');
  } catch (err) { /* The flag still stops popup-side passes. */ }
}

/* Store with quota honesty (P6): the Blueprint and screenshot bytes
 * live in IndexedDB (D2) because a cap-size Blueprint is about
 * 22 MB, beyond the chrome.storage.local quota. The Blueprint stays
 * in memory for download either way, and the status line says when
 * storage failed instead of implying success. */
async function storeBlueprintLocal(blueprint) {
  /* Group R QA refresh last, so the stored capture_qa describes
   * the Blueprint exactly as stored (after every pass, failure
   * limitation and cancel marking above). */
  if (typeof PixelForgeCaptureQa !== 'undefined') {
    PixelForgeCaptureQa.applyCaptureQa(blueprint);
  }
  var result = await PixelForgeCaptureStore.defaultStore()
    .saveBlueprint(blueprint);
  if (result.stored === 'none') {
    setStatus('Capture complete, but storing it failed (' +
      result.error + '). Download the Blueprint now.', 'error');
  }
  return result;
}

/* Group P screenshot pass. Failure of the whole pass degrades to a
 * limitation, never a failed capture; per-shot failures are Not
 * Detected entries inside the Blueprint (P7). */
async function runScreenshotPass(tab, blueprint, preShot) {
  preShot = preShot || {};
  setStatus('Taking screenshots (viewport, header/sections/footer' +
    (els['chk-hifi'].checked ? ', CDP full-page' : '') + ')...');
  try {
    var result = await PixelForgeScreenshots.capture(tab, blueprint, {
      highFidelity: !!els['chk-hifi'].checked,
      viewportDataUrl: preShot.dataUrl || null,
      viewportCapturedAt: preShot.capturedAt || null,
      normalization: preShot.normalization || null,
      isCancelled: function () { return cancelRequested; },
      onProgress: function (message) {
        setStatus(progressText(message));
      },
      runInPage: function (mode, opts) {
        return runInPage(tab.id, mode, opts);
      }
    });
    if (result.cancelled) {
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
    return result;
  } catch (err) {
    if (blueprint.capture_environment) {
      blueprint.capture_environment.screenshots_pass = 'failed';
    }
    blueprint.limitations = blueprint.limitations || [];
    blueprint.limitations.push('Screenshot pass failed (' +
      err.message + '); the Blueprint holds the base capture and ' +
      'the screenshots container records the failure.');
    return null;
  }
}

/* Viewport shot at capture time (P2): normalize first (fonts/images
 * wait with timeout), then captureVisibleTab before the base
 * capture scrolls the page. Failure here is not fatal: the engine
 * retries after the base capture and records Not Detected if that
 * also fails. */
async function preCaptureViewportShot(tab) {
  try {
    var normalization = null;
    try {
      normalization = await runInPage(tab.id, 'screenshot-normalize',
        { timeout_ms: 3000 });
    } catch (err) { /* engine records the normalization outcome */ }
    var dataUrl = await captureVisibleTab(tab.windowId);
    return {
      dataUrl: dataUrl,
      capturedAt: new Date().toISOString(),
      normalization: normalization
    };
  } catch (err) {
    return {};
  }
}

/* Clear-capture control (D8/Q5). */
async function onClearCapture() {
  if (busy) return;
  setBusy(true);
  setStatus('Clearing the stored capture and screenshots...');
  try {
    var report = await PixelForgeCaptureStore.defaultStore()
      .clearCapture();
    lastBlueprint = null;
    shotSource = null;
    shotClone = null;
    showSummary(null);
    refreshCompareInfo();
    showCompareResult(null);
    updateActionButtons();
    if (chrome.action && chrome.action.setBadgeText) {
      chrome.action.setBadgeText({ text: '' });
    }
    if (report.errors.length) {
      setStatus('Clear finished with problems: ' +
        report.errors.join('; '), 'error');
    } else {
      setStatus('Stored capture cleared: Blueprint, ' +
        report.screenshots_cleared + ' screenshot(s) and compare ' +
        'marks deleted from this device. Settings kept.', 'ok');
    }
  } catch (err) {
    setStatus('Clear failed: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

function passOpts() {
  return {
    isCancelled: function () { return cancelRequested; },
    onProgress: function (message) { setStatus(progressText(message)); }
  };
}

function updateActionButtons() {
  var has = !!lastBlueprint;
  els['btn-download'].disabled = busy || !has;
  els['btn-prompt'].disabled = busy || !has;
  els['btn-send'].disabled = busy || !has;
}

/* Pure summary shaping, separated so Node tests can prove the popup
 * summary does not break on the Phase 1 additive keys (B3) or on an
 * old-shape Blueprint without them. */
function blueprintSummaryLines(blueprint) {
  if (!blueprint) return [];
  var sections = (blueprint.pages && blueprint.pages[0] && blueprint.pages[0].sections) || [];
  var components = sections.reduce(function (sum, s) {
    return sum + (s.component_count || 0);
  }, 0);
  var lines = [
    'Blueprint ready',
    'Page: ' + (blueprint.source ? blueprint.source.title || blueprint.source.url : ''),
    'Sections: ' + sections.length +
      (blueprint.header ? ' + header' : '') + (blueprint.footer ? ' + footer' : ''),
    'Components: ' + components,
    'Assets: ' + (blueprint.assets ? blueprint.assets.length : 0)
  ];
  var summary = blueprint.confidence_summary;
  if (summary && summary.overall && summary.overall.by_label) {
    var byLabel = summary.overall.by_label;
    lines.push('Evidence: ' + (byLabel.Source || 0) + ' Source, ' +
      (byLabel.Measured || 0) + ' Measured, ' +
      (byLabel.Inferred || 0) + ' Inferred, ' +
      (byLabel['Not Detected'] || 0) + ' Not Detected');
  }
  if (Array.isArray(blueprint.limitations) && blueprint.limitations.length) {
    lines.push('Limitations: ' + blueprint.limitations.length +
      ' noted in the Blueprint');
  }
  if (blueprint.responsive_capture) {
    lines.push('Responsive: measured at ' + blueprint.responsive_capture.widths.join(', ') + ' px');
  }
  if (blueprint.capture_status && blueprint.capture_status !== 'complete') {
    lines.push('Capture status: ' + blueprint.capture_status +
      ' (partial, not a complete capture)');
  }
  var record = blueprint.capture_record;
  if (record && record.caps) {
    var hitCaps = Object.keys(record.caps).filter(function (k) {
      return record.caps[k].hit;
    });
    if (hitCaps.length) lines.push('Caps hit: ' + hitCaps.join(', '));
  }
  if (record && record.scroll && record.scroll.possible_infinite_scroll) {
    lines.push('Possible infinite scroll: page kept growing during capture');
  }
  var shots = blueprint.screenshots;
  if (shots && shots.counts) {
    lines.push('Screenshots: ' + shots.counts.captured + ' stored, ' +
      shots.counts.captured_not_stored + ' captured-not-stored, ' +
      shots.counts.not_detected + ' Not Detected (bytes in IndexedDB)');
  }
  if (blueprint.capture_qa && blueprint.capture_qa.counts) {
    var qa = blueprint.capture_qa.counts;
    lines.push('Capture QA: ' + qa.pass + ' pass, ' + qa.fail +
      ' fail, ' + qa['not-applicable'] +
      ' not-applicable (details in capture_qa)');
  }
  if (blueprint.hifi_capture) {
    lines.push('High-fidelity: rules and states for ' + blueprint.hifi_capture.nodes_with_hifi + ' key elements');
  }
  return lines;
}

function setBlueprint(blueprint) {
  lastBlueprint = blueprint;
  updateActionButtons();
  if (!blueprint) {
    showSummary(null);
    return;
  }
  showSummary(blueprintSummaryLines(blueprint));
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */
function saveSettings() {
  var data = {};
  data[STORAGE_KEYS.wpUrl] = els['wp-url'].value.trim();
  data[STORAGE_KEYS.wpToken] = els['wp-token'].value.trim();
  chrome.storage.local.set(data);
}

function wpBaseUrl() {
  return els['wp-url'].value.trim().replace(/\/+$/, '');
}

/* ------------------------------------------------------------------ */
/* Tab helpers                                                         */
/* ------------------------------------------------------------------ */
function getActiveTab() {
  return new Promise(function (resolve, reject) {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (!tabs || !tabs.length) {
        reject(new Error('No active tab found.'));
      } else {
        resolve(tabs[0]);
      }
    });
  });
}

function assertCapturable(tab) {
  if (!tab.url || !/^https?:\/\//i.test(tab.url)) {
    throw new Error('This page cannot be captured. Open a normal http or https website first.');
  }
}

async function injectCapture(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId: tabId },
    files: ['content/capture.js']
  });
}

async function runInPage(tabId, mode, opts) {
  var results = await chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: function (m, o) { return window.__pixelForgeCapture.run(m, o); },
    args: [mode, opts || null]
  });
  if (!results || !results.length) {
    throw new Error('No result came back from the page.');
  }
  return results[0].result;
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */
async function onScan() {
  if (busy) return;
  setBusy(true);
  setStatus('Scanning the page...');
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    var scan = await runInPage(tab.id, 'scan');
    var c = scan.counts || {};
    showSummary([
      'Scan: ' + (scan.title || scan.url),
      'Sections detected: ' + scan.sections_detected,
      'Headings: ' + (c.headings || 0) + '  Images: ' + (c.images || 0) +
        '  Videos: ' + (c.videos || 0),
      'Forms: ' + (c.forms || 0) + '  Links: ' + (c.links || 0) +
        '  Buttons: ' + (c.buttons || 0),
      'Viewport: ' + scan.viewport.width + ' x ' + scan.viewport.height
    ]);
    setStatus('Scan complete. Use Capture Page for the full Blueprint.', 'ok');
  } catch (err) {
    setStatus('Scan failed: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

async function onCapture() {
  if (busy) return;
  setBusy(true);
  setStatus('Capturing the page. PixelForge scrolls through it first to load lazy content...');
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    /* Viewport screenshot at capture time (P2), before auto-scroll. */
    var preShot = await preCaptureViewportShot(tab);
    var blueprint = await runInPage(tab.id, 'capture');
    if (!blueprint || !acceptsSchemaVersion(blueprint.schema_version)) {
      throw new Error('The page returned an invalid Blueprint.');
    }
    if (blueprint.capture_status && blueprint.capture_status !== 'complete') {
      /* Cancelled captures are stored explicitly partial (D3) and no
       * further pass runs on them. */
      await storeBlueprintLocal(blueprint);
      setBlueprint(blueprint);
      setStatus('Capture cancelled. The partial Blueprint was stored and is marked ' +
        blueprint.capture_status + ', not complete.', 'error');
      return;
    }
    /* Screenshot pass (Group P): section/header/footer crops and,
     * with high-fidelity on, the CDP full-page shot. */
    await runScreenshotPass(tab, blueprint, preShot);
    if (blueprint.capture_status === 'cancelled') {
      await storeBlueprintLocal(blueprint);
      setBlueprint(blueprint);
      setStatus('Capture cancelled during screenshots. Partial ' +
        'Blueprint stored and marked cancelled.', 'error');
      return;
    }
    // Multi-breakpoint passes: measure the same sections at a ladder of
    // widths through the Chrome debugger, then merge the differences into
    // Elementor device modes. A debugger failure never fails the capture;
    // it only adds a limitation note to the Blueprint.
    setStatus('Capture done. Measuring responsive breakpoints (Chrome shows a debugging banner during this)...');
    try {
      await PixelForgeResponsive.captureWidths(tab.id, runInPage, blueprint, breakpointsSource(), passOpts());
    } catch (respErr) {
      if (respErr.code === 'PF_CANCELLED') throw respErr;
      if (blueprint.capture_environment) {
        blueprint.capture_environment.responsive_pass = 'failed';
      }
      blueprint.limitations = blueprint.limitations || [];
      blueprint.limitations.push('Responsive capture skipped: the Chrome debugger could not be used (' +
        respErr.message + '). The Blueprint holds the current viewport only.');
    }
    // Optional high-fidelity pass: matched author rules, pseudo elements,
    // hover and focus states and animation evidence through CDP. Failure
    // keeps the normal capture and adds a limitation note.
    if (els['chk-hifi'].checked) {
      setStatus('Responsive data merged. Running the high-fidelity pass (matched CSS rules, hover and focus states)...');
      try {
        await PixelForgeHiFi.capture(tab.id, blueprint, runInPage, passOpts());
      } catch (hifiErr) {
        if (hifiErr.code === 'PF_CANCELLED') throw hifiErr;
        if (blueprint.capture_environment) {
          blueprint.capture_environment.high_fidelity = 'failed';
        }
        blueprint.limitations = blueprint.limitations || [];
        /* hifi.js records its own failure limitation and coverage;
         * only add one here when it could not (for example tagging
         * failed before the pass started). The base capture still
         * holds computed styles, inline style attributes, geometry
         * and layout; matched authored rules stay Not Detected. */
        if (!blueprint.hifi_capture || !blueprint.hifi_capture.error) {
          blueprint.limitations.push('High-fidelity capture skipped: ' +
            hifiErr.message + ' The Blueprint holds the base capture ' +
            '(computed styles, inline style attributes, geometry and ' +
            'layout) only; matched authored rules stay Not Detected.');
        }
      }
    }
    setBlueprint(blueprint);
    var stored = await storeBlueprintLocal(blueprint);
    if (stored.stored !== 'none') {
      setStatus('Capture complete. Download the Blueprint, the Build Prompt, or send it to WordPress.', 'ok');
    }
  } catch (err) {
    if (err.code === 'PF_CANCELLED' && typeof blueprint !== 'undefined' && blueprint) {
      /* Cancelled during a debugger pass: cleanup already ran in the
       * pass finally blocks; store explicitly partial (D3). */
      blueprint.capture_status = 'cancelled';
      if (blueprint.capture_record) {
        blueprint.capture_record.status = 'cancelled';
        blueprint.capture_record.partial = true;
        blueprint.capture_record.cancelled_phase = err.phase || null;
      }
      blueprint.limitations = blueprint.limitations || [];
      blueprint.limitations.push('Capture was cancelled during ' +
        (err.phase || 'a debugger pass') +
        '; this Blueprint is partial, not complete.');
      await storeBlueprintLocal(blueprint);
      setBlueprint(blueprint);
      setStatus('Capture cancelled during ' + (err.phase || 'capture') +
        '. Partial Blueprint stored and marked cancelled.', 'error');
    } else {
      setStatus('Capture failed: ' + err.message, 'error');
    }
  } finally {
    setBusy(false);
  }
}

/* Scan Header / Scan Footer (D5): auto-detected candidate first; the
 * Pick buttons are the user override. A missing landmark is an honest
 * Not Detected Blueprint, not a guessed section. */
async function onScanLandmark(kind) {
  if (busy) return;
  setBusy(true);
  setStatus('Scanning the ' + kind + ' (auto-detected candidate)...');
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    var detected = await runInPage(tab.id, 'detect-' + kind);
    if (detected && detected.found) {
      setStatus('Detected ' + kind + ' candidate: ' + detected.tag + ' ' +
        detected.selector_evidence + '. Capturing it; use Pick ' +
        (kind === 'header' ? 'Header' : 'Footer') + ' to choose a different element.');
    }
    var preShot = await preCaptureViewportShot(tab);
    var blueprint = await runInPage(tab.id, kind);
    if (!blueprint || !acceptsSchemaVersion(blueprint.schema_version)) {
      throw new Error('The page returned an invalid Blueprint.');
    }
    if (blueprint.capture_status === 'complete') {
      await runScreenshotPass(tab, blueprint, preShot);
    }
    await storeBlueprintLocal(blueprint);
    setBlueprint(blueprint);
    var record = kind === 'header' ? blueprint.header : blueprint.footer;
    if (blueprint.capture_status === 'cancelled') {
      setStatus('Scan ' + kind + ' cancelled. Partial Blueprint stored and marked cancelled.', 'error');
    } else if (record) {
      setStatus('Scan ' + kind + ' complete: ' + kind +
        ' captured from the auto-detected candidate.', 'ok');
    } else {
      setStatus('No ' + kind + ' was detected on this page (Not Detected, nothing guessed). ' +
        'Use Pick ' + (kind === 'header' ? 'Header' : 'Footer') +
        ' to select it manually.', 'error');
    }
  } catch (err) {
    setStatus('Scan ' + kind + ' failed: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

async function onPickLandmark(kind) {
  if (busy) return;
  setBusy(true);
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    await runInPage(tab.id, 'pick-' + kind);
    setStatus('Click the ' + kind + ' element on the page (ArrowUp expands to its parent). ' +
      'Then reopen PixelForge: the Blueprint will be waiting here.', 'ok');
  } catch (err) {
    setStatus('Could not start ' + kind + ' pick: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

/* ------------------------------------------------------------------ */
/* Breakpoint knowledge source for the responsive merge                */
/* ------------------------------------------------------------------ */
function breakpointsSource() {
  if (typeof PF_PACK !== 'undefined' && PF_PACK.breakpoints) return PF_PACK.breakpoints;
  if (typeof PF_KNOWLEDGE !== 'undefined' && PF_KNOWLEDGE.BREAKPOINTS) return PF_KNOWLEDGE.BREAKPOINTS;
  return null;
}

/* ------------------------------------------------------------------ */
/* In-page pill bar                                                    */
/*                                                                     */
/* Injects content/capture.js and pill/pill.js into the active tab     */
/* and hands the bar its stylesheet as text (pill.js renders it        */
/* inside a shadow root, so no web_accessible_resources are needed).   */
/* The popup closes afterwards so the bar is visible.                  */
/* ------------------------------------------------------------------ */
async function onShowPill() {
  if (busy) return;
  setBusy(true);
  setStatus('Showing the PixelForge bar on the page...');
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    var cssText = '';
    try {
      var res = await fetch('pill/pill-ui.css');
      cssText = await res.text();
    } catch (e) { /* The bar still renders unstyled rather than not at all. */ }
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['pill/pill.js']
    });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: function (css) { return window.__pixelForgePill.show(css); },
      args: [cssText]
    });
    setStatus('The PixelForge bar is on the page.', 'ok');
    window.close();
  } catch (err) {
    setStatus('Could not show the PixelForge bar: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

async function onSection() {
  if (busy) return;
  setBusy(true);
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    await runInPage(tab.id, 'pick');
    setStatus('Click the element on the page you want to capture. Then reopen PixelForge: ' +
      'the Blueprint will be waiting here.', 'ok');
  } catch (err) {
    setStatus('Could not start section capture: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

function onDownload() {
  if (!lastBlueprint) return;
  var blob = new Blob([JSON.stringify(lastBlueprint, null, 2)], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'pixelforge-blueprint-' + (lastBlueprint.capture_id || 'capture') + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  setStatus('Blueprint downloaded.', 'ok');
}

function onDownloadPrompt() {
  if (!lastBlueprint) return;
  if (typeof PixelForgeMasterPrompt === 'undefined' || typeof PixelForgeMapper === 'undefined' ||
      typeof PF_PACK === 'undefined') {
    setStatus('The Master Build Prompt generator is not loaded. Reload the extension.', 'error');
    return;
  }
  var md;
  try {
    md = PixelForgeMasterPrompt.generate(lastBlueprint, PF_PACK);
  } catch (err) {
    setStatus('Master Build Prompt failed: ' + err.message, 'error');
    return;
  }
  var blob = new Blob([md], { type: 'text/markdown' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'pixelforge-prompt.md';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  setStatus('Master Build Prompt downloaded. Follow it inside Elementor, or hand it to an AI builder.', 'ok');
}

async function onSend() {
  if (!lastBlueprint || busy) return;
  var base = wpBaseUrl();
  var token = els['wp-token'].value.trim();
  if (!base) {
    setStatus('Add your WordPress URL in the settings first.', 'error');
    return;
  }
  if (!token) {
    setStatus('Add the pairing token from the PixelForge plugin first.', 'error');
    return;
  }
  setBusy(true);
  setStatus('Sending the Blueprint to WordPress...');
  try {
    var response = await fetch(base + '/wp-json/pixelforge/v1/blueprint', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PixelForge-Token': token
      },
      body: JSON.stringify(lastBlueprint)
    });
    var payload = null;
    try { payload = await response.json(); } catch (e) { /* non-JSON response */ }
    if (!response.ok) {
      var detail = (payload && (payload.message || payload.code)) || ('HTTP ' + response.status);
      throw new Error(detail);
    }
    var idNote = payload && (payload.id || payload.blueprint_id)
      ? ' Stored as Blueprint #' + (payload.id || payload.blueprint_id) + '.'
      : '';
    setStatus('Blueprint sent to WordPress.' + idNote, 'ok');
  } catch (err) {
    setStatus('Send failed: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

/* ------------------------------------------------------------------ */
/* Screenshot compare (Phase 0, simple)                                */
/*                                                                     */
/* The user marks the visible tab once on the original page (Source)   */
/* and once on the rebuilt page (Clone), in the same tab or a new one. */
/* Screenshots are downscaled to max 800 px wide before storage. The   */
/* pixel comparison itself lives in compare.js.                        */
/* ------------------------------------------------------------------ */
function formatShotTime(iso) {
  if (!iso) return '';
  var d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString();
}

function describeShot(label, shot) {
  if (!shot) return label + ': not marked yet';
  return label + ': ' + (shot.url || '') + '\n  ' + formatShotTime(shot.capturedAt) +
    ' (' + shot.width + ' x ' + shot.height + ')';
}

function refreshCompareInfo() {
  els['compare-info'].textContent =
    describeShot('Source', shotSource) + '\n' + describeShot('Clone', shotClone);
}

function showCompareResult(lines) {
  if (!lines || !lines.length) {
    els['compare-result'].hidden = true;
    els['compare-result'].textContent = '';
    return;
  }
  els['compare-result'].textContent = lines.join('\n');
  els['compare-result'].hidden = false;
}

function captureVisibleTab(windowId) {
  return new Promise(function (resolve, reject) {
    chrome.tabs.captureVisibleTab(windowId, { format: 'png' }, function (dataUrl) {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (!dataUrl) {
        reject(new Error('Chrome returned no screenshot.'));
      } else {
        resolve(dataUrl);
      }
    });
  });
}

async function onMarkShot(kind) {
  if (busy) return;
  var label = kind === 'source' ? 'Source' : 'Clone';
  setBusy(true);
  setStatus(progressText({
    type: 'PF_CAPTURE_PROGRESS', phase: 'screenshot',
    detail: label + ' visible tab'
  }));
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    var raw = await captureVisibleTab(tab.windowId);
    var shot = await PixelForgeCompare.downscaleScreenshot(raw);
    var record = {
      dataUrl: shot.dataUrl,
      url: PixelForgePrivacy.sanitizeRecordedUrl(tab.url),
      title: tab.title || '',
      capturedAt: new Date().toISOString(),
      width: shot.width,
      height: shot.height
    };
    var data = {};
    data[kind === 'source' ? STORAGE_KEYS.shotSource : STORAGE_KEYS.shotClone] = record;
    await new Promise(function (resolve, reject) {
      chrome.storage.local.set(data, function () {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve();
        }
      });
    });
    if (kind === 'source') { shotSource = record; } else { shotClone = record; }
    refreshCompareInfo();
    showCompareResult(null);
    setStatus(label + ' screenshot marked for ' + record.url + '.', 'ok');
  } catch (err) {
    setStatus('Could not mark the ' + label + ' screenshot: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

async function onCompare() {
  if (busy) return;
  if (!shotSource && !shotClone) {
    showCompareResult([
      'Nothing to compare yet.',
      'Open the original page and click Mark as Source, then open the rebuilt page and click Mark as Clone.'
    ]);
    return;
  }
  if (!shotSource) {
    showCompareResult([
      'The Source screenshot is missing.',
      'Open the original page and click Mark as Source first.'
    ]);
    return;
  }
  if (!shotClone) {
    showCompareResult([
      'The Clone screenshot is missing.',
      'Open the rebuilt page and click Mark as Clone first.'
    ]);
    return;
  }
  setBusy(true);
  setStatus('Comparing the screenshots...');
  try {
    var result = await PixelForgeCompare.compareScreenshots(shotSource, shotClone);
    showCompareResult([
      'Mismatch: ' + result.mismatchPercent.toFixed(2) + '% of pixels',
      'Verdict: ' + result.verdict,
      'Compared area: ' + result.width + ' x ' + result.height + ' (top aligned)',
      'Source: ' + (shotSource.url || '') + ' - ' + formatShotTime(shotSource.capturedAt),
      'Clone: ' + (shotClone.url || '') + ' - ' + formatShotTime(shotClone.capturedAt)
    ]);
    setStatus('Compare complete. This is a Phase 0 viewport check only, not a full page QA.', 'ok');
  } catch (err) {
    showCompareResult(null);
    setStatus('Compare failed: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

/* Node test export (Phase 1 B3/B5): inert in the popup, which has no
 * Node process or CommonJS module. */
if (typeof module !== 'undefined' && module && module.exports &&
    typeof process !== 'undefined' && process.versions && process.versions.node) {
  module.exports = {
    acceptsSchemaVersion: acceptsSchemaVersion,
    blueprintSummaryLines: blueprintSummaryLines,
    captureControlsLines: captureControlsLines,
    progressText: progressText
  };
}

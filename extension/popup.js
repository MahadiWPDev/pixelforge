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
 *   Capture Page also runs Responsive Scan, and the named
 *   Responsive Scan button re-runs it on the stored Blueprint:
 *   chrome.debugger viewport emulation at the saved test-width
 *   ladder, merged as Elementor device mode differences plus
 *   change/threshold/mapping records (responsive.js). Ladder
 *   presets/custom widths are edited and validated here (O2).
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
 * Phase 3 Group N1: target Elementor declaration controls
 * (unknown defaults, invalid input rejected with the reason
 * before save), one-line known/declared/unverified summary,
 * designated-page signal reading on the Read Target Signals
 * gesture, and prompt export with the stored target snapshot.
 * Profile storage goes through the service worker contract
 * (PF_GET/SAVE/CLEAR_TARGET_PROFILE, PF_SAVE_TARGET_DETECTION)
 * so popup and pill share one validated store (N2/N3).
 */
'use strict';

var STORAGE_KEYS = {
  wpUrl: 'pf_wp_url',
  wpToken: 'pf_wp_token',
  lastCapture: 'pf_last_capture',
  shotSource: 'pf_shot_source',
  shotClone: 'pf_shot_clone',
  hifi: 'pf_hifi',
  responsiveLadder: 'pf_responsive_ladder',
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
    return 'Responsive Scan: testing width ' + message.width + ' px (' +
      message.index + ' of ' + message.total + '; test sample, not a breakpoint; Chrome debugging banner is expected)...';
  }
  if (phase === 'debugger-hifi') {
    return 'High-fidelity pass: ' + (message.nodes_done || 0) + ' of ' +
      (message.nodes_total || 0) + ' key elements...';
  }
  if (phase === 'cancelled') return 'Capture cancelled during ' + (message.phase_cancelled || 'capture') + '.';
  if (phase === 'complete') return 'Capture complete.';
  return 'Capturing: ' + phase + '...';
}

/* Phase 2 Group O shaping, copied from responsive.js; keep the
 * copies identical (popup, pill and responsive.js). A test width
 * is never called a breakpoint in this wording. */
  function responsiveScanSummaryLines(input) {
    var widths = [];
    var name = 'Standard';
    var source = 'default';
    if (Array.isArray(input)) {
      widths = input.slice();
      name = 'Custom';
      source = 'per-run';
    } else if (input && typeof input === 'object') {
      widths = (input.widths || input.test_widths || []).slice();
      name = input.name || input.preset || 'Custom';
      source = input.source || 'saved setting';
    }
    if (!widths.length) widths = [1440, 1366, 1200, 1024, 880, 768, 600, 480, 375, 360];
    var label = String(name).charAt(0).toUpperCase() +
      String(name).slice(1);
    return [
      'Responsive Scan',
      'Test widths: ' + widths.join(', ') + ' px (test samples, ' +
        'not breakpoints)',
      'Ladder: ' + label + ' (' + source + '). Edit the ladder ' +
        'in the PixelForge popup; invalid widths are rejected ' +
        'before a run.',
      'Uses the Chrome debugger for viewport emulation: Chrome ' +
        'shows a debugging banner while it runs, and emulation ' +
        'is restored and the debugger detached afterwards, ' +
        'including on cancel or failure.',
      'Standard capture remains available without Responsive ' +
        'Scan: if the debugger cannot attach, the base capture ' +
        'stands and responsive data is labelled Not Detected.',
      'One scan covers desktop, tablet and mobile test widths. ' +
        'At collapsed-nav widths PixelForge clicks only a ' +
        'confidently identified menu toggle to capture the open ' +
        'menu, then closes it and verifies closed; links, forms, ' +
        'login, consent and purchase controls are never clicked, ' +
        'and an unsure toggle is recorded Not Detected. Manual ' +
        'Capture Open State still records states you open by hand.'
    ];
  }

  function responsiveCompletionSummary(input) {
    var rc = input && input.responsive_capture
      ? input.responsive_capture : (input || {});
    var tested = (rc.tested_widths && rc.tested_widths.length)
      ? rc.tested_widths : (rc.widths || []);
    var thresholds = rc.thresholds || [];
    function countStatus(status) {
      return thresholds.filter(function (t) {
        return t.status === status;
      }).length;
    }
    var summary = rc.breakpoint_summary || {};
    var unverified = summary.counts &&
      typeof summary.counts.authored_unverified === 'number'
      ? summary.counts.authored_unverified
      : (summary.authored_unverified || []).length;
    var notDetected = [];
    if ((rc.not_tested_widths || []).length) {
      notDetected.push('widths not tested: ' +
        rc.not_tested_widths.join(', ') + 'px');
    }
    if ((rc.failed_widths || []).length) {
      notDetected.push('widths failed: ' +
        rc.failed_widths.join(', ') + 'px');
    }
    if ((rc.modes_skipped || []).length) {
      notDetected.push('device modes not measured: ' +
        rc.modes_skipped.map(function (m) { return m.key; })
          .join(', '));
    }
    if (rc.widescreen && rc.widescreen.status === 'not-detected') {
      notDetected.push('widescreen behaviour');
    }
    var openNotCaptured = rc.open_states &&
      (rc.open_states.not_captured || []).length;
    if (openNotCaptured) {
      notDetected.push(openNotCaptured +
        ' inventoried open state(s) not captured (auto-menu ' +
        'covers the nav toggle; open others by hand, then ' +
        'Capture Open State)');
    }
    var shotNd = (rc.screenshot_refs || []).filter(function (r) {
      return r.status === 'not-detected';
    }).length;
    if (shotNd) {
      notDetected.push(shotNd + ' width screenshot(s)');
    }
    if (rc.authored_media &&
        rc.authored_media.sheets_inaccessible) {
      notDetected.push(rc.authored_media.sheets_inaccessible +
        ' inaccessible stylesheet(s) media queries');
    }
    var autoAttempts = (rc.open_states &&
      rc.open_states.auto_attempts) || [];
    var autoCaptured = autoAttempts.filter(function (a) {
      return a.status === 'captured' ||
        a.status === 'captured-close-unverified';
    });
    var lines = [
      'Responsive Scan ' + (rc.status || 'not-run') + ': tested ' +
        'widths ' + (tested.join(', ') || 'none') +
        ' px (test samples, not breakpoints).',
      'Changes found: ' + (rc.observed_changes || []).length +
        ' observed layout change(s) between tested widths.',
      'Thresholds: ' + countStatus('confirmed') +
        ' confirmed authored, ' + countStatus('bounded') +
        ' bounded range(s), ' + countStatus('inferred') +
        ' inferred, ' + unverified + ' authored-unverified. ' +
        'Exact values exist only on confirmed authored thresholds.',
      'Mobile/tablet menu: ' + (autoAttempts.length
        ? autoCaptured.length + ' open-menu capture(s) auto-' +
          'captured at test width(s) ' +
          (autoCaptured.map(function (a) {
            return a.test_width;
          }).join(', ') || 'none') + 'px; attempts: ' +
          autoAttempts.map(function (a) {
            return a.test_width + 'px ' + a.status;
          }).join('; ') + '.'
        : 'no auto-menu attempt recorded for this pass.'),
      'Not Detected: ' + (notDetected.length
        ? notDetected.join('; ') + '.'
        : 'nothing recorded as missing for this pass.')
    ];
    if (rc.status === 'cancelled' || rc.status === 'partial') {
      lines.push('This result is partial, not complete; ' +
        'completed widths are kept and the rest are Not Detected.');
    }
    if (rc.status === 'failed' && (rc.user_message || rc.reason)) {
      lines.push(rc.user_message || rc.reason);
    }
    return lines;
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
   'btn-pill', 'chk-hifi', 'btn-open-state', 'open-state-name',
   'btn-responsive', 'responsive-summary', 'ladder-preset',
   'ladder-custom', 'btn-ladder-save', 'ladder-message',
   'btn-mark-source', 'btn-mark-clone', 'btn-compare', 'compare-info',
   'btn-clear',
   'target-summary', 'target-elementor-version', 'target-pro',
   'target-pro-version', 'target-custom-css',
   'target-theme-builder', 'target-editor-mode',
   'target-breakpoints', 'target-breakpoints-complete',
   'btn-target-save', 'btn-target-clear', 'btn-target-detect',
   'target-message',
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
  els['btn-open-state'].addEventListener('click', onCaptureOpenState);
  els['btn-responsive'].addEventListener('click', onResponsiveScan);
  els['btn-ladder-save'].addEventListener('click', onSaveLadder);
  ['change', 'input'].forEach(function (eventName) {
    els['ladder-preset'].addEventListener(eventName, refreshLadderUi);
    els['ladder-custom'].addEventListener(eventName, refreshLadderUi);
  });
  loadLadderUi();
  els['chk-hifi'].addEventListener('change', function () {
    var data = {};
    data[STORAGE_KEYS.hifi] = !!els['chk-hifi'].checked;
    chrome.storage.local.set(data);
    refreshControls();
  });
  els['btn-clear'].addEventListener('click', onClearCapture);
  els['btn-target-save'].addEventListener('click',
    onSaveTargetProfile);
  els['btn-target-clear'].addEventListener('click',
    onClearTargetProfile);
  els['btn-target-detect'].addEventListener('click',
    onReadTargetSignals);
  loadTargetProfileUi();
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
   'btn-target-save', 'btn-target-clear', 'btn-target-detect',
   'btn-ladder-save', 'ladder-preset', 'ladder-custom',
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
      applyTargetEnvelope(null, null);
      setStatus('Stored capture cleared: Blueprint, ' +
        report.screenshots_cleared + ' screenshot(s), compare ' +
        'marks and the stored target profile (with any ' +
        'designated-page detection) deleted from this device. ' +
        'Other settings kept. Exports already made keep the ' +
        'target snapshot they used.', 'ok');
    }
  } catch (err) {
    setStatus('Clear failed: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

function passOpts(extra) {
  return Object.assign({
    isCancelled: function () { return cancelRequested; },
    onProgress: function (message) { setStatus(progressText(message)); }
  }, extra || {});
}

/* Phase 2 C3: the saved responsive ladder setting (Group O adds
 * the editing UI; persistence and per-run override are real now).
 * A per-run override may be set on window.__pixelForgeLadderOverride
 * by the future settings UI; it never changes the saved setting. */
async function responsivePassOpts() {
  var override = (typeof window !== 'undefined' &&
    window.__pixelForgeLadderOverride) || null;
  if (override) {
    return passOpts({ ladderOverride: override });
  }
  try {
    var saved = await PixelForgeResponsive.loadLadderSetting();
    if (saved) return passOpts({ savedLadder: saved });
  } catch (err) { /* responsive.js records the fallback honestly */ }
  return passOpts();
}

async function saveResponsiveLadderSetting(input) {
  return PixelForgeResponsive.saveLadderSetting(input);
}

/* O1/O2: pre-run summary plus ladder settings interface. The
 * summary always names the ladder widths, the debugger use and
 * the no-debugger fallback before a run starts. Invalid ladder
 * input is rejected here with the recorded reason, before any
 * run or save. */
var currentLadderConfig = null;
function ladderInputFromUi() {
  var preset = els['ladder-preset'] && els['ladder-preset'].value;
  if (preset === 'custom') {
    return els['ladder-custom'] ? els['ladder-custom'].value : '';
  }
  return preset || 'standard';
}
function refreshLadderUi() {
  if (!els['responsive-summary']) return null;
  var state = PixelForgeResponsive.ladderSettingsState(
    ladderInputFromUi());
  els['responsive-summary'].textContent =
    responsiveScanSummaryLines(state.config).join('\n');
  if (els['ladder-message']) {
    els['ladder-message'].textContent = state.messages.join(' ');
  }
  return state;
}
async function loadLadderUi() {
  try {
    var saved = await PixelForgeResponsive.loadLadderSetting();
    currentLadderConfig = saved;
    if (saved && els['ladder-preset']) {
      var preset = saved.preset;
      if (preset && PixelForgeResponsive.PRESETS[preset] &&
          JSON.stringify(saved.widths) ===
            JSON.stringify(
              PixelForgeResponsive.PRESETS[preset].widths)) {
        els['ladder-preset'].value = preset;
      } else {
        els['ladder-preset'].value = 'custom';
        els['ladder-custom'].value = saved.widths.join(', ');
      }
    }
  } catch (err) { /* summary below shows the Standard default */ }
  refreshLadderUi();
}
async function onSaveLadder() {
  var state = refreshLadderUi();
  if (!state || !state.ok) {
    setStatus('Ladder not saved: ' +
      (state ? state.messages.join(' ') : 'invalid ladder'),
      'error');
    return;
  }
  try {
    currentLadderConfig = await saveResponsiveLadderSetting(
      ladderInputFromUi());
    refreshLadderUi();
    setStatus('Responsive Scan ladder saved: ' +
      currentLadderConfig.widths.join(', ') +
      ' px test samples (not breakpoints).', 'ok');
  } catch (err) {
    setStatus('Ladder not saved: ' + err.message, 'error');
  }
}

/* One Responsive Scan path for Capture Page and the named button,
 * so both produce identical Blueprint records (O4 parity with the
 * pill/service-worker path, which calls the same captureWidths). */
async function runResponsiveScan(tab, blueprint) {
  var respOpts = await responsivePassOpts();
  respOpts.captureAutoMenuScreenshot = function (width, ctx) {
    return PixelForgeScreenshots.captureAutoMenuShot({
      tabId: tab.id,
      debuggerApi: ctx.debuggerApi,
      runInPage: function (mode, pageOpts) {
        return runInPage(tab.id, mode, pageOpts);
      },
      blueprint: blueprint,
      width: width,
      actualWidth: ctx.actualWidth,
      actualHeight: ctx.actualHeight
    });
  };
  respOpts.restoreUrl = function (tabId, url) {
    return restoreTabUrl(tabId, url);
  };
  respOpts.captureWidthScreenshots = function (width, shots, ctx) {
    return PixelForgeScreenshots.captureWidthShots({
      tabId: tab.id,
      debuggerApi: ctx.debuggerApi,
      runInPage: function (mode, pageOpts) {
        return runInPage(tab.id, mode, pageOpts);
      },
      blueprint: blueprint,
      width: width,
      shots: shots,
      roots: ctx.roots,
      actualWidth: ctx.actualWidth,
      actualHeight: ctx.actualHeight,
      headerSectionId: blueprint.header ? blueprint.header.id : null
    });
  };
  await PixelForgeResponsive.captureWidths(
    tab.id, runInPage, blueprint, breakpointsSource(), respOpts);
  return blueprint.responsive_capture;
}

/* O1/O3: named Responsive Scan action on the stored Blueprint,
 * with progress per width, Cancel Capture for cancel, and a
 * plain-language completion summary. */
async function onResponsiveScan() {
  if (busy) return;
  if (!lastBlueprint) {
    setStatus('No capture is stored yet. Run Capture Page first, ' +
      'then Responsive Scan.', 'error');
    return;
  }
  var state = refreshLadderUi();
  if (state && !state.ok) {
    setStatus('Responsive Scan not started: ' +
      state.messages.join(' '), 'error');
    return;
  }
  setBusy(true);
  setStatus(responsiveScanSummaryLines(
    state ? state.config : null).join(' '));
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    var blueprint = lastBlueprint;
    try {
      await runResponsiveScan(tab, blueprint);
    } catch (respErr) {
      if (respErr.code === 'PF_CANCELLED') throw respErr;
      if (!blueprint.responsive_capture ||
          blueprint.responsive_capture.status !== 'failed') {
        throw respErr;
      }
    }
    setBlueprint(blueprint);
    await storeBlueprintLocal(blueprint);
    var rc = blueprint.responsive_capture || {};
    setStatus(responsiveCompletionSummary(blueprint).join(' '),
      rc.status === 'complete' ? 'ok' : 'error');
  } catch (err) {
    if (err.code === 'PF_CANCELLED' && lastBlueprint) {
      setBlueprint(lastBlueprint);
      await storeBlueprintLocal(lastBlueprint);
      setStatus(responsiveCompletionSummary(lastBlueprint)
        .join(' ') + ' Cancelled: partial result kept, emulation ' +
        'restored and debugger detached.', 'error');
    } else {
      setStatus('Responsive Scan failed: ' + err.message +
        ' The base capture stands; responsive data is Not ' +
        'Detected where it could not be measured.', 'error');
    }
  } finally {
    setBusy(false);
  }
}

function updateActionButtons() {
  var has = !!lastBlueprint;
  els['btn-download'].disabled = busy || !has;
  els['btn-prompt'].disabled = busy || !has;
  els['btn-send'].disabled = busy || !has;
  if (els['btn-responsive']) {
    els['btn-responsive'].disabled = busy || !has;
  }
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
    responsiveCompletionSummary(blueprint).forEach(function (line) {
      lines.push(line);
    });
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

/* Auto-menu navigation restore: if a toggle click navigated,
 * put the tab back on the recorded (sanitized) URL, wait for
 * load, and re-inject capture.js so the scan can continue. */
async function restoreTabUrl(tabId, url) {
  if (!/^https?:\/\//i.test(String(url || ''))) {
    throw new Error('Refusing to restore a non-http(s) URL.');
  }
  await chrome.tabs.update(tabId, { url: url });
  var deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    var tab = await chrome.tabs.get(tabId);
    if (tab && tab.status === 'complete') break;
    await new Promise(function (resolve) {
      setTimeout(resolve, 200);
    });
  }
  await injectCapture(tabId);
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

/* Manual open state: arm a delayed capture in the service
 * worker, then the user opens the state by hand. This manual
 * flow never clicks. Works even if this popup closes. */
async function onCaptureOpenState() {
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    var name = els['open-state-name'].value.trim() || null;
    setStatus('Open-state capture armed for 5 seconds. Open the ' +
      'dropdown, menu, accordion, tab or modal by hand now; ' +
      'PixelForge will record what you opened; this manual ' +
      'capture never clicks.');
    var response = await chrome.runtime.sendMessage({
      type: 'PF_CAPTURE_OPEN_STATE',
      tab_id: tab.id,
      delay_ms: 5000,
      state_name: name,
      with_screenshot: true
    });
    if (response && response.ok) {
      setStatus(response.state_count
        ? 'Open state captured: ' + response.kinds.join(', ') +
          (response.screenshot_ref
            ? ' with screenshot ' + response.screenshot_ref : '') +
          '. It is stored in the Blueprint.'
        : 'No open state was detected. Open it by hand and try ' +
          'again; this manual capture clicked nothing.',
          response.state_count ? 'ok' : 'error');
    } else {
      setStatus('Open-state capture failed: ' +
        ((response && response.error) || 'unknown error'), 'error');
    }
  } catch (err) {
    setStatus('Open-state capture failed: ' + err.message, 'error');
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
    // Responsive Scan: measure at the saved test-width ladder through
    // the Chrome debugger, then merge differences, changes, thresholds
    // and mappings. A debugger failure never fails the capture; it
    // only records responsive data Not Detected with the reason.
    setStatus('Capture done. Running Responsive Scan at the ' +
      'saved test-width ladder (Chrome shows a debugging banner ' +
      'during this; test widths are samples, not breakpoints)...');
    try {
      await runResponsiveScan(tab, blueprint);
    } catch (respErr) {
      if (respErr.code === 'PF_CANCELLED') throw respErr;
      if (!blueprint.responsive_capture ||
          blueprint.responsive_capture.status !== 'failed') {
        if (blueprint.capture_environment) {
          blueprint.capture_environment.responsive_pass = 'failed';
        }
        blueprint.limitations = blueprint.limitations || [];
        blueprint.limitations.push('Responsive capture skipped: the Chrome debugger could not be used (' +
          respErr.message + '). The Blueprint holds the current viewport only.');
      }
      setStatus('Responsive Scan did not measure test widths: ' +
        ((blueprint.responsive_capture &&
          blueprint.responsive_capture.user_message) ||
          respErr.message) +
        ' Continuing with the base capture...');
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
      files: ['target-ui.js', 'pill/pill.js']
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


/* ------------------------------------------------------------------ */
/* Phase 3 Group N1: target environment controls. Only the plain     */
/* declaration fields above are read, and only when the user saves.  */
/* Detection runs only on the Read Target Signals gesture, which    */
/* designates the active tab page; it reads rendered markup and     */
/* asset hints through mapper.readTargetSignals, never page form    */
/* values, and never clicks, submits or logs in.                    */
/* ------------------------------------------------------------------ */
function targetMessage(text) {
  if (els['target-message']) {
    els['target-message'].textContent = text || '';
  }
}
function sendTargetMessage(message) {
  return new Promise(function (resolve) {
    try {
      chrome.runtime.sendMessage(message, function (response) {
        if (chrome.runtime.lastError) {
          resolve({ ok: false,
            error: chrome.runtime.lastError.message });
        } else {
          resolve(response || { ok: false,
            error: 'No response from the extension.' });
        }
      });
    } catch (e) {
      resolve({ ok: false, error: e.message });
    }
  });
}
function applyTargetEnvelope(envelope, summary) {
  var values = PixelForgeTargetUi.valuesFromRecord(
    envelope && envelope.environment);
  els['target-elementor-version'].value =
    values.elementor_version;
  els['target-pro'].value = values.elementor_pro;
  els['target-pro-version'].value =
    values.elementor_pro_version;
  els['target-custom-css'].value = values.custom_css;
  els['target-theme-builder'].value = values.theme_builder;
  els['target-editor-mode'].value = values.editor_mode;
  els['target-breakpoints'].value = values.breakpoints;
  els['target-breakpoints-complete'].checked =
    values.breakpoints_complete;
  els['target-summary'].textContent = summary ||
    PixelForgeTargetUi.targetSummaryLine(
      envelope && envelope.environment,
      envelope && envelope.detection);
}
async function loadTargetProfileUi() {
  if (typeof PixelForgeTargetUi === 'undefined') return;
  var res = await sendTargetMessage(
    { type: 'PF_GET_TARGET_PROFILE' });
  if (res.ok) {
    applyTargetEnvelope(res.envelope, res.summary);
  } else {
    els['target-summary'].textContent =
      PixelForgeTargetUi.targetSummaryLine(null, null) +
      ' Stored profile could not be read (' + res.error +
      '); export stays unverified for the target.';
  }
}
function targetValuesFromUi() {
  return {
    elementor_version: els['target-elementor-version'].value,
    elementor_pro: els['target-pro'].value,
    elementor_pro_version: els['target-pro-version'].value,
    custom_css: els['target-custom-css'].value,
    theme_builder: els['target-theme-builder'].value,
    editor_mode: els['target-editor-mode'].value,
    breakpoints: els['target-breakpoints'].value,
    breakpoints_complete:
      !!els['target-breakpoints-complete'].checked
  };
}
async function onSaveTargetProfile() {
  if (busy) return;
  var shaped = PixelForgeTargetUi
    .declarationInputFromValues(targetValuesFromUi());
  if (!shaped.ok) {
    targetMessage('Target profile not saved: ' +
      shaped.errors.join('; '));
    return;
  }
  var parsed = PixelForgeMapper.parseTargetDeclaration(
    shaped.input, { pack: PF_PACK });
  if (!parsed.ok) {
    targetMessage('Target profile not saved: ' +
      parsed.errors.join('; '));
    return;
  }
  var res = await sendTargetMessage({
    type: 'PF_SAVE_TARGET_PROFILE',
    environment: parsed.record });
  if (!res.ok) {
    targetMessage(res.error ||
      'Target profile could not be saved.');
    return;
  }
  applyTargetEnvelope(res.envelope, res.summary);
  targetMessage('Target profile saved on this device. ' +
    'Declared facts stay labelled user-declared in every ' +
    'export; they are not detected facts.' +
    (parsed.record.warnings.length
      ? ' Warnings: ' + parsed.record.warnings.join(' ')
      : ''));
}
async function onClearTargetProfile() {
  if (busy) return;
  var res = await sendTargetMessage(
    { type: 'PF_CLEAR_TARGET_PROFILE' });
  if (!res.ok) {
    targetMessage(res.error ||
      'Target profile could not be cleared.');
    return;
  }
  applyTargetEnvelope(null, res.summary);
  targetMessage(res.message);
}
var TARGET_STACK_FILES = [
  'knowledge/elementor-knowledge.js',
  'knowledge/pack-knowledge.js',
  'knowledge/pack-widgets-1.js', 'knowledge/pack-widgets-2.js',
  'knowledge/pack-widgets-3.js', 'knowledge/pack-widgets-4.js',
  'knowledge/pack-widgets-5.js', 'knowledge/pack-widgets-6.js',
  'knowledge/pack-widgets-7.js', 'knowledge/pack-widgets-8.js',
  'knowledge/pack-widgets-9.js', 'knowledge/pack-widgets-10.js',
  'knowledge/pack-widgets-11.js', 'knowledge/pack-widgets-12.js',
  'knowledge/pack-widgets-13.js', 'knowledge/pack-widgets-14.js',
  'knowledge/pack-widgets-15.js',
  'mapper.js', 'target-ui.js', 'prompt-generator.js'
];
async function onReadTargetSignals() {
  if (busy) return;
  setBusy(true);
  targetMessage('Reading target signals from this page ' +
    '(designated by your click)...');
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await chrome.scripting.executeScript({
      target: { tabId: tab.id }, files: TARGET_STACK_FILES });
    var results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: function () {
        return window.PixelForgeMapper.readTargetSignals(
          document, {
            designated: true, user_gesture: true,
            pack: window.PF_PACK,
            page_url: window.location.href });
      } });
    var detection = results && results[0] &&
      results[0].result;
    if (!detection) {
      throw new Error('No signal record came back from ' +
        'the page; nothing was stored.');
    }
    var res = await sendTargetMessage({
      type: 'PF_SAVE_TARGET_DETECTION',
      detection: detection });
    if (!res.ok) {
      targetMessage(res.error ||
        'Target detection could not be stored.');
      return;
    }
    applyTargetEnvelope(res.envelope, res.summary);
    targetMessage('Target signals stored: ' +
      detection.status + '. ' +
      (detection.warnings || []).join(' '));
  } catch (err) {
    targetMessage('Target signal reading failed: ' +
      err.message + ' Nothing was stored; declare the ' +
      'target facts above instead (ask-and-label).');
  } finally {
    setBusy(false);
  }
}
async function targetExportOptions() {
  if (typeof PixelForgeTargetUi === 'undefined') return {};
  var res = await sendTargetMessage(
    { type: 'PF_GET_TARGET_PROFILE' });
  if (!res.ok) return {};
  return PixelForgeTargetUi.exportOptions(res.envelope);
}

async function onDownloadPrompt() {
  if (!lastBlueprint) return;
  if (typeof PixelForgeMasterPrompt === 'undefined' || typeof PixelForgeMapper === 'undefined' ||
      typeof PF_PACK === 'undefined') {
    setStatus('The Master Build Prompt generator is not loaded. Reload the extension.', 'error');
    return;
  }
  var md;
  try {
    md = PixelForgeMasterPrompt.generate(lastBlueprint,
      PF_PACK, await targetExportOptions());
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
    progressText: progressText,
    responsiveScanSummaryLines: responsiveScanSummaryLines,
    responsiveCompletionSummary: responsiveCompletionSummary,
    STORAGE_KEYS: STORAGE_KEYS
  };
}

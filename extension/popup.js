/*
 * PixelForge popup: four small scan options, everything
 * automatic (owner UI orders 2026-12-11 and 2026-12-12).
 * Scan Section (click-to-pick one section), Scan Full Page,
 * Scan Header, Scan Footer. No toggles or forms: base capture,
 * screenshots, Responsive Scan with auto-menu, high-fidelity
 * CDP pass (matched CSS, hover/focus, pseudo-elements,
 * animations), Elementor knowledge mapping and gap Custom CSS
 * run automatically for the chosen scope. The prompt box shows
 * that scope's prompt only, with Copy Prompt. Engines live in
 * capture.js, responsive.js, hifi.js, mapper.js and
 * prompt-generator.js; this file only orchestrates them.
 * Nothing here is Chrome-verified yet (LV).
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
var lastPromptText = '';
var lastPromptViews = null;
var lastSectionPrompts = [];
var selectedPromptView = 'full';
/* PF7-045: Optimize enabled only after a Full Page
 * prompt has been generated. */
var fullPromptReady = false;
var shotSource = null;
/* Section Map confirm state (PF7-017): original Blueprint is
 * kept untouched so merge toggles undo exactly; locking
 * applies merges to a clone and regenerates the prompt. */
var mapOriginalBlueprint = null;
var mapMergeSelection = {};
var mapLocked = false;
var mapAutoPlan = null;
var mapUserEdited = false;
var shotClone = null;
var busy = false;
var cancelRequested = false;
var controlsTarget = { mode: 'capture', target: 'full page' };

document.addEventListener('DOMContentLoaded', init);

function init() {
  ['btn-scan-section', 'btn-scan-full', 'btn-scan-header',
   'btn-scan-footer', 'btn-select-region', 'btn-cancel', 'btn-copy', 'btn-report', 'btn-optimize',
   'btn-download-md', 'link-download-report', 'status',
   'prompt-box', 'spinner', 'section-map',
   'section-map-title', 'section-map-count',
   'section-map-list', 'btn-lock-map', 'btn-edit-map',
   'loading-bar', 'target-brand', 'section-prompts',
   'verify-original', 'verify-rebuilt', 'btn-verify',
   'btn-copy-delta', 'verify-result', 'verify-heatmap'].forEach(function (id) {
    els[id] = document.getElementById(id);
  });
  els['btn-scan-section'].addEventListener('click',
    function () { onScanSection(); });
  els['btn-scan-full'].addEventListener('click',
    function () { onCapture('full'); });
  els['btn-scan-header'].addEventListener('click',
    function () { onCapture('header'); });
  els['btn-scan-footer'].addEventListener('click',
    function () { onCapture('footer'); });
  els['btn-cancel'].addEventListener('click', onCancelCapture);
  if (els['btn-select-region']) {
    els['btn-select-region'].addEventListener('click',
      onSelectRegion);
  }
  els['btn-copy'].addEventListener('click', onCopyPrompt);
  els['btn-report'].addEventListener('click', onCopyReport);
  if (els['btn-optimize']) {
    els['btn-optimize'].addEventListener('click',
      onOptimizePrompt);
  }
  els['btn-download-md'].addEventListener('click', onDownloadMd);
  if (els['btn-verify']) {
    els['btn-verify'].addEventListener('click', onDiffVerify);
  }
  if (els['btn-copy-delta']) {
    els['btn-copy-delta'].addEventListener('click',
      onCopyDeltaPrompt);
  }
  els['link-download-report'].addEventListener('click',
    onDownloadReport);
  if (els['btn-lock-map']) {
    els['btn-lock-map'].addEventListener('click', onLockMap);
  }
  if (els['target-brand']) {
    try {
      chrome.storage.local.get(['pf_target_brand'])
        .then(function (data) {
          if (data.pf_target_brand) {
            els['target-brand'].value =
              data.pf_target_brand;
          }
        }).catch(function () {});
    } catch (e) { /* input still works this session */ }
    els['target-brand'].addEventListener('change',
      async function () {
        var value = els['target-brand'].value.trim();
        try {
          await chrome.storage.local.set(
            { pf_target_brand: value });
        } catch (e) { /* session only */ }
        if (lastBlueprint) {
          await buildPromptBox(selectedPromptView);
          setStatus('Target brand saved. Prompt updated ' +
            'with the Content Rewrite form.', 'ok');
        }
      });
  }
  if (els['btn-edit-map']) {
    els['btn-edit-map'].addEventListener('click', onEditMap);
  }
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(function (message) {
      if (busy && message && message.type === 'PF_CAPTURE_PROGRESS') {
        setStatus(progressText(message));
      }
    });
  }
  /* A previous scan is still on this device: show its prompt
   * straight away so Copy works without rescanning. */
  PixelForgeCaptureStore.defaultStore().loadBlueprint()
    .then(async function (loaded) {
      if (loaded.blueprint &&
          loaded.blueprint.capture_status === 'complete') {
        lastBlueprint = loaded.blueprint;
        var scope = scanScopeOf(lastBlueprint);
        selectedPromptView = scope;
        /* A picked section arrives through the service worker
         * (the popup closes when the page is clicked), so its
         * responsive and high-fidelity passes run here on
         * reopen, automatically, before the prompt is built. */
        /* PF7-036: never auto-run passes or build the huge
         * prompt on open (that froze the popup). Lazy: Copy
         * builds it on demand with a loading status. */
        var approx = 0;
        try { approx = JSON.stringify(lastBlueprint).length; } catch (e) {}
        if (approx > 30000000) {
          lastBlueprint = null;
          setStatus('Stored scan was too large and was cleared. Scan again.', 'error');
          return;
        }
        setStatus('Last scan ready (' + scopeLabel(scope) +
          '). Press Copy Prompt to build it, or scan again.', 'ok');
        updateActionButtons();
      }
    }).catch(function () { /* no stored capture */ });
}


var SCAN_BUTTONS = ['btn-scan-section', 'btn-scan-full',
  'btn-scan-header', 'btn-scan-footer'];

function scopeLabel(scope) {
  return { section: 'section', full: 'full page',
    header: 'header', footer: 'footer' }[scope] || scope;
}

/* Which scan produced a stored Blueprint, from its own shape:
 * header only, footer only, one section only, else full page. */
function scanScopeOf(blueprint) {
  if (!blueprint) return 'full';
  var sections = (blueprint.pages && blueprint.pages[0] &&
    blueprint.pages[0].sections) || [];
  if (blueprint.header && !blueprint.footer &&
      !sections.length) return 'header';
  if (blueprint.footer && !blueprint.header &&
      !sections.length) return 'footer';
  if (sections.length === 1 && !blueprint.header &&
      !blueprint.footer) return 'section';
  return 'full';
}

/* Scan Section from the popup: arm the click-to-pick overlay.
 * Clicking the page closes the popup; the picked Blueprint is
 * stored by the service worker and finished on reopen. */
/* Drag-select region (PF7-032): popup closes on page
 * click, so the pill bar runs the drag and the scan. */
async function onSelectRegion() {
  if (busy) return;
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await chrome.runtime.sendMessage({
      type: 'PF_SHOW_REGION', tabId: tab.id });
    setStatus('Drag a box on the page. The PixelForge ' +
      'bar scans that region only and holds the prompt ' +
      'for copying.', 'ok');
  } catch (err) {
    setStatus('Select Region could not start: ' +
      err.message, 'error');
  }
}
async function onScanSection() {
  if (busy) return;
  setBusy(true);
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    await runInPage(tab.id, 'pick', { target: 'section' });
    setStatus('Click the section on the page to scan only ' +
      'that section. ArrowUp expands to the parent band, ' +
      'ArrowDown shrinks, Esc cancels. After picking, reopen ' +
      'PixelForge: measuring and the section prompt finish ' +
      'automatically.', 'ok');
  } catch (err) {
    setStatus('Scan Section could not start: ' + err.message,
      'error');
  } finally {
    setBusy(false);
  }
}

/* Responsive + high-fidelity passes for a picked section,
 * run on popup reopen. Failures degrade honestly into the
 * Blueprint limitations, never a fake complete claim. */
async function finishPickedSection() {
  setBusy(true);
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    var blueprint = lastBlueprint;
    setStatus('Section picked. Measuring desktop, tablet ' +
      'and mobile widths...');
    try {
      await runResponsiveScan(tab, blueprint);
    } catch (respErr) {
      blueprint.limitations = blueprint.limitations || [];
      blueprint.limitations.push('Responsive capture skipped ' +
        'for the picked section: ' + respErr.message);
    }
    setStatus('Reading exact CSS, hover and focus states...');
    try {
      await PixelForgeHiFi.capture(tab.id, blueprint,
        runInPage, passOpts());
    } catch (hifiErr) {
      blueprint.limitations = blueprint.limitations || [];
      if (!blueprint.hifi_capture ||
          !blueprint.hifi_capture.error) {
        blueprint.limitations.push('High-fidelity capture ' +
          'skipped for the picked section: ' + hifiErr.message);
      }
    }
    await storeBlueprintLocal(blueprint);
  } catch (err) {
    setStatus('Section measuring did not finish: ' +
      err.message + ' The section prompt still shows what ' +
      'was captured.', 'error');
  } finally {
    setBusy(false);
  }
}

/* ------------------------------------------------------------------ */
/* Status and summary                                                  */
/* ------------------------------------------------------------------ */
function setStatus(message, kind) {
  els.status.textContent = message;
  els.status.className = 'status' + (kind ? ' ' + kind : '');
}

function showSummary(lines) {
  if (!els.summary) return;
  if (!lines || !lines.length) { els.summary.hidden = true; els.summary.textContent = ''; return; }
  els.summary.textContent = lines.join('\n');
  els.summary.hidden = false;
}

function setBusy(value) {
  busy = value;
  if (!value) cancelRequested = false;
  SCAN_BUTTONS.forEach(function (id) {
    if (els[id]) els[id].disabled = value;
  });
  if (els['btn-cancel']) els['btn-cancel'].disabled = !value;
  /* Loading screen (owner order 2026-12-11): spinner and bar stay
   * visible for the whole scan, status line names the stage, the
   * old prompt dims until the new one is ready. */
  if (els.spinner) els.spinner.hidden = !value;
  if (els['loading-bar']) els['loading-bar'].hidden = !value;
  if (els['prompt-box']) {
    els['prompt-box'].classList.toggle('dimmed', value);
  }
  document.body.setAttribute('aria-busy', value ? 'true' : 'false');
  updateActionButtons();
}

/* Cancellation (D3): flag for the debugger passes running in this
 * popup, plus a cancel message into the page for the scroll/walk. */
async function onCancelCapture() {
  if (!busy) {
    try { var t = await getActiveTab(); await runInPage(t.id, 'cancel'); } catch (e) {}
    setBusy(false); setStatus('Cancelled.'); return;
  }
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
    setStatus('Scan complete, but storing it failed (' +
      result.error + '). Copy the prompt now.', 'error');
  }
  return result;
}

/* Group P screenshot pass. Failure of the whole pass degrades to a
 * limitation, never a failed capture; per-shot failures are Not
 * Detected entries inside the Blueprint (P7). */
async function runScreenshotPass(tab, blueprint, preShot) {
  preShot = preShot || {};
  setStatus('Taking screenshots (viewport, header/sections/footer' +
    ', CDP full-page' + ')...');
  try {
    var result = await PixelForgeScreenshots.capture(tab, blueprint, {
      highFidelity: true,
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

function captureVisibleTab(windowId) {
  return new Promise(function (resolve, reject) {
    chrome.tabs.captureVisibleTab(windowId, { format: 'png' },
      function (dataUrl) {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(dataUrl);
        }
      });
  });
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

function updateActionButtons() {
  var ready = !busy && (!!lastPromptText || !!lastBlueprint);
  if (els['btn-copy']) els['btn-copy'].disabled = !ready;
  if (els['btn-report']) {
    els['btn-report'].disabled = !(ready && lastBlueprint);
  }
  if (els['btn-download-md']) els['btn-download-md'].disabled = !ready;
  if (els['btn-optimize']) {
    els['btn-optimize'].disabled =
      busy || !fullPromptReady || !lastBlueprint;
  }
  if (els['link-download-report']) {
    els['link-download-report'].setAttribute('aria-disabled',
      ready && lastBlueprint ? 'false' : 'true');
  }
}

/* Phase 4 Group K1: CSS translation completion summary, copied
 * identically into popup.js and pill/pill.js; keep the copies
 * identical. Counts are recomputed from the translation records,
 * never from a stored summary. Before mapping runs the line says
 * so honestly and claims no block count. */
function cssTranslationSummaryLine(blueprint) {
  var field = blueprint && blueprint.css_translations;
  if (!field || field.status !== 'recorded' ||
      !Array.isArray(field.translations)) {
    return 'CSS translation: not recorded yet (mapping has ' +
      'not run); no CSS block count is claimed.';
  }
  var blocks = 0;
  var unfillable = 0;
  var drops = 0;
  field.translations.forEach(function (record) {
    if (record.css) blocks++;
    if (record.status === 'unfillable') unfillable++;
    drops += (record.sanitization && record.sanitization.counts &&
      record.sanitization.counts.dropped) || 0;
  });
  return 'CSS translation: ' + blocks + ' CSS block(s), ' +
    unfillable + ' unfillable gap(s), ' + drops +
    ' sanitization drop(s).';
}

/* Identical asset summary line for prompt, popup and pill
 * (Group J2). This function is copied verbatim into
 * prompt-generator.js, popup.js and pill/pill.js because each
 * runs in a separate context; keep the copies identical. Counts
 * are recomputed from the records, never from a stored summary.
 * Before mapping runs the line says so honestly and claims no
 * download status. */
  function assetSummaryLine(blueprint) {
    var assets = blueprint && Array.isArray(blueprint.assets)
      ? blueprint.assets : null;
    if (!assets) {
      return 'Assets: no asset records in this capture; no ' +
        'download status is claimed.';
    }
    var records = assets.filter(function (a) {
      return a && a.asset_id;
    });
    if (!records.length && assets.length) {
      return 'Assets: library not recorded yet (mapping has ' +
        'not run); ' + assets.length + ' discovered asset ' +
        'reference(s) recorded, no download status is claimed ' +
        'and nothing has been downloaded.';
    }
    var excluded = blueprint.asset_library &&
      Array.isArray(blueprint.asset_library.excluded)
      ? blueprint.asset_library.excluded.length : 0;
    if (!records.length) {
      return 'Assets: 0 in the asset library (no downloadable ' +
        'or inline assets were discovered); ' + excluded +
        ' excluded tracking/hidden; licence unknown - confirm ' +
        'authorization for any file you add yourself.';
    }
    var kinds = ['image', 'video', 'svg', 'font', 'icon',
      'background', 'poster', 'embed'];
    var statuses = ['downloadable', 'downloaded', 'restricted',
      'missing', 'generated_css', 'inline_vector',
      'external_embed', 'not_verified'];
    var byKind = {};
    var byStatus = {};
    var crossOrigin = 0;
    var possiblyExpired = 0;
    records.forEach(function (record) {
      byKind[record.kind] = (byKind[record.kind] || 0) + 1;
      byStatus[record.download_status] =
        (byStatus[record.download_status] || 0) + 1;
      if (record.provenance &&
          record.provenance.origin_class === 'cross-origin') {
        crossOrigin++;
      }
      if (record.possibly_expired) possiblyExpired++;
    });
    function counted(order, counts) {
      return order.filter(function (key) {
        return counts[key];
      }).map(function (key) {
        return key + ' ' + counts[key];
      }).join(', ');
    }
    return 'Assets: ' + records.length + ' in library (' +
      counted(kinds, byKind) + '; status: ' +
      counted(statuses, byStatus) + '), ' + excluded +
      ' excluded tracking/hidden, ' + crossOrigin +
      ' cross-origin' +
      (possiblyExpired
        ? ', ' + possiblyExpired + ' possibly expired ' +
          '(stripped URL parameters)' : '') +
      ', licence unknown - confirm authorization.';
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
    assetSummaryLine(blueprint)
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
  lines.push(cssTranslationSummaryLine(blueprint));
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
async function onCapture(scope) {
  scope = scope || 'full';
  if (busy) return;
  setBusy(true);
  setStatus('Scanning ' + scopeLabel(scope) + '...');
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    /* Viewport screenshot at capture time (P2), before auto-scroll. */
    var preShot = await preCaptureViewportShot(tab);
    var blueprint = await runInPage(tab.id,
      scope === 'full' ? 'capture' : scope);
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
    setStatus('Page captured. Measuring desktop, tablet and mobile widths (Chrome shows a debugging banner)...');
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
    // High-fidelity pass, always on (owner order 2026-12-11): matched author rules, pseudo elements,
    // hover and focus states and animation evidence through CDP. Failure
    // keeps the normal capture and adds a limitation note.
    {
      setStatus('Measuring responsive widths done. Reading exact CSS, hover and focus states...');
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
    await storeBlueprintLocal(blueprint);
    setStatus('Building your ' + scopeLabel(scope) +
      ' prompt...');
    await buildPromptBox(scope);
    setStatus('Done. Copy the ' + scopeLabel(scope) +
      ' prompt and paste it to your AI.', 'ok');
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

function breakpointsSource() {
  if (typeof PF_PACK !== 'undefined' && PF_PACK.breakpoints) return PF_PACK.breakpoints;
  if (typeof PF_KNOWLEDGE !== 'undefined' && PF_KNOWLEDGE.BREAKPOINTS) return PF_KNOWLEDGE.BREAKPOINTS;
  return null;
}

/* ------------------------------------------------------------------ */
/* Phase 3 Group N1: target environment controls. Only the plain     */
/* declaration fields above are read, and only when the user saves.  */
/* Detection runs only on the Read Target Signals gesture, which    */
/* designates the active tab page; it reads rendered markup and     */
/* asset hints through mapper.readTargetSignals, never page form    */
/* values, and never clicks, submits or logs in.                    */
/* ------------------------------------------------------------------ */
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
async function targetExportOptions() {
  var options = {};
  if (typeof PixelForgeTargetUi !== 'undefined') {
    var res = await sendTargetMessage(
      { type: 'PF_GET_TARGET_PROFILE' });
    if (res.ok) {
      options = PixelForgeTargetUi
        .exportOptions(res.envelope);
    }
  }
  var input = els['target-brand'];
  var value = input ? input.value.trim() : '';
  if (!value) {
    try {
      var data = await chrome.storage.local.get(
        ['pf_target_brand']);
      value = String(data.pf_target_brand || '').trim();
      if (value && input) input.value = value;
    } catch (e) { /* empty means builder uses own site */ }
  }
  options.target_brand_name = value;
  return options;
}

function downloadBlob(blob, filename) {
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
}

function exportStackReady() {
  return typeof PixelForgeMasterPrompt !== 'undefined' &&
    typeof PixelForgeMapper !== 'undefined' &&
    typeof PF_PACK !== 'undefined';
}

async function buildExportSet(screenshotBytes) {
  var options = await targetExportOptions();
  if (screenshotBytes) options.screenshot_bytes = screenshotBytes;
  var set = PixelForgeMasterPrompt.generateExports(
    lastBlueprint, PF_PACK, options);
  lastBlueprint.exports = set.exports_record;
  await PixelForgeCaptureStore.defaultStore()
    .saveBlueprint(lastBlueprint);
  return set;
}

/* Phase 5 Groups I2/I3/L1: Asset Library panel and user-triggered   */
/* downloads. The panel renders grouped records with lazy            */
/* no-referrer thumbnails (preview loads only, gated like downloads: */
/* no private/token URLs), open-original links, per-asset download,  */
/* status and reuse. A file is requested only from an explicit       */
/* Download or Bulk Download click, with credentials omitted, and    */
/* the real outcome is recorded on the stored Blueprint. Manifest    */
/* JSON/CSV export never requests an asset file.                     */
/* ------------------------------------------------------------------ */
var assetBulkRunning = false;
var assetBulkCancelRequested = false;

function assetCore() {
  if (typeof PixelForgeAssets !== 'undefined') {
    return PixelForgeAssets;
  }
  if (typeof require === 'function' &&
      typeof module !== 'undefined' && module && module.exports) {
    try { return require('./asset-library.js'); }
    catch (e) { return null; }
  }
  return null;
}

/* Panel model, pure shaping over the Blueprint so Node tests can
 * prove grouping, reuse and bulk counts without a DOM. Records
 * already on the Blueprint are used as-is; a pre-mapping
 * Blueprint is derived without mutating it (the library is
 * applied and persisted only on an explicit manifest/download
 * click, see ensureAssetLibraryApplied). */
function assetPanelModel(blueprint) {
  var core = assetCore();
  var model = { summary_line: assetSummaryLine(blueprint),
    groups: [], records: [], excluded_count: 0,
    bulk_eligible: 0, bulk_skipped: [], derived: false,
    has_capture: !!blueprint };
  if (!blueprint || !core) return model;
  var records = (blueprint.assets || []).filter(function (a) {
    return a && a.asset_id;
  });
  var excluded = blueprint.asset_library &&
    Array.isArray(blueprint.asset_library.excluded)
    ? blueprint.asset_library.excluded : [];
  if (!records.length && (blueprint.assets || []).length) {
    var library = core.buildAssetLibrary(blueprint);
    records = library.records;
    excluded = library.excluded;
    model.derived = true;
    model.summary_line = assetSummaryLine({
      assets: records,
      asset_library: { excluded: excluded } });
  }
  model.records = records;
  model.excluded_count = excluded.length;
  var sourceUrl = blueprint.source && blueprint.source.url;
  var plan = core.planBulkDownload(records,
    { source_url: sourceUrl });
  model.bulk_eligible = plan.eligible.length;
  model.bulk_skipped = plan.skipped;
  var rank = { header: 0, section: 1, footer: 2, page: 3,
    unknown: 4 };
  var groups = {};
  var order = [];
  records.forEach(function (record) {
    var usages = Array.isArray(record.used_in) &&
      record.used_in.length ? record.used_in
      : [{ location: 'unknown' }];
    var seen = {};
    usages.forEach(function (usage) {
      var key;
      var title;
      if (usage.location === 'section') {
        var name = usage.section_name || usage.section_id ||
          'Unnamed section';
        key = 'section:' + name;
        title = 'Section: ' + name;
      } else if (usage.location === 'header') {
        key = 'header'; title = 'Header';
      } else if (usage.location === 'footer') {
        key = 'footer'; title = 'Footer';
      } else if (usage.location === 'page') {
        key = 'page'; title = 'Page (head and metadata)';
      } else {
        key = 'unknown'; title = 'Unknown location';
      }
      if (!groups[key]) {
        groups[key] = { key: key, title: title, entries: [] };
        order.push(key);
      }
      if (!seen[key]) {
        seen[key] = true;
        groups[key].entries.push({ record: record,
          usage: usage, reuse: false, first_group: null });
      }
    });
  });
  order.sort(function (a, b) {
    var ra = rank[a.split(':')[0]];
    var rb = rank[b.split(':')[0]];
    if (ra !== rb) return ra - rb;
    return order.indexOf(a) - order.indexOf(b);
  });
  var detailed = {};
  model.groups = order.map(function (key) {
    var group = groups[key];
    group.entries.forEach(function (entry) {
      if (detailed[entry.record.asset_id]) {
        entry.reuse = true;
        entry.first_group = detailed[entry.record.asset_id];
      } else {
        detailed[entry.record.asset_id] = group.title;
      }
    });
    return group;
  });
  return model;
}

function assetThumbnailUrl(record, sourceUrl) {
  var core = assetCore();
  if (!core || !record) return null;
  if (['image', 'poster', 'icon', 'background', 'svg']
      .indexOf(record.kind) === -1) return null;
  var gate = core.validateDownloadUrl(
    record.resolved_url || record.source_url,
    { base_url: sourceUrl });
  return gate.ok ? gate.url : null;
}


/* Prompt box per scan scope: Full Page is body sections only;
 * header and footer are separate scans (prompt-generator.js). */
async function buildPromptBox(view, extraOptions) {
  if (!lastBlueprint || !exportStackReady()) return '';
  setStatus('Building prompt...');
  await new Promise(function (r) { setTimeout(r, 30); });
  var options = Object.assign({},
    await targetExportOptions(), extraOptions || {});
  var combined = PixelForgeMasterPrompt.generateCombinedPrompt(
    lastBlueprint, PF_PACK, options);
  if ((view || selectedPromptView) === 'full') {
    fullPromptReady = true;
  }
  lastPromptText = combined.text;
  lastPromptViews = combined.views || { full: combined.text };
  lastSectionPrompts = combined.section_prompts || [];
  renderSectionPrompts();
  lastBlueprint.exports = combined.exports_record;
  try {
    await PixelForgeCaptureStore.defaultStore()
      .saveBlueprint(lastBlueprint);
  } catch (e) { /* prompt stays copyable from memory */ }
  selectPromptView(view || selectedPromptView);
  renderSectionMap(view || selectedPromptView);
  updateActionButtons();
  return lastPromptText;
}

/* The scan scope selects the view (owner order 2026-12-12):
 * section, full, header or footer prompt in the box. Copy and
 * Download use the shown text. */
function selectedPromptText() {
  if (lastPromptViews && lastPromptViews[selectedPromptView]) {
    return lastPromptViews[selectedPromptView];
  }
  return lastPromptText;
}

function selectPromptView(view) {
  if (!lastPromptViews || !lastPromptViews[view]) view = 'full';
  selectedPromptView = view;
  if (els['prompt-box']) {
    els['prompt-box'].value = selectedPromptText();
    els['prompt-box'].hidden = !selectedPromptText();
    els['prompt-box'].scrollTop = 0;
  }
}

/* Section Map confirm (PF7-017): after a Full Page scan,
 * detected sections with confidence and candidate marks;
 * merge toggle per section (undo by toggling back), lock
 * the count, prompt regenerates from the locked map. */
/* Inspect highlight (PF7-034): hovering a Section Map
 * row highlights that exact region on the page (blue box
 * for a section, orange for an unnamed/candidate
 * fragment, label with name, type, confidence, size),
 * like DevTools inspect. Mouse leave clears it. The
 * popup cannot touch the page directly, so the service
 * worker injects inspect-highlight.js and shows/clears. */
async function highlightSectionOnPage(entry) {
  try {
    if (typeof PixelForgeInspect === 'undefined') return;
    var spec = PixelForgeInspect.highlightSpec(entry);
    if (!spec) return;
    var tab = await getActiveTab();
    await chrome.runtime.sendMessage({
      type: 'PF_HIGHLIGHT_SECTION',
      tabId: tab.id, spec: spec });
  } catch (e) { /* highlight is inspection aid only */ }
}
async function clearSectionHighlight() {
  try {
    var tab = await getActiveTab();
    await chrome.runtime.sendMessage({
      type: 'PF_CLEAR_HIGHLIGHT', tabId: tab.id });
  } catch (e) { /* nothing to clear */ }
}
async function loadStoredMapPattern(blueprint) {
  try {
    var origin = PixelForgeSectionMap.originOf(blueprint);
    if (!origin || !chrome.storage ||
        !chrome.storage.local) return;
    var key = PixelForgeSectionMap.patternKey(origin);
    var data = await chrome.storage.local.get([key]);
    if (!data[key] || mapUserEdited || mapLocked ||
        mapOriginalBlueprint !== blueprint) return;
    mapAutoPlan = PixelForgeSectionMap.autoMergePlan(
      blueprint, data[key]);
    mapMergeSelection = {};
    mapAutoPlan.merge_indexes.forEach(function (i) {
      mapMergeSelection[i] = true;
    });
    renderSectionMap('full');
  } catch (e) { /* auto rules already applied */ }
}
async function saveStoredMapPattern(blueprint, merges) {
  try {
    var origin = PixelForgeSectionMap.originOf(blueprint);
    if (!origin || !chrome.storage ||
        !chrome.storage.local) return;
    var pattern = PixelForgeSectionMap
      .patternFromSelection(blueprint, merges,
        mapAutoPlan ? mapAutoPlan.merge_indexes : []);
    var data = {};
    data[PixelForgeSectionMap.patternKey(origin)] = pattern;
    await chrome.storage.local.set(data);
  } catch (e) { /* lock still applies this session */ }
}
function renderSectionMap(view) {
  var box = els['section-map'];
  if (!box || typeof PixelForgeSectionMap === 'undefined') {
    return;
  }
  if (view !== 'full' || !lastBlueprint) {
    box.hidden = true;
    return;
  }
  if (!mapOriginalBlueprint ||
      (mapOriginalBlueprint !== lastBlueprint && !mapLocked)) {
    mapOriginalBlueprint = lastBlueprint;
    mapLocked = false;
    mapUserEdited = false;
    /* PF7-019 auto-merge by default; owner undoes
     * exceptions only. Stored per-origin corrections
     * load async and reapply if untouched. */
    mapAutoPlan = PixelForgeSectionMap.autoMergePlan(
      mapOriginalBlueprint);
    mapMergeSelection = {};
    mapAutoPlan.merge_indexes.forEach(function (i) {
      mapMergeSelection[i] = true;
    });
    loadStoredMapPattern(mapOriginalBlueprint);
  }
  var map = PixelForgeSectionMap.buildSectionMap(
    mapOriginalBlueprint);
  if (map.detected_count < 2) { box.hidden = true; return; }
  box.hidden = false;
  var merges = Object.keys(mapMergeSelection)
    .filter(function (k) { return mapMergeSelection[k]; })
    .map(Number);
  var locked = PixelForgeSectionMap.lockedCount(map, merges);
  els['section-map-title'].textContent = mapLocked
    ? 'Section Map (locked)'
    : 'Section Map: auto-merged, undo exceptions';
  els['section-map-count'].textContent =
    map.detected_count + ' detected, ' +
    (mapAutoPlan ? mapAutoPlan.auto_count +
      ' auto-merged, ' : '') +
    locked + ' after merge';
  var list = els['section-map-list'];
  list.textContent = '';
  map.entries.forEach(function (entry) {
    var row = document.createElement('div');
    row.className = 'section-map-row' +
      (mapMergeSelection[entry.index] ? ' merged' : '') +
      (entry.fragment ? ' fragment' : '');
    row.title = 'Hover to highlight this ' +
      (entry.fragment ? 'fragment' : 'section') +
      ' on the page';
    row.addEventListener('mouseenter', function () {
      highlightSectionOnPage(entry);
    });
    row.addEventListener('mouseleave', function () {
      clearSectionHighlight();
    });
    var name = document.createElement('span');
    name.className = 'sm-name';
    name.textContent = (entry.index + 1) + '. ' + entry.name;
    name.title = entry.name;
    row.appendChild(name);
    if (mapAutoPlan && mapAutoPlan.reasons[entry.index] &&
        mapMergeSelection[entry.index]) {
      var auto = document.createElement('span');
      auto.className = 'sm-candidate';
      auto.textContent = 'auto';
      auto.title = mapAutoPlan.reasons[entry.index];
      row.appendChild(auto);
    } else if (entry.candidate) {
      var cand = document.createElement('span');
      cand.className = 'sm-candidate';
      cand.textContent = 'candidate';
      row.appendChild(cand);
    }
    var score = document.createElement('span');
    score.className = 'sm-score';
    score.textContent = entry.score !== null
      ? Math.round(entry.score * 100) + '%' : 'n/a';
    row.appendChild(score);
    if (entry.can_merge && !mapLocked) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = mapMergeSelection[entry.index]
        ? 'Undo merge' : 'Merge up';
      btn.addEventListener('click', function () {
        mapUserEdited = true;
        mapMergeSelection[entry.index] =
          !mapMergeSelection[entry.index];
        renderSectionMap('full');
      });
      row.appendChild(btn);
    }
    list.appendChild(row);
  });
  els['btn-lock-map'].hidden = mapLocked;
  els['btn-lock-map'].textContent =
    'Lock ' + locked + ' sections';
  els['btn-edit-map'].hidden = !mapLocked;
}

async function onLockMap() {
  if (!mapOriginalBlueprint ||
      typeof PixelForgeSectionMap === 'undefined') return;
  var merges = Object.keys(mapMergeSelection)
    .filter(function (k) { return mapMergeSelection[k]; })
    .map(Number);
  lastBlueprint = PixelForgeSectionMap.applySectionMap(
    mapOriginalBlueprint, merges,
    { auto_reasons: mapAutoPlan
        ? mapAutoPlan.reasons : {} });
  mapLocked = true;
  await saveStoredMapPattern(mapOriginalBlueprint, merges);
  await buildPromptBox('full');
  setStatus('Section Map locked: ' +
    lastBlueprint.section_map.locked_count +
    ' sections (detected ' +
    lastBlueprint.section_map.detected_count +
    '). Copy the prompt.', 'ok');
}

function onEditMap() {
  mapLocked = false;
  renderSectionMap('full');
  setStatus('Section Map unlocked for editing. Merge or ' +
    'undo, then lock again to regenerate the prompt.');
}


/* Per-section prompts (PF7-031): list with Copy per
 * section, self-contained prompt each. */
function renderSectionPrompts() {
  var box = els['section-prompts'];
  if (!box) return;
  box.textContent = '';
  if (!lastSectionPrompts.length) { box.hidden = true; return; }
  box.hidden = false;
  var head = document.createElement('div');
  head.textContent = 'Copy one section at a time (' +
    lastSectionPrompts.length + ' sections)';
  box.appendChild(head);
  lastSectionPrompts.forEach(function (sp) {
    var row = document.createElement('div');
    row.className = 'row';
    var label = document.createElement('span');
    label.textContent = sp.index + '. ' + sp.name;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Copy';
    btn.setAttribute('aria-label',
      'Copy section ' + sp.index + ' prompt');
    btn.addEventListener('click', async function () {
      await copyText(sp.text);
      btn.textContent = 'Copied';
      setTimeout(function () { btn.textContent = 'Copy'; },
        1500);
    });
    row.appendChild(label);
    row.appendChild(btn);
    box.appendChild(row);
  });
}

async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) { /* fall through to the textarea path */ }
  }
  var box = els['prompt-box'];
  if (!box) return false;
  box.hidden = false;
  box.focus();
  box.select();
  try {
    return document.execCommand('copy');
  } catch (e) {
    return false;
  }
}

/* Optimize This Prompt (PF7-045 owner addition):
 * enabled only after the Full Page prompt exists;
 * regenerates it optimized, brain in control. */
async function onOptimizePrompt() {
  if (!fullPromptReady || !lastBlueprint || busy) return;
  setBusy(true);
  try {
    await buildPromptBox('full', { optimized: true });
    setStatus('Optimized prompt ready: lightning fast, ' +
      'pro smooth motion, brain timing. Copy it.', 'ok');
  } catch (e) {
    setStatus('Optimize failed: ' + e.message, 'error');
  } finally {
    setBusy(false);
    updateActionButtons();
  }
}

async function onCopyPrompt() {
  if (!selectedPromptText() && lastBlueprint) {
    try { await buildPromptBox(selectedPromptView); }
    catch (e) { setStatus('Prompt build failed: ' + e.message, 'error'); return; }
  }
  if (!selectedPromptText()) return;
  var ok = await copyText(selectedPromptText());
  if (ok) {
    els['btn-copy'].textContent = 'Copied';
    setStatus('Copied. Paste it to your AI and build step by step.', 'ok');
    setTimeout(function () {
      els['btn-copy'].textContent = 'Copy Prompt';
    }, 2000);
  } else {
    setStatus('Copy was blocked. The prompt is selected in the box; press Ctrl+C.', 'error');
  }
}

function onDownloadMd() {
  if (!selectedPromptText()) return;
  var host = 'page';
  try {
    host = new URL(lastBlueprint.source.url).hostname || host;
  } catch (e) { /* keep generic name */ }
  downloadBlob(new Blob([selectedPromptText()],
    { type: 'text/markdown' }),
    'pixelforge-' + (selectedPromptView === 'full'
      ? 'master-prompt'
      : selectedPromptView === 'section'
        ? 'section-prompt' : selectedPromptView + '-guide') +
      '-' + host + '.md');
  setStatus('Master prompt downloaded as .md.', 'ok');
}

/* Scan report (owner order 2026-12-12, PF7-015): built from
 * the stored Blueprint only, no new capture. Report copies
 * the report text; the small link downloads it as .md. */
function scanReportText() {
  if (!lastBlueprint ||
      typeof PixelForgeScanReport === 'undefined') return '';
  var version = '';
  try {
    version = chrome.runtime.getManifest().version_name || '';
  } catch (e) { /* report falls back to capture version */ }
  return PixelForgeScanReport.buildReport(lastBlueprint, {
    scope: selectedPromptView,
    extension_version: version || undefined
  });
}

async function copyReportText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) { /* fall through to the textarea path */ }
  }
  var tmp = document.createElement('textarea');
  tmp.value = text;
  tmp.style.position = 'fixed';
  tmp.style.opacity = '0';
  document.body.appendChild(tmp);
  tmp.focus();
  tmp.select();
  try {
    return document.execCommand('copy');
  } catch (e) {
    return false;
  } finally {
    tmp.remove();
  }
}

async function onCopyReport() {
  var text = scanReportText();
  if (!text) return;
  var ok = await copyReportText(text);
  if (ok) {
    els['btn-report'].textContent = 'Copied';
    setStatus('Scan report copied. Compare it against the ' +
      'real page to find detection gaps.', 'ok');
    setTimeout(function () {
      els['btn-report'].textContent = 'Report';
    }, 2000);
  } else {
    setStatus('Report copy was blocked. Use Download ' +
      'report .md instead.', 'error');
  }
}

function onDownloadReport(event) {
  if (event) event.preventDefault();
  var text = scanReportText();
  if (!text) return;
  var host = 'page';
  try {
    host = new URL(lastBlueprint.source.url).hostname || host;
  } catch (e) { /* keep generic name */ }
  downloadBlob(new Blob([text], { type: 'text/markdown' }),
    'pixelforge-scan-report-' + host + '.md');
  setStatus('Scan report downloaded as .md.', 'ok');
}

/* Node test export (Phase 1 B3/B5): inert in the popup, which has no
 * Node process or CommonJS module. */
if (typeof module !== 'undefined' && module && module.exports &&
    typeof process !== 'undefined' && process.versions && process.versions.node) {
  module.exports = {
    acceptsSchemaVersion: acceptsSchemaVersion,
    renderSectionMap: renderSectionMap,
    blueprintSummaryLines: blueprintSummaryLines,
    cssTranslationSummaryLine: cssTranslationSummaryLine,
    assetSummaryLine: assetSummaryLine,
    assetPanelModel: assetPanelModel,
    captureControlsLines: captureControlsLines,
    progressText: progressText,
    responsiveScanSummaryLines: responsiveScanSummaryLines,
    responsiveCompletionSummary: responsiveCompletionSummary,
    STORAGE_KEYS: STORAGE_KEYS
  };
}


/* Diff Verify loop (PF7-049): local files only, no
 * network. Same width per device, heatmap drawn from
 * the pure diff module, delta prompt copyable. */
var lastDeltaPrompt = '';
async function onDiffVerify() {
  var original = els['verify-original'] &&
    els['verify-original'].files[0];
  var rebuilt = els['verify-rebuilt'] &&
    els['verify-rebuilt'].files[0];
  var out = els['verify-result'];
  if (!original || !rebuilt) {
    if (out) out.textContent = 'Choose the original ' +
      'and rebuilt screenshots first, same width ' +
      '(desktop, tablet 1024, or mobile 767).';
    return;
  }
  if (!window.PixelForgeDiffVerify) {
    if (out) out.textContent = 'Diff Verify module ' +
      'not loaded; reload the extension.';
    return;
  }
  if (out) out.textContent = 'Running diff...';
  try {
    var result = await window.PixelForgeDiffVerify
      .compareFiles(original, rebuilt, {});
    if (!result.ok) {
      if (out) out.textContent = result.error;
      return;
    }
    lastDeltaPrompt = result.deltaPrompt || '';
    if (els['btn-copy-delta']) {
      els['btn-copy-delta'].disabled = !lastDeltaPrompt;
    }
    if (out) {
      out.textContent = result.verdict + ': pixel ' +
        'diff ' + result.pixelDiffPercent + '%, ' +
        'SSIM ' + result.ssim + ', max shift ' +
        result.maxShiftPx + 'px, worst region ' +
        (result.worstRegions[0]
          ? result.worstRegions[0].pixelDiffPercent
          : 0) + '%. ' + result.heightNote + '.';
    }
    var canvas = els['verify-heatmap'];
    if (canvas && result.heatmap) {
      canvas.width = result.width;
      canvas.height = result.height;
      canvas.hidden = false;
      canvas.getContext('2d').putImageData(
        new ImageData(result.heatmap, result.width,
          result.height), 0, 0);
    }
  } catch (e) {
    if (out) out.textContent = 'Diff Verify failed: ' +
      e.message;
  }
}
async function onCopyDeltaPrompt() {
  if (!lastDeltaPrompt) return;
  try {
    await navigator.clipboard.writeText(lastDeltaPrompt);
    els['btn-copy-delta'].textContent = 'Copied';
    setTimeout(function () {
      els['btn-copy-delta'].textContent =
        'Copy Delta Fix Prompt';
    }, 1600);
  } catch (e) {
    if (els['verify-result']) {
      els['verify-result'].textContent =
        'Clipboard blocked; delta prompt: ' +
        lastDeltaPrompt;
    }
  }
}

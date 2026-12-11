/*
 * PixelForge popup: one button, everything automatic
 * (owner UI order 2026-12-11). Scan This Page runs the full
 * pipeline with no toggles or forms: base capture (header,
 * footer, sections, assets), screenshots, Responsive Scan with
 * auto-menu, high-fidelity CDP pass (matched CSS, hover/focus,
 * pseudo-elements, animations), Elementor knowledge mapping and
 * gap Custom CSS. The result is one combined master prompt
 * (Main Page + Header Guide + Footer Guide) in a box with a
 * Copy Prompt button. Engines live in capture.js, responsive.js,
 * hifi.js, mapper.js and prompt-generator.js; this file only
 * orchestrates them. Nothing here is Chrome-verified yet (LV).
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
var selectedPromptView = 'full';
var shotSource = null;
var shotClone = null;
var busy = false;
var cancelRequested = false;
var controlsTarget = { mode: 'capture', target: 'full page' };

document.addEventListener('DOMContentLoaded', init);

function init() {
  ['btn-scan-page', 'btn-cancel', 'btn-copy', 'btn-download-md',
   'status', 'prompt-box', 'spinner', 'loading-bar',
   'prompt-tabs'].forEach(function (id) {
    els[id] = document.getElementById(id);
  });
  if (els['prompt-tabs']) {
    els['prompt-tabs'].querySelectorAll('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        selectPromptView(tab.getAttribute('data-view'));
      });
    });
  }
  els['btn-scan-page'].addEventListener('click', onCapture);
  els['btn-cancel'].addEventListener('click', onCancelCapture);
  els['btn-copy'].addEventListener('click', onCopyPrompt);
  els['btn-download-md'].addEventListener('click', onDownloadMd);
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
    .then(function (loaded) {
      if (loaded.blueprint &&
          loaded.blueprint.capture_status === 'complete') {
        lastBlueprint = loaded.blueprint;
        return buildPromptBox().then(function () {
          setStatus('Last scan loaded. Copy the prompt, or ' +
            'Scan This Page to scan again.', 'ok');
        });
      }
    }).catch(function () { /* no stored capture */ });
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
  if (els['btn-scan-page']) {
    els['btn-scan-page'].disabled = value;
    els['btn-scan-page'].textContent =
      value ? 'Scanning...' : 'Scan This Page';
  }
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
  var ready = !busy && !!lastPromptText;
  if (els['btn-copy']) els['btn-copy'].disabled = !ready;
  if (els['btn-download-md']) els['btn-download-md'].disabled = !ready;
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
async function onCapture() {
  if (busy) return;
  setBusy(true);
  setStatus('Scanning this page...');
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
    setStatus('Building your master prompt...');
    await buildPromptBox();
    setStatus('Done. Copy the prompt and paste it to your AI.', 'ok');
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
  if (typeof PixelForgeTargetUi === 'undefined') return {};
  var res = await sendTargetMessage(
    { type: 'PF_GET_TARGET_PROFILE' });
  if (!res.ok) return {};
  return PixelForgeTargetUi.exportOptions(res.envelope);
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


/* Combined master prompt box: Main Page guide + Header guide +
 * Footer guide in one copyable text (prompt-generator.js). */
async function buildPromptBox() {
  if (!lastBlueprint || !exportStackReady()) return '';
  var options = await targetExportOptions();
  var combined = PixelForgeMasterPrompt.generateCombinedPrompt(
    lastBlueprint, PF_PACK, options);
  lastPromptText = combined.text;
  lastPromptViews = combined.views || { full: combined.text };
  lastBlueprint.exports = combined.exports_record;
  try {
    await PixelForgeCaptureStore.defaultStore()
      .saveBlueprint(lastBlueprint);
  } catch (e) { /* prompt stays copyable from memory */ }
  if (els['prompt-tabs']) els['prompt-tabs'].hidden = false;
  selectPromptView(selectedPromptView);
  updateActionButtons();
  return lastPromptText;
}

/* Full Prompt / Header / Footer chips above the box (owner order
 * 2026-12-12). Copy and Download use the selected view. */
function selectedPromptText() {
  if (lastPromptViews && lastPromptViews[selectedPromptView]) {
    return lastPromptViews[selectedPromptView];
  }
  return lastPromptText;
}

function selectPromptView(view) {
  if (!lastPromptViews || !lastPromptViews[view]) view = 'full';
  selectedPromptView = view;
  if (els['prompt-tabs']) {
    els['prompt-tabs'].querySelectorAll('.tab').forEach(function (tab) {
      tab.classList.toggle('active',
        tab.getAttribute('data-view') === view);
    });
  }
  if (els['prompt-box']) {
    els['prompt-box'].value = selectedPromptText();
    els['prompt-box'].hidden = !selectedPromptText();
    els['prompt-box'].scrollTop = 0;
  }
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

async function onCopyPrompt() {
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
      ? 'master-prompt' : selectedPromptView + '-guide') +
      '-' + host + '.md');
  setStatus('Master prompt downloaded as .md.', 'ok');
}

/* Node test export (Phase 1 B3/B5): inert in the popup, which has no
 * Node process or CommonJS module. */
if (typeof module !== 'undefined' && module && module.exports &&
    typeof process !== 'undefined' && process.versions && process.versions.node) {
  module.exports = {
    acceptsSchemaVersion: acceptsSchemaVersion,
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

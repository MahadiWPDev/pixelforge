/*
 * PixelForge in-page pill bar: four small scan options,
 * everything automatic (owner UI orders 2026-12-11 and
 * 2026-12-12). Scan Section (click-to-pick), Scan Full Page,
 * Scan Header, Scan Footer. The service worker runs
 * screenshots, Responsive Scan with auto-menu and the
 * high-fidelity pass; that scope's prompt appears in a box
 * with Copy Prompt. Shadow root, draggable, close button.
 * Form values, passwords, cookies and tokens are never read.
 */
(function () {
  'use strict';

  if (window.__pixelForgePill) {
    return; // Already injected in this page.
  }

  /* Schema-version acceptance (Phase 1 B5, owner decision D1):
   * additive fields ship under "1.0"; old-shape and new-shape "1.0"
   * Blueprints are both accepted, a future additive 1.x is accepted,
   * a breaking 2.x or garbled version is not. Copied into popup.js,
   * background/service-worker.js and content/capture.js; keep the
   * copies identical. */
  function acceptsSchemaVersion(version) {
    return typeof version === 'string' && /^1\.\d+$/.test(version);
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

  /* Pure status shaping so Node tests can prove the pill summary does
   * not break on the Phase 1 additive keys (B3). */
  function pillCaptureSummary(blueprint) {
    var sections = (blueprint.pages && blueprint.pages[0] &&
      blueprint.pages[0].sections) || [];
    var text = 'Full page captured: ' + sections.length + ' sections' +
      (blueprint.header ? ' + header' : '') +
      (blueprint.footer ? ' + footer' : '');
    if (blueprint.capture_qa && blueprint.capture_qa.counts) {
      text += ', QA ' + blueprint.capture_qa.counts.pass + ' pass / ' +
        blueprint.capture_qa.counts.fail + ' fail';
    }
    var summary = blueprint.confidence_summary;
    if (summary && Array.isArray(summary.not_detected) &&
        summary.not_detected.length) {
      text += ', ' + summary.not_detected.length +
        ' Not Detected item groups noted';
    }
    text += '. ' + cssTranslationSummaryLine(blueprint) +
      ' ' + assetSummaryLine(blueprint);
    return text;
  }

  /* Pre-capture controls summary lines (Group D1). Pure shaping,
   * copied from popup.js; keep the copies identical. */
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

  /* Progress status text (Group D2). Pure shaping, copied from
   * popup.js; keep the copies identical. */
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


  var HOST_ID = 'pf-pill-host';
  var host = null;
  var shadow = null;
  var statusEl = null;
  var spinnerEl = null;
  var loadingBarEl = null;
  var promptEl = null;
  var lastPromptText = '';
  var lastPromptViews = null;
  var lastSectionPrompts = [];
  var sectionPromptsEl = null;
  var pendingRegionRect = null;
  var selectedPromptView = 'full';
  var fullPromptReady = false;
  var buttons = {};
  var busy = false;
  var lastBlueprint = null;
  var mapEl = null;
  var verifyEl = null;
  var verifyOriginalEl = null;
  var verifyRebuiltEl = null;
  var verifyResultEl = null;
  var verifyHeatmapEl = null;
  var lastDeltaPrompt = '';
  var mapOriginalBlueprint = null;
  var mapMergeSelection = {};
  var mapLocked = false;
  var mapAutoPlan = null;
  var mapUserEdited = false;
  var targetBrandEl = null;
  var targetBrandValue = '';

  function setStatus(text, kind) {
    if (!statusEl) return;
    statusEl.textContent = text || '';
    statusEl.className = 'pf-status' + (text ? ' pf-show' : '') + (kind ? ' pf-' + kind : '');
  }

  var pickerMode = false;
  function exitPicker() {
    if (!pickerMode) return;
    pickerMode = false;
    try { if (window.__pixelForgeCapture && window.__pixelForgeCapture.cancelPicker) window.__pixelForgeCapture.cancelPicker(); } catch (e) {}
  }
  function setBusy(value) {
    busy = value;
    Object.keys(buttons).forEach(function (k) {
      if (k === 'cancel') buttons[k].disabled = !value;
      else if (k === 'copy' || k === 'report') buttons[k].disabled = value || !lastPromptText;
      else if (k === 'optimize') buttons[k].disabled = value || !fullPromptReady;
      else buttons[k].disabled = pickerMode ? false : value;
    });

    /* Loading screen (owner order 2026-12-11): spinner and bar
     * stay visible for the whole scan, status line names the
     * stage, the old prompt dims until the new one is ready. */
    if (spinnerEl) {
      spinnerEl.className = 'pf-spinner' + (value ? ' pf-show' : '');
    }
    if (loadingBarEl) {
      loadingBarEl.className =
        'pf-loading-bar' + (value ? ' pf-show' : '');
    }
    if (promptEl) {
      promptEl.className = 'pf-prompt' + (value ? ' pf-dimmed' : '');
    }
  }


  function captureOpts() {
    return {
      onProgress: function (message) { setStatus(progressText(message)); }
    };
  }

  /* Screenshot parity with the popup (Group S): the popup takes
   * its viewport shot before the base capture scrolls the page.
   * The pill cannot call captureVisibleTab from page context, so
   * it asks the service worker to normalize and shoot first; the
   * worker hands that shot to the screenshot pass when this
   * capture's Blueprint arrives. Picker captures (Scan Section,
   * Pick Header/Footer) have no pre-scroll shot in either UI:
   * their viewport shot is taken after scroll restore. */
  async function requestPreCaptureShot() {
    try {
      await sendMessage({ type: 'PF_PRE_CAPTURE_SHOT' });
    } catch (e) { /* engine retries after capture, honestly */ }
  }

  async function storeBlueprint(blueprint) {
    var stored = await sendMessage({ type: 'PF_CAPTURE_RESULT', blueprint: blueprint });
    if (!stored.ok) throw new Error(stored.error || 'The Blueprint could not be stored.');
    /* The worker ran the screenshot pass on its copy; re-read so
     * this bar holds the same Blueprint that is stored. */
    lastBlueprint = null;
    lastBlueprint = await getStoredBlueprint() || blueprint;
  }

  function sendMessage(message) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage(message, function (response) {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
          } else {
            resolve(response || { ok: false, error: 'No response from the extension.' });
          }
        });
      } catch (e) {
        resolve({ ok: false, error: e.message });
      }
    });
  }

  function waitFor(check, timeoutMs) {
    var start = Date.now();
    return new Promise(function (resolve) {
      (function poll() {
        if (check()) { resolve(true); return; }
        if (Date.now() - start > timeoutMs) { resolve(false); return; }
        setTimeout(poll, 120);
      })();
    });
  }

  async function ensureCapture() {
    if (window.__pixelForgeCapture) return true;
    await sendMessage({ type: 'PF_ENSURE_CAPTURE' });
    return waitFor(function () { return !!window.__pixelForgeCapture; }, 3000);
  }

  async function ensurePromptStack() {
    if (window.PixelForgeMasterPrompt && window.PF_PACK && window.PixelForgeMapper && window.PixelForgeTargetUi && window.PixelForgeAssets) return true;
    await sendMessage({ type: 'PF_INJECT_PROMPT_STACK' });
    return waitFor(function () {
      return !!(window.PixelForgeMasterPrompt && window.PF_PACK && window.PixelForgeMapper && window.PixelForgeTargetUi && window.PixelForgeAssets);
    }, 4000);
  }

  function getStoredBlueprint() {
    if (lastBlueprint) return Promise.resolve(lastBlueprint);
    /* The Blueprint lives in extension IndexedDB (D2); the pill runs
     * in page context, so it asks the service worker instead of
     * touching IndexedDB or chrome.storage directly. */
    return sendMessage({ type: 'PF_GET_CAPTURE' }).then(function (res) {
      return res && res.ok ? res.blueprint || null : null;
    });
  }

  /* ---------------------------------------------------------------- */
  /* Actions: four small scan options, everything automatic          */
  /* (owner orders 2026-12-11/12). The service worker runs            */
  /* screenshots, Responsive Scan with auto-menu and the              */
  /* high-fidelity pass; that scope's prompt lands in the box         */
  /* below with Copy Prompt.                                          */
  /* ---------------------------------------------------------------- */
  function scopeLabel(scope) {
    return { section: 'section', full: 'full page',
      header: 'header', footer: 'footer' }[scope] || scope;
  }

  /* Scan Section: arm the click-to-pick overlay in the page.
   * The picker captures exactly the clicked section and hands
   * the Blueprint back through onResult (same page context);
   * then the automatic passes run and the section prompt
   * lands in the box. Esc cancels in the picker. */
  async function onScanSection() {
    if (busy && !pickerMode) return;
    exitPicker();
    pickerMode = true;
    setBusy(true);
    setStatus('Click the section on the page to scan only ' +
      'that section. ArrowUp expands to the parent band, ' +
      'ArrowDown shrinks, Esc cancels.');
    try {
      if (!await ensureCapture()) throw new Error('The capture engine could not be loaded on this page.');
      var picked = new Promise(function (resolve, reject) {
        window.__pixelForgeCapture.run('pick', {
          target: 'section',
          onResult: resolve,
          onCancel: function (reason) {
            reject(new Error(reason || 'Section capture cancelled.'));
          }
        });
      });
      var blueprint = await picked;
      if (!blueprint ||
          !acceptsSchemaVersion(blueprint.schema_version)) {
        throw new Error('The picked section returned an invalid Blueprint.');
      }
      await finishScan(blueprint, 'section');
    } catch (err) {
      setStatus('Scan Section: ' + err.message, 'error');
    } finally {
      pickerMode = false;
      setBusy(false);
    }
  }


  /* Drag-select region (PF7-032): drag a box on the
   * page like a screenshot tool; scan then keeps only
   * elements intersecting the box. Esc cancels. */
  function onSelectRegion() {
    if (busy && !pickerMode) return;
    exitPicker(); setBusy(false);
    setStatus('Drag a box over the part of the page ' +
      'to capture. Esc cancels.');
    var overlay = document.createElement('div');
    overlay.setAttribute('data-pixelforge-ui', 'region');
    overlay.style.cssText = 'position:fixed;inset:0;' +
      'z-index:2147483646;cursor:crosshair;' +
      'background:rgba(20,30,60,0.08);';
    var box = document.createElement('div');
    box.style.cssText = 'position:fixed;display:none;' +
      'border:2px solid #f59e0b;' +
      'background:rgba(245,158,11,0.12);' +
      'pointer-events:none;';
    overlay.appendChild(box);
    document.documentElement.appendChild(overlay);
    var startX = 0, startY = 0, dragging = false;
    function cleanup() {
      overlay.remove();
      document.removeEventListener('keydown', onKey, true);
    }
    function onKey(e) {
      if (e.key === 'Escape') {
        cleanup();
        setStatus('Region select cancelled.');
      }
    }
    document.addEventListener('keydown', onKey, true);
    overlay.addEventListener('mousedown', function (e) {
      dragging = true;
      startX = e.clientX; startY = e.clientY;
      box.style.display = 'block';
    });
    overlay.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      var x = Math.min(startX, e.clientX);
      var y = Math.min(startY, e.clientY);
      box.style.left = x + 'px';
      box.style.top = y + 'px';
      box.style.width = Math.abs(e.clientX - startX) + 'px';
      box.style.height = Math.abs(e.clientY - startY) + 'px';
    });
    overlay.addEventListener('mouseup', function (e) {
      if (!dragging) return;
      dragging = false;
      var rect = {
        x: Math.round(Math.min(startX, e.clientX) +
          window.scrollX),
        y: Math.round(Math.min(startY, e.clientY) +
          window.scrollY),
        width: Math.round(Math.abs(e.clientX - startX)),
        height: Math.round(Math.abs(e.clientY - startY))
      };
      cleanup();
      if (rect.width < 8 || rect.height < 8) {
        setStatus('Region too small. Drag a bigger box.',
          'error');
        return;
      }
      pendingRegionRect = rect;
      setStatus('Region ' + rect.width + 'x' + rect.height +
        ' selected. Scanning that region only...');
      onScan('full');
    });
  }

  async function onScan(scope) {
    if (busy && !pickerMode) return;
    exitPicker();
    setBusy(true);
    setStatus('Scanning ' + scopeLabel(scope) + '...');
    try {
      if (!await ensureCapture()) throw new Error('The capture engine could not be loaded on this page.');
      await requestPreCaptureShot();
      var blueprint = await window.__pixelForgeCapture.run(
        scope === 'full' ? 'capture' : scope, captureOpts());
      await finishScan(blueprint, scope);
    } catch (err) {
      setStatus('Scan failed: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  /* Shared automatic finish for every scope: store (worker
   * screenshot pass), Responsive Scan, high-fidelity pass,
   * then that scope's prompt in the box. */
  async function finishScan(blueprint, scope) {
    try {
      if (!blueprint || !acceptsSchemaVersion(blueprint.schema_version)) {
        throw new Error('The page returned an invalid Blueprint.');
      }
      if (!blueprint ||
          !acceptsSchemaVersion(blueprint.schema_version)) {
        throw new Error('The page returned an invalid Blueprint.');
      }
      await storeBlueprint(blueprint);
      if (blueprint.capture_status && blueprint.capture_status !== 'complete') {
        setStatus('Scan cancelled. Partial result stored and marked ' +
          blueprint.capture_status + ', not complete.', 'error');
        return;
      }
      setStatus(scopeLabel(scope) + ' captured. Measuring desktop, tablet and mobile widths...');
      var resp = await sendMessage({ type: 'PF_RUN_RESPONSIVE_SCAN' });
      if (!resp.ok) {
        setStatus('Responsive measuring did not finish (' +
          (resp.error || 'unknown') + '). Continuing...');
      }
      setStatus('Reading exact CSS, hover and focus states...');
      var hifi = await sendMessage({ type: 'PF_RUN_HIFI' });
      lastBlueprint = null;
      blueprint = await getStoredBlueprint() || blueprint;
      lastBlueprint = blueprint;
      if (pendingRegionRect && window.PixelForgeAccuracy) {
        var filtered = window.PixelForgeAccuracy
          .regionFilter(blueprint, pendingRegionRect);
        pendingRegionRect = null;
        if (filtered.status === 'measured') {
          blueprint = filtered.blueprint;
          lastBlueprint = blueprint;
        }
      }
      if (!await ensurePromptStack()) throw new Error('The prompt generator could not be loaded on this page.');
      setStatus('Building your ' + scopeLabel(scope) + ' prompt...');
      await new Promise(function (r) { setTimeout(r, 30); });
      var combined = window.PixelForgeMasterPrompt
        .generateCombinedPrompt(blueprint, window.PF_PACK,
          await targetExportOptions());
      lastPromptText = combined.text;
      lastPromptViews = combined.views || { full: combined.text };
      lastSectionPrompts = combined.section_prompts || [];
      renderSectionPrompts();
      selectPromptView(scope);
      if (scope === 'full') fullPromptReady = true;
      if (buttons.optimize) {
        buttons.optimize.disabled = !fullPromptReady;
      }
      if (scope === 'full') {
        mapOriginalBlueprint = blueprint;
        mapLocked = false;
        mapUserEdited = false;
        mapAutoPlan = window.PixelForgeSectionMap
          .autoMergePlan(blueprint);
        mapMergeSelection = {};
        mapAutoPlan.merge_indexes.forEach(function (i) {
          mapMergeSelection[i] = true;
        });
        renderSectionMap();
        loadStoredMapPattern(blueprint);
      } else if (mapEl) {
        mapEl.style.display = 'none';
      }
      setStatus(hifi.ok
        ? 'Done. Copy the ' + scopeLabel(scope) +
          ' prompt and paste it to your AI.'
        : 'Done, with a limit: exact CSS reading failed (' +
          (hifi.error || 'unknown') + '); the prompt says so. ' +
          'Copy the ' + scopeLabel(scope) +
          ' prompt and paste it to your AI.',
        hifi.ok ? 'ok' : 'error');
    } catch (err) {
      setStatus('Scan failed: ' + err.message, 'error');
    }
  }


  /* Per-section prompts (PF7-031), pill parity. */
  function renderSectionPrompts() {
    if (!sectionPromptsEl) return;
    sectionPromptsEl.textContent = '';
    if (!lastSectionPrompts.length) {
      sectionPromptsEl.style.display = 'none';
      return;
    }
    sectionPromptsEl.style.display = 'block';
    var head = document.createElement('div');
    head.textContent = 'Copy one section at a time (' +
      lastSectionPrompts.length + ' sections)';
    sectionPromptsEl.appendChild(head);
    lastSectionPrompts.forEach(function (sp) {
      var row = document.createElement('div');
      var label = document.createElement('span');
      label.textContent = sp.index + '. ' + sp.name + ' ';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Copy';
      btn.setAttribute('aria-label',
        'Copy section ' + sp.index + ' prompt');
      btn.addEventListener('click', async function () {
        try {
          await navigator.clipboard.writeText(sp.text);
          btn.textContent = 'Copied';
        } catch (e) {
          if (promptEl) {
            promptEl.value = sp.text;
            promptEl.style.display = 'block';
            promptEl.select();
          }
          btn.textContent = 'Select + Ctrl+C';
        }
        setTimeout(function () { btn.textContent = 'Copy'; },
          1500);
      });
      row.appendChild(label);
      row.appendChild(btn);
      sectionPromptsEl.appendChild(row);
    });
  }

  function selectedPromptText() {
    if (lastPromptViews && lastPromptViews[selectedPromptView]) {
      return lastPromptViews[selectedPromptView];
    }
    return lastPromptText;
  }

  function selectPromptView(view) {
    if (!lastPromptViews || !lastPromptViews[view]) view = 'full';
    selectedPromptView = view;
    if (promptEl) {
      promptEl.value = selectedPromptText();
      promptEl.style.display = selectedPromptText() ? 'block' : 'none';
      promptEl.scrollTop = 0;
    }
  }

  async function loadStoredMapPattern(blueprint) {
    try {
      var origin = window.PixelForgeSectionMap
        .originOf(blueprint);
      if (!origin) return;
      var resp = await sendMessage({
        type: 'PF_GET_SECTION_MAP_PATTERN',
        origin: origin });
      if (!resp || !resp.ok || !resp.pattern ||
          mapUserEdited || mapLocked ||
          mapOriginalBlueprint !== blueprint) return;
      mapAutoPlan = window.PixelForgeSectionMap
        .autoMergePlan(blueprint, resp.pattern);
      mapMergeSelection = {};
      mapAutoPlan.merge_indexes.forEach(function (i) {
        mapMergeSelection[i] = true;
      });
      renderSectionMap();
    } catch (e) { /* auto rules already applied */ }
  }
  /* Section Map auto-merge (PF7-019), pill parity. */
  function renderSectionMap() {
    if (!mapEl || !window.PixelForgeSectionMap ||
        !mapOriginalBlueprint) return;
    var map = window.PixelForgeSectionMap.buildSectionMap(
      mapOriginalBlueprint);
    if (map.detected_count < 2) {
      mapEl.style.display = 'none';
      return;
    }
    mapEl.style.display = 'block';
    mapEl.textContent = '';
    var merges = Object.keys(mapMergeSelection)
      .filter(function (k) { return mapMergeSelection[k]; })
      .map(Number);
    var locked = window.PixelForgeSectionMap.lockedCount(
      map, merges);
    var head = document.createElement('div');
    head.className = 'pf-map-head';
    head.textContent = (mapLocked
      ? 'Section Map (locked): '
      : 'Section Map: auto-merged, undo exceptions, ' +
        'then lock. ') +
      map.detected_count + ' detected, ' +
      (mapAutoPlan ? mapAutoPlan.auto_count +
        ' auto-merged, ' : '') +
      locked + ' after merge';
    mapEl.appendChild(head);
    var list = document.createElement('div');
    list.className = 'pf-map-list';
    map.entries.forEach(function (entry) {
      var row = document.createElement('div');
      row.className = 'pf-map-row' +
        (mapMergeSelection[entry.index] ? ' pf-merged' : '') +
        (entry.fragment ? ' pf-fragment' : '');
      /* Inspect highlight (PF7-034): hover shows the
       * exact region on the page, blue section, orange
       * fragment, label with name/type/confidence/size;
       * leave clears. Merge up sits beside the row. */
      row.title = 'Hover to highlight this ' +
        (entry.fragment ? 'fragment' : 'section') +
        ' on the page';
      row.addEventListener('mouseenter', function () {
        if (!window.PixelForgeInspect) return;
        var spec = window.PixelForgeInspect
          .highlightSpec(entry);
        if (spec) {
          window.PixelForgeInspect.showHighlight(spec);
        }
      });
      row.addEventListener('mouseleave', function () {
        if (window.PixelForgeInspect) {
          window.PixelForgeInspect.clearHighlight();
        }
      });
      var label = document.createElement('span');
      label.className = 'pf-map-name';
      label.textContent = (entry.index + 1) + '. ' +
        entry.name +
        (mapAutoPlan && mapAutoPlan.reasons[entry.index] &&
          mapMergeSelection[entry.index]
          ? ' (auto)' : entry.candidate
            ? ' (candidate)' : '') + ' ' +
        (entry.score !== null
          ? Math.round(entry.score * 100) + '%' : '');
      row.appendChild(label);
      if (entry.can_merge && !mapLocked) {
        var btn = makeButton(
          mapMergeSelection[entry.index]
            ? 'Undo merge' : 'Merge up',
          function () {
            mapUserEdited = true;
            mapMergeSelection[entry.index] =
              !mapMergeSelection[entry.index];
            renderSectionMap();
          }, false);
        row.appendChild(btn);
      }
      list.appendChild(row);
    });
    mapEl.appendChild(list);
    var lockBtn = makeButton(mapLocked
      ? 'Edit map'
      : 'Lock ' + locked + ' sections',
      mapLocked ? onEditMap : onLockMap, true);
    mapEl.appendChild(lockBtn);
  }

  async function onLockMap() {
    if (!mapOriginalBlueprint ||
        !window.PixelForgeSectionMap) return;
    var merges = Object.keys(mapMergeSelection)
      .filter(function (k) { return mapMergeSelection[k]; })
      .map(Number);
    lastBlueprint = window.PixelForgeSectionMap
      .applySectionMap(mapOriginalBlueprint, merges,
        { auto_reasons: mapAutoPlan
            ? mapAutoPlan.reasons : {} });
    mapLocked = true;
    try {
      var origin = window.PixelForgeSectionMap
        .originOf(mapOriginalBlueprint);
      if (origin) {
        await sendMessage({
          type: 'PF_SAVE_SECTION_MAP_PATTERN',
          origin: origin,
          pattern: window.PixelForgeSectionMap
            .patternFromSelection(mapOriginalBlueprint,
              merges, mapAutoPlan
                ? mapAutoPlan.merge_indexes : []) });
      }
    } catch (e) { /* lock applies this session */ }
    var combined = window.PixelForgeMasterPrompt
      .generateCombinedPrompt(lastBlueprint, window.PF_PACK,
        await targetExportOptions());
    lastPromptText = combined.text;
    lastPromptViews = combined.views ||
      { full: combined.text };
    selectPromptView('full');
    renderSectionMap();
    setStatus('Section Map locked: ' +
      lastBlueprint.section_map.locked_count +
      ' sections. Copy the prompt.', 'ok');
  }

  function onEditMap() {
    mapLocked = false;
    renderSectionMap();
    setStatus('Section Map unlocked. Merge or undo, ' +
      'then lock again.');
  }

  /* Optimize This Prompt (PF7-045): enabled only
   * after the Full Page prompt exists; regenerates
   * it optimized, brain in control. */
  async function onOptimizePrompt() {
    if (!fullPromptReady || busy) return;
    var blueprint = lastBlueprint ||
      await getStoredBlueprint();
    if (!blueprint) return;
    if (!window.PixelForgeMasterPrompt &&
        !await ensurePromptStack()) return;
    setBusy(true);
    try {
      var opts = await targetExportOptions();
      opts.optimized = true;
      var combined = window.PixelForgeMasterPrompt
        .generateCombinedPrompt(blueprint,
          window.PF_PACK, opts);
      lastPromptText = combined.text;
      lastPromptViews = combined.views ||
        { full: combined.text };
      lastSectionPrompts = combined.section_prompts || [];
      renderSectionPrompts();
      selectPromptView('full');
      setStatus('Optimized prompt ready: lightning ' +
        'fast, pro smooth motion, brain timing. ' +
        'Copy it.', 'ok');
    } catch (e) {
      setStatus('Optimize failed: ' + e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  /* PF7-054: Copy Prompt is the Classic prompt, full
   * detail. Copy Atomic Prompt optimizes on demand with
   * a loading state, Atomic widget settings included,
   * then copies. Two brains stay, Classic primary. */
  async function copyPromptText(text) {
    var ok = false;
    if (navigator.clipboard &&
        navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch (e) { /* select box fallback */ }
    }
    if (!ok && promptEl) {
      promptEl.style.display = 'block';
      promptEl.focus();
      promptEl.select();
      try { ok = document.execCommand('copy'); }
      catch (e) { ok = false; }
    }
    return ok;
  }

  async function onCopyAtomicPrompt() {
    var blueprint = lastBlueprint ||
      await getStoredBlueprint();
    if (!blueprint) {
      setStatus('Scan first, then copy the Atomic ' +
        'prompt.', 'error');
      return;
    }
    if (!window.PixelForgeMasterPrompt &&
        !await ensurePromptStack()) return;
    var btn = buttons.copyAtomic;
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Optimizing Atomic...';
    }
    setStatus('Optimizing Atomic prompt for Atomic ' +
      'Builder...');
    try {
      await new Promise(function (r) {
        setTimeout(r, 30);
      });
      var opts = await targetExportOptions();
      opts.optimized = true;
      var combined = window.PixelForgeMasterPrompt
        .generateCombinedPrompt(blueprint,
          window.PF_PACK, opts);
      var text = combined.views &&
        combined.views.atomic;
      if (!text) throw new Error('Atomic prompt empty');
      lastBlueprint = blueprint;
      if (!lastPromptViews) lastPromptViews = {};
      lastPromptViews.atomic = text;
      selectPromptView('atomic');
      var ok = await copyPromptText(text);
      setStatus(ok ? 'Optimized Atomic prompt copied.'
        : 'Copy blocked; Atomic prompt selected in ' +
          'box, press Ctrl+C.', ok ? 'ok' : 'error');
    } catch (e) {
      setStatus('Atomic prompt failed: ' + e.message,
        'error');
    } finally {
      if (btn) {
        btn.textContent = 'Copy Atomic Prompt';
        btn.disabled = false;
      }
    }
  }

  async function onCopyPrompt() {
    var text = (lastPromptViews &&
      lastPromptViews.classic) || selectedPromptText();
    if (!text) return;
    selectPromptView('classic');
    var ok = await copyPromptText(text);
    if (ok) {
      buttons.copy.textContent = 'Copied';
      setStatus('Classic prompt copied, full detail. ' +
        'Paste it to your AI and build step by step.',
        'ok');
      setTimeout(function () {
        if (buttons.copy) buttons.copy.textContent = 'Copy Prompt';
      }, 2000);
    } else {
      setStatus('Copy was blocked on this page. The prompt is selected in the box; press Ctrl+C.', 'error');
    }
  }

  async function onCancel() {
    exitPicker();
    if (!busy) { setBusy(false); return; }
    setBusy(false);
    setStatus('Cancelling scan...');
    try {
      if (window.__pixelForgeCapture && window.__pixelForgeCapture.cancel) {
        window.__pixelForgeCapture.cancel();
      }
    } catch (e) { /* best effort */ }
    await sendMessage({ type: 'PF_CANCEL_SCREENSHOTS' });
    await sendMessage({ type: 'PF_CANCEL_RESPONSIVE_SCAN' });
    await sendMessage({ type: 'PF_CANCEL_HIFI' });
  }

  async function targetExportOptions() {
    var options = {};
    var res = await sendMessage(
      { type: 'PF_GET_TARGET_PROFILE' });
    if (res.ok && window.PixelForgeTargetUi) {
      options = window.PixelForgeTargetUi
        .exportOptions(res.envelope);
    }
    if (targetBrandEl) {
      targetBrandValue = targetBrandEl.value.trim();
    }
    if (!targetBrandValue) {
      try {
        var saved = await sendMessage(
          { type: 'PF_GET_TARGET_BRAND' });
        if (saved.ok && saved.target_brand) {
          targetBrandValue = saved.target_brand;
          if (targetBrandEl) {
            targetBrandEl.value = targetBrandValue;
          }
        }
      } catch (e) { /* empty: builder uses own site */ }
    }
    options.target_brand_name = targetBrandValue;
    return options;
  }

  /* ---------------------------------------------------------------- */
  /* Bar construction and dragging                                     */
  /* ---------------------------------------------------------------- */

  /* Diff Verify handlers (PF7-049). */
  function onToggleVerify() {
    if (!verifyEl) return;
    verifyEl.style.display =
      verifyEl.style.display === 'none' ? 'block' : 'none';
  }
  async function onDiffVerify() {
    var original = verifyOriginalEl &&
      verifyOriginalEl.files[0];
    var rebuilt = verifyRebuiltEl &&
      verifyRebuiltEl.files[0];
    if (!original || !rebuilt) {
      if (verifyResultEl) {
        verifyResultEl.textContent = 'Choose the ' +
          'original and rebuilt screenshots first, ' +
          'same width (desktop, tablet 1024, or ' +
          'mobile 767).';
      }
      return;
    }
    if (!window.PixelForgeDiffVerify) {
      if (verifyResultEl) {
        verifyResultEl.textContent = 'Diff Verify ' +
          'module not loaded; reopen the pill.';
      }
      return;
    }
    if (verifyResultEl) {
      verifyResultEl.textContent = 'Running diff...';
    }
    try {
      var result = await window.PixelForgeDiffVerify
        .compareFiles(original, rebuilt, {});
      if (!result.ok) {
        if (verifyResultEl) {
          verifyResultEl.textContent = result.error;
        }
        return;
      }
      lastDeltaPrompt = result.deltaPrompt || '';
      if (buttons.copyDelta) {
        buttons.copyDelta.disabled = !lastDeltaPrompt;
      }
      if (verifyResultEl) {
        verifyResultEl.textContent = result.verdict +
          ': pixel diff ' + result.pixelDiffPercent +
          '%, SSIM ' + result.ssim + ', max shift ' +
          result.maxShiftPx + 'px, worst region ' +
          (result.worstRegions[0]
            ? result.worstRegions[0].pixelDiffPercent
            : 0) + '%. ' + result.heightNote + '.';
      }
      if (verifyHeatmapEl && result.heatmap) {
        verifyHeatmapEl.width = result.width;
        verifyHeatmapEl.height = result.height;
        verifyHeatmapEl.style.display = 'block';
        verifyHeatmapEl.getContext('2d').putImageData(
          new ImageData(result.heatmap, result.width,
            result.height), 0, 0);
      }
    } catch (e) {
      if (verifyResultEl) {
        verifyResultEl.textContent =
          'Diff Verify failed: ' + e.message;
      }
    }
  }
  async function onCopyDeltaPrompt() {
    if (!lastDeltaPrompt) return;
    try {
      await navigator.clipboard.writeText(lastDeltaPrompt);
      if (buttons.copyDelta) {
        buttons.copyDelta.textContent = 'Copied';
        setTimeout(function () {
          if (buttons.copyDelta) {
            buttons.copyDelta.textContent =
              'Copy Delta Fix Prompt';
          }
        }, 1600);
      }
    } catch (e) {
      if (verifyResultEl) {
        verifyResultEl.textContent = 'Clipboard ' +
          'blocked; delta prompt: ' + lastDeltaPrompt;
      }
    }
  }

  function makeButton(label, action, primary) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'pf-btn' + (primary ? ' pf-btn-primary' : '');
    b.textContent = label;
    b.addEventListener('click', action);
    return b;
  }

  function enableDrag(handle, hostEl) {
    var startX = 0, startY = 0, startLeft = 0, startTop = 0, dragging = false;
    handle.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0) return;
      var rect = hostEl.getBoundingClientRect();
      // Switch from bottom-center anchoring to explicit coordinates.
      hostEl.style.left = rect.left + 'px';
      hostEl.style.top = rect.top + 'px';
      hostEl.style.bottom = 'auto';
      hostEl.style.transform = 'none';
      startX = ev.clientX; startY = ev.clientY;
      startLeft = rect.left; startTop = rect.top;
      dragging = true;
      handle.setPointerCapture(ev.pointerId);
      ev.preventDefault();
    });
    handle.addEventListener('pointermove', function (ev) {
      if (!dragging) return;
      var left = startLeft + (ev.clientX - startX);
      var top = startTop + (ev.clientY - startY);
      left = Math.max(0, Math.min(left, window.innerWidth - 80));
      top = Math.max(0, Math.min(top, window.innerHeight - 40));
      hostEl.style.left = left + 'px';
      hostEl.style.top = top + 'px';
    });
    function end() { dragging = false; }
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  function show(cssText) {
    var existing = document.getElementById(HOST_ID);
    if (existing) {
      existing.style.display = 'block';
      return { shown: true, already: true };
    }
    host = document.createElement('div');
    host.id = HOST_ID;
    host.setAttribute('data-pixelforge-ui', 'pill');
    host.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);' +
      'z-index:2147483647;display:block;margin:0;padding:0;border:none;background:transparent;';
    shadow = host.attachShadow({ mode: 'open' });
    var style = document.createElement('style');
    style.textContent = cssText || '';
    shadow.appendChild(style);

    var bar = document.createElement('div');
    bar.className = 'pf-bar';
    var row = document.createElement('div');
    row.className = 'pf-row';

    var brand = document.createElement('div');
    brand.className = 'pf-brand';
    var mark = document.createElement('span');
    mark.className = 'pf-mark';
    mark.textContent = 'P';
    var name = document.createElement('span');
    name.textContent = 'PixelForge';
    brand.appendChild(mark);
    brand.appendChild(name);
    brand.title = 'Drag to move the PixelForge bar';

    var btns = document.createElement('div');
    btns.className = 'pf-buttons';
    buttons.scanSection = makeButton('Scan Section',
      onScanSection, false);
    buttons.scanFull = makeButton('Scan Full Page',
      function () { onScan('full'); }, true);
    buttons.scanHeader = makeButton('Scan Header',
      function () { onScan('header'); }, false);
    buttons.scanFooter = makeButton('Scan Footer',
      function () { onScan('footer'); }, false);
    buttons.selectRegion = makeButton('Select Region',
      onSelectRegion, false);
    buttons.cancel = makeButton('Cancel', onCancel, false);
    buttons.cancel.disabled = true;
    buttons.copy = makeButton('Copy Prompt', onCopyPrompt, false);
    buttons.copy.disabled = !lastPromptText;
    buttons.copyAtomic = makeButton(
      'Copy Atomic Prompt', onCopyAtomicPrompt, false);
    buttons.copyAtomic.disabled = !lastPromptText;
    buttons.optimize = makeButton('Optimize This Prompt',
      onOptimizePrompt, false);
    buttons.optimize.disabled = !fullPromptReady;
    buttons.verify = makeButton('Diff Verify',
      onToggleVerify, false);
    btns.appendChild(buttons.scanSection);
    btns.appendChild(buttons.scanFull);
    btns.appendChild(buttons.scanHeader);
    btns.appendChild(buttons.scanFooter);
    btns.appendChild(buttons.selectRegion);
    btns.appendChild(buttons.cancel);
    btns.appendChild(buttons.copy);
    btns.appendChild(buttons.copyAtomic);
    btns.appendChild(buttons.optimize);
    btns.appendChild(buttons.verify);
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'pf-close';
    close.textContent = '×';
    close.title = 'Close the PixelForge bar';
    close.addEventListener('click', function () { hide(); });

    row.appendChild(brand);
    row.appendChild(btns);
    row.appendChild(close);
    bar.appendChild(row);

    targetBrandEl = document.createElement('input');
    targetBrandEl.type = 'text';
    targetBrandEl.className = 'pf-target-brand';
    targetBrandEl.placeholder =
      'Target website / brand name (e.g. Global Transport)';
    targetBrandEl.setAttribute('aria-label',
      'Target website or brand name');
    targetBrandEl.value = targetBrandValue;
    targetBrandEl.addEventListener('change',
      async function () {
        targetBrandValue = targetBrandEl.value.trim();
        try {
          await sendMessage({
            type: 'PF_SAVE_TARGET_BRAND',
            target_brand: targetBrandValue });
        } catch (e) { /* session only */ }
        if (lastBlueprint &&
            window.PixelForgeMasterPrompt) {
          var combined = window.PixelForgeMasterPrompt
            .generateCombinedPrompt(lastBlueprint,
              window.PF_PACK,
              await targetExportOptions());
          lastPromptText = combined.text;
          lastPromptViews = combined.views ||
            { full: combined.text };
          lastSectionPrompts = combined.section_prompts || [];
          renderSectionPrompts();
          selectPromptView(selectedPromptView);
          setStatus('Target brand saved. Prompt updated ' +
            'with the Content Rewrite form.', 'ok');
        }
      });
    bar.appendChild(targetBrandEl);
    sendMessage({ type: 'PF_GET_TARGET_BRAND' })
      .then(function (saved) {
        if (saved && saved.ok && saved.target_brand &&
            targetBrandEl && !targetBrandEl.value) {
          targetBrandValue = saved.target_brand;
          targetBrandEl.value = targetBrandValue;
        }
      }).catch(function () {});

    var loadingRow = document.createElement('div');
    loadingRow.className = 'pf-loading-row';
    spinnerEl = document.createElement('span');
    spinnerEl.className = 'pf-spinner';
    spinnerEl.setAttribute('aria-hidden', 'true');
    loadingRow.appendChild(spinnerEl);
    statusEl = document.createElement('div');
    statusEl.className = 'pf-status';
    statusEl.setAttribute('role', 'status');
    loadingRow.appendChild(statusEl);
    bar.appendChild(loadingRow);
    loadingBarEl = document.createElement('div');
    loadingBarEl.className = 'pf-loading-bar';
    loadingBarEl.setAttribute('aria-hidden', 'true');
    loadingBarEl.appendChild(document.createElement('span'));
    bar.appendChild(loadingBarEl);

    mapEl = document.createElement('div');
    mapEl.className = 'pf-map';
    mapEl.style.display = 'none';
    bar.appendChild(mapEl);
    sectionPromptsEl = document.createElement('div');
    sectionPromptsEl.className = 'pf-section-prompts';
    sectionPromptsEl.style.display = 'none';
    bar.appendChild(sectionPromptsEl);
    promptEl = document.createElement('textarea');
    promptEl.className = 'pf-prompt';
    promptEl.readOnly = true;
    promptEl.placeholder = 'The master prompt will appear here after the scan.';
    promptEl.style.display = lastPromptText ? 'block' : 'none';
    if (lastPromptText) promptEl.value = lastPromptText;
    bar.appendChild(promptEl);


    /* Diff Verify panel (PF7-049): local files only,
     * same width per device, heatmap and delta prompt. */
    verifyEl = document.createElement('div');
    verifyEl.className = 'pf-verify';
    verifyEl.style.display = 'none';
    var verifyHead = document.createElement('div');
    verifyHead.textContent = 'Diff Verify: original ' +
      'and rebuilt screenshots, same width per ' +
      'device (desktop, tablet 1024, mobile 767).';
    verifyEl.appendChild(verifyHead);
    verifyOriginalEl = document.createElement('input');
    verifyOriginalEl.type = 'file';
    verifyOriginalEl.accept = 'image/*';
    verifyOriginalEl.setAttribute('aria-label',
      'Original screenshot');
    verifyEl.appendChild(verifyOriginalEl);
    verifyRebuiltEl = document.createElement('input');
    verifyRebuiltEl.type = 'file';
    verifyRebuiltEl.accept = 'image/*';
    verifyRebuiltEl.setAttribute('aria-label',
      'Rebuilt screenshot');
    verifyEl.appendChild(verifyRebuiltEl);
    var verifyRow = document.createElement('div');
    verifyRow.className = 'pf-buttons';
    verifyRow.appendChild(makeButton('Run Diff Verify',
      onDiffVerify, true));
    buttons.copyDelta = makeButton(
      'Copy Delta Fix Prompt', onCopyDeltaPrompt, false);
    buttons.copyDelta.disabled = true;
    verifyRow.appendChild(buttons.copyDelta);
    verifyEl.appendChild(verifyRow);
    verifyResultEl = document.createElement('div');
    verifyResultEl.className = 'pf-status';
    verifyResultEl.setAttribute('role', 'status');
    verifyEl.appendChild(verifyResultEl);
    verifyHeatmapEl = document.createElement('canvas');
    verifyHeatmapEl.className = 'pf-verify-heatmap';
    verifyHeatmapEl.style.display = 'none';
    verifyEl.appendChild(verifyHeatmapEl);
    bar.appendChild(verifyEl);
    shadow.appendChild(bar);
    document.documentElement.appendChild(host);
    enableDrag(brand, host);
    /* Progress from debugger passes running in the service worker. */
    try {
      if (chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.addListener(function (message) {
          if (busy && message && message.type === 'PF_CAPTURE_PROGRESS') {
            setStatus(progressText(message));
          }
        });
      }
    } catch (e) { /* progress is best effort */ }
    setStatus(lastPromptText ? 'Prompt ready. Copy it, or scan again.' : 'Choose what to scan: a section, the full page, header or footer.');
    return { shown: true };
  }

  function hide() {
    if (window.PixelForgeInspect) {
      window.PixelForgeInspect.clearHighlight();
    }
    var existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();
    host = null;
    shadow = null;
    statusEl = null;
    spinnerEl = null;
    loadingBarEl = null;
    promptEl = null;
    mapEl = null;
    targetBrandEl = null;
    verifyEl = null;
    verifyOriginalEl = null;
    verifyRebuiltEl = null;
    verifyResultEl = null;
    verifyHeatmapEl = null;
    buttons = {};
  }

  window.__pixelForgePill = { show: show, hide: hide,
    selectRegion: onSelectRegion };

  /* Node test export (Phase 1 B3/B5): inert in page context, which
   * has no Node process or CommonJS module. */
  if (typeof module !== 'undefined' && module && module.exports &&
      typeof process !== 'undefined' && process.versions && process.versions.node) {
    module.exports = {
      acceptsSchemaVersion: acceptsSchemaVersion,
      pillCaptureSummary: pillCaptureSummary,
      cssTranslationSummaryLine: cssTranslationSummaryLine,
      captureControlsLines: captureControlsLines,
      progressText: progressText,
      responsiveScanSummaryLines: responsiveScanSummaryLines,
      responsiveCompletionSummary: responsiveCompletionSummary    };
  }
})();

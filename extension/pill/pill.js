/*
 * PixelForge in-page pill bar: one button, everything automatic
 * (owner UI order 2026-12-11). Scan This Page captures the page;
 * the service worker runs screenshots, Responsive Scan with
 * auto-menu and the high-fidelity pass; the combined master
 * prompt (Main Page + Header Guide + Footer Guide) appears in a
 * box with Copy Prompt. Shadow root, draggable, close button.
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
  var tabsEl = null;
  var lastPromptText = '';
  var lastPromptViews = null;
  var selectedPromptView = 'full';
  var buttons = {};
  var busy = false;
  var lastBlueprint = null;

  function setStatus(text, kind) {
    if (!statusEl) return;
    statusEl.textContent = text || '';
    statusEl.className = 'pf-status' + (text ? ' pf-show' : '') + (kind ? ' pf-' + kind : '');
  }

  function setBusy(value) {
    busy = value;
    Object.keys(buttons).forEach(function (k) {
      if (k === 'cancel') buttons[k].disabled = !value;
      else if (k === 'copy') buttons[k].disabled = value || !lastPromptText;
      else buttons[k].disabled = value;
    });
    if (buttons.scan) {
      buttons.scan.textContent = value ? 'Scanning...' : 'Scan This Page';
    }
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
  /* Actions: one button, everything automatic (owner order          */
  /* 2026-12-11). Scan This Page captures the page, then the         */
  /* service worker runs screenshots, Responsive Scan with auto-menu  */
  /* and the high-fidelity pass; the combined master prompt lands in  */
  /* the box below with Copy Prompt.                                  */
  /* ---------------------------------------------------------------- */
  async function onScanThisPage() {
    if (busy) return;
    setBusy(true);
    setStatus('Scanning this page...');
    try {
      if (!await ensureCapture()) throw new Error('The capture engine could not be loaded on this page.');
      await requestPreCaptureShot();
      var blueprint = await window.__pixelForgeCapture.run('capture', captureOpts());
      if (!blueprint || !acceptsSchemaVersion(blueprint.schema_version)) {
        throw new Error('The page returned an invalid Blueprint.');
      }
      await storeBlueprint(blueprint);
      if (blueprint.capture_status && blueprint.capture_status !== 'complete') {
        setStatus('Scan cancelled. Partial result stored and marked ' +
          blueprint.capture_status + ', not complete.', 'error');
        return;
      }
      setStatus('Page captured. Measuring desktop, tablet and mobile widths...');
      var resp = await sendMessage({ type: 'PF_RUN_RESPONSIVE_SCAN' });
      if (!resp.ok) {
        setStatus('Responsive measuring did not finish (' +
          (resp.error || 'unknown') + '). Continuing...');
      }
      setStatus('Reading exact CSS, hover and focus states...');
      var hifi = await sendMessage({ type: 'PF_RUN_HIFI' });
      lastBlueprint = null;
      blueprint = await getStoredBlueprint() || blueprint;
      if (!await ensurePromptStack()) throw new Error('The prompt generator could not be loaded on this page.');
      setStatus('Building your master prompt...');
      var combined = window.PixelForgeMasterPrompt
        .generateCombinedPrompt(blueprint, window.PF_PACK,
          await targetExportOptions());
      lastPromptText = combined.text;
      lastPromptViews = combined.views || { full: combined.text };
      selectPromptView(selectedPromptView);
      setStatus(hifi.ok
        ? 'Done. Copy the prompt and paste it to your AI.'
        : 'Done, with a limit: exact CSS reading failed (' +
          (hifi.error || 'unknown') + '); the prompt says so. ' +
          'Copy the prompt and paste it to your AI.',
        hifi.ok ? 'ok' : 'error');
    } catch (err) {
      setStatus('Scan failed: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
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
    if (tabsEl) {
      tabsEl.style.display = lastPromptText ? 'flex' : 'none';
      Array.prototype.forEach.call(tabsEl.children, function (tab) {
        tab.className = 'pf-btn pf-tab' +
          (tab.getAttribute('data-view') === view ? ' pf-tab-active' : '');
      });
    }
    if (promptEl) {
      promptEl.value = selectedPromptText();
      promptEl.style.display = selectedPromptText() ? 'block' : 'none';
      promptEl.scrollTop = 0;
    }
  }

  async function onCopyPrompt() {
    if (!selectedPromptText()) return;
    var ok = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(selectedPromptText());
        ok = true;
      } catch (e) { /* fall through to selecting the box */ }
    }
    if (!ok && promptEl) {
      promptEl.style.display = 'block';
      promptEl.focus();
      promptEl.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    }
    if (ok) {
      buttons.copy.textContent = 'Copied';
      setStatus('Copied. Paste it to your AI and build step by step.', 'ok');
      setTimeout(function () {
        if (buttons.copy) buttons.copy.textContent = 'Copy Prompt';
      }, 2000);
    } else {
      setStatus('Copy was blocked on this page. The prompt is selected in the box; press Ctrl+C.', 'error');
    }
  }

  async function onCancel() {
    if (!busy) return;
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
    var res = await sendMessage({ type: 'PF_GET_TARGET_PROFILE' });
    if (!res.ok || !window.PixelForgeTargetUi) return {};
    return window.PixelForgeTargetUi.exportOptions(res.envelope);
  }

  /* ---------------------------------------------------------------- */
  /* Bar construction and dragging                                     */
  /* ---------------------------------------------------------------- */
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
    buttons.scan = makeButton('Scan This Page', onScanThisPage, true);
    buttons.cancel = makeButton('Cancel', onCancel, false);
    buttons.cancel.disabled = true;
    buttons.copy = makeButton('Copy Prompt', onCopyPrompt, false);
    buttons.copy.disabled = !lastPromptText;
    btns.appendChild(buttons.scan);
    btns.appendChild(buttons.cancel);
    btns.appendChild(buttons.copy);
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

    tabsEl = document.createElement('div');
    tabsEl.className = 'pf-tabs';
    [['full', 'Full Prompt'], ['header', 'Header'],
     ['footer', 'Footer']].forEach(function (pair) {
      var tab = makeButton(pair[1], function () {
        selectPromptView(pair[0]);
      }, false);
      tab.setAttribute('data-view', pair[0]);
      tab.className = 'pf-btn pf-tab' +
        (pair[0] === selectedPromptView ? ' pf-tab-active' : '');
      tabsEl.appendChild(tab);
    });
    tabsEl.style.display = lastPromptText ? 'flex' : 'none';
    bar.appendChild(tabsEl);

    promptEl = document.createElement('textarea');
    promptEl.className = 'pf-prompt';
    promptEl.readOnly = true;
    promptEl.placeholder = 'The master prompt will appear here after the scan.';
    promptEl.style.display = lastPromptText ? 'block' : 'none';
    if (lastPromptText) promptEl.value = lastPromptText;
    bar.appendChild(promptEl);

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
    setStatus(lastPromptText ? 'Prompt ready. Copy it, or scan again.' : 'Open a website, then Scan This Page.');
    return { shown: true };
  }

  function hide() {
    var existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();
    host = null;
    shadow = null;
    statusEl = null;
    spinnerEl = null;
    loadingBarEl = null;
    promptEl = null;
    tabsEl = null;
    buttons = {};
  }

  window.__pixelForgePill = { show: show, hide: hide };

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

/*
 * PixelForge in-page floating pill bar.
 *
 * Injected programmatically (chrome.scripting) by the popup's
 * "Show PixelForge Bar" button or by the service worker when the
 * extension action is clicked without a popup. The bar lives in a
 * shadow root at the bottom center of the page, is draggable, and has
 * a close button. Page CSS cannot break it and its styles cannot leak.
 *
 * Buttons:
 *   Scan Section        -> arms the existing click-to-pick capture
 *                          (content/capture.js, mode 'pick'); the result
 *                          is stored by the service worker as usual.
 *   Scan Full Page      -> runs the full capture (mode 'capture') and
 *                          stores the Blueprint through the service
 *                          worker under pf_last_capture.
 *   Scan Header/Footer  -> auto-detected candidate capture (D5);
 *   Pick Header/Footer  -> user-picked override for the same.
 *   Cancel              -> cancels the running capture/pass (D3); the
 *                          result is stored explicitly partial.
 * A controls summary (D1) shows page/mode/target/viewport/data
 * categories before capture, and progress (D2) updates the status line.
 *   Responsive Scan     -> asks the service worker to run the debugger
 *                          Responsive Scan on this tab and merge it into
 *                          the stored Blueprint; the controls summary
 *                          shows the test widths ladder/debugger/fallback summary
 *                          before the run and the status line shows
 *                          the plain-language completion summary.
 *                          One scan covers desktop/tablet/mobile
 *                          including the auto-opened menu (only
 *                          the identified toggle is clicked, then
 *                          closed and verified). Ladder editing
 *                          lives in the popup (O2).
 *   Export Build Guides -> generates the export bundle from the
 *                          latest stored capture (mapper.js plus
 *                          prompt-generator.js plus the knowledge files,
 *                          injected on demand by the service worker) and
 *                          downloads the export bundle zip.
 *   Target summary      -> Phase 3 Group N2 parity: the same
 *                          known/declared/unverified one-line target
 *                          summary as the popup (target-ui.js), read
 *                          through the service worker profile
 *                          contract; declaration editing stays in
 *                          the popup and the summary says so.
 *   Read Target Signals -> designates this page as a target page
 *                          on the user's click and stores the
 *                          passive signal reading (never clicks,
 *                          submits, logs in or reads form values).
 *   Export uses the same stored target snapshot rules as the
 *   popup (target-ui.js exportOptions).
 *   Asset summary       -> Phase 5 Group J2/L2 parity: the same
 *                          recomputed asset line as the popup and
 *                          the prompt; Export Master Prompt
 *                          includes the Asset Mapping part via
 *                          the shared injection stack
 *                          (asset-library.js loaded before
 *                          css-translation.js and mapper.js).
 *                          Asset downloads and manifest export
 *                          live in the popup panel.
 *
 * Privacy: the bar only ever triggers the same capture paths as the
 * popup. Form values, passwords, cookies and tokens are never read.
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
    return text + ' Run Responsive Scan for responsive data, then Export Build Guides.';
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
  var controlsEl = null;
  var targetEl = null;
  var buttons = {};
  var busy = false;
  var controlsTarget = { mode: 'capture', target: 'full page' };
  var lastBlueprint = null;

  function setStatus(text, kind) {
    if (!statusEl) return;
    statusEl.textContent = text || '';
    statusEl.className = 'pf-status' + (text ? ' pf-show' : '') + (kind ? ' pf-' + kind : '');
  }

  function setBusy(value) {
    busy = value;
    Object.keys(buttons).forEach(function (k) {
      buttons[k].disabled = k === 'cancel' ? !value : value;
    });
  }

  /* Controls summary (D1) refreshed from capture.js mode 'controls'.
   * High-fidelity is a popup toggle; pill captures run without it. */
  async function refreshControls() {
    if (!controlsEl) return;
    try {
      if (!await ensureCapture()) throw new Error('capture engine unavailable');
      var controls = await window.__pixelForgeCapture.run('controls', {
        mode: controlsTarget.mode,
        target: controlsTarget.target,
        high_fidelity: false
      });
      controlsEl.textContent = captureControlsLines(controls).join('\n');
      controlsEl.className = 'pf-controls pf-show';
    } catch (err) {
      controlsEl.textContent = 'Before capture: Mode: ' + controlsTarget.mode +
        '  Target: ' + controlsTarget.target + '  High-fidelity: off';
      controlsEl.className = 'pf-controls pf-show';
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

  /* Clear-capture control (D8/Q5), via the service worker. */
  async function onClearCapture() {
    if (busy) return;
    setBusy(true);
    try {
      var res = await sendMessage({ type: 'PF_CLEAR_CAPTURE' });
      if (!res.ok) throw new Error(res.error || 'Clear failed.');
      lastBlueprint = null;
      await refreshTargetSummary();
      setStatus('Stored capture cleared: Blueprint, screenshots, ' +
        'compare marks and the stored target profile (with any ' +
        'designated-page detection) deleted from this device. ' +
        'Other settings kept. Exports already made keep the ' +
        'target snapshot they used.', 'ok');
    } catch (err) {
      setStatus('Clear failed: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  /* ---------------------------------------------------------------- */
  /* Actions                                                           */
  /* ---------------------------------------------------------------- */
  async function onScanSection() {
    if (busy) return;
    setBusy(true);
    try {
      if (!await ensureCapture()) throw new Error('The capture engine could not be loaded on this page.');
      await window.__pixelForgeCapture.run('pick', captureOpts());
      setStatus('Click the element on the page you want to capture as a section. ArrowUp expands to its parent, ArrowDown shrinks, Esc cancels. The result is stored and ready for Responsive Scan or Export.', 'ok');
    } catch (err) {
      setStatus('Scan Section failed: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onScanFullPage() {
    if (busy) return;
    setBusy(true);
    setStatus('Capturing the full page. PixelForge scrolls through it first to load lazy content...');
    try {
      if (!await ensureCapture()) throw new Error('The capture engine could not be loaded on this page.');
      await requestPreCaptureShot();
      var blueprint = await window.__pixelForgeCapture.run('capture', captureOpts());
      if (!blueprint || !acceptsSchemaVersion(blueprint.schema_version)) {
        throw new Error('The page returned an invalid Blueprint.');
      }
      await storeBlueprint(blueprint);
      if (blueprint.capture_status && blueprint.capture_status !== 'complete') {
        setStatus('Capture cancelled. Partial Blueprint stored and marked ' +
          blueprint.capture_status + ', not complete.', 'error');
      } else {
        setStatus(pillCaptureSummary(blueprint), 'ok');
      }
    } catch (err) {
      setStatus('Scan Full Page failed: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onScanLandmark(kind) {
    if (busy) return;
    setBusy(true);
    setStatus('Scanning the ' + kind + ' (auto-detected candidate)...');
    try {
      if (!await ensureCapture()) throw new Error('The capture engine could not be loaded on this page.');
      var detected = await window.__pixelForgeCapture.run('detect-' + kind);
      if (detected && detected.found) {
        setStatus('Detected ' + kind + ' candidate: ' + detected.tag + ' ' +
          detected.selector_evidence + '. Capturing it; use Pick ' +
          (kind === 'header' ? 'Header' : 'Footer') + ' for a different element.');
      }
      await requestPreCaptureShot();
      var blueprint = await window.__pixelForgeCapture.run(kind, captureOpts());
      if (!blueprint || !acceptsSchemaVersion(blueprint.schema_version)) {
        throw new Error('The page returned an invalid Blueprint.');
      }
      await storeBlueprint(blueprint);
      var record = kind === 'header' ? blueprint.header : blueprint.footer;
      if (blueprint.capture_status === 'cancelled') {
        setStatus('Scan ' + kind + ' cancelled. Partial Blueprint stored and marked cancelled.', 'error');
      } else if (record) {
        setStatus('Scan ' + kind + ' complete: ' + kind + ' captured from the auto-detected candidate.', 'ok');
      } else {
        setStatus('No ' + kind + ' was detected on this page (Not Detected, nothing guessed). Use Pick ' +
          (kind === 'header' ? 'Header' : 'Footer') + ' to select it manually.', 'error');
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
      if (!await ensureCapture()) throw new Error('The capture engine could not be loaded on this page.');
      await window.__pixelForgeCapture.run('pick-' + kind, captureOpts());
      setStatus('Click the ' + kind + ' element on the page. ArrowUp expands to its parent, Esc cancels. The result is stored.', 'ok');
    } catch (err) {
      setStatus('Pick ' + kind + ' failed: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onCancel() {
    if (!busy) return;
    setStatus('Cancelling capture...');
    try {
      if (window.__pixelForgeCapture && window.__pixelForgeCapture.cancel) {
        window.__pixelForgeCapture.cancel();
      }
    } catch (e) { /* best effort */ }
    /* Also stop service-worker screenshot/Responsive Scan passes. */
    await sendMessage({ type: 'PF_CANCEL_SCREENSHOTS' });
    await sendMessage({ type: 'PF_CANCEL_RESPONSIVE_SCAN' });
    await sendMessage({ type: 'PF_CANCEL_OPEN_STATE' });
  }

  /* O1/O3: pre-run summary from the service worker (saved ladder),
   * shown in the controls area on hover/focus and in the status
   * line when the run starts. */
  var responsiveSummaryLines = null;
  async function refreshResponsiveSummary() {
    try {
      var res = await sendMessage(
        { type: 'PF_GET_RESPONSIVE_LADDER' });
      if (res && res.ok && res.summary_lines) {
        responsiveSummaryLines = res.summary_lines;
      }
    } catch (e) { /* default summary below still shows */ }
    if (!responsiveSummaryLines) {
      responsiveSummaryLines = responsiveScanSummaryLines(null);
    }
    return responsiveSummaryLines;
  }

  async function onResponsiveScan() {
    if (busy) return;
    setBusy(true);
    try {
      var summary = await refreshResponsiveSummary();
      setStatus(summary.join(' '));
      var stored = await getStoredBlueprint();
      if (!stored) throw new Error('No capture is stored yet. Run Scan Full Page (or Scan Section) first.');
      var override = window.__pixelForgeLadderOverride || null;
      var res = await sendMessage({
        type: 'PF_RUN_RESPONSIVE_SCAN',
        ladder_override: override
      });
      if (!res.ok) throw new Error(res.error || 'Responsive Scan failed.');
      lastBlueprint = null; // Force a re-read of the merged Blueprint.
      var lines = res.completion_summary ||
        responsiveCompletionSummary({
          status: res.status, tested_widths: res.widths || [],
          observed_changes: [], thresholds: []
        });
      setStatus(lines.join(' '),
        res.status === 'complete' ? 'ok' : 'error');
    } catch (err) {
      setStatus('Responsive Scan failed: ' + err.message +
        ' The base capture stands; responsive data is Not ' +
        'Detected where it could not be measured.', 'error');
    } finally {
      setBusy(false);
    }
  }

  /* Manual open state: user opens the state by hand; this
   * manual flow never clicks. Immediate capture suits states
   * that stay
   * open; the armed 5s capture suits dropdowns that would
   * close when this bar is clicked. */
  async function onOpenState(delayMs) {
    if (busy) return;
    setBusy(true);
    setStatus(delayMs
      ? 'Open-state capture armed for 5 seconds. Open the ' +
        'dropdown, menu, accordion, tab or modal by hand now; ' +
        'this manual capture never clicks.'
      : 'Capturing the open state you opened by hand...');
    try {
      var res = await sendMessage({
        type: 'PF_CAPTURE_OPEN_STATE',
        delay_ms: delayMs || 0,
        state_name: null,
        with_screenshot: true
      });
      if (!res.ok) throw new Error(res.error || 'Open-state capture failed.');
      lastBlueprint = null;
      setStatus(res.state_count
        ? 'Open state captured: ' + res.kinds.join(', ') +
          (res.screenshot_ref
            ? ' with screenshot ' + res.screenshot_ref : '') +
          '. Stored in the Blueprint.'
        : 'No open state was detected. Open it by hand and ' +
          'try again; this manual capture clicked nothing.',
        res.state_count ? 'ok' : 'error');
    } catch (err) {
      setStatus('Open-state capture failed: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  }


  /* Phase 3 Group N2: target summary parity. The pill reads
   * the stored profile through the service worker (it runs in
   * page context and must not touch extension storage
   * directly) and shows the identical summary line as the
   * popup. Declaration editing is popup-only; the summary
   * says where to change it, so the difference is documented
   * in the UI itself, never silent. */
  function targetSummaryText(summary) {
    return summary + ' Change declared target facts in ' +
      'the PixelForge popup (Target Elementor site).';
  }
  async function refreshTargetSummary() {
    if (!targetEl) return null;
    var res = await sendMessage(
      { type: 'PF_GET_TARGET_PROFILE' });
    if (res && res.ok) {
      targetEl.textContent = targetSummaryText(res.summary);
      targetEl.className = 'pf-controls pf-show';
      return res.envelope;
    }
    targetEl.textContent = 'Target: unverified (stored ' +
      'profile could not be read). Change declared target ' +
      'facts in the PixelForge popup (Target Elementor ' +
      'site).';
    targetEl.className = 'pf-controls pf-show';
    return null;
  }
  async function targetExportOptions() {
    var res = await sendMessage(
      { type: 'PF_GET_TARGET_PROFILE' });
    if (!res || !res.ok || !window.PixelForgeTargetUi) {
      return {};
    }
    return window.PixelForgeTargetUi
      .exportOptions(res.envelope);
  }
  /* Designated-page detection gesture: this click designates
   * the page the bar is on. The reader is passive (rendered
   * markup and asset hints only); nothing is clicked,
   * submitted or read from form fields. */
  async function onReadTargetSignals() {
    if (busy) return;
    setBusy(true);
    setStatus('Reading target signals from this page ' +
      '(designated by your click)...');
    try {
      if (!await ensurePromptStack()) {
        throw new Error('The target signal reader could ' +
          'not be loaded on this page.');
      }
      var detection = window.PixelForgeMapper
        .readTargetSignals(document, {
          designated: true, user_gesture: true,
          pack: window.PF_PACK,
          page_url: window.location.href });
      var res = await sendMessage({
        type: 'PF_SAVE_TARGET_DETECTION',
        detection: detection });
      if (!res.ok) {
        throw new Error(res.error ||
          'Target detection could not be stored.');
      }
      await refreshTargetSummary();
      setStatus('Target signals stored: ' +
        detection.status + '. Presence observed on this ' +
        'page only, never a full registry.', 'ok');
    } catch (err) {
      setStatus('Target signal reading failed: ' +
        err.message + ' Nothing was stored; declare the ' +
        'target facts in the popup instead.', 'error');
    } finally {
      setBusy(false);
    }
  }

  /* Phase 6: Export Build Guides downloads the export bundle
   * (Main Page guide, Header guide, Footer guide, asset
   * manifest JSON/CSV). The pill runs in page context and
   * cannot read the extension IndexedDB, so screenshot image
   * bytes are metadata-only here and the guides say so; the
   * popup bundle includes them. Summary line is the shared
   * core line, identical to the popup. */
  async function onExportPrompt() {
    if (busy) return;
    setBusy(true);
    setStatus('Building the build guides...');
    try {
      var blueprint = await getStoredBlueprint();
      if (!blueprint) throw new Error('No capture is stored yet. Run Scan Full Page (or Scan Section) first.');
      if (!await ensurePromptStack()) throw new Error('The prompt generator could not be loaded on this page.');
      var set = window.PixelForgeMasterPrompt.generateExports(
        blueprint, window.PF_PACK,
        await targetExportOptions());
      var zip = window.PixelForgeMasterPrompt.buildBundleZip(
        window.PixelForgeMasterPrompt.bundleEntries(
          set, blueprint, null),
        new Date(set.generated_at));
      var blob = new Blob([zip], { type: 'application/zip' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = set.filenames.bundle;
      document.documentElement.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      setStatus(set.filenames.bundle + ' downloaded. ' +
        set.summary + ' ' +
        cssTranslationSummaryLine(blueprint) + ' ' +
        assetSummaryLine(blueprint) +
        ' Screenshot images are metadata-only from the bar; ' +
        'use the popup bundle to include them.',
        set.qa_counts.fail ? 'error' : 'ok');
    } catch (err) {
      setStatus('Export failed: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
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
    buttons.section = makeButton('Scan Section', onScanSection, false);
    buttons.page = makeButton('Scan Full Page', onScanFullPage, false);
    buttons.header = makeButton('Scan Header', function () { onScanLandmark('header'); }, false);
    buttons.footer = makeButton('Scan Footer', function () { onScanLandmark('footer'); }, false);
    buttons.pickHeader = makeButton('Pick Header', function () { onPickLandmark('header'); }, false);
    buttons.pickFooter = makeButton('Pick Footer', function () { onPickLandmark('footer'); }, false);
    buttons.cancel = makeButton('Cancel', onCancel, false);
    buttons.cancel.disabled = true;
    buttons.responsiveScan = makeButton('Responsive Scan', onResponsiveScan, false);
    buttons.openState = makeButton('Open State', function () { onOpenState(0); }, false);
    buttons.armOpenState = makeButton('Arm Open State (5s)', function () { onOpenState(5000); }, false);
    buttons.clear = makeButton('Clear Capture', onClearCapture, false);
    buttons.targetSignals = makeButton('Read Target Signals', onReadTargetSignals, false);
    buttons.export = makeButton('Export Build Guides', onExportPrompt, true);
    btns.appendChild(buttons.section);
    btns.appendChild(buttons.page);
    btns.appendChild(buttons.header);
    btns.appendChild(buttons.footer);
    btns.appendChild(buttons.pickHeader);
    btns.appendChild(buttons.pickFooter);
    btns.appendChild(buttons.cancel);
    btns.appendChild(buttons.responsiveScan);
    btns.appendChild(buttons.openState);
    btns.appendChild(buttons.armOpenState);
    btns.appendChild(buttons.clear);
    btns.appendChild(buttons.targetSignals);
    btns.appendChild(buttons.export);
    [['section', 'pick', 'section'], ['page', 'capture', 'full page'],
     ['header', 'header', 'header'], ['footer', 'footer', 'footer'],
     ['pickHeader', 'pick-header', 'header (user-picked)'],
     ['pickFooter', 'pick-footer', 'footer (user-picked)']
    ].forEach(function (entry) {
      ['mouseenter', 'focus'].forEach(function (eventName) {
        buttons[entry[0]].addEventListener(eventName, function () {
          controlsTarget = { mode: entry[1], target: entry[2] };
          refreshControls();
        });
      });
    });
    ['mouseenter', 'focus'].forEach(function (eventName) {
      buttons.responsiveScan.addEventListener(eventName, function () {
        refreshResponsiveSummary().then(function (lines) {
          if (controlsEl) {
            controlsEl.textContent = lines.join('\n');
            controlsEl.className = 'pf-controls pf-show';
          }
        });
      });
    });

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

    controlsEl = document.createElement('div');
    controlsEl.className = 'pf-controls';
    bar.appendChild(controlsEl);

    targetEl = document.createElement('div');
    targetEl.className = 'pf-controls';
    bar.appendChild(targetEl);

    statusEl = document.createElement('div');
    statusEl.className = 'pf-status';
    bar.appendChild(statusEl);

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
    refreshControls();
    refreshTargetSummary();
    return { shown: true };
  }

  function hide() {
    var existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();
    host = null;
    shadow = null;
    statusEl = null;
    controlsEl = null;
    targetEl = null;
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
      responsiveCompletionSummary: responsiveCompletionSummary,
      targetSummaryText: targetSummaryText
    };
  }
})();

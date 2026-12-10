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
 *   Breakpoints         -> asks the service worker to run the debugger
 *                          breakpoint pass on this tab and merge it into
 *                          the stored Blueprint; the bar shows the
 *                          measured widths in its status line.
 *   Export Master Prompt-> generates the Master Build Prompt from the
 *                          latest stored capture (mapper.js plus
 *                          prompt-generator.js plus the knowledge files,
 *                          injected on demand by the service worker) and
 *                          downloads pixelforge-master-prompt.md.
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
    return text + '. Run Breakpoints for responsive data, then Export Master Prompt.';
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

  var HOST_ID = 'pf-pill-host';
  var host = null;
  var shadow = null;
  var statusEl = null;
  var controlsEl = null;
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
    if (window.PixelForgeMasterPrompt && window.PF_PACK && window.PixelForgeMapper) return true;
    await sendMessage({ type: 'PF_INJECT_PROMPT_STACK' });
    return waitFor(function () {
      return !!(window.PixelForgeMasterPrompt && window.PF_PACK && window.PixelForgeMapper);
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
      setStatus('Stored capture cleared: Blueprint, screenshots ' +
        'and compare marks deleted from this device. Settings kept.', 'ok');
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
      setStatus('Click the element on the page you want to capture as a section. ArrowUp expands to its parent, ArrowDown shrinks, Esc cancels. The result is stored and ready for Breakpoints or Export.', 'ok');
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
    /* Also stop service-worker screenshot/breakpoint passes. */
    await sendMessage({ type: 'PF_CANCEL_SCREENSHOTS' });
    await sendMessage({ type: 'PF_CANCEL_BREAKPOINTS' });
  }

  async function onBreakpoints() {
    if (busy) return;
    setBusy(true);
    setStatus('Measuring breakpoints. Chrome shows a debugging banner while the pass runs...');
    try {
      var stored = await getStoredBlueprint();
      if (!stored) throw new Error('No capture is stored yet. Run Scan Full Page (or Scan Section) first.');
      var res = await sendMessage({ type: 'PF_RUN_BREAKPOINTS' });
      if (!res.ok) throw new Error(res.error || 'The breakpoint pass failed.');
      lastBlueprint = null; // Force a re-read of the merged Blueprint.
      setStatus('Breakpoints measured at widths: ' + (res.widths || []).join(', ') +
        ' px. The differences are merged into the stored Blueprint as Elementor device modes.', 'ok');
    } catch (err) {
      setStatus('Breakpoints failed: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onExportPrompt() {
    if (busy) return;
    setBusy(true);
    setStatus('Building the Master Build Prompt...');
    try {
      var blueprint = await getStoredBlueprint();
      if (!blueprint) throw new Error('No capture is stored yet. Run Scan Full Page (or Scan Section) first.');
      if (!await ensurePromptStack()) throw new Error('The prompt generator could not be loaded on this page.');
      var md = window.PixelForgeMasterPrompt.generate(blueprint);
      var blob = new Blob([md], { type: 'text/markdown' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'pixelforge-master-prompt.md';
      document.documentElement.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      setStatus('Master Build Prompt downloaded. Follow it inside Elementor, or hand it to an AI builder.', 'ok');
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
    buttons.breakpoints = makeButton('Breakpoints', onBreakpoints, false);
    buttons.clear = makeButton('Clear Capture', onClearCapture, false);
    buttons.export = makeButton('Export Master Prompt', onExportPrompt, true);
    btns.appendChild(buttons.section);
    btns.appendChild(buttons.page);
    btns.appendChild(buttons.header);
    btns.appendChild(buttons.footer);
    btns.appendChild(buttons.pickHeader);
    btns.appendChild(buttons.pickFooter);
    btns.appendChild(buttons.cancel);
    btns.appendChild(buttons.breakpoints);
    btns.appendChild(buttons.clear);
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
    return { shown: true };
  }

  function hide() {
    var existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();
    host = null;
    shadow = null;
    statusEl = null;
    controlsEl = null;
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
      captureControlsLines: captureControlsLines,
      progressText: progressText
    };
  }
})();

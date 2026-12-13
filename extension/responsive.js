/*
 * PixelForge: shared responsive test-width capture (Chrome debugger
 * emulation). Phase 2 Groups A-H.
 *
 * Used by popup.js (Capture Page and the named Responsive Scan
 * action) and by the service worker (pill bar Responsive Scan). The debugger overrides the viewport
 * at a configurable ladder of TEST widths; at each width the content
 * script re-measures section roots (mode 'measure'). Test widths are
 * samples chosen for testing: never authored breakpoints, never
 * Elementor device breakpoints, labelled as test widths everywhere.
 *
 * Owner decisions: D1 Standard 10 widths default, Wide adds 1920,
 * 1600, 1280, Compact preset, custom editing persisted with per-run
 * override. D7 fixed emulation profile (height 900, 800 at widths
 * up to 767, device scale factor 1, mobile/touch up to 767),
 * recorded per width; EMULATION_PROFILE is its one home.
 *
 * Honesty: standard capture stays useful without the debugger; an
 * attach failure records responsive data Not Detected with the
 * reason and never synthesizes values from the base viewport.
 * Emulation is always cleared, touch disabled, page scale reset,
 * scroll restored (when a snapshot could be taken) and the debugger
 * always detached: success, per-width failure, whole-pass failure
 * and cancel alike. A failure at one width is recorded for that
 * width and the pass continues, unless the debugger/target is gone,
 * when remaining widths are recorded not-tested and the pass stops.
 * Cancel keeps completed widths and marks the pass cancelled.
 * No form values or secrets are read at any width. The only
 * clicks in this pass are auto-menu clicks on a confidently
 * identified menu toggle (and the same toggle to close it).
 *
 * No DOM access at load: safe for the service worker
 * (importScripts) and Node tests (module.exports at the bottom).
 */
(function (root) {
  'use strict';

  /* PF7-047 Elementor measurement widths 1920, 1440,
   * 1024, 768, 390: Standard carries 1440, 1024, 768
   * and 390 (1920 is in Wide); unmeasured widths stay
   * Not Detected, never extrapolated. */
  var ELEMENTOR_WIDTHS = [1920, 1440, 1024, 768, 390];
  var WIDTHS = [1440, 1366, 1200, 1024, 880, 768, 600, 480, 390, 375, 360];
  var PRESETS = {
    standard: { name: 'standard', label: 'Standard', widths: WIDTHS.slice() },
    wide: { name: 'wide', label: 'Wide',
      widths: [1920, 1600, 1440, 1366, 1280, 1200, 1024, 880, 768,
        600, 480, 390, 375, 360] },
    compact: { name: 'compact', label: 'Compact',
      widths: [1440, 1024, 768, 480, 390] }
  };
  var MODES = [
    { key: 'laptop', width: 1366 },
    { key: 'tablet_extra', width: 1200 },
    { key: 'tablet', width: 1024 },
    { key: 'mobile_extra', width: 880 },
    { key: 'mobile', width: 375 }
  ];
  var MEASURE_PROPS = ['width', 'height',
    'padding_top', 'padding_right', 'padding_bottom', 'padding_left',
    'margin_top', 'margin_right', 'margin_bottom', 'margin_left',
    'gap', 'flex_direction', 'font_size', 'line_height', 'text_align',
    'display', 'border_radius'];
  /* C2 bounds. Min gap 12px keeps Standard 375/360 (15px apart) and
   * custom 390/375 legal while flagging near-duplicates. */
  var LADDER_LIMITS = { min_width: 200, max_width: 2560,
    max_widths: 17, min_gap: 12 };
  var LADDER_STORAGE_KEY = 'pf_responsive_ladder';
  var EMULATION_PROFILE = {
    name: 'fixed', desktop_height: 900, small_height: 800,
    small_max_width: 767, device_scale_factor: 1,
    mobile_max_width: 767, touch_max_width: 767,
    description: 'Fixed heights (900px, or 800px at test widths up ' +
      'to 767px), device scale factor 1, mobile and touch emulation ' +
      'at test widths up to 767px.'
  };
  var TEST_WIDTH_NOTE = 'Test width sample chosen for responsive ' +
    'testing; not an authored breakpoint and not an Elementor ' +
    'device breakpoint.';

  function clone(value) {
    return value === undefined ? value
      : JSON.parse(JSON.stringify(value));
  }
  function sleepMs(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }
  function note(code, message, input) {
    var out = { code: code, message: message };
    if (input !== undefined) out.input = input;
    return out;
  }
  function rawWidthValue(entry) {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      if ('width' in entry) return entry.width;
      if ('test_width' in entry) return entry.test_width;
      return entry;
    }
    return entry;
  }

  /* C1/C2: validate/repair a ladder honestly. Accepts a preset name,
   * a comma/space string, an array (numbers, numeric strings,
   * {width}), or {preset, widths, name, keep_redundant}. Invalid,
   * out-of-range, duplicate and redundant widths drop with a note
   * each; result sorted widest first. Empty stays empty here; the
   * caller decides on fallback. Never invents widths. */
  function validateLadder(input, opts) {
    opts = opts || {};
    var notes = [], name = opts.name || null, preset = null;
    var source = opts.source || null;
    var keepRedundant = !!(opts.keepRedundant || opts.keep_redundant);
    var rawList = null;
    if (input === null || input === undefined) {
      preset = 'standard';
      rawList = PRESETS.standard.widths.slice();
      source = source || 'default-standard';
    } else if (typeof input === 'string') {
      var key = input.trim().toLowerCase();
      if (PRESETS[key]) {
        preset = key;
        rawList = PRESETS[key].widths.slice();
        source = source || 'preset';
      } else if (key === '') {
        rawList = [];
        notes.push(note('empty-ladder',
          'The ladder was empty; no test widths were supplied.', input));
      } else {
        rawList = key.split(/[\s,;]+/).filter(Boolean);
        source = source || 'custom';
      }
    } else if (Array.isArray(input)) {
      rawList = input.slice();
      source = source || 'custom';
    } else if (typeof input === 'object') {
      if (input.keep_redundant || input.keepRedundant) keepRedundant = true;
      if (input.name) name = input.name;
      if (input.source && !source) source = input.source;
      if (Array.isArray(input.widths)) {
        rawList = input.widths.slice();
        preset = input.preset || null;
        source = source || (preset ? 'preset' : 'custom');
      } else if (input.preset &&
          PRESETS[String(input.preset).toLowerCase()]) {
        preset = String(input.preset).toLowerCase();
        rawList = PRESETS[preset].widths.slice();
        source = source || 'preset';
      } else if (input.preset) {
        notes.push(note('unknown-preset',
          'Unknown ladder preset "' + input.preset +
          '"; no test widths were supplied by it.', input.preset));
        rawList = [];
      } else {
        rawList = [];
        notes.push(note('empty-ladder',
          'The ladder config carried no widths and no preset.'));
      }
    } else {
      rawList = [input];
      source = source || 'custom';
    }
    var requestedRaw = (rawList || []).map(function (entry) {
      var value = rawWidthValue(entry);
      return (typeof value === 'number' || typeof value === 'string')
        ? value : String(value);
    });
    var dropped = [], redundant = [], accepted = [], seen = {};
    (rawList || []).forEach(function (entry) {
      var value = rawWidthValue(entry);
      var num = (typeof value === 'string' && value.trim() !== '')
        ? Number(value) : value;
      if (typeof num !== 'number' || !isFinite(num)) {
        dropped.push(value);
        notes.push(note('invalid-width',
          'Dropped non-numeric test width ' + JSON.stringify(value) +
          '.', value));
        return;
      }
      var rounded = Math.round(num);
      if (rounded !== num) {
        notes.push(note('width-rounded',
          'Test width ' + num + ' was rounded to ' + rounded + 'px.',
          value));
      }
      if (rounded < LADDER_LIMITS.min_width ||
          rounded > LADDER_LIMITS.max_width) {
        dropped.push(rounded);
        notes.push(note('out-of-range-width',
          'Dropped test width ' + rounded + 'px: outside the ' +
          'supported ' + LADDER_LIMITS.min_width + '-' +
          LADDER_LIMITS.max_width + 'px range.', rounded));
        return;
      }
      if (seen[rounded]) {
        dropped.push(rounded);
        notes.push(note('duplicate-width',
          'Dropped duplicate test width ' + rounded + 'px.', rounded));
        return;
      }
      seen[rounded] = true;
      accepted.push(rounded);
    });
    var sorted = accepted.slice().sort(function (a, b) { return b - a; });
    if (accepted.some(function (w, i) { return w !== sorted[i]; })) {
      notes.push(note('widths-sorted',
        'Test widths were sorted widest first for the pass.'));
    }
    var kept = [];
    sorted.forEach(function (width) {
      var last = kept[kept.length - 1];
      if (last !== undefined && last - width < LADDER_LIMITS.min_gap) {
        if (!keepRedundant) {
          redundant.push(width);
          dropped.push(width);
          notes.push(note('redundant-width',
            'Skipped test width ' + width + 'px: only ' +
            (last - width) + 'px from the kept ' + last +
            'px sample (minimum gap ' + LADDER_LIMITS.min_gap +
            'px). Keep it explicitly to test both.', width));
          return;
        }
        notes.push(note('redundant-width-kept',
          'Kept test width ' + width + 'px although it is only ' +
          (last - width) + 'px from ' + last +
          'px, because redundant widths were explicitly kept.', width));
      }
      kept.push(width);
    });
    var capHit = false;
    if (kept.length > LADDER_LIMITS.max_widths) {
      capHit = true;
      /* Keep widest samples plus the narrowest, so the cap never
       * silently loses the small-width end. */
      var capped = kept.slice(0, LADDER_LIMITS.max_widths - 1)
        .concat([kept[kept.length - 1]]);
      var capDropped = kept.filter(function (w) {
        return capped.indexOf(w) === -1;
      });
      capDropped.forEach(function (w) { dropped.push(w); });
      notes.push(note('ladder-cap',
        'Ladder capped at ' + LADDER_LIMITS.max_widths +
        ' test widths to protect capture time; dropped ' +
        capDropped.join(', ') + 'px and kept the narrowest sample.',
        capDropped));
      kept = capped;
    }
    if (!kept.length) {
      notes.push(note('empty-ladder',
        'No usable test widths remain after validation.'));
    }
    return {
      name: name || preset || 'custom', preset: preset,
      source: source || 'custom', widths: kept,
      test_widths: kept.slice(), requested_raw: requestedRaw,
      dropped_widths: dropped, redundant_widths: redundant,
      keep_redundant: keepRedundant,
      cap: { limit: LADDER_LIMITS.max_widths, hit: capHit },
      limits: clone(LADDER_LIMITS), validation_notes: notes,
      width_kind: 'test-widths', note: TEST_WIDTH_NOTE
    };
  }

  /* Runnable config: fall back to Standard (recorded) when nothing
   * usable remains, so a run never silently tests zero widths.
   * Saving a setting rejects empty instead (saveLadderSetting). */
  function normalizeLadderConfig(input, opts) {
    var config = validateLadder(input, opts);
    if (!config.widths.length) {
      var fallback = validateLadder('standard',
        { source: 'fallback-standard' });
      fallback.validation_notes = config.validation_notes.concat(
        [note('empty-ladder-fallback',
          'Fell back to the Standard test ladder because the ' +
          'supplied ladder had no usable widths.')],
        fallback.validation_notes);
      fallback.dropped_widths = config.dropped_widths;
      fallback.redundant_widths = config.redundant_widths;
      fallback.requested_raw = config.requested_raw;
      return fallback;
    }
    return config;
  }

  function ladderRecord(config) {
    var out = clone(config);
    out.emulation_profile = clone(EMULATION_PROFILE);
    return out;
  }

  /* C3 persistence. Storage adapter: chrome.storage.local shape
   * (callback) or promise-returning; injectable for tests. */
  function storageGet(storage, key) {
    return new Promise(function (resolve, reject) {
      try {
        var maybe = storage.get([key], function (data) {
          if (typeof chrome !== 'undefined' && chrome.runtime &&
              chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else resolve(data || {});
        });
        if (maybe && typeof maybe.then === 'function') {
          maybe.then(function (d) { resolve(d || {}); }, reject);
        }
      } catch (err) { reject(err); }
    });
  }
  function storageSet(storage, data) {
    return new Promise(function (resolve, reject) {
      try {
        var maybe = storage.set(data, function () {
          if (typeof chrome !== 'undefined' && chrome.runtime &&
              chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else resolve();
        });
        if (maybe && typeof maybe.then === 'function') {
          maybe.then(resolve, reject);
        }
      } catch (err) { reject(err); }
    });
  }
  function defaultStorage() {
    return (typeof chrome !== 'undefined' && chrome.storage &&
      chrome.storage.local) ? chrome.storage.local : null;
  }

  async function saveLadderSetting(input, storage) {
    var config = validateLadder(input, { source: 'saved-setting' });
    if (!config.widths.length) {
      var err = new Error('Ladder setting not saved: no usable ' +
        'test widths. ' + config.validation_notes.map(function (n) {
          return n.message;
        }).join(' '));
      err.code = 'PF_INVALID_LADDER';
      err.validation_notes = config.validation_notes;
      throw err;
    }
    var store = storage || defaultStorage();
    if (!store) {
      throw new Error('Ladder setting cannot be saved: extension ' +
        'storage is unavailable in this context.');
    }
    var data = {};
    data[LADDER_STORAGE_KEY] = {
      name: config.name, preset: config.preset,
      widths: config.widths.slice(),
      keep_redundant: config.keep_redundant,
      saved_at: new Date().toISOString()
    };
    await storageSet(store, data);
    config.source = 'saved-setting';
    return config;
  }

  async function loadLadderSetting(storage) {
    var store = storage || defaultStorage();
    if (!store) return null;
    var data = await storageGet(store, LADDER_STORAGE_KEY);
    var saved = data[LADDER_STORAGE_KEY];
    if (!saved) return null;
    var config = validateLadder(saved, { source: 'saved-setting' });
    if (!config.widths.length) {
      var fallback = normalizeLadderConfig(saved,
        { source: 'saved-setting' });
      fallback.source = 'saved-setting-invalid-fallback';
      return fallback;
    }
    config.source = 'saved-setting';
    return config;
  }

  /* Precedence: per-run override (never changes the saved setting),
   * then saved setting, then Standard default. Source is named. */
  async function resolveLadderConfig(opts) {
    opts = opts || {};
    var override = opts.ladderOverride !== undefined
      ? opts.ladderOverride
      : (opts.ladder !== undefined ? opts.ladder
        : (opts.widths !== undefined ? opts.widths
          : (opts.preset !== undefined ? opts.preset : undefined)));
    if (override !== undefined && override !== null) {
      return normalizeLadderConfig(override, {
        source: opts.ladderSource || 'per-run-override',
        keepRedundant: opts.keepRedundant || opts.keep_redundant
      });
    }
    if (opts.savedLadder !== undefined && opts.savedLadder !== null) {
      var savedConfig = normalizeLadderConfig(opts.savedLadder,
        { source: 'saved-setting' });
      savedConfig.source = 'saved-setting';
      return savedConfig;
    }
    if (opts.useSavedLadder !== false) {
      try {
        var loaded = await loadLadderSetting(opts.storage);
        if (loaded) return loaded;
      } catch (err) {
        var fallback = normalizeLadderConfig(null);
        fallback.validation_notes.push(note('saved-ladder-unreadable',
          'The saved ladder setting could not be read (' +
          err.message + '); the Standard test ladder was used.'));
        return fallback;
      }
    }
    return normalizeLadderConfig(null);
  }

  /* D2: profile applied per width, from EMULATION_PROFILE only. */
  function emulationProfileForWidth(width) {
    var small = width <= EMULATION_PROFILE.small_max_width;
    return {
      requested_width: width,
      height: small ? EMULATION_PROFILE.small_height
        : EMULATION_PROFILE.desktop_height,
      device_scale_factor: EMULATION_PROFILE.device_scale_factor,
      mobile: width <= EMULATION_PROFILE.mobile_max_width,
      touch: width <= EMULATION_PROFILE.touch_max_width,
      profile_name: EMULATION_PROFILE.name
    };
  }

  function debuggerAttach(tabId) {
    return new Promise(function (resolve, reject) {
      chrome.debugger.attach({ tabId: tabId }, '1.3', function () {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else resolve();
      });
    });
  }
  function debuggerCommand(tabId, method, params) {
    return new Promise(function (resolve, reject) {
      chrome.debugger.sendCommand({ tabId: tabId }, method,
        params || {}, function (result) {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else resolve(result);
        });
    });
  }
  function debuggerDetach(tabId) {
    return new Promise(function (resolve) {
      try {
        chrome.debugger.detach({ tabId: tabId }, function () {
          resolve();
        });
      } catch (e) { resolve(); }
    });
  }

  function cancelledError() {
    var err = new Error('Responsive capture cancelled.');
    err.code = 'PF_CANCELLED';
    err.phase = 'debugger-responsive';
    return err;
  }

  function isDebuggerGoneError(err) {
    var message = String((err && err.message) || err || '');
    return /detached|target closed|no tab|debugger.*closed|tab.*closed/i
      .test(message);
  }

  /* D6 plain-language failure wording: what is missing and why. */
  function userMessageForFailure(err) {
    var message = String((err && err.message) || err || '');
    var why = 'the Chrome debugger could not attach';
    if (/devtools|already.*debugg|another.*debugger/i.test(message)) {
      why = 'DevTools or another debugger is already attached to ' +
        'this tab';
    } else if (/permission|denied|not allowed/i.test(message)) {
      why = 'debugger permission was denied for this tab';
    } else if (/chrome:\/\/|restricted|extensions gallery|web store/i
        .test(message)) {
      why = 'this is a restricted page where the debugger cannot run';
    }
    return 'Responsive test widths were not measured because ' + why +
      (message ? ' (' + message + ')' : '') +
      '. The base capture stands on its own; responsive values are ' +
      'Not Detected and were not guessed from the base viewport.';
  }

  /* A runner that accepts (tabId, mode, opts) can answer the
   * page-state modes (scroll snapshot/prepare/restore, settle
   * probe, conditioned measure). A legacy two-argument runner gets
   * measure-only behaviour and the record says hygiene/settle were
   * Not Detected rather than pretending they ran. Popup and the
   * service worker both pass three-argument runners. */
  function runnerSupportsPageState(runInPage) {
    return typeof runInPage === 'function' && runInPage.length >= 3;
  }

  function normalizeMeasureResponse(response, requestedWidth) {
    var entries = [];
    var conditions = null;
    var components = null;
    var pageGeometry = null;
    var rootSet = null;
    if (Array.isArray(response)) {
      entries = response;
    } else if (response && typeof response === 'object') {
      entries = response.roots || response.entries ||
        response.measure_entries || [];
      conditions = response.conditions || null;
      components = Array.isArray(response.components)
        ? response.components : null;
      pageGeometry = response.page_geometry || null;
      rootSet = response.root_set || null;
      if (!conditions && response.inner_width !== undefined) {
        conditions = response;
      }
    }
    if (!Array.isArray(entries)) entries = [];
    return { entries: entries, conditions: conditions,
      components: components, page_geometry: pageGeometry,
      root_set: rootSet, requested_width: requestedWidth };
  }

  /* D3 settle: poll the page probe until two consecutive layout
   * signatures (document height + root boxes) agree, within a cap.
   * The probe itself waits for document.fonts where available.
   * Timeout or probe failure is recorded; measurement still runs. */
  async function waitForSettle(tabId, runInPage, width, opts) {
    var timeoutMs = opts.settleTimeoutMs !== undefined
      ? opts.settleTimeoutMs : 2500;
    var pollMs = opts.settlePollMs !== undefined
      ? opts.settlePollMs : 120;
    var sleep = opts.sleep || sleepMs;
    var started = Date.now();
    var probes = 0;
    var previous = null;
    var fontsStatus = 'not-detected';
    var lastSignature = null;
    while (true) {
      var probe;
      try {
        probe = await runInPage(tabId, 'responsive-settle', {
          requested_width: width,
          fonts_timeout_ms: Math.max(0,
            timeoutMs - (Date.now() - started))
        });
      } catch (err) {
        return {
          status: 'probe-failed', settled: false, probes: probes,
          waited_ms: Date.now() - started, timeout_ms: timeoutMs,
          fonts_status: fontsStatus,
          evidence: 'Not Detected', confidence_level: 'Not Detected',
          reason: 'Layout settle probe failed at test width ' + width +
            'px (' + err.message + '); measurement proceeded and ' +
            'is labelled accordingly.'
        };
      }
      probes++;
      if (probe && probe.fonts_status) fontsStatus = probe.fonts_status;
      lastSignature = probe && probe.signature !== undefined
        ? String(probe.signature) : null;
      if (previous !== null && lastSignature !== null &&
          lastSignature === previous) {
        return {
          status: 'settled', settled: true, probes: probes,
          waited_ms: Date.now() - started, timeout_ms: timeoutMs,
          fonts_status: fontsStatus, signature: lastSignature,
          evidence: 'Measured', confidence_level: 'Medium'
        };
      }
      previous = lastSignature;
      if (Date.now() - started >= timeoutMs) {
        return {
          status: 'timeout', settled: false, probes: probes,
          waited_ms: Date.now() - started, timeout_ms: timeoutMs,
          fonts_status: fontsStatus, signature: lastSignature,
          evidence: 'Measured', confidence_level: 'Low',
          reason: 'Layout did not settle within ' + timeoutMs +
            'ms at test width ' + width + 'px; measurement ' +
            'proceeded and is labelled accordingly.'
        };
      }
      await sleep(pollMs);
      if (opts.isCancelled && opts.isCancelled()) {
        throw cancelledError();
      }
    }
  }


  /* ---------------------------------------------------------------- */
  /* Auto-menu (owner order 2026-12-10, D3 reversed for menu toggles */
  /* only): at collapsed-nav widths (tablet and below) detect the    */
  /* toggle with PixelForgeAutoMenu scoring, click ONLY that toggle, */
  /* settle, capture the open state (structure/styles/geometry via   */
  /* the existing open-state mode) plus a screenshot when the caller */
  /* supplies one, then click the same toggle to close and verify   */
  /* closed. No confident toggle = Not Detected, never a guess-     */
  /* click. Navigation on click = abort, record, restore via the    */
  /* caller's restoreUrl. The menu is closed in every path that     */
  /* opened it, including cancel and error.                          */
  /* ---------------------------------------------------------------- */

  function autoMenuModule(opts) {
    if (opts && opts.autoMenuModule) return opts.autoMenuModule;
    if (root && root.PixelForgeAutoMenu) {
      return root.PixelForgeAutoMenu;
    }
    return null;
  }
  function autoMenuEnabled(opts) {
    return (!opts || opts.autoMenu !== false) &&
      !!autoMenuModule(opts || {});
  }

  async function captureAutoMenuAtWidth(tabId, runInPage, width,
      opts, shotCtx) {
    opts = opts || {};
    var mod = autoMenuModule(opts);
    var attempt = {
      test_width: width,
      viewport_width: width,
      method: 'auto-toggle',
      status: 'not-detected',
      evidence: 'Not Detected',
      confidence_level: 'Not Detected',
      detection: null,
      before: null,
      after_open: null,
      after_close: null,
      close_verified: null,
      navigation: null,
      capture: null,
      screenshot_id: null,
      screenshot_entry: null,
      screenshot_error: null,
      reason: null
    };
    if (!mod) {
      attempt.reason = 'Auto-menu detection module was not ' +
        'loaded; the mobile menu was not opened and is Not ' +
        'Detected at test width ' + width + 'px.';
      return attempt;
    }
    var selected = null;
    var opened = false;
    var navigated = false;
    async function cleanupMarkers() {
      try {
        await runInPage(tabId, 'menu-toggle-cleanup', {});
      } catch (e) { /* markers are inert; page may have moved */ }
    }
    async function closeAndVerify() {
      if (!opened || navigated || !selected) return;
      var closeResult = null;
      try {
        closeResult = await runInPage(tabId, 'menu-toggle-click', {
          candidate_index: selected.candidate_index,
          expect: 'close'
        });
      } catch (closeErr) {
        attempt.after_close = { error: closeErr.message };
        attempt.close_verified = false;
        return;
      }
      attempt.close_click = closeResult;
      var state = null;
      try {
        state = await runInPage(tabId, 'menu-toggle-state', {
          candidate_index: selected.candidate_index
        });
      } catch (stateErr) {
        state = { found: false, error: stateErr.message };
      }
      attempt.after_close = state;
      attempt.close_verified = !!(closeResult.already_closed ||
        (state && state.found &&
          (state.aria_expanded === false ||
            state.panel_visible === false)));
      if (!attempt.close_verified &&
          state && state.found && state.aria_expanded === true) {
        /* One retry with the same identified toggle only. */
        try {
          await runInPage(tabId, 'menu-toggle-click', {
            candidate_index: selected.candidate_index,
            expect: 'close'
          });
          var retryState = await runInPage(tabId,
            'menu-toggle-state', {
              candidate_index: selected.candidate_index
            });
          attempt.after_close = retryState;
          attempt.close_retry = true;
          attempt.close_verified = !!(retryState &&
            retryState.found &&
            (retryState.aria_expanded === false ||
              retryState.panel_visible === false));
        } catch (retryErr) {
          attempt.close_verified = false;
          attempt.after_close = { error: retryErr.message };
        }
      }
    }
    try {
      var candidateResult = await runInPage(tabId,
        'menu-toggle-candidates', { requested_width: width });
      var detection = mod.selectToggle(
        (candidateResult && candidateResult.candidates) || [],
        { width: width });
      attempt.detection = detection;
      attempt.before = {
        url: candidateResult ? candidateResult.url : null,
        signature: null
      };
      try {
        var probe = await runInPage(tabId, 'open-state-probe', {});
        attempt.before.signature = probe ? probe.signature : null;
        attempt.before.open_state_kinds = probe ? probe.kinds : [];
      } catch (probeErr) {
        attempt.before.probe_error = probeErr.message;
      }
      if (detection.status !== 'confident') {
        attempt.status = detection.status;
        attempt.evidence = detection.evidence;
        attempt.confidence_level = detection.confidence_level;
        attempt.reason = detection.reason;
        await cleanupMarkers();
        return attempt;
      }
      selected = detection.selected;
      attempt.confidence_level = detection.confidence_level;
      if (opts.isCancelled && opts.isCancelled()) {
        attempt.status = 'cancelled';
        attempt.evidence = 'Not Detected';
        attempt.reason = 'Responsive Scan was cancelled before ' +
          'the identified menu toggle at test width ' + width +
          'px was clicked; nothing was clicked.';
        await cleanupMarkers();
        return attempt;
      }
      var clickResult = await runInPage(tabId,
        'menu-toggle-click', {
          candidate_index: selected.candidate_index,
          expect: 'open'
        });
      attempt.open_click = clickResult;
      if (!clickResult || !clickResult.clicked) {
        attempt.status = clickResult && clickResult.already_open
          ? 'already-open' : 'open-failed';
        attempt.evidence = 'Not Detected';
        attempt.reason = (clickResult && clickResult.reason) ||
          'The identified menu toggle could not be clicked at ' +
          'test width ' + width + 'px; no open state captured.';
        await cleanupMarkers();
        return attempt;
      }
      opened = true;
      /* Settle: reuse the layout settle probe; a settle failure is
       * recorded and capture still proceeds, labelled. */
      try {
        attempt.settle = await waitForSettle(tabId, runInPage,
          width, opts);
      } catch (settleErr) {
        if (settleErr.code === 'PF_CANCELLED') {
          attempt.status = 'cancelled';
          attempt.reason = 'Responsive Scan was cancelled ' +
            'while the auto-opened menu at test width ' + width +
            'px was settling; the menu was closed again.';
          await closeAndVerify();
          await cleanupMarkers();
          return attempt;
        }
        attempt.settle = {
          status: 'probe-failed', evidence: 'Not Detected',
          reason: settleErr.message
        };
      }
      var afterState = null;
      try {
        afterState = await runInPage(tabId, 'menu-toggle-state', {
          candidate_index: selected.candidate_index
        });
      } catch (stateErr) {
        afterState = { found: false, error: stateErr.message };
      }
      attempt.after_open = afterState;
      var beforeUrl = (clickResult.before &&
        clickResult.before.url) || attempt.before.url;
      var afterUrl = (afterState && afterState.url) ||
        (clickResult.after && clickResult.after.url) || null;
      navigated = !!clickResult.navigated ||
        (beforeUrl && afterUrl && beforeUrl !== afterUrl) ||
        (afterState && afterState.found === false &&
          clickResult.after &&
          clickResult.after.url !== beforeUrl);
      if (navigated) {
        attempt.status = 'navigation-aborted';
        attempt.evidence = 'Measured';
        attempt.navigation = {
          from_url: beforeUrl,
          to_url: afterUrl,
          restored: false,
          restore_error: null
        };
        if (opts.restoreUrl && beforeUrl) {
          try {
            await opts.restoreUrl(tabId, beforeUrl);
            attempt.navigation.restored = true;
          } catch (restoreErr) {
            attempt.navigation.restore_error = restoreErr.message;
          }
        } else {
          attempt.navigation.restore_error =
            'No restore callback was supplied by the caller.';
        }
        attempt.reason = 'Clicking the identified menu toggle ' +
          'at test width ' + width + 'px navigated from ' +
          beforeUrl + ' to ' + afterUrl + '; the auto-menu ' +
          'attempt was aborted, no open state was captured ' +
          'from that click, and the original URL was ' +
          (attempt.navigation.restored
            ? 'restored.' : 'NOT restored (' +
              attempt.navigation.restore_error + ').');
        await cleanupMarkers();
        return attempt;
      }
      if (opts.isCancelled && opts.isCancelled()) {
        attempt.status = 'cancelled';
        attempt.evidence = 'Not Detected';
        attempt.reason = 'Responsive Scan was cancelled after ' +
          'the menu was auto-opened at test width ' + width +
          'px; the menu was closed again and no open-state ' +
          'capture was kept.';
        await closeAndVerify();
        await cleanupMarkers();
        return attempt;
      }
      /* Capture the open state with the existing open-state mode
       * (structure, styles, geometry), keeping states that match
       * the selected toggle or a menu kind. */
      var pageCapture = await runInPage(tabId, 'open-state', {
        state_name: 'auto-menu-' + width,
        kind_hint: 'mobile-nav'
      });
      var states = (pageCapture && pageCapture.states) || [];
      var matched = states.filter(function (state) {
        var triggerSelector = state.trigger &&
          state.trigger.selector_evidence;
        return triggerSelector === selected.selector_evidence ||
          ['mobile-nav', 'mega-menu', 'dropdown']
            .indexOf(state.kind) !== -1;
      });
      attempt.capture = Object.assign({}, pageCapture, {
        states: matched.length ? matched : states,
        matched_state_count: matched.length
      });
      if (opts.captureAutoMenuScreenshot) {
        try {
          var entry = await opts.captureAutoMenuScreenshot(
            width, shotCtx || {}, attempt);
          if (entry) {
            attempt.screenshot_entry = entry;
            attempt.screenshot_id = entry.id || null;
          }
        } catch (shotErr) {
          attempt.screenshot_error = shotErr.message;
        }
      }
      await closeAndVerify();
      if (attempt.capture.states.length) {
        attempt.status = attempt.close_verified
          ? 'captured' : 'captured-close-unverified';
        attempt.evidence = 'Measured';
        attempt.reason = 'Mobile/tablet menu auto-opened by ' +
          'clicking only the identified toggle (' +
          selected.selector_evidence + ', score ' +
          selected.score + ') at test width ' + width +
          'px, captured open, then ' +
          (attempt.close_verified
            ? 'closed with the same toggle and verified closed.'
            : 'close could NOT be verified; see after_close.');
      } else {
        attempt.status = 'open-not-captured';
        attempt.evidence = 'Not Detected';
        attempt.confidence_level = 'Not Detected';
        attempt.reason = 'The identified toggle was clicked ' +
          'at test width ' + width + 'px but no open menu ' +
          'state was detected afterwards; recorded Not ' +
          'Detected, never reported as captured open. The ' +
          'toggle was clicked again to close (' +
          (attempt.close_verified
            ? 'verified closed' : 'close unverified') + ').';
      }
      await cleanupMarkers();
      return attempt;
    } catch (err) {
      attempt.status = err.code === 'PF_CANCELLED'
        ? 'cancelled' : 'error';
      attempt.evidence = 'Not Detected';
      attempt.reason = 'Auto-menu attempt at test width ' +
        width + 'px failed (' + err.message + '); ' +
        (opened && !navigated
          ? 'the opened menu was closed again.'
          : 'no menu was left open by PixelForge.');
      if (opened && !navigated) await closeAndVerify();
      await cleanupMarkers();
      return attempt;
    }
  }

  function autoMenuAttemptSummary(attempt) {
    if (!attempt) return null;
    return {
      test_width: attempt.test_width,
      status: attempt.status,
      evidence: attempt.evidence,
      confidence_level: attempt.confidence_level,
      method: 'auto-toggle',
      selected_selector: attempt.detection &&
          attempt.detection.selected
        ? attempt.detection.selected.selector_evidence : null,
      selected_score: attempt.detection &&
          attempt.detection.selected
        ? attempt.detection.selected.score : null,
      close_verified: attempt.close_verified,
      screenshot_id: attempt.screenshot_id || null,
      reason: attempt.reason
    };
  }

  function perWidthRecord(width, profile, kind, purpose) {
    return {
      requested_width: width,
      test_width: width,
      width_kind: kind === 'refinement-probe'
        ? 'refinement-probe-test-width' : 'test-width',
      kind: kind || 'ladder',
      purpose: purpose || null,
      note: TEST_WIDTH_NOTE,
      status: 'not-tested',
      evidence: 'Not Detected',
      confidence_level: 'Not Detected',
      actual_width: null,
      actual_height: null,
      profile_height: profile.height,
      device_scale_factor: profile.device_scale_factor,
      mobile: profile.mobile,
      touch: profile.touch,
      scrollbar: { present: null, width_px: null,
        evidence: 'Not Detected',
        reason: 'Not measured yet at this test width.' },
      viewport: { width: null, height: null },
      state: 'top-of-page',
      scroll_state: 'top-of-page (scroll 0,0)',
      settle: null,
      root_count: null,
      root_set: null,
      component_count: null,
      page_geometry: null,
      identity_mismatches: 0,
      screenshot_refs: [],
      error: null,
      reason: null
    };
  }

  /*
   * Run the ladder against a tab. Resolves to {by_width, meta};
   * by_width maps requested test width -> root measure entries for
   * widths that measured. Throws only on attach failure (meta on
   * err.responsive_meta) and cancel (completed data on
   * err.by_width / err.responsive_meta). Per-width failures are
   * recorded and the pass continues unless the debugger is gone.
   */
  async function measureWidthsDetailed(tabId, runInPage, opts) {
    opts = opts || {};
    var config = opts.ladderConfig ||
      await resolveLadderConfig(opts);
    var widths = config.widths.slice();
    var pageState = runnerSupportsPageState(runInPage) &&
      opts.scrollHygiene !== false;
    var keyComponents = opts.keyComponents || opts.key_components ||
      (opts.selection && opts.selection.selection) || null;
    var refinementPlan = opts.refinementPlan || null;
    if (!refinementPlan && opts.authoredBreakpoints) {
      refinementPlan = planRefinementProbes(
        opts.authoredBreakpoints, widths,
        { cap: opts.probeCap });
    }
    if (opts.refinementProbes === false) {
      refinementPlan = { cap: 0, probes: [], skipped: [],
        already_tested: [], authored_first: true,
        disabled_reason: 'Refinement probes were disabled for ' +
          'this run; bounded ranges stand as measured.' };
    }
    var meta = {
      status: 'failed',
      ladder: ladderRecord(config),
      requested_widths: widths.slice(),
      tested_widths: [],
      completed_widths: [],
      failed_widths: [],
      not_tested_widths: [],
      probe_widths: [],
      probe_tested_widths: [],
      probe_failed_widths: [],
      probe_not_tested_widths: [],
      per_width: [],
      failures: [],
      components_by_width: {},
      page_geometry_by_width: {},
      root_set_by_width: {},
      selection: opts.selection || null,
      authored_media_extraction: opts.authoredMedia || null,
      refinement: {
        status: 'not-detected',
        evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        cap: refinementPlan ? refinementPlan.cap : PROBE_CAP,
        probe_count: 0,
        probes: [],
        skipped: refinementPlan ? refinementPlan.skipped : [],
        already_tested: refinementPlan
          ? refinementPlan.already_tested : [],
        authored_first: true,
        reason: refinementPlan
          ? null
          : 'No authored thresholds were supplied to plan ' +
            'refinement probes from.'
      },
      scroll: {
        snapshot: null, snapshot_error: null,
        state: pageState
          ? 'top-of-page (scroll 0,0) for each measured width'
          : 'as-left (page-state runner unavailable)',
        restored: null, restore_error: null,
        pseudo_states_forced: false,
        evidence: 'Not Detected', confidence_level: 'Not Detected'
      },
      cleanup: {
        emulation_cleared: false, touch_disabled: false,
        page_scale_reset: false, scroll_restored: null,
        detached: false, errors: [],
        auto_menus_closed: null
      },
      identity_mismatches: 0,
      auto_menu_enabled: autoMenuEnabled(opts),
      auto_menu_attempts: [],
      auto_menu_screenshot_entries: []
    };
    var byWidth = {};
    var recordsByWidth = {};
    widths.forEach(function (w) {
      var rec = perWidthRecord(w, emulationProfileForWidth(w),
        'ladder', null);
      recordsByWidth[w] = rec;
      meta.per_width.push(rec);
    });

    try {
      await debuggerAttach(tabId);
    } catch (attachErr) {
      attachErr.code = attachErr.code || 'PF_DEBUGGER_UNAVAILABLE';
      attachErr.phase = 'debugger-responsive';
      meta.status = 'failed';
      meta.not_tested_widths = widths.slice();
      meta.per_width.forEach(function (rec) {
        rec.status = 'not-tested';
        rec.reason = userMessageForFailure(attachErr);
      });
      meta.failures.push({
        stage: 'attach', requested_width: null,
        error: attachErr.message,
        user_message: userMessageForFailure(attachErr),
        evidence: 'Not Detected', confidence_level: 'Not Detected'
      });
      attachErr.responsive_meta = meta;
      attachErr.by_width = byWidth;
      throw attachErr;
    }

    var cancelled = false;
    var stoppedEarly = false;
    var cancelAfterCurrentWidth = false;
    var navigationUnrestored = false;
    try {
      if (pageState) {
        try {
          meta.scroll.snapshot = await runInPage(tabId,
            'responsive-scroll-snapshot', {});
          meta.scroll.evidence = 'Measured';
          meta.scroll.confidence_level = 'Medium';
        } catch (snapErr) {
          meta.scroll.snapshot_error = snapErr.message;
          meta.scroll.reason = 'Scroll position could not be ' +
            'snapshotted (' + snapErr.message + '); widths were ' +
            'measured without scroll preparation so the page is ' +
            'not left scrolled by PixelForge.';
        }
      } else {
        meta.scroll.reason = 'Scroll hygiene Not Detected: the ' +
          'page runner does not accept page-state modes.';
      }
      var canPrepare = pageState && !!meta.scroll.snapshot;

      /* One measured width, ladder or refinement probe, with the
       * same conditions record, settle, failure granularity and
       * cancel behaviour (H3 probes are test widths like any
       * other). Returns 'measured' | 'failed' | 'cancelled' |
       * 'debugger-gone'. */
      async function measureOneWidth(w, kind, purpose, index, total) {
        var rec = recordsByWidth[w];
        var profile = emulationProfileForWidth(w);
        if (opts.onProgress) {
          opts.onProgress({
            type: 'PF_CAPTURE_PROGRESS',
            phase: 'debugger-responsive',
            width: w, test_width: w, kind: kind,
            index: index, total: total, ladder: config.name
          });
        }
        try {
          await debuggerCommand(tabId,
            'Emulation.setDeviceMetricsOverride', {
              width: w, height: profile.height,
              deviceScaleFactor: profile.device_scale_factor,
              mobile: profile.mobile
            });
          await debuggerCommand(tabId,
            'Emulation.setTouchEmulationEnabled', {
              enabled: profile.touch,
              maxTouchPoints: profile.touch ? 5 : 0
            });
          if (canPrepare) {
            await runInPage(tabId, 'responsive-prepare',
              { requested_width: w });
          }
          if (pageState) {
            rec.settle = await waitForSettle(tabId, runInPage, w,
              opts);
          } else {
            await (opts.sleep || sleepMs)(
              opts.legacySettleMs !== undefined
                ? opts.legacySettleMs : 350);
            rec.settle = {
              status: 'fixed-sleep', settled: null, probes: 0,
              waited_ms: opts.legacySettleMs !== undefined
                ? opts.legacySettleMs : 350,
              timeout_ms: null, fonts_status: 'not-detected',
              evidence: 'Not Detected',
              confidence_level: 'Not Detected',
              reason: 'Settle probe Not Detected: the page runner ' +
                'does not accept page-state modes; a fixed sleep ' +
                'was used instead.'
            };
          }
          if (opts.isCancelled && opts.isCancelled()) {
            rec.status = 'not-tested';
            rec.reason = 'Cancelled before measurement at test ' +
              'width ' + w + 'px.';
            return 'cancelled';
          }
          var measureOpts = {
            responsive: true, requested_width: w
          };
          if (keyComponents) {
            measureOpts.key_components = keyComponents;
          }
          var response = pageState
            ? await runInPage(tabId, 'measure', measureOpts)
            : await runInPage(tabId, 'measure');
          var normalized = normalizeMeasureResponse(response, w);
          var conditions = normalized.conditions || {};
          var actualWidth = conditions.inner_width !== undefined
            ? conditions.inner_width
            : (conditions.actual_width !== undefined
              ? conditions.actual_width : null);
          var actualHeight = conditions.inner_height !== undefined
            ? conditions.inner_height
            : (conditions.actual_height !== undefined
              ? conditions.actual_height : null);
          rec.actual_width = actualWidth;
          rec.actual_height = actualHeight;
          rec.viewport = { width: actualWidth, height: actualHeight };
          if (conditions.device_pixel_ratio !== undefined) {
            rec.device_pixel_ratio = conditions.device_pixel_ratio;
          }
          if (conditions.scrollbar_present !== undefined ||
              conditions.scrollbar_width !== undefined) {
            rec.scrollbar = {
              present: !!conditions.scrollbar_present,
              width_px: conditions.scrollbar_width !== undefined
                ? conditions.scrollbar_width : null,
              evidence: 'Measured', confidence_level: 'Medium'
            };
          } else {
            rec.scrollbar = { present: null, width_px: null,
              evidence: 'Not Detected',
              reason: 'Scrollbar presence was not reported by the ' +
                'measure response at this test width.' };
          }
          if (conditions.scroll_x !== undefined ||
              conditions.scroll_y !== undefined) {
            rec.scroll_position = {
              x: conditions.scroll_x || 0,
              y: conditions.scroll_y || 0
            };
            rec.scroll_state = (conditions.scroll_x || 0) === 0 &&
                (conditions.scroll_y || 0) === 0
              ? 'top-of-page (scroll 0,0)'
              : 'scroll ' + (conditions.scroll_x || 0) + ',' +
                (conditions.scroll_y || 0);
            rec.state = rec.scroll_state;
          }
          rec.width_mismatch = actualWidth !== null &&
            Math.abs(actualWidth - w) >= 1;
          if (rec.width_mismatch) {
            rec.mismatch_note = 'Requested test width ' + w +
              'px but the page reported an actual inner width of ' +
              actualWidth + 'px; values at this width are labelled ' +
              'with the actual width.';
          }
          rec.status = 'measured';
          rec.evidence = 'Measured';
          rec.confidence_level = rec.settle &&
              rec.settle.status === 'settled' && !rec.width_mismatch
            ? 'Medium' : 'Low';
          rec.root_count = normalized.entries.length;
          rec.root_set = normalized.root_set || {
            count: normalized.entries.length,
            root_indices: normalized.entries.map(function (e) {
              return e.index;
            }),
            selector_evidence: normalized.entries.map(function (e) {
              return e.selector_evidence || null;
            }),
            evidence: 'Measured', confidence_level: 'Low',
            reason: 'Root set derived from measure entries; the ' +
              'page did not report a root-set record.'
          };
          rec.component_count = normalized.components
            ? normalized.components.length : null;
          rec.page_geometry = normalized.page_geometry || null;
          byWidth[w] = normalized.entries.map(function (entry) {
            var copy = Object.assign({}, entry);
            copy.test_width = w;
            copy.kind = kind;
            copy.actual_width = actualWidth;
            copy.evidence = 'Measured';
            copy.confidence_level = rec.confidence_level;
            return copy;
          });
          if (normalized.components) {
            meta.components_by_width[w] = normalized.components;
          }
          if (normalized.page_geometry) {
            meta.page_geometry_by_width[w] =
              normalized.page_geometry;
          }
          meta.root_set_by_width[w] = rec.root_set;
          /* Group L: width screenshots run here, while the
           * emulation for this width is still active. A shot
           * failure never fails the measurement. */
          if (kind === 'ladder' && opts.onWidthMeasured) {
            try {
              var shotEntries = await opts.onWidthMeasured(w, rec, {
                tabId: tabId,
                debuggerApi: {
                  sendCommand: function (target, method, params) {
                    return debuggerCommand(tabId, method, params);
                  }
                },
                runInPage: runInPage,
                roots: byWidth[w],
                components: normalized.components || [],
                pageGeometry: normalized.page_geometry || null,
                actualWidth: actualWidth,
                actualHeight: actualHeight
              });
              if (shotEntries && shotEntries.length) {
                meta.width_screenshot_entries =
                  (meta.width_screenshot_entries || [])
                    .concat(shotEntries);
              }
            } catch (shotErr) {
              rec.screenshot_error = String(
                (shotErr && shotErr.message) || shotErr);
            }
          }
          /* Auto-menu: at collapsed-nav widths, open the menu
           * with the identified toggle only, capture it, close
           * and verify, while emulation for this width is still
           * active. An auto-menu failure never fails the width
           * measurement; it is recorded on the attempt. */
          if (kind === 'ladder' && pageState &&
              autoMenuEnabled(opts)) {
            if (autoMenuModule(opts).isCollapsedWidth(w)) {
              var attempt = await captureAutoMenuAtWidth(
                tabId, runInPage, w, opts, {
                  tabId: tabId,
                  debuggerApi: {
                    sendCommand: function (target, method, params) {
                      return debuggerCommand(tabId, method, params);
                    }
                  },
                  runInPage: runInPage,
                  actualWidth: actualWidth,
                  actualHeight: actualHeight
                });
              meta.auto_menu_attempts.push(attempt);
              rec.auto_menu = autoMenuAttemptSummary(attempt);
              if (attempt.screenshot_entry) {
                meta.auto_menu_screenshot_entries.push(
                  attempt.screenshot_entry);
              }
              if (attempt.status === 'cancelled') {
                cancelAfterCurrentWidth = true;
              }
              if (attempt.status === 'navigation-aborted' &&
                  !(attempt.navigation &&
                    attempt.navigation.restored)) {
                navigationUnrestored = true;
              }
            } else {
              rec.auto_menu = {
                test_width: w, status: 'not-attempted',
                evidence: 'Not Detected',
                confidence_level: 'Not Detected',
                method: 'auto-toggle',
                selected_selector: null, selected_score: null,
                close_verified: null, screenshot_id: null,
                reason: 'Test width ' + w + 'px is a desktop/' +
                  'full-nav width; the menu toggle is only ' +
                  'auto-clicked at collapsed-nav widths (' +
                  autoMenuModule(opts).COLLAPSED_MAX_WIDTH +
                  'px and below).'
              };
            }
          }
          return 'measured';
        } catch (widthErr) {
          if (widthErr.code === 'PF_CANCELLED') {
            rec.status = 'not-tested';
            rec.reason = 'Cancelled during test width ' + w + 'px.';
            return 'cancelled';
          }
          rec.status = 'failed';
          rec.evidence = 'Not Detected';
          rec.confidence_level = 'Not Detected';
          rec.error = widthErr.message;
          rec.reason = 'Measurement failed at test width ' + w +
            'px: ' + widthErr.message;
          meta.failures.push({
            stage: kind === 'refinement-probe'
              ? 'refinement-probe' : 'measure',
            requested_width: w,
            error: widthErr.message,
            evidence: 'Not Detected',
            confidence_level: 'Not Detected'
          });
          if (isDebuggerGoneError(widthErr)) return 'debugger-gone';
          return 'failed';
          /* Documented rule: any other per-width failure is
           * recorded and the pass continues with the next width. */
        }
      }

      for (var i = 0; i < widths.length; i++) {
        if (opts.isCancelled && opts.isCancelled()) {
          cancelled = true;
          break;
        }
        var outcome = await measureOneWidth(widths[i], 'ladder',
          null, i + 1, widths.length);
        if (outcome === 'measured') {
          meta.tested_widths.push(widths[i]);
          meta.completed_widths.push(widths[i]);
        } else if (outcome === 'failed' ||
            outcome === 'debugger-gone') {
          meta.failed_widths.push(widths[i]);
          if (outcome === 'debugger-gone') {
            stoppedEarly = true;
            break;
          }
        } else if (outcome === 'cancelled') {
          cancelled = true;
          break;
        }
        if (cancelAfterCurrentWidth) {
          cancelled = true;
          break;
        }
        if (navigationUnrestored) {
          stoppedEarly = true;
          meta.failures.push({
            stage: 'auto-menu-navigation',
            requested_width: widths[i],
            error: 'Auto-menu toggle click navigated and the ' +
              'original URL could not be restored; remaining ' +
              'widths were not tested on the wrong page.',
            evidence: 'Not Detected',
            confidence_level: 'Not Detected'
          });
          break;
        }
      }

      /* H3 refinement probes, inside the same attach so restore
       * and detach guarantees cover them exactly like ladder
       * widths. Authored-threshold probes first (planned before
       * the ladder); wide structural bounded ranges may then be
       * bisected with any cap left. Probe count never exceeds
       * the strict cap. */
      if (!cancelled && !stoppedEarly && refinementPlan) {
        var plannedProbes = refinementPlan.probes.slice();
        var remainingCap = refinementPlan.cap - plannedProbes.length;
        if (remainingCap > 0 && opts.bisectWideRanges === true &&
            meta.tested_widths.length >= 2) {
          var matched = opts.selection
            ? matchKeyComponents(opts.selection,
                meta.components_by_width, meta.tested_widths)
            : { matched_by_width: {} };
          var basicChanges = detectObservedChanges({
            widths: meta.tested_widths,
            componentsByWidth: matched.matched_by_width,
            rootsByWidth: byWidth,
            pageGeometryByWidth: meta.page_geometry_by_width
          });
          plannedProbes = plannedProbes.concat(planBisectProbes(
            basicChanges, meta.tested_widths, remainingCap));
        }
        plannedProbes = plannedProbes.slice(0, refinementPlan.cap);
        meta.probe_widths = plannedProbes.map(function (p) {
          return p.width;
        });
        for (var pi = 0; pi < plannedProbes.length; pi++) {
          var probe = plannedProbes[pi];
          var probeRecord = Object.assign({}, probe, {
            status: 'not-tested',
            evidence: 'Not Detected',
            confidence_level: 'Not Detected',
            reason: null
          });
          meta.refinement.probes.push(probeRecord);
          if (opts.isCancelled && opts.isCancelled()) {
            cancelled = true;
            probeRecord.reason = 'Cancelled before this ' +
              'refinement probe.';
            meta.probe_not_tested_widths.push(probe.width);
            continue;
          }
          var rec = perWidthRecord(probe.width,
            emulationProfileForWidth(probe.width),
            'refinement-probe', probe.purpose);
          rec.authored_refs = probe.authored_refs || [];
          rec.threshold_value = probe.threshold_value !== undefined
            ? probe.threshold_value : null;
          recordsByWidth[probe.width] = rec;
          meta.per_width.push(rec);
          var probeOutcome = await measureOneWidth(probe.width,
            'refinement-probe', probe.purpose, pi + 1,
            plannedProbes.length);
          if (probeOutcome === 'measured') {
            meta.probe_tested_widths.push(probe.width);
            probeRecord.status = 'measured';
            probeRecord.evidence = 'Measured';
            probeRecord.confidence_level = rec.confidence_level;
            probeRecord.actual_width = rec.actual_width;
          } else if (probeOutcome === 'cancelled') {
            cancelled = true;
            probeRecord.status = 'not-tested';
            probeRecord.reason = rec.reason;
            meta.probe_not_tested_widths.push(probe.width);
          } else {
            meta.probe_failed_widths.push(probe.width);
            probeRecord.status = 'failed';
            probeRecord.reason = rec.reason;
            if (probeOutcome === 'debugger-gone') {
              stoppedEarly = true;
              for (var rest = pi + 1; rest < plannedProbes.length;
                  rest++) {
                meta.probe_not_tested_widths.push(
                  plannedProbes[rest].width);
                meta.refinement.probes.push(Object.assign({},
                  plannedProbes[rest], {
                    status: 'not-tested',
                    evidence: 'Not Detected',
                    confidence_level: 'Not Detected',
                    reason: 'Not tested: the debugger/target ' +
                      'went away before this refinement probe.'
                  }));
              }
              break;
            }
          }
        }
        meta.refinement.probe_count = meta.probe_tested_widths.length;
        meta.refinement.status = cancelled ? 'cancelled'
          : (meta.probe_failed_widths.length ||
              meta.probe_not_tested_widths.length
            ? 'partial'
            : (plannedProbes.length ? 'complete' : 'not-detected'));
        meta.refinement.evidence = meta.probe_tested_widths.length
          ? 'Measured' : 'Not Detected';
        meta.refinement.confidence_level =
          meta.probe_tested_widths.length ? 'Medium' : 'Not Detected';
        if (!plannedProbes.length && !meta.refinement.reason) {
          meta.refinement.reason = refinementPlan.disabled_reason ||
            'No refinement probes were needed or possible within ' +
            'the cap (authored thresholds already bracketed by ' +
            'ladder widths, or none authored).';
        }
      }
    } finally {
      /* Restore/detach in all paths, each step best-effort so one
       * failure never skips the rest. */
      try {
        await debuggerCommand(tabId,
          'Emulation.clearDeviceMetricsOverride', {});
        meta.cleanup.emulation_cleared = true;
      } catch (e) {
        meta.cleanup.errors.push('clear emulation: ' + e.message);
      }
      try {
        await debuggerCommand(tabId,
          'Emulation.setTouchEmulationEnabled',
          { enabled: false, maxTouchPoints: 0 });
        meta.cleanup.touch_disabled = true;
      } catch (e) {
        meta.cleanup.errors.push('disable touch: ' + e.message);
      }
      try {
        await debuggerCommand(tabId,
          'Emulation.resetPageScaleFactor', {});
        meta.cleanup.page_scale_reset = true;
      } catch (e) {
        meta.cleanup.errors.push('reset page scale: ' + e.message);
      }
      if (pageState && meta.scroll.snapshot) {
        try {
          await runInPage(tabId, 'responsive-restore',
            { snapshot: meta.scroll.snapshot });
          meta.scroll.restored = true;
          meta.cleanup.scroll_restored = true;
        } catch (e) {
          meta.scroll.restored = false;
          meta.scroll.restore_error = e.message;
          meta.cleanup.scroll_restored = false;
          meta.cleanup.errors.push('restore scroll: ' + e.message);
        }
      }
      meta.cleanup.auto_menus_closed =
        meta.auto_menu_attempts.every(function (a) {
          return a.status !== 'captured-close-unverified' &&
            a.close_verified !== false;
        });
      await debuggerDetach(tabId);
      meta.cleanup.detached = true;
    }

    meta.not_tested_widths = widths.filter(function (w) {
      return meta.tested_widths.indexOf(w) === -1 &&
        meta.failed_widths.indexOf(w) === -1;
    });
    meta.per_width.forEach(function (rec) {
      if (rec.status === 'not-tested' && !rec.reason) {
        rec.reason = cancelled
          ? 'Not tested: the responsive pass was cancelled before ' +
            'test width ' + rec.requested_width + 'px.'
          : (stoppedEarly
            ? 'Not tested: the debugger/target went away before ' +
              'test width ' + rec.requested_width + 'px.'
            : 'Not tested at test width ' + rec.requested_width + 'px.');
      }
    });
    meta.status = cancelled ? 'cancelled'
      : (meta.tested_widths.length === widths.length ? 'complete'
        : (meta.tested_widths.length ? 'partial' : 'failed'));

    if (cancelled) {
      var err = cancelledError();
      err.by_width = byWidth;
      err.responsive_meta = meta;
      err.completed_widths = meta.completed_widths.slice();
      throw err;
    }
    return { by_width: byWidth, meta: meta };
  }

  /* Backwards-compatible wrapper: resolves to the byWidth map,
   * with the full pass record attached as byWidth._meta. */
  async function measureWidths(tabId, runInPage, opts) {
    var result = await measureWidthsDetailed(tabId, runInPage, opts);
    result.by_width._meta = result.meta;
    return result.by_width;
  }

  /* ---------------------------------------------------------------- */
  /* Phase 2 Groups E-H: identity, key-component measurement,        */
  /* authored media queries, observed change ranges and threshold    */
  /* bound reporting. Owner decisions: D5 roots plus key components  */
  /* capped at 300 total with truncation recorded; D2 refinement     */
  /* probes either side of authored thresholds first, strict cap 12; */
  /* Auto-menu is the only clicker here, toggle only (see above).   */
  /* The change records built here are the reusable basic records    */
  /* Group I classification builds on: adjacent-width comparison,    */
  /* bounded ranges, tolerance filtering, fluid-candidate marking.   */
  /* ---------------------------------------------------------------- */

  var KEY_COMPONENT_CAP = 300;
  var PROBE_CAP = 12;
  var MEASURE_CAPS = {
    key_components_total: KEY_COMPONENT_CAP,
    properties_per_entry: 64,
    children_positions_per_entry: 24,
    example_selectors_per_breakpoint: 5,
    component_refs_per_breakpoint: 10,
    stored_component_entries: 3600
  };
  var CHANGE_TOLERANCE = {
    px: 1, font_px: 0.5, aspect_ratio: 0.02,
    note: 'Numeric differences at or below the tolerance are ' +
      'sub-pixel rounding noise and emit no change record.'
  };
  var BISECT_MIN_RANGE_PX = 160;

  function textLengthClass(length) {
    if (!length) return 'empty';
    if (length <= 20) return 'short';
    if (length <= 60) return 'medium';
    if (length <= 150) return 'long';
    return 'very-long';
  }

  /* Same fingerprint recipe as capture.js fingerprintOfElement:
   * tag, own-text length class and child count only. No text
   * content and no form value is hashed or stored (E2). */
  function fingerprintHash(parts) {
    var text = parts.join('|');
    var hash = 2166136261;
    for (var i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 'fnv1a-' + (hash >>> 0).toString(16);
  }

  function fingerprintOfComponent(comp) {
    var lengthClass = textLengthClass(
      comp && comp.text ? String(comp.text).length : 0);
    var childCount = comp && comp.children ? comp.children.length : 0;
    var signature = [];
    (function walk(node, depth) {
      if (!node || depth > 4 || signature.length >= 30) return;
      (node.children || []).forEach(function (kid) {
        if (signature.length >= 30) return;
        signature.push((kid.tag || 'unknown') + ':' +
          textLengthClass(kid.text ? String(kid.text).length : 0) +
          ':' + Math.min(kid.children ? kid.children.length : 0,
            50));
        walk(kid, depth + 1);
      });
    })(comp, 0);
    return {
      text_length_class: lengthClass,
      child_count: childCount,
      hash: fingerprintHash([(comp && comp.tag) || 'unknown',
        lengthClass, String(Math.min(childCount, 50)),
        ((comp && comp.class_names) || []).slice().sort().join(','),
        signature.join(';')]),
      evidence: 'Inferred',
      basis: 'tag, own-text length class, child count, class ' +
        'names and descendant structure signature only; no text ' +
        'content or form value is hashed or stored'
    };
  }

  function structuralPathOf(selector) {
    return selector ? String(selector).replace(/#[^\s>:]+/g, '') : null;
  }

  function anchorOfComponent(comp) {
    return {
      selector_evidence: comp.selector_evidence || null,
      structural_path: structuralPathOf(comp.selector_evidence),
      tag: comp.tag || null,
      type: comp.type || null,
      role: comp.role || null,
      class_names: (comp.class_names || []).slice(0, 12),
      fingerprint: fingerprintOfComponent(comp)
    };
  }

  /* E1 selection rule (documented, deterministic): roots first,
   * then nav/logo/toggle/header-CTA, headings, images, grid/flex
   * containers and their first-row children, footer columns, form
   * containers and field structure, buttons, hero text, and shallow
   * containers. Hidden-inventory nav/menu/toggle candidates are
   * included so an element hidden at the base width can still be
   * observed appearing at another width (E3). Priority order fills
   * the D5 cap; truncation is counted, never silent. */
  function selectKeyComponents(blueprint, opts) {
    opts = opts || {};
    var cap = typeof opts.cap === 'number' && opts.cap > 0
      ? Math.min(Math.floor(opts.cap), KEY_COMPONENT_CAP)
      : KEY_COMPONENT_CAP;
    var candidates = [];
    var order = 0;
    function hayOf(comp) {
      return ((comp.class_names || []).join(' ') + ' ' +
        ((comp.attributes && comp.attributes.id) || '') + ' ' +
        (comp.accessible_name || '')).toLowerCase();
    }
    function add(descriptor, priority, reasons) {
      descriptor.priority = priority;
      descriptor.selection_reasons = reasons;
      descriptor.document_order = order++;
      candidates.push(descriptor);
    }
    recordsOf(blueprint || {}).forEach(function (record) {
      var rootSelector = (record.dom_root &&
          record.dom_root.selector_evidence) ||
        (record.root && record.root.selector_evidence) || null;
      function walk(comp, depth, parent) {
        if (!comp) return;
        var reasons = [];
        var priority = null;
        var hay = hayOf(comp);
        var isRoot = depth === 0;
        var display = comp.styles && comp.styles.display;
        var isGridFlex = display === 'grid' || display === 'flex' ||
          display === 'inline-grid' || display === 'inline-flex' ||
          comp.type === 'card-group';
        if (isRoot) { priority = 0; reasons.push('section-root'); }
        if (comp.type === 'nav' || comp.role === 'navigation') {
          priority = Math.min(priority === null ? 1 : priority, 1);
          reasons.push('nav-container');
        }
        if (/logo|brand/.test(hay) ||
            (record.type === 'header' && comp.type === 'image')) {
          priority = Math.min(priority === null ? 1 : priority, 1);
          reasons.push('logo');
        }
        if (/toggle|hamburger|menu-button|nav-button|burger/
            .test(hay) ||
            (comp.attributes &&
              comp.attributes['aria-haspopup'] !== undefined &&
              record.type === 'header')) {
          priority = Math.min(priority === null ? 1 : priority, 1);
          reasons.push('nav-toggle');
        }
        if (record.type === 'header' &&
            (comp.type === 'button' || comp.type === 'link')) {
          priority = Math.min(priority === null ? 2 : priority, 2);
          reasons.push('header-cta');
        }
        if (comp.type === 'heading') {
          var level = /^h([1-6])$/.test(comp.tag || '')
            ? Number(comp.tag.slice(1)) : 3;
          priority = Math.min(priority === null ? 9 : priority,
            level <= 2 ? 2 : 4);
          reasons.push(level === 1 ? 'hero-heading' : 'heading');
        }
        if (comp.type === 'image' || comp.type === 'video') {
          priority = Math.min(priority === null ? 9 : priority,
            record.type === 'hero' ? 2 : 3);
          reasons.push(record.type === 'hero'
            ? 'hero-image' : 'image');
        }
        if (isGridFlex && !isRoot) {
          priority = Math.min(priority === null ? 9 : priority, 3);
          reasons.push(display === 'grid' || display === 'inline-grid'
            ? 'grid-container' : 'flex-container');
        }
        if (comp.type === 'form') {
          priority = Math.min(priority === null ? 9 : priority, 2);
          reasons.push('form-container');
        }
        if (['input', 'select', 'textarea'].indexOf(comp.tag) !== -1) {
          priority = Math.min(priority === null ? 9 : priority, 4);
          reasons.push('form-field-structure');
        }
        if (comp.type === 'button' && record.type !== 'header') {
          priority = Math.min(priority === null ? 9 : priority, 3);
          reasons.push('button');
        }
        if (record.type === 'footer' && depth >= 1 && depth <= 2 &&
            comp.children && comp.children.length) {
          priority = Math.min(priority === null ? 9 : priority, 3);
          reasons.push('footer-column-container');
        }
        if (parent && parent._pfGridFlex) {
          var siblings = parent.children || [];
          var firstY = siblings.length && siblings[0].bbox
            ? siblings[0].bbox.y : null;
          var inFirstRow = firstY === null
            ? siblings.indexOf(comp) < 3
            : comp.bbox && Math.abs(comp.bbox.y - firstY) <= 2;
          if (inFirstRow && siblings.indexOf(comp) < 6) {
            priority = Math.min(priority === null ? 9 : priority, 4);
            reasons.push('first-row-card');
          }
        }
        if (record.type === 'hero' && comp.type === 'text') {
          priority = Math.min(priority === null ? 9 : priority, 4);
          reasons.push('hero-text');
        }
        if (priority === null && depth >= 1 && depth <= 3 &&
            comp.type === 'container' && comp.children &&
            comp.children.length >= 2) {
          priority = 6;
          reasons.push('shallow-container');
        }
        if (priority !== null && comp.selector_evidence) {
          add({
            key_id: (record.id || 'record') + ':' +
              (comp.id || ('root-' + record.root_index)),
            component_id: comp.id || null,
            section_id: record.id || null,
            section_type: record.type || null,
            root_index: record.root_index !== undefined
              ? record.root_index : null,
            root_selector_evidence: rootSelector,
            is_root: isRoot,
            tag: comp.tag || null,
            type: comp.type || null,
            role: comp.role || null,
            selector_evidence: comp.selector_evidence,
            source: 'captured-component',
            anchor: anchorOfComponent(comp)
          }, priority, reasons);
        }
        comp._pfGridFlex = isGridFlex;
        (comp.children || []).forEach(function (child) {
          walk(child, depth + 1, comp);
        });
        delete comp._pfGridFlex;
      }
      if (record.root) walk(record.root, 0, null);
    });
    /* Hidden-at-base nav/menu/toggle candidates (E3 appearing). */
    var hidden = (blueprint && blueprint.capture_record &&
      blueprint.capture_record.hidden_elements) || [];
    hidden.forEach(function (entry) {
      var hay = ((entry.class_names || []).join(' ') + ' ' +
        (entry.likely_role || '') + ' ' +
        (entry.selector_evidence || '')).toLowerCase();
      if (!/nav|menu|toggle|hamburger|burger/.test(hay)) return;
      if (candidates.some(function (c) {
        return c.selector_evidence === entry.selector_evidence;
      })) return;
      add({
        key_id: 'hidden:' + fingerprintHash(
          [entry.selector_evidence || '']),
        component_id: null,
        section_id: null,
        section_type: null,
        root_index: null,
        root_selector_evidence: null,
        is_root: false,
        tag: entry.tag || null,
        type: 'hidden-candidate',
        role: entry.likely_role || null,
        selector_evidence: entry.selector_evidence,
        source: 'hidden-inventory',
        hidden_at_base: entry.reason || null,
        anchor: {
          selector_evidence: entry.selector_evidence,
          structural_path: structuralPathOf(entry.selector_evidence),
          tag: entry.tag || null,
          type: 'hidden-candidate',
          role: entry.likely_role || null,
          class_names: (entry.class_names || []).slice(0, 12),
          fingerprint: {
            text_length_class: 'unknown', child_count: null,
            hash: null, evidence: 'Not Detected',
            basis: 'hidden at base capture; fingerprint is ' +
              'recorded from the first width where it is found'
          }
        }
      }, 1, ['hidden-nav-or-toggle-candidate']);
    });
    var ranked = candidates.slice().sort(function (a, b) {
      return a.priority - b.priority ||
        a.document_order - b.document_order;
    });
    var selected = ranked.slice(0, cap).sort(function (a, b) {
      return a.document_order - b.document_order;
    });
    var truncated = candidates.length - selected.length;
    return {
      status: 'selected',
      evidence: 'Inferred',
      confidence_level: 'Medium',
      cap: cap,
      candidate_count: candidates.length,
      selected_count: selected.length,
      truncated_count: truncated,
      truncation_note: truncated > 0
        ? 'Key-component cap of ' + cap + ' (roots plus key ' +
          'components, owner decision D5) reached; ' + truncated +
          ' lower-priority candidate(s) were not re-measured ' +
          'per width. Truncation is recorded, never silent.'
        : null,
      selection_rule: 'Roots, nav/logo/toggle/header CTA, ' +
        'headings, images, grid/flex containers and first-row ' +
        'children, footer column containers, form container and ' +
        'field structure, buttons, hero text, shallow containers, ' +
        'and hidden nav/menu/toggle candidates, by captured ' +
        'role/structure, priority-filled to the cap.',
      selection: selected
    };
  }

  /* E2 anchor agreement. A measurement merges only when its
   * anchors agree with the selected component; disagreement is an
   * identity mismatch, counted and skipped, never merged onto the
   * wrong element. Visibility absence is not a mismatch (E3). */
  function anchorAgreement(descriptor, entry) {
    if (!entry) return { agree: false, mismatches: ['no-entry'] };
    if (entry.identity_status === 'ambiguous') {
      return { agree: false, mismatches: ['ambiguous-identity'] };
    }
    if (entry.present === false) {
      return { agree: true, visibility_only: true, mismatches: [] };
    }
    var mismatches = [];
    var expected = descriptor.anchor || {};
    var actual = entry.anchor || {};
    if (descriptor.tag && entry.tag && descriptor.tag !== entry.tag) {
      mismatches.push('tag');
    }
    var expectedHash = expected.fingerprint &&
      expected.fingerprint.hash;
    var actualHash = actual.fingerprint && actual.fingerprint.hash;
    var selectorAgrees = entry.selector_evidence &&
      descriptor.selector_evidence &&
      entry.selector_evidence === descriptor.selector_evidence;
    var fingerprintAgrees = expectedHash && actualHash &&
      expectedHash === actualHash;
    if (expectedHash && actualHash && !fingerprintAgrees) {
      mismatches.push('fingerprint');
    }
    if (!selectorAgrees && !fingerprintAgrees) {
      mismatches.push('selector');
    }
    return {
      agree: mismatches.length === 0,
      mismatches: mismatches,
      basis: selectorAgrees && fingerprintAgrees
        ? 'selector+fingerprint'
        : (fingerprintAgrees ? 'fingerprint-search'
          : (selectorAgrees ? 'selector' : 'none'))
    };
  }

  function visibilityCategory(state) {
    return state === 'visible' ? 'visible' : 'not-visible';
  }

  /* Match per-width component entries to the selection (E2/E3).
   * Returns matched entries per width (mismatches excluded),
   * presence per component, visibility change records and the
   * mismatch list. Widths are processed widest first. */
  function matchKeyComponents(selectionRecord, componentsByWidth,
      widths) {
    var selection = (selectionRecord &&
      selectionRecord.selection) || [];
    var byKey = {};
    selection.forEach(function (d) { byKey[d.key_id] = d; });
    var matchedByWidth = {};
    var mismatches = [];
    var presence = {};
    selection.forEach(function (d) {
      presence[d.key_id] = {
        key_id: d.key_id,
        component_id: d.component_id,
        section_id: d.section_id,
        selector_evidence: d.selector_evidence,
        visible_widths: [], hidden_widths: [],
        absent_widths: [], mismatch_widths: [],
        not_detected_widths: [],
        evidence: 'Measured', confidence_level: 'Medium'
      };
    });
    (widths || []).forEach(function (width) {
      var entries = (componentsByWidth &&
        componentsByWidth[width]) || [];
      var matched = [];
      entries.forEach(function (entry) {
        var descriptor = byKey[entry.key_id];
        if (!descriptor) {
          mismatches.push({
            key_id: entry.key_id || null, width: width,
            mismatches: ['unknown-key'],
            evidence: 'Measured', confidence_level: 'Low',
            reason: 'Measured entry does not belong to the ' +
              'selection; skipped, never merged.'
          });
          return;
        }
        var agreement = anchorAgreement(descriptor, entry);
        var pres = presence[descriptor.key_id];
        if (!agreement.agree) {
          pres.mismatch_widths.push(width);
          mismatches.push({
            key_id: descriptor.key_id,
            component_id: descriptor.component_id,
            section_id: descriptor.section_id,
            width: width,
            mismatches: agreement.mismatches,
            expected_selector_evidence:
              descriptor.selector_evidence,
            actual_selector_evidence:
              entry.selector_evidence || null,
            evidence: 'Measured', confidence_level: 'Low',
            reason: 'Identity anchors disagreed at test width ' +
              width + 'px (' + agreement.mismatches.join(', ') +
              '); measurement skipped, never merged onto the ' +
              'wrong element.'
          });
          return;
        }
        var copy = clone(entry);
        copy.identity_basis = agreement.basis || 'visibility';
        matched.push(copy);
        if (entry.present === false) {
          if (entry.visibility_state === 'not-detected') {
            pres.not_detected_widths.push(width);
          } else {
            pres.absent_widths.push(width);
          }
        } else if (entry.visibility_state === 'visible') {
          pres.visible_widths.push(width);
        } else {
          pres.hidden_widths.push({
            width: width,
            state: entry.visibility_state || 'hidden',
            hidden_by: entry.hidden_by || null
          });
        }
      });
      matchedByWidth[width] = matched;
    });
    /* E3 visibility transitions between adjacent tested widths. */
    var visibilityChanges = [];
    var sorted = (widths || []).slice().sort(function (a, b) {
      return b - a;
    });
    selection.forEach(function (descriptor) {
      var states = sorted.map(function (width) {
        var entry = (matchedByWidth[width] || []).filter(
          function (e) { return e.key_id === descriptor.key_id; })[0];
        if (!entry) return { width: width, state: 'not-measured' };
        return {
          width: width,
          state: entry.present === false
            ? entry.visibility_state
            : (entry.visibility_state || 'visible'),
          hidden_by: entry.hidden_by || null
        };
      });
      for (var i = 1; i < states.length; i++) {
        var before = states[i - 1];
        var after = states[i];
        if (before.state === 'not-measured' ||
            after.state === 'not-measured' ||
            before.state === 'not-detected' ||
            after.state === 'not-detected') continue;
        if (before.state === after.state &&
            before.hidden_by === after.hidden_by) continue;
        visibilityChanges.push({
          id: 'vis-' + (visibilityChanges.length + 1),
          key_id: descriptor.key_id,
          component_id: descriptor.component_id,
          section_id: descriptor.section_id,
          property: 'visibility',
          kind: 'visibility',
          from_value: before.state,
          to_value: after.state,
          hidden_by: after.hidden_by,
          last_width_before: before.width,
          first_width_after: after.width,
          direction: 'narrowing',
          threshold_status: 'bounded',
          evidence: 'Measured',
          confidence_level: 'Medium',
          state: 'top-of-page',
          screenshot_refs: [],
          note: 'Visibility change observed between tested ' +
            'widths; the bounded range is the claim, never an ' +
            'exact breakpoint. Hide mechanism: ' + after.state +
            (after.hidden_by ? ' (' + after.hidden_by + ')' : '') +
            '.'
        });
      }
    });
    return {
      matched_by_width: matchedByWidth,
      mismatches: mismatches,
      identity_mismatches: mismatches.length,
      presence: Object.keys(presence).map(function (k) {
        return presence[k];
      }),
      visibility_changes: visibilityChanges
    };
  }

  /* F2 derived container layout from measured child positions.
   * Counts and order are Inferred with the measured basis named;
   * raw positions stay Measured on the entry. */
  function deriveContainerLayout(entry) {
    var positions = entry && entry.children_positions;
    var children = positions && positions.children
      ? positions.children.filter(function (c) {
          return c.visibility_state === 'visible' ||
            c.visibility_state === undefined;
        }) : [];
    if (!children.length) {
      return {
        column_count: null, row_count: null,
        child_width_pattern: 'not-detected',
        stacking_order: [], dom_order: [],
        order_changed: null,
        evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        basis: 'no visible direct-child positions were measured'
      };
    }
    var byPosition = children.slice().sort(function (a, b) {
      return a.y - b.y || a.x - b.x || a.index - b.index;
    });
    var rows = [];
    byPosition.forEach(function (child) {
      var row = rows.filter(function (r) {
        return child.y < r.bottom - 2 && child.y + child.height >
          r.top + 2;
      })[0];
      if (!row) {
        row = { top: child.y, bottom: child.y + child.height,
          children: [] };
        rows.push(row);
      }
      row.children.push(child);
      row.top = Math.min(row.top, child.y);
      row.bottom = Math.max(row.bottom, child.y + child.height);
    });
    rows.sort(function (a, b) { return a.top - b.top; });
    var columnCount = Math.max.apply(null, rows.map(function (r) {
      return r.children.length;
    }));
    var widths = children.map(function (c) { return c.width; });
    var containerWidth = entry.measure && entry.measure.width;
    var pattern;
    if (children.length === 1) pattern = 'single';
    else if (widths.every(function (w) {
      return Math.abs(w - widths[0]) <= CHANGE_TOLERANCE.px;
    })) pattern = 'equal';
    else if (containerWidth && widths.every(function (w) {
      return [2, 3, 4].some(function (n) {
        return Math.abs(w - containerWidth / n) <=
          Math.max(2, containerWidth * 0.02);
      });
    })) pattern = 'fractional';
    else pattern = 'mixed';
    function median(values) {
      if (!values.length) return null;
      var sortedValues = values.slice().sort(function (a, b) {
        return a - b;
      });
      return sortedValues[Math.floor(sortedValues.length / 2)];
    }
    var columnGaps = [];
    rows.forEach(function (row) {
      var inRow = row.children.slice().sort(function (a, b) {
        return a.x - b.x;
      });
      for (var i = 1; i < inRow.length; i++) {
        columnGaps.push(Math.round((inRow[i].x -
          (inRow[i - 1].x + inRow[i - 1].width)) * 100) / 100);
      }
    });
    var rowGaps = [];
    for (var r = 1; r < rows.length; r++) {
      rowGaps.push(Math.round((rows[r].top - rows[r - 1].bottom) *
        100) / 100);
    }
    var stackingOrder = byPosition.map(function (c) { return c.index; });
    var domOrder = children.map(function (c) { return c.index; })
      .sort(function (a, b) { return a - b; });
    return {
      column_count: columnCount,
      row_count: rows.length,
      child_width_pattern: pattern,
      stacking_order: stackingOrder,
      dom_order: domOrder,
      order_changed: stackingOrder.join(',') !== domOrder.join(','),
      measured_column_gap: median(columnGaps),
      measured_row_gap: median(rowGaps),
      visible_child_count: children.length,
      evidence: 'Inferred',
      confidence_level: 'Medium',
      basis: 'derived from measured direct-child positions ' +
        '(children_positions, Measured); counts and stacking ' +
        'order are Inferred, never presented as authored values'
    };
  }

  /* G5 redaction, defence in depth on the merge side too: a
   * fabricated or hostile extraction cannot smuggle a secret into
   * the Blueprint through a selector or query string. */
  function redactSelectorText(selector) {
    if (!selector) return '';
    var out = String(selector).replace(
      /\[([^\]=~|^$*]+)([~|^$*]?=)("[^"]*"|'[^']*'|[^\]]*)\]/g,
      '[$1$2"[redacted]"]');
    out = out.replace(/url\([^)]*\)/gi, 'url("[redacted]")');
    if (/token|secret|password|api[-_]?key|session|auth/i.test(out) &&
        /[A-Za-z0-9+/=_-]{24,}/.test(out)) {
      return '[redacted-selector]';
    }
    return out.slice(0, 300);
  }

  function redactQueryText(query) {
    if (!query) return '';
    var out = String(query).replace(/url\([^)]*\)/gi,
      'url("[redacted]")');
    if (/token|secret|password|api[-_]?key|session/i.test(out)) {
      return '[redacted-query]';
    }
    return out.slice(0, 500);
  }

  var NON_WIDTH_FEATURES = {
    orientation: 1, hover: 1, 'any-hover': 1, pointer: 1,
    'any-pointer': 1, 'prefers-reduced-motion': 1,
    'prefers-color-scheme': 1, 'prefers-contrast': 1,
    'forced-colors': 1, resolution: 1, 'min-resolution': 1,
    'max-resolution': 1, 'aspect-ratio': 1,
    'min-aspect-ratio': 1, 'max-aspect-ratio': 1, height: 1,
    'min-height': 1, 'max-height': 1, 'device-width': 1,
    'min-device-width': 1, 'max-device-width': 1,
    'device-height': 1, 'min-device-height': 1,
    'max-device-height': 1, color: 1, 'color-gamut': 1,
    monochrome: 1, grid: 1, scan: 1, update: 1,
    'overflow-block': 1, 'overflow-inline': 1,
    'display-mode': 1, scripting: 1, 'inverted-colors': 1
  };

  function splitTopLevel(text, separator) {
    var parts = [];
    var depth = 0;
    var current = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch === '(' || ch === '[') depth++;
      if (ch === ')' || ch === ']') depth--;
      if (ch === separator && depth === 0) {
        parts.push(current);
        current = '';
      } else current += ch;
    }
    if (current.trim() !== '') parts.push(current);
    return parts;
  }

  function convertLength(rawNumber, unit, rootFontSizePx, basis) {
    var number = parseFloat(rawNumber);
    if (!isFinite(number)) return null;
    unit = (unit || 'px').toLowerCase();
    if (unit === 'px') {
      return { value_px: Math.round(number * 100) / 100,
        conversion: null };
    }
    if (unit === 'em' || unit === 'rem') {
      var root = rootFontSizePx || 16;
      return {
        value_px: Math.round(number * root * 100) / 100,
        conversion: {
          from_unit: unit,
          root_font_size_px: root,
          basis: basis || (rootFontSizePx
            ? 'computed font-size of the document element at ' +
              'extraction time'
            : 'assumed 16px root font size; the page root font ' +
              'size was Not Detected, so this conversion is Low ' +
              'confidence')
        }
      };
    }
    if (unit === 'pt') {
      return { value_px: Math.round(number * 96 / 72 * 100) / 100,
        conversion: { from_unit: 'pt', basis: 'CSS absolute unit ' +
          'conversion 96px per inch, 72pt per inch' } };
    }
    if (unit === 'in' || unit === 'cm' || unit === 'mm' ||
        unit === 'pc' || unit === 'q') {
      var factor = { 'in': 96, cm: 96 / 2.54, mm: 96 / 25.4,
        pc: 16, q: 96 / 101.6 }[unit];
      return { value_px: Math.round(number * factor * 100) / 100,
        conversion: { from_unit: unit,
          basis: 'CSS absolute unit conversion' } };
    }
    return { value_px: null,
      conversion: { from_unit: unit,
        basis: 'relative unit cannot be converted to an exact ' +
          'pixel threshold without layout evidence' } };
  }

  /* G2 media-query parser. Width features in every common form:
   * min/max-width, exact width, range syntax both ways, combined
   * and/or/not, comma alternatives, em/rem converted with the
   * recorded root-font basis. Non-width features are conditions,
   * never width thresholds. */
  function parseMediaCondition(condition, rootFontSizePx, basis) {
    var text = condition.trim();
    var thresholds = [];
    var lengthRe = '(-?\\d+(?:\\.\\d+)?)(px|em|rem|pt|in|cm|mm|pc|q|vw|vh|%)?';
    var rangeDouble = new RegExp('^' + lengthRe +
      '\\s*(<=|<)\\s*width\\s*(<=|<)\\s*' + lengthRe + '$', 'i');
    var rangeSingle = new RegExp(
      '^(width|' + lengthRe + ')\\s*(<=|>=|<|>)\\s*(width|' +
      lengthRe + ')$', 'i');
    var featureValue = text.match(
      /^([a-z-]+)\s*(?::\s*(.+))?$/i);
    function pushThreshold(feature, direction, rawNumber, unit,
        exclusive) {
      var converted = convertLength(rawNumber, unit,
        rootFontSizePx, basis);
      thresholds.push({
        feature: feature,
        direction: direction,
        value_px: converted ? converted.value_px : null,
        raw_value: rawNumber + (unit || ''),
        unit: unit || 'px',
        exclusive: !!exclusive,
        conversion: converted ? converted.conversion : null
      });
    }
    var double = text.match(rangeDouble);
    if (double) {
      pushThreshold('min-width', 'min-width', double[1], double[2],
        double[3] === '<');
      pushThreshold('max-width', 'max-width', double[5], double[6],
        double[4] === '<');
      return { kind: 'width', feature: 'width-range',
        raw: text, thresholds: thresholds };
    }
    var single = text.match(rangeSingle);
    if (single && /width/i.test(text)) {
      var leftIsWidth = /^width$/i.test(single[1]);
      var operator = single[4];
      var number = leftIsWidth ? single[6] : single[2];
      var unit = leftIsWidth ? single[7] : single[3];
      /* Normalise to a statement about width. */
      var direction;
      var exclusive = operator === '<' || operator === '>';
      if (leftIsWidth) {
        direction = (operator === '<=' || operator === '<')
          ? 'max-width' : 'min-width';
      } else {
        direction = (operator === '<=' || operator === '<')
          ? 'min-width' : 'max-width';
      }
      pushThreshold(direction, direction, number, unit, exclusive);
      return { kind: 'width', feature: direction, raw: text,
        thresholds: thresholds };
    }
    if (featureValue) {
      var feature = featureValue[1].toLowerCase();
      var rawVal = featureValue[2] ? featureValue[2].trim() : null;
      if (feature === 'min-width' || feature === 'max-width' ||
          feature === 'width') {
        var lengthMatch = rawVal && rawVal.match(
          new RegExp('^' + lengthRe + '$', 'i'));
        if (lengthMatch) {
          pushThreshold(feature,
            feature === 'width' ? 'range' : feature,
            lengthMatch[1], lengthMatch[2], false);
          if (feature === 'width') {
            thresholds[0].exact = true;
          }
          return { kind: 'width', feature: feature, raw: text,
            thresholds: thresholds };
        }
        return { kind: 'width-unparsed', feature: feature,
          raw: text, thresholds: [],
          reason: 'width feature value could not be parsed as a ' +
            'length; no threshold is claimed' };
      }
      if (NON_WIDTH_FEATURES[feature]) {
        return { kind: 'non-width', feature: feature,
          condition_value: rawVal, raw: text, thresholds: [] };
      }
      return { kind: 'unknown', feature: feature,
        condition_value: rawVal, raw: text, thresholds: [],
        reason: 'unrecognised media feature; recorded as a ' +
          'condition, never as a width threshold' };
    }
    return { kind: 'unknown', feature: null, raw: text,
      thresholds: [],
      reason: 'media condition could not be parsed; recorded ' +
        'verbatim (redacted), no threshold claimed' };
  }

  function parseMediaQuery(queryText, opts) {
    opts = opts || {};
    var rootFontSizePx = opts.rootFontSizePx !== undefined
      ? opts.rootFontSizePx : opts.root_font_size_px;
    var basis = opts.rootFontSizeBasis || opts.root_font_size_basis;
    var safeQuery = redactQueryText(queryText || '');
    var alternatives = splitTopLevel(safeQuery, ',').map(
      function (part, alternativeIndex) {
        var text = part.trim();
        var logic = null;
        var mediaType = null;
        var rest = text;
        var logicMatch = rest.match(/^(only|not)\b\s*/i);
        if (logicMatch) {
          logic = logicMatch[1].toLowerCase();
          rest = rest.slice(logicMatch[0].length);
        }
        var typeMatch = rest.match(
          /^(all|screen|print|speech)\b\s*/i);
        if (typeMatch) {
          mediaType = typeMatch[1].toLowerCase();
          rest = rest.slice(typeMatch[0].length);
        }
        var conditions = [];
        var conditionRe = /\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g;
        var match;
        while ((match = conditionRe.exec(rest)) !== null) {
          conditions.push(parseMediaCondition(match[1],
            rootFontSizePx, basis));
        }
        var connectors = [];
        var outside = rest.replace(conditionRe, ' ');
        outside.split(/\s+/).forEach(function (word) {
          if (/^(and|or)$/i.test(word)) {
            connectors.push(word.toLowerCase());
          }
        });
        var thresholds = [];
        conditions.forEach(function (condition) {
          condition.thresholds.forEach(function (t) {
            thresholds.push(Object.assign({}, t, {
              alternative_index: alternativeIndex,
              media_type: mediaType || 'all',
              logic: logic
            }));
          });
        });
        return {
          alternative_index: alternativeIndex,
          logic: logic,
          media_type: mediaType || 'all',
          connectors: connectors,
          conditions: conditions.map(function (c) {
            return {
              kind: c.kind, feature: c.feature,
              condition_value: c.condition_value || null,
              raw: c.raw, reason: c.reason || null
            };
          }),
          width_thresholds: thresholds,
          non_width_conditions: conditions.filter(function (c) {
            return c.kind === 'non-width' || c.kind === 'unknown';
          }).map(function (c) {
            return { feature: c.feature,
              condition_value: c.condition_value || null,
              kind: c.kind };
          })
        };
      });
    var allThresholds = [];
    alternatives.forEach(function (alt) {
      alt.width_thresholds.forEach(function (t) {
        allThresholds.push(t);
      });
    });
    var unparsed = alternatives.some(function (alt) {
      return alt.conditions.some(function (c) {
        return c.kind === 'width-unparsed' || c.kind === 'unknown';
      });
    });
    return {
      query_text: safeQuery,
      alternatives: alternatives,
      width_thresholds: allThresholds,
      parse_status: safeQuery === '[redacted-query]'
        ? 'redacted'
        : (unparsed ? 'partial' : 'parsed'),
      evidence: 'Source',
      confidence_level: unparsed ? 'Low' : 'Medium'
    };
  }

  /* G4 hifi evidence collection: per-rule media_queries texts tied
   * to the components they matched. */
  function collectHifiMediaEvidence(blueprint) {
    var found = [];
    recordsOf(blueprint || {}).forEach(function (record) {
      (function walk(comp) {
        if (!comp) return;
        var rules = (comp.hifi && comp.hifi.matched_rules) || [];
        rules.forEach(function (rule) {
          (rule.media_queries || []).forEach(function (query) {
            if (!query) return;
            found.push({
              query_text: query,
              selector: rule.matched_selectors &&
                  rule.matched_selectors.length === 1
                ? rule.matched_selectors[0] : rule.selector,
              component_id: comp.id || null,
              section_id: record.id || null
            });
          });
        });
        (comp.children || []).forEach(walk);
      })(record.root);
    });
    var hifiStatus = blueprint && blueprint.hifi_capture
      ? (blueprint.hifi_capture.status || 'captured') : 'not-run';
    return { status: hifiStatus, entries: found };
  }

  /* G3 deduplication and ranking. Identical thresholds collapse
   * into one authored record with rule counts and redacted example
   * selectors; print-only queries are labelled and ranked last so
   * a stray print query is never presented like a layout
   * breakpoint. Ranking is re-scored after confirmation (H2). */
  function buildAuthoredBreakpoints(extraction, blueprint, opts) {
    opts = opts || {};
    var rootFontSizePx = extraction &&
        extraction.root_font_size_px !== undefined
      ? extraction.root_font_size_px : null;
    var basis = extraction && extraction.root_font_size_basis;
    var byKey = {};
    var conditionalRecords = [];
    function addQuery(queryText, sourceInfo) {
      var parsed = parseMediaQuery(queryText, {
        rootFontSizePx: rootFontSizePx, rootFontSizeBasis: basis
      });
      parsed.alternatives.forEach(function (alt) {
        alt.non_width_conditions.forEach(function (condition) {
          conditionalRecords.push({
            kind: 'media-condition',
            query_text: parsed.query_text,
            media_type: alt.media_type,
            feature: condition.feature,
            condition_value: condition.condition_value,
            evidence: 'Source', confidence_level: 'Medium',
            note: 'Non-width media condition; recorded as a ' +
              'condition, never as a width breakpoint.'
          });
        });
      });
      if (!parsed.width_thresholds.length) return;
      parsed.width_thresholds.forEach(function (t) {
        if (t.value_px === null) {
          conditionalRecords.push({
            kind: 'width-unconvertible',
            query_text: parsed.query_text,
            media_type: t.media_type,
            feature: t.feature,
            raw_value: t.raw_value,
            evidence: 'Source', confidence_level: 'Low',
            note: 'Authored width feature in a unit that cannot ' +
              'be converted to an exact pixel threshold; no ' +
              'exact value is claimed.'
          });
          return;
        }
        var mediaClass = t.media_type === 'print'
          ? 'print' : 'screen-applicable';
        var key = [t.direction, t.value_px, t.exclusive ? 'x' : 'i',
          t.exact ? 'exact' : '', mediaClass].join('|');
        var record = byKey[key];
        if (!record) {
          record = byKey[key] = {
            id: null,
            query_text: parsed.query_text,
            query_texts: [],
            feature: t.feature,
            direction: t.direction,
            value_px: t.value_px,
            unit: t.unit,
            raw_value: t.raw_value,
            exclusive: !!t.exclusive,
            exact: !!t.exact,
            media_type: t.media_type,
            media_types: [t.media_type],
            print_only: t.media_type === 'print',
            logic: t.logic || null,
            rule_count: 0,
            occurrence_count: 0,
            example_selectors: [],
            stylesheet_origin_classes: [],
            sources: [],
            component_refs: [],
            nested_in: [],
            conversion: t.conversion || null,
            confirmation_status: 'authored-unverified',
            confirming_bound: null,
            observed_change_refs: [],
            evidence: 'Source',
            confidence_level: t.conversion &&
                /assumed 16px/.test(t.conversion.basis || '')
              ? 'Low' : 'Medium',
            viewport_width: extraction &&
                extraction.viewport_width !== undefined
              ? extraction.viewport_width : null,
            state: 'top-of-page'
          };
        }
        if (record.query_texts.indexOf(parsed.query_text) === -1 &&
            record.query_texts.length < 5) {
          record.query_texts.push(parsed.query_text);
        }
        if (record.media_types.indexOf(t.media_type) === -1) {
          record.media_types.push(t.media_type);
        }
        if (!record.print_only) {
          record.media_type = record.media_types.indexOf('all') !== -1
            ? 'all' : 'screen';
        }
        record.rule_count += sourceInfo.rule_count || 0;
        record.occurrence_count++;
        (sourceInfo.example_selectors || []).forEach(function (sel) {
          var safe = redactSelectorText(sel);
          if (safe && record.example_selectors.indexOf(safe) === -1 &&
              record.example_selectors.length <
                MEASURE_CAPS.example_selectors_per_breakpoint) {
            record.example_selectors.push(safe);
          }
        });
        if (sourceInfo.origin_class &&
            record.stylesheet_origin_classes.indexOf(
              sourceInfo.origin_class) === -1) {
          record.stylesheet_origin_classes.push(
            sourceInfo.origin_class);
        }
        if (record.sources.indexOf(sourceInfo.source) === -1) {
          record.sources.push(sourceInfo.source);
        }
        (sourceInfo.nested_in || []).forEach(function (nested) {
          if (record.nested_in.indexOf(nested) === -1) {
            record.nested_in.push(nested);
          }
        });
        if (sourceInfo.component_id &&
            record.component_refs.length <
              MEASURE_CAPS.component_refs_per_breakpoint &&
            !record.component_refs.some(function (ref) {
              return ref.component_id === sourceInfo.component_id;
            })) {
          record.component_refs.push({
            component_id: sourceInfo.component_id,
            section_id: sourceInfo.section_id || null
          });
        }
      });
    }
    if (extraction && Array.isArray(extraction.media_rules)) {
      extraction.media_rules.forEach(function (rule) {
        addQuery(rule.query_text, {
          source: 'stylesheet-extraction',
          rule_count: rule.rule_count || 0,
          example_selectors: rule.example_selectors || [],
          origin_class: rule.stylesheet_origin_class,
          nested_in: rule.nested_in || []
        });
      });
    }
    var hifi = collectHifiMediaEvidence(blueprint);
    hifi.entries.forEach(function (entry) {
      addQuery(entry.query_text, {
        source: 'hifi-matched-rules',
        rule_count: 1,
        example_selectors: entry.selector ? [entry.selector] : [],
        component_id: entry.component_id,
        section_id: entry.section_id
      });
    });
    /* Container/supports conditionals stay their own kind (G2). */
    if (extraction && Array.isArray(extraction.conditional_rules)) {
      extraction.conditional_rules.forEach(function (rule) {
        var parsed = parseMediaQuery(
          '(' + String(rule.condition_text || '').replace(
            /^\(|\)$/g, '') + ')',
          { rootFontSizePx: rootFontSizePx,
            rootFontSizeBasis: basis });
        conditionalRecords.push({
          kind: rule.kind,
          condition_text: redactQueryText(rule.condition_text || ''),
          container_name: rule.container_name || null,
          rule_count: rule.rule_count || 0,
          stylesheet_origin_class:
            rule.stylesheet_origin_class || null,
          parsed_width_features: parsed.width_thresholds.map(
            function (t) {
              return { feature: t.feature, direction: t.direction,
                value_px: t.value_px,
                scope: rule.kind === 'container'
                  ? 'container-width' : 'feature-condition' };
            }),
          evidence: 'Source', confidence_level: 'Medium',
          note: rule.note || (rule.kind === 'container'
            ? 'Container query: conditional on a container, not ' +
              'a viewport media query.'
            : 'Supports rule: feature condition, not a viewport ' +
              'media query.')
        });
      });
    }
    var records = Object.keys(byKey).map(function (k) {
      return byKey[k];
    });
    rankAuthoredBreakpoints(records);
    records.forEach(function (record, index) {
      record.id = 'ab-' + (index + 1);
    });
    return {
      authored_breakpoints: records,
      conditional_records: conditionalRecords,
      hifi: { status: hifi.status,
        media_query_entries: hifi.entries.length }
    };
  }

  function rankAuthoredBreakpoints(records) {
    records.forEach(function (record) {
      var score = record.rule_count * 2 + record.occurrence_count +
        record.component_refs.length * 3;
      if (record.confirmation_status === 'confirmed') score += 100;
      if (record.print_only) score -= 1000;
      record.ranking = {
        score: score,
        basis: 'rule count, occurrence count and matched ' +
          'component references' +
          (record.confirmation_status === 'confirmed'
            ? ', confirmed by observed behaviour either side'
            : '') +
          (record.print_only
            ? '; print-only queries rank last and are never ' +
              'presented as layout breakpoints' : ''),
        evidence: 'Inferred', confidence_level: 'Low'
      };
    });
    records.sort(function (a, b) {
      return b.ranking.score - a.ranking.score ||
        a.value_px - b.value_px;
    });
    records.forEach(function (record, index) {
      record.rank = index + 1;
    });
    return records;
  }

  /* H dependency, reusable by Group I: basic observed-change
   * detection over per-width data. Adjacent tested widths are
   * compared (narrowing direction); unchanged properties and
   * sub-tolerance noise emit nothing; continuous width/height
   * scaling emits nothing (it is not a layout change); a property
   * changing at three or more consecutive intervals is marked a
   * fluid-scaling candidate so Group I can classify it as fluid
   * rather than a stack of breakpoints, and so it never clusters
   * into an inferred threshold here. */
  var CHANGE_PROPERTIES = [
    { property: 'display', kind: 'visibility', from: 'measure' },
    { property: 'visibility_state', kind: 'visibility',
      from: 'measure' },
    { property: 'flex_direction', kind: 'container',
      from: 'measure' },
    { property: 'flex_wrap', kind: 'container', from: 'measure' },
    { property: 'column_count', kind: 'container',
      from: 'container_layout', derived: true },
    { property: 'row_count', kind: 'container',
      from: 'container_layout', derived: true },
    { property: 'order_changed', kind: 'container',
      from: 'container_layout', derived: true },
    { property: 'stacking_order', kind: 'container',
      from: 'container_layout', derived: true },
    { property: 'child_width_pattern', kind: 'container',
      from: 'container_layout', derived: true },
    { property: 'grid_track_count', kind: 'container',
      from: 'derived-grid', derived: true },
    { property: 'justify_content', kind: 'container',
      from: 'measure' },
    { property: 'align_items', kind: 'container', from: 'measure' },
    { property: 'gap', kind: 'spacing', from: 'measure',
      numeric: true },
    { property: 'row_gap', kind: 'spacing', from: 'measure',
      numeric: true },
    { property: 'column_gap', kind: 'spacing', from: 'measure',
      numeric: true },
    { property: 'padding_top', kind: 'spacing', from: 'measure',
      numeric: true },
    { property: 'padding_bottom', kind: 'spacing', from: 'measure',
      numeric: true },
    { property: 'padding_left', kind: 'spacing', from: 'measure',
      numeric: true },
    { property: 'padding_right', kind: 'spacing', from: 'measure',
      numeric: true },
    { property: 'margin_top', kind: 'spacing', from: 'measure',
      numeric: true },
    { property: 'margin_bottom', kind: 'spacing', from: 'measure',
      numeric: true },
    { property: 'font_size', kind: 'typography', from: 'measure',
      numeric: true, tolerance: 'font_px' },
    { property: 'line_height', kind: 'typography', from: 'measure',
      numeric: true },
    { property: 'letter_spacing', kind: 'typography',
      from: 'measure', numeric: true },
    { property: 'text_align', kind: 'typography', from: 'measure' },
    { property: 'line_count', kind: 'typography',
      from: 'text_metrics', derived: true },
    { property: 'truncation_detected', kind: 'typography',
      from: 'derived-truncation', derived: true },
    { property: 'position', kind: 'position', from: 'measure' },
    { property: 'top', kind: 'position', from: 'measure',
      numeric: true },
    { property: 'overflow_x', kind: 'overflow', from: 'measure' },
    { property: 'overflow_y', kind: 'overflow', from: 'measure' },
    { property: 'order', kind: 'container', from: 'measure' },
    { property: 'border_top_left_radius', kind: 'spacing',
      from: 'measure', numeric: true },
    { property: 'background_size', kind: 'image', from: 'measure' },
    { property: 'background_position', kind: 'image',
      from: 'measure' },
    { property: 'object_fit', kind: 'image', from: 'measure' },
    { property: 'current_src_class', kind: 'image',
      from: 'media_measure' },
    { property: 'candidate_descriptor', kind: 'image',
      from: 'media_measure' },
    { property: 'aspect_ratio', kind: 'image',
      from: 'media_measure', numeric: true,
      tolerance: 'aspect_ratio' },
    { property: 'width_pattern', kind: 'button-form',
      from: 'derived-width-pattern', derived: true }
  ];

  function gridTrackCount(template) {
    if (!template || template === 'none') return 0;
    var depth = 0;
    var count = 0;
    var inToken = false;
    for (var i = 0; i < template.length; i++) {
      var ch = template[i];
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (/\s/.test(ch) && depth === 0) {
        if (inToken) { count++; inToken = false; }
      } else inToken = true;
    }
    if (inToken) count++;
    return count;
  }

  function changeValueOf(entry, spec) {
    if (!entry) return undefined;
    if (spec.from === 'measure') {
      return entry.measure ? entry.measure[spec.property] : undefined;
    }
    if (spec.from === 'container_layout') {
      var layout = entry.container_layout ||
        deriveContainerLayout(entry);
      return layout[spec.property];
    }
    if (spec.from === 'text_metrics') {
      return entry.text_metrics
        ? entry.text_metrics[spec.property] : undefined;
    }
    if (spec.from === 'media_measure') {
      return entry.media_measure
        ? entry.media_measure[spec.property] : undefined;
    }
    if (spec.from === 'derived-grid') {
      return entry.measure
        ? gridTrackCount(entry.measure.grid_template_columns)
        : undefined;
    }
    if (spec.from === 'derived-truncation') {
      return entry.text_metrics && entry.text_metrics.truncation
        ? entry.text_metrics.truncation.detected : undefined;
    }
    if (spec.from === 'derived-width-pattern') {
      if (typeof entry.width_ratio !== 'number') return undefined;
      return entry.width_ratio >= 0.98 ? 'full-width' : 'partial-width';
    }
    return undefined;
  }

  function parseNumericValue(input) {
    if (typeof input === 'number') return input;
    if (typeof input !== 'string') return null;
    var match = input.trim().match(/^(-?\d+(?:\.\d+)?)(px)?$/);
    return match ? parseFloat(match[1]) : null;
  }

  function valuesDiffer(before, after, spec) {
    if (before === undefined || after === undefined) return false;
    if (before === null || after === null) return before !== after;
    if (Array.isArray(before) || Array.isArray(after)) {
      return JSON.stringify(before) !== JSON.stringify(after);
    }
    if (spec.numeric) {
      var a = parseNumericValue(before);
      var b = parseNumericValue(after);
      if (a !== null && b !== null) {
        var tolerance = CHANGE_TOLERANCE[spec.tolerance || 'px'];
        return Math.abs(a - b) > tolerance;
      }
    }
    return String(before) !== String(after);
  }

  function entryIsVisible(entry) {
    return entry && entry.present !== false &&
      (entry.visibility_state === undefined ||
        entry.visibility_state === 'visible');
  }

  /* input: { widths (all measured, ladder plus probes),
   *   componentsByWidth (matched entries), rootsByWidth,
   *   pageGeometryByWidth, rootIdentity (optional per-root held
   *   widths so no change crosses a root identity boundary) } */
  function detectObservedChanges(input) {
    input = input || {};
    var widths = (input.widths || []).slice().sort(function (a, b) {
      return b - a;
    });
    var changes = [];
    function emit(record) {
      record.id = 'chg-' + (changes.length + 1);
      record.direction = 'narrowing';
      record.threshold_status = 'bounded';
      record.state = 'top-of-page';
      record.screenshot_refs = [];
      record.fluid_candidate = false;
      changes.push(record);
    }
    function compareSeries(seriesKey, meta, entriesByWidth) {
      for (var i = 1; i < widths.length; i++) {
        var beforeWidth = widths[i - 1];
        var afterWidth = widths[i];
        var before = entriesByWidth[beforeWidth];
        var after = entriesByWidth[afterWidth];
        if (!before || !after) continue;
        if (meta.root_index !== null && meta.root_index !== undefined &&
            input.rootIdentity) {
          var identity = input.rootIdentity[meta.root_index];
          if (identity &&
              (identity.held_widths.indexOf(beforeWidth) === -1 ||
                identity.held_widths.indexOf(afterWidth) === -1)) {
            continue;
          }
        }
        var bothVisible = entryIsVisible(before) &&
          entryIsVisible(after);
        CHANGE_PROPERTIES.forEach(function (spec) {
          if (!bothVisible && spec.kind !== 'visibility') return;
          var fromValue = changeValueOf(before, spec);
          var toValue = changeValueOf(after, spec);
          if (!valuesDiffer(fromValue, toValue, spec)) return;
          emit({
            kind: spec.kind,
            property: spec.property,
            from_value: fromValue === undefined ? null : fromValue,
            to_value: toValue === undefined ? null : toValue,
            last_width_before: beforeWidth,
            first_width_after: afterWidth,
            section_id: meta.section_id || null,
            component_id: meta.component_id || null,
            key_id: meta.key_id || null,
            root_index: meta.root_index !== undefined
              ? meta.root_index : null,
            selector_evidence: meta.selector_evidence || null,
            evidence: spec.derived ? 'Inferred' : 'Measured',
            confidence_level: 'Medium',
            basis: spec.derived
              ? 'derived from measured per-width values (see ' +
                'container_layout / text_metrics basis)'
              : 'measured at both tested widths bounding the ' +
                'change; the bounded range is the claim, never ' +
                'an exact breakpoint'
          });
        });
      }
    }
    /* Key components. */
    var componentSeries = {};
    widths.forEach(function (width) {
      ((input.componentsByWidth || {})[width] || [])
        .forEach(function (entry) {
          if (!entry.key_id) return;
          if (!componentSeries[entry.key_id]) {
            componentSeries[entry.key_id] = { meta: entry, byWidth: {} };
          }
          componentSeries[entry.key_id].byWidth[width] = entry;
        });
    });
    Object.keys(componentSeries).forEach(function (key) {
      var series = componentSeries[key];
      compareSeries(key, {
        key_id: key,
        component_id: series.meta.component_id,
        section_id: series.meta.section_id,
        root_index: series.meta.root_index,
        selector_evidence: series.meta.selector_evidence ||
          series.meta.expected_selector_evidence
      }, series.byWidth);
    });
    /* Roots (skipped when the root is also a selected component
     * with the same measurements, to avoid double records). */
    var rootKeysCovered = {};
    Object.keys(componentSeries).forEach(function (key) {
      var meta = componentSeries[key].meta;
      if (meta.is_root && meta.root_index !== null &&
          meta.root_index !== undefined) {
        rootKeysCovered[meta.root_index] = true;
      }
    });
    var rootSeries = {};
    widths.forEach(function (width) {
      ((input.rootsByWidth || {})[width] || []).forEach(
        function (entry) {
          if (rootKeysCovered[entry.index]) return;
          if (!rootSeries[entry.index]) {
            rootSeries[entry.index] = { meta: entry, byWidth: {} };
          }
          var copy = Object.assign({}, entry, {
            present: true,
            visibility_state: entry.visibility_state ||
              (entry.measure && entry.measure.visibility_state) ||
              'visible'
          });
          rootSeries[entry.index].byWidth[width] = copy;
        });
    });
    Object.keys(rootSeries).forEach(function (index) {
      var series = rootSeries[index];
      compareSeries('root-' + index, {
        key_id: null, component_id: null, section_id: null,
        root_index: Number(index),
        selector_evidence: series.meta.selector_evidence
      }, series.byWidth);
    });
    /* Page geometry (F5 observed behaviour). */
    var geometrySpecs = [
      { property: 'horizontal_overflow_present', kind: 'overflow',
        read: function (g) {
          return g.horizontal_overflow
            ? g.horizontal_overflow.present : undefined;
        } },
      { property: 'horizontal_overflow_amount_px', kind: 'overflow',
        numeric: true, read: function (g) {
          return g.horizontal_overflow
            ? g.horizontal_overflow.amount_px : undefined;
        } },
      { property: 'header_height', kind: 'header', numeric: true,
        read: function (g) { return g.header_height; } },
      { property: 'sticky_fixed_count', kind: 'position',
        read: function (g) {
          return g.sticky_fixed ? g.sticky_fixed.length : undefined;
        } }
    ];
    for (var gi = 1; gi < widths.length; gi++) {
      var gBefore = (input.pageGeometryByWidth || {})[widths[gi - 1]];
      var gAfter = (input.pageGeometryByWidth || {})[widths[gi]];
      if (!gBefore || !gAfter) continue;
      geometrySpecs.forEach(function (spec) {
        var fromValue = spec.read(gBefore);
        var toValue = spec.read(gAfter);
        if (!valuesDiffer(fromValue, toValue, spec)) return;
        emit({
          kind: spec.kind,
          property: spec.property,
          from_value: fromValue === undefined ? null : fromValue,
          to_value: toValue === undefined ? null : toValue,
          last_width_before: widths[gi - 1],
          first_width_after: widths[gi],
          section_id: null, component_id: null, key_id: null,
          root_index: null, selector_evidence: null,
          evidence: 'Measured', confidence_level: 'Medium',
          basis: 'page geometry measured at both tested widths ' +
            'bounding the change'
        });
      });
    }
    /* Fluid-candidate marking: same component+property changing
     * at three or more consecutive intervals. */
    var groups = {};
    changes.forEach(function (change) {
      var key = (change.key_id || ('root-' + change.root_index)) +
        '|' + change.property;
      if (!groups[key]) groups[key] = [];
      groups[key].push(change);
    });
    Object.keys(groups).forEach(function (key) {
      var list = groups[key].sort(function (a, b) {
        return b.last_width_before - a.last_width_before;
      });
      var run = [list[0]];
      function flush() {
        if (run.length >= 3) {
          run.forEach(function (change) {
            change.fluid_candidate = true;
            change.classification_hint =
              'fluid-scaling-candidate';
            change.basis += '; value changes at three or more ' +
              'consecutive tested intervals, suggesting fluid ' +
              'scaling (vw/clamp) rather than stepped ' +
              'breakpoints (Group I classifies finally)';
          });
        }
      }
      for (var i = 1; i < list.length; i++) {
        if (list[i].last_width_before ===
            run[run.length - 1].first_width_after) {
          run.push(list[i]);
        } else {
          flush();
          run = [list[i]];
        }
      }
      flush();
    });
    return changes;
  }

  /* H1: bounded change ranges grouped from change records. The
   * range is the claim; no exact threshold is derived. */
  function computeChangeRanges(changes) {
    var byBound = {};
    (changes || []).forEach(function (change) {
      if (change.fluid_candidate) return;
      var key = change.last_width_before + '>' +
        change.first_width_after;
      if (!byBound[key]) {
        byBound[key] = {
          last_width_before: change.last_width_before,
          first_width_after: change.first_width_after,
          direction: 'narrowing',
          change_refs: [],
          kinds: [],
          properties: [],
          evidence: 'Measured',
          confidence_level: 'Medium',
          threshold_status: 'bounded'
        };
      }
      byBound[key].change_refs.push(change.id);
      if (byBound[key].kinds.indexOf(change.kind) === -1) {
        byBound[key].kinds.push(change.kind);
      }
      if (byBound[key].properties.indexOf(change.property) === -1) {
        byBound[key].properties.push(change.property);
      }
    });
    return Object.keys(byBound).map(function (k) {
      return byBound[k];
    }).sort(function (a, b) {
      return b.last_width_before - a.last_width_before;
    });
  }

  function authoredAppliesAt(record, width) {
    if (record.exact) return width === record.value_px;
    if (record.direction === 'max-width') {
      return record.exclusive
        ? width < record.value_px : width <= record.value_px;
    }
    if (record.direction === 'min-width') {
      return record.exclusive
        ? width > record.value_px : width >= record.value_px;
    }
    return false;
  }

  /* H2/H4/H5: confirm authored thresholds against observed
   * behaviour either side, bound unmatched ranges, infer only
   * where extraction was incomplete and changes cluster, and
   * assemble the breakpoint summary with all four classes
   * explicit. Exact values exist only on confirmed authored
   * thresholds (Source); bounded/inferred carry exact_value null. */
  function buildThresholds(authored, changes, context) {
    context = context || {};
    var ranges = computeChangeRanges(changes);
    var thresholds = [];
    var confirmed = [];
    var unverified = [];
    var layoutAuthored = (authored || []).filter(function (record) {
      return !record.print_only;
    });
    layoutAuthored.forEach(function (record) {
      var confirming = ranges.filter(function (range) {
        return authoredAppliesAt(record, range.last_width_before) !==
          authoredAppliesAt(record, range.first_width_after);
      }).sort(function (a, b) {
        return (a.last_width_before - a.first_width_after) -
          (b.last_width_before - b.first_width_after);
      });
      if (!confirming.length) {
        record.confirmation_status = 'authored-unverified';
        record.confirming_bound = null;
        unverified.push(record);
        return;
      }
      var bound = confirming[0];
      var sharedWith = layoutAuthored.filter(function (other) {
        return other !== record &&
          authoredAppliesAt(other, bound.last_width_before) !==
            authoredAppliesAt(other, bound.first_width_after);
      }).map(function (other) { return other.id; });
      var probeBound = (context.probeWidths || []).indexOf(
          bound.last_width_before) !== -1 ||
        (context.probeWidths || []).indexOf(
          bound.first_width_after) !== -1;
      record.confirmation_status = 'confirmed';
      record.confirming_bound = {
        last_width_before: bound.last_width_before,
        first_width_after: bound.first_width_after
      };
      record.observed_change_refs = bound.change_refs.slice();
      record.shared_bound_with = sharedWith;
      record.confidence_level = sharedWith.length && !probeBound
        ? 'Medium' : 'High';
      confirmed.push(record);
      thresholds.push({
        id: 'thr-' + (thresholds.length + 1),
        status: 'confirmed',
        exact_value: record.value_px,
        direction: record.direction,
        exclusive: !!record.exclusive,
        media_type: record.media_type,
        authored_ref: record.id,
        range: {
          last_width_before: bound.last_width_before,
          first_width_after: bound.first_width_after
        },
        observed_change_refs: bound.change_refs.slice(),
        shared_bound_with: sharedWith,
        evidence: 'Source',
        behaviour_evidence: 'Measured',
        confidence_level: record.confidence_level,
        viewport_width: bound.first_width_after,
        state: 'top-of-page',
        reason: 'Authored threshold read from source CSS ' +
          '(Source) and observed layout behaviour differs on ' +
          'the two sides of it in tested data (Measured)' +
          (probeBound
            ? ', including a refinement probe either side' : '') +
          (sharedWith.length
            ? '; the confirming bound is shared with other ' +
              'authored thresholds, so confidence is not High ' +
              'on ladder evidence alone' : '') + '.'
      });
    });
    (authored || []).filter(function (r) { return r.print_only; })
      .forEach(function (record) {
        record.confirmation_status = 'authored-unverified';
        unverified.push(record);
      });
    var unmatchedRanges = ranges.filter(function (range) {
      return !layoutAuthored.some(function (record) {
        return authoredAppliesAt(record, range.last_width_before) !==
          authoredAppliesAt(record, range.first_width_after);
      });
    });
    var extractionIncomplete = !!context.extractionIncomplete;
    unmatchedRanges.forEach(function (range) {
      var cluster = range.change_refs.length;
      if (extractionIncomplete && cluster >= 2) {
        thresholds.push({
          id: 'thr-' + (thresholds.length + 1),
          status: 'inferred',
          exact_value: null,
          range: {
            last_width_before: range.last_width_before,
            first_width_after: range.first_width_after
          },
          observed_change_refs: range.change_refs.slice(),
          derivation: cluster + ' layout changes cluster between ' +
            'tested widths ' + range.last_width_before + 'px and ' +
            range.first_width_after + 'px and authored extraction ' +
            'was incomplete (' +
            (context.inaccessibleStylesheets || 0) +
            ' inaccessible stylesheet(s)), so an authored ' +
            'threshold inside this bounded range is inferred. ' +
            'The exact value is Not Detected and is never ' +
            'written into an authored field.',
          evidence: 'Inferred',
          confidence_level: 'Low',
          viewport_width: range.first_width_after,
          state: 'top-of-page',
          reason: 'Inferred bounded threshold; see derivation.'
        });
      } else {
        thresholds.push({
          id: 'thr-' + (thresholds.length + 1),
          status: 'bounded',
          exact_value: null,
          range: {
            last_width_before: range.last_width_before,
            first_width_after: range.first_width_after
          },
          observed_change_refs: range.change_refs.slice(),
          derivation: null,
          evidence: 'Measured',
          confidence_level: 'Medium',
          viewport_width: range.first_width_after,
          state: 'top-of-page',
          reason: 'Observed layout change bounded by tested ' +
            'widths ' + range.last_width_before + 'px (before) ' +
            'and ' + range.first_width_after + 'px (after); no ' +
            'accessible authored threshold explains it, and no ' +
            'exact breakpoint is derived from samples alone.'
        });
      }
    });
    rankAuthoredBreakpoints(authored || []);
    var inferred = thresholds.filter(function (t) {
      return t.status === 'inferred';
    });
    var summary = {
      status: 'captured',
      evidence: 'Measured',
      confidence_level: extractionIncomplete ? 'Low' : 'Medium',
      authored_confirmed: confirmed.map(function (r) {
        return {
          authored_ref: r.id, value_px: r.value_px,
          direction: r.direction, media_type: r.media_type,
          evidence: 'Source',
          behaviour_evidence: 'Measured',
          confidence_level: r.confidence_level,
          confirming_bound: r.confirming_bound
        };
      }),
      authored_unverified: unverified.map(function (r) {
        return {
          authored_ref: r.id, value_px: r.value_px,
          direction: r.direction, media_type: r.media_type,
          print_only: !!r.print_only,
          evidence: 'Source',
          confidence_level: r.confidence_level,
          reason: r.print_only
            ? 'Print-only authored query; not a layout ' +
              'breakpoint and never confirmed by screen widths.'
            : 'Authored threshold read from source CSS, but no ' +
              'observed layout change straddles it in tested ' +
              'data; reported authored-but-unverified, not deleted.'
        };
      }),
      observed_ranges_without_authored_match: unmatchedRanges.map(
        function (range) {
          return {
            last_width_before: range.last_width_before,
            first_width_after: range.first_width_after,
            direction: 'narrowing',
            change_refs: range.change_refs.slice(),
            kinds: range.kinds.slice(),
            evidence: 'Measured', confidence_level: 'Medium',
            threshold_status: 'bounded'
          };
        }),
      inferred_thresholds: inferred.map(function (t) {
        return {
          threshold_ref: t.id,
          range: clone(t.range),
          derivation: t.derivation,
          evidence: 'Inferred', confidence_level: 'Low'
        };
      }),
      not_detected_scope: {
        reason: context.notDetectedReason ||
          'Scope limits are listed here; empty classes above ' +
          'are explicit, not absent.',
        inaccessible_stylesheets:
          context.inaccessibleStylesheets !== undefined
            ? context.inaccessibleStylesheets : null,
        extraction_status: context.extractionStatus || null,
        widths_not_tested: context.widthsNotTested || [],
        states_not_captured: [
          'open dropdown/menu/accordion/tab/modal states not ' +
          'auto-captured or user-opened yet'],
        width_screenshots: 'Not Detected until Group L'
      },
      counts: {
        authored_confirmed: confirmed.length,
        authored_unverified: unverified.length,
        observed_ranges_without_authored_match:
          unmatchedRanges.length,
        inferred_thresholds: inferred.length
      }
    };
    return {
      thresholds: thresholds,
      breakpoint_summary: summary,
      change_ranges: ranges,
      unmatched_ranges: unmatchedRanges
    };
  }

  /* H3 probe planning (owner decision D2): widths immediately
   * either side of authored thresholds, authored first by rank,
   * strict cap. Already-tested and out-of-range widths are
   * recorded, never silently dropped. */
  function probeWidthsForAuthored(record) {
    var t = Math.round(record.value_px);
    if (record.exact) return [t + 1, t, t - 1];
    if (record.direction === 'max-width') {
      return record.exclusive ? [t, t - 1] : [t + 1, t];
    }
    return record.exclusive ? [t + 1, t] : [t, t - 1];
  }

  function planRefinementProbes(authored, ladderWidths, opts) {
    opts = opts || {};
    var cap = typeof opts.cap === 'number'
      ? Math.max(0, Math.min(Math.floor(opts.cap), PROBE_CAP))
      : PROBE_CAP;
    var ladder = ladderWidths || [];
    var probes = [];
    var byWidth = {};
    var skipped = [];
    var alreadyTested = [];
    var ranked = (authored || []).filter(function (r) {
      return !r.print_only;
    }).slice().sort(function (a, b) {
      return (a.rank || 999) - (b.rank || 999);
    });
    ranked.forEach(function (record) {
      probeWidthsForAuthored(record).forEach(function (width) {
        if (ladder.indexOf(width) !== -1) {
          alreadyTested.push({
            width: width, authored_ref: record.id,
            threshold_value: record.value_px,
            reason: 'already a ladder test width'
          });
          return;
        }
        if (width < LADDER_LIMITS.min_width ||
            width > LADDER_LIMITS.max_width) {
          skipped.push({
            width: width, authored_ref: record.id,
            threshold_value: record.value_px,
            reason: 'outside the supported test-width range ' +
              LADDER_LIMITS.min_width + '-' +
              LADDER_LIMITS.max_width + 'px'
          });
          return;
        }
        if (byWidth[width]) {
          if (byWidth[width].authored_refs.indexOf(record.id) === -1) {
            byWidth[width].authored_refs.push(record.id);
          }
          return;
        }
        if (probes.length >= cap) {
          skipped.push({
            width: width, authored_ref: record.id,
            threshold_value: record.value_px,
            reason: 'refinement probe cap of ' + cap +
              ' reached (authored thresholds first, by rank)'
          });
          return;
        }
        var probe = {
          width: width,
          kind: 'refinement-probe',
          purpose: 'authored-threshold',
          authored_refs: [record.id],
          threshold_value: record.value_px,
          direction: record.direction,
          evidence: 'Inferred',
          confidence_level: 'Medium',
          note: 'Probe test width immediately either side of an ' +
            'authored threshold; a test sample, not a breakpoint.'
        };
        byWidth[width] = probe;
        probes.push(probe);
      });
    });
    return {
      cap: cap,
      probes: probes,
      skipped: skipped,
      already_tested: alreadyTested,
      authored_first: true
    };
  }

  /* Optional bisection of wide bounded ranges (opt-in via
   * bisectWideRanges), only with cap left after authored probes
   * and only for structural changes. */
  function planBisectProbes(changes, testedWidths, remainingCap) {
    var ranges = computeChangeRanges(changes).filter(function (r) {
      return r.last_width_before - r.first_width_after >
          BISECT_MIN_RANGE_PX &&
        r.kinds.some(function (kind) {
          return ['visibility', 'container', 'header', 'overflow',
            'position'].indexOf(kind) !== -1;
        });
    }).sort(function (a, b) {
      return b.change_refs.length - a.change_refs.length;
    });
    var probes = [];
    ranges.forEach(function (range) {
      if (probes.length >= remainingCap) return;
      var width = Math.round((range.last_width_before +
        range.first_width_after) / 2);
      if ((testedWidths || []).indexOf(width) !== -1) return;
      if (probes.some(function (p) { return p.width === width; })) {
        return;
      }
      probes.push({
        width: width,
        kind: 'refinement-probe',
        purpose: 'bisect-bounded-range',
        authored_refs: [],
        range: {
          last_width_before: range.last_width_before,
          first_width_after: range.first_width_after
        },
        change_refs: range.change_refs.slice(),
        evidence: 'Inferred',
        confidence_level: 'Low',
        note: 'Bisection probe inside a wide bounded change ' +
          'range, using probe cap left after authored ' +
          'thresholds; narrows the bound, never invents an ' +
          'exact breakpoint.'
      });
    });
    return probes;
  }

  /* ---------------------------------------------------------------- */
  /* Phase 2 Groups I-L: layout-change classification, header/nav    */
  /* modes and user-opened states, Elementor breakpoint mapping,     */
  /* and width/state screenshot planning and references. Owner        */
  /* decisions: D3 as reversed 2026-12-10 for menu toggles only     */
  /* (auto-menu clicks only the identified toggle; every other      */
  /* state is user-opened by hand); D4 width                        */
  /* screenshots at key widths only (viewport plus header), section */
  /* shots stay at the base width; D6 a confirmed non-aligned        */
  /* threshold gets a scoped CSS media query recommendation         */
  /* recorded here, with no CSS generated in Phase 2 (Phase 4).      */
  /* ---------------------------------------------------------------- */

  var KEY_SCREENSHOT_WIDTHS = [1440, 1024, 768, 390];

  /* K1 baseline Elementor device model. Values mirror the Knowledge
   * Pack source environment; they are baseline evidence only and are
   * labelled unverified-for-target on every record that uses them.
   * Desktop is the base; tablet and mobile are always on; laptop,
   * tablet_extra, mobile_extra and widescreen exist on a target
   * only when enabled there, which Phase 3 detects. */
  var BASELINE_DEVICE_MODES = [
    { key: 'widescreen', label: 'Widescreen', value: 2400,
      direction: 'min-width', suffix: '_widescreen',
      always_on: false, enabled_in_baseline: false },
    { key: 'desktop', label: 'Desktop', value: null,
      direction: 'base', suffix: '',
      always_on: true, enabled_in_baseline: true },
    { key: 'laptop', label: 'Laptop', value: 1366,
      direction: 'max-width', suffix: '_laptop',
      always_on: false, enabled_in_baseline: false },
    { key: 'tablet_extra', label: 'Tablet Extra', value: 1200,
      direction: 'max-width', suffix: '_tablet_extra',
      always_on: false, enabled_in_baseline: false },
    { key: 'tablet', label: 'Tablet', value: 1024,
      direction: 'max-width', suffix: '_tablet',
      always_on: true, enabled_in_baseline: true },
    { key: 'mobile_extra', label: 'Mobile Extra', value: 880,
      direction: 'max-width', suffix: '_mobile_extra',
      always_on: false, enabled_in_baseline: false },
    { key: 'mobile', label: 'Mobile', value: 767,
      direction: 'max-width', suffix: '_mobile',
      always_on: true, enabled_in_baseline: true }
  ];
  var BASELINE_ASSUMPTION = 'Baseline Elementor device model from ' +
    'the Brain Core source environment, unverified for the ' +
    'target site: desktop is the base, tablet and mobile are ' +
    'always on, and laptop, tablet_extra, mobile_extra and ' +
    'widescreen apply only if enabled on the target (Phase 3 ' +
    'detects the target). Baseline values are never presented as ' +
    'the target site confirmed settings.';

  function baselineDeviceModel(source) {
    var sourceModes = (source && source.modes) || {};
    var modes = BASELINE_DEVICE_MODES.map(function (base) {
      var fromSource = sourceModes[base.key] || {};
      var value = base.value;
      if (typeof fromSource.value === 'number') value = fromSource.value;
      if (typeof fromSource.max_width === 'number') {
        value = fromSource.max_width;
      }
      if (typeof fromSource.min_width === 'number') {
        value = fromSource.min_width;
      }
      return {
        key: base.key,
        label: fromSource.label || base.label,
        value: value,
        direction: base.direction,
        suffix: fromSource.suffix !== undefined
          ? fromSource.suffix : base.suffix,
        always_on: base.always_on,
        enabled_in_baseline: fromSource.is_enabled !== undefined
          ? !!fromSource.is_enabled
          : (fromSource.enabled !== undefined
            ? !!fromSource.enabled : base.enabled_in_baseline),
        target_enabled: base.always_on ? true : 'unverified',
        baseline_status: 'unverified-for-target',
        evidence: 'Inferred',
        confidence_level: 'Low'
      };
    });
    return {
      status: 'baseline',
      evidence: 'Inferred',
      confidence_level: 'Low',
      baseline_status: 'unverified-for-target',
      source: source
        ? 'knowledge-pack breakpoint model (source environment)'
        : 'built-in baseline mirroring the Brain Core model',
      assumption: BASELINE_ASSUMPTION,
      modes: modes
    };
  }

  function baselineMode(model, key) {
    return (model.modes || []).filter(function (m) {
      return m.key === key;
    })[0] || null;
  }

  /* Narrowest applicable baseline device mode for a measured width.
   * This assigns a tested width to a device range; it never claims
   * the width itself is a breakpoint. */
  function deviceModeForWidth(width, model) {
    model = model || baselineDeviceModel(null);
    if (typeof width !== 'number') return null;
    var wide = baselineMode(model, 'widescreen');
    if (wide && width >= wide.value) return 'widescreen';
    /* Narrowest max-width range containing the width. */
    var narrowModes = ['laptop', 'tablet_extra', 'tablet',
      'mobile_extra', 'mobile'];
    var best = null;
    narrowModes.forEach(function (key) {
      var mode = baselineMode(model, key);
      if (mode && width <= mode.value &&
          (!best || mode.value < best.value)) {
        best = mode;
      }
    });
    return best ? best.key : 'desktop';
  }

  function deviceAssignmentForWidth(width, model) {
    var mode = deviceModeForWidth(width, model);
    var record = mode ? baselineMode(model, mode) : null;
    return {
      device_mode: mode,
      assignment_basis: 'tested-width',
      test_width: width,
      baseline_status: 'unverified-for-target',
      target_enabled: record ? record.target_enabled : 'unverified',
      evidence: 'Inferred',
      confidence_level: 'Low',
      note: 'Test width ' + width + 'px falls in the baseline ' +
        (mode || 'unknown') + ' device range; the test width is a ' +
        'sample, not a breakpoint. ' + BASELINE_ASSUMPTION
    };
  }

  /* K6 inheritance-aware diff minimality. valuesByMode is ordered
   * widest to narrowest: [{mode, value}]. A value equal to the
   * effective wider value emits no override; a value that returns
   * to the desktop base at a narrower mode is a real instruction
   * and is emitted explicitly. */
  function inheritanceAwareDiffs(baseValue, valuesByMode) {
    var effective = baseValue;
    var overrides = [];
    (valuesByMode || []).forEach(function (entry) {
      if (entry.value === undefined) return;
      if (String(entry.value) === String(effective)) return;
      overrides.push({
        mode: entry.mode,
        value: entry.value,
        returns_to_base: String(entry.value) === String(baseValue),
        evidence: 'Measured',
        confidence_level: 'Medium',
        note: String(entry.value) === String(baseValue)
          ? 'Explicit override returning to the desktop base ' +
            'value; Elementor downward inheritance makes this a ' +
            'real instruction, not noise.'
          : 'Override differing from the effective wider-mode ' +
            'value under Elementor downward inheritance.'
      });
      effective = entry.value;
    });
    return overrides;
  }

  /* ---- I: classification over the basic H change records ---- */

  function descriptorIndex(selection) {
    var byKey = {};
    ((selection && selection.selection) || selection || [])
      .forEach(function (d) {
        if (d && d.key_id) byKey[d.key_id] = d;
      });
    return byKey;
  }

  function changeMeta(change, descriptors, recordsMeta) {
    var descriptor = change.key_id
      ? descriptors[change.key_id] : null;
    var recordMeta = change.root_index !== null &&
        change.root_index !== undefined && recordsMeta
      ? recordsMeta[change.root_index] : null;
    return {
      descriptor: descriptor,
      reasons: (descriptor && descriptor.selection_reasons) || [],
      type: (descriptor && descriptor.type) || change.type || null,
      section_type: (descriptor && descriptor.section_type) ||
        (recordMeta && recordMeta.section_type) || null,
      section_id: change.section_id ||
        (descriptor && descriptor.section_id) ||
        (recordMeta && recordMeta.section_id) || null
    };
  }

  function classifyChange(change, meta) {
    var property = change.property;
    var reasons = meta.reasons;
    var category;
    if (property === 'nav_mode' || property === 'header_height' ||
        property === 'header_root_height' ||
        property.indexOf('logo_') === 0 ||
        property.indexOf('nav_') === 0 ||
        property === 'header_sticky_present' ||
        (meta.section_type === 'header' &&
          (change.kind === 'visibility' ||
            reasons.indexOf('header-cta') !== -1 ||
            reasons.indexOf('nav-container') !== -1 ||
            reasons.indexOf('nav-toggle') !== -1 ||
            reasons.indexOf('hidden-nav-or-toggle-candidate') !== -1))) {
      category = 'header-nav';
    } else if (meta.section_type === 'footer' &&
        ['column_count', 'row_count', 'flex_direction', 'flex_wrap',
          'stacking_order', 'order_changed', 'child_width_pattern',
          'grid_track_count'].indexOf(property) !== -1) {
      category = 'footer-layout';
    } else if (change.kind === 'overflow' ||
        property.indexOf('horizontal_overflow') === 0) {
      category = 'visibility-overflow';
    } else if (change.kind === 'visibility' ||
        property === 'visibility' || property === 'display' ||
        property === 'visibility_state') {
      category = 'visibility-overflow';
    } else if (change.kind === 'button-form' ||
        reasons.indexOf('button') !== -1 ||
        reasons.indexOf('form-container') !== -1 ||
        reasons.indexOf('form-field-structure') !== -1 ||
        meta.type === 'button' || meta.type === 'form') {
      category = 'button-form';
    } else if (change.kind === 'image' ||
        reasons.indexOf('image') !== -1 ||
        reasons.indexOf('hero-image') !== -1) {
      category = 'image';
    } else if (property === 'text_align' ||
        property === 'justify_content' ||
        property === 'align_items') {
      category = 'alignment';
    } else if (change.kind === 'typography') {
      category = 'typography';
    } else if (change.kind === 'spacing' ||
        property === 'content_max_width' ||
        property.indexOf('gutter_') === 0) {
      category = 'spacing';
    } else if (change.kind === 'container') {
      category = 'grid-flex';
    } else if (change.kind === 'position') {
      category = 'position-sticky';
    } else if (change.kind === 'header') {
      category = 'header-nav';
    } else {
      category = change.kind || 'layout';
    }
    var classification = 'step';
    if (change.fluid_candidate) classification = 'fluid';
    else if (category === 'visibility-overflow' &&
        (property === 'visibility' || property === 'display' ||
          property === 'visibility_state')) {
      classification = 'visibility-transition';
    } else if (property === 'horizontal_overflow_present' &&
        change.from_value === false && change.to_value === true) {
      classification = 'overflow-onset';
    } else if (property === 'truncation_detected' &&
        change.from_value === false && change.to_value === true) {
      classification = 'truncation-onset';
    } else if (property === 'flex_wrap' &&
        change.to_value !== 'nowrap') {
      classification = 'wrap-onset';
    } else if (property === 'nav_mode') {
      classification = 'nav-mode-transition';
    }
    return { category: category, classification: classification };
  }

  function formatChangeValue(value) {
    if (value === null || value === undefined) return 'not detected';
    if (Array.isArray(value)) return '[' + value.join(', ') + ']';
    return String(value);
  }

  function changeSummary(change) {
    var where = change.section_id
      ? ' in ' + change.section_id : '';
    if (change.classification === 'fluid') {
      return change.property + ' scales fluidly from ' +
        formatChangeValue(change.from_value) + ' at test width ' +
        change.last_width_before + 'px to ' +
        formatChangeValue(change.to_value) + ' at test width ' +
        change.first_width_after + 'px' + where +
        ' (fluid scaling across the observed range, not a stack ' +
        'of breakpoints).';
    }
    return change.property + ' changes from ' +
      formatChangeValue(change.from_value) + ' to ' +
      formatChangeValue(change.to_value) + ' between tested ' +
      'widths ' + change.last_width_before + 'px and ' +
      change.first_width_after + 'px' + where +
      ' (bounded range; no exact breakpoint is claimed).';
  }

  /* J1 nav mode per tested width, from measured visibility of the
   * selected nav and toggle components. Ambiguous evidence is Low
   * confidence, never a guess. Mega-menu presence is an orthogonal
   * flag from header structure / visible mega candidates. */
  function deriveNavModes(input) {
    input = input || {};
    var widths = (input.widths || []).slice().sort(function (a, b) {
      return b - a;
    });
    var descriptors = descriptorIndex(input.selection);
    var headerStructure = input.headerStructure || null;
    var megaInStructure = !!(headerStructure &&
      headerStructure.navigation &&
      headerStructure.navigation.navs &&
      headerStructure.navigation.navs.some(function (nav) {
        return nav.has_mega_menu;
      }));
    return widths.map(function (width) {
      var entries = (input.componentsByWidth || {})[width] || [];
      var navEntries = [];
      var toggleEntries = [];
      var megaVisible = false;
      entries.forEach(function (entry) {
        var descriptor = descriptors[entry.key_id];
        var reasons = (descriptor &&
          descriptor.selection_reasons) || entry.selection_reasons ||
          [];
        var hay = ((entry.selector_evidence || '') + ' ' +
          ((descriptor && descriptor.anchor &&
            descriptor.anchor.class_names) || []).join(' '))
          .toLowerCase();
        if (reasons.indexOf('nav-container') !== -1 ||
            entry.type === 'nav' || entry.role === 'navigation') {
          navEntries.push(entry);
        }
        if (reasons.indexOf('nav-toggle') !== -1 ||
            reasons.indexOf('hidden-nav-or-toggle-candidate') !== -1) {
          toggleEntries.push(entry);
        }
        if (/mega/.test(hay) && entryIsVisible(entry)) {
          megaVisible = true;
        }
      });
      function anyVisible(list) {
        return list.some(function (e) { return entryIsVisible(e); });
      }
      function anyMeasured(list) { return list.length > 0; }
      var navVisible = anyVisible(navEntries);
      var toggleVisible = anyVisible(toggleEntries);
      var mode;
      var confidence = 'Medium';
      var reason;
      if (!anyMeasured(navEntries) && !anyMeasured(toggleEntries)) {
        mode = 'not-detected';
        confidence = 'Not Detected';
        reason = 'No nav or toggle component was measured at ' +
          'test width ' + width + 'px; nav mode is Not Detected.';
      } else if (navVisible && toggleVisible) {
        mode = 'ambiguous';
        confidence = 'Low';
        reason = 'Both the nav and a toggle candidate are ' +
          'visible at test width ' + width + 'px; the evidence ' +
          'does not decide the nav mode, so it is recorded ' +
          'ambiguous with Low confidence, not guessed.';
      } else if (toggleVisible) {
        mode = 'toggle';
        reason = 'Toggle visible and full nav not visible at ' +
          'test width ' + width + 'px.';
      } else if (navVisible) {
        mode = 'full-nav';
        reason = 'Full nav visible and no toggle visible at ' +
          'test width ' + width + 'px.';
      } else if (anyMeasured(navEntries)) {
        mode = 'nav-hidden-no-toggle';
        reason = 'Nav measured but not visible and no toggle ' +
          'visible at test width ' + width + 'px.';
      } else {
        mode = 'not-detected';
        confidence = 'Low';
        reason = 'Only toggle evidence was measured and it is ' +
          'not visible at test width ' + width +
          'px; nav mode is Not Detected.';
      }
      return {
        test_width: width,
        viewport_width: width,
        mode: mode,
        mega_menu_present: megaInStructure || megaVisible,
        mega_menu_evidence: megaVisible
          ? 'Measured'
          : (megaInStructure ? 'Inferred' : 'Not Detected'),
        evidence_detail: {
          nav_measured: anyMeasured(navEntries),
          nav_visible: navVisible,
          nav_selectors: navEntries.map(function (e) {
            return e.selector_evidence ||
              e.expected_selector_evidence || null;
          }),
          toggle_measured: anyMeasured(toggleEntries),
          toggle_visible: toggleVisible,
          toggle_selectors: toggleEntries.map(function (e) {
            return e.selector_evidence ||
              e.expected_selector_evidence || null;
          })
        },
        evidence: mode === 'not-detected' &&
            confidence === 'Not Detected'
          ? 'Not Detected' : 'Measured',
        confidence_level: confidence,
        state: 'top-of-page',
        reason: reason
      };
    });
  }

  /* Extra per-width series the basic H detector does not emit:
   * logo geometry, nav/header height, header sticky presence and
   * page gutter/content-width behaviour. Same tolerance and
   * bounded-range rules; continuous scaling is fluid-classified
   * downstream, never a stack of breakpoints. */
  function extraChangeRecords(input, descriptors, recordsMeta) {
    var widths = (input.widths || []).slice().sort(function (a, b) {
      return b - a;
    });
    var records = [];
    function seriesValues(getter) {
      var byWidth = {};
      widths.forEach(function (w) {
        var value = getter(w);
        if (value !== undefined) byWidth[w] = value;
      });
      return byWidth;
    }
    function emitSeries(meta, property, kind, byWidth, numeric) {
      for (var i = 1; i < widths.length; i++) {
        var beforeWidth = widths[i - 1];
        var afterWidth = widths[i];
        if (!(beforeWidth in byWidth) || !(afterWidth in byWidth)) {
          continue;
        }
        var spec = { property: property, numeric: !!numeric };
        if (!valuesDiffer(byWidth[beforeWidth], byWidth[afterWidth],
            spec)) continue;
        records.push({
          kind: kind,
          property: property,
          from_value: byWidth[beforeWidth],
          to_value: byWidth[afterWidth],
          last_width_before: beforeWidth,
          first_width_after: afterWidth,
          section_id: meta.section_id || null,
          component_id: meta.component_id || null,
          key_id: meta.key_id || null,
          root_index: meta.root_index !== undefined
            ? meta.root_index : null,
          selector_evidence: meta.selector_evidence || null,
          evidence: 'Measured',
          confidence_level: 'Medium',
          basis: 'measured at both tested widths bounding the ' +
            'change; the bounded range is the claim, never an ' +
            'exact breakpoint'
        });
      }
    }
    var componentSeries = {};
    widths.forEach(function (width) {
      ((input.componentsByWidth || {})[width] || [])
        .forEach(function (entry) {
          if (!entry.key_id) return;
          if (!componentSeries[entry.key_id]) {
            componentSeries[entry.key_id] = { meta: entry, byWidth: {} };
          }
          componentSeries[entry.key_id].byWidth[width] = entry;
        });
    });
    Object.keys(componentSeries).forEach(function (key) {
      var series = componentSeries[key];
      var descriptor = descriptors[key];
      var reasons = (descriptor &&
        descriptor.selection_reasons) || [];
      var meta = {
        key_id: key,
        component_id: series.meta.component_id,
        section_id: series.meta.section_id,
        root_index: series.meta.root_index,
        selector_evidence: series.meta.selector_evidence ||
          series.meta.expected_selector_evidence
      };
      function measureSeries(field) {
        return seriesValues(function (w) {
          var entry = series.byWidth[w];
          return entry && entryIsVisible(entry) && entry.measure
            ? entry.measure[field] : undefined;
        });
      }
      if (reasons.indexOf('logo') !== -1) {
        emitSeries(meta, 'logo_width', 'header',
          measureSeries('width'), true);
        emitSeries(meta, 'logo_height', 'header',
          measureSeries('height'), true);
        emitSeries(meta, 'logo_x', 'header',
          measureSeries('x'), true);
        emitSeries(meta, 'logo_y', 'header',
          measureSeries('y'), true);
      }
      if (reasons.indexOf('nav-container') !== -1) {
        emitSeries(meta, 'nav_height', 'header',
          measureSeries('height'), true);
      }
    });
    /* Header root height when page geometry did not report it. */
    var geometry = input.pageGeometryByWidth || {};
    var geometryHasHeaderHeight = widths.some(function (w) {
      return geometry[w] &&
        typeof geometry[w].header_height === 'number';
    });
    if (!geometryHasHeaderHeight) {
      widths.forEach(function () {});
      var headerRootIndex = null;
      Object.keys(recordsMeta || {}).forEach(function (index) {
        if (recordsMeta[index].section_type === 'header') {
          headerRootIndex = Number(index);
        }
      });
      if (headerRootIndex !== null) {
        emitSeries({
          key_id: null, component_id: null,
          section_id: recordsMeta[headerRootIndex].section_id,
          root_index: headerRootIndex,
          selector_evidence:
            recordsMeta[headerRootIndex].selector_evidence || null
        }, 'header_root_height', 'header', seriesValues(function (w) {
          var entry = ((input.rootsByWidth || {})[w] || [])
            .filter(function (e) {
              return e.index === headerRootIndex;
            })[0];
          return entry && entry.measure
            ? entry.measure.height : undefined;
        }), true);
      }
    }
    /* Header sticky presence from the per-width sticky inventory. */
    var headerSelector = null;
    Object.keys(recordsMeta || {}).forEach(function (index) {
      if (recordsMeta[index].section_type === 'header') {
        headerSelector = recordsMeta[index].selector_evidence;
      }
    });
    if (headerSelector) {
      emitSeries({
        key_id: null, component_id: null,
        section_id: null, root_index: null,
        selector_evidence: headerSelector
      }, 'header_sticky_present', 'position',
      seriesValues(function (w) {
        var g = geometry[w];
        if (!g || !Array.isArray(g.sticky_fixed)) return undefined;
        return g.sticky_fixed.some(function (entry) {
          return entry.selector_evidence === headerSelector;
        });
      }), false);
    }
    /* Page content width and gutters (I4). */
    emitSeries({ key_id: null, component_id: null, section_id: null,
      root_index: null, selector_evidence: null },
      'content_max_width', 'spacing', seriesValues(function (w) {
        return geometry[w] ? geometry[w].content_max_width
          : undefined;
      }), true);
    emitSeries({ key_id: null, component_id: null, section_id: null,
      root_index: null, selector_evidence: null },
      'gutter_left', 'spacing', seriesValues(function (w) {
        return geometry[w] && geometry[w].gutters
          ? geometry[w].gutters.left : undefined;
      }), true);
    emitSeries({ key_id: null, component_id: null, section_id: null,
      root_index: null, selector_evidence: null },
      'gutter_right', 'spacing', seriesValues(function (w) {
        return geometry[w] && geometry[w].gutters
          ? geometry[w].gutters.right : undefined;
      }), true);
    return records;
  }

  /* I1-I6 final detection: basic H records plus extra series, nav
   * mode transitions and E3 visibility transitions, classified,
   * fluid runs collapsed to one fluid record, identical widths
   * emitting nothing, and base-versus-width comparisons derived
   * for series whose base value is known. */
  function detectLayoutChanges(input) {
    input = input || {};
    var widths = (input.widths || []).slice().sort(function (a, b) {
      return b - a;
    });
    var descriptors = descriptorIndex(input.selection);
    var recordsMeta = input.recordsMeta || {};
    var basic = detectObservedChanges(input);
    var extra = extraChangeRecords(input, descriptors, recordsMeta);
    var navModes = deriveNavModes({
      widths: widths,
      componentsByWidth: input.componentsByWidth,
      selection: input.selection,
      headerStructure: input.headerStructure
    });
    var navChanges = [];
    for (var i = 1; i < navModes.length; i++) {
      var before = navModes[i - 1];
      var after = navModes[i];
      if (before.mode === 'not-detected' ||
          after.mode === 'not-detected' ||
          before.mode === after.mode) continue;
      navChanges.push({
        kind: 'header',
        property: 'nav_mode',
        from_value: before.mode,
        to_value: after.mode,
        last_width_before: before.test_width,
        first_width_after: after.test_width,
        section_id: input.headerSectionId || null,
        component_id: null,
        key_id: null,
        root_index: input.headerRootIndex !== undefined
          ? input.headerRootIndex : null,
        selector_evidence: null,
        evidence: 'Measured',
        confidence_level: before.mode === 'ambiguous' ||
            after.mode === 'ambiguous' ? 'Low' : 'Medium',
        basis: 'nav and toggle visibility measured at both ' +
          'tested widths bounding the transition; the bounded ' +
          'range is the claim and no toggle transition is claimed ' +
          'at an exact width without authored confirmation'
      });
    }
    /* E3 visibility transitions join the final list; basic
     * display/visibility records for the same component and bound
     * are duplicates of the richer mechanism record. */
    var visibility = (input.visibilityChanges || []).map(
      function (change) { return clone(change); });
    var visibilityKeys = {};
    visibility.forEach(function (change) {
      visibilityKeys[(change.key_id || '') + '|' +
        change.last_width_before + '>' +
        change.first_width_after] = true;
    });
    var merged = basic.filter(function (change) {
      if (change.property !== 'display' &&
          change.property !== 'visibility_state') return true;
      return !visibilityKeys[(change.key_id || '') + '|' +
        change.last_width_before + '>' + change.first_width_after];
    }).concat(extra, navChanges, visibility);
    merged.forEach(function (change) {
      if (change.direction === undefined) {
        change.direction = 'narrowing';
      }
      if (change.threshold_status === undefined) {
        change.threshold_status = 'bounded';
      }
      if (change.state === undefined) change.state = 'top-of-page';
      if (change.screenshot_refs === undefined) {
        change.screenshot_refs = [];
      }
      if (change.fluid_candidate === undefined) {
        change.fluid_candidate = false;
      }
      var meta = changeMeta(change, descriptors, recordsMeta);
      if (!change.section_id && meta.section_id) {
        change.section_id = meta.section_id;
      }
      change.section_type = meta.section_type;
      change.component_type = meta.type;
      change.selection_reasons = meta.reasons.slice();
      var classified = classifyChange(change, meta);
      change.category = classified.category;
      change.classification = classified.classification;
    });
    /* Fluid collapse: a marked run of three or more consecutive
     * intervals becomes one fluid record over the observed range. */
    var groups = {};
    merged.forEach(function (change) {
      var key = (change.key_id ||
        ('root-' + change.root_index)) + '|' + change.property;
      if (!groups[key]) groups[key] = [];
      groups[key].push(change);
    });
    var collapsed = [];
    var consumed = {};
    Object.keys(groups).forEach(function (key) {
      var list = groups[key].slice().sort(function (a, b) {
        return b.last_width_before - a.last_width_before;
      });
      var run = [];
      function flush() {
        if (run.length >= 3 &&
            run.every(function (c) { return c.fluid_candidate; })) {
          var first = run[0];
          var last = run[run.length - 1];
          var fluid = clone(first);
          fluid.to_value = last.to_value;
          fluid.first_width_after = last.first_width_after;
          fluid.classification = 'fluid';
          fluid.observed_range = {
            widest_test_width: first.last_width_before,
            narrowest_test_width: last.first_width_after,
            intervals: run.map(function (c) {
              return {
                last_width_before: c.last_width_before,
                first_width_after: c.first_width_after,
                from_value: c.from_value,
                to_value: c.to_value
              };
            })
          };
          fluid.basis = 'value changes at ' + run.length +
            ' consecutive tested intervals, suggesting fluid ' +
            'scaling (vw/clamp) rather than stepped breakpoints; ' +
            'classified as fluid over the observed range, never ' +
            'as a stack of breakpoints';
          collapsed.push(fluid);
          run.forEach(function (c) { consumed[c.id || key] = c; });
          run.forEach(function (c) { c._fluid_consumed = true; });
        }
        run = [];
      }
      list.forEach(function (change) {
        if (change.fluid_candidate &&
            (!run.length ||
              change.last_width_before ===
                run[run.length - 1].first_width_after)) {
          run.push(change);
        } else {
          flush();
          if (change.fluid_candidate) run = [change];
        }
      });
      flush();
    });
    var finalChanges = merged.filter(function (change) {
      return !change._fluid_consumed;
    }).concat(collapsed);
    finalChanges.forEach(function (change) {
      delete change._fluid_consumed;
      if (change.classification === 'fluid') {
        change.fluid_candidate = true;
      }
      change.summary = changeSummary(change);
      change.screenshot_evidence = {
        status: 'not-planned',
        refs: [],
        reason: 'No width screenshot has been attached yet; ' +
          'Group L references key-width shots by width match or ' +
          'records this explicit absence.'
      };
    });
    finalChanges.sort(function (a, b) {
      return b.last_width_before - a.last_width_before ||
        String(a.category).localeCompare(String(b.category)) ||
        String(a.key_id || '').localeCompare(String(b.key_id || '')) ||
        String(a.property).localeCompare(String(b.property));
    });
    finalChanges.forEach(function (change, index) {
      change.id = 'chg-' + (index + 1);
    });
    /* Base versus each width, for series with a known base value.
     * Bounded by the change series themselves; values by width are
     * reconstructed from the change chain. */
    var baseComparisons = [];
    var baseValues = input.baseValues || {};
    var baseWidth = typeof input.baseWidth === 'number'
      ? input.baseWidth : null;
    var seriesGroups = {};
    finalChanges.forEach(function (change) {
      var key = (change.key_id ||
        ('root-' + change.root_index)) + '|' + change.property;
      if (!seriesGroups[key]) seriesGroups[key] = [];
      seriesGroups[key].push(change);
    });
    Object.keys(seriesGroups).forEach(function (key) {
      var parts = key.split('|');
      var seriesKey = parts[0];
      var property = parts.slice(1).join('|');
      var baseForSeries = baseValues[seriesKey];
      if (!baseForSeries ||
          baseForSeries[property] === undefined) return;
      var list = seriesGroups[key].slice().sort(function (a, b) {
        return b.last_width_before - a.last_width_before;
      });
      var valuesByWidth = {};
      list.forEach(function (change) {
        if (change.observed_range) {
          change.observed_range.intervals.forEach(function (iv) {
            valuesByWidth[iv.last_width_before] = iv.from_value;
            valuesByWidth[iv.first_width_after] = iv.to_value;
          });
        } else {
          valuesByWidth[change.last_width_before] = change.from_value;
          valuesByWidth[change.first_width_after] = change.to_value;
        }
      });
      var differing = Object.keys(valuesByWidth).map(Number)
        .sort(function (a, b) { return b - a; })
        .filter(function (w) {
          return valuesDiffer(baseForSeries[property],
            valuesByWidth[w], { property: property, numeric: true });
        });
      if (!differing.length) return;
      var first = list[0];
      baseComparisons.push({
        id: 'base-' + (baseComparisons.length + 1),
        key_id: first.key_id || null,
        root_index: first.root_index !== undefined
          ? first.root_index : null,
        section_id: first.section_id || null,
        component_id: first.component_id || null,
        property: property,
        category: first.category,
        base_width: baseWidth,
        base_value: baseForSeries[property],
        first_differing_test_width:
          differing[differing.length - 1] === undefined
            ? null : Math.max.apply(null, differing),
        differing_test_widths: differing,
        values_by_test_width: differing.reduce(function (out, w) {
          out[w] = valuesByWidth[w];
          return out;
        }, {}),
        change_refs: list.map(function (c) { return c.id; }),
        evidence: first.evidence,
        confidence_level: 'Medium',
        state: 'top-of-page',
        note: 'Base capture value compared with each tested ' +
          'width for this changing property; differing widths ' +
          'are listed, unchanged properties emit nothing.'
      });
    });
    var byCategory = {};
    var byClassification = {};
    finalChanges.forEach(function (change) {
      byCategory[change.category] =
        (byCategory[change.category] || 0) + 1;
      byClassification[change.classification] =
        (byClassification[change.classification] || 0) + 1;
    });
    return {
      changes: finalChanges,
      nav_modes: navModes,
      base_comparisons: baseComparisons,
      classification_summary: {
        status: 'captured',
        evidence: 'Measured',
        confidence_level: 'Medium',
        change_count: finalChanges.length,
        by_category: byCategory,
        by_classification: byClassification,
        tolerance: clone(CHANGE_TOLERANCE),
        note: 'Adjacent tested widths compared with the ' +
          'documented tolerance; unchanged properties and ' +
          'sub-tolerance noise emit nothing; fluid scaling is ' +
          'one fluid record over its observed range.'
      }
    };
  }

  /* I6: attach change lists to section/component records. The
   * device-mode diff merge stays the mapper input; these lists are
   * the primary per-section responsive record. */
  function attachChangesToSections(blueprint, changes) {
    var records = recordsOf(blueprint);
    var bySection = {};
    var byComponent = {};
    (changes || []).forEach(function (change) {
      if (change.section_id) {
        if (!bySection[change.section_id]) {
          bySection[change.section_id] = [];
        }
        bySection[change.section_id].push(change.id);
      }
      if (change.component_id) {
        if (!byComponent[change.component_id]) {
          byComponent[change.component_id] = [];
        }
        byComponent[change.component_id].push(change.id);
      }
    });
    records.forEach(function (record) {
      var refs = bySection[record.id] || [];
      record.responsive_changes = {
        status: 'captured',
        evidence: 'Measured',
        confidence_level: 'Medium',
        change_refs: refs.slice(),
        change_count: refs.length,
        note: refs.length
          ? 'Observed layout changes for this section between ' +
            'tested widths; full records in ' +
            'responsive_capture.observed_changes.'
          : 'No layout change observed for this section at the ' +
            'tested widths; that never proves none exists ' +
            'between samples.',
        state: 'top-of-page'
      };
      if (record.root) {
        (function walk(comp) {
          var compRefs = byComponent[comp.id] || [];
          if (compRefs.length) {
            comp.responsive_change_refs = compRefs.slice();
          }
          (comp.children || []).forEach(walk);
        })(record.root);
      }
    });
    return bySection;
  }

  /* ---- K: Elementor breakpoint mapping records ---- */

  function thresholdForChange(change, thresholds) {
    return (thresholds || []).filter(function (t) {
      return (t.observed_change_refs || []).indexOf(change.id) !== -1;
    })[0] || null;
  }

  function alignedDeviceMode(threshold, model) {
    if (!threshold || threshold.status !== 'confirmed' ||
        typeof threshold.exact_value !== 'number') return null;
    var match = null;
    (model.modes || []).forEach(function (mode) {
      if (mode.value === threshold.exact_value &&
          mode.direction === threshold.direction) {
        match = mode.key;
      }
    });
    return match;
  }

  function buildElementorMappings(input) {
    input = input || {};
    var model = input.model || baselineDeviceModel(input.source);
    var changes = input.changes || [];
    var thresholds = input.thresholds || [];
    var referenceWidth = typeof input.desktopReferenceWidth ===
        'number' ? input.desktopReferenceWidth : null;
    var mappings = [];
    function pushMapping(record) {
      record.id = 'map-' + (mappings.length + 1);
      record.baseline_status = 'unverified-for-target';
      record.baseline_assumption = BASELINE_ASSUMPTION;
      record.css_generated = false;
      mappings.push(record);
      return record;
    }
    changes.forEach(function (change) {
      var threshold = thresholdForChange(change, thresholds);
      var aligned = alignedDeviceMode(threshold, model);
      var candidateMode = deviceModeForWidth(
        change.first_width_after, model);
      var widerMode = deviceModeForWidth(
        change.last_width_before, model);
      var straddling = candidateMode !== widerMode;
      var recommendation;
      var deviceMode = null;
      var basis = 'bounded-range';
      var reason;
      if (change.classification === 'fluid') {
        recommendation = 'fluid-value-no-device-override';
        basis = 'bounded-range';
        reason = 'Fluid scaling over the observed range; a ' +
          'per-device override would step a fluid value. Recorded ' +
          'for Phase 4 fluid translation; no CSS is generated ' +
          'in Phase 2.';
      } else if (threshold && threshold.status === 'confirmed' &&
          aligned) {
        recommendation = 'native-device-override';
        deviceMode = aligned;
        basis = 'authored-threshold';
        reason = 'Confirmed authored threshold ' +
          threshold.exact_value + 'px (' + threshold.direction +
          ', Source) aligns with the baseline ' + aligned +
          ' device value; assign the narrower value to that ' +
          'device mode. ' + BASELINE_ASSUMPTION;
      } else if (threshold && threshold.status === 'confirmed') {
        recommendation = 'scoped-css-media-query';
        basis = 'authored-threshold';
        reason = 'Confirmed authored threshold ' +
          threshold.exact_value + 'px (' + threshold.direction +
          ', Source, behaviour Measured) matches no baseline ' +
          'Elementor device value. Owner decision D6: a scoped ' +
          'CSS media query at the source threshold is ' +
          'recommended and recorded here with its threshold ' +
          'evidence; Phase 4 generates the CSS and no CSS text ' +
          'is generated in Phase 2.';
      } else if (straddling) {
        recommendation =
          'flagged-straddling-device-boundary';
        basis = 'bounded-range';
        reason = 'The bounded change range ' +
          change.last_width_before + 'px to ' +
          change.first_width_after + 'px straddles a baseline ' +
          'device boundary (' + widerMode + ' to ' +
          candidateMode + '), so it is flagged instead of ' +
          'silently assigned. Candidate mode by first tested ' +
          'width after the change: ' + candidateMode + '. ' +
          'Enabling an additional breakpoint or a scoped media ' +
          'query can only be recommended once an authored ' +
          'threshold is confirmed; no exact value is invented.';
      } else {
        recommendation = 'native-device-override';
        deviceMode = candidateMode;
        basis = 'tested-width';
        reason = 'Both tested widths bounding the change fall ' +
          'in the baseline ' + candidateMode + ' device range; ' +
          'assign by measured width. ' + BASELINE_ASSUMPTION;
      }
      pushMapping({
        kind: 'change',
        behaviour: change.summary || (change.property +
          ' changes between tested widths ' +
          change.last_width_before + 'px and ' +
          change.first_width_after + 'px'),
        category: change.category || null,
        classification: change.classification || null,
        property: change.property,
        change_ref: change.id,
        section_id: change.section_id || null,
        component_id: change.component_id || null,
        device_mode: deviceMode,
        candidate_device_mode: candidateMode,
        wider_device_mode: widerMode,
        straddling: straddling && !aligned &&
          !(threshold && threshold.status === 'confirmed'),
        assignment_basis: basis,
        recommendation: recommendation,
        threshold_ref: threshold ? threshold.id : null,
        threshold_evidence: threshold ? {
          status: threshold.status,
          exact_value: threshold.exact_value,
          direction: threshold.direction || null,
          evidence: threshold.evidence,
          behaviour_evidence: threshold.behaviour_evidence ||
            'Measured',
          range: clone(threshold.range || null)
        } : null,
        bound: {
          last_width_before: change.last_width_before,
          first_width_after: change.first_width_after
        },
        evidence: threshold && threshold.status === 'confirmed'
          ? 'Source' : change.evidence,
        confidence_level: threshold &&
            threshold.status === 'confirmed'
          ? threshold.confidence_level : change.confidence_level,
        viewport_width: change.first_width_after,
        state: change.state || 'top-of-page',
        reason: reason
      });
    });
    /* K3 threshold-level record for every confirmed non-aligned
     * threshold, even when its changes were fluid-filtered. */
    thresholds.forEach(function (threshold) {
      if (threshold.status !== 'confirmed') return;
      if (alignedDeviceMode(threshold, model)) return;
      if (mappings.some(function (m) {
        return m.threshold_ref === threshold.id &&
          m.recommendation === 'scoped-css-media-query' &&
          m.kind === 'threshold';
      })) return;
      pushMapping({
        kind: 'threshold',
        behaviour: 'Confirmed authored threshold ' +
          threshold.exact_value + 'px (' + threshold.direction +
          ') does not align with a baseline Elementor device value',
        category: null,
        classification: 'step',
        property: null,
        change_ref: null,
        section_id: null,
        component_id: null,
        device_mode: null,
        candidate_device_mode: deviceModeForWidth(
          threshold.range ? threshold.range.first_width_after
            : threshold.exact_value, model),
        wider_device_mode: threshold.range
          ? deviceModeForWidth(
              threshold.range.last_width_before, model) : null,
        straddling: false,
        assignment_basis: 'authored-threshold',
        recommendation: 'scoped-css-media-query',
        threshold_ref: threshold.id,
        threshold_evidence: {
          status: threshold.status,
          exact_value: threshold.exact_value,
          direction: threshold.direction || null,
          evidence: 'Source',
          behaviour_evidence: threshold.behaviour_evidence ||
            'Measured',
          range: clone(threshold.range || null),
          authored_ref: threshold.authored_ref || null
        },
        bound: clone(threshold.range || null),
        evidence: 'Source',
        confidence_level: threshold.confidence_level,
        viewport_width: threshold.viewport_width || null,
        state: threshold.state || 'top-of-page',
        reason: 'Owner decision D6: scoped CSS media query ' +
          'recommendation recorded with the Source threshold ' +
          'evidence attached; Phase 4 generates any CSS and no ' +
          'CSS text is generated in Phase 2.'
      });
    });
    /* K4 widescreen / above-desktop candidates. */
    var testedWidths = input.testedWidths || [];
    var wideWidths = referenceWidth === null ? []
      : testedWidths.filter(function (w) {
          return w > referenceWidth;
        });
    var candidates = [];
    if (referenceWidth !== null) {
      changes.forEach(function (change) {
        if (change.last_width_before > referenceWidth) {
          candidates.push({
            change_ref: change.id,
            property: change.property,
            bound: {
              last_width_before: change.last_width_before,
              first_width_after: change.first_width_after
            },
            direction: 'min-width',
            device_mode: change.last_width_before >=
                baselineMode(model, 'widescreen').value
              ? 'widescreen' : null,
            candidate_layer: 'widescreen-layer-candidate',
            evidence: change.evidence,
            confidence_level: 'Low',
            note: 'Difference observed above the desktop ' +
              'reference width (' + referenceWidth + 'px); ' +
              'recorded as a widescreen-layer candidate in the ' +
              'min-width direction and never merged into desktop ' +
              'base values. Baseline widescreen starts at ' +
              baselineMode(model, 'widescreen').value +
              'px and is unverified for the target.'
          });
        }
      });
    }
    var widescreen = wideWidths.length ? {
      status: 'captured',
      evidence: 'Measured',
      confidence_level: 'Low',
      desktop_reference_width: referenceWidth,
      wide_test_widths: wideWidths.slice(),
      candidates: candidates,
      baseline_status: 'unverified-for-target',
      reason: candidates.length
        ? candidates.length + ' above-desktop difference(s) ' +
          'recorded as widescreen-layer candidates.'
        : 'Widths above the desktop reference were tested and ' +
          'no above-desktop difference was observed at them.',
      viewport_width: wideWidths[0],
      state: 'top-of-page'
    } : {
      status: 'not-detected',
      evidence: 'Not Detected',
      confidence_level: 'Not Detected',
      desktop_reference_width: referenceWidth,
      wide_test_widths: [],
      candidates: [],
      baseline_status: 'unverified-for-target',
      reason: 'No test width above the desktop reference (' +
        (referenceWidth === null ? 'not detected'
          : referenceWidth + 'px') + ') was tested; widescreen ' +
        'behaviour is Not Detected, never assumed from desktop.',
      viewport_width: null,
      state: null
    };
    return {
      mappings: mappings,
      baseline: model,
      widescreen: widescreen
    };
  }

  /* ---- L: width screenshot plan and references (D4) ---- */

  function planWidthScreenshots(testedWidths, opts) {
    opts = opts || {};
    var keyWidths = opts.keyWidths || KEY_SCREENSHOT_WIDTHS;
    var tested = testedWidths || [];
    var plan = [];
    keyWidths.forEach(function (width) {
      if (tested.indexOf(width) === -1) return;
      plan.push({
        id: 'shot-w' + width + '-viewport',
        type: 'width-viewport',
        test_width: width,
        state: 'top-of-page',
        priority: plan.length + 1,
        status: 'planned',
        evidence: 'Inferred',
        confidence_level: 'Medium',
        reason: 'Owner decision D4: viewport shot at key test ' +
          'width ' + width + 'px under emulation so the shot ' +
          'matches the measured layout. The width is a test ' +
          'sample, not a breakpoint.'
      });
      if (opts.headerPresent !== false) {
        plan.push({
          id: 'shot-w' + width + '-header',
          type: 'width-header',
          test_width: width,
          state: 'top-of-page',
          priority: plan.length + 1,
          status: 'planned',
          evidence: 'Inferred',
          confidence_level: 'Medium',
          reason: 'Owner decision D4: header shot at key test ' +
            'width ' + width + 'px under emulation. Section ' +
            'shots stay at the base width as in Phase 1.'
        });
      }
    });
    return {
      status: plan.length ? 'planned' : 'not-planned',
      evidence: plan.length ? 'Inferred' : 'Not Detected',
      confidence_level: plan.length ? 'Medium' : 'Not Detected',
      key_widths: keyWidths.slice(),
      tested_widths: tested.slice(),
      header_present: opts.headerPresent !== false,
      shots: plan,
      reason: plan.length
        ? 'Key widths intersected with tested widths only; no ' +
          'shot is planned for an untested width.'
        : 'No key screenshot width was among the tested widths; ' +
          'no width shot is planned and none is faked.',
      priority_order: ['base-viewport', 'key-width-viewport',
        'key-width-header', 'user-opened-state']
    };
  }

  function screenshotRefOf(entry) {
    return {
      id: 'ref-' + entry.id,
      screenshot_id: entry.id,
      type: entry.type,
      test_width: entry.test_width !== undefined
        ? entry.test_width
        : (entry.viewport ? entry.viewport.width : null),
      state: entry.state || 'top-of-page',
      status: entry.status === 'captured' ||
          entry.status === 'captured-not-stored'
        ? entry.status : 'not-detected',
      evidence: entry.status === 'captured' ||
          entry.status === 'captured-not-stored'
        ? 'Measured' : 'Not Detected',
      confidence_level: entry.status === 'captured'
        ? 'Medium' : (entry.status === 'captured-not-stored'
          ? 'Low' : 'Not Detected'),
      reason: entry.reason || null
    };
  }

  /* L5: reference the shots that evidence each change, threshold
   * and section by width/state match; explicit absence otherwise. */
  function attachScreenshotRefs(blueprint) {
    var rc = blueprint.responsive_capture || {};
    var entries = ((blueprint.screenshots &&
      blueprint.screenshots.entries) || []).filter(function (e) {
        return e.type === 'width-viewport' ||
          e.type === 'width-header' || e.type === 'state';
      });
    var refs = entries.map(screenshotRefOf);
    rc.screenshot_refs = refs;
    function refsAtWidths(widths, types) {
      return refs.filter(function (ref) {
        return widths.indexOf(ref.test_width) !== -1 &&
          (!types || types.indexOf(ref.type) !== -1);
      });
    }
    function evidenceFor(matched, widths, what) {
      if (matched.some(function (r) {
        return r.status === 'captured' ||
          r.status === 'captured-not-stored';
      })) {
        return {
          status: 'referenced',
          refs: matched.map(function (r) { return r.screenshot_id; }),
          reason: 'Key-width screenshot(s) at tested width(s) ' +
            widths.join(', ') + 'px evidence this ' + what + '.'
        };
      }
      if (matched.length) {
        return {
          status: 'not-detected',
          refs: matched.map(function (r) { return r.screenshot_id; }),
          reason: 'Planned key-width screenshot(s) at tested ' +
            'width(s) ' + widths.join(', ') + 'px are Not ' +
            'Detected entries with reasons; no image evidences ' +
            'this ' + what + '.'
        };
      }
      return {
        status: 'not-planned',
        refs: [],
        reason: 'No key-width screenshot was planned at the ' +
          'bounding tested width(s) ' + widths.join(', ') +
          'px (owner decision D4 key widths only); this ' + what +
          ' has no screenshot evidence and says so explicitly.'
      };
    }
    (rc.observed_changes || []).forEach(function (change) {
      var widths = change.observed_range
        ? [change.observed_range.widest_test_width,
            change.observed_range.narrowest_test_width]
        : [change.last_width_before, change.first_width_after];
      var matched = refsAtWidths(widths, ['width-viewport']);
      change.screenshot_refs = matched;
      change.screenshot_evidence = evidenceFor(matched, widths,
        'change');
    });
    (rc.thresholds || []).forEach(function (threshold) {
      var widths = threshold.range
        ? [threshold.range.last_width_before,
            threshold.range.first_width_after]
        : [];
      var matched = refsAtWidths(widths, ['width-viewport']);
      threshold.screenshot_refs = matched;
      threshold.screenshot_evidence = evidenceFor(matched, widths,
        'threshold');
    });
    (rc.per_width || []).forEach(function (rec) {
      rec.screenshot_refs = refsAtWidths([rec.requested_width]);
    });
    recordsOf(blueprint).forEach(function (record) {
      var types = record.type === 'header'
        ? ['width-viewport', 'width-header'] : ['width-viewport'];
      var matched = refs.filter(function (ref) {
        return types.indexOf(ref.type) !== -1;
      });
      record.responsive_screenshot_refs = matched;
      record.responsive_screenshot_evidence = evidenceFor(matched,
        KEY_SCREENSHOT_WIDTHS.filter(function (w) {
          return (rc.tested_widths || []).indexOf(w) !== -1;
        }), 'section responsive record');
    });
    if (rc.open_states && rc.open_states.captures) {
      rc.open_states.captures.forEach(function (capture) {
        var matched = refs.filter(function (ref) {
          return ref.type === 'state' &&
            ref.screenshot_id === capture.screenshot_id;
        });
        capture.screenshot_refs = matched;
        capture.screenshot_evidence = capture.screenshot_id
          ? evidenceFor(matched, [capture.width], 'open state')
          : {
              status: 'not-planned',
              refs: [],
              reason: 'This open-state capture has no ' +
                'screenshot; the state record is still valid ' +
                'and says so explicitly.'
            };
      });
    }
    return refs;
  }

  /* ---- J: open-state records. Manual captures are user-opened
   * (Capture Open State); auto-menu captures are opened by
   * PixelForge clicking only the identified menu toggle during
   * Responsive Scan (owner order 2026-12-10, D3 reversed for
   * menu toggles only). Both live in open_states.captures with
   * their method named; nothing else is ever clicked. ---- */

  var OPEN_STATE_KINDS = ['dropdown', 'mega-menu', 'mobile-nav',
    'accordion', 'tabs', 'modal', 'drawer'];

  function emptyOpenStates(reason) {
    return {
      status: 'not-detected',
      evidence: 'Not Detected',
      confidence_level: 'Not Detected',
      reason: reason || 'No open state has been captured yet. ' +
        'Responsive Scan auto-opens the mobile/tablet menu by ' +
        'clicking only a confidently identified menu toggle at ' +
        'collapsed-nav widths; other states are captured when ' +
        'the user opens them by hand and runs Capture Open State.',
      captures: [],
      not_captured: [],
      auto_attempts: [],
      user_opened_only: true,
      extension_clicked: false,
      viewport_width: null,
      state: null
    };
  }

  function openStateNotCaptured(blueprint, captures) {
    var items = (blueprint.interactions &&
      blueprint.interactions.items) || [];
    var capturedSelectors = {};
    var capturedKinds = {};
    (captures || []).forEach(function (capture) {
      (capture.states || []).forEach(function (state) {
        if (state.selector_evidence) {
          capturedSelectors[state.selector_evidence] = true;
        }
        if (state.trigger_selector_evidence) {
          capturedSelectors[state.trigger_selector_evidence] = true;
        }
        if (state.trigger && state.trigger.selector_evidence) {
          capturedSelectors[state.trigger.selector_evidence] = true;
        }
        capturedKinds[state.kind] = true;
      });
    });
    return items.filter(function (item) {
      return OPEN_STATE_KINDS.indexOf(item.kind) !== -1;
    }).filter(function (item) {
      var triggerSelector = item.trigger &&
        item.trigger.selector_evidence;
      return !(triggerSelector &&
        capturedSelectors[triggerSelector]);
    }).map(function (item) {
      return {
        interaction_id: item.id,
        kind: item.kind,
        section_id: item.section_id || null,
        trigger_selector_evidence: item.trigger
          ? item.trigger.selector_evidence : null,
        status: 'not-captured',
        evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        reason: 'Inventoried in Phase 1 but its open state has ' +
          'not been captured; the export cannot imply full ' +
          'coverage. Open it by hand and run Capture Open State.'
      };
    });
  }


  function refreshOpenStatesSummary(blueprint, openStates) {
    var captures = openStates.captures || [];
    var withStates = captures.filter(function (c) {
      return c.states && c.states.length;
    });
    var autoCaptures = withStates.filter(function (c) {
      return c.method === 'auto-toggle';
    });
    var manualCaptures = withStates.filter(function (c) {
      return c.method !== 'auto-toggle';
    });
    openStates.not_captured =
      openStateNotCaptured(blueprint, captures);
    openStates.extension_clicked = captures.some(function (c) {
      return !!c.extension_clicked;
    });
    openStates.user_opened_only = !openStates.extension_clicked;
    openStates.status = withStates.length ? 'captured'
      : 'not-detected';
    openStates.evidence = withStates.length
      ? 'Measured' : 'Not Detected';
    openStates.confidence_level = withStates.length
      ? 'Medium' : 'Not Detected';
    if (withStates.length) {
      openStates.reason = autoCaptures.length +
        ' auto-opened menu capture(s) (method auto-toggle, ' +
        'only the identified toggle clicked) and ' +
        manualCaptures.length + ' user-opened state ' +
        'capture(s) recorded; ' +
        openStates.not_captured.length +
        ' inventoried interaction(s) still not captured.';
    }
    return openStates;
  }

  /* Merge one Responsive Scan's auto-menu attempts into an
   * open_states record. Prior auto captures/attempts from an
   * earlier scan are replaced (a re-run must not stack stale
   * menus); manual user-opened captures are kept untouched. */
  function applyAutoMenuAttempts(blueprint, priorOpenStates,
      attempts) {
    var openStates = priorOpenStates
      ? clone(priorOpenStates) : emptyOpenStates();
    openStates.captures = (openStates.captures || [])
      .filter(function (c) { return c.method !== 'auto-toggle'; });
    openStates.auto_attempts = (attempts || []).map(
      function (attempt) {
        var summary = clone(attempt);
        delete summary.capture;
        delete summary.screenshot_entry;
        return summary;
      });
    (attempts || []).forEach(function (attempt) {
      var states = attempt.capture &&
        attempt.capture.states || [];
      if (!states.length) return;
      openStates.captures.push({
        id: 'state-capture-auto-' + attempt.test_width,
        status: attempt.status,
        evidence: 'Measured',
        confidence_level: attempt.confidence_level || 'Medium',
        state_name: 'auto-menu-' + attempt.test_width,
        method: 'auto-toggle',
        user_opened: false,
        opened_by: 'pixelforge-auto-toggle',
        extension_clicked: true,
        synthetic_events_dispatched: true,
        width: attempt.test_width,
        viewport_height: attempt.capture.viewport
          ? attempt.capture.viewport.height : null,
        viewport: attempt.capture.viewport || null,
        scroll: attempt.capture.scroll || null,
        scroll_state: attempt.capture.scroll
          ? 'scroll ' + attempt.capture.scroll.x + ',' +
            attempt.capture.scroll.y : null,
        captured_at: attempt.captured_at ||
          new Date().toISOString(),
        changed_mid_capture:
          !!attempt.capture.changed_mid_capture,
        change_detail: attempt.capture.change_detail || null,
        states: clone(states),
        detection: clone(attempt.detection),
        before: clone(attempt.before),
        after_open: clone(attempt.after_open),
        after_close: clone(attempt.after_close),
        close_verified: attempt.close_verified,
        navigation: clone(attempt.navigation),
        screenshot_id: attempt.screenshot_id || null,
        screenshot_refs: [],
        screenshot_evidence: attempt.screenshot_error
          ? {
              status: 'not-detected', refs: [],
              reason: 'Auto-menu screenshot failed (' +
                attempt.screenshot_error + '); the open-state ' +
                'record is still valid without it.'
            }
          : {
              status: 'not-planned', refs: [],
              reason: attempt.screenshot_id
                ? 'Screenshot entry attached by reference.'
                : 'No auto-menu screenshot was captured at ' +
                  'this width; the state record says so.'
            },
        reason: attempt.reason
      });
    });
    if (!(attempts || []).length) {
      /* No auto attempt ran (for example desktop-only ladder):
       * keep the prior reason unless auto captures were dropped. */
      refreshOpenStatesSummary(blueprint, openStates);
      return openStates;
    }
    refreshOpenStatesSummary(blueprint, openStates);
    if (!openStates.captures.some(function (c) {
      return c.states && c.states.length;
    })) {
      openStates.reason = 'Auto-menu attempts at test width(s) ' +
        attempts.map(function (a) { return a.test_width; })
          .join(', ') + 'px captured no open menu: ' +
        attempts.map(function (a) {
          return a.test_width + 'px ' + a.status;
        }).join('; ') + '. See open_states.auto_attempts for ' +
        'the detection evidence and reasons; nothing was ' +
        'guess-clicked. Manual Capture Open State remains ' +
        'available.';
    }
    return openStates;
  }

  function applyOpenStateCapture(blueprint, pageCapture, opts) {
    opts = opts || {};
    if (!blueprint.responsive_capture ||
        !blueprint.responsive_capture.status) {
      blueprint.responsive_capture =
        responsiveNotRunRecord(blueprint);
    }
    var rc = blueprint.responsive_capture;
    if (!rc.open_states) rc.open_states = emptyOpenStates();
    var states = (pageCapture && pageCapture.states) || [];
    var capture = {
      id: 'state-capture-' +
        (rc.open_states.captures.length + 1),
      status: states.length
        ? (pageCapture.changed_mid_capture
          ? 'captured-changed-mid-capture' : 'captured')
        : 'no-open-state-detected',
      evidence: states.length ? 'Measured' : 'Not Detected',
      confidence_level: states.length
        ? (pageCapture.changed_mid_capture ? 'Low' : 'Medium')
        : 'Not Detected',
      state_name: opts.stateName || pageCapture.state_name ||
        (states.length ? states[0].kind : 'open-state'),
      method: 'user-opened',
      user_opened: true,
      opened_by: 'user-by-hand',
      extension_clicked: false,
      synthetic_events_dispatched: false,
      width: pageCapture.viewport_width !== undefined &&
          pageCapture.viewport_width !== null
        ? pageCapture.viewport_width
        : (pageCapture.viewport ? pageCapture.viewport.width : null),
      viewport_height: pageCapture.viewport
        ? pageCapture.viewport.height : null,
      viewport: pageCapture.viewport || null,
      scroll: pageCapture.scroll || null,
      scroll_state: pageCapture.scroll_state ||
        (pageCapture.scroll
          ? 'scroll ' + pageCapture.scroll.x + ',' +
            pageCapture.scroll.y
          : null),
      captured_at: opts.capturedAt ||
        new Date().toISOString(),
      changed_mid_capture: !!pageCapture.changed_mid_capture,
      change_detail: pageCapture.change_detail || null,
      states: states,
      screenshot_id: opts.screenshotId || null,
      screenshot_refs: [],
      screenshot_evidence: {
        status: 'not-planned',
        refs: [],
        reason: 'No screenshot attached yet.'
      },
      reason: states.length
        ? (pageCapture.changed_mid_capture
          ? 'The open state changed during capture (signature ' +
            'before and after differ); the record is kept with ' +
            'Low confidence and the change is named, never ' +
            'presented as a stable state.'
          : 'Open state the user opened by hand, recorded ' +
            'without clicking, submitting or dispatching any ' +
            'synthetic event.')
        : 'No open dropdown, menu, accordion, tab or modal ' +
          'was detected. A closed menu is never reported as ' +
          'captured open; open the state by hand and run ' +
          'Capture Open State again.'
    };
    rc.open_states.captures.push(capture);
    refreshOpenStatesSummary(blueprint, rc.open_states);
    if (!rc.open_states.captures.some(function (c) {
      return c.states && c.states.length;
    })) {
      rc.open_states.reason = capture.reason;
    }
    if (!rc.analysis_status) rc.analysis_status = analysisStatus();
    rc.analysis_status.open_states = {
      status: rc.open_states.status,
      evidence: rc.open_states.evidence,
      confidence_level: rc.open_states.confidence_level,
      reason: rc.open_states.reason,
      viewport_width: capture.width,
      state: capture.state_name
    };
    if (rc.breakpoint_summary &&
        rc.breakpoint_summary.not_detected_scope) {
      rc.breakpoint_summary.not_detected_scope.states_not_captured =
        rc.open_states.not_captured.map(function (item) {
          return item.kind + ' ' + item.interaction_id +
            ' not captured';
        });
    }
    blueprint.limitations = (blueprint.limitations || [])
      .filter(function (line) {
        return line.indexOf('Open states:') !== 0;
      });
    blueprint.limitations.push('Open states: ' +
      rc.open_states.reason);
    attachScreenshotRefs(blueprint);
    updateResponsiveConfidenceSummary(blueprint);
    refreshQa(blueprint);
    return capture;
  }

  /* J2 manual flow: probe, capture, probe again. The extension
   * records the state the user opened by hand; this manual flow
   * never clicks, submits, or dispatches synthetic events. An
   * optional screenshot
   * callback (Group L engine) attaches a state shot under the
   * same budget; without one the record says so. */
  async function captureOpenState(tabId, runInPage, blueprint, opts) {
    opts = opts || {};
    var before = null;
    var after = null;
    try {
      before = await runInPage(tabId, 'open-state-probe', {});
    } catch (err) { /* capture itself reports honestly */ }
    var pageCapture = await runInPage(tabId, 'open-state', {
      state_name: opts.stateName || null,
      kind_hint: opts.kindHint || null
    });
    try {
      after = await runInPage(tabId, 'open-state-probe', {});
    } catch (err) { /* recorded below via signature compare */ }
    if (before && after &&
        before.signature !== after.signature) {
      pageCapture.changed_mid_capture = true;
      pageCapture.change_detail = {
        signature_before: before.signature,
        signature_after: after.signature,
        reason: 'Open-state signature changed between the ' +
          'probe before and the probe after capture; the state ' +
          'was closed or changed mid-capture.'
      };
    }
    var screenshotId = null;
    var screenshotFn = opts.captureScreenshot ||
      opts.captureStateScreenshot;
    if (screenshotFn &&
        pageCapture.states && pageCapture.states.length) {
      try {
        var entry = await screenshotFn(pageCapture);
        if (entry && entry.id) screenshotId = entry.id;
      } catch (err) {
        pageCapture.screenshot_error = err.message;
      }
    }
    var capture = applyOpenStateCapture(blueprint, pageCapture, {
      stateName: opts.stateName,
      screenshotId: screenshotId,
      capturedAt: opts.capturedAt
    });
    if (pageCapture.screenshot_error) {
      capture.screenshot_evidence = {
        status: 'not-detected',
        refs: [],
        reason: 'State screenshot failed (' +
          pageCapture.screenshot_error + '); the state record ' +
          'is still valid without it.'
      };
    }
    return capture;
  }

  /* ---------------------------------------------------------------- */
  /* Responsive record shapes (Group B)                                */
  /* ---------------------------------------------------------------- */

  function analysisStatus() {
    function deferred(what, group) {
      return {
        status: 'not-detected', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        reason: what + ' has not run yet because the responsive ' +
          'pass has not run' +
          (group ? ' (it lands in Group ' + group + ')' : '') +
          '; the empty list means not analysed yet, never that ' +
          'nothing exists.',
        viewport_width: null, state: null
      };
    }
    return {
      authored_breakpoints: deferred(
        'Authored media-query extraction', null),
      observed_changes: deferred(
        'Observed layout-change detection and classification', null),
      thresholds: deferred('Breakpoint bound reporting', null),
      elementor_mappings: deferred('Elementor breakpoint mapping', null),
      width_screenshots: deferred('Width screenshots', null),
      open_states: deferred(
        'Open-state capture (auto-menu during Responsive Scan ' +
        'plus manual user-opened Capture Open State)', null)
    };
  }

  function emptyAuthoredMedia(reason) {
    return {
      status: 'not-detected', evidence: 'Not Detected',
      confidence_level: 'Not Detected',
      reason: reason ||
        'Authored media-query extraction has not run yet.',
      evidence_scope: 'not-run',
      sheets_total: null, sheets_accessible: null,
      sheets_inaccessible: null, inaccessible_sheets: [],
      conditional_records: [], import_rules: [],
      media_rule_count: 0,
      root_font_size_px: null, root_font_size_basis: 'not-detected'
    };
  }

  function emptyKeyComponents(reason) {
    return {
      status: 'not-detected', evidence: 'Not Detected',
      confidence_level: 'Not Detected',
      reason: reason || 'Key-component selection and per-width ' +
        'measurement have not run yet.',
      cap: KEY_COMPONENT_CAP, candidate_count: 0,
      selected_count: 0, truncated_count: 0, selection: [],
      by_width: {}, presence: [], identity_mismatches: 0
    };
  }

  function emptyBreakpointSummary(reason) {
    return {
      status: 'not-detected', evidence: 'Not Detected',
      confidence_level: 'Not Detected',
      authored_confirmed: [], authored_unverified: [],
      observed_ranges_without_authored_match: [],
      inferred_thresholds: [],
      not_detected_scope: {
        reason: reason || 'Responsive pass has not run yet; ' +
          'authored breakpoints, observed change ranges and ' +
          'inferred thresholds are all Not Detected.',
        inaccessible_stylesheets: null,
        widths_not_tested: [],
        states_not_captured: [
          'open dropdown/menu/accordion/tab/modal states not ' +
          'auto-captured or user-opened yet']
      },
      counts: { authored_confirmed: 0, authored_unverified: 0,
        observed_ranges_without_authored_match: 0,
        inferred_thresholds: 0 }
    };
  }

  function emptyRefinement(reason) {
    return {
      status: 'not-detected', evidence: 'Not Detected',
      confidence_level: 'Not Detected', cap: PROBE_CAP,
      probe_count: 0, probes: [],
      reason: reason || 'Refinement probes have not run yet.'
    };
  }

  function baseViewportRecord(blueprint, testedWidths) {
    var env = blueprint.capture_environment || {};
    var vp = env.viewport ||
      ((blueprint.viewports && blueprint.viewports[0]) || {});
    var width = typeof vp.width === 'number' ? vp.width : null;
    return {
      width: width,
      height: typeof vp.height === 'number' ? vp.height : null,
      tested: width !== null &&
        (testedWidths || []).indexOf(width) !== -1,
      evidence: width !== null ? 'Measured' : 'Not Detected',
      confidence_level: width !== null ? 'Medium' : 'Not Detected',
      desktop_reference_width: null,
      desktop_reference_source: 'not-detected',
      note: 'Base capture viewport. Responsive diffs are referenced ' +
        'to this width only when it is above the tablet range; a ' +
        'narrow base capture is never assumed to hold desktop values.'
    };
  }

  function emptyResponsiveRecord(status, reason, blueprint) {
    return {
      status: status,
      evidence: 'Not Detected',
      confidence_level: 'Not Detected',
      reason: reason || null,
      user_message: null,
      widths: [],
      requested_widths: [],
      tested_widths: [],
      completed_widths: [],
      failed_widths: [],
      not_tested_widths: [],
      ladder: null,
      emulation_profile: clone(EMULATION_PROFILE),
      base_viewport: baseViewportRecord(blueprint || {}, []),
      per_width: [],
      modes: {},
      modes_measured: [],
      modes_skipped: MODES.map(function (mode) {
        return {
          key: mode.key, width: mode.width, status: 'skipped',
          reason: 'Responsive pass status is ' + status + '.',
          evidence: 'Not Detected',
          confidence_level: 'Not Detected',
          actual_width: null
        };
      }),
      by_width: {},
      identity_mismatches: 0,
      root_presence: [],
      failures: [],
      scroll: null,
      cleanup: null,
      authored_breakpoints: [],
      authored_media: emptyAuthoredMedia(),
      key_components: emptyKeyComponents(),
      visibility_changes: [],
      observed_changes: [],
      thresholds: [],
      breakpoint_summary: emptyBreakpointSummary(),
      refinement: emptyRefinement(),
      elementor_mappings: [],
      elementor_baseline: baselineDeviceModel(null),
      widescreen: {
        status: 'not-detected', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        desktop_reference_width: null, wide_test_widths: [],
        candidates: [], baseline_status: 'unverified-for-target',
        reason: 'Responsive pass has not run yet; widescreen ' +
          'behaviour is Not Detected.',
        viewport_width: null, state: null
      },
      nav_modes: [],
      base_comparisons: [],
      classification_summary: null,
      screenshot_plan: planWidthScreenshots([], {}),
      screenshot_refs: [],
      open_states: emptyOpenStates(),
      analysis_status: analysisStatus()
    };
  }

  function responsiveNotRunRecord(blueprint) {
    return emptyResponsiveRecord('not-run',
      'Responsive pass has not run yet; only the base capture ' +
      'viewport was measured.', blueprint);
  }

  function recordsOf(blueprint) {
    var records = [];
    if (blueprint.header) records.push(blueprint.header);
    var sections = (blueprint.pages && blueprint.pages[0] &&
      blueprint.pages[0].sections) || [];
    sections.forEach(function (s) { records.push(s); });
    if (blueprint.footer) records.push(blueprint.footer);
    return records;
  }

  function labelOf(entry) {
    if (!entry) return null;
    return typeof entry === 'string' ? entry : entry.label;
  }

  /* B3: recompute overall/per-section counts from the records (so a
   * merge that flips evidence labels cannot leave stale totals) and
   * count responsive records separately. Raw by_width entries are
   * excluded from the responsive count to avoid double counting the
   * per-width records that already represent them. */
  function updateResponsiveConfidenceSummary(blueprint) {
    var labels = ['Source', 'Measured', 'Inferred', 'Not Detected'];
    var levels = ['High', 'Medium', 'Low', 'Not Detected'];
    function empty(keys) {
      var out = {};
      keys.forEach(function (k) { out[k] = 0; });
      return out;
    }
    var overallLabels = empty(labels), overallLevels = empty(levels);
    var total = 0;
    var perSection = recordsOf(blueprint).map(function (section) {
      var byLabel = empty(labels), byLevel = empty(levels), count = 0;
      function countEvidence(evidence) {
        if (!evidence) return;
        Object.keys(evidence).forEach(function (key) {
          var label = labelOf(evidence[key]);
          if (label && byLabel[label] !== undefined) byLabel[label]++;
        });
      }
      countEvidence(section.evidence);
      if (section.root) {
        (function walk(comp) {
          count++;
          countEvidence(comp.evidence);
          var level = comp.confidence_level || 'Not Detected';
          if (byLevel[level] !== undefined) byLevel[level]++;
          (comp.children || []).forEach(walk);
        })(section.root);
      }
      labels.forEach(function (l) { overallLabels[l] += byLabel[l]; });
      levels.forEach(function (l) { overallLevels[l] += byLevel[l]; });
      total += count;
      return {
        section_id: section.id, type: section.type,
        component_count: count, by_label: byLabel, by_level: byLevel
      };
    });
    var rc = blueprint.responsive_capture || {};
    var responsiveRecords = []
      .concat(rc.per_width || [], rc.authored_breakpoints || [],
        rc.observed_changes || [], rc.thresholds || [],
        rc.elementor_mappings || [], rc.screenshot_refs || [],
        rc.nav_modes || [],
        (rc.open_states && rc.open_states.captures) || [],
        Object.keys(rc.analysis_status || {}).map(function (k) {
          return rc.analysis_status[k];
        }));
    var respLabels = empty(labels), respLevels = empty(levels);
    responsiveRecords.forEach(function (rec) {
      var label = labelOf(rec.evidence);
      if (label && respLabels[label] !== undefined) respLabels[label]++;
      var level = rec.confidence_level || 'Not Detected';
      if (respLevels[level] !== undefined) respLevels[level]++;
    });
    var summary = blueprint.confidence_summary || {};
    summary.counting_method =
      'by_label counts evidence entries on sections and components; ' +
      'by_level counts component confidence_level values; aggregate ' +
      'Not Detected records are listed separately and not ' +
      'double-counted. Responsive records are counted separately ' +
      'under confidence_summary.responsive; raw by_width entries ' +
      'are excluded there because per_width records represent them.';
    summary.overall = {
      component_count: total, by_label: overallLabels,
      by_level: overallLevels
    };
    summary.per_section = perSection;
    if (!Array.isArray(summary.not_detected)) summary.not_detected = [];
    summary.responsive = {
      counting_method: 'Counts per_width, authored breakpoint, ' +
        'observed change, threshold, Elementor mapping, screenshot ' +
        'reference, nav-mode, open-state capture and ' +
        'analysis-status records by their evidence ' +
        'label and confidence level. Raw by_width measure entries, ' +
        'key-component by_width entries, visibility changes (a ' +
        'view of observed changes) and the breakpoint summary ' +
        '(an aggregate of authored/threshold records) are not ' +
        'counted again.',
      record_count: responsiveRecords.length,
      by_label: respLabels, by_level: respLevels
    };
    blueprint.confidence_summary = summary;
    return summary;
  }

  var RESPONSIVE_LIMITATION_PREFIXES = [
    'Single viewport base capture',
    'Responsive capture:',
    'Responsive pass failed',
    'Responsive pass cancelled',
    'Responsive pass partial',
    'Responsive test widths were not measured'
  ];

  function pruneResponsiveLimitations(blueprint) {
    blueprint.limitations = (blueprint.limitations || [])
      .filter(function (line) {
        return !RESPONSIVE_LIMITATION_PREFIXES.some(function (prefix) {
          return line.indexOf(prefix) === 0;
        });
      });
  }

  function setResponsiveNotDetected(blueprint, reason, count) {
    var summary = blueprint.confidence_summary || {};
    summary.not_detected = (summary.not_detected || [])
      .filter(function (rec) {
        return rec.kind !== 'responsive-variations';
      });
    if (reason) {
      summary.not_detected.push({
        kind: 'responsive-variations', label: 'Not Detected',
        reason: reason, count: count || 1,
        affects_reconstruction: true, examples: []
      });
    }
    blueprint.confidence_summary = summary;
  }

  function refreshQa(blueprint) {
    if (root && root.PixelForgeCaptureQa) {
      root.PixelForgeCaptureQa.applyCaptureQa(blueprint);
    }
  }

  function applyPassState(blueprint, record, limitation) {
    blueprint.responsive_capture = record;
    if (blueprint.capture_environment) {
      blueprint.capture_environment.responsive_pass =
        record.status === 'complete' ? 'captured' : record.status;
    }
    pruneResponsiveLimitations(blueprint);
    if (limitation) blueprint.limitations.push(limitation);
    if (record.status === 'complete') {
      setResponsiveNotDetected(blueprint, null);
    } else {
      setResponsiveNotDetected(blueprint,
        record.reason || ('Responsive pass status: ' + record.status),
        Math.max(1, (record.not_tested_widths || []).length +
          (record.failed_widths || []).length));
    }
    /* Viewports: base first, then one entry per tested width,
     * labelled a test width with its actual width. Re-running the
     * pass replaces old test-width entries instead of stacking. */
    var base = (blueprint.viewports || []).filter(function (vp) {
      return vp.kind !== 'responsive-test-width' &&
        vp.kind !== 'responsive-probe-width' &&
        String(vp.name || '').indexOf('width-') !== 0 &&
        String(vp.name || '').indexOf('test-width-') !== 0 &&
        String(vp.name || '').indexOf('probe-width-') !== 0;
    })[0];
    blueprint.viewports = (base ? [base] : []).concat(
      (record.per_width || [])
        .filter(function (rec) { return rec.status === 'measured'; })
        .map(function (rec) {
          return {
            name: (rec.kind === 'refinement-probe'
              ? 'probe-width-' : 'test-width-') + rec.requested_width,
            kind: rec.kind === 'refinement-probe'
              ? 'responsive-probe-width' : 'responsive-test-width',
            width: rec.actual_width !== null &&
                rec.actual_width !== undefined
              ? rec.actual_width : rec.requested_width,
            requested_width: rec.requested_width,
            actual_width: rec.actual_width,
            height: rec.actual_height !== null &&
                rec.actual_height !== undefined
              ? rec.actual_height : rec.profile_height,
            device_pixel_ratio: rec.device_pixel_ratio ||
              rec.device_scale_factor,
            evidence: 'Measured',
            confidence_level: rec.confidence_level,
            note: TEST_WIDTH_NOTE + ' Measured via Chrome debugger ' +
              'emulation at scroll state: ' + rec.scroll_state + '.'
          };
        }));
    updateResponsiveConfidenceSummary(blueprint);
    /* setResponsiveNotDetected ran before the summary recompute;
     * re-apply so the aggregate record survives it. */
    if (record.status === 'complete') {
      setResponsiveNotDetected(blueprint, null);
    } else {
      setResponsiveNotDetected(blueprint,
        record.reason || ('Responsive pass status: ' + record.status),
        Math.max(1, (record.not_tested_widths || []).length +
          (record.failed_widths || []).length));
    }
    refreshQa(blueprint);
  }

  /* B4 not-run state on an existing Blueprint. */
  function recordResponsiveNotRun(blueprint) {
    var record = responsiveNotRunRecord(blueprint);
    applyPassState(blueprint, record,
      'Single viewport base capture; responsive test widths have ' +
      'not been measured yet.');
    return record;
  }

  /* B4/D6 failed state. A prior measured pass is preserved (a
   * failed re-run adds no evidence and must not erase it); the
   * failure is recorded as last_attempt instead. */
  function recordResponsiveFailure(blueprint, err, opts) {
    opts = opts || {};
    var meta = opts.meta || (err && err.responsive_meta) || null;
    var prior = blueprint.responsive_capture;
    var userMessage = userMessageForFailure(err);
    if (prior && (prior.tested_widths || []).length) {
      prior.last_attempt = {
        status: 'failed', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        reason: userMessage, user_message: userMessage,
        requested_widths: meta ? meta.requested_widths : [],
        failures: meta ? meta.failures : [{
          stage: 'attach', requested_width: null,
          error: String((err && err.message) || err),
          user_message: userMessage, evidence: 'Not Detected',
          confidence_level: 'Not Detected'
        }]
      };
      pruneResponsiveLimitations(blueprint);
      blueprint.limitations.push(
        'Responsive pass failed on the latest attempt: ' +
        userMessage + ' Earlier measured responsive data was kept.');
      updateResponsiveConfidenceSummary(blueprint);
      refreshQa(blueprint);
      return prior;
    }
    var record = emptyResponsiveRecord('failed', userMessage, blueprint);
    record.user_message = userMessage;
    if (prior && prior.open_states) {
      record.open_states = clone(prior.open_states);
      record.analysis_status.open_states = {
        status: record.open_states.status,
        evidence: record.open_states.evidence,
        confidence_level: record.open_states.confidence_level,
        reason: record.open_states.reason,
        viewport_width: null, state: null
      };
    }
    if (meta) {
      record.ladder = meta.ladder;
      record.requested_widths = meta.requested_widths.slice();
      record.not_tested_widths = meta.not_tested_widths.slice();
      record.per_width = clone(meta.per_width);
      record.failures = clone(meta.failures);
      record.scroll = clone(meta.scroll);
      record.cleanup = clone(meta.cleanup);
    } else if (opts.ladderConfig) {
      record.ladder = ladderRecord(opts.ladderConfig);
      record.requested_widths = opts.ladderConfig.widths.slice();
      record.not_tested_widths = opts.ladderConfig.widths.slice();
    }
    record.failures = record.failures.length ? record.failures : [{
      stage: 'attach', requested_width: null,
      error: String((err && err.message) || err),
      user_message: userMessage, evidence: 'Not Detected',
      confidence_level: 'Not Detected'
    }];
    /* Authored extraction needs no debugger: when it ran, its
     * Source evidence stands even though no width was measured.
     * Thresholds stay authored-unverified (nothing either side
     * was observed) and observed changes stay Not Detected. */
    var extraction = opts.authoredMedia ||
      (meta && meta.authored_media_extraction) || null;
    if (extraction || opts.selection) {
      var authoredBuild = buildAuthoredBreakpoints(extraction,
        blueprint);
      var thresholdBuild = buildThresholds(
        authoredBuild.authored_breakpoints, [], {
          extractionIncomplete: !extraction ||
            (extraction.sheets_inaccessible || 0) > 0,
          inaccessibleStylesheets: extraction
            ? (extraction.sheets_inaccessible || 0) : null,
          extractionStatus: extraction
            ? extraction.status : 'not-detected',
          widthsNotTested: record.not_tested_widths.slice(),
          notDetectedReason: 'No test width was measured, so no ' +
            'authored threshold could be confirmed and no layout ' +
            'change could be observed.'
        });
      record.authored_breakpoints =
        authoredBuild.authored_breakpoints;
      record.thresholds = thresholdBuild.thresholds;
      record.breakpoint_summary = thresholdBuild.breakpoint_summary;
      var failureMapping = buildElementorMappings({
        changes: [], thresholds: thresholdBuild.thresholds,
        source: opts.breakpointsSource || null,
        testedWidths: [],
        desktopReferenceWidth: null
      });
      record.elementor_mappings = failureMapping.mappings;
      record.elementor_baseline = failureMapping.baseline;
      record.widescreen = failureMapping.widescreen;
      if (extraction) {
        record.authored_media = {
          status: extraction.status || 'captured',
          evidence: extraction.status === 'not-detected'
            ? 'Not Detected' : 'Source',
          confidence_level: extraction.confidence_level || 'Medium',
          reason: extraction.reason || null,
          evidence_scope: 'stylesheet-extraction (no debugger ' +
            'needed); responsive widths were not measured',
          sheets_total: extraction.sheets_total !== undefined
            ? extraction.sheets_total : null,
          sheets_accessible:
            extraction.sheets_accessible !== undefined
              ? extraction.sheets_accessible : null,
          sheets_inaccessible:
            extraction.sheets_inaccessible !== undefined
              ? extraction.sheets_inaccessible : null,
          inaccessible_sheets: clone(
            extraction.inaccessible_sheets || []),
          conditional_records: authoredBuild.conditional_records,
          import_rules: clone(extraction.import_rules || []),
          media_rule_count: (extraction.media_rules || []).length,
          root_font_size_px:
            extraction.root_font_size_px !== undefined
              ? extraction.root_font_size_px : null,
          root_font_size_basis: extraction.root_font_size_basis ||
            'not-detected',
          caps: clone(extraction.caps || null),
          privacy: clone(extraction.privacy || null),
          hifi: authoredBuild.hifi
        };
        record.analysis_status.authored_breakpoints = {
          status: record.authored_media.status,
          evidence: record.authored_media.evidence,
          confidence_level: record.authored_media.confidence_level,
          reason: 'Authored extraction ran without the debugger; ' +
            record.authored_breakpoints.length +
            ' authored record(s), all authored-unverified ' +
            'because no width was measured.',
          viewport_width: extraction.viewport_width || null,
          state: 'top-of-page'
        };
      }
      if (opts.selection) {
        record.key_components = Object.assign(
          emptyKeyComponents('Key components were selected but ' +
            'no width was measured; per-width values are Not ' +
            'Detected and were not guessed from the base viewport.'),
          {
            cap: opts.selection.cap,
            candidate_count: opts.selection.candidate_count,
            selected_count: opts.selection.selected_count,
            truncated_count: opts.selection.truncated_count,
            truncation_note: opts.selection.truncation_note,
            selection_rule: opts.selection.selection_rule,
            selection: opts.selection.selection
          });
      }
      if (meta && meta.refinement) {
        record.refinement = clone(meta.refinement);
      }
    }
    applyPassState(blueprint, record,
      'Responsive pass failed: ' + userMessage);
    return record;
  }

  /*
   * Merge a byWidth measure map into a Blueprint. breakpointsSource
   * is optional (PF_PACK.breakpoints); only labels/suffixes are read
   * and the pack model is labelled baseline/unverified for the
   * target. opts may carry meta from measureWidthsDetailed, a
   * ladderConfig, or an explicit status. Legacy calls with only a
   * byWidth map keep working: tested widths are inferred from its
   * keys and per-width conditions are labelled not recorded.
   *
   * Desktop reference (C4): when the base capture viewport is above
   * the tablet range (>1024px) its root measures are the desktop
   * reference, as before. From a narrow base capture, diffs are
   * referenced to the widest tested width's measured values and
   * labelled with that width; narrow base values are never assumed
   * to be desktop values.
   */
  function mergeResponsive(blueprint, byWidth, breakpointsSource, opts) {
    opts = opts || {};
    byWidth = byWidth || {};
    var meta = opts.meta || byWidth._meta || null;
    var allMeasuredWidths = Object.keys(byWidth)
      .filter(function (k) { return /^\d+$/.test(k); })
      .map(Number).sort(function (a, b) { return b - a; });
    /* Ladder widths and refinement-probe widths are both test
     * widths, recorded separately: tested_widths stays the ladder
     * contract, probe widths join change-range analysis. */
    var testedWidths = meta && Array.isArray(meta.tested_widths)
      ? meta.tested_widths.slice()
      : allMeasuredWidths.slice();
    var probeWidths = meta && Array.isArray(meta.probe_tested_widths)
      ? meta.probe_tested_widths.slice()
      : (opts.probeWidths || []).slice();
    var allWidths = testedWidths.concat(probeWidths)
      .filter(function (w, i, list) { return list.indexOf(w) === i; })
      .sort(function (a, b) { return b - a; });
    var config = opts.ladderConfig ||
      (meta && meta.ladder) ||
      (opts.ladder !== undefined || opts.widths !== undefined ||
        opts.preset !== undefined
        ? normalizeLadderConfig(
            opts.ladder !== undefined ? opts.ladder
              : (opts.widths !== undefined ? opts.widths : opts.preset),
            { source: opts.ladderSource || 'per-run-override' })
        : null);
    var legacy = !meta && !config;
    if (!config) {
      config = testedWidths.length
        ? validateLadder(testedWidths, { source: 'legacy-merge-input' })
        : validateLadder('standard', { source: 'legacy-merge-input' });
      config.validation_notes.push(note('legacy-merge-input',
        'Merged from a by-width map without pass metadata; ' +
        'per-width test conditions were not recorded for this data.'));
    }
    var requestedWidths = (meta && meta.requested_widths) ||
      config.widths.slice();
    var failedWidths = (meta && meta.failed_widths) || [];
    var status = opts.status || (meta && meta.status) ||
      (testedWidths.length &&
          testedWidths.length >= requestedWidths.length
        ? 'complete'
        : (testedWidths.length ? 'partial' : 'failed'));

    /* Per-width records: from pass meta when present, synthesized
     * honestly for legacy input. */
    var perWidth;
    if (meta && Array.isArray(meta.per_width) && meta.per_width.length) {
      perWidth = clone(meta.per_width);
    } else {
      perWidth = requestedWidths.map(function (w) {
        var rec = perWidthRecord(w, emulationProfileForWidth(w));
        if (testedWidths.indexOf(w) !== -1) {
          rec.status = 'measured';
          rec.evidence = 'Measured';
          rec.confidence_level = 'Low';
          rec.root_count = (byWidth[w] || []).length;
          rec.reason = 'Measured values are present, but the exact ' +
            'test conditions (actual inner width, scrollbar, ' +
            'settle, scroll state) were not recorded for this ' +
            'legacy merge input.';
          rec.scroll_state = 'not recorded (legacy merge input)';
          rec.state = rec.scroll_state;
        } else if (failedWidths.indexOf(w) !== -1) {
          rec.status = 'failed';
          rec.reason = 'Measurement failed at test width ' + w + 'px.';
        } else {
          rec.status = 'not-tested';
          rec.reason = 'No measurement was supplied for test width ' +
            w + 'px.';
        }
        return rec;
      });
    }
    var perWidthByRequested = {};
    perWidth.forEach(function (rec) {
      perWidthByRequested[rec.requested_width] = rec;
    });

    var baseViewport = baseViewportRecord(blueprint, testedWidths);
    var widestTested = testedWidths.length ? testedWidths[0] : null;
    /* K4: widescreen (>=2400px baseline) is a min-width layer
     * above desktop; its values must never become the desktop
     * reference. The desktop reference is the base capture when
     * it sits in the desktop range, else the widest tested
     * width below the widescreen threshold. */
    var widestDesktopTested = testedWidths.filter(function (w) {
      return w < 2400;
    })[0] || null;
    var baseIsReference = baseViewport.width !== null &&
      baseViewport.width < 2400 &&
      (baseViewport.width > 1024 ||
        widestDesktopTested === null ||
        widestDesktopTested <= baseViewport.width);
    if (status !== 'failed' && status !== 'not-run') {
      if (baseIsReference) {
        baseViewport.desktop_reference_width = baseViewport.width;
        baseViewport.desktop_reference_source = 'base-capture';
      } else if (widestDesktopTested !== null) {
        baseViewport.desktop_reference_width = widestDesktopTested;
        baseViewport.desktop_reference_source = 'widest-tested-width';
      } else {
        baseViewport.desktop_reference_width = null;
        baseViewport.desktop_reference_source = 'not-detected';
      }
    }

    var identityMismatches = 0;
    var rootIdentityMismatches = 0;
    var mismatchesByWidth = {};
    var presence = {};
    function presenceFor(index, selector) {
      var key = String(index);
      if (!presence[key]) {
        presence[key] = {
          root_index: index,
          selector_evidence: selector || null,
          present_widths: [], absent_widths: [],
          identity_held_widths: [], mismatch_widths: [],
          hidden_widths: [],
          evidence: 'Measured', confidence_level: 'Medium'
        };
      }
      if (selector && !presence[key].selector_evidence) {
        presence[key].selector_evidence = selector;
      }
      return presence[key];
    }
    allWidths.forEach(function (w) {
      (byWidth[w] || []).forEach(function (entry) {
        presenceFor(entry.index, entry.selector_evidence)
          .present_widths.push(w);
      });
    });
    /* E4 root identity per width, computed once: a root identity
     * holds only where an entry with agreeing selector evidence
     * was measured. Absent or mismatched widths are boundaries;
     * no diff or change record crosses them. */
    var rootIdentity = {};
    recordsOf(blueprint).forEach(function (record) {
      if (record.root_index === undefined) return;
      var expected = (record.dom_root &&
          record.dom_root.selector_evidence) ||
        (record.root && record.root.selector_evidence);
      var pres = presenceFor(record.root_index, expected);
      var identity = {
        root_index: record.root_index,
        selector_evidence: expected || null,
        held_widths: [], absent_widths: [], mismatch_widths: [],
        hidden_widths: [],
        evidence: 'Measured', confidence_level: 'Medium'
      };
      allWidths.forEach(function (w) {
        var entry = (byWidth[w] || []).filter(function (e) {
          return e.index === record.root_index;
        })[0];
        if (!entry) {
          identity.absent_widths.push(w);
          if (pres.absent_widths.indexOf(w) === -1) {
            pres.absent_widths.push(w);
          }
          return;
        }
        if (entry.selector_evidence && expected &&
            entry.selector_evidence !== expected) {
          identity.mismatch_widths.push(w);
          pres.mismatch_widths.push(w);
          rootIdentityMismatches++;
          mismatchesByWidth[w] = (mismatchesByWidth[w] || 0) + 1;
          return;
        }
        identity.held_widths.push(w);
        pres.identity_held_widths.push(w);
        var state = entry.visibility_state ||
          (entry.measure && entry.measure.visibility_state);
        if (state && state !== 'visible') {
          var hidden = { width: w, state: state,
            hidden_by: entry.hidden_by ||
              (entry.measure && entry.measure.hidden_by) || null };
          identity.hidden_widths.push(hidden);
          pres.hidden_widths.push(hidden);
        }
      });
      rootIdentity[record.root_index] = identity;
      record.responsive_identity = clone(identity);
    });

    var records = recordsOf(blueprint);
    records.forEach(function (record) {
      var rootComp = record.root;
      if (!rootComp || !rootComp.measure ||
          record.root_index === undefined) return;
      var expectedSelector = (record.dom_root &&
          record.dom_root.selector_evidence) ||
        rootComp.selector_evidence;
      presenceFor(record.root_index, expectedSelector);
      if (status === 'failed' || status === 'not-run') return;

      function matchingEntry(width) {
        var list = byWidth[width] || [];
        for (var i = 0; i < list.length; i++) {
          if (list[i].index === record.root_index) {
            var entry = list[i];
            if (entry.selector_evidence && expectedSelector &&
                entry.selector_evidence !== expectedSelector) {
              return { mismatch: true, entry: entry };
            }
            return { entry: entry };
          }
        }
        return {};
      }

      var effective = {};
      var referenceWidth = baseViewport.desktop_reference_width;
      var referenceSource = baseViewport.desktop_reference_source;
      if (referenceSource === 'widest-tested-width') {
        var ref = matchingEntry(referenceWidth);
        if (!ref.entry || !ref.entry.measure || ref.mismatch) {
          /* No trustworthy desktop reference for this root: emit no
           * diffs rather than referencing a narrow base capture. */
          record.responsive_reference = {
            width: null, source: 'not-detected',
            evidence: 'Not Detected',
            confidence_level: 'Not Detected',
            reason: 'No identity-matching measurement at the ' +
              'widest tested width (' + referenceWidth + 'px), and ' +
              'the narrow base capture (' + baseViewport.width +
              'px) must not be assumed to hold desktop values.'
          };
          return;
        }
        MEASURE_PROPS.forEach(function (p) {
          effective[p] = ref.entry.measure[p];
        });
      } else {
        MEASURE_PROPS.forEach(function (p) {
          effective[p] = rootComp.measure[p];
        });
      }
      record.responsive_reference = {
        width: referenceWidth, source: referenceSource,
        evidence: 'Measured', confidence_level: 'Medium',
        note: referenceSource === 'widest-tested-width'
          ? 'Diffs are referenced to measured values at the widest ' +
            'tested width (' + referenceWidth + 'px) because the ' +
            'base capture viewport (' + baseViewport.width +
            'px) is narrow.'
          : 'Diffs are referenced to the base capture viewport (' +
            referenceWidth + 'px).'
      };

      var responsive = {};
      var desktopEffective = {};
      MEASURE_PROPS.forEach(function (p) {
        desktopEffective[p] = effective[p];
      });
      /* E4: walk measured widths from the reference downward.
       * When root identity breaks (absent or selector mismatch),
       * diffs stop; if the same root reappears narrower, that
       * width becomes a fresh baseline and no cross-boundary diff
       * is emitted for it. */
      var identity = rootIdentity[record.root_index];
      var broken = false;
      var boundaryWidths = [];
      var resumedWidths = [];
      allWidths.filter(function (w) {
        if (referenceWidth === null) return true;
        if (w <= referenceWidth) return true;
        /* Device-mode widths above a base reference keep their
         * legacy diff behaviour; non-mode wider samples do not
         * break the diff chain. */
        return MODES.some(function (m) { return m.width === w; }) &&
          testedWidths.indexOf(w) !== -1;
      }).forEach(function (w) {
        var held = !identity ||
          identity.held_widths.indexOf(w) !== -1;
        var mode = MODES.filter(function (m) {
          return m.width === w &&
            testedWidths.indexOf(m.width) !== -1;
        })[0];
        if (!held) {
          if (!broken) boundaryWidths.push(w);
          broken = true;
          return;
        }
        var found = matchingEntry(w);
        if (!found.entry || !found.entry.measure) {
          if (!broken) boundaryWidths.push(w);
          broken = true;
          return;
        }
        if (broken) {
          broken = false;
          resumedWidths.push(w);
          MEASURE_PROPS.forEach(function (p) {
            effective[p] = found.entry.measure[p];
          });
          return;
        }
        if (!mode) return;
        var diff = {};
        MEASURE_PROPS.forEach(function (p) {
          var v = found.entry.measure[p];
          if (v !== undefined && String(v) !== String(effective[p])) {
            diff[p] = v;
            effective[p] = v;
          }
        });
        if (Object.keys(diff).length) responsive[mode.key] = diff;
      });
      if (record.responsive_identity) {
        record.responsive_identity.diff_boundary_widths =
          boundaryWidths;
        record.responsive_identity.diff_resumed_widths =
          resumedWidths;
        record.responsive_identity.note = boundaryWidths.length
          ? 'Root identity broke at test width(s) ' +
            boundaryWidths.join(', ') + 'px; device-mode diffs ' +
            'stop at the boundary instead of guessing across it.'
          : 'Root identity held at every measured width.';
      }
      /* K4 widescreen diff layer: values at >=2400px test
       * widths diff against the desktop reference and live in
       * their own layer, never merged into the desktop base. */
      var wideWidths = allWidths.filter(function (w) {
        return w >= 2400 && testedWidths.indexOf(w) !== -1;
      });
      if (wideWidths.length && referenceWidth !== null) {
        var wideDiff = {};
        wideWidths.forEach(function (w) {
          var foundWide = matchingEntry(w);
          if (!foundWide.entry || !foundWide.entry.measure ||
              foundWide.mismatch) return;
          MEASURE_PROPS.forEach(function (p) {
            var v = foundWide.entry.measure[p];
            if (v !== undefined &&
                String(v) !== String(desktopEffective[p])) {
              wideDiff[p] = v;
            }
          });
        });
        if (Object.keys(wideDiff).length) {
          responsive.widescreen = wideDiff;
        }
      }
      if (Object.keys(responsive).length) {
        rootComp.responsive = responsive;
        record.responsive = responsive;
        record.responsive_variations = responsive;
        if (record.evidence) {
          record.evidence.responsive_variations = 'Measured';
        }
        if (rootComp.detail) rootComp.detail.responsive = responsive;
        if (rootComp.evidence) {
          rootComp.evidence.responsive = 'Measured';
        }
      }
    });
    /* ---- Groups E-H analysis ---- */
    var selection = opts.selection || (meta && meta.selection) ||
      selectKeyComponents(blueprint, opts.selectionOpts);
    var componentsByWidthRaw = opts.componentsByWidth ||
      (meta && meta.components_by_width) ||
      byWidth._components || {};
    var pageGeometryByWidth = opts.pageGeometryByWidth ||
      (meta && meta.page_geometry_by_width) || {};
    perWidth.forEach(function (rec) {
      var w = rec.requested_width;
      if (!rec.page_geometry && pageGeometryByWidth[w]) {
        rec.page_geometry = clone(pageGeometryByWidth[w]);
      }
      if (rec.component_count === null ||
          rec.component_count === undefined) {
        rec.component_count = componentsByWidthRaw[w]
          ? componentsByWidthRaw[w].length : null;
      }
      if (!rec.root_set && meta && meta.root_set_by_width &&
          meta.root_set_by_width[w]) {
        rec.root_set = clone(meta.root_set_by_width[w]);
      }
    });
    var match = matchKeyComponents(selection, componentsByWidthRaw,
      allWidths);
    identityMismatches = rootIdentityMismatches +
      match.identity_mismatches;
    match.mismatches.forEach(function (mismatch) {
      mismatchesByWidth[mismatch.width] =
        (mismatchesByWidth[mismatch.width] || 0) + 1;
    });
    perWidth.forEach(function (rec) {
      rec.identity_mismatches =
        mismatchesByWidth[rec.requested_width] || 0;
    });

    /* F6 caps on stored per-width data: bounded components,
     * properties and child positions, truncation counted. */
    var capCounts = {
      truncated_properties: 0,
      truncated_children_positions: 0,
      truncated_component_entries: 0,
      stored_component_entries: 0
    };
    function trimMeasure(entry) {
      if (!entry.measure) return entry;
      var keys = Object.keys(entry.measure);
      if (keys.length > MEASURE_CAPS.properties_per_entry) {
        var trimmed = {};
        keys.slice(0, MEASURE_CAPS.properties_per_entry)
          .forEach(function (k) { trimmed[k] = entry.measure[k]; });
        capCounts.truncated_properties +=
          keys.length - MEASURE_CAPS.properties_per_entry;
        entry.measure = trimmed;
      }
      if (entry.children_positions &&
          entry.children_positions.children &&
          entry.children_positions.children.length >
            MEASURE_CAPS.children_positions_per_entry) {
        capCounts.truncated_children_positions +=
          entry.children_positions.children.length -
            MEASURE_CAPS.children_positions_per_entry;
        entry.children_positions.children =
          entry.children_positions.children.slice(0,
            MEASURE_CAPS.children_positions_per_entry);
      }
      return entry;
    }
    var keyByWidth = {};
    allWidths.forEach(function (w) {
      var rec = perWidthByRequested[w];
      keyByWidth[w] = [];
      (match.matched_by_width[w] || []).forEach(function (entry) {
        if (entry.is_root) return;
        if (capCounts.stored_component_entries >=
            MEASURE_CAPS.stored_component_entries) {
          capCounts.truncated_component_entries++;
          return;
        }
        var copy = trimMeasure(clone(entry));
        copy.test_width = w;
        copy.actual_width = rec ? rec.actual_width : null;
        copy.evidence = copy.present === false &&
            copy.visibility_state === 'not-detected'
          ? 'Not Detected' : 'Measured';
        copy.confidence_level = rec
          ? rec.confidence_level : 'Low';
        if (copy.present !== false) {
          copy.container_layout = deriveContainerLayout(copy);
        }
        keyByWidth[w].push(copy);
        capCounts.stored_component_entries++;
      });
    });
    var hasComponentData = Object.keys(componentsByWidthRaw).length > 0;
    var keyComponentsRecord = {
      status: status === 'failed' || status === 'not-run'
        ? 'not-detected'
        : (hasComponentData ? 'measured' : 'not-detected'),
      evidence: hasComponentData && status !== 'failed'
        ? 'Measured' : 'Not Detected',
      confidence_level: hasComponentData && status !== 'failed'
        ? 'Medium' : 'Not Detected',
      reason: hasComponentData
        ? null
        : 'No key-component measurements were supplied with ' +
          'this pass (legacy merge input or page-state runner ' +
          'unavailable); roots only were measured.',
      cap: selection.cap,
      candidate_count: selection.candidate_count,
      selected_count: selection.selected_count,
      truncated_count: selection.truncated_count,
      truncation_note: selection.truncation_note,
      selection_rule: selection.selection_rule,
      selection: selection.selection,
      by_width: keyByWidth,
      presence: match.presence,
      identity_mismatches: match.identity_mismatches,
      identity_mismatch_records: match.mismatches,
      note: 'Roots are stored in by_width; key_components.by_width ' +
        'holds the selected non-root components so nothing is ' +
        'stored twice. Selection counts roots plus key ' +
        'components against the cap (owner decision D5).'
    };

    var extraction = opts.authoredMedia ||
      (meta && meta.authored_media_extraction) || null;
    var authoredBuild = buildAuthoredBreakpoints(extraction,
      blueprint);
    var authoredMediaRecord;
    if (extraction) {
      authoredMediaRecord = {
        status: extraction.status || 'captured',
        evidence: extraction.status === 'not-detected'
          ? 'Not Detected' : 'Source',
        confidence_level: extraction.confidence_level || 'Medium',
        reason: extraction.reason || null,
        evidence_scope: 'stylesheet-extraction' +
          (authoredBuild.hifi.status === 'not-run'
            ? ' only; high-fidelity pass did not run, so ' +
              'per-component matched-rule media evidence is ' +
              'absent (absence never blocks standard capture)'
            : ' plus high-fidelity matched-rule media evidence'),
        sheets_total: extraction.sheets_total !== undefined
          ? extraction.sheets_total : null,
        sheets_accessible: extraction.sheets_accessible !== undefined
          ? extraction.sheets_accessible : null,
        sheets_inaccessible:
          extraction.sheets_inaccessible !== undefined
            ? extraction.sheets_inaccessible : null,
        inaccessible_sheets: clone(
          extraction.inaccessible_sheets || []),
        conditional_records: authoredBuild.conditional_records,
        import_rules: clone(extraction.import_rules || []),
        media_rule_count: (extraction.media_rules || []).length,
        root_font_size_px: extraction.root_font_size_px !== undefined
          ? extraction.root_font_size_px : null,
        root_font_size_basis: extraction.root_font_size_basis ||
          'not-detected',
        caps: clone(extraction.caps || null),
        privacy: clone(extraction.privacy || null),
        hifi: authoredBuild.hifi
      };
    } else if (authoredBuild.hifi.media_query_entries > 0) {
      authoredMediaRecord = {
        status: 'partial',
        evidence: 'Source',
        confidence_level: 'Low',
        reason: 'Stylesheet extraction did not run for this ' +
          'pass; authored evidence is limited to high-fidelity ' +
          'matched-rule media queries and is labelled as such.',
        evidence_scope: 'hifi-matched-rules only',
        sheets_total: null, sheets_accessible: null,
        sheets_inaccessible: null, inaccessible_sheets: [],
        conditional_records: authoredBuild.conditional_records,
        import_rules: [],
        media_rule_count: 0,
        root_font_size_px: null,
        root_font_size_basis: 'not-detected',
        caps: null, privacy: null,
        hifi: authoredBuild.hifi
      };
    } else {
      authoredMediaRecord = emptyAuthoredMedia(
        'Authored media-query extraction did not run for this ' +
        'pass (legacy merge input or page-state runner ' +
        'unavailable) and no high-fidelity media evidence ' +
        'exists; authored breakpoints are Not Detected, never ' +
        'derived from test widths.');
      authoredMediaRecord.evidence_scope = 'not-run';
      authoredMediaRecord.conditional_records =
        authoredBuild.conditional_records;
      authoredMediaRecord.hifi = authoredBuild.hifi;
    }

    /* Groups I/J1: classified layout changes, nav modes and
     * base-versus-width comparisons over the Group F data. */
    var recordsMeta = {};
    var headerRecord = null;
    recordsOf(blueprint).forEach(function (record) {
      if (record.root_index !== undefined) {
        recordsMeta[record.root_index] = {
          section_id: record.id, section_type: record.type,
          selector_evidence: (record.dom_root &&
              record.dom_root.selector_evidence) ||
            (record.root && record.root.selector_evidence) || null
        };
      }
      if (record.type === 'header') headerRecord = record;
    });
    var baseValues = {};
    recordsOf(blueprint).forEach(function (record) {
      if (record.root && record.root.measure &&
          record.root_index !== undefined) {
        baseValues['root-' + record.root_index] =
          clone(record.root.measure);
      }
      if (record.root) {
        (function walk(comp) {
          var descriptor = (selection.selection || []).filter(
            function (d) { return d.component_id === comp.id; })[0];
          if (descriptor) {
            var styles = comp.styles || {};
            baseValues[descriptor.key_id] = {
              font_size: styles['font-size'],
              line_height: styles['line-height'],
              letter_spacing: styles['letter-spacing'],
              text_align: styles['text-align'],
              display: styles.display,
              flex_direction: styles['flex-direction'],
              flex_wrap: styles['flex-wrap'],
              gap: styles.gap,
              padding_top: styles['padding-top'],
              padding_bottom: styles['padding-bottom'],
              padding_left: styles['padding-left'],
              padding_right: styles['padding-right'],
              margin_top: styles['margin-top'],
              margin_bottom: styles['margin-bottom'],
              logo_width: comp.bbox ? comp.bbox.width : undefined,
              logo_height: comp.bbox ? comp.bbox.height : undefined,
              logo_x: comp.bbox ? comp.bbox.x : undefined,
              logo_y: comp.bbox ? comp.bbox.y : undefined,
              nav_height: comp.bbox ? comp.bbox.height : undefined
            };
          }
          (comp.children || []).forEach(walk);
        })(record.root);
      }
    });
    if (blueprint.page_geometry &&
        blueprint.page_geometry.horizontal_overflow) {
      baseValues['root-null'] = {
        horizontal_overflow_present:
          !!blueprint.page_geometry.horizontal_overflow.detected
      };
    }
    var layoutDetection = (status === 'failed' ||
        status === 'not-run')
      ? { changes: [], nav_modes: [], base_comparisons: [],
          classification_summary: null }
      : detectLayoutChanges({
          widths: allWidths,
          componentsByWidth: match.matched_by_width,
          rootsByWidth: byWidth,
          pageGeometryByWidth: pageGeometryByWidth,
          rootIdentity: rootIdentity,
          selection: selection,
          visibilityChanges: match.visibility_changes,
          recordsMeta: recordsMeta,
          headerStructure: headerRecord
            ? headerRecord.structure : null,
          headerSectionId: headerRecord ? headerRecord.id : null,
          headerRootIndex: headerRecord
            ? headerRecord.root_index : null,
          baseWidth: baseViewport.width,
          baseValues: baseValues
        });
    var observedChanges = layoutDetection.changes;
    var visibilityChangesFinal = observedChanges.filter(
      function (change) {
        return change.property === 'visibility';
      });
    var extractionIncomplete = !extraction ||
      extraction.status === 'partial' ||
      extraction.status === 'not-detected' ||
      (extraction.sheets_inaccessible || 0) > 0;
    var thresholdBuild = buildThresholds(
      authoredBuild.authored_breakpoints, observedChanges, {
        extractionIncomplete: extractionIncomplete,
        inaccessibleStylesheets: extraction
          ? (extraction.sheets_inaccessible || 0) : null,
        extractionStatus: authoredMediaRecord.status,
        probeWidths: probeWidths,
        widthsNotTested: requestedWidths.filter(function (w) {
          return testedWidths.indexOf(w) === -1;
        }).concat(meta && meta.probe_not_tested_widths
          ? meta.probe_not_tested_widths : []),
        notDetectedReason: extractionIncomplete
          ? 'Authored extraction was incomplete or did not run; ' +
            'thresholds inside inaccessible stylesheets are ' +
            'Not Detected as authored values.'
          : null
      });
    var refinementRecord = meta && meta.refinement
      ? clone(meta.refinement)
      : emptyRefinement(legacy
          ? 'Legacy merge input carries no refinement-probe ' +
            'record; bounded ranges stand as measured.'
          : 'No refinement probes ran in this pass.');
    if (refinementRecord.probes === undefined) {
      refinementRecord.probes = [];
    }
    var analysis = analysisStatus();
    analysis.authored_breakpoints = {
      status: authoredMediaRecord.status,
      evidence: authoredMediaRecord.evidence,
      confidence_level: authoredMediaRecord.confidence_level,
      reason: authoredMediaRecord.reason ||
        (authoredBuild.authored_breakpoints.length +
          ' authored breakpoint record(s) extracted and ' +
          'deduplicated; scope: ' +
          authoredMediaRecord.evidence_scope + '.'),
      viewport_width: extraction
        ? (extraction.viewport_width || null) : null,
      state: 'top-of-page'
    };
    analysis.observed_changes = {
      status: status === 'failed' || status === 'not-run'
        ? 'not-detected' : 'captured',
      evidence: status === 'failed' || status === 'not-run'
        ? 'Not Detected' : 'Measured',
      confidence_level: status === 'failed' || status === 'not-run'
        ? 'Not Detected' : 'Medium',
      reason: status === 'failed' || status === 'not-run'
        ? 'No measured widths, so no layout change could be ' +
          'observed.'
        : observedChanges.length + ' classified observed ' +
          'change record(s) between adjacent tested widths ' +
          '(header/nav, grid/flex, typography, spacing, ' +
          'visibility/overflow, button/form, image, footer); ' +
          'zero means none observed at tested widths, never ' +
          'that none exists.',
      viewport_width: allWidths.length ? allWidths[0] : null,
      state: 'top-of-page'
    };
    analysis.thresholds = {
      status: status === 'failed' || status === 'not-run'
        ? (authoredBuild.authored_breakpoints.length
            ? 'partial' : 'not-detected')
        : 'captured',
      evidence: thresholdBuild.thresholds.length
        ? 'Measured' : 'Not Detected',
      confidence_level: thresholdBuild.thresholds.length
        ? 'Medium' : 'Not Detected',
      reason: thresholdBuild.breakpoint_summary.counts
          .authored_confirmed + ' confirmed, ' +
        thresholdBuild.breakpoint_summary.counts
          .authored_unverified + ' authored-unverified, ' +
        thresholdBuild.breakpoint_summary.counts
          .observed_ranges_without_authored_match +
        ' observed range(s) without authored match, ' +
        thresholdBuild.breakpoint_summary.counts
          .inferred_thresholds + ' inferred. Exact values exist ' +
        'only on confirmed authored thresholds.',
      viewport_width: allWidths.length ? allWidths[0] : null,
      state: 'top-of-page'
    };


    /* Groups K/L/J analysis status. Width screenshots are
     * captured by the Group L engine during the emulation pass
     * when the caller supplies it (popup/service worker do);
     * merge alone records the D4 plan and explicit absence. */
    var elementorModel = baselineDeviceModel(breakpointsSource);
    var mappingBuild = buildElementorMappings({
      changes: observedChanges,
      thresholds: thresholdBuild.thresholds,
      source: breakpointsSource,
      model: elementorModel,
      testedWidths: testedWidths,
      desktopReferenceWidth: baseViewport.desktop_reference_width
    });
    var screenshotPlan = planWidthScreenshots(testedWidths, {
      headerPresent: !!headerRecord
    });
    var priorOpenStates = blueprint.responsive_capture &&
        blueprint.responsive_capture.open_states
      ? clone(blueprint.responsive_capture.open_states)
      : emptyOpenStates();
    var mergedOpenStates = meta && meta.auto_menu_enabled
      ? applyAutoMenuAttempts(blueprint, priorOpenStates,
          meta.auto_menu_attempts || [])
      : priorOpenStates;
    analysis.elementor_mappings = {
      status: status === 'failed' || status === 'not-run'
        ? 'not-detected' : 'captured',
      evidence: status === 'failed' || status === 'not-run'
        ? 'Not Detected' : 'Inferred',
      confidence_level: status === 'failed' || status === 'not-run'
        ? 'Not Detected' : 'Low',
      reason: mappingBuild.mappings.length +
        ' Elementor mapping record(s) against the baseline ' +
        'device model (unverified for the target); confirmed ' +
        'non-aligned thresholds carry a scoped CSS media query ' +
        'recommendation with no CSS generated in Phase 2.',
      viewport_width: allWidths.length ? allWidths[0] : null,
      state: 'top-of-page'
    };
    var existingWidthShots = ((blueprint.screenshots &&
      blueprint.screenshots.entries) || []).filter(function (e) {
        return e.type === 'width-viewport' ||
          e.type === 'width-header';
      });
    analysis.width_screenshots = {
      status: existingWidthShots.length ? 'captured'
        : (screenshotPlan.shots.length ? 'planned' : 'not-planned'),
      evidence: existingWidthShots.length ? 'Measured'
        : 'Not Detected',
      confidence_level: existingWidthShots.length ? 'Medium'
        : 'Not Detected',
      reason: existingWidthShots.length
        ? existingWidthShots.length + ' width screenshot ' +
          'entr(ies) at key tested widths under emulation ' +
          '(owner decision D4).'
        : 'Width screenshot plan recorded for key tested ' +
          'widths (' + screenshotPlan.shots.map(function (shot) {
            return shot.test_width;
          }).join(', ') + 'px); no width shot entry exists yet ' +
          'in this Blueprint, so width screenshots are Not ' +
          'Detected here, never faked from the base viewport.',
      viewport_width: screenshotPlan.shots.length
        ? screenshotPlan.shots[0].test_width : null,
      state: 'top-of-page'
    };
    analysis.open_states = {
      status: mergedOpenStates.status,
      evidence: mergedOpenStates.evidence,
      confidence_level: mergedOpenStates.confidence_level,
      reason: mergedOpenStates.reason,
      viewport_width: null,
      state: null
    };
    /* Per-width device assignment (K2) and nav mode (J1). */
    perWidth.forEach(function (rec) {
      rec.device_assignment = deviceAssignmentForWidth(
        rec.requested_width, elementorModel);
      var navMode = layoutDetection.nav_modes.filter(
        function (n) {
          return n.test_width === rec.requested_width;
        })[0];
      rec.nav_mode = navMode ? navMode.mode : null;
    });

    var modesInfo = {};
    var modes = (breakpointsSource && breakpointsSource.modes) || {};
    Object.keys(modes).forEach(function (k) {
      var m = modes[k];
      modesInfo[k] = {
        label: m.label, suffix: m.suffix || '',
        always_on: m.always_on !== undefined
          ? m.always_on : !!m.is_enabled,
        max_width: m.max_width || m.value || null,
        min_width: m.min_width || null,
        baseline_status: 'unverified-for-target',
        evidence: 'Inferred', confidence_level: 'Low',
        note: 'Baseline Elementor device model from the Knowledge ' +
          'Pack source environment; not verified against the ' +
          'target site (Phase 3 detects the target).'
      };
    });
    var modesMeasured = [], modesSkipped = [];
    MODES.forEach(function (mode) {
      var rec = perWidthByRequested[mode.width];
      if (testedWidths.indexOf(mode.width) !== -1) {
        modesMeasured.push({
          key: mode.key, width: mode.width, status: 'measured',
          evidence: 'Measured',
          confidence_level: rec ? rec.confidence_level : 'Low',
          actual_width: rec ? rec.actual_width : null,
          reason: null
        });
      } else {
        modesSkipped.push({
          key: mode.key, width: mode.width, status: 'skipped',
          evidence: 'Not Detected',
          confidence_level: 'Not Detected', actual_width: null,
          reason: failedWidths.indexOf(mode.width) !== -1
            ? 'Measurement failed at test width ' + mode.width + 'px.'
            : 'Test width ' + mode.width + 'px was not in the ' +
              'ladder actually tested (' +
              (testedWidths.join(', ') || 'none') + 'px).'
        });
      }
    });

    /* K4: widescreen is a min-width layer, measured only when
     * its test width was actually tested. */
    (function () {
      var wideMode = baselineMode(elementorModel, 'widescreen');
      var wideRec = perWidthByRequested[wideMode.value];
      if (testedWidths.indexOf(wideMode.value) !== -1) {
        modesMeasured.unshift({
          key: 'widescreen', width: wideMode.value,
          status: 'measured', evidence: 'Measured',
          confidence_level: wideRec
            ? wideRec.confidence_level : 'Low',
          actual_width: wideRec ? wideRec.actual_width : null,
          reason: null
        });
      } else {
        modesSkipped.unshift({
          key: 'widescreen', width: wideMode.value,
          status: 'skipped', evidence: 'Not Detected',
          confidence_level: 'Not Detected', actual_width: null,
          reason: 'Widescreen test width ' + wideMode.value +
            'px was not tested; widescreen behaviour is Not ' +
            'Detected.'
        });
      }
    })();

    var storedByWidth = {};
    allWidths.forEach(function (w) {
      var rec = perWidthByRequested[w];
      storedByWidth[w] = (byWidth[w] || []).map(function (entry) {
        var copy = trimMeasure(clone(entry));
        copy.test_width = w;
        copy.kind = probeWidths.indexOf(w) !== -1
          ? 'refinement-probe' : 'ladder';
        if (copy.actual_width === undefined ||
            copy.actual_width === null) {
          copy.actual_width = rec ? rec.actual_width : null;
        }
        copy.evidence = 'Measured';
        copy.confidence_level = rec ? rec.confidence_level : 'Low';
        if (copy.children_positions) {
          copy.container_layout = deriveContainerLayout(copy);
        }
        return copy;
      });
    });

    var reason = null;
    if (status === 'cancelled') {
      reason = 'Responsive pass was cancelled; completed test ' +
        'widths (' + (testedWidths.join(', ') || 'none') +
        'px) are kept and the pass is partial, not complete.';
    } else if (status === 'partial') {
      reason = 'Responsive pass measured ' + testedWidths.length +
        ' of ' + requestedWidths.length + ' requested test widths; ' +
        'the rest failed or were not tested (see per_width).';
    } else if (status === 'failed') {
      reason = 'Responsive pass produced no measured test widths; ' +
        'responsive values are Not Detected and were not guessed ' +
        'from the base viewport.';
    }

    var record = {
      status: status,
      evidence: testedWidths.length ? 'Measured' : 'Not Detected',
      confidence_level: status === 'complete' ? 'Medium'
        : (testedWidths.length ? 'Low' : 'Not Detected'),
      reason: reason,
      user_message: status === 'complete' ? null : reason,
      widths: testedWidths.slice(),
      requested_widths: requestedWidths.slice(),
      tested_widths: testedWidths.slice(),
      completed_widths: testedWidths.slice(),
      failed_widths: failedWidths.slice(),
      not_tested_widths: requestedWidths.filter(function (w) {
        return testedWidths.indexOf(w) === -1 &&
          failedWidths.indexOf(w) === -1;
      }),
      ladder: ladderRecord(config),
      emulation_profile: clone(EMULATION_PROFILE),
      base_viewport: baseViewport,
      per_width: perWidth,
      modes: modesInfo,
      modes_measured: modesMeasured,
      modes_skipped: modesSkipped,
      by_width: storedByWidth,
      probe_widths: meta && meta.probe_widths
        ? meta.probe_widths.slice() : probeWidths.slice(),
      probe_tested_widths: probeWidths.slice(),
      probe_failed_widths: meta && meta.probe_failed_widths
        ? meta.probe_failed_widths.slice() : [],
      probe_not_tested_widths: meta && meta.probe_not_tested_widths
        ? meta.probe_not_tested_widths.slice() : [],
      identity_mismatches: identityMismatches,
      root_identity_mismatches: rootIdentityMismatches,
      component_identity_mismatches: match.identity_mismatches,
      root_presence: Object.keys(presence).map(function (k) {
        return presence[k];
      }).sort(function (a, b) { return a.root_index - b.root_index; }),
      failures: meta ? clone(meta.failures || []) : [],
      scroll: meta ? clone(meta.scroll) : null,
      cleanup: meta ? clone(meta.cleanup) : null,
      authored_breakpoints: authoredBuild.authored_breakpoints,
      authored_media: authoredMediaRecord,
      key_components: keyComponentsRecord,
      visibility_changes: visibilityChangesFinal,
      observed_changes: observedChanges,
      thresholds: thresholdBuild.thresholds,
      breakpoint_summary: thresholdBuild.breakpoint_summary,
      refinement: refinementRecord,
      measurement_caps: {
        caps: clone(MEASURE_CAPS),
        selected_components: selection.selected_count,
        candidate_components: selection.candidate_count,
        truncated_components: selection.truncated_count,
        stored_component_entries:
          capCounts.stored_component_entries,
        truncated_component_entries:
          capCounts.truncated_component_entries,
        truncated_properties: capCounts.truncated_properties,
        truncated_children_positions:
          capCounts.truncated_children_positions,
        evidence: 'Measured', confidence_level: 'Medium',
        note: 'Per-width raw data is bounded by these caps; ' +
          'every truncation is counted here, never silent.'
      },
      elementor_mappings: mappingBuild.mappings,
      elementor_baseline: mappingBuild.baseline,
      widescreen: mappingBuild.widescreen,
      nav_modes: layoutDetection.nav_modes,
      base_comparisons: layoutDetection.base_comparisons,
      classification_summary:
        layoutDetection.classification_summary,
      screenshot_plan: screenshotPlan,
      screenshot_refs: [],
      open_states: mergedOpenStates,
      analysis_status: analysis
    };
    record.measurement_caps.responsive_capture_bytes =
      JSON.stringify(record).length;
    if (legacy) record.legacy_merge_input = true;

    var limitation;
    if (status === 'complete') {
      limitation = 'Responsive capture: roots plus ' +
        selection.selected_count + ' selected key component(s) ' +
        'measured at test widths ' + testedWidths.join(', ') +
        ' px (test samples, not authored breakpoints)' +
        (probeWidths.length
          ? ' plus refinement probe width(s) ' +
            probeWidths.join(', ') + ' px either side of ' +
            'authored thresholds'
          : '') +
        ' and merged into Elementor device modes where those ' +
        'widths were tested. Authored breakpoints: ' +
        thresholdBuild.breakpoint_summary.counts
          .authored_confirmed + ' confirmed, ' +
        thresholdBuild.breakpoint_summary.counts
          .authored_unverified + ' authored-unverified; ' +
        observedChanges.length + ' classified observed change ' +
        'record(s) with bounded ranges, ' +
        mappingBuild.mappings.length + ' Elementor mapping ' +
        'record(s) against the baseline device model ' +
        '(unverified for the target). Width screenshots follow ' +
        'the key-width plan in responsive_capture.' +
        'screenshot_plan; open states: ' +
        record.open_states.reason;
    } else if (status === 'cancelled') {
      limitation = 'Responsive pass cancelled: completed test ' +
        'widths (' + (testedWidths.join(', ') || 'none') +
        'px) are kept; this responsive data is partial, not complete.';
    } else if (status === 'partial') {
      limitation = 'Responsive pass partial: measured test widths ' +
        testedWidths.join(', ') + 'px of requested ' +
        requestedWidths.join(', ') +
        'px; failed or untested widths are recorded per width.';
    } else {
      limitation = 'Responsive pass failed: ' + reason;
    }
    var mismatched = perWidth.filter(function (rec) {
      return rec.width_mismatch;
    });
    applyPassState(blueprint, record, limitation);
    attachChangesToSections(blueprint, observedChanges);
    attachScreenshotRefs(blueprint);
    updateResponsiveConfidenceSummary(blueprint);
    refreshQa(blueprint);
    var ladderNotes = (config.validation_notes || []).filter(
      function (n) {
        return ['invalid-width', 'out-of-range-width',
          'duplicate-width', 'redundant-width', 'ladder-cap',
          'empty-ladder-fallback', 'unknown-preset',
          'saved-ladder-unreadable'].indexOf(n.code) !== -1;
      });
    if (ladderNotes.length) {
      blueprint.limitations.push('Responsive ladder validation: ' +
        ladderNotes.map(function (n) { return n.message; })
          .join(' '));
    }
    if (mismatched.length) {
      blueprint.limitations.push('Responsive capture: actual inner ' +
        'width differed from the requested test width at ' +
        mismatched.map(function (rec) {
          return rec.requested_width + 'px requested / ' +
            rec.actual_width + 'px actual';
        }).join(', ') +
        '; values there are labelled with the actual width.');
    }
    if (authoredMediaRecord.sheets_inaccessible) {
      blueprint.limitations.push('Responsive capture: ' +
        authoredMediaRecord.sheets_inaccessible +
        ' stylesheet(s) were inaccessible (cross-origin); their ' +
        'media queries are Not Detected as authored values and ' +
        'were never fetched or guessed.');
    }
    if (identityMismatches) {
      blueprint.limitations.push('Responsive capture: ' +
        identityMismatches + ' identity mismatch(es) across ' +
        'widths were counted and skipped; no measurement was ' +
        'merged onto the wrong element.');
    }
    if (selection.truncated_count) {
      blueprint.limitations.push('Responsive capture: ' +
        selection.truncation_note);
    }
    if (refinementRecord.skipped &&
        refinementRecord.skipped.length) {
      blueprint.limitations.push('Responsive capture: ' +
        refinementRecord.skipped.length +
        ' refinement probe(s) were skipped (cap or range); ' +
        'see responsive_capture.refinement.skipped.');
    }
    return record;
  }

  /*
   * Full pass: measure, then merge. Attach failure records the
   * failed state on the Blueprint and rethrows so callers can show
   * the plain-language message; cancel merges completed widths as
   * a cancelled/partial record and rethrows PF_CANCELLED. The base
   * capture is never discarded by either path.
   */
  /* Group L: merge width/state screenshot entries into the
   * Phase 1 screenshot container without wiping base entries,
   * synthesize explicit Not Detected entries for planned shots
   * that never ran (cancel/failure), then refresh refs. */
  function applyWidthScreenshotEntries(blueprint, entries, plan,
      reason) {
    if (!blueprint.screenshots ||
        !Array.isArray(blueprint.screenshots.entries)) {
      blueprint.screenshots = blueprint.screenshots || {};
      blueprint.screenshots.entries =
        blueprint.screenshots.entries || [];
    }
    var byId = {};
    blueprint.screenshots.entries.forEach(function (e) {
      byId[e.id] = e;
    });
    (entries || []).forEach(function (entry) {
      if (byId[entry.id]) {
        blueprint.screenshots.entries[
          blueprint.screenshots.entries.indexOf(byId[entry.id])] =
          entry;
      } else {
        blueprint.screenshots.entries.push(entry);
      }
      byId[entry.id] = entry;
    });
    (plan && plan.shots || []).forEach(function (shot) {
      if (!byId[shot.id]) {
        var nd = {
          id: shot.id, type: shot.type,
          status: 'not-detected', evidence: 'Not Detected',
          confidence_level: 'Not Detected',
          method: null,
          viewport: { width: shot.test_width,
            height: shot.test_width <= 767 ? 800 : 900,
            device_pixel_ratio: 1 },
          test_width: shot.test_width,
          section_id: null, component_id: null,
          bbox: null, crop: null, image: null, storage: null,
          normalization_ref: null, seams: [],
          sticky_interference: null, captured_at: null,
          reason: reason || 'Planned width screenshot was not ' +
            'captured; recorded Not Detected, never faked from ' +
            'another width.'
        };
        blueprint.screenshots.entries.push(nd);
        byId[shot.id] = nd;
      }
    });
    var widthEntries = blueprint.screenshots.entries.filter(
      function (e) {
        return e.type === 'width-viewport' ||
          e.type === 'width-header';
      });
    var captured = widthEntries.filter(function (e) {
      return e.status === 'captured' ||
        e.status === 'captured-not-stored';
    });
    var rc = blueprint.responsive_capture;
    if (rc && rc.analysis_status) {
      rc.analysis_status.width_screenshots = {
        status: captured.length
          ? (captured.length === widthEntries.length
              ? 'captured' : 'partial')
          : 'not-detected',
        evidence: captured.length ? 'Measured' : 'Not Detected',
        confidence_level: captured.length ? 'Medium'
          : 'Not Detected',
        reason: captured.length + ' of ' + widthEntries.length +
          ' planned key-width screenshot(s) captured under ' +
          'emulation (owner decision D4: viewport plus header ' +
          'at key tested widths only).',
        viewport_width: widthEntries.length
          ? widthEntries[0].test_width : null,
        state: 'top-of-page'
      };
    }
    attachScreenshotRefs(blueprint);
    updateResponsiveConfidenceSummary(blueprint);
    refreshQa(blueprint);
    return widthEntries;
  }

  async function captureWidths(tabId, runInPage, blueprint,
      breakpointsSource, opts) {
    opts = opts || {};
    /* E1 selection from the captured structure (D5 cap). */
    var selection = opts.selection ||
      selectKeyComponents(blueprint, opts.selectionOpts);
    /* G1 authored extraction first: it needs no debugger, so the
     * standard capture stays useful without one, and its
     * thresholds plan the H3 refinement probes. A failure here is
     * recorded Not Detected and never blocks the ladder. */
    var extraction = opts.authoredMediaData ||
      opts.authoredMedia || null;
    if (!extraction && opts.authoredMedia !== false &&
        runnerSupportsPageState(runInPage)) {
      try {
        extraction = await runInPage(tabId,
          'responsive-authored-media', {});
      } catch (extractErr) {
        extraction = {
          status: 'not-detected',
          evidence: 'Not Detected',
          confidence_level: 'Not Detected',
          reason: 'Authored media-query extraction failed (' +
            extractErr.message + '); authored breakpoints are ' +
            'Not Detected and were not derived from test widths.',
          viewport_width: null, state: 'top-of-page',
          root_font_size_px: null,
          root_font_size_basis: 'not-detected',
          sheets_total: null, sheets_accessible: null,
          sheets_inaccessible: null, inaccessible_sheets: [],
          media_rules: [], conditional_rules: [],
          import_rules: [], caps: null, privacy: null
        };
      }
    }
    var ladderConfig = opts.ladderConfig ||
      await resolveLadderConfig(opts);
    var preliminary = buildAuthoredBreakpoints(extraction,
      blueprint);
    var refinementPlan = opts.refinementProbes === false
      ? null
      : planRefinementProbes(preliminary.authored_breakpoints,
          ladderConfig.widths, { cap: opts.probeCap });
    var headerPresent = recordsOf(blueprint).some(
      function (r) { return r.type === 'header'; });
    var shotPlan = planWidthScreenshots(ladderConfig.widths, {
      headerPresent: headerPresent
    });
    var passOpts = Object.assign({}, opts, {
      ladderConfig: ladderConfig,
      selection: selection,
      keyComponents: selection.selection,
      authoredMedia: extraction,
      refinementPlan: refinementPlan
    });
    if (opts.captureWidthScreenshots) {
      passOpts.onWidthMeasured = function (width, rec, ctx) {
        var shots = shotPlan.shots.filter(function (shot) {
          return shot.test_width === width;
        });
        if (!shots.length) return Promise.resolve([]);
        return opts.captureWidthScreenshots(width, shots,
          Object.assign({}, ctx, { blueprint: blueprint }));
      };
    }
    var result;
    try {
      result = await measureWidthsDetailed(tabId, runInPage,
        passOpts);
    } catch (err) {
      if (err.code === 'PF_CANCELLED') {
        mergeResponsive(blueprint, err.by_width || {},
          breakpointsSource, {
            meta: err.responsive_meta, status: 'cancelled',
            selection: selection, authoredMedia: extraction
          });
        if (opts.captureWidthScreenshots) {
          applyWidthScreenshotEntries(blueprint,
            ((err.responsive_meta &&
              err.responsive_meta.width_screenshot_entries) || [])
              .concat((err.responsive_meta &&
                err.responsive_meta
                  .auto_menu_screenshot_entries) || []),
            shotPlan,
            'Responsive pass was cancelled before this planned ' +
            'width screenshot ran; recorded Not Detected.');
        } else if (err.responsive_meta &&
            (err.responsive_meta.auto_menu_screenshot_entries ||
              []).length) {
          applyWidthScreenshotEntries(blueprint,
            err.responsive_meta.auto_menu_screenshot_entries,
            { shots: [] }, null);
        }
      } else {
        recordResponsiveFailure(blueprint, err, {
          meta: err.responsive_meta,
          selection: selection, authoredMedia: extraction
        });
      }
      throw err;
    }
    mergeResponsive(blueprint, result.by_width, breakpointsSource,
      { meta: result.meta, selection: selection,
        authoredMedia: extraction });
    if (opts.captureWidthScreenshots) {
      applyWidthScreenshotEntries(blueprint,
        (result.meta.width_screenshot_entries || []).concat(
          result.meta.auto_menu_screenshot_entries || []),
        shotPlan,
        'Planned width screenshot did not run (its test width ' +
        'failed or was not tested); recorded Not Detected.');
    } else if ((result.meta.auto_menu_screenshot_entries ||
        []).length) {
      applyWidthScreenshotEntries(blueprint,
        result.meta.auto_menu_screenshot_entries,
        { shots: [] }, null);
    }
    result.by_width._meta = result.meta;
    return result.by_width;
  }


  /* Phase 2 Group O: interface shaping shared by popup and pill.
   * Copies of responsiveScanSummaryLines and
   * responsiveCompletionSummary live in popup.js and pill/pill.js
   * (separate contexts); keep the copies identical. A test width
   * is never called a breakpoint in any of this wording. */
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
    if (!widths.length) widths = PRESETS.standard.widths.slice();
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

  /* O2: validate ladder input before a run/save. Any dropped width
   * (invalid, out of range, duplicate, redundant, over cap) rejects
   * the whole input with the recorded reasons, so the UI never
   * silently runs a different ladder than the user typed. */
  function ladderSettingsState(input) {
    var config = validateLadder(input, { source: 'settings-ui' });
    var messages = config.validation_notes.map(function (n) {
      return n.message;
    });
    var ok = config.widths.length > 0 &&
      config.dropped_widths.length === 0;
    if (ok && !messages.length) {
      messages = ['Ladder ready: ' + config.widths.join(', ') +
        ' px test samples (not breakpoints).'];
    } else if (ok) {
      messages.push('Ladder ready: ' + config.widths.join(', ') +
        ' px test samples (not breakpoints).');
    } else if (!messages.length) {
      messages = ['Ladder rejected: no usable test widths.'];
    }
    return {
      ok: ok,
      config: config,
      widths: config.widths.slice(),
      messages: messages,
      summary_lines: responsiveScanSummaryLines(config)
    };
  }

  /* O3: completion summary in plain language. */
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

  var PixelForgeResponsive = {
    WIDTHS: WIDTHS,
    ELEMENTOR_WIDTHS: ELEMENTOR_WIDTHS,
    PRESETS: PRESETS,
    MODES: MODES,
    MEASURE_PROPS: MEASURE_PROPS,
    LADDER_LIMITS: LADDER_LIMITS,
    LADDER_STORAGE_KEY: LADDER_STORAGE_KEY,
    EMULATION_PROFILE: EMULATION_PROFILE,
    TEST_WIDTH_NOTE: TEST_WIDTH_NOTE,
    validateLadder: validateLadder,
    normalizeLadderConfig: normalizeLadderConfig,
    ladderRecord: ladderRecord,
    saveLadderSetting: saveLadderSetting,
    loadLadderSetting: loadLadderSetting,
    resolveLadderConfig: resolveLadderConfig,
    emulationProfileForWidth: emulationProfileForWidth,
    profileForWidth: emulationProfileForWidth,
    userMessageForFailure: userMessageForFailure,
    isDebuggerGoneError: isDebuggerGoneError,
    debuggerAttach: debuggerAttach,
    debuggerCommand: debuggerCommand,
    debuggerDetach: debuggerDetach,
    measureWidths: measureWidths,
    measureWidthsDetailed: measureWidthsDetailed,
    mergeResponsive: mergeResponsive,
    captureWidths: captureWidths,
    responsiveNotRunRecord: responsiveNotRunRecord,
    recordResponsiveNotRun: recordResponsiveNotRun,
    recordResponsiveFailure: recordResponsiveFailure,
    KEY_COMPONENT_CAP: KEY_COMPONENT_CAP,
    PROBE_CAP: PROBE_CAP,
    MEASURE_CAPS: MEASURE_CAPS,
    CHANGE_TOLERANCE: CHANGE_TOLERANCE,
    selectKeyComponents: selectKeyComponents,
    anchorAgreement: anchorAgreement,
    matchKeyComponents: matchKeyComponents,
    deriveContainerLayout: deriveContainerLayout,
    parseMediaQuery: parseMediaQuery,
    buildAuthoredBreakpoints: buildAuthoredBreakpoints,
    collectHifiMediaEvidence: collectHifiMediaEvidence,
    detectObservedChanges: detectObservedChanges,
    computeChangeRanges: computeChangeRanges,
    buildThresholds: buildThresholds,
    planRefinementProbes: planRefinementProbes,
    planBisectProbes: planBisectProbes,
    KEY_SCREENSHOT_WIDTHS: KEY_SCREENSHOT_WIDTHS,
    BASELINE_DEVICE_MODES: BASELINE_DEVICE_MODES,
    baselineDeviceModel: baselineDeviceModel,
    deviceModeForWidth: deviceModeForWidth,
    deviceAssignmentForWidth: deviceAssignmentForWidth,
    inheritanceAwareDiffs: inheritanceAwareDiffs,
    detectLayoutChanges: detectLayoutChanges,
    deriveNavModes: deriveNavModes,
    attachChangesToSections: attachChangesToSections,
    buildElementorMappings: buildElementorMappings,
    planWidthScreenshots: planWidthScreenshots,
    attachScreenshotRefs: attachScreenshotRefs,
    applyWidthScreenshotEntries: applyWidthScreenshotEntries,
    emptyOpenStates: emptyOpenStates,
    applyOpenStateCapture: applyOpenStateCapture,
    captureOpenState: captureOpenState,
    captureAutoMenuAtWidth: captureAutoMenuAtWidth,
    autoMenuAttemptSummary: autoMenuAttemptSummary,
    applyAutoMenuAttempts: applyAutoMenuAttempts,
    redactSelectorText: redactSelectorText,
    redactQueryText: redactQueryText,
    fingerprintOfComponent: fingerprintOfComponent,
    updateResponsiveConfidenceSummary:
      updateResponsiveConfidenceSummary,
    responsiveScanSummaryLines: responsiveScanSummaryLines,
    ladderSettingsState: ladderSettingsState,
    responsiveCompletionSummary: responsiveCompletionSummary
  };
  root.PixelForgeResponsive = PixelForgeResponsive;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeResponsive;
  }
})(typeof window !== 'undefined' ? window : globalThis);

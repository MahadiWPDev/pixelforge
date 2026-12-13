/*
 * PixelForge service worker.
 *
 * Receives capture results from the click-to-pick section picker and
 * the pill bar. The popup closes as soon as the user clicks on the
 * page, so the picker in content/capture.js cannot return its
 * Blueprint to the popup. It sends it here instead; the worker runs
 * the Group P screenshot pass for that tab and stores the Blueprint
 * plus screenshot bytes in IndexedDB (capture-store.js, D2), where
 * popup.js picks it up on the next open. A small meta record in
 * chrome.storage.local tells an open popup that a capture landed.
 * Also serves PF_GET_CAPTURE / PF_CLEAR_CAPTURE for the pill bar,
 * which runs in page context and must not touch IndexedDB itself
 * (there it would belong to the visited site's origin).
 *
 * Message catalogue (Group S3; every payload that stores data is
 * validated first, B6):
 *   PF_CAPTURE_PROGRESS  progress for popup/pill status; never stored
 *   PF_PRE_CAPTURE_SHOT  pill asks for the pre-scroll viewport shot
 *                        (popup parity); held in memory per tab,
 *                        consumed by the next capture result
 *   PF_CAPTURE_RESULT    {blueprint} picker/pill capture; validated,
 *                        screenshot pass, stored, badge set
 *   PF_CAPTURE_ERROR     {error} picker failure note
 *   PF_GET_TARGET_PROFILE / PF_SAVE_TARGET_PROFILE /
 *   PF_SAVE_TARGET_DETECTION / PF_CLEAR_TARGET_PROFILE
 *                        Phase 3 Group N target profile contract:
 *                        validated before store, corrupt payloads
 *                        rejected with the prior profile kept
 *   PF_GET_CAPTURE       pill reads the stored Blueprint
 *   PF_CLEAR_CAPTURE     D8 clear: Blueprint, screenshots, compare
 *                        marks and the stored target profile with
 *                        any designated-page detection (Phase 3 O2)
 *   PF_CANCEL_SCREENSHOTS / PF_CANCEL_RESPONSIVE_SCAN  D3 cancel
 *                        flags (PF_CANCEL_BREAKPOINTS kept as alias)
 *   PF_ENSURE_CAPTURE / PF_INJECT_PROMPT_STACK /
 *   PF_RUN_RESPONSIVE_SCAN  named Responsive Scan (Phase 2 O1/O4;
 *                        PF_RUN_BREAKPOINTS kept as alias), optional
 *                        ladder_override validated before the run;
 *                        response carries widths, status and the
 *                        plain-language completion_summary
 *   PF_GET_RESPONSIVE_LADDER  saved ladder + pre-run summary lines
 *                        for the pill bar (O1/O2)
 * Responsive Scan includes auto-menu: at collapsed-nav widths
 * only a confidently identified menu toggle is clicked, the open
 * menu captured, then closed and verified (owner 2026-12-10).
 *
 * Storage keys (retention per D8: kept until overwritten by a newer
 * capture or deleted by Clear Stored Capture; no expiry, nothing
 * leaves the device):
 *   IndexedDB "pixelforge": blueprints/last, screenshots/<ref>
 *   chrome.storage.local: pf_last_capture (legacy fallback copy),
 *     pf_last_capture_meta (capture-landed bell for an open popup),
 *     pf_last_capture_error, pixelforge.targetProfile.v1 (Phase 3
 *     Group N target profile + designated-page detection, cleared
 *     by Clear Target Profile or by Clear Stored Capture, O2),
 *     pf_shot_source/pf_shot_clone (manual
 *     compare marks), pf_hifi, pf_responsive_ladder (Phase 2 C3 saved test-width
 *     ladder), pf_wp_url/pf_wp_token (deferred
 *     WordPress settings, kept across clear).
 * Badge behaviour is deliberate: "1" means a picker/pill capture
 * was stored while the popup was closed; opening the popup and
 * loading it, or clearing the capture, removes the badge. Popup
 * captures do not set it because the user is already looking at
 * the result.
 */
'use strict';

/* Group P/Q modules. Guarded so Node vm tests can load this file
 * without a worker global; in Chrome importScripts always exists. */
if (typeof importScripts === 'function' &&
    typeof PixelForgeCaptureStore === 'undefined') {
  try {
    importScripts('../privacy.js', '../asset-library.js', '../hifi.js',
      '../css-translation.js', '../capture-store.js',
      '../capture-qa.js', '../screenshots.js',
      '../target-ui.js');
  } catch (e) { /* storage falls back to chrome.storage.local */ }
}

var LAST_CAPTURE_KEY = 'pf_last_capture';
var LAST_ERROR_KEY = 'pf_last_capture_error';

/* Schema-version acceptance (Phase 1 B5, owner decision D1): additive
 * fields ship under "1.0"; old-shape and new-shape "1.0" Blueprints
 * are both accepted, a future additive 1.x is accepted, a breaking
 * 2.x or garbled version is not. Copied into popup.js, pill/pill.js
 * and content/capture.js; keep the copies identical. */
function acceptsSchemaVersion(version) {
  return typeof version === 'string' && /^1\.\d+$/.test(version);
}

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/* Blueprint validation before storage (Phase 1 B6, audit G12 flag 4).
 * Required keys are the core capture shape every accepted "1.0"
 * Blueprint carries (old shape included, per D1); the Phase 1
 * additive containers are type-checked when present so a corrupt
 * payload cannot overwrite a good stored capture. This mirrors the
 * required/type rules in schemas/blueprint.schema.json; the full
 * schema is validated in Node tests, not shipped to the worker. */
function validateBlueprint(blueprint) {
  var errors = [];
  if (!isPlainObject(blueprint)) {
    return { ok: false, errors: ['blueprint is not an object'] };
  }
  if (!acceptsSchemaVersion(blueprint.schema_version)) {
    errors.push('schema_version missing or not an accepted 1.x version');
  }
  if (typeof blueprint.capture_id !== 'string' || !blueprint.capture_id) {
    errors.push('capture_id missing or not a non-empty string');
  }
  if (!isPlainObject(blueprint.source) ||
      typeof blueprint.source.url !== 'string') {
    errors.push('source missing or source.url is not a string');
  }
  if (!Array.isArray(blueprint.viewports)) {
    errors.push('viewports missing or not an array');
  }
  if (!isPlainObject(blueprint.design_tokens)) {
    errors.push('design_tokens missing or not an object');
  }
  if (!Array.isArray(blueprint.assets)) {
    errors.push('assets missing or not an array');
  }
  if (!(blueprint.header === null || isPlainObject(blueprint.header))) {
    errors.push('header is neither null nor an object');
  }
  if (!(blueprint.footer === null || isPlainObject(blueprint.footer))) {
    errors.push('footer is neither null nor an object');
  }
  if (!Array.isArray(blueprint.pages) || !blueprint.pages.length ||
      !blueprint.pages.every(function (page) {
        return isPlainObject(page) && Array.isArray(page.sections);
      })) {
    errors.push('pages missing, empty, or a page has no sections array');
  }
  if (!Array.isArray(blueprint.limitations) ||
      !blueprint.limitations.every(function (item) {
        return typeof item === 'string';
      })) {
    errors.push('limitations missing or not an array of strings');
  }
  if ('capture_status' in blueprint &&
      ['complete', 'partial', 'cancelled'].indexOf(blueprint.capture_status) === -1) {
    errors.push('capture_status present but not complete/partial/cancelled');
  }
  ['capture_environment', 'page_geometry', 'fonts', 'interactions',
   'overlays', 'screenshots', 'elementor_environment',
   'elementor_knowledge_version', 'mapping_decisions',
   'css_translations', 'exports', 'confidence_summary',
   'capture_record', 'capture_qa'].forEach(function (key) {
    if (key in blueprint && !isPlainObject(blueprint[key])) {
      errors.push(key + ' present but not an object');
    }
  });
  if (isPlainObject(blueprint.screenshots) &&
      'entries' in blueprint.screenshots &&
      !Array.isArray(blueprint.screenshots.entries)) {
    errors.push('screenshots.entries present but not an array');
  }
  if ('responsive_capture' in blueprint &&
      !isPlainObject(blueprint.responsive_capture)) {
    errors.push('responsive_capture present but not an object');
  }
  if (isPlainObject(blueprint.responsive_capture) &&
      'status' in blueprint.responsive_capture &&
      ['not-run', 'failed', 'partial', 'cancelled', 'complete']
        .indexOf(blueprint.responsive_capture.status) === -1) {
    errors.push('responsive_capture.status is not a known pass state');
  }
  /* O4: Group B responsive inner shapes validated on store, so a
   * corrupt responsive payload cannot overwrite a good capture.
   * Legacy responsive records (widths/status only) still pass:
   * every inner check applies only when the field is present. */
  if (isPlainObject(blueprint.responsive_capture)) {
    var rc = blueprint.responsive_capture;
    ['widths', 'requested_widths', 'tested_widths',
     'completed_widths', 'failed_widths', 'not_tested_widths',
     'probe_widths', 'probe_tested_widths'].forEach(function (key) {
      if (key in rc && (!Array.isArray(rc[key]) ||
          !rc[key].every(function (w) {
            return typeof w === 'number' && isFinite(w);
          }))) {
        errors.push('responsive_capture.' + key +
          ' present but not an array of numbers');
      }
    });
    ['per_width', 'authored_breakpoints', 'observed_changes',
     'thresholds', 'elementor_mappings', 'nav_modes',
     'screenshot_refs', 'modes_measured', 'modes_skipped',
     'visibility_changes', 'base_comparisons', 'failures',
     'root_presence'].forEach(function (key) {
      if (key in rc && !Array.isArray(rc[key])) {
        errors.push('responsive_capture.' + key +
          ' present but not an array');
      }
    });
    ['ladder', 'breakpoint_summary', 'authored_media',
     'key_components', 'open_states', 'analysis_status',
     'screenshot_plan', 'elementor_baseline', 'widescreen',
     'refinement', 'emulation_profile', 'base_viewport',
     'measurement_caps'].forEach(function (key) {
      if (key in rc && rc[key] !== null &&
          !isPlainObject(rc[key])) {
        errors.push('responsive_capture.' + key +
          ' present but not an object');
      }
    });
    if ('classification_summary' in rc &&
        rc.classification_summary !== null &&
        !isPlainObject(rc.classification_summary)) {
      errors.push('responsive_capture.classification_summary ' +
        'present but not an object or null');
    }
    if ('identity_mismatches' in rc &&
        typeof rc.identity_mismatches !== 'number') {
      errors.push('responsive_capture.identity_mismatches ' +
        'present but not a number');
    }
    (Array.isArray(rc.thresholds) ? rc.thresholds : [])
      .forEach(function (t, i) {
        if (!isPlainObject(t) ||
            ['confirmed', 'bounded', 'inferred']
              .indexOf(t.status) === -1) {
          errors.push('responsive_capture.thresholds[' + i +
            '] status is not confirmed/bounded/inferred');
        } else if (t.status === 'confirmed' &&
            typeof t.exact_value !== 'number') {
          errors.push('responsive_capture.thresholds[' + i +
            '] confirmed without a numeric exact_value');
        } else if (t.status !== 'confirmed' &&
            t.exact_value !== null && t.exact_value !== undefined) {
          errors.push('responsive_capture.thresholds[' + i + '] ' +
            t.status + ' carries an exact_value; exact values ' +
            'exist only on confirmed authored thresholds');
        }
        if (isPlainObject(t) && 'evidence' in t &&
            ['Source', 'Measured', 'Inferred', 'Not Detected']
              .indexOf(t.evidence) === -1) {
          errors.push('responsive_capture.thresholds[' + i +
            '] evidence is not a known label');
        }
      });
    (Array.isArray(rc.observed_changes) ? rc.observed_changes : [])
      .forEach(function (change, i) {
        if (!isPlainObject(change) ||
            typeof change.last_width_before !== 'number' ||
            typeof change.first_width_after !== 'number') {
          errors.push('responsive_capture.observed_changes[' + i +
            '] lacks numeric bounded widths');
        } else if ('exact_value' in change &&
            change.exact_value !== null &&
            change.exact_value !== undefined) {
          errors.push('responsive_capture.observed_changes[' + i +
            '] carries an exact_value from bounded evidence');
        }
      });
    (Array.isArray(rc.elementor_mappings)
      ? rc.elementor_mappings : []).forEach(function (m, i) {
      if (!isPlainObject(m) ||
          ['native-device-override', 'scoped-css-media-query',
           'flagged-straddling-device-boundary',
           'fluid-value-no-device-override']
            .indexOf(m.recommendation) === -1) {
        errors.push('responsive_capture.elementor_mappings[' + i +
          '] recommendation is not a known mapping outcome');
      } else if (m.css_generated) {
        errors.push('responsive_capture.elementor_mappings[' + i +
          '] claims CSS was generated in Phase 2');
      } else if (m.baseline_status !== undefined &&
          m.baseline_status !== 'unverified-for-target') {
        errors.push('responsive_capture.elementor_mappings[' + i +
          '] baseline_status is not unverified-for-target');
      }
    });
    (Array.isArray(rc.per_width) ? rc.per_width : [])
      .forEach(function (rec, i) {
        if (!isPlainObject(rec) ||
            typeof rec.requested_width !== 'number' ||
            ['measured', 'failed', 'not-tested']
              .indexOf(rec.status) === -1) {
          errors.push('responsive_capture.per_width[' + i +
            '] lacks a numeric requested_width or known status');
        }
      });
    if (isPlainObject(rc.open_states)) {
      if ('captures' in rc.open_states &&
          !Array.isArray(rc.open_states.captures)) {
        errors.push('responsive_capture.open_states.captures ' +
          'present but not an array');
      }
      (Array.isArray(rc.open_states.captures)
        ? rc.open_states.captures : []).forEach(function (c, i) {
        if (!isPlainObject(c)) return;
        if (c.extension_clicked || c.synthetic_events_dispatched) {
          /* Only auto-menu captures may claim a click, and only
           * with confident detection evidence recorded. */
          var detection = c.detection || {};
          if (c.method !== 'auto-toggle' ||
              detection.status !== 'confident' ||
              !detection.selected) {
            errors.push('responsive_capture.open_states.' +
              'captures[' + i + '] claims a click without ' +
              'method auto-toggle and confident toggle ' +
              'detection evidence');
          }
        }
        if (c.method === 'auto-toggle' &&
            c.close_verified !== true &&
            c.status === 'captured') {
          errors.push('responsive_capture.open_states.' +
            'captures[' + i + '] is auto-toggle captured but ' +
            'close was not verified');
        }
      });
      if (rc.open_states.extension_clicked &&
          !(Array.isArray(rc.open_states.captures) &&
            rc.open_states.captures.some(function (c) {
              return isPlainObject(c) &&
                c.method === 'auto-toggle' &&
                c.extension_clicked;
            }))) {
        errors.push('responsive_capture.open_states claims the ' +
          'extension clicked without an auto-toggle capture');
      }
    }
    if (isPlainObject(rc.ladder) && 'widths' in rc.ladder &&
        !Array.isArray(rc.ladder.widths)) {
      errors.push('responsive_capture.ladder.widths present but ' +
        'not an array');
    }
  }
  if ('landmark_detection' in blueprint &&
      !(blueprint.landmark_detection === null ||
        isPlainObject(blueprint.landmark_detection))) {
    errors.push('landmark_detection present but not an object or null');
  }
  /* Phase 3 F7: recorded mapping decisions validated on store, so a
   * malformed decision payload cannot overwrite a good capture.
   * The Phase 1 placeholder shape (status not-yet-produced /
   * unverified) still passes unchanged. */
  if (isPlainObject(blueprint.mapping_decisions) &&
      blueprint.mapping_decisions.status === 'recorded') {
    var md = blueprint.mapping_decisions;
    if (md.kind !== 'derived' || !Array.isArray(md.decisions) ||
        md.decision_count !== (Array.isArray(md.decisions)
          ? md.decisions.length : -1) ||
        typeof md.pack_version !== 'string' || !md.pack_version ||
        ['unverified-for-target', 'declared', 'verified',
         'declared-and-detected']
          .indexOf(md.target_status) === -1) {
      errors.push('mapping_decisions recorded shape is malformed ' +
        '(kind/decisions/decision_count/pack_version/target_status)');
    }
    (Array.isArray(md.decisions) ? md.decisions : [])
      .forEach(function (d, i) {
        var where = 'mapping_decisions.decisions[' + i + ']';
        if (!isPlainObject(d) || typeof d.id !== 'string' ||
            !isPlainObject(d.component_ref) ||
            !Array.isArray(d.checks) || d.checks.length !== 6 ||
            !isPlainObject(d.chosen) ||
            ['widget', 'container-pattern', 'combination',
             'addon-discussion'].indexOf(d.chosen.kind) === -1 ||
            d.chosen.widget === 'html' ||
            !Array.isArray(d.capability_claims) ||
            !Array.isArray(d.rejected_alternatives) ||
            !Array.isArray(d.unsupported_properties) ||
            typeof d.pack_version !== 'string' ||
            !d.pack_version ||
            !isPlainObject(d.target_availability) ||
            !d.target_availability.status ||
            !d.target_availability.source ||
            ['High', 'Medium', 'Low', 'Not Detected']
              .indexOf(d.confidence) === -1 ||
            ['Source', 'Measured', 'Inferred', 'Not Detected']
              .indexOf(d.evidence) === -1) {
          errors.push(where + ' is a malformed decision record');
          return;
        }
        d.checks.forEach(function (check, j) {
          if (!isPlainObject(check) || check.step !== j + 1 ||
              ['pass', 'fail', 'not-applicable', 'gap']
                .indexOf(check.outcome) === -1 ||
              typeof check.detail !== 'string' || !check.detail) {
            errors.push(where + '.checks[' + j + '] is malformed ' +
              'or silently skipped');
          }
        });
        /* Phase 3 K1/L4: an addon recommendation without its
         * justification (catalogue entry, trigger evidence,
         * failed native check, category, cost, fallback,
         * assumed_installed false, example-only brands) is
         * malformed and cannot overwrite a good capture. */
        if (d.addon_justification !== null &&
            d.addon_justification !== undefined) {
          var addon = d.addon_justification;
          if (!isPlainObject(addon) ||
              ['mega-menu-panel', 'conditional-form-logic',
               'form-without-pro', 'search-without-pro',
               'login-without-pro', 'slider-beyond-native',
               'absence-widget'].indexOf(addon.catalogue_id) ===
                -1 ||
              addon.status !== 'justified' ||
              !addon.capability_gap || !addon.feature_needed ||
              !addon.category || !addon.dependency_cost ||
              !addon.fallback || !addon.no_addon_fallback ||
              addon.assumed_installed !== false ||
              !Array.isArray(addon.trigger_evidence) ||
              !addon.trigger_evidence.length ||
              !Array.isArray(addon.native_checks_failed) ||
              !addon.native_checks_failed.length ||
              addon.native_checks_failed.some(function (c) {
                return !isPlainObject(c) ||
                  [1, 2, 3, 4, 5, 6].indexOf(c.step) === -1 ||
                  !c.detail;
              }) ||
              (addon.examples || []).some(function (example) {
                return !isPlainObject(example) ||
                  example.role !== 'example-only' ||
                  example.verified !== false;
              }) ||
              !isPlainObject(d.dependency_record) ||
              d.dependency_record.assumed_installed !== false ||
              !d.dependency_record.fallback) {
            errors.push(where + '.addon_justification is ' +
              'malformed or unjustified (K1)');
          }
        }
      });
  } else if (isPlainObject(blueprint.mapping_decisions) &&
      ['not-yet-produced', 'unverified']
        .indexOf(blueprint.mapping_decisions.status) === -1) {
    errors.push('mapping_decisions status is neither the ' +
      'placeholder nor recorded');
  }
  /* Phase 3 H1/H3 + I3: recorded target environment validated
   * on store. Declared facts stay user-declared/Inferred;
   * detected fields are designated-page presence only
   * (Measured/Inferred, never Not Detected evidence dressed as
   * detection); export fields stay user-provided-export/
   * Inferred. A baseline presented as verified for the target
   * is malformed and cannot overwrite a good capture. The
   * Phase 1 placeholder still passes. */
  if (isPlainObject(blueprint.elementor_environment) &&
      blueprint.elementor_environment.status === 'recorded') {
    var env = blueprint.elementor_environment;
    if (env.kind !== 'derived' ||
        ['user-declared', 'not-declared', 'detected',
         'declared-and-detected'].indexOf(env.source) === -1 ||
        !isPlainObject(env.fields) ||
        !isPlainObject(env.baseline) ||
        env.baseline.baseline_status !== 'unverified-for-target' ||
        !isPlainObject(env.drift) ||
        !Array.isArray(env.warnings)) {
      errors.push('elementor_environment recorded shape is ' +
        'malformed (kind/source/fields/baseline/drift/warnings)');
    } else {
      Object.keys(env.fields).forEach(function (name) {
        var field = env.fields[name];
        if (!isPlainObject(field) ||
            ['user-declared', 'not-detected',
             'baseline-assumed', 'detected',
             'user-provided-export']
              .indexOf(field.source) === -1 ||
            ['Source', 'Measured', 'Inferred', 'Not Detected']
              .indexOf(field.evidence) === -1) {
          errors.push('elementor_environment.fields.' + name +
            ' is malformed');
        } else if (field.source === 'user-declared' &&
            field.evidence !== 'Inferred') {
          errors.push('elementor_environment.fields.' + name +
            ' is user-declared but claims ' + field.evidence +
            ' evidence; declared is never upgraded');
        } else if (field.source === 'detected' &&
            ['Measured', 'Inferred'].indexOf(field.evidence) ===
              -1) {
          errors.push('elementor_environment.fields.' + name +
            ' claims detected source with ' + field.evidence +
            ' evidence; detection is designated-page presence ' +
            'only');
        } else if (field.source === 'user-provided-export' &&
            field.evidence !== 'Inferred') {
          errors.push('elementor_environment.fields.' + name +
            ' is user-provided-export but claims ' +
            field.evidence + ' evidence; an export is never ' +
            'detected');
        }
      });
    }
  } else if (isPlainObject(blueprint.elementor_environment) &&
      ['not-yet-produced', 'unverified']
        .indexOf(blueprint.elementor_environment.status) === -1) {
    errors.push('elementor_environment status is neither the ' +
      'placeholder nor recorded');
  }
  /* Phase 4 B4: recorded CSS translations validated on store.
   * The placeholder still passes. A record carrying unfiltered
   * unsafe CSS (for example an @import the sanitizer would have
   * dropped) is malformed and cannot overwrite a good capture.
   * The css-translation core is imported above in the worker;
   * the inline scan keeps the same contract when this file is
   * loaded without it in Node vm tests. */
  if (isPlainObject(blueprint.css_translations)) {
    var ct = blueprint.css_translations;
    if (typeof PixelForgeCssTranslation !== 'undefined' &&
        PixelForgeCssTranslation.validateCssTranslationsField) {
      PixelForgeCssTranslation.validateCssTranslationsField(ct)
        .forEach(function (e) { errors.push(e); });
    } else if (ct.status === 'recorded') {
      if (ct.kind !== 'derived' ||
          !Array.isArray(ct.translations) ||
          ct.translation_count !== ct.translations.length) {
        errors.push('css_translations recorded shape is ' +
          'malformed (kind/translations/translation_count)');
      }
      (Array.isArray(ct.translations) ? ct.translations : [])
        .forEach(function (record, i) {
          var where = 'css_translations.translations[' + i + ']';
          if (!isPlainObject(record) || !record.id ||
              !record.decision_ref || !record.limitation ||
              !isPlainObject(record.placement) ||
              !record.placement.paste_location ||
              !isPlainObject(record.sanitization) ||
              !Array.isArray(record.sanitization.verdicts)) {
            errors.push(where + ' is a malformed translation ' +
              'record (id/decision_ref/limitation/placement/' +
              'sanitization)');
            return;
          }
          var css = record.css || '';
          if (/@import|@keyframes|expression\s*\(|behavior\s*:|-moz-binding|javascript\s*:|vbscript\s*:/i
              .test(css)) {
            errors.push(where + ' carries unfiltered unsafe CSS');
          }
          css.split('\n').forEach(function (line) {
            var t = line.trim();
            if (t && t.slice(-1) === '{' &&
                t.indexOf('@media') !== 0 &&
                t.indexOf('selector') !== 0) {
              errors.push(where + ' carries a selector not ' +
                'scoped with the selector keyword: ' + t);
            }
          });
        });
    } else if (['not-yet-produced', 'unverified']
        .indexOf(ct.status) === -1) {
      errors.push('css_translations status is neither the ' +
        'placeholder nor recorded');
    }
  }
  /* Phase 5 B4: asset records validated on store. A downloaded
   * claim without a download record, a token-bearing asset URL,
   * a malformed status/kind, or a component reference resolving
   * to no record is malformed and cannot overwrite a good
   * capture. The asset-library core is imported above; the
   * inline scan keeps the downloaded/token contract when this
   * file is loaded without it in Node vm tests. */
  if (Array.isArray(blueprint.assets)) {
    if (typeof PixelForgeAssets !== 'undefined' &&
        PixelForgeAssets.validateBlueprintAssets) {
      PixelForgeAssets.validateBlueprintAssets(blueprint)
        .forEach(function (e) { errors.push(e); });
    } else {
      blueprint.assets.forEach(function (asset, i) {
        if (!isPlainObject(asset)) return;
        if (asset.download_status === 'downloaded' &&
            !isPlainObject(asset.download)) {
          errors.push('assets[' + i + '] claims downloaded ' +
            'without a download record');
        }
        [asset.source_url, asset.url, asset.resolved_url]
          .forEach(function (url) {
            if (typeof url === 'string' &&
                /[?&#](access[_-]?token|auth[_-]?token|token|secret|password|passwd|pwd|api[_-]?key|session[_-]?id|sid|signature|sig|jwt|csrf|nonce|otp)=/i
                  .test(url)) {
              errors.push('assets[' + i + '] URL still carries ' +
                'a token-bearing parameter');
            }
          });
      });
    }
  }
  if ('asset_library' in blueprint &&
      !isPlainObject(blueprint.asset_library)) {
    errors.push('asset_library present but not an object');
  }
  return { ok: errors.length === 0, errors: errors };
}

chrome.runtime.onInstalled.addListener(function () {
  // Phase 0: no setup needed. Storage keys are created on first capture.
});

function captureStore() {
  return typeof PixelForgeCaptureStore !== 'undefined'
    ? PixelForgeCaptureStore.defaultStore() : null;
}

function swRunInPageWithOpts(tabId, mode, opts) {
  return chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: function (m, o) { return window.__pixelForgeCapture.run(m, o); },
    args: [mode, opts || null]
  }).then(function (results) {
    if (!results || !results.length) {
      throw new Error('No result came back from the page.');
    }
    return results[0].result;
  });
}

/* Group P screenshot pass for picker/pill captures. Per-shot
 * failures are Not Detected entries; a whole-pass failure degrades
 * to a limitation. Never fails the capture. */
var pendingPreShots = {};
var screenshotsCancelled = false;

async function runScreenshotPassForTab(tab, blueprint) {
  if (!tab || !tab.id || typeof PixelForgeScreenshots === 'undefined') {
    return;
  }
  if (blueprint.capture_status &&
      blueprint.capture_status !== 'complete') return;
  /* Consume the pill's pre-scroll viewport shot when it is fresh;
   * a stale shot from an earlier, abandoned capture is dropped
   * rather than presented as this capture's viewport. */
  var preShot = pendingPreShots[tab.id] || null;
  delete pendingPreShots[tab.id];
  if (preShot && Date.now() - preShot.requestedAt > 180000) {
    preShot = null;
  }
  screenshotsCancelled = false;
  try {
    var settings = await chrome.storage.local.get(['pf_hifi']);
    var result = await PixelForgeScreenshots.capture(
      { id: tab.id, windowId: tab.windowId }, blueprint, {
        highFidelity: true, /* always on, owner order 2026-12-11 */
        viewportDataUrl: preShot ? preShot.dataUrl : null,
        viewportCapturedAt: preShot ? preShot.capturedAt : null,
        normalization: preShot ? preShot.normalization : null,
        isCancelled: function () { return screenshotsCancelled; },
        onProgress: function (progress) {
          try { chrome.tabs.sendMessage(tab.id, progress); }
          catch (e) { /* pill may be closed; progress is best effort */ }
        },
        runInPage: function (mode, opts) {
          return swRunInPageWithOpts(tab.id, mode, opts);
        }
      });
    if (result && result.cancelled) {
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
  } catch (err) {
    if (blueprint.capture_environment) {
      blueprint.capture_environment.screenshots_pass = 'failed';
    }
    blueprint.limitations = blueprint.limitations || [];
    blueprint.limitations.push('Screenshot pass failed (' +
      err.message + '); the Blueprint holds the base capture.');
  }
}

async function storeBlueprintEverywhere(blueprint) {
  /* Group R QA refresh last, so stored capture_qa matches the
   * Blueprint exactly as stored. */
  if (typeof PixelForgeCaptureQa !== 'undefined') {
    PixelForgeCaptureQa.applyCaptureQa(blueprint);
  }
  var store = captureStore();
  if (store) return store.saveBlueprint(blueprint);
  /* No IndexedDB module: legacy chrome.storage.local path. */
  var data = {};
  data[LAST_CAPTURE_KEY] = blueprint;
  await chrome.storage.local.set(data);
  return { stored: 'chrome-storage', error: null };
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || !message.type) return;

  /* Progress (D2) is for popup/pill status lines; never stored. */
  if (message.type === 'PF_CAPTURE_PROGRESS') return;

  if (message.type === 'PF_CAPTURE_RESULT') {
    /* Validate before storing (B6): an invalid payload stores an
     * error and leaves any previously stored capture untouched,
     * instead of persisting a corrupt Blueprint. */
    var validation = validateBlueprint(message.blueprint);
    if (!validation.ok) {
      var invalid = {};
      invalid[LAST_ERROR_KEY] =
        'Invalid Blueprint rejected and not stored: ' +
        validation.errors.join('; ');
      chrome.storage.local.set(invalid, function () {
        if (sendResponse) {
          sendResponse({ ok: false, error: invalid[LAST_ERROR_KEY] });
        }
      });
      return true;
    }
    (async function () {
      try {
        await runScreenshotPassForTab(
          sender && sender.tab, message.blueprint);
        var result = await storeBlueprintEverywhere(message.blueprint);
        chrome.action.setBadgeText({ text: '1' });
        chrome.action.setBadgeBackgroundColor({ color: '#047857' });
        if (sendResponse) {
          sendResponse({
            ok: result.stored !== 'none',
            stored: result.stored,
            error: result.error || null
          });
        }
      } catch (err) {
        if (sendResponse) {
          sendResponse({
            ok: false,
            error: (typeof blueprint !== 'undefined' && blueprint &&
              blueprint.responsive_capture &&
              blueprint.responsive_capture.user_message) || err.message
          });
        }
      }
    })();
    return true;
  }

  /* PF7-019 section map corrections per site origin,
   * stored in chrome.storage.local; pill reaches storage
   * only through these messages. */
  if (message.type === 'PF_GET_SECTION_MAP_PATTERN' ||
      message.type === 'PF_SAVE_SECTION_MAP_PATTERN') {
    (async function () {
      try {
        var origin = String(message.origin || '');
        if (!/^https?:\/\/[^/]+$/.test(origin)) {
          throw new Error('Invalid origin.');
        }
        var key = 'pf_section_map_' + origin;
        if (message.type ===
            'PF_GET_SECTION_MAP_PATTERN') {
          var data = await chrome.storage.local.get([key]);
          sendResponse({ ok: true,
            pattern: data[key] || null });
        } else {
          var pattern = message.pattern || {};
          var clean = {
            origin: origin,
            merges: (Array.isArray(pattern.merges)
              ? pattern.merges : []).slice(0, 200)
              .map(function (m) {
                return {
                  merged_name: String(
                    (m && m.merged_name) || '').slice(0, 200),
                  into_name: String(
                    (m && m.into_name) || '').slice(0, 200)
                };
              }),
            kept: (Array.isArray(pattern.kept)
              ? pattern.kept : []).slice(0, 200)
              .map(function (n) {
                return String(n || '').slice(0, 200);
              }),
            saved_at: new Date().toISOString()
          };
          var out = {};
          out[key] = clean;
          await chrome.storage.local.set(out);
          sendResponse({ ok: true, saved: true });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  /* PF7-020 target brand name, stored locally; pill
   * reaches storage only through these messages. */
  if (message.type === 'PF_GET_TARGET_BRAND' ||
      message.type === 'PF_SAVE_TARGET_BRAND') {
    (async function () {
      try {
        if (message.type === 'PF_GET_TARGET_BRAND') {
          var data = await chrome.storage.local.get(
            ['pf_target_brand']);
          sendResponse({ ok: true,
            target_brand: data.pf_target_brand || '' });
        } else {
          var value = String(message.target_brand || '')
            .replace(/\s+/g, ' ').trim().slice(0, 120);
          await chrome.storage.local.set(
            { pf_target_brand: value });
          sendResponse({ ok: true, saved: true });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  /* Phase 3 Group N3: target profile storage contract.
   * Every payload is validated by target-ui.js before store;
   * a corrupt profile or detection is rejected whole and the
   * prior stored profile is kept untouched. The profile lives
   * in chrome.storage.local under pixelforge.targetProfile.v1
   * (storage permission already granted; no new permission). */
  if (message.type === 'PF_GET_TARGET_PROFILE' ||
      message.type === 'PF_SAVE_TARGET_PROFILE' ||
      message.type === 'PF_SAVE_TARGET_DETECTION' ||
      message.type === 'PF_CLEAR_TARGET_PROFILE') {
    (async function () {
      try {
        if (typeof PixelForgeTargetUi === 'undefined') {
          throw new Error('Target profile module is not ' +
            'loaded in the service worker.');
        }
        var area = chrome.storage.local;
        if (message.type === 'PF_GET_TARGET_PROFILE') {
          var envelope = await PixelForgeTargetUi
            .loadTargetProfile(area);
          sendResponse({ ok: true, envelope: envelope,
            summary: PixelForgeTargetUi.targetSummaryLine(
              envelope && envelope.environment,
              envelope && envelope.detection) });
        } else if (message.type ===
            'PF_SAVE_TARGET_PROFILE') {
          var savedProfile = await PixelForgeTargetUi
            .saveTargetProfile(area, message.environment);
          sendResponse(savedProfile.ok
            ? { ok: true, envelope: savedProfile.envelope,
                summary: savedProfile.summary }
            : { ok: false, saved: false,
                error: 'Target profile rejected and not ' +
                  'stored (prior profile kept): ' +
                  savedProfile.errors.join('; ') });
        } else if (message.type ===
            'PF_SAVE_TARGET_DETECTION') {
          var savedDetection = await PixelForgeTargetUi
            .saveTargetDetection(area, message.detection);
          sendResponse(savedDetection.ok
            ? { ok: true, envelope: savedDetection.envelope,
                summary: savedDetection.summary }
            : { ok: false, saved: false,
                error: 'Target detection rejected and not ' +
                  'stored (prior profile kept): ' +
                  savedDetection.errors.join('; ') });
        } else {
          var cleared = await PixelForgeTargetUi
            .clearTargetProfile(area);
          sendResponse({ ok: true, cleared: true,
            existed: cleared.existed,
            message: cleared.message,
            summary: PixelForgeTargetUi
              .targetSummaryLine(null, null) });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === 'PF_GET_CAPTURE') {
    (async function () {
      try {
        var store = captureStore();
        if (store) {
          var loaded = await store.loadBlueprint();
          sendResponse({ ok: true, blueprint: loaded.blueprint });
        } else {
          var data = await chrome.storage.local.get([LAST_CAPTURE_KEY]);
          sendResponse({
            ok: true, blueprint: data[LAST_CAPTURE_KEY] || null
          });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === 'PF_CLEAR_CAPTURE') {
    /* Clear-capture control (D8/Q5) for the pill bar. */
    (async function () {
      try {
        var store = captureStore();
        var report = store ? await store.clearCapture() : null;
        if (!store) {
          await chrome.storage.local.remove(
            [LAST_CAPTURE_KEY, LAST_ERROR_KEY,
             'pf_last_capture_meta', 'pf_shot_source',
             'pf_shot_clone', 'pixelforge.targetProfile.v1']);
        }
        chrome.action.setBadgeText({ text: '' });
        sendResponse({ ok: true, report: report,
          target_profile_cleared: true,
          message: 'Stored capture and stored target ' +
            'profile (with any designated-page detection) ' +
            'cleared from this device. Exports already ' +
            'made keep the snapshot they used.' });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === 'PF_PRE_CAPTURE_SHOT') {
    /* Pill parity with the popup pre-scroll viewport shot: wait
     * for fonts/images in the page, then captureVisibleTab,
     * before the pill starts the base capture scroll. Failure is
     * not fatal; the screenshot engine retries after capture and
     * records Not Detected if that also fails. */
    var preTab = sender && sender.tab;
    if (!preTab || !preTab.id) {
      sendResponse({ ok: false, error: 'No tab for pre-capture shot.' });
      return;
    }
    (async function () {
      var normalization = null;
      try {
        normalization = await swRunInPageWithOpts(preTab.id,
          'screenshot-normalize', { timeout_ms: 3000 });
      } catch (e) { /* engine records the normalization outcome */ }
      chrome.tabs.captureVisibleTab(preTab.windowId,
        { format: 'png' }, function (dataUrl) {
          if (chrome.runtime.lastError || !dataUrl) {
            sendResponse({ ok: false,
              error: chrome.runtime.lastError
                ? chrome.runtime.lastError.message
                : 'captureVisibleTab returned no image.' });
            return;
          }
          pendingPreShots[preTab.id] = {
            dataUrl: dataUrl,
            capturedAt: new Date().toISOString(),
            normalization: normalization,
            requestedAt: Date.now()
          };
          sendResponse({ ok: true });
        });
    })();
    return true;
  }

  if (message.type === 'PF_CANCEL_SCREENSHOTS') {
    screenshotsCancelled = true;
    sendResponse({ ok: true });
    return;
  }

  if (message.type === 'PF_CAPTURE_ERROR') {
    var err = {};
    err[LAST_ERROR_KEY] = String(message.error || 'Section capture failed.');
    chrome.storage.local.set(err);
  }
});

/* ------------------------------------------------------------------ */
/* In-page pill bar support                                            */
/*                                                                     */
/* The pill bar (pill/pill.js) runs as a content script and cannot use */
/* chrome.scripting or chrome.debugger. It asks the worker instead:    */
/*   PF_ENSURE_CAPTURE     inject content/capture.js into the tab      */
/*   PF_INJECT_PROMPT_STACK inject knowledge + mapper + prompt files   */
/*   PF_RUN_RESPONSIVE_SCAN run Responsive Scan (debugger emulation) */
/*                         tab and merge it into the stored Blueprint  */
/* ------------------------------------------------------------------ */
var responsiveLoaded = false;
var packLoaded = false;
var responsiveScanCancelled = false;
var openStateCancelled = false;
var hifiCancelled = false;

function ensureResponsive() {
  if (!responsiveLoaded && typeof PixelForgeResponsive === 'undefined') {
    importScripts(chrome.runtime.getURL('auto-menu.js'),
      chrome.runtime.getURL('responsive.js'));
  }
  responsiveLoaded = true;
}

function breakpointsSource() {
  try {
    if (!packLoaded && typeof PF_PACK === 'undefined') {
      // The loader alone is enough here: this only reads PF_PACK.breakpoints,
      // which lives in the loader's core data. The widget chunks are loaded
      // in page context by PF_INJECT_PROMPT_STACK, not in the worker.
      importScripts(chrome.runtime.getURL('knowledge/pack-knowledge.js'));
    }
    packLoaded = true;
  } catch (e) { /* Labels are optional; the merge works without them. */ }
  return (typeof PF_PACK !== 'undefined' && PF_PACK.breakpoints) ? PF_PACK.breakpoints : null;
}

function swRunInPage(tabId, mode, opts) {
  return chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: function (m, o) { return window.__pixelForgeCapture.run(m, o); },
    args: [mode, opts || null]
  }).then(function (results) {
    if (!results || !results.length) throw new Error('No result came back from the page.');
    return results[0].result;
  });
}

function injectFiles(tabId, files) {
  return chrome.scripting.executeScript({ target: { tabId: tabId }, files: files });
}

async function showPill(tabId) {
  var cssText = '';
  try {
    var res = await fetch(chrome.runtime.getURL('pill/pill-ui.css'));
    cssText = await res.text();
  } catch (e) { /* The bar still renders unstyled rather than not at all. */ }
  await injectFiles(tabId, ['content/capture.js',
    'target-ui.js', 'diff-verify.js', 'pill/pill.js']);
  await chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: function (css) { return window.__pixelForgePill.show(css); },
    args: [cssText]
  });
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || !message.type) return;
  var tabId = sender && sender.tab && sender.tab.id;

  if (message.type === 'PF_ENSURE_CAPTURE') {
    if (!tabId) { sendResponse({ ok: false, error: 'No tab to inject into.' }); return; }
    injectFiles(tabId, ['content/capture.js'])
      .then(function () { sendResponse({ ok: true }); })
      .catch(function (err) { sendResponse({ ok: false, error: err.message }); });
    return true;
  }

  if (message.type === 'PF_SHOW_REGION') {
    var regionTabId = message.tabId || tabId;
    if (!regionTabId) {
      sendResponse({ ok: false, error: 'No tab.' });
      return;
    }
    showPill(regionTabId).then(function () {
      return chrome.scripting.executeScript({
        target: { tabId: regionTabId },
        func: function () {
          return window.__pixelForgePill.selectRegion();
        }
      });
    }).then(function () { sendResponse({ ok: true }); })
      .catch(function (err) {
        sendResponse({ ok: false, error: err.message });
      });
    return true;
  }

  /* Inspect highlight (PF7-034): popup hover on a Section
   * Map row shows the exact region overlay on the page;
   * mouse leave clears it. Overlay only, no clicks. */
  if (message.type === 'PF_HIGHLIGHT_SECTION' ||
      message.type === 'PF_CLEAR_HIGHLIGHT') {
    var hlTabId = message.tabId || tabId;
    if (!hlTabId) {
      sendResponse({ ok: false, error: 'No tab.' });
      return;
    }
    var hlSpec = message.spec || null;
    var hlShow = message.type === 'PF_HIGHLIGHT_SECTION';
    injectFiles(hlTabId, ['inspect-highlight.js'])
      .then(function () {
        return chrome.scripting.executeScript({
          target: { tabId: hlTabId },
          func: function (spec, show) {
            if (!window.PixelForgeInspect) return false;
            return show
              ? window.PixelForgeInspect
                  .showHighlight(spec)
              : window.PixelForgeInspect.clearHighlight();
          },
          args: [hlSpec, hlShow]
        });
      }).then(function () { sendResponse({ ok: true }); })
      .catch(function (err) {
        sendResponse({ ok: false, error: err.message });
      });
    return true;
  }

  if (message.type === 'PF_INJECT_PROMPT_STACK') {
    if (!tabId) { sendResponse({ ok: false, error: 'No tab to inject into.' }); return; }
    injectFiles(tabId, [
      'knowledge/elementor-knowledge.js',
      'knowledge/pack-knowledge.js',
      'knowledge/pack-widgets-1.js',
      'knowledge/pack-widgets-2.js',
      'knowledge/pack-widgets-3.js',
      'knowledge/pack-widgets-4.js',
      'knowledge/pack-widgets-5.js',
      'knowledge/pack-widgets-6.js',
      'knowledge/pack-widgets-7.js',
      'knowledge/pack-widgets-8.js',
      'knowledge/pack-widgets-9.js',
      'knowledge/pack-widgets-10.js',
      'knowledge/pack-widgets-11.js',
      'knowledge/pack-widgets-12.js',
      'knowledge/pack-widgets-13.js',
      'knowledge/pack-widgets-14.js',
      'knowledge/pack-widgets-15.js',
      'privacy.js',
      'asset-library.js',
      'css-translation.js',
      'mapper.js',
      'target-ui.js',
      'confidence-gate.js',
      'accuracy-engine.js',
      'detail-audit.js',
      'box-model-audit.js',
      'inspect-highlight.js',
      'css-elementor-map.js',
      'decision-playbook.js',
      'brain-architect.js',
      'design-blueprint.js',
      'measurement-hardening.js',
      'brain-upgrade.js',
      'capability-engine.js',
      'atomic-mixer.js',
      'diff-verify.js',
      'prompt-generator.js',
      'scan-report.js',
      'section-map.js'
    ])
      .then(function () { sendResponse({ ok: true }); })
      .catch(function (err) { sendResponse({ ok: false, error: err.message }); });
    return true;
  }

  if (message.type === 'PF_CANCEL_RESPONSIVE_SCAN' ||
      message.type === 'PF_CANCEL_BREAKPOINTS') {
    /* D3: the responsive loop checks this between widths; emulation
     * clear + debugger detach run in its finally block regardless. */
    responsiveScanCancelled = true;
    sendResponse({ ok: true });
    return;
  }

  if (message.type === 'PF_CANCEL_OPEN_STATE') {
    openStateCancelled = true;
    sendResponse({ ok: true });
    return;
  }

  /* Manual open state: the user opens the state by hand
   * during the delay; this manual flow never clicks. The delay
   * lets the popup close and the user open the menu/modal. */
  if (message.type === 'PF_CAPTURE_OPEN_STATE') {
    var openTabId = tabId || message.tab_id;
    if (!openTabId) {
      sendResponse({ ok: false, error: 'No tab to capture the open state on.' });
      return;
    }
    (async function () {
      try {
        ensureResponsive();
        openStateCancelled = false;
        var delay = Math.max(0, Math.min(30000,
          message.delay_ms || 0));
        if (delay) {
          await new Promise(function (resolve) {
            setTimeout(resolve, delay);
          });
        }
        if (openStateCancelled) {
          sendResponse({ ok: false, error: 'Open-state capture cancelled before it ran; this manual capture clicked nothing.' });
          return;
        }
        var store = captureStore();
        var blueprint = store
          ? (await store.loadBlueprint()).blueprint
          : (await chrome.storage.local.get([LAST_CAPTURE_KEY]))[LAST_CAPTURE_KEY];
        if (!blueprint) {
          sendResponse({ ok: false, error: 'No capture is stored yet. Run Capture Page first.' });
          return;
        }
        await injectFiles(openTabId, ['content/capture.js']);
        var tab = null;
        try { tab = await chrome.tabs.get(openTabId); }
        catch (e) { tab = null; }
        var capture = await PixelForgeResponsive.captureOpenState(
          openTabId, swRunInPage, blueprint, {
            stateName: message.state_name || null,
            captureStateScreenshot: message.with_screenshot === false ||
                typeof PixelForgeScreenshots === 'undefined'
              ? null
              : function (stateCapture) {
                  return PixelForgeScreenshots.captureStateShot({
                    tab: { id: openTabId,
                      windowId: tab ? tab.windowId : null },
                    blueprint: blueprint,
                    stateName: stateCapture.state_name,
                    stateKind: stateCapture.states.length
                      ? stateCapture.states[0].kind : null,
                    width: stateCapture.viewport ? stateCapture.viewport.width : null,
                    height: stateCapture.viewport ? stateCapture.viewport.height : null,
                    scrollX: stateCapture.scroll
                      ? stateCapture.scroll.x : 0,
                    scrollY: stateCapture.scroll
                      ? stateCapture.scroll.y : 0,
                    runInPage: function (mode, pageOpts) {
                      return swRunInPage(openTabId, mode, pageOpts);
                    }
                  });
                }
          });
        var validation = validateBlueprint(blueprint);
        if (!validation.ok) {
          throw new Error('Blueprint with open state failed validation and was not stored: ' +
            validation.errors.join('; '));
        }
        await storeBlueprintEverywhere(blueprint);
        sendResponse({
          ok: true,
          status: capture.status,
          state_count: capture.states.length,
          kinds: capture.states.map(function (st) { return st.kind; }),
          screenshot_ref: capture.screenshot_ref,
          reason: capture.reason
        });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === 'PF_GET_RESPONSIVE_LADDER') {
    (async function () {
      try {
        ensureResponsive();
        var saved = await PixelForgeResponsive
          .loadLadderSetting();
        var config = saved || PixelForgeResponsive
          .normalizeLadderConfig(null);
        sendResponse({
          ok: true,
          ladder: {
            name: config.name, preset: config.preset,
            source: config.source, widths: config.widths
          },
          summary_lines: PixelForgeResponsive
            .responsiveScanSummaryLines(config)
        });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }


  if (message.type === 'PF_CANCEL_HIFI') {
    hifiCancelled = true;
    sendResponse({ ok: true });
    return;
  }

  /* High-fidelity pass for the pill bar (always on, owner order
   * 2026-12-11): same engine the popup runs, driven here because
   * page context cannot use chrome.debugger. Failure keeps the
   * base capture and its recorded limitation; it never fails
   * the scan. */
  if (message.type === 'PF_RUN_HIFI') {
    if (!tabId) { sendResponse({ ok: false, error: 'No tab to run the pass on.' }); return; }
    (async function () {
      try {
        if (typeof PixelForgeHiFi === 'undefined') {
          throw new Error('High-fidelity engine is not loaded in the worker.');
        }
        var store = captureStore();
        var blueprint = store
          ? (await store.loadBlueprint()).blueprint
          : (await chrome.storage.local.get([LAST_CAPTURE_KEY]))[LAST_CAPTURE_KEY];
        if (!blueprint) {
          sendResponse({ ok: false, error: 'No capture is stored yet.' });
          return;
        }
        await injectFiles(tabId, ['content/capture.js']);
        hifiCancelled = false;
        var passError = null;
        try {
          await PixelForgeHiFi.capture(tabId, blueprint,
            function (mode, opts) {
              return swRunInPage(tabId, mode, opts);
            }, {
              isCancelled: function () { return hifiCancelled; },
              onProgress: function (progress) {
                try { chrome.tabs.sendMessage(tabId, progress); }
                catch (e) { /* best effort */ }
              }
            });
        } catch (err) {
          passError = err;
          if (blueprint.capture_environment) {
            blueprint.capture_environment.high_fidelity = 'failed';
          }
          if (!blueprint.hifi_capture || !blueprint.hifi_capture.error) {
            blueprint.limitations = blueprint.limitations || [];
            blueprint.limitations.push('High-fidelity capture skipped: ' +
              err.message + ' The Blueprint holds the base capture ' +
              'only; matched authored rules stay Not Detected.');
          }
        }
        var validation = validateBlueprint(blueprint);
        if (!validation.ok) {
          throw new Error('Blueprint after high-fidelity pass failed ' +
            'validation and was not stored: ' +
            validation.errors.join('; '));
        }
        await storeBlueprintEverywhere(blueprint);
        sendResponse({ ok: !passError,
          error: passError ? passError.message : null,
          status: blueprint.hifi_capture &&
            blueprint.hifi_capture.status });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === 'PF_RUN_RESPONSIVE_SCAN' ||
      message.type === 'PF_RUN_BREAKPOINTS') {
    if (!tabId) { sendResponse({ ok: false, error: 'No tab to run the pass on.' }); return; }
    (async function () {
      try {
        ensureResponsive();
        var store = captureStore();
        var blueprint = store
          ? (await store.loadBlueprint()).blueprint
          : (await chrome.storage.local.get([LAST_CAPTURE_KEY]))[LAST_CAPTURE_KEY];
        if (!blueprint) {
          sendResponse({ ok: false, error: 'No capture is stored yet. Run Scan Full Page first.' });
          return;
        }
        await injectFiles(tabId, ['content/capture.js']);
        responsiveScanCancelled = false;
        /* Phase 2 C3: a per-run ladder override in the message wins
         * without changing the saved setting; otherwise the saved
         * setting (pf_responsive_ladder) or Standard default runs.
         * captureWidths records the ladder actually used. */
        var passOpts = {
          isCancelled: function () { return responsiveScanCancelled; },
          onProgress: function (progress) {
            try { chrome.tabs.sendMessage(tabId, progress); } catch (e) { /* best effort */ }
          }
        };
        if (message.ladder_override !== undefined &&
            message.ladder_override !== null) {
          /* O4: an invalid override is rejected before the run;
           * the stored Blueprint is left untouched. */
          var ladderState = PixelForgeResponsive
            .ladderSettingsState(message.ladder_override);
          if (!ladderState.ok) {
            sendResponse({ ok: false,
              error: 'Responsive Scan ladder rejected: ' +
                ladderState.messages.join(' ') });
            return;
          }
          passOpts.ladderOverride = message.ladder_override;
        }
        /* Group L: key-width viewport+header shots under the
         * same emulation attach (owner decision D4). */
        if (typeof PixelForgeScreenshots !== 'undefined') {
          passOpts.captureWidthScreenshots = function (width, shots, ctx) {
            return PixelForgeScreenshots.captureWidthShots({
              tabId: tabId,
              debuggerApi: ctx.debuggerApi,
              runInPage: function (mode, pageOpts) {
                return swRunInPage(tabId, mode, pageOpts);
              },
              blueprint: blueprint,
              width: width,
              shots: shots,
              roots: ctx.roots,
              actualWidth: ctx.actualWidth,
              actualHeight: ctx.actualHeight,
              headerSectionId: blueprint.header
                ? blueprint.header.id : null
            });
          };
        }
        if (typeof PixelForgeScreenshots !== 'undefined') {
          passOpts.captureAutoMenuScreenshot =
            function (width, ctx) {
              return PixelForgeScreenshots.captureAutoMenuShot({
                tabId: tabId,
                debuggerApi: ctx.debuggerApi,
                runInPage: function (mode, pageOpts) {
                  return swRunInPage(tabId, mode, pageOpts);
                },
                blueprint: blueprint,
                width: width,
                actualWidth: ctx.actualWidth,
                actualHeight: ctx.actualHeight
              });
            };
        }
        /* Auto-menu navigation restore: back to the recorded
         * sanitized URL, wait for load, re-inject capture.js. */
        passOpts.restoreUrl = async function (restoreTabId, url) {
          if (!/^https?:\/\//i.test(String(url || ''))) {
            throw new Error('Refusing to restore a ' +
              'non-http(s) URL.');
          }
          await chrome.tabs.update(restoreTabId, { url: url });
          var deadline = Date.now() + 10000;
          while (Date.now() < deadline) {
            var restoredTab = await chrome.tabs.get(restoreTabId);
            if (restoredTab &&
                restoredTab.status === 'complete') break;
            await new Promise(function (resolve) {
              setTimeout(resolve, 200);
            });
          }
          await injectFiles(restoreTabId,
            ['content/capture.js']);
        };
        try {
          await PixelForgeResponsive.captureWidths(tabId, swRunInPage, blueprint, breakpointsSource(), passOpts);
        } catch (passErr) {
          /* Cancelled/failed passes already merged their honest
           * partial or Not Detected record into this Blueprint;
           * store it so the record is not lost, then rethrow. */
          try { await storeBlueprintEverywhere(blueprint); } catch (e) { /* best effort */ }
          throw passErr;
        }
        var mergedValidation = validateBlueprint(blueprint);
        if (!mergedValidation.ok) {
          throw new Error('Merged Blueprint failed validation and was not stored: ' +
            mergedValidation.errors.join('; '));
        }
        await storeBlueprintEverywhere(blueprint);
        sendResponse({
          ok: true,
          widths: (blueprint.responsive_capture &&
            (blueprint.responsive_capture.tested_widths ||
             blueprint.responsive_capture.widths)) || [],
          status: blueprint.responsive_capture &&
            blueprint.responsive_capture.status,
          completion_summary: PixelForgeResponsive
            .responsiveCompletionSummary(blueprint)
        });
      } catch (err) {
        if (err.code === 'PF_CANCELLED') {
          try {
            var store2 = captureStore();
            /* The partial responsive record was already merged and
             * stored above; reload only to mark capture_status. */
            var bp2 = store2
              ? (await store2.loadBlueprint()).blueprint
              : (await chrome.storage.local.get([LAST_CAPTURE_KEY]))[LAST_CAPTURE_KEY];
            if (bp2) {
              bp2.capture_status = 'cancelled';
              if (bp2.capture_record) {
                bp2.capture_record.status = 'cancelled';
                bp2.capture_record.partial = true;
                bp2.capture_record.cancelled_phase = 'debugger-responsive';
              }
              bp2.limitations = bp2.limitations || [];
              bp2.limitations.push('Responsive Scan was cancelled; responsive data is partial and this Blueprint is marked cancelled, not complete.');
              await storeBlueprintEverywhere(bp2);
            }
          } catch (e) { /* best effort */ }
          sendResponse({ ok: false, error: 'Responsive Scan cancelled. The stored Blueprint is marked partial/cancelled.' });
        } else {
          sendResponse({
            ok: false,
            error: (typeof blueprint !== 'undefined' && blueprint &&
              blueprint.responsive_capture &&
              blueprint.responsive_capture.user_message) || err.message
          });
        }
      }
    })();
    return true;
  }
});

/*
 * When the extension action is clicked in a context where no popup is
 * shown, show the pill bar directly. (With the popup configured this
 * event does not fire; the popup has its own Show PixelForge Bar button
 * doing the same thing.)
 */
if (chrome.action && chrome.action.onClicked) {
  chrome.action.onClicked.addListener(function (tab) {
    if (tab && tab.id) {
      showPill(tab.id).catch(function () { /* Page cannot be injected. */ });
    }
  });
}

/* Node test export (Phase 1 B5/B6): inert in the service worker,
 * which has no Node process or CommonJS module. */
if (typeof module !== 'undefined' && module && module.exports &&
    typeof process !== 'undefined' && process.versions && process.versions.node) {
  module.exports = {
    acceptsSchemaVersion: acceptsSchemaVersion,
    validateBlueprint: validateBlueprint
  };
}

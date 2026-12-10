/*
 * PixelForge target-environment interface wiring (Phase 3
 * Group N, owner decisions D2 and D7).
 *
 * One shared module for the popup, the in-page pill bar and the
 * service worker, so declaration shaping, the one-line target
 * summary, stored-profile validation and export snapshot rules
 * cannot drift between surfaces:
 *
 *   - declarationInputFromValues: plain PixelForge UI control
 *     values to the mapper.parseTargetDeclaration input shape.
 *     Only fields the user types into PixelForge's own target
 *     form are read; page form values are never read here.
 *   - valuesFromRecord: a stored target record back to plain
 *     control values (unknown defaults everywhere).
 *   - targetSummaryLine: one line saying what is detected,
 *     declared or unverified. Declared is never called
 *     detected; baseline pack facts are never target facts.
 *   - validateStoredProfile / validateDetectionRecord: shape
 *     validation before anything is stored (Group N3), so a
 *     corrupt payload is rejected with the prior profile kept.
 *   - load/save/clear over a chrome.storage.local-like area
 *     under the H3 key pixelforge.targetProfile.v1. The
 *     envelope is {profile_version, saved_at, environment,
 *     detection}; environment may be null when only a
 *     designated-page detection has been stored.
 *   - exportOptions: the {targetProfile, targetDetection}
 *     snapshot both popup and pill pass to prompt generation,
 *     deep-copied so later profile changes never mutate an
 *     export already made.
 *
 * Detection itself stays in mapper.readTargetSignals and runs
 * only on an explicit user gesture on a page the user
 * designates (popup button designates the active tab; pill
 * button designates the page the bar is on). This module
 * never clicks, submits, logs in or reads page values.
 * No em dashes or en dashes in UI text.
 */
(function (root) {
  'use strict';

  var TARGET_PROFILE_KEY = 'pixelforge.targetProfile.v1';
  var BREAKPOINT_MODES = ['widescreen', 'laptop',
    'tablet_extra', 'tablet', 'mobile_extra', 'mobile'];

  function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }
  function clone(v) {
    return v === undefined || v === null ? null
      : JSON.parse(JSON.stringify(v));
  }
  function trim(v) {
    return v === undefined || v === null ? '' : String(v).trim();
  }

  /* Plain UI values -> declaration input. Breakpoints are one
   * text field in the popup ("mobile=767, tablet=1024";
   * "laptop=off" declares a mode disabled) plus a completeness
   * checkbox. Unreadable breakpoint text is rejected here with
   * the reason; every other rule (version shape, ordering,
   * Pro version without Pro) is mapper.parseTargetDeclaration,
   * whose errors the popup shows before anything is saved. */
  function declarationInputFromValues(values) {
    values = values || {};
    var errors = [];
    var input = {
      elementor_version: trim(values.elementor_version) ||
        'unknown',
      elementor_pro: trim(values.elementor_pro) || 'unknown',
      elementor_pro_version:
        trim(values.elementor_pro_version) || 'unknown',
      custom_css: trim(values.custom_css) || 'unknown',
      theme_builder: trim(values.theme_builder) || 'unknown',
      editor_mode: trim(values.editor_mode) || 'unknown'
    };
    var bpText = trim(values.breakpoints);
    if (bpText) {
      var bps = {};
      bpText.split(',').forEach(function (part) {
        var piece = part.trim();
        if (!piece) return;
        var match = piece.match(
          /^([a-z_]+)\s*=\s*([0-9]+|off|disabled)$/i);
        if (!match) {
          errors.push('breakpoint entry "' + piece +
            '" is unreadable; use mode=pixels entries such ' +
            'as mobile=767, tablet=1024, or mode=off');
          return;
        }
        var mode = match[1].toLowerCase();
        if (BREAKPOINT_MODES.indexOf(mode) === -1) {
          errors.push('unknown breakpoint mode "' + mode +
            '"; known modes are ' +
            BREAKPOINT_MODES.join(', '));
          return;
        }
        if (bps[mode] !== undefined) {
          errors.push('breakpoint mode "' + mode +
            '" was given twice');
          return;
        }
        bps[mode] = /^(off|disabled)$/i.test(match[2])
          ? { enabled: false, value: null }
          : parseInt(match[2], 10);
      });
      if (Object.keys(bps).length) {
        input.enabled_breakpoints = bps;
        input.enabled_breakpoints_complete =
          !!values.breakpoints_complete;
      }
    }
    return { ok: errors.length === 0, errors: errors,
      input: errors.length ? null : input };
  }

  function valuesFromRecord(record) {
    var values = {
      elementor_version: '', elementor_pro: 'unknown',
      elementor_pro_version: '', custom_css: 'unknown',
      theme_builder: 'unknown', editor_mode: 'unknown',
      breakpoints: '', breakpoints_complete: false
    };
    var fields = record && record.fields;
    if (!fields) return values;
    function val(name) {
      return fields[name] ? fields[name].value : null;
    }
    /* Only user-declared values refill the form; detected
     * facts are shown in the summary, never copied into the
     * declaration controls as if the user declared them. */
    function declaredVal(name) {
      var f = fields[name];
      return f && f.source === 'user-declared' ? f.value
        : null;
    }
    values.elementor_version =
      declaredVal('elementor_version') || '';
    values.elementor_pro =
      declaredVal('elementor_pro') || 'unknown';
    values.elementor_pro_version =
      declaredVal('elementor_pro_version') || '';
    values.custom_css = declaredVal('custom_css') || 'unknown';
    values.theme_builder =
      declaredVal('theme_builder') || 'unknown';
    values.editor_mode =
      declaredVal('editor_mode') || 'unknown';
    var bps = declaredVal('enabled_breakpoints');
    if (bps) {
      values.breakpoints = BREAKPOINT_MODES.filter(
        function (mode) { return bps[mode]; })
        .map(function (mode) {
          return mode + '=' + (bps[mode].enabled
            ? bps[mode].value : 'off');
        }).join(', ');
      values.breakpoints_complete =
        !!(record && record.breakpoints_complete);
    }
    return values;
  }

  /* One-line summary: detected, declared and unverified are
   * kept apart, with the source of each fact named. */
  function targetSummaryLine(record, detection) {
    var fields = (record && record.fields) || {};
    function field(name) { return fields[name] || null; }
    function describe(name, label, format) {
      var f = field(name);
      if (!f || f.value === null || f.value === undefined ||
          f.value === 'unknown') {
        return label + ' unverified';
      }
      var shown = format ? format(f.value) : String(f.value);
      if (f.source === 'detected') {
        return label + ' ' + shown +
          ' (detected on designated page)';
      }
      if (f.source === 'user-declared') {
        return label + ' ' + shown + ' (user-declared)';
      }
      return label + ' ' + shown + ' (' + f.source + ')';
    }
    var parts = [
      describe('elementor_version', 'Elementor'),
      describe('elementor_pro', 'Pro'),
      describe('custom_css', 'Custom CSS'),
      describe('theme_builder', 'Theme Builder'),
      describe('editor_mode', 'Editor')
    ];
    var bps = field('enabled_breakpoints');
    if (bps && bps.value) {
      parts.push('Breakpoints ' + Object.keys(bps.value)
        .filter(function (m) { return m !== 'desktop'; })
        .map(function (m) {
          return m + (bps.value[m].enabled
            ? '=' + bps.value[m].value : '=off');
        }).join(' ') + ' (' +
        (bps.source === 'user-declared'
          ? 'user-declared' : bps.source) + ')');
    } else {
      parts.push('Breakpoints unverified');
    }
    var line = 'Target: ' + parts.join('; ') + '.';
    var det = detection || (record && record.detection);
    if (det && det.status && det.status !== 'not-read') {
      line += ' Designated-page signals: ' + det.status +
        ', ' + ((det.observed_widgets || []).length) +
        ' widget(s) observed rendered there (presence only, ' +
        'never a full registry).';
    } else {
      line += ' No designated-page signal reading stored.';
    }
    if (!record || record.source === 'not-declared') {
      line += ' Baseline pack facts stay unverified for ' +
        'this target.';
    }
    return line;
  }

  /* Shape validation before storage (N3). Mirrors the
   * service-worker elementor_environment rules: declared
   * stays Inferred, detected is designated-page presence
   * (Measured/Inferred), export stays Inferred, baseline is
   * always unverified-for-target. */
  function validateEnvironmentRecord(env) {
    var errors = [];
    if (!isPlainObject(env)) {
      return ['target environment is not an object'];
    }
    if (env.status !== 'recorded' || env.kind !== 'derived' ||
        ['user-declared', 'not-declared', 'detected',
         'declared-and-detected'].indexOf(env.source) === -1 ||
        !isPlainObject(env.fields) ||
        !isPlainObject(env.baseline) ||
        env.baseline.baseline_status !==
          'unverified-for-target' ||
        !isPlainObject(env.drift) ||
        !Array.isArray(env.warnings)) {
      errors.push('target environment recorded shape is ' +
        'malformed (status/kind/source/fields/baseline/' +
        'drift/warnings)');
      return errors;
    }
    /* O3: field values must keep their declared shapes, so a
     * hand-crafted payload cannot smuggle free text (form
     * values, tokens) into a stored target record. Unknown and
     * null stay first-class. */
    var ENUM_FIELDS = {
      elementor_pro: ['present', 'absent', 'unknown'],
      custom_css: ['available', 'unavailable', 'unknown'],
      theme_builder: ['available', 'unavailable', 'unknown'],
      editor_mode: ['classic', 'atomic', 'mixed-observed',
        'unknown']
    };
    var VERSION_FIELDS = ['elementor_version',
      'elementor_pro_version'];
    var SLUG_LIST_FIELDS = ['available_widgets',
      'unavailable_widgets', 'third_party_widgets'];
    Object.keys(env.fields).forEach(function (name) {
      var value = env.fields[name] &&
        env.fields[name].value;
      if (value !== null && value !== undefined &&
          value !== 'unknown') {
        if (ENUM_FIELDS[name] &&
            ENUM_FIELDS[name].indexOf(value) === -1) {
          errors.push('target field "' + name +
            '" value is not one of its allowed states');
        } else if (VERSION_FIELDS.indexOf(name) !== -1 &&
            !/^\d+(\.\d+){1,3}([-+][0-9A-Za-z.-]+)?$/
              .test(String(value))) {
          errors.push('target field "' + name +
            '" value is not a parseable version');
        } else if (SLUG_LIST_FIELDS.indexOf(name) !== -1 &&
            (!Array.isArray(value) || value.some(
              function (slug) {
                return !/^[a-z0-9][a-z0-9_-]*$/.test(slug);
              }))) {
          errors.push('target field "' + name +
            '" value is not a list of widget slugs');
        } else if ((name === 'experiments' ||
            name === 'features') &&
            (!isPlainObject(value) || Object.keys(value)
              .some(function (k) {
                return !/^[a-z0-9][a-z0-9_-]*$/.test(k);
              }))) {
          errors.push('target field "' + name +
            '" keys are not feature slugs');
        }
      }
    });
    Object.keys(env.fields).forEach(function (name) {
      var f = env.fields[name];
      if (!isPlainObject(f) ||
          ['user-declared', 'not-detected',
           'baseline-assumed', 'detected',
           'user-provided-export'].indexOf(f.source) === -1 ||
          ['Source', 'Measured', 'Inferred', 'Not Detected']
            .indexOf(f.evidence) === -1) {
        errors.push('target field "' + name + '" is malformed');
      } else if (f.source === 'user-declared' &&
          f.evidence !== 'Inferred') {
        errors.push('target field "' + name +
          '" is user-declared but claims ' + f.evidence +
          ' evidence; declared is never upgraded');
      } else if (f.source === 'detected' &&
          ['Measured', 'Inferred'].indexOf(f.evidence) === -1) {
        errors.push('target field "' + name +
          '" claims detected source with ' + f.evidence +
          ' evidence');
      } else if (f.source === 'user-provided-export' &&
          f.evidence !== 'Inferred') {
        errors.push('target field "' + name +
          '" is user-provided-export but claims ' +
          f.evidence + ' evidence');
      }
    });
    return errors;
  }

  function validateDetectionRecord(detection) {
    var errors = [];
    if (!isPlainObject(detection)) {
      return ['detection record is not an object'];
    }
    if (detection.kind !== 'derived' ||
        detection.method !==
          'passive-dom-meta-asset-observation' ||
        detection.network_calls !== 0 ||
        detection.synthetic_clicks !== 0 ||
        !isPlainObject(detection.designated_page) ||
        !Array.isArray(detection.observed_widgets) ||
        !Array.isArray(detection.suggestions) ||
        !Array.isArray(detection.warnings)) {
      errors.push('detection record shape is malformed ' +
        '(kind/method/network_calls/synthetic_clicks/' +
        'designated_page/observed_widgets)');
      return errors;
    }
    if (detection.status !== 'not-read' &&
        (!detection.designated_page.designated ||
         !detection.designated_page.user_gesture)) {
      errors.push('detection claims a reading without a ' +
        'user-designated page and user gesture');
    }
    /* O3: a stored detection may only carry an origin-plus-
     * path designated-page URL (no query, fragment or
     * userinfo, so no token can ride in it), slug skins, and
     * asset paths without query strings. */
    var pageUrl = detection.designated_page.url;
    if (pageUrl !== null && pageUrl !== undefined) {
      var urlOk = false;
      try {
        var parsed = new URL(String(pageUrl));
        urlOk = (parsed.protocol === 'http:' ||
          parsed.protocol === 'https:') &&
          !parsed.search && !parsed.hash &&
          !parsed.username && !parsed.password;
      } catch (e) { urlOk = false; }
      if (!urlOk) {
        errors.push('detection designated_page.url is not ' +
          'an origin-plus-path URL without query, fragment ' +
          'or userinfo');
      }
    }
    if (detection.generator_meta !== null &&
        detection.generator_meta !== undefined &&
        (typeof detection.generator_meta !== 'string' ||
         detection.generator_meta.length > 120)) {
      errors.push('detection generator_meta is not a ' +
        'capped string');
    }
    var hints = detection.asset_hints || {};
    ['elementor', 'elementor_pro', 'generated_css'].forEach(
      function (bucket) {
        (hints[bucket] || []).forEach(function (assetPath) {
          if (typeof assetPath !== 'string' ||
              /[?#]/.test(assetPath)) {
            errors.push('detection asset_hints.' + bucket +
              ' carries a query or fragment');
          }
        });
      });
    (detection.observed_widgets || []).forEach(
      function (w, i) {
        if (!isPlainObject(w) ||
            !/^[a-z0-9][a-z0-9_-]*$/.test(w.slug || '')) {
          errors.push('observed_widgets[' + i +
            '] has no widget slug');
        } else if (w.skin !== null && w.skin !== undefined &&
            !/^[a-z0-9][a-z0-9_-]*$/.test(w.skin)) {
          errors.push('observed_widgets[' + i +
            '] skin is not a slug');
        }
      });
    return errors;
  }

  function validateStoredProfile(envelope) {
    if (!isPlainObject(envelope)) {
      return { ok: false,
        errors: ['stored target profile is not an object'] };
    }
    var errors = [];
    if (envelope.profile_version !== 1) {
      errors.push('stored target profile_version is not 1');
    }
    if (envelope.environment !== null &&
        envelope.environment !== undefined) {
      errors = errors.concat(
        validateEnvironmentRecord(envelope.environment));
    }
    if (envelope.detection !== null &&
        envelope.detection !== undefined) {
      errors = errors.concat(
        validateDetectionRecord(envelope.detection));
    }
    if (!envelope.environment && !envelope.detection) {
      errors.push('stored target profile holds neither an ' +
        'environment record nor a detection record');
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function emptyEnvelope() {
    return { profile_version: 1, saved_at: null,
      environment: null, detection: null };
  }

  /* chrome.storage.local-like area: promise-returning
   * get(keys)/set(items)/remove(keys), the MV3 shape. */
  function loadTargetProfile(area) {
    return area.get([TARGET_PROFILE_KEY]).then(
      function (data) {
        var raw = data && data[TARGET_PROFILE_KEY];
        if (!raw) return null;
        var envelope = typeof raw === 'string'
          ? JSON.parse(raw) : raw;
        var check = validateStoredProfile(envelope);
        if (!check.ok) return null;
        return clone(envelope);
      });
  }

  function storeEnvelope(area, envelope, now) {
    var check = validateStoredProfile(envelope);
    if (!check.ok) {
      return Promise.resolve({ ok: false, saved: false,
        errors: check.errors });
    }
    envelope.saved_at = now || new Date().toISOString();
    var items = {};
    items[TARGET_PROFILE_KEY] = clone(envelope);
    return area.set(items).then(function () {
      return { ok: true, saved: true, errors: [],
        envelope: clone(envelope),
        summary: targetSummaryLine(envelope.environment,
          envelope.detection) };
    });
  }

  /* Save a declaration record, keeping any stored detection.
   * Invalid records are rejected whole; the prior profile
   * stays exactly as it was. */
  function saveTargetProfile(area, record, options) {
    options = options || {};
    var errors = validateEnvironmentRecord(record);
    if (errors.length) {
      return Promise.resolve({ ok: false, saved: false,
        errors: errors });
    }
    return loadTargetProfile(area).then(function (prior) {
      var envelope = prior || emptyEnvelope();
      envelope.environment = clone(record);
      return storeEnvelope(area, envelope, options.now);
    });
  }

  /* Save a designated-page detection, keeping any stored
   * declaration. A not-read record is stored too: it records
   * honestly that nothing was read and why. */
  function saveTargetDetection(area, detection, options) {
    options = options || {};
    var errors = validateDetectionRecord(detection);
    if (errors.length) {
      return Promise.resolve({ ok: false, saved: false,
        errors: errors });
    }
    return loadTargetProfile(area).then(function (prior) {
      var envelope = prior || emptyEnvelope();
      envelope.detection = clone(detection);
      return storeEnvelope(area, envelope, options.now);
    });
  }

  function clearTargetProfile(area) {
    return area.get([TARGET_PROFILE_KEY]).then(
      function (data) {
        var existed = !!(data && data[TARGET_PROFILE_KEY]);
        return area.remove([TARGET_PROFILE_KEY]).then(
          function () {
            return { ok: true, cleared: true,
              existed: existed,
              message: existed
                ? 'Stored target profile cleared from this ' +
                  'device. Exports already made keep the ' +
                  'snapshot they used.'
                : 'No stored target profile existed; ' +
                  'nothing to clear. Exports already made ' +
                  'keep their snapshot.' };
          });
      });
  }

  /* Export snapshot shared by popup and pill (N2 parity):
   * deep copies, unknown target stays an empty options
   * object so capture/export keep working with the target
   * entirely unknown. */
  function exportOptions(envelope) {
    if (!envelope || (!envelope.environment &&
        !envelope.detection)) {
      return {};
    }
    var options = {};
    if (envelope.environment) {
      options.targetProfile = clone(envelope.environment);
    }
    if (envelope.detection) {
      options.targetDetection = clone(envelope.detection);
    }
    return options;
  }

  var PixelForgeTargetUi = {
    TARGET_PROFILE_KEY: TARGET_PROFILE_KEY,
    BREAKPOINT_MODES: BREAKPOINT_MODES,
    declarationInputFromValues: declarationInputFromValues,
    valuesFromRecord: valuesFromRecord,
    targetSummaryLine: targetSummaryLine,
    validateEnvironmentRecord: validateEnvironmentRecord,
    validateDetectionRecord: validateDetectionRecord,
    validateStoredProfile: validateStoredProfile,
    loadTargetProfile: loadTargetProfile,
    saveTargetProfile: saveTargetProfile,
    saveTargetDetection: saveTargetDetection,
    clearTargetProfile: clearTargetProfile,
    exportOptions: exportOptions
  };
  root.PixelForgeTargetUi = PixelForgeTargetUi;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeTargetUi;
  }
})(typeof window !== 'undefined' ? window :
  typeof self !== 'undefined' ? self : globalThis);

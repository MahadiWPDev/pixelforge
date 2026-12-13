/*
 * PixelForge: Master Build Prompt generator (v2, pack powered).
 *
 * Turns a captured Blueprint into the Master Build Prompt: a structured,
 * section by section Markdown document that a human or an AI follows
 * inside Elementor to rebuild the captured page exactly. The mapping
 * decisions come from mapper.js (PixelForgeMapper) driven by the
 * distilled Brain Core (PF_PACK), so every widget block carries the
 * widget's capability summary and known limitations from the pack
 * behaviour notes, the reason that widget was chosen, its native
 * settings with exact values per breakpoint, and the gap-filling
 * Custom CSS wherever native controls fall short.
 *
 * MASTER RULE (owner definition): for every element, first use Elementor
 * and Elementor Pro native widget settings. Only where native settings
 * cannot reach the source design, use the Custom CSS block given with
 * that element, pasted into that widget under Advanced > Custom CSS. The
 * Elementor HTML widget is never used and never recommended, because its
 * content can only be edited by editing code. All headings, text,
 * images, buttons and form fields stay editable in their widget Content
 * settings; Custom CSS carries appearance only, never content.
 *
 * Loaded by popup.html and by the in-page pill bar. Also loadable in
 * Node for tests (module.exports at the bottom). No em dashes emitted.
 */
(function (root) {
  'use strict';

  var FENCE = '```';
  var capabilitySeen = {};
  var DEVICE_ORDER = ['laptop', 'tablet_extra', 'tablet', 'mobile_extra', 'mobile'];

  /* PF7-050: never stringify a captured object. Objects are
   * summarised from their readable fields so a prompt can
   * never contain the literal [object Object]. */
  function readableValue(v) {
    if (v === undefined || v === null) return '';
    if (Array.isArray(v)) {
      return v.map(readableValue).filter(Boolean).join(' / ');
    }
    if (typeof v === 'object') {
      var bits = [];
      ['label', 'text', 'name', 'value', 'tag', 'type',
       'selector_evidence', 'component_id'].forEach(
        function (k) {
          if (v[k] !== undefined && v[k] !== null &&
              v[k] !== '' && typeof v[k] !== 'object') {
            bits.push(k === 'label' || k === 'text'
              ? '"' + String(v[k]).slice(0, 60) + '"'
              : k + ' ' + v[k]);
          }
        });
      if (Array.isArray(v.class_names) &&
          v.class_names.length) {
        bits.push('class ' + v.class_names.slice(0, 4)
          .join(' '));
      }
      if (!bits.length) {
        Object.keys(v).slice(0, 6).forEach(function (k) {
          if (v[k] !== undefined && v[k] !== null &&
              v[k] !== '' && typeof v[k] !== 'object') {
            bits.push(k + ' ' + v[k]);
          }
        });
      }
      return bits.length ? bits.join(', ')
        : 'Not Detected';
    }
    return String(v);
  }
  function str(v) { return readableValue(v); }
  function has(v) { return v !== undefined && v !== null && String(v) !== ''; }
  function shortText(text, max) {
    var t = str(text).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length > (max || 60) ? t.slice(0, (max || 60) - 1) + '...' : t;
  }
  function walk(comp, fn) {
    if (!comp) return;
    fn(comp);
    (comp.children || []).forEach(function (c) { walk(c, fn); });
  }
  function collect(comp, pred) {
    var out = [];
    walk(comp, function (c) { if (pred(c)) out.push(c); });
    return out;
  }


  /* ---------------------------------------------------------------- */
  /* Phase 2 Group M: responsive evidence honesty. Four classes are   */
  /* kept apart everywhere below: (1) test widths sampled, (2)        */
  /* authored source breakpoints confirmed/unverified, (3) observed   */
  /* change ranges bounded by tested widths, (4) the baseline         */
  /* Elementor device model, unverified for the target.               */
  /* ---------------------------------------------------------------- */
  var MODE_LABELS = { widescreen: 'Widescreen', desktop: 'Desktop',
    laptop: 'Laptop', tablet_extra: 'Tablet Extra', tablet: 'Tablet',
    mobile_extra: 'Mobile Extra', mobile: 'Mobile' };
  var MODE_WIDTHS = { widescreen: 2400, laptop: 1366,
    tablet_extra: 1200, tablet: 1024, mobile_extra: 880, mobile: 375 };
  function responsiveOf(blueprint) {
    return (blueprint && blueprint.responsive_capture) || {};
  }
  function testedWidthsOf(rc) {
    if (Array.isArray(rc.tested_widths) && rc.tested_widths.length) {
      return rc.tested_widths;
    }
    return Array.isArray(rc.widths) ? rc.widths : [];
  }
  function modeTestedWidth(rc, mode) {
    var measured = (rc.modes_measured || []).filter(function (m) {
      return m.key === mode;
    })[0];
    if (measured) return measured.width;
    var width = MODE_WIDTHS[mode];
    return width !== undefined &&
      testedWidthsOf(rc).indexOf(width) !== -1 ? width : null;
  }
  function changeLine(change) {
    if (change.summary) return change.summary;
    return (change.property || 'layout') + ' changes from ' +
      str(change.from_value) + ' to ' + str(change.to_value) +
      ' between tested widths ' + change.last_width_before +
      'px (before) and ' + change.first_width_after + 'px (after)';
  }
  function mappingLine(mapping, targetEnv) {
    var target;
    if (mapping.recommendation === 'scoped-css-media-query') {
      var ev = mapping.threshold_evidence || {};
      target = 'scoped CSS media query at the confirmed authored ' +
        'threshold ' + ev.exact_value + 'px (' +
        (ev.direction || 'max-width') + ', Source); ' +
        (mapping.css_generated
          ? 'scoped CSS generated in the element block below ' +
            '(translation record ' +
            (mapping.css_translation_id || 'recorded') + ')'
          : 'no element CSS is generated from the threshold ' +
            'alone; change-level blocks at this threshold ' +
            'carry the generated scoped CSS');
    } else if (mapping.recommendation ===
        'flagged-straddling-device-boundary') {
      target = 'flagged: the bounded range straddles a baseline ' +
        'device boundary (candidate ' +
        (mapping.candidate_device_mode || 'unknown') +
        '); do not assign silently, no exact value is known';
    } else if (mapping.recommendation ===
        'fluid-value-no-device-override') {
      target = 'fluid value, no per-device override (a device ' +
        'override would step a fluid value)';
    } else {
      /* M2: a declared device mode loses the unverified flag
       * with its source named; a declared-disabled mode is
       * flagged, never instructed; anything else stays
       * baseline-unverified (detection media queries are
       * suggestions only and never enable a mode). */
      var declaredBps = targetEnv && targetEnv.fields &&
        targetEnv.fields.enabled_breakpoints &&
        targetEnv.fields.enabled_breakpoints.value;
      var declaredMode = declaredBps && mapping.device_mode
        ? declaredBps[mapping.device_mode] : null;
      target = 'native responsive control on the ' +
        (MODE_LABELS[mapping.device_mode] ||
          mapping.device_mode || 'candidate') +
        ' device mode (' +
        (declaredMode && declaredMode.enabled
          ? 'user-declared enabled on the target' +
            (declaredMode.value
              ? ' at ' + declaredMode.value + ' px' : '') +
            '; declared, not detected'
          : declaredMode
            ? 'declared DISABLED on the target; do not use ' +
              'this device mode there, use the scoped-media-' +
              'query route or enable it first as a user task'
            : 'baseline model unverified for the target; ' +
              'confirm this device is enabled there first') +
        ')';
    }
    return mapping.behaviour + ' -> ' + target + ' [evidence ' +
      (mapping.evidence || 'Measured') + ', confidence ' +
      (mapping.confidence_level || 'Medium') + ']';
  }
  function responsiveSetupLines(blueprint, bpValue, featureName, targetEnv) {
    var rc = responsiveOf(blueprint);
    var tested = testedWidthsOf(rc);
    var summary = rc.breakpoint_summary || {};
    var lines = [];
    lines.push('3. Responsive evidence. Four different things are ' +
      'kept apart in this prompt: test widths sampled, authored ' +
      'source breakpoints, observed change ranges, and the baseline ' +
      'Elementor device model. A test width is never a breakpoint.');
    if (tested.length) {
      lines.push('   - Widths tested (Measured test samples, pass ' +
        (rc.status || 'complete') + '): ' + tested.join(', ') +
        ' px' + (rc.ladder && rc.ladder.name
          ? ' (' + rc.ladder.name + ' ladder, source ' +
            (rc.ladder.source || 'recorded') + ')' : '') +
        '. These widths were chosen for testing; they are not ' +
        'authored breakpoints and not Elementor device breakpoints.');
      var probes = rc.probe_tested_widths || [];
      if (probes.length) {
        lines.push('   - Refinement probe widths tested either ' +
          'side of authored thresholds: ' + probes.join(', ') +
          ' px (also test samples, capped at 12).');
      }
      if ((rc.not_tested_widths || []).length ||
          (rc.failed_widths || []).length) {
        lines.push('   - Widths not tested or failed (Not ' +
          'Detected): not tested ' +
          ((rc.not_tested_widths || []).join(', ') || 'none') +
          ' px; failed ' +
          ((rc.failed_widths || []).join(', ') || 'none') +
          ' px. Behaviour there was not observed.');
      }
    } else {
      lines.push('   - Widths tested: Not Detected. Responsive ' +
        'Scan status is ' + (rc.status || 'not-run') +
        (rc.reason ? ' (' + rc.reason + ')' : '') +
        '; only the base capture viewport was measured, so no ' +
        'width below is presented as tested. Run Responsive Scan ' +
        'for measured responsive evidence.');
    }
    var confirmed = summary.authored_confirmed || [];
    var unverified = summary.authored_unverified || [];
    if (confirmed.length || unverified.length) {
      confirmed.forEach(function (t) {
        lines.push('   - Authored breakpoint confirmed: ' +
          t.value_px + 'px (' + t.direction + ', Source) with ' +
          'layout behaviour differing on both sides (Measured, ' +
          'confidence ' + (t.confidence_level || 'Medium') +
          (t.confirming_bound
            ? ', bounded by tested widths ' +
              t.confirming_bound.last_width_before + 'px and ' +
              t.confirming_bound.first_width_after + 'px' : '') +
          '). This exact value may be used where a mapping below ' +
          'names it.');
      });
      unverified.forEach(function (t) {
        lines.push('   - Authored breakpoint unverified: ' +
          t.value_px + 'px (' + t.direction + ', Source' +
          (t.print_only ? ', print-only, not a layout breakpoint'
            : '') + '). No observed layout change straddled it in ' +
          'tested data, so it is reported authored-but-unverified, ' +
          'not as a confirmed layout breakpoint.');
      });
    } else {
      lines.push('   - Authored breakpoints: none confirmed or ' +
        'unverified in this capture (Not Detected' +
        (rc.authored_media &&
          rc.authored_media.sheets_inaccessible
          ? '; ' + rc.authored_media.sheets_inaccessible +
            ' stylesheet(s) were inaccessible and their media ' +
            'queries were never guessed' : '') +
        '). No exact source threshold is claimed.');
    }
    var ranges = summary.observed_ranges_without_authored_match || [];
    var bounded = (rc.thresholds || []).filter(function (t) {
      return t.status === 'bounded' || t.status === 'inferred';
    });
    if (ranges.length || bounded.length) {
      bounded.forEach(function (t) {
        lines.push('   - Observed change range (' + t.status +
          ', evidence ' + t.evidence + ', confidence ' +
          t.confidence_level + '): layout changes between tested ' +
          'widths ' + t.range.last_width_before + 'px (before) ' +
          'and ' + t.range.first_width_after + 'px (after). The ' +
          'exact threshold inside that range is Not Detected and ' +
          'must not be invented.' +
          (t.derivation ? ' Derivation: ' + t.derivation : ''));
      });
      if (!bounded.length) {
        ranges.forEach(function (r) {
          lines.push('   - Observed change range (bounded, ' +
            'Measured): between tested widths ' +
            r.last_width_before + 'px and ' + r.first_width_after +
            'px; exact threshold Not Detected.');
        });
      }
    } else if (tested.length) {
      lines.push('   - Observed change ranges without an authored ' +
        'match: none. Every observed change is explained by a ' +
        'confirmed authored threshold, or no change was observed ' +
        'at the tested widths (that never proves none exists ' +
        'between samples).');
    } else {
      lines.push('   - Observed change ranges: Not Detected (no ' +
        'widths were measured).');
    }
    var fluid = (rc.observed_changes || []).filter(function (c) {
      return c.classification === 'fluid';
    });
    if (fluid.length) {
      lines.push('   - Fluid scaling observed: ' + fluid.length +
        ' change(s) scale across consecutive tested widths ' +
        '(fluid range, not a stack of breakpoints): ' +
        fluid.slice(0, 5).map(changeLine).join('; ') + '.');
    }
    lines.push('   - Baseline Elementor device model (unverified ' +
      'for the target site): Widescreen ' + bpValue('widescreen') +
      ' min-width, Desktop base, Laptop ' + bpValue('laptop') +
      ', Tablet Extra ' + bpValue('tablet_extra') + ', Tablet ' +
      bpValue('tablet') + ', Mobile Extra ' +
      bpValue('mobile_extra') + ', Mobile ' + bpValue('mobile') +
      '. These baseline Elementor device model values are the ' +
      'Brain Core source-environment values, not target ' +
      'settings. ' +
      (targetEnv && targetEnv.fields &&
        targetEnv.fields.enabled_breakpoints &&
        targetEnv.fields.enabled_breakpoints.value
        ? 'Target breakpoints were user-declared (listed ' +
          'below); the declared set governs, and any mode not ' +
          'declared stays unverified for the target. '
        : 'Do not set them on the target as confirmed ' +
          'settings: verify which devices are enabled on the ' +
          'target and at which values first. ') +
      (featureName ? ' (' + featureName +
        ' under Elementor, Settings, Advanced)' : '') +
      '. Per-device values below name the setting key and device ' +
      'suffix, for example typography_font_size_tablet, and the ' +
      'tested width behind each value.');
    var mappings = rc.elementor_mappings || [];
    if (mappings.length) {
      lines.push('   - Responsive control recommendations per ' +
        'behaviour (' + mappings.length + ' mapping record(s); ' +
        'full records in responsive_capture.elementor_mappings):');
      mappings.slice(0, 40).forEach(function (mapping) {
        lines.push('     - ' + mappingLine(mapping, targetEnv));
      });
      if (mappings.length > 40) {
        lines.push('     - Plus ' + (mappings.length - 40) +
          ' more mapping record(s) in the Blueprint; each names ' +
          'its device mode or scoped-media-query recommendation ' +
          'the same way.');
      }
    } else if (tested.length) {
      lines.push('   - Responsive control recommendations: none ' +
        'recorded, because no layout change needing a device ' +
        'override was observed at the tested widths.');
    }
    var navModes = rc.nav_modes || [];
    if (navModes.length) {
      lines.push('   - Header navigation mode by tested width: ' +
        navModes.map(function (n) {
          return n.test_width + 'px ' + n.mode;
        }).join(', ') + ' (Measured; ambiguous or not-detected ' +
        'modes are labelled as such in the Blueprint).');
    }
    return lines;
  }
  /* M3: tablet/mobile change summary for one section, sourced only
   * from its change records (plus header nav modes for the header). */
  function sectionResponsiveLines(blueprint, section, targetEnv) {
    var rc = responsiveOf(blueprint);
    var tested = testedWidthsOf(rc);
    var lines = [];
    if (!tested.length) {
      lines.push('- Tablet and mobile behaviour: Not Detected ' +
        '(Responsive Scan status ' + (rc.status || 'not-run') +
        '; no widths were measured for this section).');
      lines.push('- Responsive steps for this section ' +
        '(follow in this order): 1. Desktop first at the ' +
        'measured values in this block. 2. Tablet: switch ' +
        'Elementor to Tablet device mode; tablet values ' +
        'are Not Detected here, so check stacking, card ' +
        'width, font sizes and padding against the source ' +
        'at tablet width and set only what differs. ' +
        '3. Mobile: switch to Mobile device mode; mobile ' +
        'values are Not Detected here, verify card width, ' +
        'peek, alignment, pill alignment and tight ' +
        'internal spacing against the source. ' +
        '4. Breakpoints Not Detected; never invent a ' +
        'breakpoint value, scoped Custom CSS media ' +
        'queries only at measured widths.');
      return lines;
    }
    var refs = (section.responsive_changes &&
      section.responsive_changes.change_refs) || [];
    var byId = {};
    (rc.observed_changes || []).forEach(function (c) {
      byId[c.id] = c;
    });
    var changes = refs.map(function (id) { return byId[id]; })
      .filter(Boolean);
    if (!changes.length) {
      lines.push('- Tablet and mobile behaviour: no layout change ' +
        'observed for this section at tested widths ' +
        tested.join(', ') + ' px. That never proves no change ' +
        'exists between samples.');
    } else {
      lines.push('- Tablet and mobile behaviour from observed ' +
        'change records (' + changes.length + '):');
      changes.forEach(function (change) {
        lines.push('  - [' + (change.category || 'layout') + ' / ' +
          (change.classification || 'step') + '] ' +
          changeLine(change) + ' [evidence ' +
          (change.evidence || 'Measured') + ', confidence ' +
          (change.confidence_level || 'Medium') + ']');
      });
    }
    if (section.type === 'header' && (rc.nav_modes || []).length) {
      lines.push('- Header behaviour by tested width: ' +
        rc.nav_modes.map(function (n) {
          return n.test_width + 'px nav mode ' + n.mode +
            (n.evidence_detail &&
              n.evidence_detail.toggle_visible !== undefined
              ? ' (toggle ' +
                (n.evidence_detail.toggle_visible ? 'visible'
                  : 'hidden') + ')' : '');
        }).join(', ') + '.');
    }
    if (section.type === 'footer') {
      var stacking = changes.filter(function (c) {
        return c.category === 'grid-flex' ||
          c.classification === 'stacking' ||
          c.property === 'flex_direction' ||
          c.property === 'column_count';
      });
      lines.push('- Footer stacking: ' + (stacking.length
        ? stacking.map(changeLine).join('; ')
        : 'no footer stacking change observed at tested widths ' +
          tested.join(', ') + ' px') + '.');
    }
    var mappings = (rc.elementor_mappings || []).filter(
      function (m) { return m.section_id === section.id; });
    if (mappings.length) {
      lines.push('- Responsive controls for this section:');
      mappings.slice(0, 20).forEach(function (mapping) {
        lines.push('  - ' + mappingLine(mapping, targetEnv));
      });
    }
    /* Responsive step-by-step (owner order 2026-12-12):
     * desktop, then tablet, then mobile, in Elementor device
     * modes, measured values only. */
    var bpSummary = rc.breakpoint_summary || {};
    var authored = (bpSummary.authored_confirmed || [])
      .map(function (t) { return t.value_px; })
      .filter(function (v) { return v > 0; });
    var tabletChanges = changes.filter(function (c) {
      return c.first_width_after && c.first_width_after > 767 &&
        c.first_width_after <= 1200;
    });
    var mobileChanges = changes.filter(function (c) {
      return c.first_width_after && c.first_width_after <= 767;
    });
    function stepChanges(list, fallback) {
      if (!list.length) return fallback;
      return list.slice(0, 12).map(function (c) {
        return changeLine(c);
      }).join('; ');
    }
    /* PF7-052 per-device measured values inside the
     * section: tablet 1024 and mobile 767 font,
     * padding, gap, column behaviour from change
     * records, honest Not Detected per value. */
    function deviceValues(list, label, width) {
      var vals = list.slice(0, 16).map(function (c) {
        return (c.property || c.category || 'layout') +
          ': ' + str(c.from_value) + ' -> ' +
          str(c.to_value) + ' at ' +
          (c.first_width_after || width) + 'px';
      });
      return '- ' + label + ' (' + width + 'px) ' +
        'measured values: ' + (vals.length
          ? vals.join('; ')
          : 'font-size Not Detected, padding Not ' +
            'Detected, gap Not Detected, column ' +
            'behaviour no change observed at tested ' +
            'widths (keep desktop values, verify ' +
            'against source, never invent)') + '.';
    }
    lines.push(deviceValues(changes.filter(function (c) {
      return c.first_width_after &&
        c.first_width_after > 767 &&
        c.first_width_after <= 1200;
    }), 'Tablet', 1024));
    lines.push(deviceValues(changes.filter(function (c) {
      return c.first_width_after &&
        c.first_width_after <= 767;
    }), 'Mobile', 767));
    lines.push('- Responsive steps for this section ' +
      '(follow in this order):');
    lines.push('  1. Desktop first: build the section at ' +
      'the measured desktop values in this block ' +
      '(layout, columns, font sizes, padding, card ' +
      'width, alignment). Tested widths: ' +
      tested.join(', ') + ' px (Measured).');
    lines.push('  2. Tablet: in Elementor, switch to ' +
      'Tablet device mode (responsive controls at the ' +
      'bottom of the editor panel) and set only the ' +
      'tablet values: ' + stepChanges(tabletChanges,
        'no tablet-specific layout change was observed ' +
        'for this section at the tested widths; keep the ' +
        'desktop values and check stacking, card width ' +
        'and padding against the source at tablet width ' +
        'before changing anything') +
      '. Column count, stacking order, font sizes and ' +
      'padding at tablet come from these measured ' +
      'records, not from defaults.');
    lines.push('  3. Mobile: switch to Mobile device ' +
      'mode and set only the mobile values: ' +
      stepChanges(mobileChanges,
        'no mobile-specific layout change was observed ' +
        'for this section at the tested widths; keep the ' +
        'tablet values and verify card width, peek, ' +
        'alignment and tight internal spacing against ' +
        'the source at mobile width') +
      '. Keep measured card width against the viewport, ' +
      'alignment and stacking order exactly as ' +
      'recorded.');
    lines.push('  4. Breakpoints: ' + (authored.length
      ? 'authored breakpoints confirmed in the source ' +
        'CSS at ' + authored.join(', ') + ' px (Measured); ' +
        'where a measured breakpoint does not align with ' +
        'an Elementor device mode, use scoped Custom CSS ' +
        'with a media query at that measured value on ' +
        'this section container (Advanced > Custom CSS), ' +
        'for example @media (max-width: ' + authored[0] +
        'px) { selector { /* measured values for this ' +
        'width */ } }.'
      : 'no authored breakpoint was confirmed from source ' +
        'CSS (Not Detected); use the Elementor Tablet ' +
        'and Mobile device modes with the measured ' +
        'values above and never invent a breakpoint ' +
        'value. Where this section hits a native ' +
        'limitation, scoped Custom CSS media queries use ' +
        'only measured tested widths from this prompt.'));
    lines.push('  5. Verify each device mode against ' +
      'the source at the tested widths before moving ' +
      'on: same line counts, same gaps, same alignment, ' +
      'badge bar and pill alignment intact on mobile.');
    return lines;
  }
  function qaChecklistWidths(blueprint) {
    var rc = responsiveOf(blueprint);
    var widths = testedWidthsOf(rc).slice();
    (rc.breakpoint_summary &&
      rc.breakpoint_summary.authored_confirmed || [])
      .forEach(function (t) {
        [t.value_px - 1, t.value_px, t.value_px + 1].forEach(
          function (w) {
            if (w > 0 && widths.indexOf(w) === -1) widths.push(w);
          });
      });
    return widths.sort(function (a, b) { return b - a; });
  }

  /* ---------------------------------------------------------------- */
  /* Per device table for a section root (container)                   */
  /* ---------------------------------------------------------------- */
  function fmtBox(m, prefix) {
    if (!m) return '';
    var t = m[prefix + '_top'], r = m[prefix + '_right'],
        b = m[prefix + '_bottom'], l = m[prefix + '_left'];
    if (!has(t) && !has(r) && !has(b) && !has(l)) return '';
    if (t === r && r === b && b === l) return str(t);
    if (t === b && r === l) return str(t) + ' ' + str(r);
    return str(t) + ' ' + str(r) + ' ' + str(b) + ' ' + str(l);
  }
  function isZeroBox(v) {
    if (!has(v)) return true;
    return String(v).replace(/0(px|em|rem|%)?/g, '').replace(/[\s]/g, '') === '';
  }
  function effectiveChain(rootComp) {
    var chain = {};
    if (!rootComp || !rootComp.measure) return chain;
    var eff = {};
    Object.keys(rootComp.measure).forEach(function (k) { eff[k] = rootComp.measure[k]; });
    chain.desktop = Object.assign({}, eff);
    DEVICE_ORDER.forEach(function (mode) {
      var diff = (rootComp.responsive || {})[mode] || {};
      Object.keys(diff).forEach(function (k) { eff[k] = diff[k]; });
      chain[mode] = Object.assign({}, eff);
    });
    return chain;
  }

  /* Auto-menu evidence for prompt tables/lines: attempts and
   * captures from responsive_capture.open_states. */
  function autoMenuAttemptAt(rc, width) {
    var attempts = (rc.open_states &&
      rc.open_states.auto_attempts) || [];
    return attempts.filter(function (a) {
      return a.test_width === width;
    })[0] || null;
  }
  function autoMenuCell(rc, mode) {
    if (mode === 'widescreen' || mode === 'desktop' ||
        mode === 'laptop' || mode === 'tablet_extra') {
      return 'full nav width, toggle not auto-clicked';
    }
    var width = MODE_WIDTHS[mode];
    var attempt = autoMenuAttemptAt(rc, width);
    if (!attempt) return 'Not Detected: no auto-menu attempt';
    if (attempt.status === 'captured') {
      return 'auto-opened menu captured, close verified' +
        (attempt.screenshot_id
          ? ', screenshot ' + attempt.screenshot_id : '');
    }
    if (attempt.status === 'captured-close-unverified') {
      return 'auto-opened menu captured, close NOT verified';
    }
    return 'Not Detected: ' + attempt.status;
  }
  function autoMenuLines(blueprint) {
    var rc = responsiveOf(blueprint);
    var openStates = rc.open_states || {};
    var attempts = openStates.auto_attempts || [];
    var captures = (openStates.captures || []).filter(
      function (c) { return c.method === 'auto-toggle'; });
    var manual = (openStates.captures || []).filter(
      function (c) { return c.method !== 'auto-toggle'; });
    var lines = [];
    if (attempts.length) {
      lines.push('- Mobile/tablet menu (auto-captured): ' +
        captures.length + ' open-menu capture(s) at tested ' +
        'width(s) ' + (captures.map(function (c) {
          return c.width;
        }).join(', ') || 'none') + 'px. PixelForge clicked ' +
        'only the confidently identified menu toggle, captured ' +
        'the open panel structure/styles/geometry, then closed ' +
        'it and verified closed where recorded. Attempts: ' +
        attempts.map(function (a) {
          return a.test_width + 'px ' + a.status;
        }).join('; ') + '. Build the collapsed menu to match ' +
        'the captured open panel at tablet and mobile widths; ' +
        'attempts marked Not Detected or ambiguous were not ' +
        'guess-clicked and must be checked against the source.');
    } else {
      lines.push('- Mobile/tablet menu: no auto-menu attempt ' +
        'is recorded in this Blueprint (Responsive Scan has ' +
        'not run at collapsed-nav widths, or predates auto-' +
        'menu); the open menu state is Not Detected here.');
    }
    if (manual.length) {
      lines.push('- User-opened states also captured by hand: ' +
        manual.map(function (c) {
          return c.state_name + ' at ' + c.width + 'px';
        }).join(', ') + '.');
    }
    return lines;
  }

  function deviceTable(rootComp, blueprint, section) {
    var chain = effectiveChain(rootComp);
    if (!chain.desktop) return [];
    var rc = responsiveOf(blueprint || {});
    var tested = testedWidthsOf(rc);
    /* Widescreen is a min-width layer diffed against desktop. */
    chain.widescreen = Object.assign({}, chain.desktop,
      (rootComp.responsive || {}).widescreen || {});
    var modes = ['widescreen', 'desktop'].concat(DEVICE_ORDER);
    function modeWidth(mode) {
      if (mode === 'desktop') {
        var base = rc.base_viewport || {};
        return base.desktop_reference_width || base.width || null;
      }
      return modeTestedWidth(rc, mode);
    }
    function modeTested(mode) {
      if (mode === 'desktop') return true;
      return modeWidth(mode) !== null;
    }
    function rowDiffers(get) {
      var first = get(chain.desktop);
      return modes.some(function (m) {
        return modeTested(m) && get(chain[m]) !== first;
      });
    }
    function rowHas(get) {
      return modes.some(function (m) {
        return modeTested(m) && has(get(chain[m])) &&
          !isZeroBox(get(chain[m]));
      });
    }
    var rows = [];
    function addRow(label, get, includeIf) {
      if (includeIf === 'differs' && !rowDiffers(get)) return;
      if (includeIf === 'nonzero' && !rowHas(get) &&
          !rowDiffers(get)) return;
      rows.push('| ' + label + ' | ' + modes.map(function (m) {
        if (!modeTested(m)) return 'Not Detected';
        return str(get(chain[m])) || '-';
      }).join(' | ') + ' |');
    }
    addRow('Width (px)', function (m) {
      return m.width ? String(m.width) : '';
    }, 'always');
    addRow('Padding', function (m) { return fmtBox(m, 'padding'); },
      'nonzero');
    addRow('Margin', function (m) { return fmtBox(m, 'margin'); },
      'nonzero');
    addRow('Gap', function (m) { return m.gap; }, 'differs');
    addRow('Direction', function (m) { return m.flex_direction; },
      'differs');
    addRow('Font Size', function (m) { return m.font_size; },
      'differs');
    addRow('Display', function (m) { return m.display; }, 'differs');
    if (section && section.type === 'header') {
      rows.push('| Menu state | ' + modes.map(function (m) {
        return autoMenuCell(rc, m);
      }).join(' | ') + ' |');
    }
    if (!rows.length) return [];
    var header = '| Setting | ' + modes.map(function (m) {
      var w = modeWidth(m);
      return MODE_LABELS[m] + (w ? ' (tested ' + w + 'px)'
        : ' (Not Detected)');
    }).join(' | ') + ' |';
    var lines = [header,
      '| --- | --- | --- | --- | --- | --- | --- | --- |'];
    if (!tested.length) {
      lines.push('| Responsive pass | Not Detected: Responsive ' +
        'Scan has not measured any test width; only the desktop ' +
        'base column is measured |');
    }
    return lines.concat(rows);
  }

  /* ---------------------------------------------------------------- */
  /* Element and container blocks                                      */
  /* ---------------------------------------------------------------- */
  function themeBuilderFlag(blueprint) {
    var env = blueprint && blueprint.elementor_environment;
    var field = env && env.fields && env.fields.theme_builder;
    var value = field ? field.value : 'unknown';
    if (value === 'available' && field.source === 'detected') {
      return 'Theme Builder availability was detected on the user-designated page (a location template rendered there).';
    }
    if (value === 'available') {
      return 'Theme Builder is user-declared available on the target (not detected).';
    }
    if (value === 'unavailable') {
      return 'Theme Builder is declared unavailable on the target, so this template route cannot be followed as written there.';
    }
    return 'Theme Builder availability is unverified for the target (it is a Pro feature); confirm it on the destination site. The baseline pack is not a live inspection of that site.';
  }

  function nativeGroups(lines, native) {
    if (native.content.length) {
      lines.push('- Content settings:');
      native.content.forEach(function (l) { lines.push('  - ' + l); });
    }
    if (native.style.length) {
      lines.push('- Style settings:');
      native.style.forEach(function (l) { lines.push('  - ' + l); });
    }
    if (native.advanced.length) {
      lines.push('- Advanced settings:');
      native.advanced.forEach(function (l) { lines.push('  - ' + l); });
    }
  }

  /* Phase 4 C2/D2/D5/E2 prompt honesty from the translation
   * record: indeterminable conflicts name both values and the
   * basis, unverified inner classes stay flagged, unknown-origin
   * URLs carry their label, sanitization drops are named, and
   * media-scoped blocks state their responsive behaviour. Source
   * selectors are evidence only and are never printed here. */
  function translationHonestyLines(translation) {
    var lines = [];
    if (!translation) return lines;
    (translation.pairing || []).forEach(function (p) {
      if (p.conflict && !p.conflict.determinable) {
        lines.push('  - Authored conflict for ' + p.property +
          ': captured values ' + p.conflict.values.map(
            function (v) { return '"' + v.value + '"'; })
            .join(' and ') + ' conflict and the winner cannot ' +
          'be determined; the CSS uses "' +
          p.conflict.chosen_value + '" because ' +
          p.conflict.why + ' (evidence Inferred, confidence ' +
          'lowered).');
      } else if (p.conflict && p.conflict.determinable) {
        lines.push('  - Authored conflict for ' + p.property +
          ' resolved to "' + p.conflict.chosen_value +
          '": ' + p.conflict.why + '.');
        /* I3: determinable conflicts also name both sides. */
        var detValues = p.conflict.values.map(function (v) {
          return '"' + v.value + '"';
        }).join(' and ');
        lines.push('  - Authored values for ' + p.property +
          ' were ' + detValues + '; the CSS uses "' +
          p.conflict.chosen_value + '" (basis ' + p.basis +
          ', evidence ' + p.evidence + ').');
      } else if (p.property !== 'content' &&
          p.chosen_value !== null &&
          p.chosen_value !== undefined &&
          ((p.authored || []).length || p.computed !== null)) {
        /* I3: authored-vs-computed choice, both values named
         * where they differ; source selectors stay evidence
         * only in the Blueprint and are never printed. */
        var authoredValues = (p.authored || []).map(
          function (a) { return a.value; });
        var differs = authoredValues.some(function (v) {
          return String(v) !== String(p.computed);
        }) || (p.computed !== null &&
          String(p.computed) !== String(p.chosen_value)) ||
          authoredValues.some(function (v) {
            return String(v) !== String(p.chosen_value);
          });
        if (differs) {
          lines.push('  - Value choice for ' + p.property +
            ': authored ' + (authoredValues.length
              ? authoredValues.map(function (v) {
                  return '"' + v + '"';
                }).join(' and ')
              : 'Not Detected') + ', computed ' +
            (p.computed !== null && p.computed !== undefined
              ? '"' + p.computed + '"' : 'Not Detected') +
            '; the CSS uses "' + p.chosen_value +
            '" (basis ' + p.basis + ', evidence ' +
            p.evidence + ').');
        }
      }
    });
    if (translation.selector && translation.selector.unverified) {
      lines.push('  - Unverified inner class: this block targets ' +
        translation.selector.text + ' (' +
        translation.selector.verification_status +
        '); check it against the target site output before ' +
        'relying on the gap CSS.');
    }
    ((translation.sanitization &&
      translation.sanitization.url_labels) || []).forEach(
      function (label) {
        /* Phase 5 Group G2/E4: the gap block names the Asset
         * Library id the labelled url() resolved to, its origin
         * class, and the possibly-expired label when token or
         * signature parameters were stripped. The stripped
         * values never appear. */
        var assetRef = label.asset_id
          ? 'Asset Library entry ' + label.asset_id
          : 'Asset Library entry not recorded for this ' +
            'reference';
        var stripped = (label.stripped_parameters || []).length
          ? '; possibly expired or restricted because ' +
            'parameter(s) ' +
            label.stripped_parameters.join(', ') +
            ' were stripped from the URL'
          : '';
        if (label.origin_class === 'unknown-origin') {
          lines.push('  - Unknown-origin URL label: ' + label.url +
            ' is kept only with this label as an asset ' +
            'reference (' + assetRef + '); it is not a ' +
            'verified target asset. Upload your own authorized ' +
            'copy and replace the url() with the Media Library ' +
            'copy; never hotlink it' + stripped + '.');
        } else if (label.asset_id) {
          lines.push('  - CSS url() asset reference: ' +
            label.url + ' (' + label.origin_class + ', ' +
            assetRef + '); replace the url() with your uploaded ' +
            'Media Library copy on the target, never hotlink ' +
            'the source file' + stripped + '.');
        }
      });
    var dropped = ((translation.sanitization &&
      translation.sanitization.verdicts) || []).filter(
      function (v) { return v.verdict === 'dropped'; });
    if (dropped.length) {
      lines.push('  - Unsafe-rule filtering dropped ' +
        dropped.length + ' declaration(s) from the captured ' +
        'authored CSS (' + dropped.map(function (v) {
          return v.property || 'at-rule';
        }).join(', ') + '); the safe remainder is below and ' +
        'every drop is recorded in the Blueprint translation ' +
        'record.');
    }
    if (translation.fidelity &&
        (translation.fidelity.label !== 'exact' ||
          translation.fidelity.alternative)) {
      lines.push('  - Expected fidelity: ' +
        translation.fidelity.label + '.' +
        (translation.fidelity.alternative
          ? ' Practical alternative: ' +
            translation.fidelity.alternative + '.'
          : ''));
    }
    return lines;
  }

  /* Phase 4 Group H placement completion: hierarchy path,
   * paste location, class assignment per owner decision D4,
   * selector statement, responsive behaviour and the
   * properties left to native controls, stated per block and
   * matching the translation record. */
  function placementLines(translation, gateState) {
    var lines = [];
    if (!translation || !translation.placement) return lines;
    var placement = translation.placement;
    var path = placement.hierarchy_path ||
      placement.target_name;
    if (gateState === 'unavailable') {
      lines.push('  - Placement (reference only, do not ' +
        'paste): ' + path + ' > ' +
        placement.paste_location + ' is where this block ' +
        'would go if Custom CSS existed on the target; it ' +
        'does not, so use the native approximation above.');
    } else if (gateState === 'unfillable') {
      lines.push('  - Placement: no CSS block is emitted ' +
        'for ' + path + ', so there is nothing to paste ' +
        'into ' + placement.paste_location + '; the ' +
        'hierarchy path names the element the limitation ' +
        'belongs to.');
    } else if (placement.hierarchy_path) {
      lines.push('  - Placement: ' + placement.hierarchy_path +
        ' > ' + placement.paste_location + '.');
    } else {
      lines.push('  - Placement: paste into ' +
        placement.paste_location + ' on ' +
        placement.target_name + '.');
    }
    var classAssignment = placement.class_assignment;
    if (classAssignment && classAssignment.required) {
      lines.push('  - Class assignment required: ' +
        classAssignment.instruction);
    } else {
      lines.push('  - No class assignment is needed for ' +
        'this block.');
    }
    lines.push(gateState === 'unfillable'
      ? '  - Selector: no selector is emitted with this ' +
        'unfillable gap; a filled block here would use the ' +
        'selector keyword, never a source selector.'
      : '  - Selector: the block uses the selector ' +
        'keyword, which Elementor replaces with this element ' +
        'wrapper; no source selector is pasted.');
    lines.push('  - Responsive behaviour: ' +
      (placement.responsive_behaviour ||
        translation.responsive_behaviour ||
        'applies at all widths') + '.');
    if (placement.left_to_native &&
        placement.left_to_native.length) {
      lines.push('  - Left to native controls (not in this ' +
        'CSS): ' + placement.left_to_native.join(', ') + '.');
    } else {
      lines.push('  - Left to native controls (not in this ' +
        'CSS): none recorded for this element; do not ' +
        'duplicate native settings into this block.');
    }
    return lines;
  }

  /* J2: gap wording follows the Custom CSS gate. Unavailable
   * means no paste instruction into a control the target is
   * known not to have; the CSS is reference only with the
   * native approximation named. */
  function gapBlockLines(g, availability, where, translation) {
    var gate = g.classification &&
      g.classification.custom_css_gate;
    var state = gate ? gate.state
      : availability && availability.custom_css === 'available'
        ? 'available'
        : availability &&
            availability.custom_css === 'unavailable'
          ? 'unavailable' : 'unknown';
    var lines = [];
    if (!g.css) {
      /* Phase 4 D5/G: an emptied block, an unsupported effect
       * or a responsive gap with no generatable value is an
       * honest unfillable record, never an empty paste block. */
      var noCssKind = 'unfillable';
      lines.push('- Custom CSS gap (' + noCssKind + '): ' + g.name +
        (g.classification ? ' [gap classification: ' +
          g.classification.kind + ', decision step 5]' : '') +
        '. Covers this limitation: ' + g.reason + ' ' +
        (translation && translation.unfillable_reason
          ? translation.unfillable_reason + ' ' : '') +
        'Native approximation: ' +
        (gate ? gate.native_approximation : 'use the closest ' +
          'verified native settings') + '.');
      translationHonestyLines(translation).forEach(function (l) {
        lines.push(l);
      });
      placementLines(translation, 'unfillable').forEach(function (l) {
        lines.push(l);
      });
      return lines;
    }
    if (state === 'unavailable') {
      lines.push('- Custom CSS gap (unfillable by Custom CSS ' +
        'on this target): ' + g.name +
        (g.classification ? ' [gap classification: ' +
          g.classification.kind + ', decision step 5]' : '') +
        '. Covers this limitation: ' + g.reason +
        ' Custom CSS is not available on the target, so do ' +
        'not paste the reference CSS below into Advanced > ' +
        'Custom CSS or any control the target does not have. ' +
        'Native approximation: ' +
        (gate ? gate.native_approximation : 'use the closest ' +
          'verified native settings') +
        '. Addon alternative: ' +
        (gate && gate.addon_alternative
          ? gate.addon_alternative
          : 'a dedicated addon category, owner decision, ' +
            'never assumed installed') + '.');
      translationHonestyLines(translation).forEach(function (l) {
        lines.push(l);
      });
      placementLines(translation, 'unavailable').forEach(function (l) {
        lines.push(l);
      });
      lines.push(FENCE + 'css');
      lines.push('/* Reference only: not pasteable on this ' +
        'target. */');
      lines.push(g.css);
      lines.push(FENCE);
      return lines;
    }
    var cssFlag = state === 'available'
      ? 'Custom CSS is user-declared available on the target (not detected; Custom CSS has no detection path).'
      : 'Custom CSS availability is unverified for the target (it is a Pro control); confirm it on the destination site before relying on this block.' +
        (gate ? ' If it is unavailable there, native ' +
          'approximation: ' + gate.native_approximation + '.'
          : '');
    lines.push('- Custom CSS gap: ' + g.name +
      (g.classification ? ' [gap classification: ' +
        g.classification.kind + ', decision step 5]' : '') +
      '. Covers this limitation: ' + g.reason +
      ' Paste into this ' + where + ': Advanced > Custom CSS. ' +
      cssFlag);
    translationHonestyLines(translation).forEach(function (l) {
      lines.push(l);
    });
    placementLines(translation).forEach(function (l) {
      lines.push(l);
    });
    lines.push(FENCE + 'css');
    lines.push(g.css);
    lines.push(FENCE);
    return lines;
  }


  /* ---------------------------------------------------------------- */
  /* Phase 3 Group M1: capability and limitation traceability. Every  */
  /* widget/pattern/container block names the profile record its     */
  /* capability and limits came from: pack version, coverage full or  */
  /* partial, evidence sources and last validation date. Partial     */
  /* coverage and known-absence decisions say so in the block; an    */
  /* absence record never grows a fabricated profile. Baseline       */
  /* profile facts stay unverified for the target (M2/M3).           */
  /* ---------------------------------------------------------------- */
  function packVersionOf(pack) {
    return pack && pack.identity && pack.identity.pack_version
      ? pack.identity.pack_version
      : 'Not Detected (this pack carries no identity record)';
  }
  function profileSourceText(profile) {
    if (!profile) return '';
    var parts = [];
    if (Array.isArray(profile.evidence_source) &&
        profile.evidence_source.length) {
      parts.push('evidence source: ' +
        profile.evidence_source.join(', '));
    }
    if (profile.last_validation_date) {
      parts.push('last validation ' +
        profile.last_validation_date);
    }
    if (profile.render_verified) {
      parts.push('render-verified in the baseline environment');
    }
    return parts.length ? '; ' + parts.join('; ') : '';
  }
  function knowledgeSourceLine(el, pack) {
    var decision = el.decision || {};
    var absence = decision.absence_record;
    if (absence) {
      return '- Knowledge source: known-absence record "' +
        absence.name + '" in Brain Core ' +
        packVersionOf(pack) + '. That widget is not in the ' +
        'baseline inventory, so its capability is Not ' +
        'Detected and no profile, controls or limitations ' +
        'are fabricated for it; this block is the documented ' +
        'container-pattern fallback. Decision confidence: ' +
        (decision.confidence || el.confidence || 'Low') + '.';
    }
    if (el.kind === 'widget' && el.widgetKey) {
      var entry = pack && pack.widgets
        ? pack.widgets[el.widgetKey] : null;
      var profile = entry && entry.profile;
      var coverage = (entry && entry.behaviour_coverage) ||
        (profile && profile.behaviour_coverage) ||
        (el.partial_coverage ? 'partial' : 'Not Detected');
      var line = '- Knowledge source: pack record "' +
        el.widgetKey + '" in Brain Core ' +
        packVersionOf(pack) + '; behaviour coverage ' +
        coverage + profileSourceText(profile) +
        '. Capability and limits below come from that ' +
        'profile record (baseline facts, unverified for ' +
        'the target until target evidence exists). ' +
        'Decision confidence: ' +
        (decision.confidence || el.confidence || 'Medium') +
        ' (evidence ' + (decision.evidence || 'Inferred') +
        ').';
      if (coverage === 'partial' || el.partial_coverage) {
        line += ' PARTIAL coverage: this profile is ' +
          'incomplete, so its purpose and limits are ' +
          'lower-confidence and may miss controls or ' +
          'behaviour; check the widget on the target ' +
          'before relying on it.';
      }
      return line;
    }
    /* Rerouted decisions (for example form-addon-discussion
     * when Pro is absent) carry a decision label, not a
     * widget: never claim a pack record for the label.
     * Capability and limits trace to the original widget
     * record named in the decision capability claims. */
    var tracedSlug = null;
    (decision.capability_claims || []).forEach(function (c) {
      if (!tracedSlug && c.reference &&
          c.reference.widget && pack && pack.widgets &&
          pack.widgets[c.reference.widget]) {
        tracedSlug = c.reference.widget;
      }
    });
    if (el.kind !== 'widget' && tracedSlug &&
        el.widgetKey && el.widgetKey !== 'container' &&
        !(pack && pack.widgets && pack.widgets[el.widgetKey])) {
      var traced = pack.widgets[tracedSlug];
      return '- Knowledge source: no pack record exists ' +
        'for "' + el.widgetKey + '" because that is a ' +
        'decision label (chosen kind ' +
        ((decision.chosen && decision.chosen.kind) ||
          el.kind) + '), not a widget. Capability and ' +
        'limits below trace to pack record "' + tracedSlug +
        '" in Brain Core ' + packVersionOf(pack) +
        '; behaviour coverage ' +
        ((traced.profile &&
          traced.profile.behaviour_coverage) ||
          traced.behaviour_coverage || 'Not Detected') +
        profileSourceText(traced.profile) +
        '. That widget is not assumed available on the ' +
        'target. Decision confidence: ' +
        (decision.confidence || el.confidence || 'Low') +
        ' (evidence ' + (decision.evidence || 'Inferred') +
        ').';
    }
    if (el.kind === 'pattern' ||
        (decision.chosen &&
          decision.chosen.kind === 'addon-discussion')) {
      var patternName = (decision.chosen &&
          decision.chosen.pattern) || el.pattern_name ||
        'pattern';
      var patternProfile = pack && pack.pattern_profiles
        ? pack.pattern_profiles[patternName] : null;
      return '- Knowledge source: ' +
        (patternProfile
          ? 'pattern profile "' + patternName + '"'
          : 'pattern catalogue record "' + patternName + '"') +
        ' in Brain Core ' + packVersionOf(pack) +
        profileSourceText(patternProfile) +
        '; component widgets are checked against their own ' +
        'pack records separately. Decision confidence: ' +
        (decision.confidence || el.confidence || 'Medium') +
        ' (evidence ' + (decision.evidence || 'Inferred') +
        ').';
    }
    var containerProfile = pack && pack.container
      ? pack.container.profile : null;
    return '- Knowledge source: container profile in ' +
      'Brain Core ' + packVersionOf(pack) +
      profileSourceText(containerProfile) +
      '; a Flexbox Container holds no content of its own, ' +
      'children carry the editable content. Decision ' +
      'confidence: ' +
      (decision.confidence || el.confidence || 'Medium') +
      ' (evidence ' + (decision.evidence || 'Inferred') +
      ').';
  }
  function limitationSourceSuffix(el, pack, text) {
    /* Decision labels (form-addon-discussion) trace to the
     * original widget record in the capability claims. */
    var slug = el.widgetKey;
    if (slug && pack && pack.widgets && !pack.widgets[slug]) {
      var claims = (el.decision &&
        el.decision.capability_claims) || [];
      for (var i = 0; i < claims.length; i++) {
        var ref = claims[i].reference;
        if (ref && ref.widget && pack.widgets[ref.widget]) {
          slug = ref.widget;
          break;
        }
      }
    }
    var entry = slug && pack && pack.widgets
      ? pack.widgets[slug] : null;
    var found = ((entry && entry.limitations) || [])
      .filter(function (l) {
        return l && typeof l === 'object' && l.text === text;
      })[0];
    if (found && found.source) {
      return ' (source: ' + found.source + ', pack record "' +
        slug + '")';
    }
    if (el.kind === 'container' || el.kind === 'pattern') {
      return ' (source: container/pattern profile, ' +
        'Brain Core ' + packVersionOf(pack) + ')';
    }
    if (!slug || slug === 'container' ||
        !(pack && pack.widgets && pack.widgets[slug])) {
      return ' (source: container profile, Knowledge ' +
        'Pack ' + packVersionOf(pack) + ')';
    }
    return ' (source: pack record "' + slug + '")';
  }


  /* Image box specification (owner order 2026-12-12): the prompt
   * cannot embed the actual image, so every image is described as
   * a ready box: exact rendered size and aspect ratio, object-fit,
   * radius, border, shadow, position offset inside its container,
   * and decorative layers behind/around it (offset colour block,
   * pseudo-element shape, overlay) with measured colour, offset
   * direction and size. Placing the image in the box completes
   * the design. Fields not captured say Not Detected. */
  function isImageComp(comp) {
    if (!comp) return false;
    if (comp.media && comp.media.kind === 'image') return true;
    return comp.type === 'image' || comp.tag === 'img' ||
      comp.tag === 'picture';
  }

  function px(v) {
    return (typeof v === 'number' && isFinite(v))
      ? Math.round(v * 10) / 10 + 'px' : null;
  }
  /* First corner token of a border-radius value, so an
   * attached badge bar gets border-radius: Rpx Rpx 0 0
   * (top corners only, bottom corners 0, flush). */
  function radiusToken(v) {
    if (!v) return null;
    var m = String(v).match(/\d+(\.\d+)?(px|%|em|rem)/);
    return m ? m[0] : null;
  }

  /* PF7-038 per-corner radius: TL TR BR BL always stated
   * separately, never one value all around. Elementor
   * Border Radius has four separate corner options
   * (unlink them); Custom CSS uses the four-value form. */
  var CORNER_KEYS = ['border-top-left-radius',
    'border-top-right-radius', 'border-bottom-right-radius',
    'border-bottom-left-radius'];
  /* PF7-051: computed pill radius can arrive as
   * 2.68435e+07px; cap px radius at 999px (pill) and
   * percent at 100% so shape naming stays consistent. */
  function normalizeRadiusVal(v) {
    if (v === null || v === undefined) return v;
    var s = String(v).trim();
    var m = /^(-?[\d.]+(?:e[+-]?\d+)?)(px|%)$/i.exec(s);
    if (!m) return s;
    var n = parseFloat(m[1]);
    if (!isFinite(n)) return s;
    if (m[2].toLowerCase() === 'px') {
      return (n > 999 ? 999 : Math.round(n * 100) / 100) + 'px';
    }
    return (n > 100 ? 100 : n) + '%';
  }
  /* PF7-053: 999px only for a measured pill/circle;
   * otherwise cap at half the smaller box side. With
   * no box known, a huge computed value is stated as
   * pill radius to verify, never blanket 999px on a
   * small element. */
  function capRadiusVal(v, w, h) {
    var n = normalizeRadiusVal(v);
    var m = /^(-?[\d.]+)px$/.exec(String(n));
    if (!m) return n;
    var num = parseFloat(m[1]);
    if (w && h) {
      var cap = Math.min(w, h) / 2;
      if (num > cap) {
        return Math.round(cap * 100) / 100 + 'px';
      }
    }
    return n;
  }
  function cornerRadius(st, box) {
    st = st || {};
    var vals = CORNER_KEYS.map(function (k) {
      var v = st[k];
      if (v) return String(v).trim();
      /* Shorthand fallback expanded by position. */
      var sh = String(st['border-radius'] || '').trim()
        .split(/\s+/).filter(Boolean);
      if (!sh.length) return null;
      var idx = CORNER_KEYS.indexOf(k);
      if (sh.length === 1) return sh[0];
      if (sh.length === 2) return sh[idx % 2 === 0 ? 0 : 1];
      if (sh.length === 3) return sh[[0, 1, 2, 1][idx]];
      return sh[idx];
    });
    if (vals.every(function (v) { return !v; })) return null;
    vals = vals.map(function (v) {
      return normalizeRadiusVal(v || '0px');
    });
    /* PF7-052: 999px only where measured pill/circle;
     * cap every corner at half the smaller box side so
     * a 36px chip states 18px, never blanket 999px. */
    if (box && box.width && box.height) {
      var cap = Math.min(box.width, box.height) / 2;
      vals = vals.map(function (v) {
        var m = /^(-?[\d.]+)px$/.exec(v);
        if (!m) return v;
        var n = parseFloat(m[1]);
        return (n > cap ? Math.round(cap * 100) / 100
          : n) + 'px';
      });
    }
    var top = vals[0] !== '0px' && vals[1] !== '0px' &&
      vals[2] === '0px' && vals[3] === '0px';
    var bottom = vals[0] === '0px' && vals[1] === '0px' &&
      vals[2] !== '0px' && vals[3] !== '0px';
    /* PF7-039 radius justify: pattern is a measured
     * detection result, never a blanket assumption. */
    var rounded = vals.map(function (v) {
      return v !== '0px';
    });
    var count = rounded.filter(Boolean).length;
    var names = ['top-left', 'top-right', 'bottom-right',
      'bottom-left'];
    var which = names.filter(function (n, i) {
      return rounded[i];
    }).join(' + ');
    var pattern = count === 4 ? 'all four corners rounded'
      : count === 0 ? 'no corner rounded (square corners)'
      : count === 1 ? 'one corner rounded (' + which + ')'
      : count === 2 ? 'two corners rounded (' + which + ')'
      : 'three corners rounded (' + which + ')';
    return { vals: vals, css: vals.join(' '),
      label: 'TL ' + vals[0] + ' / TR ' + vals[1] +
        ' / BR ' + vals[2] + ' / BL ' + vals[3],
      asymmetric: new Set(vals).size > 1,
      roundedCount: count, pattern: pattern,
      strip: top ? 'top' : bottom ? 'bottom' : null };
  }
  function radiusInstruction(cr) {
    if (!cr) return 'border-radius per corner Not Detected';
    var base = 'border-radius per corner (TL / TR / BR / ' +
      'BL) ' + cr.label + '; RADIUS JUSTIFY CHECK: in ' +
      'the reference this element has ' + cr.pattern +
      '. Justify against the reference before building: ' +
      'is the radius on all four corners, two corners, ' +
      'one corner, or none? Build exactly the measured ' +
      'pattern above. The pattern is a detection result, ' +
      'not an assumption: never apply a top-only or ' +
      'bottom-only pattern by blanket rule when the ' +
      'reference differs. Set Elementor Border Radius ' +
      'four separate corner options (unlink the corners) ' +
      'to exactly these values, never one value all ' +
      'around; Custom CSS form: border-radius: ' + cr.css + ';';
    if (cr.strip === 'top') {
      base += ' This is a card-top label bar / header ' +
        'strip: top corners rounded, bottom corners 0, ' +
        'flush with the card below.';
    } else if (cr.strip === 'bottom') {
      base += ' This is a bottom strip: bottom corners ' +
        'rounded, top corners 0, flush with the card above.';
    }
    return base;
  }

  /* PF7-018 scaled pixel values: when the source content
   * width is not the 1140 frame, stating the ratio alone
   * failed live (builder used default small gaps and an
   * oversized image). Every key measurement is therefore
   * converted here, once, and stated as explicit target px
   * the builder copies directly, never recalculates. */
  function frameScaleOf(root) {
    if (!root) return null;
    var kids = (root.children || []).filter(function (c) {
      return c && c.bbox && c.bbox.width > 0;
    });
    var src = null;
    if (kids.length) {
      src = Math.max.apply(null, kids.map(function (c) {
        return c.bbox.x + c.bbox.width;
      })) - Math.min.apply(null, kids.map(function (c) {
        return c.bbox.x;
      }));
    } else if (root.bbox && root.bbox.width) {
      src = root.bbox.width;
    }
    /* PF7-050: a carousel track extends past the section
     * by design; that overflow is not content width and
     * must not scale the whole section down. */
    if (root.bbox && root.bbox.width && src &&
        src > root.bbox.width) {
      src = root.bbox.width;
    }
    if (!src || src <= 0) return null;
    var ratio = 1140 / src;
    /* Only scale DOWN an oversized source. Content
     * narrower than the frame is the design itself
     * (insets, centred narrow columns); scaling it up
     * would inflate every measurement. */
    return { srcContentW: src, ratio: ratio,
      applies: src > 1140 * 1.02 };
  }
  function scaledVal(v, frame) {
    return (frame && frame.applies &&
      typeof v === 'number' && isFinite(v))
      ? Math.round(v * frame.ratio) : null;
  }
  function parsePxVal(v) {
    if (typeof v === 'number') return v;
    var m = /^(-?[\d.]+(?:e[+-]?\d+)?)px$/i.exec(
      String(v || '').trim());
    return m ? parseFloat(m[1]) : null;
  }
  function largeGapFlag(sourceGap, frame) {
    if (!(sourceGap > 64)) return '';
    var target = scaledVal(sourceGap, frame);
    return ' LARGE GAP: DO NOT COLLAPSE this gap to a ' +
      'default small gap. Set exactly ' +
      (target !== null ? target + 'px (target value on ' +
        'the 1140 frame, scaled from measured ' +
        Math.round(sourceGap) + 'px source)'
        : Math.round(sourceGap) + 'px (Measured)') +
      '; a large measured gap is deliberate design ' +
      'breathing space, not an error.';
  }

  function pseudoLayerText(which, entry) {
    if (!entry) return null;
    var st = entry.styles || {};
    var bits = [];
    var bg = entry.background_color || st['background-color'];
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
      bits.push('background ' + bg);
    }
    if (entry.background_image &&
        entry.background_image !== 'none') {
      bits.push('background-image ' +
        shortText(entry.background_image, 100));
    }
    ['width', 'height', 'top', 'right', 'bottom', 'left',
     'transform', 'border-radius', 'opacity', 'z-index']
      .forEach(function (k) {
        if (st[k] && st[k] !== 'auto' && st[k] !== 'none') {
          bits.push(k + ' ' + st[k]);
        }
      });
    if (!bits.length) return null;
    return '::' + which + ' decorative layer (' +
      (entry.classification || 'pseudo-element') + '): ' +
      bits.join(', ') + ' (Measured). Build it behind/around ' +
      'the image box exactly as measured; it is appearance ' +
      'only, never content.';
  }

  function imageBoxLines(el, byId, frame) {
    var comp = el && el.comp;
    if (!isImageComp(comp)) return [];
    var lines = [];
    var st = comp.styles || {};
    var bbox = comp.bbox || {};
    var media = comp.media || {};
    var rendered = media.rendered || bbox;
    var w = rendered.width, h = rendered.height;
    lines.push('- Image box (ready to receive the image; the ' +
      'prompt cannot embed the image itself):');
    if (px(w) && px(h)) {
      var ratio = h > 0 ? (w / h) : 0;
      lines.push('  - Box size: ' + px(w) + ' x ' + px(h) +
        ' rendered (Measured), aspect ratio ' +
        (ratio ? ratio.toFixed(2) + ':1' : 'Not Detected') +
        '. Set the Image widget to this exact box (width and ' +
        'height/aspect ratio) before placing the image.');
      lines.push('  - Aspect ratio hard constraint: ' +
        (ratio ? ratio.toFixed(2) + ':1' : 'Not Detected') +
        ' (Measured). Box height is always box width divided ' +
        'by ' + (ratio ? ratio.toFixed(2) : 'the ratio') +
        '; set max-width ' +
        (st['max-width'] && st['max-width'] !== 'none'
          ? st['max-width'] + ' (Measured)'
          : px(w) + ' (measured box width)') +
        ' and max-height ' +
        (st['max-height'] && st['max-height'] !== 'none'
          ? st['max-height'] + ' (Measured)'
          : px(h) + ' (measured box height)') +
        '. Never stretch the image beyond this box and ' +
        'never let it grow taller than the ratio allows. ' +
        'Whether the full image is visible or cropped is ' +
        'decided by the single object-fit instruction ' +
        'below, never both. At narrower breakpoints the ' +
        'box shrinks ' +
        'with the same ratio; height follows width.');
    } else {
      lines.push('  - Box size: Not Detected (rendered size ' +
        'was not captured); measure the source before placing ' +
        'the image.');
    }
    if (px(w) && px(h) && h > 0 && w / h >= 1.5) {
      lines.push('  - Wide image: this is a wide ' +
        (w / h).toFixed(2) + ':1 image, so its box stays ' +
        'shorter than it is wide: max-width ' +
        (st['max-width'] && st['max-width'] !== 'none'
          ? st['max-width'] : px(w)) + ', max-height ' +
        (st['max-height'] && st['max-height'] !== 'none'
          ? st['max-height'] : px(h)) +
        ', aspect-ratio ' + (w / h).toFixed(2) +
        ' / 1 on the box, object-fit ' +
        (st['object-fit'] || 'Not Detected') +
        ' as measured. ' +
        (st['object-fit'] === 'cover'
          ? 'Object-fit cover fills this box and crops as ' +
            'the crop analysis below states; the full image ' +
            'is not visible. '
          : st['object-fit'] === 'fill'
            ? 'Object-fit fill stretches the image to this ' +
              'box; distortion warning applies. '
            : 'The full image stays visible inside this ' +
              'box. ') +
        'Never let the box grow taller than the measured ' +
        'max-height or the image render larger than the ' +
        'measured box.');
    }
    var intrinsic = media.intrinsic || {};
    lines.push('  - Source image intrinsic size: ' +
      (intrinsic.width && intrinsic.height
        ? intrinsic.width + ' x ' + intrinsic.height +
          'px (Measured)'
        : 'Not Detected') +
      (comp.alt ? '; alt text "' + shortText(comp.alt, 80) + '"'
        : '; alt text Not Detected') + '.');
    lines.push('  - Object fit: ' +
      (st['object-fit'] || 'Not Detected') +
      '; object position: ' +
      (st['object-position'] || 'Not Detected') +
      ' (Measured where shown).');
    /* Crop analysis (PF7-010): compare rendered box aspect with
     * intrinsic aspect so a wide fully-visible image is never
     * rebuilt in a tall box cropping its sides. */
    if (px(w) && px(h) && intrinsic.width && intrinsic.height) {
      var boxRatio = w / h;
      var intRatio = intrinsic.width / intrinsic.height;
      var fit = st['object-fit'] || null;
      var pos = st['object-position'] || null;
      var diffPct = Math.abs(boxRatio - intRatio) / intRatio *
        100;
      var cropText;
      function posShare(v, fallback) {
        if (!v) return fallback;
        var m = /(-?\d+(?:\.\d+)?)%/.exec(v);
        if (m) return parseFloat(m[1]) / 100;
        if (/left|top/.test(v)) return 0;
        if (/right|bottom/.test(v)) return 1;
        return fallback;
      }
      if (diffPct <= 2) {
        cropText = 'the box aspect matches the intrinsic ' +
          'aspect, so the full image is visible with no ' +
          'crop. Rebuild must also show the full image: ' +
          'keep this aspect-ratio box (or object-fit ' +
          'contain), never force the image into a taller ' +
          'or narrower box that crops its sides';
      } else if (fit === 'cover') {
        if (boxRatio < intRatio) {
          var cropTotal = (1 - boxRatio / intRatio) * 100;
          var shareX = posShare(pos, 0.5);
          cropText = 'object-fit cover in a box narrower ' +
            'than the image crops the left and right sides: ' +
            cropTotal.toFixed(1) + '% of the image width is ' +
            'cropped in total, about ' +
            (cropTotal * shareX).toFixed(1) + '% from the ' +
            'left and ' + (cropTotal * (1 - shareX))
              .toFixed(1) + '% from the right at the ' +
            'measured object-position. Reproduce exactly ' +
            'this crop; do not crop more by making the box ' +
            'taller or narrower than measured';
        } else {
          var cropTotalY = (1 - intRatio / boxRatio) * 100;
          var posParts = (pos || '').split(/\s+/);
          var shareY = posShare(posParts[1] || pos, 0.5);
          cropText = 'object-fit cover in a box wider ' +
            'than the image crops the top and bottom: ' +
            cropTotalY.toFixed(1) + '% of the image height ' +
            'is cropped in total, about ' +
            (cropTotalY * shareY).toFixed(1) + '% from the ' +
            'top and ' + (cropTotalY * (1 - shareY))
              .toFixed(1) + '% from the bottom at the ' +
            'measured object-position. Reproduce exactly ' +
            'this crop';
        }
      } else if (fit === 'contain' || fit === 'scale-down') {
        cropText = 'object-fit ' + fit + ' shows the full ' +
          'image inside the box with empty space on the ' +
          (boxRatio < intRatio ? 'top and bottom' :
            'left and right') + '. Rebuild must show the ' +
          'full image the same way, never crop it with ' +
          'cover or a mismatched tall box';
      } else if (fit === 'fill') {
        cropText = 'object-fit fill stretches the image to ' +
          'the box (aspect mismatch ' + diffPct.toFixed(1) +
          '%): distortion warning, the image is neither ' +
          'fully visible undistorted nor cropped, it is ' +
          'stretched. Reproduce the measured box exactly ' +
          'only because the source does this';
      } else {
        cropText = 'object-fit Not Detected and the box ' +
          'aspect differs from the intrinsic aspect by ' +
          diffPct.toFixed(1) + '%, so whether the source ' +
          'crops is Not Detected. Check the source: if it ' +
          'shows the full image, rebuild with a matching ' +
          'aspect-ratio box or object-fit contain and ' +
          'never crop the sides; if it crops, reproduce ' +
          'the measured box and object-position exactly';
      }
      lines.push('  - Image crop analysis: rendered box ' +
        'aspect ' + boxRatio.toFixed(2) + ':1, intrinsic ' +
        'image aspect ' + intRatio.toFixed(2) + ':1, ' +
        'object-fit ' + (fit || 'Not Detected') +
        ', object-position ' + (pos || 'Not Detected') +
        ' (Measured where shown); ' + cropText + '.');
    } else {
      lines.push('  - Image crop analysis: Not Detected ' +
        '(intrinsic size or rendered box was not ' +
        'captured); check the source before choosing ' +
        'object-fit, and if the source shows the full ' +
        'image never crop its sides in the rebuild.');
    }
    var crImg = cornerRadius(st, comp.bbox);
    lines.push('  - Border radius: ' +
      (crImg ? radiusInstruction(crImg) + ' (Measured)'
        : 'Not Detected') + '.');
    var borderBits = [];
    if (st['border-width'] && st['border-width'] !== '0px') {
      borderBits.push(st['border-width']);
    }
    if (st['border-style'] && st['border-style'] !== 'none') {
      borderBits.push(st['border-style']);
    }
    if (st['border-color']) borderBits.push(st['border-color']);
    lines.push('  - Border: ' +
      (borderBits.length ? borderBits.join(' ') + ' (Measured)'
        : 'none measured / Not Detected') +
      '; box shadow: ' +
      (st['box-shadow'] && st['box-shadow'] !== 'none'
        ? st['box-shadow'] + ' (Measured)'
        : 'none measured / Not Detected') + '.');
    if (st.transform && st.transform !== 'none') {
      lines.push('  - Transform on the image: ' + st.transform +
        ' (Measured).');
    }
    /* Position/offset inside its container. */
    var parent = byId && comp.parent_id ? byId[comp.parent_id]
      : null;
    var geo = comp.geometry || {};
    if (parent && parent.bbox && px(bbox.x) && px(parent.bbox.x)) {
      var dx = bbox.x - parent.bbox.x;
      var dy = bbox.y - parent.bbox.y;
      var rightGap = (parent.bbox.x + parent.bbox.width) -
        (bbox.x + bbox.width);
      var bottomGap = (parent.bbox.y + parent.bbox.height) -
        (bbox.y + bbox.height);
      lines.push('  - Position in container: offset ' + px(dx) +
        ' from container left, ' + px(dy) + ' from container ' +
        'top; ' + px(rightGap) + ' clear on the right, ' +
        px(bottomGap) + ' clear at the bottom (Measured from ' +
        'rendered boxes). Negative values mean the image ' +
        'bleeds past the container edge; keep that bleed.');
    } else if (Array.isArray(geo.offset)) {
      lines.push('  - Position in container: offset ' +
        geo.offset.map(px).join(', ') + ' (Measured).');
    } else {
      lines.push('  - Position in container: Not Detected ' +
        '(parent box was not captured with this image).');
    }
    /* Decorative layers: own pseudo, parent pseudo, and empty
     * coloured siblings overlapping the image (offset shapes). */
    var layers = [];
    ['before', 'after'].forEach(function (which) {
      var own = comp.pseudo &&
        pseudoLayerText(which, comp.pseudo[which]);
      if (own) layers.push('image ' + own);
      var par = parent && parent.pseudo &&
        pseudoLayerText(which, parent.pseudo[which]);
      if (par) layers.push('container ' + par);
    });
    if (parent && Array.isArray(parent.children)) {
      parent.children.forEach(function (sib) {
        if (!sib || sib.id === comp.id || !sib.bbox) return;
        if (sib.text && sib.text.trim()) return;
        var sst = sib.styles || {};
        var bg = sst['background-color'];
        var bgImg = sst['background-image'];
        var coloured = (bg && bg !== 'rgba(0, 0, 0, 0)' &&
          bg !== 'transparent') ||
          (bgImg && bgImg !== 'none');
        if (!coloured) return;
        var overlapX = Math.min(bbox.x + bbox.width,
          sib.bbox.x + sib.bbox.width) -
          Math.max(bbox.x, sib.bbox.x);
        var overlapY = Math.min(bbox.y + bbox.height,
          sib.bbox.y + sib.bbox.height) -
          Math.max(bbox.y, sib.bbox.y);
        if (overlapX <= 0 || overlapY <= 0) return;
        var peek = [];
        if (sib.bbox.x < bbox.x) {
          peek.push(px(bbox.x - sib.bbox.x) + ' peeking on the left');
        }
        if (sib.bbox.y < bbox.y) {
          peek.push(px(bbox.y - sib.bbox.y) + ' peeking at the top');
        }
        if (sib.bbox.x + sib.bbox.width > bbox.x + bbox.width) {
          peek.push(px(sib.bbox.x + sib.bbox.width -
            (bbox.x + bbox.width)) + ' peeking on the right');
        }
        if (sib.bbox.y + sib.bbox.height > bbox.y + bbox.height) {
          peek.push(px(sib.bbox.y + sib.bbox.height -
            (bbox.y + bbox.height)) + ' peeking at the bottom');
        }
        var peekR = Math.max(0, sib.bbox.x + sib.bbox.width -
          (bbox.x + bbox.width));
        var peekB = Math.max(0, sib.bbox.y + sib.bbox.height -
          (bbox.y + bbox.height));
        var peekL = Math.max(0, bbox.x - sib.bbox.x);
        var peekT = Math.max(0, bbox.y - sib.bbox.y);
        layers.push('offset decorative shape behind the ' +
          'image: ' + px(sib.bbox.width) + ' x ' +
          px(sib.bbox.height) + ' box, ' +
          (bg && bg !== 'rgba(0, 0, 0, 0)' &&
            bg !== 'transparent' ? 'colour ' + bg : '') +
          (bgImg && bgImg !== 'none'
            ? ' background-image ' + shortText(bgImg, 80) : '') +
          ', border radius ' +
          (sst['border-radius'] || 'Not Detected') +
          '. Offset exact: shape top-left sits ' +
          px(sib.bbox.x - bbox.x) + ' on the x axis and ' +
          px(sib.bbox.y - bbox.y) + ' on the y axis from ' +
          'the image box top-left (positive means shifted ' +
          'right/down); right peek ' + px(peekR) +
          ' wide peeking on the right, bottom peek ' +
          px(peekB) + ' high peeking at the bottom, left ' +
          'peek ' + px(peekL) + ', top peek ' + px(peekT) +
          ' (Measured). Z-order behind the image ' +
          '(shape z-index ' + (sst['z-index'] ||
            'Not Detected') + ', image z-index ' +
          (st['z-index'] || 'Not Detected') + '). Build ' +
          'this offset shape first at exactly this offset, ' +
          'then place the image box on top of it; the ' +
          'coloured peek on the right and bottom keeps ' +
          'its measured thickness, never a thin line. ' +
          'Ready-to-paste Custom CSS block (copy ' +
          'exactly, do not improvise or skip it): paste ' +
          'into the image widget/container under ' +
          'Advanced > Custom CSS and add class ' +
          'pf-offset-image to that widget/container' +
          (frame && frame.applies
            ? ' (values below are TARGET px on the 1140 ' +
              'frame, already scaled from the measured ' +
              'source offset; copy them directly, never ' +
              'recalculate)' : '') + ': ' +
          '```css selector .pf-offset-image { position: ' +
          'relative; } selector .pf-offset-image::before ' +
          '{ content: ""; position: absolute; left: ' +
          (scaledVal(sib.bbox.x - bbox.x, frame) !== null
            ? scaledVal(sib.bbox.x - bbox.x, frame)
            : Math.round(sib.bbox.x - bbox.x)) +
          'px; top: ' +
          (scaledVal(sib.bbox.y - bbox.y, frame) !== null
            ? scaledVal(sib.bbox.y - bbox.y, frame)
            : Math.round(sib.bbox.y - bbox.y)) +
          'px; width: ' +
          (scaledVal(sib.bbox.width, frame) !== null
            ? scaledVal(sib.bbox.width, frame)
            : Math.round(sib.bbox.width)) +
          'px; height: ' +
          (scaledVal(sib.bbox.height, frame) !== null
            ? scaledVal(sib.bbox.height, frame)
            : Math.round(sib.bbox.height)) + 'px; ' +
          (bg && bg !== 'rgba(0, 0, 0, 0)' &&
            bg !== 'transparent'
            ? 'background-color: ' + bg + '; ' : '') +
          'border-radius: ' +
          ((cornerRadius(sst, sib.bbox) || {}).css || '0px 0px 0px 0px') +
          '; z-index: 0; } selector .pf-offset-image ' +
          'img { position: relative; z-index: 1; } ```');
      });
    }
    if (comp.background && comp.background.color) {
      layers.push('image element background colour ' +
        comp.background.color + ' (Measured).');
    }
    if (layers.length) {
      layers.forEach(function (l) {
        lines.push('  - Decorative layer: ' + l);
      });
    } else {
      lines.push('  - Decorative layers behind/around the ' +
        'image: none measured (pseudo-elements ' +
        (comp.pseudo_status || 'not-inspected') +
        '); if the source shows an offset colour shape, it ' +
        'was Not Detected in this capture.');
    }
    /* PF7-016 image geometry enforcement: parent and child
     * constraints together, responsive per breakpoint. */
    var parentW = parent && parent.bbox
      ? parent.bbox.width : null;
    var fitNow = st['object-fit'] || null;
    lines.push('  - Image geometry spec (enforce parent and ' +
      'child together, never the widget alone): intrinsic ' +
      (intrinsic.width && intrinsic.height
        ? intrinsic.width + ' x ' + intrinsic.height + 'px'
        : 'Not Detected') + '; rendered ' +
      (px(w) && px(h) ? px(w) + ' x ' + px(h) : 'Not Detected') +
      '; parent container width ' +
      (parentW ? px(parentW) + ' (Measured)' : 'Not Detected') +
      '; image width ' +
      (parentW && w
        ? (w / parentW * 100).toFixed(2) +
          '% of parent (Measured)'
        : 'Not Detected') +
      '; max-width ' +
      (st['max-width'] && st['max-width'] !== 'none'
        ? st['max-width'] : px(w) || 'Not Detected') +
      '; height ' + (px(h) || 'Not Detected') +
      '; max-height ' +
      (st['max-height'] && st['max-height'] !== 'none'
        ? st['max-height'] : px(h) || 'Not Detected') +
      '; aspect-ratio ' +
      (w && h ? (w / h).toFixed(2) + ' / 1' : 'Not Detected') +
      '; object-fit ' + (fitNow || 'Not Detected') +
      '; object-position ' +
      (st['object-position'] || 'Not Detected') +
      '; border radius per corner TL/TR/BR/BL ' +
      ((cornerRadius(st, comp.bbox) || {}).label || 'Not Detected') + '.');
    lines.push('  - Parent-child build tree: Section > ' +
      'image column/container (width ' +
      (parentW ? px(parentW) : 'Not Detected') +
      ', measured column share kept) > Image widget (width ' +
      (parentW && w
        ? (w / parentW * 100).toFixed(2) + '%'
        : 'Not Detected') +
      ' with max-width ' +
      (st['max-width'] && st['max-width'] !== 'none'
        ? st['max-width'] : px(w) || 'Not Detected') +
      ' and the aspect-ratio box above, set together). ' +
      'Setting only the widget width without the parent ' +
      'column width, max-width and aspect box is how ' +
      'images render oversized; set all four.');
    var respModes = comp.responsive &&
      typeof comp.responsive === 'object'
      ? Object.keys(comp.responsive) : [];
    var heightResponsive = !st.height ||
      st.height === 'auto' || /%$/.test(st.height || '') ||
      !!st['aspect-ratio'];
    lines.push('  - Responsive image constraints: ' +
      (respModes.length
        ? 'measured modes ' + respModes.join(', ') +
          '; apply each mode measured width/height from ' +
          'the responsive record. '
        : 'per-breakpoint rendered size Not Detected in ' +
          'this record; use the responsive section steps ' +
          'for tablet/mobile widths. ') +
      (heightResponsive
        ? 'Source height is responsive (auto/percentage/' +
          'aspect-ratio), so never fix the height in px at ' +
          'every breakpoint: width percent + max-width + ' +
          'aspect-ratio drive the height at each breakpoint.'
        : 'Source height measured ' + st.height +
          '; keep it only at the breakpoint it was ' +
          'measured, narrower breakpoints follow the ' +
          'aspect ratio.'));
    /* PF7-017 ancestor clipping chain: the visible box,
     * not the raw img box, is the design. Decision table:
     * contain = full image visible; cover = frame filled,
     * crop reproduced; small icon (<=120px) = exact lock;
     * offset shape behind = positioned shape plus image. */
    var clip = media.clipping || null;
    var effW = w, effH = h;
    if (clip && Array.isArray(clip.chain) &&
        clip.chain.length) {
      var vb = clip.visible_box || {};
      if (clip.clipped && vb.width && vb.height) {
        effW = vb.width; effH = vb.height;
      }
      lines.push('  - Ancestor clipping chain (Measured): ' +
        clip.chain.map(function (a) {
          return a.tag + ' ancestor' +
            (a.overflow ? ' overflow ' + a.overflow : '') +
            (a.max_height
              ? ' max-height ' + a.max_height : '') +
            (a.aspect_ratio
              ? ' aspect-ratio ' + a.aspect_ratio : '') +
            ' box ' + px(a.bbox && a.bbox.width) + ' x ' +
            px(a.bbox && a.bbox.height);
        }).join('; ') + '. Raw img box ' + px(w) + ' x ' +
        px(h) + '; visible clipped box ' + px(vb.width) +
        ' x ' + px(vb.height) + ' (Measured intersection). ' +
        (clip.clipped
          ? 'The visible clipped dimensions are the box ' +
            'to build: set the Image widget width, height ' +
            'or aspect-ratio and object-fit to the visible ' +
            'box, never the raw img box, or the image ' +
            'renders oversized across the section. ' +
            'Reproduce the clipping frame on the parent ' +
            'container (overflow hidden with the measured ' +
            'frame size) where native settings cannot ' +
            'express it, scoped Custom CSS on that ' +
            'container under Advanced > Custom CSS.'
          : 'No part of the image is clipped by these ' +
            'ancestors; build the measured box as stated.'));
    } else {
      lines.push('  - Ancestor clipping chain: none ' +
        'measured (no overflow hidden, max-height or ' +
        'aspect-ratio ancestor captured); if the source ' +
        'shows this image cropped by a frame, that frame ' +
        'was Not Detected, verify visually.');
    }
    var decisionFit = fitNow ||
      (clip && clip.clipped ? 'cover' : 'contain');
    lines.push('  - Image decision (measured behaviour ' +
      'table): ' +
      (effW && effW <= 120
        ? 'small icon/inline graphic (visible width ' +
          px(effW) + '): lock exact width ' + px(effW) +
          ' and height ' + px(effH) +
          ', object-fit contain, never scale up.'
        : decisionFit === 'cover'
          ? 'cropped frame image: Image widget width ' +
            '100% of its column with max-width ' +
            px(effW) + ', height ' + px(effH) +
            ' or aspect-ratio ' +
            (effW && effH
              ? (effW / effH).toFixed(2) + ' / 1'
              : 'Not Detected') +
            ' set together so object-fit cover takes ' +
            'effect in classic Elementor (object-fit ' +
            'needs a set height); crop exactly as the ' +
            'crop analysis states.'
          : decisionFit === 'fill'
            ? 'fill image: measured box reproduced ' +
              'exactly, distortion warning applies.'
            : 'full image visible: Image widget width ' +
              px(effW) + ' (or measured column percent), ' +
              'max-width 100%, object-fit contain; no ' +
              'crop, no fixed height forcing a crop.'));

    /* PF7-016 ready CSS per image: written rules alone are
     * insufficient, builder copies this block. */
    if (px(effW) && px(effH)) {
      var targetW = scaledVal(effW, frame);
      var targetH = scaledVal(effH, frame);
      var cssW = targetW !== null ? targetW
        : Math.round(effW);
      var cssH = targetH !== null ? targetH
        : Math.round(effH);
      if (targetW !== null) {
        lines.push('  - Image box TARGET size on the ' +
          '1140 frame: ' + targetW + 'px x ' + targetH +
          'px, aspect ratio ' + (effW / effH).toFixed(2) +
          ' / 1 (scaled from measured source box ' +
          Math.round(effW) + 'px x ' + Math.round(effH) +
          'px). Build the box at the TARGET size; never ' +
          'use the source px on the 1140 frame and never ' +
          'recalculate the ratio yourself.');
      }
      var cssMaxH = 'max-height: ' + cssH + 'px; ';
      lines.push('  - Image order: insert the Image ' +
        'widget and place the image FIRST, then set the ' +
        'measured box through the Image settings (width, ' +
        'max-width, height, object-fit, object-position, ' +
        'alignment, margin, padding, background, ' +
        'per-corner radius, responsive per device). Only ' +
        'for the remaining named limitation (aspect-ratio ' +
        'lock / max-height the settings cannot hold) paste ' +
        'this ready CSS exactly, do not improvise: into ' +
        'the Image widget under Advanced > Custom CSS' +
        (targetW !== null
          ? ' (width, max-height and aspect below are ' +
            'TARGET px on the 1140 frame, already scaled)'
          : '') + ': ' +
        '```css selector img { width: min(' +
        cssW +
        'px, 100%); max-width: ' + cssW +
        'px; height: auto; ' + cssMaxH +
        'aspect-ratio: ' + (effW / effH).toFixed(2) +
        ' / 1; ' +
        'object-fit: ' + (fitNow || 'cover') + '; ' +
        'object-position: ' +
        (st['object-position'] || 'center') + '; ' +
        'border-radius: ' + ((cornerRadius(st, comp.bbox) || {}).css || '0px 0px 0px 0px') +
        '; display: block; } ```' +
        (fitNow ? '' : ' Object-fit was Not Detected; ' +
          'cover in this block is a starting value only, ' +
          'verify against the source.'));
    }
    lines.push('  - Place the image first: insert the ' +
      'Image widget, place the image, then set the ' +
      'measured box size, radius, decorative layers and ' +
      'offset through the settings; Custom CSS only for ' +
      'the remaining named limitation.');
    return lines;
  }

  /* Per-element pixel accounting (owner addition 2026-12-12):
   * where the element sits, how many pixels it occupies, its
   * padding/border/radius, text lines, and gaps to neighbours,
   * all from captured boxes and styles. */
  function sideValues(st, base) {
    var vals = ['top', 'right', 'bottom', 'left'].map(
      function (side) { return st[base + '-' + side]; });
    if (vals.every(Boolean)) return vals.join(' / ');
    return st[base] || null;
  }

  function pixelAccountingLines(el, byId) {
    var comp = el && el.comp;
    if (!comp || !comp.bbox) return [];
    var b = comp.bbox, st = comp.styles || {};
    var lines = [];
    var parent = byId && comp.parent_id
      ? byId[comp.parent_id] : null;
    var where = parent && parent.bbox
      ? 'offset ' + px(b.x - parent.bbox.x) + ' from parent ' +
        'left, ' + px(b.y - parent.bbox.y) + ' from parent top'
      : 'page position x ' + px(b.x) + ', y ' + px(b.y);
    lines.push('- Pixel accounting: occupies ' + px(b.width) +
      ' x ' + px(b.height) + ' (Measured), ' + where + '.');
    var pad = sideValues(st, 'padding');
    var mar = sideValues(st, 'margin');
    var border = [st['border-top-width'] || st['border-width'],
      st['border-top-style'] || st['border-style'],
      st['border-top-color'] || st['border-color']]
      .filter(Boolean).join(' ');
    lines.push('  - Padding (top / right / bottom / left): ' +
      (pad || 'Not Detected') + '; margin: ' +
      (mar || 'Not Detected') + '; border: ' +
      (border || 'none measured / Not Detected') +
      '; border radius: ' +
      (st['border-radius'] || 'Not Detected') +
      ' (Measured where shown).');
    /* Box model hardening (PF7-034): all four sides
     * computed and authored, content box, parent
     * geometry flags. */
    var boxModel = boxModelModule();
    if (boxModel) {
      var bmLine = boxModel.boxModelLine(comp, parent);
      if (bmLine) lines.push(bmLine);
    }
    if (comp.type === 'button' || comp.tag === 'button' ||
        comp.type === 'link' || comp.tag === 'a') {
      var parentW = parent && parent.bbox
        ? parent.bbox.width : null;
      var fullWidth = parentW
        ? b.width >= parentW * 0.92 : null;
      var display = st.display || 'Not Detected';
      lines.push('  - Button/link size exact: measured ' +
        px(b.width) + ' x ' + px(b.height) +
        ', display ' + display +
        ', padding (top / right / bottom / left) ' +
        (pad || 'Not Detected') +
        (parentW
          ? ', container width ' + px(parentW) +
            ', button takes ' +
            Math.round(b.width / parentW * 100) +
            '% of it (Measured)'
          : ', container width Not Detected') +
        '. ' +
        (fullWidth === true
          ? 'Measured as full width: build it full width.'
          : fullWidth === false
            ? 'Measured as an inline sized button, not ' +
              'full width: never stretch it edge to edge. ' +
              'Set the Elementor button width to auto/inline ' +
              'matching this measured width, aligned as ' +
              'measured in its container; scoped Custom CSS ' +
              '(width: auto; display: inline-flex) where ' +
              'native width settings cannot.'
            : 'Full-width behaviour Not Detected; match ' +
              'the measured width, do not stretch by ' +
              'default.'));
    }
    var tm = comp.text_metrics;
    if (comp.text && comp.text.trim()) {
      var lineCount = tm && tm.line_count;
      if (!lineCount && st['line-height'] &&
          /px$/.test(st['line-height'])) {
        lineCount = Math.max(1, Math.round(b.height /
          parseFloat(st['line-height'])));
      }
      lines.push('  - Text block: ' + px(b.width) + ' x ' +
        px(b.height) + ', ' +
        (lineCount ? lineCount + ' line(s) (Measured/Inferred)'
          : 'line count Not Detected') +
        ', font size ' + (st['font-size'] || 'Not Detected') +
        ', line height ' +
        (st['line-height'] || 'Not Detected') + '.');
      lines.push('  - Typography exact: font family ' +
        (st['font-family'] || 'Not Detected') + ', size ' +
        (st['font-size'] || 'Not Detected') + ', weight ' +
        (st['font-weight'] || 'Not Detected') + ', style ' +
        (st['font-style'] || 'Not Detected') +
        ', line height ' + (st['line-height'] || 'Not Detected') +
        ', letter spacing ' +
        (st['letter-spacing'] || 'Not Detected') +
        ', text transform ' +
        (st['text-transform'] || 'Not Detected') +
        ', align ' + (st['text-align'] || 'Not Detected') +
        ', colour ' + (st.color || 'Not Detected') +
        ' (Measured where shown; reproduce exactly, Custom ' +
        'CSS on this widget only where native typography ' +
        'controls cannot express a value).');
      /* Text measure + line count (PF7-007): rebuild heading
       * wrapped to 2 lines and paragraph stretched full
       * width because measure/line count were not stated as
       * constraints. */
      var measure = st['max-width'] &&
        st['max-width'] !== 'none'
        ? st['max-width'] + ' max-width (Measured)'
        : px(b.width) + ' rendered width (Measured; CSS ' +
          'no CSS max-width captured; rendered ' +
          'measure above is the value to set)';
      lines.push('  - Text measure and line count: measure ' +
        measure + ', align ' +
        (st['text-align'] || 'Not Detected') + ', font size ' +
        (st['font-size'] || 'Not Detected') + ', line height ' +
        (st['line-height'] || 'Not Detected') + ', occupies ' +
        (lineCount ? 'line count ' + lineCount
          : 'line count Not Detected') +
        ' at the capture viewport. Set the container ' +
        'max-width to this measure and the font size to the ' +
        'measured value so the text occupies the same ' +
        'number of lines; if it wraps differently, the ' +
        'width or font size is wrong, fix those to the ' +
        'measured values, never eyeball.');
      if (comp.tag === 'a' || comp.type === 'link') {
        lines.push('  - Link style exact: font size ' +
          (st['font-size'] || 'Not Detected') + ', weight ' +
          (st['font-weight'] || 'Not Detected') + ', colour ' +
          (st.color || 'Not Detected') + ', decoration ' +
          (st['text-decoration-line'] ||
            st['text-decoration'] || 'Not Detected') +
          ' (Measured where shown).');
      }
      /* Decorative pseudo-element lines beside text, e.g.
       * eyebrow rules (PF7-007). */
      if (comp.pseudo) {
        ['before', 'after'].forEach(function (which) {
          var entry = comp.pseudo[which];
          if (!entry) return;
          var ps = entry.styles || {};
          var pw = parseFloat(ps.width);
          var ph = parseFloat(ps.height);
          var lineLike = isFinite(pw) && isFinite(ph) &&
            ph <= 8 && pw >= 8;
          var bgc = entry.background_color ||
            ps['background-color'];
          lines.push('  - Decorative ::' + which +
            (lineLike ? ' line beside the text' :
              ' pseudo-element') + ': width ' +
            (ps.width || 'Not Detected') + ', height ' +
            (ps.height || 'Not Detected') + ', background ' +
            (bgc && bgc !== 'rgba(0, 0, 0, 0)' &&
              bgc !== 'transparent' ? bgc : 'Not Detected') +
            ', gap to text: margin ' +
            (which === 'before'
              ? (ps['margin-right'] || 'Not Detected')
              : (ps['margin-left'] || 'Not Detected')) +
            ', position ' + (ps.position || 'Not Detected') +
            ' (Measured where shown). Build it exactly; ' +
            'do not drop it.');
        });
      }
    }
    var bgBits = [];
    if (st['background-color'] &&
        st['background-color'] !== 'rgba(0, 0, 0, 0)' &&
        st['background-color'] !== 'transparent') {
      bgBits.push('background colour ' +
        st['background-color']);
    }
    if (st['background-image'] &&
        st['background-image'] !== 'none') {
      bgBits.push('background image/gradient/pattern ' +
        shortText(st['background-image'], 160) +
        (st['background-size']
          ? ', size ' + st['background-size'] : '') +
        (st['background-position']
          ? ', position ' + st['background-position'] : '') +
        (st['background-repeat']
          ? ', repeat ' + st['background-repeat'] : ''));
    }
    var cornerVals = ['border-top-left-radius',
      'border-top-right-radius', 'border-bottom-right-radius',
      'border-bottom-left-radius'].map(function (k) {
        return st[k] || st['border-radius'] || null;
      });
    var cornerBits = cornerVals.some(Boolean)
      ? cornerVals.map(function (v) {
          return normalizeRadiusVal(v || '0px');
        }).join(' / ')
      : 'Not Detected';
    lines.push('  - Colour and surface: ' +
      (bgBits.length ? bgBits.join('; ')
        : 'background transparent (none measured)') +
      '; per-corner radius (top-left / top-right / ' +
      'bottom-right / bottom-left) ' + cornerBits +
      '; box shadow ' +
      (st['box-shadow'] || 'none measured / Not Detected') +
      ' (Measured where shown).');
    if (parent && Array.isArray(parent.children)) {
      var sibs = parent.children.filter(function (c) {
        return c && c.bbox && c.id !== comp.id;
      });
      var gaps = [];
      sibs.forEach(function (sib) {
        var s = sib.bbox;
        var overlapY = Math.min(b.y + b.height,
          s.y + s.height) - Math.max(b.y, s.y);
        var overlapX = Math.min(b.x + b.width,
          s.x + s.width) - Math.max(b.x, s.x);
        if (overlapY > 0 && s.x >= b.x + b.width - 2) {
          gaps.push(px(s.x - (b.x + b.width)) +
            ' to ' + compLabel(sib) + ' on the right');
        } else if (overlapX > 0 && s.y >= b.y + b.height - 2) {
          gaps.push(px(s.y - (b.y + b.height)) +
            ' to ' + compLabel(sib) + ' below');
        }
      });
      if (gaps.length) {
        lines.push('  - Gaps to neighbours: ' +
          gaps.slice(0, 4).join('; ') +
          ' (Measured from rendered boxes).');
      }
    }
    return lines;
  }

  function elementBlock(el, numberLabel, pack, byId, frame) {
    var lines = [];
    var label = shortText(el.comp.text, 50);
    lines.push('**Element ' + numberLabel + ': ' + el.title + (label ? ' - "' + label + '"' : '') + '**');
    if (el.kind === 'widget') {
      lines.push('- Widget: ' + el.title + ' (' + el.menuHint + ')');
    } else if (el.kind === 'pattern') {
      lines.push('- Build as: ' + el.menuHint);
    } else {
      lines.push('- Build as: Flexbox Container (' + el.menuHint + ')');
    }
    lines.push('- Why this ' + (el.kind === 'widget' ? 'widget' : 'structure') + ': ' + el.reason);
    pixelAccountingLines(el, byId).forEach(function (l) {
      lines.push(l);
    });
    lines.push(knowledgeSourceLine(el, pack));
    /* H4: target-dependent claims are flagged where they appear,
     * never presented as inspected target facts. */
    var decision = el.decision || {};
    var availability = decision.target_availability || {};
    if (decision.chosen && decision.chosen.tier === 'pro') {
      var gate = decision.availability_gate || {};
      lines.push('- Target flag: this is an Elementor Pro widget. ' +
        (gate.outcome === 'proceed-detected'
          ? 'Pro presence was detected on the user-designated page (a baseline-Pro widget rendered there).'
          : availability.status === 'declared' ||
              availability.status === 'declared-and-detected'
            ? 'Pro support is user-declared for the target (not detected).'
            : availability.status === 'known-absent'
              ? 'Pro is absent on the target, so this widget is NOT assumed available there.'
              : 'Its availability on the target is unverified; confirm Elementor Pro on the destination site. The baseline pack inventory is not a live inspection of that site.' +
                (gate.fallback
                  ? ' If Pro is absent there, the fallback is ' +
                    gate.fallback.kind + ' "' +
                    gate.fallback.name + '". Trade-off: ' +
                    gate.fallback.trade_off
                  : '')));
    }
    if (decision.availability_gate &&
        /rerouted|addon-discussion/.test(
          decision.availability_gate.outcome || '')) {
      lines.push('- Availability gate: ' +
        decision.availability_gate.detail);
    }
    if (decision.dependency_record) {
      var dep = decision.dependency_record;
      lines.push('- Dependency (explicit, not assumed ' +
        'installed): needs ' + dep.needed +
        ' because native cannot cover it: ' +
        dep.why_native_cannot + ' No-dependency fallback: ' +
        dep.fallback + '.');
    }
    /* K5: justified addon recommendation in its element block,
     * traced to the K1 record. Category first; brand names are
     * examples only, never verified capability claims (D5). */
    if (decision.addon_justification) {
      var addon = decision.addon_justification;
      var examples = (addon.examples || []).map(function (e) {
        return e.name;
      });
      lines.push('- Addon recommendation (justified, catalogue ' +
        addon.catalogue_id + '): a ' + addon.category +
        ' for ' + addon.feature_needed + ', because ' +
        addon.capability_gap + '. Dependency cost: ' +
        addon.dependency_cost + '. No-addon fallback: ' +
        addon.fallback + '.' +
        (examples.length
          ? ' Examples of the category only (not verified ' +
            'compatibility or capability claims for the ' +
            'target): ' + examples.join(', ') + '.'
          : ' No brand example is verified in the Knowledge ' +
            'Pack for this category.') +
        (addon.pack_consistency
          ? ' Pack consistency: slot "' +
            addon.pack_consistency.recommended_pack_slot +
            '" (' + addon.pack_consistency.consistency + ')' +
            (addon.pack_consistency.second_pack_reason
              ? '; ' + addon.pack_consistency.second_pack_reason
              : '') + '.'
          : '') +
        ' Nothing third-party is assumed installed.');
    }
    if ((el.notes || []).some(function (n) {
        return /Motion Effects/.test(n);
      }) || (el.property_assignments || []).some(function (a) {
        return a.target_dependence === 'pro-advanced';
      })) {
      lines.push('- Target flag: Motion Effects / Pro Advanced controls are ' +
        ((availability.detected_support || []).length
          ? 'supported by detected evidence on the ' +
            'user-designated page (a baseline-Pro widget ' +
            'rendered there; the Motion Effects controls ' +
            'themselves were not inspected).'
          : (availability.declared_support || []).length ||
              availability.status === 'declared'
            ? 'covered by the user-declared target facts ' +
              '(declared, not detected).'
            : (availability.absent_support || []).length
              ? 'NOT available as planned: Elementor Pro is ' +
                'absent on the target, so these controls ' +
                'cannot be set there without Pro or an addon.'
              : 'unverified for the target until Elementor ' +
                'Pro is declared or detected there.'));
    }
    var capKey = el.widgetKey || el.title;
    if (el.capability && !capabilitySeen[capKey]) {
      capabilitySeen[capKey] = true;
      lines.push('- What it can do: ' + el.capability +
        ' [capability source: ' +
        (decision.absence_record
          ? 'container profile fallback; the absent widget ' +
            'capability itself is Not Detected'
          : el.kind === 'widget'
            ? 'pack record "' + el.widgetKey + '" profile'
            : (decision.capability_claims || []).some(
                function (c) {
                  return c.reference && c.reference.widget &&
                    c.reference.widget !== 'container' &&
                    pack && pack.widgets &&
                    pack.widgets[c.reference.widget];
                })
              ? 'pack record "' +
                (decision.capability_claims.filter(
                  function (c) {
                    return c.reference &&
                      c.reference.widget &&
                      c.reference.widget !== 'container';
                  })[0].reference.widget) +
                '" profile (decision label "' + el.widgetKey +
                '" has no pack record)'
            : el.kind === 'pattern'
              ? 'pattern record "' +
                ((decision.chosen && decision.chosen.pattern) ||
                  el.pattern_name || 'pattern') + '"'
              : 'container profile') +
        ', Brain Core ' + packVersionOf(pack) + ']');
    }
    if (el.limitations && el.limitations.length &&
        !capabilitySeen[capKey + ':limits']) {
      capabilitySeen[capKey + ':limits'] = true;
      lines.push('- Known limits (from the profile record ' +
        'named above; baseline facts, unverified for the ' +
        'target):');
      el.limitations.forEach(function (l) {
        lines.push('  - ' + l +
          limitationSourceSuffix(el, pack, l));
      });
    }
    nativeGroups(lines, el.native);
    imageBoxLines(el, byId, frame).forEach(function (l) {
      lines.push(l);
    });
    el.gaps.forEach(function (g) {
      var translation = (el.css_translations || []).filter(
        function (r) { return r.id === g.translation_id; })[0];
      gapBlockLines(g, availability, 'element', translation)
        .forEach(function (l) { lines.push(l); });
    });
    el.notes.forEach(function (n) { lines.push('- Note: ' + n); });
    return lines;
  }

  function hierarchyLines(mapped) {
    var lines = [];
    if (!mapped || !mapped.container) return lines;
    lines.push('**Container hierarchy**');
    lines.push('- Container (section root)');
    var hSeen = {};
    mapped.elements.forEach(function (el) {
      var indent = '  ';
      for (var i = 0; i < el.depth; i++) indent += '  ';
      var label = shortText(el.comp.text, 40);
      var kindLabel = el.kind === 'widget' ? el.title : (el.kind === 'pattern' ? el.title : 'Container');
      var sig = indent + kindLabel;
      hSeen[sig] = (hSeen[sig] || 0) + 1;
      if (hSeen[sig] > 3) {
        if (hSeen[sig] === 4) {
          lines.push(indent + '- ' + kindLabel +
            ' (further repeats collapsed; count and text ' +
            'variations in part 08)');
        }
        return;
      }
      lines.push(indent + '- ' + kindLabel + (label ? ': "' + label + '"' : ''));
    });
    lines.push('');
    return lines;
  }

  /* Layout discipline measured values (owner order 2026-12-12):
   * section side inset, exact vertical gaps between stacked
   * elements, and equal-size card rows with truncation thinking.
   * Everything here is computed from captured boxes/styles;
   * missing data says Not Detected, nothing is invented. */
  function compLabel(comp) {
    var t = shortText(comp && comp.text, 36);
    if (t) return '"' + t + '"';
    return (comp && (comp.type || comp.tag)) || 'element';
  }


  /* Carousel behaviour lines (owner order 2026-12-12): behaviour
   * is part of the design. Measured values from capture;
   * unknown fields say Not Detected. */
  function carouselBehaviourLines(blueprint, sectionId) {
    var lines = [];
    var interactions = blueprint && blueprint.interactions;
    if (!interactions || !Array.isArray(interactions.items)) {
      return lines;
    }
    interactions.items.filter(function (item) {
      return item.kind === 'carousel' &&
        (!sectionId || item.section_id === sectionId);
    }).forEach(function (item) {
      var b = item.behaviour || {};
      function val(v) {
        return v === null || v === undefined || v === ''
          ? 'Not Detected' : v;
      }
      lines.push('- Carousel behaviour (capture never clicked, ' +
        'dragged or advanced it; behaviour read from DOM and ' +
        'computed styles):');
      lines.push('  - Mechanism: ' + val(b.mechanism) +
        '; horizontal scroll: ' +
        (b.horizontal_scroll ? 'yes' : 'Not Detected') +
        ' (overflow-x ' + val(b.overflow_x) +
        '), scroll-snap-type ' + val(b.scroll_snap_type) +
        ', scroll-snap-align ' + val(b.scroll_snap_align) +
        ', scroll-behavior ' + val(b.scroll_behavior) +
        ' (Measured where shown).');
      lines.push('  - Slides/cards: ' +
        val(item.slide_count) + ' total, active index ' +
        val(item.active_slide_index) + ', cards fully ' +
        'visible ' + val(b.cards_visible_fully) +
        ', next card peek ' +
        (b.peek_px ? b.peek_px + 'px' : 'Not Detected') +
        ', gap between cards ' +
        (b.gap_px !== null && b.gap_px !== undefined
          ? b.gap_px + 'px' : 'Not Detected') +
        ' (Measured where shown).');
      lines.push('  - Arrows: ' + val(b.arrow_count) +
        ((b.arrows || []).length
          ? ' (' + b.arrows.map(function (a) {
              return a.direction +
                (a.label ? ' "' + shortText(a.label, 24) + '"'
                  : '');
            }).join(', ') + ')' : '') +
        '; dots: ' + val(b.dot_count) + ', active dot ' +
        (b.active_dot_index >= 0 ? b.active_dot_index
          : 'Not Detected') + ' (Measured presence).');
      lines.push('  - Autoplay: ' +
        (b.autoplay ? b.autoplay.hint + ' (' +
          b.autoplay.evidence + ' hint)'
          : 'Not Detected; do not add autoplay unless the ' +
            'source is seen advancing') +
        '; drag/swipe: ' +
        (b.drag_swipe
          ? 'yes' + ((b.drag_swipe_hints || []).length
              ? ' (' + b.drag_swipe_hints.join(', ') + ')'
              : ' (horizontal scroll container)')
          : 'Not Detected') +
        '; loop: ' + val(b.loop) + '.');
      lines.push('  - Elementor rebuild route: if the ' +
        'mechanism is horizontal scroll with scroll-snap, ' +
        'build a Flexbox Container row with overflow-x ' +
        'auto and scoped Custom CSS scroll-snap-type ' +
        val(b.scroll_snap_type) + ' on the container and ' +
        'scroll-snap-align ' + val(b.scroll_snap_align) +
        ' on each card, gap ' +
        (b.gap_px !== null && b.gap_px !== undefined
          ? b.gap_px + 'px' : 'as measured') +
        ', card width set so ' +
        val(b.cards_visible_fully) + ' cards show fully ' +
        'with ' + (b.peek_px ? b.peek_px + 'px' : 'the ' +
          'measured') + ' peek of the next. If it is a ' +
        'transform track with arrows/dots, use the ' +
        'Elementor Pro Slides/Carousel widget with the ' +
        'measured slides-to-show, arrows and dots ' +
        'settings above, autoplay only where a hint was ' +
        'captured, loop only where captured. Behaviour ' +
        'fields marked Not Detected are checked against ' +
        'the source by hand, never guessed.');
    });
    return lines;
  }


  /* Two-column layout ratio (PF7-010): image column + text
   * column sections were rebuilt with the image column
   * swallowing the text column. State each column width px and
   * percent, gap, vertical alignment, container max-width and
   * side padding, all measured. */
  function columnKind(comp) {
    var hasImage = false, hasHeading = false, hasText = false;
    walk(comp, function (n) {
      if (isImageComp(n)) hasImage = true;
      if (n && (n.type === 'heading' ||
          /^h[1-6]$/.test(n.tag || ''))) hasHeading = true;
      if (n && n.text && n.text.trim()) hasText = true;
    });
    if (hasImage && !hasHeading) return 'image column';
    if (hasHeading || hasText) return 'text column';
    return 'column';
  }

  function twoColumnCandidates(root) {
    var candidates = [];
    walk(root, function (parent) {
      if (!parent || !Array.isArray(parent.children) ||
          !parent.bbox) return;
      var kids = parent.children.filter(function (c) {
        return c && c.bbox && c.bbox.width >= 180 &&
          c.bbox.height >= 120;
      });
      if (kids.length !== 2) return;
      var sorted = kids.slice().sort(function (a, b) {
        return a.bbox.x - b.bbox.x;
      });
      var a = sorted[0], b = sorted[1];
      var gap = b.bbox.x - (a.bbox.x + a.bbox.width);
      if (gap < 0 || gap > 200) return;
      var overlapY = Math.min(a.bbox.y + a.bbox.height,
        b.bbox.y + b.bbox.height) -
        Math.max(a.bbox.y, b.bbox.y);
      if (overlapY < Math.min(a.bbox.height,
          b.bbox.height) * 0.5) return;
      var cardish = [a, b].every(function (c) {
        return /card|review|testimonial|slide/.test(
          ((c.class_names || []).join(' ')).toLowerCase());
      });
      if (cardish) return;
      candidates.push({ parent: parent, a: a, b: b, gap: gap,
        area: parent.bbox.width * parent.bbox.height });
    });
    candidates.sort(function (x, y) { return y.area - x.area; });
    return candidates;
  }

  function twoColumnLines(root, rootStyles) {
    var candidates = twoColumnCandidates(root);
    var lines = [];
    candidates.slice(0, 2).forEach(function (cand) {
      var a = cand.a, b = cand.b;
      var contentW = a.bbox.width + cand.gap + b.bbox.width;
      function pct(v) {
        return Math.round(v / contentW * 1000) / 10 + '%';
      }
      var topDiff = Math.abs(a.bbox.y - b.bbox.y);
      var centreA = a.bbox.y + a.bbox.height / 2;
      var centreB = b.bbox.y + b.bbox.height / 2;
      var align = topDiff <= 4
        ? 'top-aligned (both column tops at the same ' +
          'height)'
        : Math.abs(centreA - centreB) <= 4
          ? 'centre-aligned (column centres at the same ' +
            'height; use align-items: center on the row ' +
            'container)'
          : 'column tops offset by ' +
            px(Math.abs(a.bbox.y - b.bbox.y)) +
            ' (Measured); reproduce that offset';
      var pst = cand.parent.styles || {};
      lines.push('- Two-column layout ratio (exact, keep ' +
        'the measured balance): container ' +
        px(cand.parent.bbox.width) + ' wide, section ' +
        'max-width ' +
        (rootStyles['max-width'] &&
          rootStyles['max-width'] !== 'none'
          ? rootStyles['max-width'] + ' (Measured)'
          : 'no CSS max-width set; measured container ' +
            'width is the constraint') +
        ', section side padding left ' +
        (rootStyles['padding-left'] || 'Not Detected') +
        ', right ' +
        (rootStyles['padding-right'] || 'Not Detected') +
        '. Column 1 (' + columnKind(a) + '): ' +
        px(a.bbox.width) + ' wide = ' + pct(a.bbox.width) +
        ' of the container content width ' + px(contentW) +
        ', height ' + px(a.bbox.height) + '. Column 2 (' +
        columnKind(b) + '): ' + px(b.bbox.width) +
        ' wide = ' + pct(b.bbox.width) + ' of the ' +
        'container content width, height ' +
        px(b.bbox.height) + '. Column gap ' + px(cand.gap) +
        ' (Measured). Vertical alignment: ' + align +
        (pst['align-items']
          ? '; row align-items ' + pst['align-items'] +
            ' (Measured)' : '') +
        '. Set the two Elementor containers to these ' +
        'widths/percentages and this gap; keep the ' +
        'measured column ratio, never let the image ' +
        'column swallow the text column or the text ' +
        'column swallow the image column.' +
        (function () {
          var frame = frameScaleOf(root);
          if (!frame || !frame.applies) {
            return largeGapFlag(cand.gap, frame);
          }
          return ' TARGET values on the 1140 frame ' +
            '(already scaled, copy directly, never ' +
            'recalculate): column 1 width ' +
            scaledVal(a.bbox.width, frame) + 'px, column ' +
            'gap ' + scaledVal(cand.gap, frame) +
            'px, column 2 width ' +
            scaledVal(b.bbox.width, frame) + 'px.' +
            largeGapFlag(cand.gap, frame);
        })());
    });
    return lines;
  }


  /* Multi-column gap (PF7-010 urgent addition): gap between
   * columns derived from measured positions, mandatory for
   * every multi-column row even with no declared gap. */
  function multiColumnGapLines(root) {
    var best = null;
    walk(root, function (parent) {
      if (!parent || !Array.isArray(parent.children) ||
          !parent.bbox) return;
      var kids = parent.children.filter(function (c) {
        return c && c.bbox && c.bbox.width >= 140 &&
          c.bbox.height >= 100;
      }).sort(function (a, b) { return a.bbox.x - b.bbox.x; });
      if (kids.length < 3) return;
      var gaps = [];
      for (var i = 0; i + 1 < kids.length; i++) {
        if (Math.abs(kids[i + 1].bbox.y - kids[i].bbox.y) >
            60) return;
        var g = kids[i + 1].bbox.x -
          (kids[i].bbox.x + kids[i].bbox.width);
        if (g < 0 || g > 250) return;
        gaps.push(g);
      }
      var area = parent.bbox.width * parent.bbox.height;
      if (!best || area > best.area) {
        best = { kids: kids, gaps: gaps, area: area };
      }
    });
    if (!best) return [];
    var frame = frameScaleOf(root);
    var maxGap = Math.max.apply(null, best.gaps);
    return ['- Multi-column gap (mandatory, measured): ' +
      best.kids.length + ' columns side by side; gaps ' +
      'between columns ' + best.gaps.map(function (g) {
        return px(g);
      }).join(', ') + ' (Measured from column positions, ' +
      'whether or not the source declares a gap property). ' +
      'Set exactly this column gap on the Elementor row ' +
      'container; never collapse the measured column gap ' +
      'or move columns closer than measured.' +
      (frame && frame.applies
        ? ' TARGET gaps on the 1140 frame (already ' +
          'scaled, copy directly, never recalculate): ' +
          best.gaps.map(function (g) {
            return scaledVal(g, frame) + 'px';
          }).join(', ') + '.'
        : '') +
      largeGapFlag(maxGap, frame)];
  }


  /* STRICT RULE (owner order 2026-12-12): at the top of
   * every prompt, wording clear for any AI or human
   * builder. */
  var STRICT_RULE_LINE = '**STRICT RULE, whoever builds ' +
    'this, AI or human: follow every measurement in this ' +
    'prompt EXACTLY. Image box size and aspect ratio, ' +
    'section and container sizes, column widths, gaps, ' +
    'padding, margin, font sizes, colours, and curves ' +
    '(border-radius on every corner) must match the ' +
    'stated values pixel for pixel. No approximation, ' +
    'no rounding to a nicer number, no default ' +
    'substitution, no eyeballing, no close enough. If a ' +
    'value is stated, use that value. Before finishing, ' +
    'verify the built section against the BUILD SPEC ' +
    'values one by one. Any mismatch means the section ' +
    'is not done: redo it until it matches. WIDGET ' +
    'ORDER, same for EVERY widget: (1) insert the native ' +
    'widget first and place the content basic (carousel ' +
    'slides, image, heading, paragraph, button, icon); ' +
    '(2) use the Elementor settings fully, size, margin, ' +
    'padding, gap, alignment, typography, background, ' +
    'per-corner radius and responsive values per device, ' +
    'exact measured values, everything the settings can ' +
    'do; (3) only when the settings cannot reach the ' +
    'design, at a named limitation, add Custom CSS in ' +
    'that widget or container Advanced > Custom CSS, ' +
    'rewritten from the source and selector-scoped. ' +
    'Never start a widget with Custom CSS.**';

  /* BUILD SPEC box (PF7-035, owner order 2026-12-12):
   * correct measured values buried deep in a huge section
   * prompt were ignored by the builder (Service Areas image
   * aspect still wrong). Every section prompt therefore
   * STARTS with this box inside the first 30 lines: section,
   * container, columns and gap in target px, each main image
   * box target size, aspect, object-fit and ready CSS that
   * locks width, max-width, max-height and aspect-ratio so
   * Elementor cannot stretch it, heading, paragraph and
   * button key values, colours. Full detail follows below;
   * nothing is removed, the key values are simply first. */

  /* Card grid detection (PF7-041, owner order 2026-12-13):
   * 6-8 cards were built with a heading container, then a
   * wrapper, then cards. Correct Elementor structure: ONE
   * parent container, heading first inside the same parent,
   * then ONE Grid container directly inside the parent,
   * cards inside the grid. Grid settings carry columns per
   * row, gaps and equal aspect; heading-grid space is
   * margin, not structure. */
  function cardGridOf(root) {
    var best = null;
    walk(root, function (parent) {
      if (!parent || !Array.isArray(parent.children)) return;
      var cards = parent.children.filter(function (c) {
        return c && c.bbox && c.bbox.width >= 120 &&
          c.bbox.height >= 80;
      });
      if (cards.length < 3) return;
      var widths = cards.map(function (c) {
        return c.bbox.width; });
      if (Math.max.apply(null, widths) >
          Math.min.apply(null, widths) * 1.25) return;
      var hint = ((parent.type || '') + ' ' +
        (parent.class_names || []).join(' ') + ' ' +
        cards.map(function (c) {
          return (c.type || '') + ' ' +
            (c.class_names || []).join(' ');
        }).join(' ')).toLowerCase();
      var rows = [];
      cards.slice().sort(function (a, b) {
        return (a.bbox.y - b.bbox.y) ||
          (a.bbox.x - b.bbox.x);
      }).forEach(function (c) {
        var row = rows.filter(function (r) {
          return Math.abs(r[0].bbox.y - c.bbox.y) < 40;
        })[0];
        if (row) row.push(c); else rows.push([c]);
      });
      var cols = Math.max.apply(null, rows.map(
        function (r) { return r.length; }));
      if (!/card|review|testimonial|grid|slide/.test(hint) &&
          cols < 2) return;
      function median(list) {
        if (!list.length) return null;
        var v = list.slice().sort(function (a, b) {
          return a - b; });
        return v[Math.floor(v.length / 2)];
      }
      var colGaps = [], rowGaps = [];
      rows.forEach(function (row) {
        row.sort(function (a, b) {
          return a.bbox.x - b.bbox.x; });
        for (var i = 0; i + 1 < row.length; i++) {
          colGaps.push(row[i + 1].bbox.x -
            (row[i].bbox.x + row[i].bbox.width));
        }
      });
      for (var r = 0; r + 1 < rows.length; r++) {
        rowGaps.push(Math.min.apply(null, rows[r + 1].map(
          function (c) { return c.bbox.y; })) -
          Math.max.apply(null, rows[r].map(function (c) {
            return c.bbox.y + c.bbox.height; })));
      }
      var cand = { cards: cards, cols: cols,
        rows: rows.length, colGap: median(colGaps),
        rowGap: median(rowGaps),
        cardW: widths.reduce(function (x, y) {
          return x + y; }, 0) / widths.length,
        cardH: cards.reduce(function (x, c) {
          return x + c.bbox.height; }, 0) / cards.length,
        firstY: Math.min.apply(null, cards.map(
          function (c) { return c.bbox.y; })) };
      if (!best || cand.cards.length > best.cards.length) {
        best = cand;
      }
    });
    return best;
  }

  /* PF7-050 foreground spec (owner order 2026-12-14):
   * carousel, review, icon and accordion measurements were
   * buried deep in the section detail (and the card detail
   * is truncated), while BUILD SPEC classified a review
   * carousel and an FAQ accordion as a plain card grid, so
   * cards were squeezed thin and the accordion design was
   * lost. These measured values now sit in BUILD SPEC
   * itself, section by section. Section-by-section is the
   * PRIMARY build structure; page totals are reference
   * only and never a build instruction. */
  function hayOf(c) {
    return ((c && c.type) || '') + ' ' +
      ((c && c.tag) || '') + ' ' +
      (((c && c.class_names) || []).join(' ')) + ' ' +
      (((c && c.attributes) &&
        (c.attributes['aria-label'] || '')) || '');
  }
  function walkParent(comp, parent, fn) {
    if (!comp) return;
    fn(comp, parent || null);
    (comp.children || []).forEach(function (c) {
      walkParent(c, comp, fn);
    });
  }
  function descendantsOf(comp) {
    var out = [];
    walk(comp, function (c) {
      if (c && c !== comp) out.push(c);
    });
    return out;
  }
  function medianNum(list) {
    var v = list.filter(function (n) {
      return typeof n === 'number' && isFinite(n);
    }).sort(function (a, b) { return a - b; });
    return v.length ? v[Math.floor(v.length / 2)] : null;
  }
  function nonTransparent(v) {
    return v && v !== 'rgba(0, 0, 0, 0)' &&
      v !== 'transparent' && v !== 'none';
  }
  function shapeOf(st, w, h) {
    var cr = cornerRadius(st || {}, { width: w, height: h });
    if (!cr) return 'shape Not Detected';
    var vals = cr.vals.map(function (v) {
      var n = parsePxVal(v);
      if (n !== null) return n;
      var m = /([\d.]+)%/.exec(String(v));
      return m ? parseFloat(m[1]) / 100 *
        Math.min(w || 0, h || 0) : 0;
    });
    var maxR = Math.max.apply(null, vals);
    var minSide = Math.min(w || 0, h || 0);
    var kind = maxR <= 0 ? 'square (no radius)'
      : (minSide && maxR >= minSide / 2 - 1
        ? (Math.abs((w || 0) - (h || 0)) <= 4
          ? 'circle' : 'pill / fully rounded')
        : 'rounded ' +
          (Math.abs((w || 0) - (h || 0)) <= 4
            ? 'square' : 'rectangle'));
    return kind + ', border-radius per corner ' +
      cr.label;
  }
  function padText(st) {
    var vals = ['padding-top', 'padding-right',
      'padding-bottom', 'padding-left'].map(function (k) {
        return (st || {})[k] || null;
      });
    return vals.some(Boolean)
      ? vals.map(function (v) {
          return v || 'Not Detected';
        }).join(' / ')
      : 'Not Detected';
  }

  /* Repeated same-row cards: carousel, review row or grid. */
  function cardRowOf(root) {
    var best = null;
    walk(root, function (parent) {
      if (!parent || !Array.isArray(parent.children)) return;
      var cards = parent.children.filter(function (c) {
        return c && c.bbox && c.bbox.width >= 100 &&
          c.bbox.height >= 60;
      });
      if (cards.length < 3) return;
      var widths = cards.map(function (c) {
        return c.bbox.width; });
      if (Math.max.apply(null, widths) >
          Math.min.apply(null, widths) * 1.3) return;
      var sorted = cards.slice().sort(function (a, b) {
        return a.bbox.x - b.bbox.x; });
      var sameRow = sorted.filter(function (c) {
        return Math.abs(c.bbox.y - sorted[0].bbox.y) < 60;
      });
      if (sameRow.length < 3) return;
      var gaps = [];
      for (var i = 0; i + 1 < sameRow.length; i++) {
        var g = sameRow[i + 1].bbox.x -
          (sameRow[i].bbox.x + sameRow[i].bbox.width);
        if (g >= -2 && g < 300) gaps.push(Math.max(0, g));
      }
      var hay = (hayOf(parent) + ' ' + sameRow.map(hayOf)
        .join(' ')).toLowerCase();
      var cand = { parent: parent, cards: sameRow,
        allCards: cards, gap: medianNum(gaps), hay: hay,
        cardW: medianNum(widths),
        cardH: medianNum(cards.map(function (c) {
          return c.bbox.height; })) };
      if (!best || cand.cards.length > best.cards.length) {
        best = cand;
      }
    });
    return best;
  }

  function carouselItemOf(mapped, blueprint) {
    var items = blueprint && blueprint.interactions &&
      blueprint.interactions.items;
    if (!Array.isArray(items)) return null;
    var sid = mapped && mapped.section &&
      mapped.section.id;
    return items.filter(function (item) {
      return item.kind === 'carousel' &&
        (!sid || !item.section_id ||
          item.section_id === sid);
    })[0] || null;
  }

  function isIconComp(c, parent) {
    if (!c || !c.bbox || !c.bbox.width ||
        !c.bbox.height || c.bbox.width > 240 ||
        c.bbox.height > 240) return false;
    var hay = hayOf(c).toLowerCase();
    if (/avatar|profile-photo|author-photo/.test(hay)) {
      return false;
    }
    if (c.type === 'container' &&
        (c.children || []).length) return false;
    if (/icon[-_](box|wrapper|container|holder)/.test(hay) &&
        (c.children || []).length) return false;
    if (c.type === 'icon') return true;
    if (c.tag === 'svg' &&
        (c.bbox.width <= 120 || /icon/.test(hay))) {
      return true;
    }
    if (/(^|[-_\s])(icon|fa|fas|far|fab|fa-solid|fa-regular|fa-brands|material-icons|material-symbols)([-_\s]|$)/.test(hay) ||
        (c.attributes && c.attributes['data-icon'])) {
      return true;
    }
    if ((c.tag === 'img' || c.type === 'image') &&
        c.bbox.width <= 80 && c.bbox.height <= 80) {
      var pst = (parent && parent.styles) || {};
      if (/icon/.test(hay) ||
          /icon/.test(String(c.alt || '').toLowerCase()) ||
          (parent && parent.bbox &&
            parent.bbox.width <= 160 &&
            parent.bbox.height <= 160 &&
            (nonTransparent(pst['background-color']) ||
              cornerRadius(pst, parent.bbox)))) {
        return true;
      }
    }
    return false;
  }
  function iconTypeOf(c) {
    if (c.tag === 'svg' ||
        (c.media && c.media.kind === 'svg')) return 'svg';
    if (c.tag === 'img' || c.type === 'image' ||
        (c.media && c.media.kind === 'image')) {
      return 'image';
    }
    return 'icon-font';
  }
  function iconPaintOf(c) {
    var st = c.styles || {};
    var fill = st.fill || (c.icon && c.icon.fill) || null;
    var stroke = st.stroke ||
      (c.icon && c.icon.stroke) || null;
    var strokeW = st['stroke-width'] ||
      (c.icon && c.icon.stroke_width) || null;
    if (!fill || !stroke) {
      descendantsOf(c).forEach(function (d) {
        var ds = d.styles || {};
        if (!fill && ds.fill) fill = ds.fill;
        if (!stroke && ds.stroke) stroke = ds.stroke;
        if (!strokeW && ds['stroke-width']) {
          strokeW = ds['stroke-width'];
        }
      });
    }
    return { fill: fill, stroke: stroke,
      strokeWidth: strokeW, color: st.color || null };
  }

  function accordionItemsOf(root, section, blueprint) {
    var items = [];
    var seen = {};
    function add(item, title, panel) {
      if (!item || seen[item.id || items.length] &&
          item.id) return;
      if (item.id) seen[item.id] = true;
      items.push({ item: item, title: title || item,
        panel: panel || null });
    }
    walkParent(root, null, function (c, parent) {
      var hay = hayOf(c).toLowerCase();
      var kids = (c.children || []).filter(function (k) {
        return k && k.bbox;
      });
      if (c.tag === 'details') {
        var summary = kids.filter(function (k) {
          return k.tag === 'summary';
        })[0];
        var panel = kids.filter(function (k) {
          return k !== summary;
        })[0];
        add(c, summary || c, panel);
        return;
      }
      if (/(accordion|faq)[-_ ]?(item|panel|entry|question)|faq-item/.test(hay) &&
          kids.length) {
        var title = kids.filter(function (k) {
          return k.tag === 'button' || k.tag === 'summary' ||
            /^h[1-6]$/.test(k.tag || '') ||
            /title|header|question|trigger|toggle/
              .test(hayOf(k).toLowerCase());
        })[0] || kids[0];
        var body = kids.filter(function (k) {
          return k !== title;
        })[0];
        add(c, title, body);
        return;
      }
      if (c.tag === 'button' && c.attributes &&
          c.attributes['aria-expanded'] !== undefined &&
          (/accordion|collapse|faq/.test(hay + ' ' +
            (parent ? hayOf(parent) : '').toLowerCase()) ||
           (section && (section.type === 'faq' ||
             /faq|accordion|frequently asked/i.test(
               section.suggested_name || ''))))) {
        var siblingButtons = parent
          ? (parent.children || []).filter(function (k) {
              return k && k.tag === 'button';
            }).length : 0;
        add(!parent || parent === root ||
          siblingButtons > 1 ? c : parent, c, null);
      }
    });
    if (items.length < 2 &&
        ((section && section.type === 'faq') ||
          /faq|accordion|frequently asked/.test(hayOf(root).toLowerCase()))) {
      /* Repeated title bars with a +/- or chevron mark. */
      walk(root, function (parent) {
        if (items.length >= 2 || !parent ||
            !Array.isArray(parent.children)) return;
        var bars = parent.children.filter(function (c) {
          if (!c || !c.bbox || c.bbox.height > 140) {
            return false;
          }
          var txt = String(c.text || '');
          return /[+＋]|chevron|accordion|faq/
            .test((hayOf(c) + ' ' + txt).toLowerCase()) ||
            descendantsOf(c).some(function (d) {
              return /chevron|plus|minus|toggle-icon/
                .test(hayOf(d).toLowerCase()) ||
                /^[+−-]$/.test(String(d.text || '')
                  .trim());
            });
        });
        if (bars.length >= 2) {
          bars.forEach(function (bar) {
            var panel = (bar.children || []).filter(
              function (k) {
                return k && k.bbox &&
                  k.bbox.y > bar.bbox.y + 4;
              })[0];
            add(bar, bar, panel);
          });
        }
      });
    }
    /* PF7-051: interaction graph is evidence too. FAQ
     * accordion components captured there (7 on MTS)
     * must reach BUILD SPEC even when class names do
     * not say accordion/faq. */
    if (items.length < 2 && blueprint &&
        blueprint.interactions &&
        Array.isArray(blueprint.interactions.items)) {
      var accItems = blueprint.interactions.items.filter(
        function (it) {
          return it && it.kind === 'accordion' &&
            (!section || !it.section_id ||
             it.section_id === section.id);
        });
      var faqSection = section &&
        (section.type === 'faq' ||
         /faq|accordion|frequently asked/i.test(
           section.suggested_name || ''));
      if (accItems.length && (faqSection ||
          accItems.length >= 2)) {
        var buttons = [];
        walk(root, function (c) {
          if (c && c.bbox && c.bbox.height > 0 &&
              c.bbox.height <= 160 &&
              (c.tag === 'button' ||
               (c.attributes &&
                c.attributes['aria-expanded'] !==
                  undefined) ||
               /question|trigger|toggle/.test(
                 hayOf(c).toLowerCase()))) {
            buttons.push(c);
          }
        });
        buttons.sort(function (a, b) {
          return a.bbox.y - b.bbox.y;
        });
        buttons.slice(0, Math.max(accItems.length, 2))
          .forEach(function (btn) {
            add(btn, btn, null);
          });
        if (items.length < 2 && faqSection) {
          /* Graph says accordion, titles not separable:
           * still emit the ACCORDION line from the graph
           * count with measured section values. */
          accItems.forEach(function (it, i) {
            add({ id: 'graph-accordion-' + i,
              bbox: root.bbox, styles: {},
              text: (it.trigger && it.trigger.label) || '',
              attributes: {}, children: [] },
              { bbox: root.bbox, styles: {},
                text: (it.trigger && it.trigger.label) || '',
                attributes: {}, children: [] }, null);
          });
        }
      }
    }
    return items;
  }

  /* Returns {lines, carousel, review, icon, accordion,
   * carouselCardW} with tgt-scaled px already applied. */
  function foregroundSpec(mapped, blueprint, tgt, tgtPx) {
    var section = (mapped && mapped.section) || {};
    var root = section.root || {};
    var lines = [];
    var out = { lines: lines, carousel: false,
      review: false, icon: false, accordion: false,
      carouselCardW: null, iconCap: null };
    if (!root.bbox) return out;
    var row = cardRowOf(root);
    var item = carouselItemOf(mapped, blueprint);
    var behaviour = (item && item.behaviour) || {};
    var rootRight = root.bbox.x + root.bbox.width;
    var overflowX = null, snapType = null, snapAlign = null;
    walk(root, function (c) {
      var st = c.styles || {};
      if (!overflowX && (st['overflow-x'] === 'auto' ||
          st['overflow-x'] === 'scroll')) {
        overflowX = st['overflow-x'];
      }
      if (!snapType && st['scroll-snap-type'] &&
          st['scroll-snap-type'] !== 'none') {
        snapType = st['scroll-snap-type'];
      }
      if (!snapAlign && st['scroll-snap-align'] &&
          st['scroll-snap-align'] !== 'none') {
        snapAlign = st['scroll-snap-align'];
      }
    });
    var extendsBeyond = row && row.cards.some(
      function (c) {
        return c.bbox.x + c.bbox.width > rootRight + 8;
      });
    var isCarousel = !!(item || (row &&
      (/carousel|slider|slide/.test(row.hay) ||
        overflowX || extendsBeyond)));
    if (isCarousel && row) {
      out.carousel = true;
      var cardW = tgt(row.cardW), cardH = tgt(row.cardH);
      out.carouselCardW = cardW;
      var containerW = root.bbox.width;
      var pct = containerW
        ? Math.round(row.cardW / containerW * 1000) / 10
        : null;
      var visible = row.cards.filter(function (c) {
        return c.bbox.x >= root.bbox.x - 2 &&
          c.bbox.x + c.bbox.width <= rootRight + 2;
      }).length;
      var peek = behaviour.peek_px || null;
      if (!peek) {
        row.cards.forEach(function (c) {
          var left = c.bbox.x, right = left + c.bbox.width;
          if (right > root.bbox.x && left < rootRight &&
              !(left >= root.bbox.x - 2 &&
                right <= rootRight + 2)) {
            peek = Math.max(peek || 0,
              Math.min(right, rootRight) -
                Math.max(left, root.bbox.x));
          }
        });
      }
      var gap = behaviour.gap_px !== null &&
        behaviour.gap_px !== undefined
        ? behaviour.gap_px : row.gap;
      var arrows = behaviour.arrow_count;
      var dots = behaviour.dot_count;
      if (arrows === undefined || arrows === null) {
        arrows = descendantsOf(root).filter(function (c) {
          return (c.tag === 'button' ||
            (c.attributes &&
              c.attributes.role === 'button')) &&
            /prev|next|arrow|chevron|previous/.test(
              (hayOf(c) + ' ' + (c.text || ''))
                .toLowerCase());
        }).length;
      }
      if (dots === undefined || dots === null) {
        dots = descendantsOf(root).filter(function (c) {
          return /(^|[-_\s])(dot|bullet|pagination-item|indicator)([-_\s]|$)/
            .test(hayOf(c).toLowerCase());
        }).length;
      }
      lines.push('- CAROUSEL (build this, not a grid): ' +
        row.allCards.length + ' cards in a horizontal ' +
        'carousel track, card width ' + cardW + 'px' +
        (pct !== null ? ' (' + pct + '% of the ' +
          tgtPx(containerW) + ' section container)' : '') +
        ', card height ' + cardH + 'px, min-width ' +
        cardW + 'px on every card (hard floor, cards ' +
        'never thin, never squeezed to fit the row), ' +
        'gap ' + (gap === null || gap === undefined
          ? 'Not Detected' : tgtPx(gap)) +
        ', cards fully visible ' +
        (behaviour.cards_visible_fully || visible ||
          'Not Detected') +
        ', next card peek ' + (peek ? tgtPx(peek) +
          ' at the track edge (keep the peek, do not ' +
          'widen cards to full width)'
          : 'Not Detected at this width') +
        ', track overflow-x ' +
        (behaviour.overflow_x || overflowX ||
          'Not Detected') +
        ', scroll-snap-type ' +
        (behaviour.scroll_snap_type || snapType ||
          'Not Detected') +
        ', scroll-snap-align ' +
        (behaviour.scroll_snap_align || snapAlign ||
          'Not Detected') +
        ', arrows ' + arrows + ', dots ' + dots +
        ' (Measured where shown). Structure: 1 mother ' +
        'container > heading inside the same mother + ' +
        '1 carousel track container (row, overflow-x ' +
        'auto) > ' + row.allCards.length + ' card ' +
        'containers. Never a Grid container with all ' +
        'cards as columns. Ready CSS on the track ' +
        'container Advanced > Custom CSS (add class ' +
        'pf-carousel-card to each card): `selector { ' +
        'overflow-x: auto; scroll-snap-type: ' +
        (behaviour.scroll_snap_type || snapType ||
          'x mandatory') + '; } selector ' +
        '.pf-carousel-card { flex: 0 0 ' + cardW +
        'px; min-width: ' + cardW + 'px; max-width: ' +
        cardW + 'px; scroll-snap-align: ' +
        (behaviour.scroll_snap_align || snapAlign ||
          'start') + '; }` Build order (YouTube craft, ' +
        'owner order): insert the native Elementor Pro ' +
        'Carousel / Slides widget FIRST, add the slides ' +
        'basic (image, title, text, rating per slide), ' +
        'then use the widget settings fully: slides to ' +
        'show, gap, arrows, dots, size, margin, padding, ' +
        'alignment, background, per-corner radius, ' +
        'responsive per device, exact measured values ' +
        'above; only THEN, for the named limitation, ' +
        'paste the ready ' +
        'CSS into that widget Advanced > Custom CSS ' +
        'for the design limitation native controls ' +
        'cannot express (exact card width, min-width ' +
        'floor, gap, peek, badge bar). Never start ' +
        'with Custom CSS and never squeeze cards to ' +
        'fit; only if the Carousel widget still cannot ' +
        'keep the measured min-width and peek after ' +
        'that CSS, use the Flexbox scroll-snap track ' +
        'structure above with the same values and ' +
        'state the limitation.');
    }

    /* Review / testimonial anatomy, foreground. */
    if (row) {
      var card = row.cards[0];
      var desc = descendantsOf(card).filter(function (c) {
        return c.bbox;
      });
      var badge = desc.filter(function (c) {
        return c.bbox.width >= card.bbox.width * 0.6 &&
          c.bbox.height <= 64 &&
          c.bbox.y - card.bbox.y <= 40 &&
          nonTransparent((c.styles || {})
            ['background-color']);
      }).sort(function (a, b) {
        return a.bbox.y - b.bbox.y;
      })[0];
      var rating = desc.filter(function (c) {
        return c.text && /^\s*\d(\.\d)?\s*$/.test(c.text) &&
          c.bbox.width <= 120;
      })[0];
      var starEls = desc.filter(function (c) {
        return (c.text && /[★☆]/.test(c.text)) ||
          /star/.test(hayOf(c).toLowerCase());
      });
      var reviewish = /review|testimonial/.test(row.hay) ||
        badge || rating || starEls.length;
      if (reviewish) {
        out.review = true;
        var photo = desc.filter(isImageComp).filter(
          function (c) {
            return c.bbox.width >= 80 &&
              c.bbox.height >= 40;
          }).sort(function (a, b) {
            return b.bbox.width * b.bbox.height -
              a.bbox.width * a.bbox.height;
          })[0];
        var dateEl = desc.filter(function (c) {
          return c.text && c.text.trim().length < 40 &&
            /(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}|\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}/i
              .test(c.text.trim());
        })[0];
        var textEl = desc.filter(function (c) {
          return c.text && c.text.trim().length > 40;
        }).sort(function (a, b) {
          return b.text.trim().length -
            a.text.trim().length;
        })[0];
        var nameEl = desc.filter(function (c) {
          return c.text && c.text.trim().length >= 3 &&
            c.text.trim().length <= 40 && c !== rating &&
            c !== dateEl && c !== badge &&
            !/[★☆]/.test(c.text) &&
            !/star|rating|badge/.test(
              hayOf(c).toLowerCase()) &&
            !/verified|review/i.test(c.text) &&
            c.bbox.height <= 40;
        }).sort(function (a, b) {
          return a.bbox.y - b.bbox.y;
        })[0];
        var starCount = null, starSize = null,
          starColour = null;
        if (starEls.length) {
          var starText = starEls.map(function (c) {
            return c.text || '';
          }).join('');
          var glyphs = starText.match(/[★☆]/g);
          starCount = glyphs ? glyphs.length
            : starEls.length;
          var s0 = starEls[0];
          starSize = (s0.styles || {})['font-size'] ||
            tgtPx(s0.bbox.height);
          starColour = (s0.styles || {}).color ||
            iconPaintOf(s0).fill || 'Not Detected';
        }
        var clamp = null, textLines = null;
        if (textEl) {
          var tst = textEl.styles || {};
          clamp = tst['-webkit-line-clamp'] ||
            tst['line-clamp'] || null;
          if (clamp === 'none') clamp = null;
          var lh = parsePxVal(tst['line-height']);
          textLines = clamp || (lh
            ? Math.max(1, Math.round(
                textEl.bbox.height / lh)) : null);
        }
        lines.push('- REVIEW CARD anatomy (every card ' +
          'identical, in this order): ' +
          (badge
            ? 'badge bar ' + tgtPx(badge.bbox.width) +
              ' x ' + tgtPx(badge.bbox.height) +
              ' high, background ' +
              ((badge.styles || {})['background-color'] ||
                'Not Detected') + ', ' +
              shapeOf(badge.styles, badge.bbox.width,
                badge.bbox.height) +
              (badge.bbox.x - card.bbox.x <= 2 &&
                badge.bbox.y - card.bbox.y <= 2
                ? ', full-bleed flush to the card top ' +
                  '(radius top corners only, bottom 0)'
                : ', inset ' +
                  tgtPx(badge.bbox.x - card.bbox.x) +
                  ' left / ' +
                  tgtPx(badge.bbox.y - card.bbox.y) +
                  ' top') + '; '
            : 'badge bar Not Detected in capture (match ' +
              'the source if it shows one, never invent); ') +
          (photo
            ? 'photo box ' + tgtPx(photo.bbox.width) +
              ' x ' + tgtPx(photo.bbox.height) +
              ', aspect ' + (photo.bbox.width /
                photo.bbox.height).toFixed(2) +
              ' / 1 hard constraint, inset ' +
              tgtPx(photo.bbox.x - card.bbox.x) +
              ' left / ' +
              tgtPx(photo.bbox.y - card.bbox.y) +
              ' top, ' + shapeOf(photo.styles,
                photo.bbox.width, photo.bbox.height) +
              '; '
            : 'photo Not Detected; ') +
          'stars ' + (starCount
            ? starCount + ' at ' + starSize +
              ', colour ' + starColour
            : 'Not Detected') +
          (rating ? ', rating pill "' +
            rating.text.trim() + '" box ' +
            tgtPx(rating.bbox.width) + ' x ' +
            tgtPx(rating.bbox.height) : '') +
          '; name ' + (nameEl
            ? '"' + shortText(nameEl.text, 40) +
              '" font-size ' +
              ((nameEl.styles || {})['font-size'] ||
                'Not Detected')
            : 'Not Detected') +
          '; date ' + (dateEl
            ? '"' + shortText(dateEl.text, 40) +
              '" font-size ' +
              ((dateEl.styles || {})['font-size'] ||
                'Not Detected') + ', colour ' +
              ((dateEl.styles || {}).color ||
                'Not Detected')
            : 'Not Detected') +
          '; review text ' + (textEl
            ? tgtPx(textEl.bbox.width) + ' wide, ' +
              (textLines ? textLines + ' line(s)' +
                (clamp ? ' line-clamp (Measured)' : '')
                : 'line count Not Detected') +
              ', font-size ' +
              ((textEl.styles || {})['font-size'] ||
                'Not Detected') +
              ', truncated with ellipsis plus bold ' +
              'plain-text See More / Read More at the ' +
              'card corner'
            : 'Not Detected') +
          '. Zero default widget margins inside the ' +
          'card; name/date/text gaps stay at the ' +
          'measured tight spacing in the detail below.');
      }
    }

    /* Icons: hard size cap per icon pattern. */
    var iconGroups = {};
    var iconOrder = [];
    walkParent(root, null, function (c, parent) {
      if (!isIconComp(c, parent)) return;
      var st = c.styles || {};
      var paint = iconPaintOf(c);
      /* PF7-052 icon chip, never the row: parent counts
       * as icon container only when chip-sized against
       * the icon (FAQ row 894x68 was captured as the
       * container of a 16px icon). */
      var boxParent = parent && parent !== root &&
        parent.bbox &&
        parent.bbox.width <= Math.max(240,
          c.bbox.width * 4 + 80) &&
        parent.bbox.height <= Math.max(240,
          c.bbox.height * 4 + 80) &&
        (parent.bbox.width !== c.bbox.width ||
          parent.bbox.height !== c.bbox.height)
        ? parent : null;
      var shapeSource = boxParent &&
        (nonTransparent((boxParent.styles || {})
          ['background-color']) ||
          cornerRadius(boxParent.styles || {}, boxParent.bbox))
        ? boxParent : c;
      var align = 'Not Detected';
      if (boxParent) {
        var leftGap = c.bbox.x - boxParent.bbox.x;
        var rightGap = (boxParent.bbox.x +
          boxParent.bbox.width) -
          (c.bbox.x + c.bbox.width);
        align = Math.abs(leftGap - rightGap) <= 4
          ? 'centred in its container'
          : leftGap < rightGap
            ? 'left in its container (' +
              tgtPx(leftGap) + ' from container left)'
            : 'right in its container (' +
              tgtPx(rightGap) + ' from container right)';
      } else if (st['text-align']) {
        align = 'text-align ' + st['text-align'];
      }
      var spec = 'type ' + iconTypeOf(c) +
        ', displayed box ' + tgtPx(c.bbox.width) +
        ' x ' + tgtPx(c.bbox.height) +
        ' HARD CAP (never larger; Icon widget size ' +
        'setting = ' + tgt(c.bbox.width) + 'px, ' +
        'max-width ' + tgt(c.bbox.width) +
        'px, max-height ' + tgt(c.bbox.height) +
        'px; a huge icon is a defect)' +
        (boxParent
          ? ', container/box ' +
            tgtPx(boxParent.bbox.width) + ' x ' +
            tgtPx(boxParent.bbox.height) +
            ', container padding ' +
            padText(boxParent.styles)
          : ', no separate container box measured') +
        ', background ' +
        (nonTransparent((shapeSource.styles || {})
          ['background-color'])
          ? shapeSource.styles['background-color']
          : 'none measured / transparent') +
        ', shape ' + shapeOf(shapeSource.styles,
          shapeSource.bbox.width,
          shapeSource.bbox.height) +
        ', fill ' + (paint.fill || 'Not Detected') +
        ', stroke ' + (paint.stroke || 'Not Detected') +
        ', stroke-width ' +
        (paint.strokeWidth || 'Not Detected') +
        ', icon colour ' +
        (paint.color || 'Not Detected') +
        ', position/alignment ' + align;
      if (!iconGroups[spec]) {
        iconGroups[spec] = 0;
        iconOrder.push(spec);
      }
      iconGroups[spec]++;
      if (!out.iconCap) {
        out.iconCap = tgt(c.bbox.width) + 'x' +
          tgt(c.bbox.height) + 'px';
      }
    });
    if (iconOrder.length) {
      out.icon = true;
      iconOrder.slice(0, 8).forEach(function (spec, i) {
        lines.push('- ICON ' + (i + 1) + ' spec (x' +
          iconGroups[spec] + ' in this section): ' +
          spec + '. Build with the native Icon Box ' +
          'widget where icon plus title/text form one ' +
          'card (fewer widgets, YouTube craft): set ' +
          'the Icon Box icon size setting to the ' +
          'measured px above, icon padding/background/' +
          'shape to the container values above, then ' +
          'title and description spacing measured; ' +
          'plain Icon widget where the icon stands ' +
          'alone, Image widget for an image icon, ' +
          'always at exactly this size; container ' +
          'background and shape on the container, ' +
          'Custom CSS only where the native icon ' +
          'controls cannot express the measured ' +
          'fill/stroke/shape.');
      });
      if (iconOrder.length > 8) {
        lines.push('- Plus ' + (iconOrder.length - 8) +
          ' more icon pattern(s) in the detail below, ' +
          'each under the same hard-cap rule at its ' +
          'measured box.');
      }
    }

    /* Accordion / FAQ structure, foreground. */
    var acc = accordionItemsOf(root, section, blueprint);
    if (acc.length >= 2) {
      out.accordion = true;
      var first = acc[0];
      var title = first.title, panel = first.panel;
      var tst2 = title.styles || {};
      var titleDesc = descendantsOf(title);
      var accIcon = titleDesc.filter(function (c) {
        return isIconComp(c, title) ||
          /chevron|plus|minus|toggle/.test(
            hayOf(c).toLowerCase()) ||
          /^[+＋−-]$/.test(String(c.text || '').trim());
      })[0];
      var iconKind = 'Not Detected';
      if (accIcon) {
        var itxt = String(accIcon.text || '').trim();
        iconKind = /^[+＋]$/.test(itxt) ? 'plus (+)'
          : /^[−-]$/.test(itxt) ? 'minus (-)'
          : /chevron|angle|caret/.test(
              hayOf(accIcon).toLowerCase())
            ? 'chevron'
            : iconTypeOf(accIcon) + ' icon';
      } else if (/[+＋]\s*$/.test(String(title.text || ''))) {
        iconKind = 'plus (+) in the title text';
      }
      var openCount = acc.filter(function (a) {
        var at = a.item.attributes || {};
        var tt = a.title.attributes || {};
        return at.open !== undefined ||
          tt['aria-expanded'] === 'true' ||
          /\b(open|active|expanded)\b/.test(
            hayOf(a.item).toLowerCase()) ||
          (a.panel && a.panel.bbox &&
            a.panel.bbox.height > 8 &&
            (a.panel.styles || {}).display !== 'none');
      }).length;
      var sortedAcc = acc.slice().sort(function (a, b) {
        return (a.item.bbox ? a.item.bbox.y : 0) -
          (b.item.bbox ? b.item.bbox.y : 0);
      });
      var accGaps = [];
      for (var ai = 0; ai + 1 < sortedAcc.length; ai++) {
        var a0 = sortedAcc[ai].item.bbox;
        var a1 = sortedAcc[ai + 1].item.bbox;
        if (a0 && a1) {
          var ag = a1.y - (a0.y + a0.height);
          if (ag >= -2 && ag < 200) {
            accGaps.push(Math.max(0, ag));
          }
        }
      }
      var iconPos = 'Not Detected';
      if (accIcon && accIcon.bbox && title.bbox) {
        iconPos = accIcon.bbox.x + accIcon.bbox.width / 2 >
          title.bbox.x + title.bbox.width / 2
          ? 'right end of the title bar'
          : 'left end of the title bar';
      }
      lines.push('- ACCORDION / FAQ (build this, not a ' +
        'card grid): ' + acc.length + ' items, ' +
        openCount + ' open at capture, ' +
        (acc.length - openCount) + ' closed. Title ' +
        'bar box ' + tgtPx(title.bbox && title.bbox.width) +
        ' x ' + tgtPx(title.bbox && title.bbox.height) +
        ', padding (top / right / bottom / left) ' +
        padText(tst2) + ', background ' +
        (nonTransparent(tst2['background-color'])
          ? tst2['background-color']
          : 'none measured / transparent') +
        ', ' + shapeOf(tst2, title.bbox &&
          title.bbox.width, title.bbox &&
          title.bbox.height) +
        ', title font-size ' +
        (tst2['font-size'] || 'Not Detected') +
        ', weight ' + (tst2['font-weight'] ||
          'Not Detected') + ', colour ' +
        (tst2.color || 'Not Detected') +
        '. Toggle icon: ' + iconKind +
        (accIcon && accIcon.bbox
          ? ', size ' + tgtPx(accIcon.bbox.width) +
            ' x ' + tgtPx(accIcon.bbox.height) +
            ' hard cap'
          : ', size Not Detected') +
        ', position ' + iconPos +
        '; open state shows the measured open style ' +
        '(minus / rotated chevron / active title ' +
        'background where captured, otherwise Not ' +
        'Detected, check the source), closed state ' +
        'shows the plus / unrotated chevron. Content ' +
        'panel ' + (panel && panel.bbox
          ? 'box ' + tgtPx(panel.bbox.width) + ' x ' +
            tgtPx(panel.bbox.height) +
            ', padding ' + padText(panel.styles) +
            ', background ' +
            (nonTransparent((panel.styles || {})
              ['background-color'])
              ? panel.styles['background-color']
              : 'none measured / transparent') +
            ', font-size ' +
            ((panel.styles || {})['font-size'] ||
              'Not Detected')
          : 'Not Detected in the closed capture; ' +
            'match the source open panel by eye, never ' +
            'invent') +
        '. Gap between items ' +
        (medianNum(accGaps) === null ? 'Not Detected'
          : tgtPx(medianNum(accGaps))) +
        '. Route: native Elementor Pro Accordion ' +
        'widget (Toggle widget where only one open ' +
        'item behaviour matches), one item per ' +
        'question with the exact title/content text; ' +
        'Custom CSS on that widget Advanced > Custom ' +
        'CSS only where native controls cannot ' +
        'express the measured title bar radius, icon ' +
        'shape/size or open/closed colours. Never ' +
        'build FAQ items as grid cards.');
    }
    /* PF7-050 YouTube craft wiring: techniques that sat
     * only in docs/playbook bullets are now measured,
     * section-specific BUILD SPEC lines + steps. */
    out.duplicate = !!(out.carousel || out.review ||
      out.accordion || row);
    var absolutes = [];
    var clipped = [];
    var entrances = [];
    var hideOn = [];
    walkParent(root, null, function (c, parent) {
      if (!c || c === root || !c.bbox) return;
      var st = c.styles || {};
      if (st.position === 'absolute' &&
          absolutes.length < 4) {
        absolutes.push(c);
      }
      /* PF7-053: overflow hidden only on meaningful
       * clipped containers/cards with children and a
       * measured radius or card/container role; never
       * small text boxes. */
      if ((st.overflow === 'hidden' ||
          st['overflow-y'] === 'hidden') &&
          c.bbox.width >= 200 && c.bbox.height >= 80 &&
          (c.children || []).length >= 1 &&
          !/^(p|span|h[1-6]|a|button)$/.test(c.tag || '') &&
          c.type !== 'paragraph' && c.type !== 'heading' &&
          c.type !== 'text' &&
          (cornerRadius(st, c.bbox) &&
            cornerRadius(st, c.bbox).roundedCount > 0 ||
           c.type === 'card' || c.type === 'container' ||
           c.tag === 'section' || c.tag === 'article') &&
          clipped.length < 3 &&
          !/carousel|track/.test(hayOf(c).toLowerCase())) {
        clipped.push(c);
      }
      var animName = st['animation-name'];
      if (animName && animName !== 'none' &&
          entrances.length < 6) {
        entrances.push(c);
      }
      var resp = c.responsive || {};
      Object.keys(resp).forEach(function (mode) {
        var rec = resp[mode] || {};
        var disp = rec.display ||
          (rec.styles && rec.styles.display);
        var vis = rec.visibility ||
          (rec.styles && rec.styles.visibility);
        if (disp === 'none' || vis === 'hidden') {
          hideOn.push({ comp: c, mode: mode });
        }
      });
    });
    if (absolutes.length) {
      out.absolute = true;
      absolutes.forEach(function (c) {
        var st = c.styles || {};
        lines.push('- ABSOLUTE decoration (YouTube ' +
          'craft): ' + (c.type || c.tag || 'element') +
          (c.text ? ' "' + shortText(c.text, 40) + '"' : '') +
          ' box ' + tgtPx(c.bbox.width) + ' x ' +
          tgtPx(c.bbox.height) + ', offset ' +
          tgtPx(c.bbox.x - root.bbox.x) +
          ' from section left, ' +
          tgtPx(c.bbox.y - root.bbox.y) +
          ' from section top, z-index ' +
          (st['z-index'] || 'Not Detected') +
          ', background ' +
          (nonTransparent(st['background-color'])
            ? st['background-color']
            : 'none measured / transparent') +
          ' (Measured). Build: mother container ' +
          'position relative, this element Advanced > ' +
          'Positioning Absolute with horizontal/vertical ' +
          'orientation offsets at those exact px and ' +
          'the measured z-index (higher in front, ' +
          'negative behind); never push it into flow ' +
          'with margins.');
      });
    }
    if (clipped.length) {
      out.clipped = true;
      clipped.forEach(function (c) {
        lines.push('- OVERFLOW HIDDEN clipping ' +
          '(YouTube craft): ' +
          (c.type || c.tag || 'container') + ' box ' +
          tgtPx(c.bbox.width) + ' x ' +
          tgtPx(c.bbox.height) + ', ' +
          shapeOf(c.styles, c.bbox.width, c.bbox.height) +
          ' (Measured). Set Overflow Hidden on that ' +
          'container/card in Elementor so the badge ' +
          'bar, photo and decoration clip inside the ' +
          'measured radius instead of spilling past ' +
          'the corners. Carousel track is the ' +
          'exception: overflow-x auto there, never ' +
          'hidden.');
      });
    }
    if (entrances.length) {
      out.entrance = true;
      var delays = entrances.map(function (c) {
        return (c.styles || {})['animation-delay'] ||
          '0s';
      });
      var e0 = entrances[0].styles || {};
      lines.push('- ENTRANCE animation (YouTube ' +
        'craft, measured only): ' + entrances.length +
        ' element(s), animation ' +
        (e0['animation-name'] || 'Not Detected') +
        ', duration ' +
        (e0['animation-duration'] || 'Not Detected') +
        ', delays ' + delays.join(', ') +
        ' across siblings (stagger where the delays ' +
        'step, for example 0 / 150 / 300ms), timing ' +
        (e0['animation-timing-function'] ||
          'Not Detected') +
        '. Set Motion Effects entrance animation ' +
        'with exactly that duration and per-element ' +
        'delay; never one blanket duration, never ' +
        'animate elements the capture did not ' +
        'measure, respect prefers-reduced-motion.');
    }
    if (hideOn.length) {
      out.hideOn = true;
      hideOn.slice(0, 4).forEach(function (h) {
        lines.push('- HIDE ON DEVICE (YouTube craft): ' +
          (h.comp.type || h.comp.tag || 'element') +
          (h.comp.text
            ? ' "' + shortText(h.comp.text, 40) + '"'
            : '') + ' is hidden at ' + h.mode +
          ' (Measured responsive record). Keep it on ' +
          'desktop, set Advanced > Responsive Hide On ' +
          h.mode + ' for that element only; never ' +
          'delete it and never hide it at a breakpoint ' +
          'where the capture shows it.');
      });
    }
    return out;
  }

  /* PF7-050 token + trigger formatting. */
  function formatDesignToken(key, t) {
    if (!t || typeof t !== 'object') return str(t);
    if (key === 'icons') {
      var bits = [(t.width !== null &&
        t.width !== undefined ? Math.round(t.width) : '?') +
        'x' + (t.height !== null &&
        t.height !== undefined
          ? Math.round(t.height) : '?') + 'px'];
      if (t.type) bits.push(t.type);
      if (nonTransparent(t.background_color)) {
        bits.push('background ' + t.background_color);
      }
      if (t.shape) bits.push('shape ' + t.shape);
      if (Array.isArray(t.radius) && t.radius.length) {
        bits.push('radius TL/TR/BR/BL ' +
          t.radius.map(function (v) {
            return capRadiusVal(v, t.width, t.height);
          }).join(' / '));
      }
      if (t.fill) bits.push('fill ' + t.fill);
      if (t.stroke) bits.push('stroke ' + t.stroke);
      if (t.stroke_width) {
        bits.push('stroke-width ' + t.stroke_width);
      }
      if (t.color) bits.push('colour ' + t.color);
      return bits.join(', ');
    }
    if (key === 'buttons') {
      var typo = t.typography || {};
      var bbits = [];
      if (Array.isArray(t.padding) && t.padding.length) {
        bbits.push('padding ' + t.padding.map(
          function (v) { return v + 'px'; })
          .join(' / '));
      }
      if (Array.isArray(t.radius) && t.radius.length) {
        bbits.push('radius TL/TR/BR/BL ' +
          t.radius.map(function (v) {
            return capRadiusVal(v,
              t.sample_dimensions &&
                t.sample_dimensions.width,
              t.sample_dimensions &&
                t.sample_dimensions.height);
          }).join(' / '));
      }
      if (t.background_color) {
        bbits.push('background ' + t.background_color);
      }
      if (t.color) bbits.push('text colour ' + t.color);
      if (typo.font_size) {
        bbits.push('font-size ' + typo.font_size);
      }
      if (typo.font_weight) {
        bbits.push('weight ' + typo.font_weight);
      }
      if (t.sample_dimensions &&
          t.sample_dimensions.width) {
        bbits.push('sample box ' +
          Math.round(t.sample_dimensions.width) + 'x' +
          Math.round(t.sample_dimensions.height || 0) +
          'px');
      }
      return bbits.length ? bbits.join(', ')
        : readableValue(t);
    }
    if (key === 'radius' || key === 'radii') {
      if (Array.isArray(t.corners) && t.corners.length) {
        return 'radius TL/TR/BR/BL ' +
          t.corners.map(normalizeRadiusVal).join(' / ') +
          (t.asymmetric ? ' (asymmetric)' : '');
      }
      return str(t.value || t.value_px || t.name || t);
    }
    if (key === 'widths') {
      return (t.kind ? t.kind + ' ' : '') +
        (t.value_px !== null && t.value_px !== undefined
          ? Math.round(t.value_px) + 'px'
          : str(t.value || t.name || t));
    }
    if (key === 'shadows') {
      return 'shadow ' + str(t.value || t.name || t);
    }
    if (Array.isArray(t.value)) {
      return t.value.join(' / ');
    }
    return str(t.value !== undefined && t.value !== null
      ? t.value
      : t.value_px !== undefined && t.value_px !== null
        ? t.value_px + 'px'
        : t.name || t);
  }
  function formatTrigger(trigger) {
    if (!trigger) return 'Not Detected';
    if (typeof trigger !== 'object') return str(trigger);
    var bits = [];
    if (trigger.label) {
      bits.push('"' + shortText(trigger.label, 60) + '"');
    }
    if (trigger.tag) bits.push('tag ' + trigger.tag);
    if (Array.isArray(trigger.class_names) &&
        trigger.class_names.length) {
      bits.push('class ' +
        trigger.class_names.slice(0, 4).join(' '));
    }
    if (trigger.selector_evidence) {
      bits.push('selector ' +
        shortText(trigger.selector_evidence, 80));
    }
    if (trigger.component_id) {
      bits.push('component ' + trigger.component_id);
    }
    return bits.length ? bits.join(', ')
      : readableValue(trigger);
  }

  var currentModel = null;
  function buildSpecLines(mapped, blueprint) {
    var section = (mapped && mapped.section) || {};
    var root = section.root || {};
    var rst = root.styles || {};
    var frame = frameScaleOf(root);
    function tgt(v) {
      if (typeof v !== 'number' || !isFinite(v)) return null;
      var s = scaledVal(v, frame);
      return s !== null ? s : Math.round(v);
    }
    function tgtPx(v) {
      var t = tgt(v);
      return t === null ? 'Not Detected' : t + 'px';
    }
    function styleTgtPx(v) {
      var n = parsePxVal(v);
      return n === null ? (v || 'Not Detected')
        : tgtPx(n);
    }
    var lines = [];
    lines.push('## BUILD SPEC (read first, build exactly ' +
      'these values; full detail follows below)');
    lines.push(STRICT_RULE_LINE);
    lines.push('- Section (section-by-section build: this ' +
      'section is self-contained, build it alone from ' +
      'this BUILD SPEC and its detail below, finish and ' +
      'verify it before the next section; the page is ' +
      'never built as one layer and page totals are ' +
      'reference only, never a build instruction): ' +
      (section.suggested_name || section.type || 'section') +
      ' (' + (section.type || 'section') + ')' +
      (frame && frame.applies
        ? '; values are TARGET px on the 1140 frame, ' +
          'already scaled from source content width ' +
          Math.round(frame.srcContentW) +
          'px, copy directly, never recalculate'
        : '; values are Measured px'));
    var pad = ['padding-top', 'padding-right',
      'padding-bottom', 'padding-left'].map(function (k) {
        return styleTgtPx(rst[k]);
      }).join(' / ');
    /* PF7-051 frame arithmetic: on the 1140 frame the
     * container CONTENT width is 1140; total width incl.
     * padding may exceed it and must be stated as such,
     * columns + gap must equal the content width. */
    var padL = parsePxVal(rst['padding-left']) || 0;
    var padR = parsePxVal(rst['padding-right']) || 0;
    var frameContentW = (frame && frame.applies)
      ? 1140 : null;
    /* PF7-053 coherent frame math: content width +
     * scaled left/right padding = total width =
     * container max-width to set. One math, stated
     * once, builder never chooses between 1140/1193. */
    var padLTgt = tgt(padL) || 0;
    var padRTgt = tgt(padR) || 0;
    var containerTotalW = frameContentW
      ? frameContentW + padLTgt + padRTgt
      : tgt(root.bbox && root.bbox.width);
    var contentW = frameContentW ||
      (containerTotalW !== null
        ? containerTotalW - padLTgt - padRTgt : null);
    lines.push('- Container: ' +
      ('content width ' + contentW + 'px + padding ' +
        padLTgt + 'px left + ' + padRTgt +
        'px right = total width ' + containerTotalW +
        'px; set container max-width ' +
        containerTotalW + 'px and content width ' +
        contentW + 'px (one coherent frame math, ' +
        'column widths plus gap equal the content ' +
        'width), height ') +
      tgtPx(root.bbox && root.bbox.height) +
      ', padding (top / right / bottom / left) ' + pad +
      ', background ' +
      (rst['background-color'] || 'Not Detected') +
      (rst['max-width'] && rst['max-width'] !== 'none'
        ? ', source max-width ' +
          styleTgtPx(rst['max-width']) +
          ' (evidence only; set the coherent total ' +
          'above)'
        : '') + ', direction ' +
      (rst['flex-direction'] || 'Not Detected') +
      ', justify-content ' +
      (rst['justify-content'] || 'Not Detected') +
      ', align-items ' +
      (rst['align-items'] || 'Not Detected') +
      ', gap ' + (rst.gap || rst['row-gap'] ||
        'Not Detected') +
      ' (container direction/justify/align are ' +
      'measured settings: vertical stacks top to ' +
      'bottom, horizontal left to right, justify ' +
      'plus align together centre both axes, ' +
      'align-self overrides one child), ' +
      radiusInstruction(cornerRadius(rst, root.bbox)) + '.');
    var fg = foregroundSpec(mapped, blueprint, tgt, tgtPx);
    var grid = (fg.carousel || fg.accordion)
      ? null : cardGridOf(root);
    var cand = grid ? null : twoColumnCandidates(root)[0];
    if (fg.carousel || fg.accordion) {
      /* PF7-050: carousel/accordion structure lines are in
       * the foreground spec below; a card-grid tree here
       * squeezed carousel cards thin and erased the
       * accordion design, so it is not emitted. */
    } else if (grid) {
      var headingAbove = null;
      walk(root, function (c) {
        if (!c || !c.bbox) return;
        if (c.type !== 'heading' &&
            !/^h[1-6]$/.test(c.tag || '')) return;
        if (c.bbox.y + c.bbox.height <= grid.firstY + 4 &&
            (!headingAbove ||
             c.bbox.y > headingAbove.bbox.y)) {
          headingAbove = c;
        }
      });
      var headGap = headingAbove
        ? grid.firstY -
          (headingAbove.bbox.y + headingAbove.bbox.height)
        : null;
      lines.push('- Card grid: ' + grid.cards.length +
        ' cards, ' + grid.cols + ' columns per row, ' +
        grid.rows + ' row(s), card box ' +
        tgtPx(grid.cardW) + ' x ' + tgtPx(grid.cardH) +
        ', same aspect ratio ' +
        (grid.cardW / grid.cardH).toFixed(2) +
        ' / 1 on every card, column gap ' +
        (grid.colGap === null ? 'Not Detected'
          : tgtPx(grid.colGap)) + ', row gap ' +
        (grid.rowGap === null ? 'Not Detected'
          : tgtPx(grid.rowGap)) +
        '. Set columns, gaps and equal aspect in the ' +
        'Grid container settings; change columns per ' +
        'breakpoint there, never with new containers.');
      lines.push('- Container tree (exact, card grid): ' +
        '1 parent container > heading first directly ' +
        'inside the same parent (no heading container) ' +
        '+ 1 Grid container directly inside the parent ' +
        '> ' + grid.cards.length + ' card containers ' +
        'inside the grid. Structural containers total 2 ' +
        'plus the cards; no nested wrapper before the ' +
        'cards, no container per row.');
      lines.push('- Heading to grid space: ' +
        (headGap === null
          ? 'Not Detected (no heading measured above ' +
            'the grid)'
          : tgtPx(headGap) + ' measured') +
        '. Set it with the heading margin-bottom or ' +
        'the Grid margin-top at that exact px; spacing ' +
        'is margin, never an extra container or spacer.');
      lines.push('- Card text: equal card size and ' +
        'aspect ratio on all cards; long text truncated ' +
        'with ellipsis at the measured line count, bold ' +
        'plain-text See More / Read More (source label) ' +
        'at the card corner, text only, no button ' +
        'background or pill; click expands that card ' +
        'taller accordion-style with the full text, ' +
        'click again collapses.');
    } else if (cand) {
      var colA = tgt(cand.a.bbox.width);
      var colB = tgt(cand.b.bbox.width);
      var colGap = tgt(cand.gap);
      if (frameContentW && colA !== null &&
          colB !== null && colGap !== null) {
        /* Normalise rounding so columns + gap exactly
         * equal the 1140 content width. */
        colB = frameContentW - colA - colGap;
        if (colB <= 0) {
          colA = Math.round(frameContentW *
            cand.a.bbox.width /
            (cand.a.bbox.width + cand.b.bbox.width +
             cand.gap));
          colB = frameContentW - colA - colGap;
        }
      }
      lines.push('- Columns: column 1 (' +
        columnKind(cand.a) + ') ' + colA +
        'px wide, column gap ' + colGap +
        'px, column 2 (' + columnKind(cand.b) + ') ' +
        colB +
        'px wide' +
        (frameContentW
          ? ' (column 1 + gap + column 2 = ' +
            (colA + colGap + colB) +
            'px = 1140px content width)'
          : '') +
        '. Set these exact widths and gap; never ' +
        'default 50/50, never collapse the gap.');
      lines.push('- Container tree (exact, total 3 ' +
        'containers): 1 mother container (row) > 2 ' +
        'child containers directly inside it (left ' +
        'child = column 1, right child = column 2). ' +
        'No extra wrapper container between the mother ' +
        'and the children; never 4 containers.');
    } else {
      lines.push('- Columns: single column measured ' +
        '(no two-column row detected); stack blocks in ' +
        'the measured order below.');
      lines.push('- Container tree (exact, total 1 ' +
        'container): 1 mother container only, content ' +
        'directly inside it, no child containers, no ' +
        'wrapper container.');
    }
    fg.lines.forEach(function (l) { lines.push(l); });
    /* PF7-051 UX laws: prompt carries only the laws
     * applicable to THIS section, one line, no bloat.
     * All 20 owner laws are recorded in
     * docs/decision-playbook.md with where each applies. */
    var uxLaws = ['Proximity (near = one group, far gap ' +
      '= boundary)', 'Common Region (shared background/' +
      'border = one group)', 'Praegnanz + Occam ' +
      '(simplest lightest structure that fits)'];
    if (fg.carousel || grid) {
      uxLaws.push('Similarity (same size/style cards = ' +
        'one card group)');
    }
    if (fg.accordion) {
      uxLaws.push('Progressive Disclosure (title bars ' +
        'with hidden panels = accordion pattern)');
    }
    if (fg.icon || fg.review) {
      uxLaws.push('Von Restorff (distinct icon/badge/' +
        'rating stays distinct, never flattened)');
    }
    uxLaws.push('Serial Position (heading first, CTA ' +
      'and verify last)', 'Cognitive Load (this section ' +
      'only, one decision at a time)');
    lines.push('- UX laws applicable to this section ' +
      '(evidence, not decoration): ' +
      uxLaws.join('; ') + '.');
    /* PF7-053 background image layers: hero design
     * often lives in background-image, not an img tag.
     * State layers/url/size/position/repeat in BUILD
     * SPEC; Images none only when truly none. */
    var bgLayers = [];
    walk(root, function (c) {
      if (bgLayers.length >= 6 || !c.bbox) return;
      var cst = c.styles || {};
      var parts = [];
      if (cst['background-image'] &&
          cst['background-image'] !== 'none') {
        parts.push(cst['background-image']);
      }
      /* PF7-055: captured background layer records and
       * pseudo layers carry the url layer when the
       * computed style only shows the gradient. */
      ((c.background && c.background.layers) || [])
        .forEach(function (l) {
          if (l && l.image && l.image !== 'none' &&
              parts.join(' ').indexOf(l.image) === -1) {
            parts.push(l.image);
          }
        });
      ['before', 'after'].forEach(function (which) {
        var ps = c.pseudo && c.pseudo[which] &&
          c.pseudo[which].styles;
        var pbg = ps && ps['background-image'];
        if (pbg && pbg !== 'none' &&
            parts.join(' ').indexOf(pbg) === -1) {
          parts.push(pbg);
        }
      });
      if (!parts.length) return;
      if (c !== root && c.bbox.width < 200 &&
          !/url\(/.test(parts.join(' '))) return;
      bgLayers.push({ comp: c, bg: parts.join(', '),
        st: cst });
    });
    bgLayers.forEach(function (L, i) {
      var urls = [];
      var re = /url\((?:"([^"]+)"|'([^']+)'|([^)]+))\)/g;
      var m;
      while ((m = re.exec(L.bg)) !== null) {
        urls.push(m[1] || m[2] || m[3]);
      }
      var gradient = /gradient\(/.test(L.bg)
        ? ' gradient layer measured (static unless ' +
          'animation measured, never invent movement)'
        : '';
      lines.push('- BACKGROUND IMAGE ' + (i + 1) +
        ' (build this, it is part of the design): on ' +
        (L.comp === root ? 'section container'
          : (L.comp.type || L.comp.tag || 'container') +
            ' box ' + tgtPx(L.comp.bbox.width) + ' x ' +
            tgtPx(L.comp.bbox.height)) +
        ', layers ' + shortText(L.bg, 600) +
        (urls.length ? ', image url ' + urls.join(', ')
          : ', no url layer (gradient/colour only)') +
        gradient + ', background-size ' +
        (L.st['background-size'] || 'auto') +
        ', background-position ' +
        (L.st['background-position'] || 'center') +
        ', background-repeat ' +
        (L.st['background-repeat'] || 'no-repeat') +
        ', background-color ' +
        (L.st['background-color'] ||
          'none measured / transparent') +
        '. Route: container Background settings first ' +
        '(image, size cover/contain as measured, ' +
        'position, repeat, overlay colour/opacity); ' +
        'Custom CSS only at a named limitation ' +
        '(multi-layer blend/clip) in that container ' +
        'Advanced > Custom CSS, selector-scoped. ' +
        'Never drop the background and never replace ' +
        'it with a plain colour.');
    });
    /* PF7-053 form structure: fields are form fields,
     * never buttons; form title is form heading, never
     * a loose paragraph. */
    var formComps = collect(root, function (c) {
      return c.tag === 'form' || c.type === 'form' ||
        (c.form && Array.isArray(c.form.fields));
    });
    var formTexts = {};
    formComps.forEach(function (fc, fi) {
      var form = fc.form || {};
      var fields = form.fields || [];
      var title = form.title || form.name ||
        form.heading || '';
      if (title) formTexts[String(title).trim()] = true;
      fields.forEach(function (f) {
        [f.label, f.placeholder].forEach(function (t) {
          if (t) formTexts[String(t).trim()] = true;
        });
      });
      /* PF7-055 submit association: nearest button
       * after the fields inside/near the form is the
       * submit when capture missed it (type=button or
       * button outside the form element). */
      if (!form.submit_text && fc.bbox) {
        var btns = collect(root, function (c) {
          return (c.tag === 'button' ||
            c.type === 'button') && c.bbox &&
            String(c.text || '').trim();
        }).filter(function (c) {
          return c.bbox.y >= fc.bbox.y &&
            c.bbox.y <= fc.bbox.y + fc.bbox.height + 160 &&
            Math.abs(c.bbox.x - fc.bbox.x) <
              Math.max(320, fc.bbox.width);
        }).sort(function (a, b) {
          return Math.abs(a.bbox.y -
            (fc.bbox.y + fc.bbox.height)) -
            Math.abs(b.bbox.y -
              (fc.bbox.y + fc.bbox.height));
        });
        if (btns.length) {
          form = Object.assign({}, form, {
            submit_text: String(btns[0].text).trim(),
            submit_bbox: form.submit_bbox || {
              width: btns[0].bbox.width,
              height: btns[0].bbox.height }
          });
        }
      }
      if (form.submit_text) {
        formTexts[String(form.submit_text).trim()] = true;
      }
      var fieldLines = fields.map(function (f, idx) {
        return 'field ' + (idx + 1) + ': type ' +
          (f.type || f.tag || 'text') + ', label "' +
          (f.label || '') + '", placeholder "' +
          (f.placeholder || '') + '", box ' +
          (f.bbox ? tgtPx(f.bbox.width) + ' x ' +
            tgtPx(f.bbox.height) : 'Not Detected') +
          (f.width_percent
            ? ' (' + f.width_percent + '% of form)' : '') +
          (f.required ? ', required' : '');
      });
      lines.push('- FORM ' + (fi + 1) +
        ' (build as a form, not loose widgets): form ' +
        'box ' + tgtPx(fc.bbox && fc.bbox.width) +
        ' x ' + tgtPx(fc.bbox && fc.bbox.height) +
        (title ? ', form title "' + title + '"' : '') +
        ', ' + fields.length + ' field(s): ' +
        (fieldLines.length ? fieldLines.join('; ')
          : 'field structure Not Detected in capture, ' +
            'check source form before building') +
        '; submit button "' +
        (form.submit_text || 'Not Detected') + '"' +
        (form.submit_bbox
          ? ' box ' + tgtPx(form.submit_bbox.width) +
            ' x ' + tgtPx(form.submit_bbox.height)
          : '') +
        (form.layout
          ? '; layout ' + (form.layout.arrangement || '') +
            ', column gap ' +
            (form.layout.column_gap_px === null ||
             form.layout.column_gap_px === undefined
              ? 'Not Detected'
              : tgtPx(form.layout.column_gap_px)) +
            ', row gap ' +
            (form.layout.row_gap_px === null ||
             form.layout.row_gap_px === undefined
              ? 'Not Detected'
              : tgtPx(form.layout.row_gap_px)) +
            ', surface ' +
            ((form.layout.surface || {}).kind || 'bare')
          : '') +
        '. Route: native Form widget first, fields ' +
        'basic in measured order, then settings fully ' +
        '(field width, label, placeholder, gap, ' +
        'padding, typography, background, per-corner ' +
        'radius, submit size/colour, responsive per ' +
        'device); Custom CSS only at a named ' +
        'limitation. Never build a field as a Button ' +
        'widget and never the form title as a loose ' +
        'paragraph.');
    });
    var images = collect(root, function (c) {
      return isImageComp(c) && c.bbox &&
        c.bbox.width > 0 && c.bbox.height > 0;
    }).sort(function (a, b) {
      return b.bbox.width * b.bbox.height -
        a.bbox.width * a.bbox.height;
    });
    var mainImages = images.filter(function (c) {
      return c.bbox.width >= 120;
    });
    var specImages = (mainImages.length ? mainImages
      : images).slice(0, 6);
    if (!specImages.length && !bgLayers.length) {
      lines.push('- Images: none measured in this ' +
        'section (no img element and no background-' +
        'image layer captured).');
    } else if (!specImages.length && bgLayers.length) {
      lines.push('- Images: no img element measured; ' +
        'the visual is the BACKGROUND IMAGE layer ' +
        'above, build that.');
    }
    specImages.forEach(function (img, i) {
      var st = img.styles || {};
      var media = img.media || {};
      var clip = media.clipping || null;
      var effW = img.bbox.width, effH = img.bbox.height;
      if (clip && clip.clipped && clip.visible_box &&
          clip.visible_box.width &&
          clip.visible_box.height) {
        effW = clip.visible_box.width;
        effH = clip.visible_box.height;
      }
      var tw = tgt(effW), th = tgt(effH);
      var aspect = (effW / effH).toFixed(2);
      var fit = st['object-fit'] || 'cover';
      lines.push('- Image ' + (i + 1) + ' box: ' + tw +
        'px x ' + th + 'px, aspect-ratio ' + aspect +
        ' / 1, object-fit ' + fit +
        (st['object-fit'] ? '' : ' (fit Not Detected, ' +
          'verify against source)') +
        ', object-position ' +
        (st['object-position'] || 'center') +
        ', ' + radiusInstruction(cornerRadius(st, img.bbox)) +
        '. Order: insert the Image widget, place the ' +
        'image first, set this box through the Image ' +
        'settings (width, max-width, height, object-fit, ' +
        'object-position, alignment, margin, padding, ' +
        'background, per-corner radius, responsive per ' +
        'device); only for the remaining named limitation ' +
        '(aspect-ratio lock / max-height) paste into the ' +
        'Image widget Advanced > Custom CSS exactly: ' +
        '`selector img { width: ' +
        'min(' + tw + 'px, 100%); max-width: ' + tw +
        'px; height: auto; max-height: ' + th +
        'px; aspect-ratio: ' + aspect + ' / 1; ' +
        'object-fit: ' + fit + '; object-position: ' +
        (st['object-position'] || 'center') +
        '; border-radius: ' +
        ((cornerRadius(st, img.bbox) || {}).css || '0px 0px 0px 0px') +
        '; display: block; }` This locks the aspect; ' +
        'never stretch taller or wider.');
    });
    var restImages = images.length - specImages.length;
    if (restImages > 0) {
      lines.push('- Plus ' + restImages +
        ' smaller image/icon record(s) in the full ' +
        'detail below, each with its own measured box.');
    }
    var seenText = {};
    /* PF7-051: H1 text often sits in child spans/text
     * editors with empty comp.text; join descendant
     * text so the heading line is not dropped. */
    function textOfComp(c) {
      var parts = [];
      (function collect(node, depth) {
        if (!node || depth > 6) return;
        var t = String(node.text || '')
          .replace(/\s+/g, ' ').trim();
        if (t && parts.indexOf(t) === -1) parts.push(t);
        (node.children || []).forEach(function (k) {
          collect(k, depth + 1);
        });
      })(c, 0);
      return parts.join(' ');
    }
    function firstOf(pred, max) {
      var out = [];
      walk(root, function (c) {
        if (out.length >= max || !pred(c)) return;
        var t = shortText(textOfComp(c), 80);
        if (!t || seenText[t]) return;
        /* PF7-053: form title/field/submit text belongs
         * to the FORM line, never paragraph/button. */
        if (!/^h[1-6]$/.test(c.tag || '') &&
            c.type !== 'heading' && formTexts[t]) return;
        if (c.tag === 'input' || c.tag === 'select' ||
            c.tag === 'textarea') return;
        seenText[t] = true;
        c.__pfText = t;
        out.push(c);
      });
      return out;
    }
    firstOf(function (c) {
      return c.type === 'heading' ||
        /^h[1-6]$/.test(c.tag || '');
    }, 2).forEach(function (h) {
      var st = h.styles || {};
      lines.push('- Heading (' + (h.tag || 'heading') +
        '): "' + (h.__pfText || shortText(h.text, 80)) +
        '", font-size ' +
        styleTgtPx(st['font-size']) + ', weight ' +
        (st['font-weight'] || 'Not Detected') +
        ', colour ' + (st.color || 'Not Detected') +
        ', align ' + (st['text-align'] || 'Not Detected') +
        ', box width ' + tgtPx(h.bbox && h.bbox.width) +
        '. One heading widget; two colours or two lines ' +
        'use a span inside, never two headings.');
    });
    firstOf(function (c) {
      return c.tag === 'p' || c.type === 'paragraph';
    }, 2).forEach(function (p) {
      var st = p.styles || {};
      lines.push('- Paragraph: "' +
        (p.__pfText || shortText(p.text, 80)) +
        '", font-size ' +
        styleTgtPx(st['font-size']) + ', colour ' +
        (st.color || 'Not Detected') + ', align ' +
        (st['text-align'] || 'Not Detected') +
        ', box width ' + tgtPx(p.bbox && p.bbox.width) +
        ', line-height ' +
        (st['line-height'] || 'Not Detected') + '.');
    });
    firstOf(function (c) {
      return c.type === 'button' || c.tag === 'button' ||
        (c.tag === 'a' &&
          /btn|button/.test((c.class_names || [])
            .join(' ').toLowerCase()));
    }, 2).forEach(function (b) {
      var st = b.styles || {};
      lines.push('- Button: "' +
        (b.__pfText || shortText(b.text, 60)) +
        '", box ' + tgtPx(b.bbox && b.bbox.width) + ' x ' +
        tgtPx(b.bbox && b.bbox.height) +
        ', background ' +
        (st['background-color'] || 'Not Detected') +
        ', text colour ' + (st.color || 'Not Detected') +
        ', font-size ' + styleTgtPx(st['font-size']) +
        ', ' + radiusInstruction(cornerRadius(st, b.bbox)) +
        '. Keep this measured size, never stretch full ' +
        'width unless measured full width.');
    });
    var radiusEls = [];
    walk(root, function (c) {
      if (!c || c === root || !c.bbox || radiusEls.length >= 6) return;
      var cr = cornerRadius(c.styles || {}, c.bbox);
      if (!cr || (!cr.asymmetric && !cr.strip)) return;
      var hay = ((c.class_names || []).join(' ') + ' ' +
        (c.type || '')).toLowerCase();
      if (!cr.strip && !/card|badge|pill|chip|tag|label|strip|header|footer|button|btn/.test(hay) &&
          c.type !== 'card') return;
      radiusEls.push('- Radius element (' +
        (c.type || c.tag || 'element') +
        (c.text ? ' \"' + shortText(c.text, 40) + '\"' : '') +
        '): ' + radiusInstruction(cr) + '.');
    });
    radiusEls.forEach(function (l) { lines.push(l); });
    var colours = [];
    walk(root, function (c) {
      var st = c.styles || {};
      ['background-color', 'color'].forEach(function (k) {
        var v = st[k];
        if (v && v !== 'rgba(0, 0, 0, 0)' &&
            v !== 'transparent' &&
            colours.indexOf(v) === -1 &&
            colours.length < 8) colours.push(v);
      });
    });
    lines.push('- Colours measured: ' +
      (colours.length ? colours.join(', ')
        : 'Not Detected') + '.');
    lines.push('**MANDATORY BUILD STEPS (take your time, ' +
      'follow each step in order, tick each step when ' +
      'done, skip none, do not start the next section ' +
      'until every step is ticked). WIDGET ORDER for ' +
      'EVERY widget, no exceptions: (1) insert the native ' +
      'widget first, place content basic; (2) Elementor ' +
      'settings fully, size, margin, padding, gap, ' +
      'alignment, typography, background, per-corner ' +
      'radius, responsive per device, exact measured ' +
      'values; (3) Custom CSS only at a named limitation ' +
      'the settings cannot reach, in that widget or ' +
      'container Advanced > Custom CSS, rewritten from ' +
      'the source, selector-scoped:**');
    lines.push('- [ ] STEP 1: Read the BUILD SPEC above ' +
      'completely before touching Elementor.');
    lines.push('- [ ] STEP 2: Create ONE mother container ' +
      'only, at the exact container width, padding and ' +
      'background in the BUILD SPEC. Set its direction, ' +
      'justify-content, align-items and gap to the ' +
      'measured BUILD SPEC container values before ' +
      'adding children (direction first, then justify ' +
      'and align together; align-self only for a ' +
      'measured single-child override). No wrapper ' +
      'container inside it.');
    lines.push('- [ ] STEP 3: ' +
      (fg.carousel
        ? 'CAROUSEL section: insert the native ' +
          'Carousel / Slides widget FIRST, add slides ' +
          'basic, then use the widget settings fully: ' +
          'slides to show, gap, arrows, dots, size, ' +
          'margin, padding, alignment, background, ' +
          'per-corner radius, responsive per device, exact ' +
          'measured values; only then, for the named ' +
          'limitation the settings cannot reach, Advanced ' +
          '> Custom CSS on that widget for ' +
          'the card min-width ' + fg.carouselCardW +
          'px, gap and peek limitation exactly as the ' +
          'CAROUSEL line states, never a grid of all ' +
          'cards. '
        : '') +
      (fg.accordion
        ? 'ACCORDION section: build the native ' +
          'Accordion/Toggle widget exactly as the ' +
          'ACCORDION line states: insert the widget ' +
          'first with the items basic, then settings fully ' +
          '(item count, title bar, toggle icon, ' +
          'open/closed style, item gap, padding, margin, ' +
          'background, per-corner radius, typography, ' +
          'responsive per device); Custom CSS only at a ' +
          'named limitation. Never grid cards. '
        : '') +
      'If the BUILD SPEC tree says ' +
      'card grid, add the heading directly inside the ' +
      'parent first (no heading container), then ONE ' +
      'Grid container directly inside the parent and ' +
      'the cards inside the grid; set columns per row, ' +
      'gaps and equal aspect in the Grid settings, and ' +
      'the heading to grid space as heading ' +
      'margin-bottom or Grid margin-top. No wrapper ' +
      'before the cards. If the tree says ' +
      'total 3, add exactly TWO child containers ' +
      'directly inside the mother (left and right), set ' +
      'their widths and the column gap to the exact ' +
      'BUILD SPEC values. Total containers = 3, never 4. ' +
      'If total 1, add no child containers.');
    lines.push('- [ ] STEP 4: Insert heading, paragraph ' +
      'and button native widgets FIRST and place the ' +
      'text and label basic, then use the settings fully ' +
      'at the exact measured values in the BUILD SPEC: ' +
      'size, margin, padding, gap, alignment, typography ' +
      '(font size, weight, line height, colour), ' +
      'background, per-corner radius, responsive per ' +
      'device. Custom CSS only where a named limitation ' +
      'stops the settings reaching the design.' +
      (fg.icon
        ? ' Icons same order: insert the Icon / Icon Box ' +
          'widget first, place the icon basic, then ' +
          'settings fully at its ICON spec hard cap ' +
          '(first icon ' + fg.iconCap + '): Icon widget ' +
          'size setting equals the measured px, margin, ' +
          'padding, alignment, container ' +
          'background/shape, per-corner radius, fill/stroke ' +
          'exact, responsive per device; Custom CSS only ' +
          'at a named limitation; never let an icon render ' +
          'huge.'
        : '') +
      (fg.review
        ? ' Build each review card in the REVIEW CARD ' +
          'anatomy order (badge bar, photo aspect, ' +
          'stars/rating, name, date, truncated text).'
        : ''));
    lines.push('- [ ] STEP 5: Images same order: insert ' +
      'the Image widget and place the image FIRST, then ' +
      'set the exact BUILD SPEC box through the Image ' +
      'settings fully: width, max-width, height, ' +
      'object-fit, object-position, alignment, margin, ' +
      'padding, background, per-corner radius, responsive ' +
      'per device. Only when the settings cannot hold the ' +
      'design (named limitation: aspect-ratio lock / ' +
      'max-height) paste the ready CSS exactly as given ' +
      'into that Image widget Advanced > Custom CSS, so ' +
      'width, max-width, max-height and aspect-ratio stay ' +
      'locked.');
    lines.push('- [ ] STEP 6: Build every remaining ' +
      'element in the measured order in the full detail ' +
      'below, exact values, nothing skipped, each one in ' +
      'the same widget order: native widget and content ' +
      'basic first, settings fully (size, margin, ' +
      'padding, gap, alignment, typography, background, ' +
      'per-corner radius, responsive per device), Custom ' +
      'CSS only at its named limitation. For every ' +
      'element run the RADIUS JUSTIFY CHECK against the ' +
      'reference: radius on all four corners, two ' +
      'corners, one corner, or none? Build exactly the ' +
      'measured pattern stated for that element.' +
      (fg.duplicate
        ? ' Duplicate reuse (YouTube craft): finish ' +
          'the first card/item completely, then ' +
          'duplicate it for the rest and change only ' +
          'image and text; paste style only with a ' +
          'background check, CSS IDs are never copied ' +
          'by duplicate and stay unique.'
        : '') +
      (fg.absolute
        ? ' Absolute decorations: relative mother, ' +
          'Advanced Positioning offsets and z-index ' +
          'exactly as the ABSOLUTE lines state.'
        : '') +
      (fg.clipped
        ? ' Set Overflow Hidden on the measured ' +
          'clipped container/card so content clips ' +
          'inside its radius.'
        : '') +
      (fg.carousel
        ? ' Carousel cards keep min-width ' +
          fg.carouselCardW + 'px (flex 0 0 ' +
          fg.carouselCardW + 'px) at every breakpoint ' +
          'unless a per-device value states otherwise; ' +
          'thin squeezed cards are a defect.'
        : '') +
      ' Never ' +
      'apply a top-only pattern by blanket rule when ' +
      'the reference differs; the pattern is a detection ' +
      'result, not an assumption.');
    lines.push('- [ ] STEP 7: Apply hover, animation and ' +
      'responsive values: desktop first, then Tablet ' +
      'device mode, then Mobile device mode. Animation ' +
      'timing per element from its measured CSS: 300ms ' +
      'where the reference uses 300ms, 500ms where it ' +
      'uses 500ms, measured easing as stated, never one ' +
      'blanket duration for everything.' +
      (fg.entrance
        ? ' Entrance animation: Motion Effects with ' +
          'the measured duration and staggered ' +
          'per-element delay from the ENTRANCE line.'
        : '') +
      (fg.hideOn
        ? ' Hide on device: Advanced > Responsive ' +
          'Hide On for the measured element/device ' +
          'only, never delete the element.'
        : '') +
      ' Responsive edits inherit downward: override ' +
      'only what changes at Tablet (1024), then ' +
      'Mobile (767).');
    lines.push('- [ ] STEP 8: Rewrite content for the ' +
      'target brand and search the built section for ' +
      'every REPLACE token; zero matches required.');
    lines.push('- [ ] STEP 9, VERIFY (mandatory final ' +
      'step): compare the built section against every ' +
      'BUILD SPEC value one by one: container, columns, ' +
      'gap, image box and aspect, heading, paragraph, ' +
      'button, colours, ' +
      (fg.carousel
        ? 'carousel card width/min-width/gap/peek/' +
          'visible count/arrows/dots, '
        : '') +
      (fg.review
        ? 'review badge bar/photo aspect/stars/name/' +
          'date/text lines, '
        : '') +
      (fg.icon
        ? 'every icon rendered size against its hard ' +
          'cap (measure the built icon box; larger ' +
          'than the cap means redo), icon container ' +
          'background/shape and fill/stroke, '
        : '') +
      (fg.accordion
        ? 'accordion item count/title bar/toggle ' +
          'icon/open and closed style/content ' +
          'padding/item gap, '
        : '') +
      'and the radius pattern on every ' +
      'element (all four corners, two, one, or none, ' +
      'exactly as measured in the reference). Any ' +
      'mismatch means redo that part until it matches ' +
      'exactly. Only then tick this step; the section ' +
      'is not done before that.');
    lines.push('- Standing rules (stated once here): ' +
      'every widget in the same order, native widget and ' +
      'content basic first, Elementor settings fully ' +
      '(size, margin, padding, gap, alignment, ' +
      'typography, background, per-corner radius, ' +
      'responsive per device), scoped Custom CSS only at ' +
      'a named limitation the settings cannot reach, ' +
      'never the ' +
      'HTML widget, content editable in native fields, ' +
      'exactly one H1 on the page, design copied ' +
      'exactly and content rewritten for the target ' +
      'brand, Not Detected is never invented. ' +
      'Border-radius is always four separate corners ' +
      'TL TR BR BL, never one value all around. ' +
      'Justify each element against the reference: all ' +
      'four corners, two corners, one corner, or none, ' +
      'and build exactly that measured pattern. A ' +
      'card-top label bar measured X X 0 0 stays X X 0 0 ' +
      'and a bottom strip measured 0 0 X X stays 0 0 X X, ' +
      'but those patterns are detection results, never ' +
      'blanket rules applied when the reference differs. ' +
      'Card sections: one parent container, heading ' +
      'inside the same parent first, one Grid container ' +
      'directly inside the parent, cards inside the ' +
      'grid; no heading container, no wrapper before ' +
      'the cards; heading to grid space is heading ' +
      'margin or Grid margin-top. Long card text: bold ' +
      'plain-text See More / Read More at the card ' +
      'corner, click expands that card taller ' +
      'accordion-style. Section-by-section is the ' +
      'primary build structure: each section ' +
      'self-contained with its own BUILD SPEC, ' +
      'container tree and measured values, per-device ' +
      'values inside the section (tablet 1024, mobile ' +
      '767, inactive defaults 880/1200/1366/2400 ' +
      'retained); page layer totals are reference ' +
      'only, never build the homepage as one layer, ' +
      'never flatten sections into one layer.');
    /* PF7-052 Atomic mixer + 30 video techniques +
     * visual working method, per section. */
    var mixer = atomicMixerModule();
    if (mixer) {
      mixer.mixerLines(section, root, currentModel).forEach(
        function (l) { lines.push(l); });
      mixer.techniqueLines(section, root, currentModel).forEach(
        function (l) { lines.push(l); });
      mixer.VISUAL_METHOD.forEach(
        function (l) { lines.push(l); });
    }
    lines.push('');
    return lines;
  }

  /* Container structure (PF7-012, owner guidance 2026-12-12):
   * each section is one mother container; two-side sections
   * (hero and normal image/text) use either one row container
   * with the content separated side by side inside it, or a
   * mother container with two child containers (image side,
   * text side). Prefer the lighter structure: fewer
   * containers when the same design and measured layout can
   * be kept; child containers only when alignment,
   * background, padding or responsive stacking needs them.
   * The chosen structure is stated per section with its
   * reason, direction, alignment, gap and child widths. */
  function significantKids(comp) {
    return ((comp && comp.children) || []).filter(
      function (c) {
        return c && c.bbox && c.bbox.width > 0 &&
          c.bbox.height > 0;
      });
  }

  function columnNeedsChildContainer(col, label, reasons) {
    var st = col.styles || {};
    if ((st['background-color'] &&
        st['background-color'] !== 'rgba(0, 0, 0, 0)' &&
        st['background-color'] !== 'transparent') ||
        (st['background-image'] &&
        st['background-image'] !== 'none')) {
      reasons.push(label + ' has its own measured ' +
        'background, which needs a child container to ' +
        'carry it');
    }
    var pad = ['padding-top', 'padding-right',
      'padding-bottom', 'padding-left'].some(function (k) {
        return st[k] && parseFloat(st[k]) > 0;
      });
    if (pad) {
      reasons.push(label + ' has its own measured padding ' +
        '(top ' + (st['padding-top'] || '0px') + ', right ' +
        (st['padding-right'] || '0px') + ', bottom ' +
        (st['padding-bottom'] || '0px') + ', left ' +
        (st['padding-left'] || '0px') + '), which needs a ' +
        'child container to hold it');
    }
    if (st['border-radius'] &&
        parseFloat(st['border-radius']) > 0) {
      reasons.push(label + ' has a measured border radius ' +
        'of ' + st['border-radius'] + ', which needs a ' +
        'child container to clip to');
    }
    var kids = significantKids(col);
    var stacked = kids.length >= 2 && kids.some(
      function (c) {
        return Math.abs(c.bbox.y - kids[0].bbox.y) > 4;
      });
    if (stacked) {
      reasons.push(label + ' stacks ' + kids.length +
        ' blocks vertically, which needs a child container ' +
        'in column direction so the stack stays together ' +
        'beside the other side');
    }
  }

  function containerStructureLines(mapped) {
    var root = mapped && mapped.section &&
      mapped.section.root;
    if (!root) return [];
    var type = (mapped.section && mapped.section.type) ||
      'section';
    var cand = twoColumnCandidates(root)[0];
    if (!cand) {
      return ['- Container structure (exact tree, total 1 ' +
        'container): ONE mother container for this ' +
        'section, direction column, ' +
        'content stacked inside it in measured order; no ' +
        'child containers and no wrapper container. Add a ' +
        'child container only ' +
        'where a part of the section needs its own ' +
        'background, padding, alignment or responsive ' +
        'stacking that the mother container cannot carry. ' +
        'Fewer containers with the same design is always ' +
        'preferred; never nest containers the measured ' +
        'layout does not need.'];
    }
    var a = cand.a, b = cand.b;
    var contentW = a.bbox.width + cand.gap + b.bbox.width;
    function pct(v) {
      return Math.round(v / contentW * 1000) / 10 + '%';
    }
    var topDiff = Math.abs(a.bbox.y - b.bbox.y);
    var centreDiff = Math.abs(
      (a.bbox.y + a.bbox.height / 2) -
      (b.bbox.y + b.bbox.height / 2));
    var align = topDiff <= 4 ? 'flex-start (tops aligned)'
      : centreDiff <= 4 ? 'center (centres aligned)'
      : 'flex-start with the measured ' + px(topDiff) +
        ' top offset reproduced on the lower side';
    var reasons = [];
    columnNeedsChildContainer(a,
      'Column 1 (' + columnKind(a) + ')', reasons);
    columnNeedsChildContainer(b,
      'Column 2 (' + columnKind(b) + ')', reasons);
    if (topDiff > 4 && centreDiff > 4) {
      reasons.push('the measured top offset of ' +
        px(topDiff) + ' between the sides needs a child ' +
        'container to carry the offset');
    }
    var widths = 'Column 1 (' + columnKind(a) + ') ' +
      px(a.bbox.width) + ' = ' + pct(a.bbox.width) +
      ', Column 2 (' + columnKind(b) + ') ' +
      px(b.bbox.width) + ' = ' + pct(b.bbox.width) +
      ' of the container content width ' + px(contentW) +
      '; gap ' + px(cand.gap) + ' (Measured)';
    var stack = ' On mobile the two sides stack in ' +
      'measured order, Column 1 (' + columnKind(a) +
      ') first, then Column 2 (' + columnKind(b) +
      '), unless the responsive steps for this section ' +
      'state a different mobile order, in which case ' +
      'follow those.';
    var heroNote = type === 'hero'
      ? ' This is the hero section; the same two-side ' +
        'structure rule applies.'
      : '';
    if (!reasons.length) {
      return ['- Container structure (exact tree, total 3 ' +
        'containers): ONE mother container, direction ' +
        'row, align-items ' +
        align + ', with TWO child containers directly ' +
        'inside it (left child = Column 1, right child ' +
        '= Column 2), each direction column. Total = 3 ' +
        'containers, never 4: no extra wrapper container ' +
        'between mother and children. ' + widths + '. ' +
        'Set each child width to its measured percentage ' +
        'and the measured gap on the mother.' +
        stack + heroNote];
    }
    return ['- Container structure (exact tree, total 3 ' +
      'containers): ONE mother container, direction ' +
      'row, align-items ' + align +
      ', with TWO child containers directly inside it, ' +
      'one for ' +
      'each side (Column 1 ' + columnKind(a) +
      ' in the first child container, Column 2 ' +
      columnKind(b) + ' in the second), each child ' +
      'container direction column. ' + widths + '; set ' +
      'each child container width to its measured ' +
      'percentage and the measured gap on the mother ' +
      'container. Child containers are needed here ' +
      'because ' + reasons.join('; ') + '. Total = 3 ' +
      'containers, never 4: no extra wrapper container ' +
      'between mother and children. No further ' +
      'nesting: do not add containers inside the child ' +
      'containers unless a measured background, padding, ' +
      'alignment or responsive stacking need is stated. ' +
      'Fewer containers with the same design is always ' +
      'preferred.' + stack + heroNote];
  }

  /* Visual QA self-check (PF7-010): the design judgement loop.
   * After building each section the builder compares against
   * the measured values with named tolerances and fixes
   * anything outside them before moving on. */
  function visualQaLines(root, rootStyles) {
    var images = [];
    walk(root, function (n) {
      if (isImageComp(n) && n.bbox && n.bbox.height > 0 &&
          images.length < 3) {
        images.push(px(n.bbox.width) + ' x ' +
          px(n.bbox.height) + ' (' +
          (n.bbox.width / n.bbox.height).toFixed(2) + ':1)');
      }
    });
    return [
      '- Visual QA self-check for this section (do this ' +
      'before moving to the next section): compare the ' +
      'built section against the measured values in this ' +
      'record at the same viewport width. Tolerances: ' +
      'image aspect ratio within 2 percent of measured' +
      (images.length ? ' (measured image boxes: ' +
        images.join(', ') + ')' : '') +
      '; column ratio within 2 percent of the measured ' +
      'column percentages; decorative offsets and peeks ' +
      'within 4px; gaps within 4px; font sizes exact; ' +
      'section padding exact; heading and paragraph ' +
      'line counts exactly as measured (a line count ' +
      'mismatch is a FAIL, not close enough: a two-line ' +
      'centred paragraph rebuilt as one wide line means ' +
      'the measure is wrong, fix the width); element ' +
      'order exactly as measured; gradient, badge pill ' +
      'and form arrangement present as measured (top ' +
      (rootStyles['padding-top'] || 'Not Detected') +
      ', bottom ' +
      (rootStyles['padding-bottom'] || 'Not Detected') +
      ', left ' +
      (rootStyles['padding-left'] || 'Not Detected') +
      ', right ' +
      (rootStyles['padding-right'] || 'Not Detected') +
      '). Verify every ready-to-paste Custom CSS block ' +
      'named in this section was actually pasted into ' +
      'the labelled container/widget under Advanced > ' +
      'Custom CSS with its class added; a measured ' +
      'visual missing in the rebuild (gradient, badge ' +
      'pill, form arrangement, offset shape) is a ' +
      'defect. Badge bar QA: an attached card-top badge ' +
      'bar is flush with the card, border-radius: Rpx ' +
      'Rpx 0 0 with R matching the card top radius, and ' +
      'its bottom-left and bottom-right radius are ' +
      'exactly 0; any all-corner radius on it is a ' +
      'defect, and the first check is whether its CSS ' +
      'block was pasted. If anything is outside ' +
      'tolerance, fix it now ' +
      'by returning to the measured value; do not move ' +
      'to the next section with a known mismatch, and ' +
      'never average two wrong values into a close one.'
    ];
  }


  /* PF7-013 hero fidelity (owner comparison 2026-12-12):
   * static gradient glows dropped, badge pill flattened,
   * element order changed, side-by-side form stacked inside
   * an invented white card. Everything below is derived
   * from captured boxes/styles; missing data says Not
   * Detected. Owner correction: the gradient does NOT
   * move unless animation was measured; never invent
   * movement. */
  function gradientLayersOf(image) {
    if (!image || image === 'none') return [];
    var layers = [], depth = 0, current = '';
    String(image).split('').forEach(function (ch) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) {
        layers.push(current.trim()); current = '';
      } else current += ch;
    });
    if (current.trim()) layers.push(current.trim());
    return layers.filter(function (l) {
      return /gradient\(/i.test(l);
    });
  }
  function gradientTypeOf(layer) {
    var m = String(layer).match(
      /(repeating-)?(linear|radial|conic)-gradient/i);
    return m ? (m[1] || '') + m[2].toLowerCase() : 'gradient';
  }
  function animationRecordOf(comp, styles) {
    if (comp && comp.animation && comp.animation.name) {
      return comp.animation;
    }
    var name = styles && styles['animation-name'];
    if (!name || name === 'none') return null;
    return {
      name: name,
      duration: styles['animation-duration'] || null,
      timing_function: styles['animation-timing-function'] ||
        null,
      delay: styles['animation-delay'] || null,
      iteration_count: styles['animation-iteration-count'] ||
        null,
      keyframes: null
    };
  }
  function safeKeyframeDecls(decls) {
    var safe = {
      'background-position': 1, 'background-size': 1,
      'background-color': 1, 'transform': 1, 'opacity': 1,
      'filter': 1, 'color': 1, 'left': 1, 'top': 1,
      'right': 1, 'bottom': 1, 'width': 1, 'height': 1
    };
    return Object.keys(decls || {}).filter(function (k) {
      return safe[k] &&
        !/url\(|expression|javascript:/i.test(decls[k]);
    }).map(function (k) {
      return k + ': ' + decls[k] + ';';
    }).join(' ');
  }
  function heroFidelityLines(mapped) {
    var lines = [];
    var root = mapped && mapped.section && mapped.section.root;
    if (!root) return lines;
    var comps = [];
    walk(root, function (c) { if (c) comps.push(c); });

    /* 1. Element order preservation: measured top-to-bottom
     * order of the section content blocks. Descend through
     * single wrapper children so the real blocks are named. */
    var orderRoot = root;
    while (orderRoot.children &&
        orderRoot.children.length === 1 &&
        orderRoot.children[0].children &&
        orderRoot.children[0].children.length > 1 &&
        !orderRoot.children[0].text) {
      orderRoot = orderRoot.children[0];
    }
    var blocks = (orderRoot.children || []).filter(function (c) {
      return c && c.bbox && c.bbox.width > 0 &&
        c.bbox.height > 0;
    }).slice().sort(function (a, b) {
      return (a.bbox.y - b.bbox.y) || (a.bbox.x - b.bbox.x);
    });
    function deepLabel(c) {
      if (c.text && c.text.trim()) return compLabel(c);
      var found = null;
      walk(c, function (n) {
        if (!found && n !== c && n.text && n.text.trim()) {
          found = n;
        }
      });
      return found ? compLabel(found) : compLabel(c);
    }
    if (blocks.length > 1) {
      lines.push('- Element order (measured top to bottom, ' +
        'build in exactly this order, never reorder): ' +
        blocks.slice(0, 24).map(function (c, i) {
          return (i + 1) + '. ' + deepLabel(c) + ' (' +
            (c.type || c.tag || 'element') + ')';
        }).join(' -> ') +
        (blocks.length > 24
          ? ' -> ... (' + (blocks.length - 24) +
            ' more repeated blocks in measured order, ' +
            'part 08)' : '') +
        '. A small note measured below ' +
        'the button stays below the button; a badge ' +
        'measured above the heading stays above it. ' +
        'Reordering blocks to look tidier is a defect.');
    }

    /* 2. Gradient backgrounds, static unless animation was
     * measured. Root, descendants and pseudo layers. */
    var gradientCount = 0;
    comps.forEach(function (comp) {
      var st = comp.styles || {};
      var sources = [{
        label: comp === root ? 'section container'
          : compLabel(comp),
        image: st['background-image'],
        size: st['background-size'],
        position: st['background-position'],
        repeat: st['background-repeat'],
        color: st['background-color'],
        anim: animationRecordOf(comp, st),
        pseudo: null
      }];
      if (comp.pseudo) {
        ['before', 'after'].forEach(function (which) {
          var entry = comp.pseudo[which];
          if (!entry) return;
          var ps = entry.styles || {};
          sources.push({
            label: compLabel(comp) + ' ::' + which,
            image: entry.background_image ||
              ps['background-image'],
            size: ps['background-size'],
            position: ps['background-position'],
            repeat: ps['background-repeat'],
            color: entry.background_color ||
              ps['background-color'],
            anim: animationRecordOf(null, ps),
            pseudo: which
          });
        });
      }
      sources.forEach(function (src) {
        var layers = gradientLayersOf(src.image);
        if (!layers.length || gradientCount >= 4) return;
        gradientCount++;
        var anim = src.anim;
        lines.push('- Gradient background on ' + src.label +
          ' (background effects are design, never drop ' +
          'them): ' + layers.map(function (layer) {
            return gradientTypeOf(layer) + ' gradient ' +
              layer;
          }).join('; layer ') + '; background-size ' +
          (src.size || 'Not Detected') +
          ', background-position ' +
          (src.position || 'Not Detected') +
          ', background-repeat ' +
          (src.repeat || 'Not Detected') +
          ' (Measured where shown). Colour stops and ' +
          'positions are exactly as measured; do not ' +
          'replace the gradient with a flat colour.');
        if (!anim) {
          lines.push('  - Gradient movement: no animation ' +
            'was measured on this gradient, so it is a ' +
            'STATIC gradient. Reproduce it static; do not ' +
            'add movement, keyframes or a shifting ' +
            'background that the source does not have.');
        } else {
          lines.push('  - Gradient animation (Measured): ' +
            'name ' + anim.name + ', duration ' +
            (anim.duration || 'Not Detected') +
            ', timing ' + (anim.timing_function ||
              'Not Detected') + ', delay ' +
            (anim.delay || 'Not Detected') +
            ', iteration ' + (anim.iteration_count ||
              'Not Detected') + '. Animation CSS is ' +
            'written only because this animation was ' +
            'actually measured.');
        }
        var cls = comp === root && !src.pseudo
          ? null : 'pf-gradient-' + gradientCount;
        var target = cls ? 'selector .' + cls
          : 'selector';
        if (src.pseudo) {
          target = (cls ? 'selector .' + cls : 'selector') +
            '::' + src.pseudo;
        }
        var css = [];
        if (src.color && src.color !== 'rgba(0, 0, 0, 0)' &&
            src.color !== 'transparent') {
          css.push('background-color: ' + src.color + ';');
        }
        css.push('background-image: ' + layers.join(', ') +
          ';');
        if (src.size) {
          css.push('background-size: ' + src.size + ';');
        }
        if (src.position) {
          css.push('background-position: ' + src.position +
            ';');
        }
        if (src.repeat) {
          css.push('background-repeat: ' + src.repeat + ';');
        }
        var kfName = null;
        if (anim) {
          kfName = 'pf-' + String(anim.name).split(',')[0]
            .trim().toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
          css.push('animation: ' + kfName + ' ' +
            (anim.duration || 'Not Detected') + ' ' +
            (anim.timing_function || 'ease') + ' ' +
            (anim.delay && anim.delay !== '0s'
              ? anim.delay + ' ' : '') +
            (anim.iteration_count || '1') + ';');
        }
        lines.push('  - Ready-to-paste Custom CSS block ' +
          '(copy exactly, do not improvise or skip it): ' +
          'where native Elementor background settings ' +
          'cannot express this gradient, paste this ' +
          'scoped Custom CSS into ' +
          (comp === root && !src.pseudo
            ? 'the section container'
            : 'that element') +
          ' under Advanced > Custom CSS' +
          (cls ? ' and add class ' + cls +
            ' to that element' : '') + ':');
        lines.push('```css');
        lines.push(target + ' { ' + css.join(' ') + ' }');
        if (anim && anim.keyframes &&
            anim.keyframes.frames &&
            anim.keyframes.frames.length) {
          lines.push('@keyframes ' + kfName + ' {');
          anim.keyframes.frames.forEach(function (frame) {
            var decls = safeKeyframeDecls(
              frame.declarations);
            if (decls && frame.key) {
              lines.push('  ' + frame.key + ' { ' + decls +
                ' }');
            }
          });
          lines.push('}');
        } else if (anim) {
          lines.push('/* Keyframe body Not Detected in the ' +
            'capture (authored rules not readable); ' +
            'recreate @keyframes ' + kfName +
            ' from the measured animation values above, ' +
            'do not invent extra movement. */');
        }
        lines.push('```');
      });
    });

    /* 3. Badge pill: shape, border, background, padding,
     * icon plus text. Never flatten to plain text. */
    comps.forEach(function (comp) {
      var st = comp.styles || {};
      if (!comp.bbox || comp.bbox.height > 64 ||
          comp.bbox.height < 16 || comp.bbox.width < 60) {
        return;
      }
      var radius = parseFloat(st['border-radius']) || 0;
      var pillRadius = radius >= comp.bbox.height / 2 ||
        /999|50%/.test(st['border-radius'] || '');
      if (!pillRadius) return;
      var text = (comp.text || '').trim();
      var kids = comp.children || [];
      var iconKid = kids.filter(function (k) {
        return k.tag === 'img' || k.tag === 'svg' ||
          k.type === 'image' || k.type === 'icon';
      })[0];
      var textKid = kids.filter(function (k) {
        return k.text && k.text.trim();
      })[0];
      var label = text || (textKid && textKid.text.trim()) ||
        '';
      var hay = ((comp.class_names || []).join(' ') + ' ' +
        (comp.type || '')).toLowerCase();
      if (!label && !/badge|pill|chip|tag/.test(hay)) return;
      if (!label && !iconKid) return;
      var border = [st['border-top-width'],
        st['border-top-style'], st['border-top-color']]
        .filter(Boolean).join(' ');
      lines.push('- Badge pill ' +
        (label ? '"' + shortText(label, 48) + '" ' : '') +
        '(measured pill, never flatten it to plain text): ' +
        px(comp.bbox.width) + ' x ' + px(comp.bbox.height) +
        ', border-radius ' +
        (st['border-radius'] || 'Not Detected') +
        ' (full pill shape), background ' +
        (st['background-color'] || 'Not Detected') +
        ', border ' + (border || 'none measured') +
        ', padding top ' + (st['padding-top'] ||
          'Not Detected') + ', right ' +
        (st['padding-right'] || 'Not Detected') +
        ', bottom ' + (st['padding-bottom'] ||
          'Not Detected') + ', left ' +
        (st['padding-left'] || 'Not Detected') +
        (iconKid ? ', icon/logo inside the pill at ' +
          px(iconKid.bbox && iconKid.bbox.width) + ' x ' +
          px(iconKid.bbox && iconKid.bbox.height) +
          ' beside the text' : ', no icon measured inside') +
        ' (Measured where shown). Build it as a pill: ' +
        'flex row, align-items center, icon and text ' +
        'centred inside the measured pill background and ' +
        'border; a plain text line without the pill shape ' +
        'is a defect.');
      var iconGap = iconKid && textKid && iconKid.bbox &&
        textKid.bbox
        ? Math.max(0, textKid.bbox.x -
            (iconKid.bbox.x + iconKid.bbox.width)) : null;
      lines.push('  - Ready-to-paste Custom CSS block ' +
        '(copy exactly, do not improvise or skip it): ' +
        'paste into the badge pill widget/container ' +
        'under Advanced > Custom CSS and add class ' +
        'pf-badge-pill to that widget/container:');
      lines.push('```css');
      lines.push('selector .pf-badge-pill { display: ' +
        'inline-flex; align-items: center; ' +
        (iconGap !== null ? 'gap: ' +
          Math.round(iconGap) + 'px; ' : '') +
        'min-height: ' + Math.round(comp.bbox.height) +
        'px; padding: ' +
        (st['padding-top'] || '0px') + ' ' +
        (st['padding-right'] || '0px') + ' ' +
        (st['padding-bottom'] || '0px') + ' ' +
        (st['padding-left'] || '0px') +
        '; border-radius: ' +
        ((cornerRadius(st, comp.bbox) || {}).css || (Math.round(comp.bbox.height / 2) + 'px ').repeat(4).trim()) + '; ' +
        (st['background-color']
          ? 'background-color: ' + st['background-color'] +
            '; ' : '') +
        (border ? 'border: ' + border + '; ' : '') +
        'box-sizing: border-box; }');
      if (iconKid && iconKid.bbox) {
        ['img', 'svg'].forEach(function (tag) {
          lines.push('selector .pf-badge-pill ' + tag +
            ' { width: ' +
            Math.round(iconKid.bbox.width) + 'px; height: ' +
            Math.round(iconKid.bbox.height) +
            'px; flex: 0 0 auto; }');
        });
      }
      lines.push('```');
    });

    /* 4. Form layout: side by side vs stacked, field
     * widths and gap, bare on background vs inside card. */
    comps.forEach(function (comp) {
      if (!comp.form || !Array.isArray(comp.form.fields)) {
        return;
      }
      var form = comp.form;
      var layout = form.layout || {};
      var arrangement = layout.arrangement || null;
      if (!arrangement) {
        var ys = form.fields.map(function (f) {
          return f.bbox ? f.bbox.y : null;
        }).filter(function (y) { return y !== null; });
        arrangement = ys.length > 1 &&
          Math.max.apply(null, ys) -
            Math.min.apply(null, ys) < 8
          ? 'side-by-side' : 'Not Detected';
      }
      var surface = layout.surface || null;
      lines.push('- Form layout (measured, build exactly ' +
        'this): fields are ' + arrangement +
        ' on desktop' +
        (layout.column_gap_px !== null &&
          layout.column_gap_px !== undefined
          ? ', column gap ' + layout.column_gap_px + 'px'
          : '') +
        (layout.row_gap_px !== null &&
          layout.row_gap_px !== undefined
          ? ', row gap ' + layout.row_gap_px + 'px' : '') +
        ' (Measured where shown). ' +
        (arrangement === 'side-by-side'
          ? 'Keep the fields side by side in one row at ' +
            'desktop width; never stack side-by-side ' +
            'fields on desktop (stacking is a mobile ' +
            'responsive step only, where measured). '
          : arrangement === 'stacked'
            ? 'Keep the fields stacked in one column as ' +
              'measured. '
            : 'Arrangement Not Detected; match the ' +
              'screenshot reference, do not guess. ') +
        form.fields.map(function (f) {
          return 'Field "' +
            shortText(f.placeholder || f.label || f.name ||
              f.type, 32) + '" width ' +
            (f.bbox ? px(f.bbox.width) + ' x ' +
              px(f.bbox.height) + ', ' : '') +
            (f.width_percent !== undefined
              ? f.width_percent + '% of the form width'
              : 'width Not Detected');
        }).join('; ') + '.');
      if (surface) {
        lines.push('  - Form surface: ' +
          (surface.kind === 'bare'
            ? 'the form sits BARE on the section ' +
              'background (no card background, border or ' +
              'shadow measured on the form). Do not wrap ' +
              'it in a white card or any card the source ' +
              'does not have; fields sit directly on the ' +
              'section background.'
            : 'the form sits inside its own measured card ' +
              'surface: background ' +
              (surface.background_color || 'Not Detected') +
              ', border-radius ' +
              (surface.border_radius || 'Not Detected') +
              ', padding ' +
              (surface.padding || []).join(' / ') +
              '. Reproduce that card, no larger.') +
          ' (Measured).');
      } else {
        lines.push('  - Form surface: Not Detected; do not ' +
          'invent a wrapping card, match the screenshot ' +
          'reference.');
      }
      if (form.submit_text) {
        var sb = form.submit_bbox;
        lines.push('  - Submit button "' +
          shortText(form.submit_text, 40) + '": ' +
          (sb ? 'measured ' + px(sb.width) + ' x ' +
            px(sb.height) + ' (' + sb.width_percent +
            '% of the form width), positioned ' +
            px(sb.x) + ' from the form left edge; keep ' +
            'that measured size and position, never ' +
            'stretch it full width unless measured full ' +
            'width' : 'size Not Detected; keep it at its ' +
            'measured inline size from the element ' +
            'record, never full width by default') + '.');
      }
      var gapPx = layout.column_gap_px !== null &&
        layout.column_gap_px !== undefined
        ? layout.column_gap_px : null;
      var rowGapPx = layout.row_gap_px !== null &&
        layout.row_gap_px !== undefined
        ? layout.row_gap_px : gapPx;
      lines.push('  - Ready-to-paste Custom CSS block ' +
        '(copy exactly, do not improvise or skip it): ' +
        'paste into the form widget/container under ' +
        'Advanced > Custom CSS and add class ' +
        'pf-form-layout to that widget/container. It ' +
        'reproduces the measured arrangement; if the ' +
        'form widget inner markup differs, keep these ' +
        'measured values and adjust only the inner ' +
        'selector:');
      lines.push('```css');
      lines.push('selector .pf-form-layout form ' +
        '{ display: flex; ' +
        'flex-wrap: wrap; ' +
        (arrangement === 'stacked'
          ? 'flex-direction: column; ' : '') +
        (gapPx !== null ? 'column-gap: ' + gapPx + 'px; '
          : '') +
        (rowGapPx !== null ? 'row-gap: ' + rowGapPx +
          'px; ' : '') +
        'justify-content: center; ' +
        (surface && surface.kind === 'bare'
          ? 'background: transparent; border: 0; ' +
            'box-shadow: none; padding: 0; '
          : surface && surface.kind === 'card'
            ? 'background-color: ' +
              (surface.background_color || 'transparent') +
              '; border-radius: ' +
              (surface.border_radius || '0px') +
              '; padding: ' +
              (surface.padding || []).join(' ') + '; '
            : '') +
        'box-sizing: border-box; }');
      form.fields.forEach(function (f, fi) {
        if (f.width_percent === undefined) return;
        lines.push('selector .pf-form-layout form > ' +
          '*:nth-child(' + (fi + 1) + ') { flex: 0 1 ' +
          f.width_percent + '%; max-width: ' +
          f.width_percent + '%; box-sizing: ' +
          'border-box; }');
      });
      if (form.submit_bbox) {
        ['button', 'input'].forEach(function (tag) {
          lines.push('selector .pf-form-layout form ' +
            tag + '[type="submit"] { flex: 0 1 ' +
            form.submit_bbox.width_percent +
            '%; max-width: ' +
            Math.round(form.submit_bbox.width) +
            'px; margin-left: auto; margin-right: ' +
            'auto; }');
        });
      }
      lines.push('```');
    });
    return lines;
  }

  function layoutDisciplineLines(mapped, blueprint) {
    var lines = [];
    var root = mapped && mapped.section && mapped.section.root;
    if (!root) return lines;
    var st = root.styles || {};
    var bbox = root.bbox || {};
    var vp = (blueprint && blueprint.viewport) || {};
    lines.push('- Section side spacing (keep the breathing ' +
      'space, never full-bleed unless stated):');
    lines.push('  - Container max-width: ' +
      (st['max-width'] && st['max-width'] !== 'none'
        ? st['max-width'] + ' (Measured)'
        : 'Not Detected as a CSS max-width; measured section ' +
          'width ' + (px(bbox.width) || 'Not Detected')) +
      '; section padding left ' +
      (st['padding-left'] || 'Not Detected') + ', right ' +
      (st['padding-right'] || 'Not Detected') +
      ' (Measured where shown).');
    var kids = (root.children || []).filter(function (c) {
      return c && c.bbox && c.bbox.width > 0;
    });
    if (kids.length && px(bbox.x)) {
      var minX = Math.min.apply(null, kids.map(function (c) {
        return c.bbox.x;
      }));
      var maxX = Math.max.apply(null, kids.map(function (c) {
        return c.bbox.x + c.bbox.width;
      }));
      lines.push('  - Content inset inside the section: ' +
        px(minX - bbox.x) + ' from the section left edge, ' +
        px((bbox.x + bbox.width) - maxX) +
        ' from the section right edge (Measured from rendered ' +
        'boxes). Content width ' + px(maxX - minX) +
        '. Keep this inset at desktop, tablet and mobile ' +
        '(scaled only where the responsive records say so); ' +
        'do not stretch content to the viewport edges.');
      var leftInset = minX - bbox.x;
      var rightInset = (bbox.x + bbox.width) - maxX;
      if (leftInset > 0 && rightInset > 0 &&
          Math.abs(leftInset - rightInset) <=
            Math.max(8, Math.max(leftInset, rightInset) * 0.1)) {
        lines.push('  - Centred container: left inset ' +
          px(leftInset) + ' equals right inset ' +
          px(rightInset) + ' (Measured), so the content ' +
          'container is centred with equal space on both ' +
          'sides. Centre it the same way (equal left/right ' +
          'margins, margin-left and margin-right auto on ' +
          'the measured max-width container); never leave ' +
          'it left-flush with all the space on one side.');
      }
      if (vp.width && bbox.width) {
        lines.push('  - Section against viewport: section is ' +
          px(bbox.width) + ' wide in a ' + vp.width +
          'px viewport, starting ' + px(bbox.x) +
          ' from the left edge (Measured).');
      }
    } else {
      lines.push('  - Content inset: Not Detected (child boxes ' +
        'were not captured); measure the side space on the ' +
        'source and keep it, do not go full-bleed.');
    }
    /* 1140 content frame (PF7-012 owner addition):
     * Elementor full width work uses the 1140px default
     * content width as the design frame. Measured values
     * are expressed against it; a source captured on a big
     * display must not produce oversized cards/elements. */
    var frameKids = (root.children || []).filter(
      function (c) { return c && c.bbox && c.bbox.width > 0; });
    var srcContentW = null;
    if (frameKids.length) {
      srcContentW = Math.max.apply(null, frameKids.map(
        function (c) { return c.bbox.x + c.bbox.width; })) -
        Math.min.apply(null, frameKids.map(
          function (c) { return c.bbox.x; }));
    } else if (bbox.width) {
      srcContentW = bbox.width;
    }
    if (srcContentW && srcContentW > 0) {
      var ratio = 1140 / srcContentW;
      var frame = { srcContentW: srcContentW, ratio: ratio,
        applies: srcContentW > 1140 * 1.02 };
      lines.push('- Content width frame: target content ' +
        'width 1140px (Elementor default; design every ' +
        'section inside this 1140 frame). Measured source ' +
        'content width ' + px(srcContentW) + ', so the ' +
        'scaling ratio to the 1140 frame is ' +
        ratio.toFixed(3) + ' (1140 / ' +
        Math.round(srcContentW) + '). ' +
        (!frame.applies
          ? 'The source content fits inside the 1140 ' +
            'frame; use the measured values as stated, ' +
            'keeping its insets and centring, never ' +
            'scale measurements up.'
          : 'The scaled TARGET pixel values are computed ' +
            'for you in the table below. Use the target ' +
            'px directly, exactly as stated; never ' +
            'recalculate the ratio yourself, never use ' +
            'the source px on the 1140 frame, and never ' +
            'substitute a default gap, width or padding ' +
            'for a stated target value. Scaled values are ' +
            'labelled target, never presented as measured ' +
            'at 1140.') +
        ' Set Site Settings > Layout Content Width to ' +
        '1140px unless the target declaration states ' +
        'another measured content width.');
      if (frame.applies) {
        /* PF7-018 scaled pixel table: ratio-only wording
         * failed live on a 1352px source content width
         * (image box 746x419, column gap 144px): builder
         * used a default small gap and an oversized image.
         * State every key measurement as source -> target. */
        var rows = [];
        function addRow(label, v) {
          if (typeof v !== 'number' || !isFinite(v) ||
              v === 0) return;
          rows.push('| ' + label + ' | ' +
            Math.round(v) + 'px | ' +
            scaledVal(v, frame) + 'px |');
        }
        addRow('Content width', srcContentW);
        ['padding-top', 'padding-right', 'padding-bottom',
          'padding-left'].forEach(function (k) {
          addRow('Section ' + k, parsePxVal(st[k]));
        });
        twoColumnCandidates(root).slice(0, 2)
          .forEach(function (cand, ci) {
            addRow('Column 1 width (' +
              columnKind(cand.a) + ')', cand.a.bbox.width);
            addRow('Column gap' +
              (cand.gap > 64
                ? ' (LARGE GAP, DO NOT COLLAPSE)' : ''),
              cand.gap);
            addRow('Column 2 width (' +
              columnKind(cand.b) + ')', cand.b.bbox.width);
          });
        var imgCount = 0;
        walk(root, function (n) {
          if (imgCount >= 6 || !isImageComp(n) ||
              !n.bbox) return;
          imgCount++;
          var clip = n.media && n.media.clipping;
          var vb = clip && clip.clipped &&
            clip.visible_box;
          var iw = vb ? vb.width : n.bbox.width;
          var ih = vb ? vb.height : n.bbox.height;
          addRow('Image box width', iw);
          addRow('Image box height', ih);
          var par = null;
          walk(root, function (cand2) {
            if (!par && cand2 && cand2.children &&
                cand2.children.indexOf(n) !== -1) {
              par = cand2;
            }
          });
          if (par) {
            (par.children || []).forEach(function (sib) {
              if (!sib || sib === n || !sib.bbox) return;
              if (sib.text && sib.text.trim()) return;
              var sbg = (sib.styles || {})
                ['background-color'];
              if (!sbg || sbg === 'rgba(0, 0, 0, 0)' ||
                  sbg === 'transparent') return;
              var peekR = sib.bbox.x + sib.bbox.width -
                (n.bbox.x + n.bbox.width);
              var peekB = sib.bbox.y + sib.bbox.height -
                (n.bbox.y + n.bbox.height);
              if (peekR > 0) {
                addRow('Offset shape right peek', peekR);
              }
              if (peekB > 0) {
                addRow('Offset shape bottom peek', peekB);
              }
            });
          }
        });
        var fontSeen = {};
        var fontCount = 0;
        walk(root, function (n) {
          if (fontCount >= 6 || !n || !n.text ||
              !n.text.trim()) return;
          var fs = parsePxVal((n.styles || {})
            ['font-size']);
          if (!fs || fontSeen[fs]) return;
          fontSeen[fs] = true; fontCount++;
          addRow('Font size ' + compLabel(n), fs);
        });
        if (rows.length) {
          lines.push('- Scaled pixel values for this ' +
            'section (source px -> TARGET px on the 1140 ' +
            'frame; build with the TARGET px directly, ' +
            'never recalculate, never substitute ' +
            'defaults):');
          lines.push('  | Measurement | Source px | ' +
            'Target px (1140 frame) |');
          lines.push('  |---|---|---|');
          rows.forEach(function (r) {
            lines.push('  ' + r);
          });
        }
      }
    }
    /* Section vertical padding and exact background
     * (owner order 2026-12-12, PF7-007): rebuilds added huge
     * default padding and substituted a tinted background for
     * measured white / off-white bands. */
    lines.push('- Section vertical padding (exact, no added ' +
      'default spacing): top ' +
      (st['padding-top'] || 'Not Detected') + ', bottom ' +
      (st['padding-bottom'] || 'Not Detected') +
      ' (Measured where shown). Set the container padding ' +
      'to these values and zero any extra widget margins ' +
      'that would grow the section beyond its measured ' +
      'height' + (px(bbox.height)
        ? ' of ' + px(bbox.height) : '') + '.');
    var secBg = [];
    if (st['background-color'] &&
        st['background-color'] !== 'rgba(0, 0, 0, 0)' &&
        st['background-color'] !== 'transparent') {
      secBg.push('background colour ' +
        st['background-color']);
    }
    if (st['background-image'] &&
        st['background-image'] !== 'none') {
      secBg.push('background image/gradient/pattern ' +
        shortText(st['background-image'], 160));
    }
    lines.push('- Section background (exact, no ' +
      'substitution): ' +
      (secBg.length ? secBg.join('; ') + ' (Measured)'
        : 'Not Detected / transparent in the capture; ' +
          'match the source band colour by eye from the ' +
          'screenshot reference, never a theme tint') +
      '. Adjacent sections keep their own measured ' +
      'backgrounds band by band.');

    /* Exact vertical gaps between stacked mapped elements. */
    var els = (mapped.elements || []).filter(function (el) {
      return el.comp && el.comp.bbox && el.comp.bbox.height > 0;
    });
    var gapLines = [];
    for (var i = 0; i + 1 < els.length && gapLines.length < 20;
      i++) {
      var a = els[i].comp, b = els[i + 1].comp;
      if (els[i].depth !== els[i + 1].depth) continue;
      var gap = b.bbox.y - (a.bbox.y + a.bbox.height);
      var overlapX = Math.min(a.bbox.x + a.bbox.width,
        b.bbox.x + b.bbox.width) -
        Math.max(a.bbox.x, b.bbox.x);
      if (gap < -2 || gap > 300 || overlapX <= 0) continue;
      gapLines.push('  - Gap between ' + compLabel(a) +
        ' and ' + compLabel(b) + ': ' + px(Math.max(0, gap)) +
        ' (Measured). Use exactly this gap.');
    }
    if (gapLines.length) {
      lines.push('- Measured vertical gaps (exact, do not ' +
        'replace with large approximate spacing):');
      gapLines.forEach(function (l) { lines.push(l); });
    }

    /* Equal-size card rows / carousels with truncation. */
    var cardLines = [];
    walk(root, function (parent) {
      if (!parent || !Array.isArray(parent.children)) return;
      var cards = parent.children.filter(function (c) {
        return c && c.bbox && c.bbox.width >= 120 &&
          c.bbox.height >= 80;
      });
      if (cards.length < 3) return;
      var widths = cards.map(function (c) { return c.bbox.width; });
      var heights = cards.map(function (c) {
        return c.bbox.height;
      });
      var wMin = Math.min.apply(null, widths);
      var wMax = Math.max.apply(null, widths);
      if (wMax > wMin * 1.25) return;
      var sameRow = cards.every(function (c) {
        return Math.abs(c.bbox.y - cards[0].bbox.y) < 40;
      });
      var typeHint = ((parent.type || '') + ' ' +
        (parent.class_names || []).join(' ') + ' ' +
        cards.map(function (c) {
          return (c.type || '') + ' ' +
            (c.class_names || []).join(' ');
        }).join(' ')).toLowerCase();
      var cardish = /card|review|testimonial|carousel|slide|grid/
        .test(typeHint) || sameRow;
      if (!cardish) return;
      var w = Math.round(widths.reduce(function (x, y) {
        return x + y;
      }, 0) / widths.length);
      var h = Math.round(heights.reduce(function (x, y) {
        return x + y;
      }, 0) / heights.length);
      var texts = [];
      var clamp = null;
      cards.forEach(function (c) {
        walk(c, function (n) {
          if (n && n.text && n.text.trim().length > 40) {
            texts.push(n.text.trim().length);
          }
          var ns = (n && n.styles) || {};
          var lc = ns['-webkit-line-clamp'] || ns['line-clamp'];
          if (lc && lc !== 'none') clamp = lc;
          var tm = n && n.text_metrics;
          if (tm && tm.truncation && tm.truncation.line_clamp) {
            clamp = tm.truncation.line_clamp;
          }
        });
      });
      var varies = texts.length > 1 &&
        Math.max.apply(null, texts) >
          Math.min.apply(null, texts) * 1.4;
      cardLines.push('  - Card row of ' + cards.length +
        ': every card the same size, ' + w + 'px x ' + h +
        'px measured average (widths ' + Math.round(wMin) +
        '-' + Math.round(wMax) + 'px, heights ' +
        Math.round(Math.min.apply(null, heights)) + '-' +
        Math.round(Math.max.apply(null, heights)) +
        'px, Measured), card aspect ratio ' +
        (h ? (w / h).toFixed(2) + ':1' : 'Not Detected') +
        '. Set equal width and equal height on all cards ' +
        '(flex/grid stretch with a fixed card height); no ' +
        'card grows taller than the others, and the row ' +
        'stays balanced at every breakpoint.');
      /* Derived grid gaps from measured positions: the source
       * does not declare Elementor gaps, so compute the pixel
       * gap that reproduces the display. */
      var sorted = cards.slice().sort(function (a, b) {
        return (a.bbox.y - b.bbox.y) || (a.bbox.x - b.bbox.x);
      });
      var colGaps = [], rowGaps = [];
      sorted.forEach(function (c, idx) {
        var next = sorted[idx + 1];
        if (!next) return;
        if (Math.abs(next.bbox.y - c.bbox.y) < 40 &&
            next.bbox.x > c.bbox.x) {
          colGaps.push(next.bbox.x - (c.bbox.x + c.bbox.width));
        }
      });
      sorted.forEach(function (c) {
        var below = sorted.filter(function (o) {
          return o.bbox.y > c.bbox.y + 40 &&
            Math.abs(o.bbox.x - c.bbox.x) < 40;
        }).sort(function (a, b) {
          return a.bbox.y - b.bbox.y;
        })[0];
        if (below) {
          rowGaps.push(below.bbox.y -
            (c.bbox.y + c.bbox.height));
        }
      });
      function median(list) {
        if (!list.length) return null;
        var v = list.slice().sort(function (a, b) {
          return a - b;
        });
        return v[Math.floor(v.length / 2)];
      }
      var colGap = median(colGaps), rowGap = median(rowGaps);
      cardLines.push('  - Grid gaps derived from measured ' +
        'card positions: column gap ' +
        (colGap === null ? 'Not Detected (single column)'
          : px(colGap) + ' (Measured)') + ', row gap ' +
        (rowGap === null
          ? 'Not Detected (single row measured); use the ' +
            'column gap value for rows unless the responsive ' +
            'records say otherwise'
          : px(rowGap) + ' (Measured)') +
        '. Set these as the Elementor container column/row ' +
        'gap values; the source does not declare Elementor ' +
        'gaps, these pixel values reproduce its display.');
      /* First card pixel accounting as the pattern for all. */
      var card = sorted[0];
      var cst = card.styles || {};
      var cardKids = (card.children || []).filter(
        function (c) { return c && c.bbox; });
      var pad = sideValues(cst, 'padding');
      if (!pad && cardKids.length) {
        var kx = Math.min.apply(null, cardKids.map(
          function (c) { return c.bbox.x; }));
        var ky = Math.min.apply(null, cardKids.map(
          function (c) { return c.bbox.y; }));
        var kx2 = Math.max.apply(null, cardKids.map(
          function (c) { return c.bbox.x + c.bbox.width; }));
        var ky2 = Math.max.apply(null, cardKids.map(
          function (c) { return c.bbox.y + c.bbox.height; }));
        pad = px(ky - card.bbox.y) + ' / ' +
          px((card.bbox.x + card.bbox.width) - kx2) + ' / ' +
          px((card.bbox.y + card.bbox.height) - ky2) + ' / ' +
          px(kx - card.bbox.x) + ' (derived from content inset)';
      }
      var border = [cst['border-top-width'] ||
        cst['border-width'], cst['border-top-style'] ||
        cst['border-style'], cst['border-top-color'] ||
        cst['border-color']].filter(Boolean).join(' ');
      var corners = ['border-top-left-radius',
        'border-top-right-radius', 'border-bottom-right-radius',
        'border-bottom-left-radius'].map(function (k) {
          return cst[k] || cst['border-radius'] || null;
        });
      var borderSides = ['top', 'right', 'bottom', 'left']
        .map(function (s) {
          var v = [cst['border-' + s + '-width'],
            cst['border-' + s + '-style'],
            cst['border-' + s + '-color']]
            .filter(Boolean).join(' ');
          return s + ' ' + (v || 'Not Detected');
        }).join('; ');
      cardLines.push('  - Card pixel accounting (same for ' +
        'every card): total ' + px(card.bbox.width) + ' x ' +
        px(card.bbox.height) + '; inner padding (top / right ' +
        '/ bottom / left) ' + (pad || 'Not Detected') +
        '; border ' + (border || 'none measured / Not ' +
        'Detected') + '; border per side: ' + borderSides +
        '; border radius ' +
        (cst['border-radius'] || 'Not Detected') +
        ', per corner (top-left / top-right / bottom-right ' +
        '/ bottom-left) ' +
        corners.map(function (c) {
          return c || 'Not Detected';
        }).join(' / ') + '; box shadow ' +
        (cst['box-shadow'] || 'none measured / Not Detected') +
        '; background ' +
        (cst['background-color'] || 'Not Detected') +
        ' (Measured where shown).');
      cardLines.push('  - Card size against the 1140 ' +
        'frame: card width ' + px(card.bbox.width) +
        ' is ' + Math.round(card.bbox.width / 1140 * 1000) /
          10 + '% of the 1140px content frame (Measured ' +
        'card, frame judgement). Cards keep a sensible ' +
        'size inside the 1140 frame: as a sanity range a ' +
        '3-column row sits near 360px per card and a ' +
        '4-column row near 270px per card after gaps; a ' +
        'card far outside its row share is oversized from ' +
        'the capture display and is scaled by the section ' +
        'frame ratio, proportions kept. Every card in the ' +
        'row stays the same width and height.');
      /* Internal element map: every direct child with its
       * position inside the card, size, and gap to the next. */
      var sortedKids = cardKids.slice().sort(function (a, b) {
        return (a.bbox.y - b.bbox.y) || (a.bbox.x - b.bbox.x);
      });
      sortedKids.slice(0, 10).forEach(function (kid, ki) {
        var next = sortedKids[ki + 1];
        var gapBelow = next
          ? next.bbox.y - (kid.bbox.y + kid.bbox.height)
          : null;
        cardLines.push('  - Card element map: ' +
          compLabel(kid) + ' at ' +
          px(kid.bbox.x - card.bbox.x) + ' left, ' +
          px(kid.bbox.y - card.bbox.y) + ' top inside the ' +
          'card, size ' + px(kid.bbox.width) + ' x ' +
          px(kid.bbox.height) + ', radius ' +
          ((kid.styles || {})['border-radius'] ||
            'Not Detected') +
          (gapBelow !== null && gapBelow >= -2
            ? ', gap to next element below ' +
              px(Math.max(0, gapBelow)) : '') +
          ' (Measured).');
      });
      var imgKid = cardKids.filter(isImageComp)[0];
      var textKid = cardKids.filter(function (c) {
        return c.text && c.text.trim();
      }).sort(function (a, b) {
        return b.text.trim().length - a.text.trim().length;
      })[0];
      if (imgKid) {
        cardLines.push('  - Image inside card: ' +
          px(imgKid.bbox.width) + ' x ' +
          px(imgKid.bbox.height) + ', space around it: ' +
          px(imgKid.bbox.x - card.bbox.x) + ' left, ' +
          px(imgKid.bbox.y - card.bbox.y) + ' top, ' +
          px((card.bbox.x + card.bbox.width) -
            (imgKid.bbox.x + imgKid.bbox.width)) + ' right, ' +
          px((card.bbox.y + card.bbox.height) -
            (imgKid.bbox.y + imgKid.bbox.height)) +
          ' bottom (Measured).');
      }
      if (textKid) {
        var ttm = textKid.text_metrics;
        var tLines = ttm && ttm.line_count;
        var tlh = (textKid.styles || {})['line-height'];
        if (!tLines && tlh && /px$/.test(tlh)) {
          tLines = Math.max(1, Math.round(
            textKid.bbox.height / parseFloat(tlh)));
        }
        cardLines.push('  - Text inside card: block ' +
          px(textKid.bbox.width) + ' x ' +
          px(textKid.bbox.height) + ', ' +
          (tLines ? tLines + ' line(s)'
            : 'line count Not Detected') + ', space beside ' +
          'text ' + px(textKid.bbox.x - card.bbox.x) +
          ' left and ' +
          px((card.bbox.x + card.bbox.width) -
            (textKid.bbox.x + textKid.bbox.width)) +
          ' right, ' + px(textKid.bbox.y - card.bbox.y) +
          ' above, ' +
          px((card.bbox.y + card.bbox.height) -
            (textKid.bbox.y + textKid.bbox.height)) +
          ' below (Measured).');
        if (imgKid) {
          var imgTextGap = textKid.bbox.y -
            (imgKid.bbox.y + imgKid.bbox.height);
          if (imgTextGap >= -2) {
            cardLines.push('  - Gap between card image and ' +
              'card text: ' + px(Math.max(0, imgTextGap)) +
              ' (Measured). Use exactly this gap.');
          }
        }
      }
      var readMore = null;
      cards.forEach(function (c) {
        walk(c, function (n) {
          if (!readMore && n && n.text &&
              /read\s*more|show\s*more|see\s*more/i
                .test(n.text.trim()) &&
              n.text.trim().length < 40) {
            readMore = n.text.trim();
          }
        });
      });
      if (varies || clamp || readMore) {
        cardLines.push('  - Long card text: text length ' +
          'varies between cards (Measured), so truncate ' +
          'with ellipsis using line-clamp at ' +
          (clamp ? clamp + ' lines (Measured)'
            : 'the line count that fits the measured card ' +
              'height (line-clamp itself Not Detected in ' +
              'the source)') +
          ' and add a Read More toggle' +
          (readMore ? ' (detected in the source as "' +
            readMore + '", Measured)'
            : ' (not detected in the capture; added so ' +
              'long text stays reachable)') +
          ': pressing Read More expands that card taller ' +
          'to show the full story readable inside the ' +
          'card, pressing again collapses it back to the ' +
          'measured size. Cards keep their measured size ' +
          'and aspect ratio when collapsed; never make ' +
          'all cards tall for the longest text, and never ' +
          'rely on hover alone. Build with an Elementor ' +
          'toggle/accordion pattern for the full text, or ' +
          'scoped Custom CSS with a checkbox toggle where ' +
          'native widgets lack a read-more control; no ' +
          'custom JavaScript is assumed. The toggle is ' +
          'plain text only, no button background, no pill, ' +
          'no border, no shadow: just the ' +
          (readMore || 'Read More') + ' text on the card ' +
          'background, clicking the text expands the card; ' +
          'text link colour and weight measured where ' +
          'captured, otherwise accent colour semibold, ' +
          'cursor pointer, background transparent.');
      }
      /* Review/testimonial card anatomy, measured from the
       * first card: badge bar attachment, photo, name/rating,
       * date, stars/source. Only when the pattern is present. */
      var descendants = [];
      walk(card, function (n) {
        if (n && n !== card && n.bbox) descendants.push(n);
      });
      var badge = descendants.filter(function (n) {
        return n.bbox.width >= card.bbox.width * 0.6 &&
          n.bbox.height <= 64 &&
          n.bbox.y - card.bbox.y <= 40 &&
          ((n.styles || {})['background-color'] &&
            (n.styles || {})['background-color'] !==
              'rgba(0, 0, 0, 0)' &&
            (n.styles || {})['background-color'] !==
              'transparent');
      }).sort(function (a, b) {
        return a.bbox.y - b.bbox.y;
      })[0];
      var rating = descendants.filter(function (n) {
        return n.text && /^\s*\d(\.\d)?\s*$/.test(n.text) &&
          n.bbox.width <= 120;
      })[0];
      var starRow = descendants.filter(function (n) {
        return (n.text && /[★☆]/.test(n.text)) ||
          /star|rating/.test(((n.class_names || [])
            .join(' ')).toLowerCase());
      })[0];
      var reviewish = /review|testimonial/.test(typeHint) ||
        badge || rating;
      if (reviewish) {
        if (badge) {
          var insetL = badge.bbox.x - card.bbox.x;
          var insetT = badge.bbox.y - card.bbox.y;
          var insetR = (card.bbox.x + card.bbox.width) -
            (badge.bbox.x + badge.bbox.width);
          var attached = insetL <= 2 && insetR <= 2 &&
            insetT <= 2;
          cardLines.push('  - Review card badge bar (REQUIRED element, ' +
            'captured in the source, never omit it): ' +
            px(badge.bbox.width) + ' x ' +
            px(badge.bbox.height) + ', background ' +
            ((badge.styles || {})['background-color'] ||
              'Not Detected') + ', radius ' +
            ((badge.styles || {})['border-radius'] ||
              'Not Detected') + ' (Measured). Attachment: ' +
            (attached
              ? 'full-bleed bar attached flush to the card ' +
                'top edge, spanning the full card width with ' +
                'no side or top gaps; radius ONLY on the top ' +
                'two corners, bottom corners 0: ' +
                'border-radius: ' +
                (radiusToken((card.styles || {})[
                  'border-radius']) ||
                  radiusToken((badge.styles || {})[
                    'border-radius']) || 'Rpx') + ' ' +
                (radiusToken((card.styles || {})[
                  'border-radius']) ||
                  radiusToken((badge.styles || {})[
                    'border-radius']) || 'Rpx') +
                ' 0 0, where R is the measured card top ' +
                'radius. Never an all-corner radius on an ' +
                'attached badge bar. Build it ' +
                'that way; do not make it a detached rounded ' +
                'pill inside the card. This badge bar is a ' +
                'required element of the card, not optional ' +
                'decoration: a rebuild without it is wrong.'
              : 'inset badge, ' + px(insetL) + ' from the ' +
                'left, ' + px(insetR) + ' from the right, ' +
                px(insetT) + ' from the top (Measured); ' +
                'keep exactly that inset.'));
        } else {
          cardLines.push('  - Review card badge bar (REQUIRED element, ' +
            'captured in the source, never omit it): ' +
            'Not Detected in the capture; if the source ' +
            'shows one, match its attachment (full-bleed ' +
            'top bar versus inset pill) from the source, ' +
            'do not guess.');
        }
        if (imgKid && imgKid.bbox.height) {
          cardLines.push('  - Review card photo aspect ' +
            'ratio ' + (imgKid.bbox.width /
              imgKid.bbox.height).toFixed(2) + ':1 ' +
            '(Measured) is a hard constraint; a wider, ' +
            'shorter photo stays wide and short, never ' +
            'taller, so the card height does not grow.');
        }
        cardLines.push('  - Review card anatomy order: ' +
          'badge bar, photo with side padding and rounded ' +
          'corners, name row' +
          (rating ? ' with rating pill "' +
            rating.text.trim() + '" on the right (Measured)'
            : ' with rating pill on the right (rating value ' +
              'Not Detected)') +
          ', muted date line, review text truncated with ' +
          'ellipsis, star row' +
          (starRow ? ' (Measured)' : ' (Not Detected)') +
          ' with source logo at the bottom.');
        if (rating) {
          var rst = rating.styles || {};
          var pillParent = descendants.filter(function (n) {
            return n !== rating && n.bbox &&
              n.bbox.x <= rating.bbox.x + 2 &&
              n.bbox.y <= rating.bbox.y + 2 &&
              n.bbox.x + n.bbox.width >=
                rating.bbox.x + rating.bbox.width - 2 &&
              n.bbox.y + n.bbox.height >=
                rating.bbox.y + rating.bbox.height - 2 &&
              n.bbox.width <= 160 && n.bbox.height <= 64 &&
              ((n.styles || {})['background-color'] &&
                (n.styles || {})['background-color'] !==
                  'rgba(0, 0, 0, 0)' &&
                (n.styles || {})['background-color'] !==
                  'transparent');
          }).sort(function (a, b) {
            return (a.bbox.width * a.bbox.height) -
              (b.bbox.width * b.bbox.height);
          })[0];
          var pill = pillParent || rating;
          var pst = pill.styles || {};
          cardLines.push('  - Rating pill alignment (exact): ' +
            'pill box ' + px(pill.bbox.width) + ' x ' +
            px(pill.bbox.height) + ', padding ' +
            (sideValues(pst, 'padding') || 'Not Detected') +
            ', line-height ' +
            (rst['line-height'] || pst['line-height'] ||
              'Not Detected') + ', font-size ' +
            (rst['font-size'] || 'Not Detected') +
            ', vertical-align ' +
            (rst['vertical-align'] || 'Not Detected') +
            ', border radius ' +
            (pst['border-radius'] || 'Not Detected') +
            ', background ' +
            (pst['background-color'] || 'Not Detected') +
            ' (Measured where shown). The score text and ' +
            'star icon must sit optically centred inside ' +
            'the pill background: build the pill as a flex ' +
            'row with align-items: center, justify-content: ' +
            'center, the measured height and measured ' +
            'padding, and line-height equal to the text ' +
            'size so the text never sits high while the ' +
            'rounded background sits low. If native widget ' +
            'settings misalign text and background, close ' +
            'it with scoped Custom CSS on the pill widget ' +
            '(Advanced > Custom CSS): selector { display: ' +
            'inline-flex; align-items: center; ' +
            'justify-content: center; min-height: ' +
            Math.round(pill.bbox.height) + 'px; line-height: ' +
            '1; } and zero the inner text/icon margins.');
        }
        /* Tight internal spacing: name, date, comment. */
        var dateEl = descendants.filter(function (n) {
          return n.text &&
            /(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}/i
              .test(n.text.trim()) &&
            n.text.trim().length < 40;
        })[0];
        var nameEl = descendants.filter(function (n) {
          return n.text && n.text.trim() &&
            n.text.trim().length >= 3 &&
            n.text.trim().length <= 40 && n !== rating &&
            n !== dateEl && !/verified|review/i.test(n.text) &&
            n.bbox.height <= 40;
        }).sort(function (a, b) {
          return a.bbox.y - b.bbox.y;
        })[0];
        var commentEl = textKid;
        function tightGap(a, b, label) {
          if (!a || !b) return;
          var g = b.bbox.y - (a.bbox.y + a.bbox.height);
          if (g < -2) return;
          cardLines.push('  - Tight card spacing: ' + label +
            ' gap ' + px(Math.max(0, g)) + ' (Measured). ' +
            'Use exactly this gap; zero default widget ' +
            'margins inside the card so no extra space ' +
            'opens between name, date and comment.');
        }
        tightGap(nameEl, dateEl, 'name to date');
        tightGap(dateEl, commentEl, 'date to comment');
        if (!dateEl || !nameEl) {
          cardLines.push('  - Tight card spacing: name/date ' +
            'elements Not Detected as separate records; ' +
            'keep the measured internal gaps from the card ' +
            'element map exactly and zero default margins ' +
            'inside the card.');
        }
        if (vp.width) {
          var pct = Math.round(card.bbox.width / vp.width *
            100);
          var peek = vp.width - (sorted[0].bbox.x +
            sorted[0].bbox.width);
          var nextCard = sorted.filter(function (c) {
            return Math.abs(c.bbox.y - sorted[0].bbox.y) < 40 &&
              c.bbox.x > sorted[0].bbox.x;
          })[0];
          var peekPx = nextCard
            ? Math.max(0, vp.width - nextCard.bbox.x) : null;
          cardLines.push('  - Card width against viewport: ' +
            px(card.bbox.width) + ' in a ' + vp.width +
            'px viewport (' + pct + '% of viewport width, ' +
            'Measured)' +
            (peekPx !== null && peekPx > 0 &&
              nextCard.bbox.x + nextCard.bbox.width >
                vp.width
              ? '; the next card peeks in ' + px(peekPx) +
                ' at the right edge (Measured). Keep that ' +
                'peek; do not widen cards to full viewport ' +
                'width.'
              : '; carousel peek Not Detected at this ' +
                'width, check the responsive records for ' +
                'mobile peek before widening cards.'));
        }
        /* Gap Custom CSS where native controls cannot
         * express the measured card design. Selector-scoped,
         * measured values only. */
        var cardRadius = cst['border-radius'] || null;
        var css = [];
        css.push('selector { height: 100%; display: flex; ' +
          'flex-direction: column; overflow: hidden;' +
          (((cornerRadius(cst, card.bbox) || {}).css) ? ' border-radius: ' + cornerRadius(cst, card.bbox).css + ';'
            : '') + ' }');
        if (badge) {
          var bInsetL = badge.bbox.x - card.bbox.x;
          var bInsetR = (card.bbox.x + card.bbox.width) -
            (badge.bbox.x + badge.bbox.width);
          var bInsetT = badge.bbox.y - card.bbox.y;
          if (bInsetL <= 2 && bInsetR <= 2 && bInsetT <= 2) {
            css.push('selector .pf-card-badge { margin: 0; ' +
              'width: 100%; min-height: ' +
              Math.round(badge.bbox.height) + 'px;' +
              (radiusToken(cardRadius)
                ? ' border-radius: ' +
                  radiusToken(cardRadius) + ' ' +
                  radiusToken(cardRadius) + ' 0 0;' : '') +
              (((badge.styles || {})['background-color'])
                ? ' background: ' +
                  badge.styles['background-color'] + ';' : '') +
              ' }');
          }
        }
        if (clamp) {
          css.push('selector .pf-card-text { display: ' +
            '-webkit-box; -webkit-line-clamp: ' + clamp +
            '; -webkit-box-orient: vertical; overflow: ' +
            'hidden; }');
          css.push('selector .pf-read-more-toggle:checked ' +
            '~ .pf-card-text { -webkit-line-clamp: unset; ' +
            'overflow: visible; }');
          css.push('selector .pf-read-more-toggle { ' +
            'position: absolute; opacity: 0; ' +
            'pointer-events: none; }');
        }
        cardLines.push('  - Card gap Custom CSS (paste ' +
          'into the card container under Advanced > Custom ' +
          'CSS; add class pf-card-badge to the badge bar ' +
          'widget and pf-card-text to the review text ' +
          'widget; native settings first, this CSS only ' +
          'closes the gaps native controls cannot express: ' +
          'full-bleed badge with the measured corner ' +
          'pattern justified against the reference ' +
          '(top-only only when measured top-only), ' +
          'equal-height cards, line-clamp with a Read More ' +
          'checkbox toggle that expands the card to the ' +
          'full text and collapses it back; put a hidden ' +
          'checkbox with class pf-read-more-toggle and a ' +
          'Read More label before the text widget, or use ' +
          'an Elementor toggle/accordion pattern instead):');
        css.forEach(function (rule) {
          cardLines.push('    ' + rule);
        });
      }
    });
    if (cardLines.length) {
      lines.push('- Cards / carousel discipline:');
      cardLines.slice(0, 40).forEach(function (l) {
        lines.push(l);
      });
    }
    containerStructureLines(mapped).forEach(function (l) {
      lines.push(l);
    });
    twoColumnLines(root, st).forEach(function (l) {
      lines.push(l);
    });
    multiColumnGapLines(root).forEach(function (l) {
      lines.push(l);
    });
    carouselBehaviourLines(blueprint,
      mapped.section && mapped.section.id).forEach(
      function (l) { lines.push(l); });
    heroFidelityLines(mapped).forEach(function (l) {
      lines.push(l);
    });
    visualQaLines(root, st).forEach(function (l) {
      lines.push(l);
    });
    return lines;
  }

  function containerBlock(mapped, headingLabel, blueprint, pack) {
    var lines = [];
    var rootComp = mapped.section.root || {};
    lines.push(headingLabel);
    lines.push('- Container: Flexbox Container (Layout > Container), added as a top level container.');
    lines.push(knowledgeSourceLine({
      kind: 'container', widgetKey: 'container',
      decision: mapped.container.decision || {},
      confidence: mapped.container.decision &&
        mapped.container.decision.confidence
    }, pack));
    nativeGroups(lines, mapped.container.native);
    layoutDisciplineLines(mapped, blueprint).forEach(
      function (l) { lines.push(l); });
    var table = deviceTable(rootComp, blueprint, mapped.section);
    if (table.length) {
      lines.push('- Per device values for this container:');
      table.forEach(function (l) { lines.push(l); });
    }
    mapped.container.gaps.forEach(function (g) {
      var cAvail = (mapped.container.decision &&
        mapped.container.decision.target_availability) || {};
      var cTranslation = (mapped.container.css_translations || [])
        .filter(function (r) {
          return r.id === g.translation_id;
        })[0];
      gapBlockLines(g, cAvail, 'container', cTranslation)
        .forEach(function (l) { lines.push(l); });
    });
    mapped.container.notes.forEach(function (n) { lines.push('- Note: ' + n); });
    if (blueprint) {
      sectionResponsiveLines(blueprint, mapped.section,
        blueprint && blueprint.elementor_environment)
        .forEach(function (l) { lines.push(l); });
    }
    lines.push('');
    return lines;
  }

  function elementSignature(el) {
    var c = el.comp || {};
    var st = c.styles || {};
    var bb = c.bbox || {};
    return [el.kind, el.widgetKey || el.title, c.tag,
      Math.round(bb.width || 0), Math.round(bb.height || 0),
      st['font-size'] || '', st['font-weight'] || '',
      st.color || '', st['background-color'] || '',
      st['border-radius'] || '',
      (c.children || []).length].join('|');
  }
  function sectionElements(mapped, prefix, pack) {
    var lines = [];
    var byId = {};
    if (mapped.section && mapped.section.root) {
      walk(mapped.section.root, function (c) {
        if (c && c.id) byId[c.id] = c;
      });
    }
    mapped.elements.forEach(function (el) {
      if (el.comp && el.comp.id) byId[el.comp.id] = el.comp;
    });
    var frame = frameScaleOf(mapped.section &&
      mapped.section.root);
    /* PF7-021 prompt size: repeated cards/slides described
     * once in full; repeats are compact lines with their
     * own text variation. Signature ignores text and
     * position, keeps kind, widget, rounded size and key
     * styles, so only true repeats collapse. */
    var seenSig = {};
    var repeatCounts = {};
    mapped.elements.forEach(function (el) {
      var sig = elementSignature(el);
      repeatCounts[sig] = (repeatCounts[sig] || 0) + 1;
    });
    mapped.elements.forEach(function (el, i) {
      var sig = elementSignature(el);
      if (repeatCounts[sig] >= 3 && seenSig[sig]) {
        var rlabel = shortText(el.comp.text, 50);
        if (rlabel && seenSig[sig].texts.length < 24) {
          seenSig[sig].texts.push(rlabel);
        }
        seenSig[sig].count++;
        if (seenSig[sig].count === repeatCounts[sig] + 1) {
          lines.push('- Repeats of Element ' +
            seenSig[sig].label + ' (' + el.title + '): ' +
            (repeatCounts[sig] - 1) +
            ' more, identical settings and box; text ' +
            'variations: ' +
            (seenSig[sig].texts.length
              ? seenSig[sig].texts.map(function (t) {
                  return '"' + t + '"';
                }).join('; ')
              : 'none') +
            (repeatCounts[sig] - 1 >
              seenSig[sig].texts.length
              ? '; plus ' + (repeatCounts[sig] - 1 -
                  seenSig[sig].texts.length) +
                ' more variations in the capture'
              : '') + '.');
          lines.push('');
        }
        return;
      }
      if (!seenSig[sig]) {
        seenSig[sig] = { label: prefix + '.' + (i + 1),
          count: 2, texts: [] };
        if (repeatCounts[sig] >= 3) {
          lines.push('- Repeated pattern: this element ' +
            'shape repeats ' + repeatCounts[sig] +
            ' times in this section (duplicate slides/' +
            'cards included). Build the pattern once as ' +
            'described below, then repeat it; repeats ' +
            'below are compact text-variation lines only.');
        }
      }
      elementBlock(el, prefix + '.' + (i + 1), pack, byId, frame).forEach(function (l) { lines.push(l); });
      lines.push('');
    });
    return lines;
  }

  /* ---------------------------------------------------------------- */
  /* Header and footer                                                 */
  /* ---------------------------------------------------------------- */
  function findIcons(headerRoot) {
    var hints = [];
    walk(headerRoot, function (c) {
      var hay = ((c.class_names || []).join(' ') + ' ' + (c.text || '')).toLowerCase();
      ['search', 'cart', 'basket', 'account', 'user', 'login', 'wishlist'].forEach(function (word) {
        if (hay.indexOf(word) !== -1 && hints.indexOf(word) === -1) hints.push(word);
      });
    });
    return hints;
  }

  function headerBlock(mapped, partNo, blueprint, pack, opts) {
    var header = mapped.section;
    var rootComp = header.root || {};
    var s = rootComp.styles || {};
    var lines = [];
    if (!(opts && opts.standalone)) {
      lines.push('## Part ' + partNo + ': Header (separate build)');
      lines.push('');
      lines.push('<details>');
      lines.push('<summary>HEADER: separate build instructions, open to view</summary>');
      lines.push('');
    }
    lines.push('Build the header once as a Theme Builder template: WordPress dashboard, Templates, Theme Builder, Header, Add New. Set the display condition to Entire Site. Do not build it as a normal page section. ' + themeBuilderFlag(blueprint));
    lines.push('');
    hierarchyLines(mapped).forEach(function (l) { lines.push(l); });
    containerBlock(mapped, '**Header structure**', blueprint, pack).forEach(function (l) { lines.push(l); });

    if (s.position === 'fixed' || s.position === 'sticky') {
      lines.push('- Sticky behaviour: the source header uses position: ' + s.position + '. In Elementor, select the header container, open Advanced, Motion Effects, and set Sticky: Top. Set the sticky background color to ' + (s['background-color'] || 'the captured header background') + ' so content scrolling under it stays hidden.');
    } else {
      lines.push('- Sticky behaviour: the source header is not sticky (position: ' + (s.position || 'static') + '). Leave Sticky off in Motion Effects.');
    }
    lines.push('');

    /* Group M structure record: logo, nav levels, toggle, CTAs. */
    var hStructure = header.structure;
    if (hStructure) {
      if (hStructure.logo) {
        var logo = hStructure.logo;
        lines.push('- Logo (' + logo.kind + '): ' +
          (logo.kind === 'text' ? '"' + (logo.text || '') + '" as a Heading or Site Title text, never as an image'
            : (logo.alt || logo.accessible_name || 'captured logo media') +
              ', rendered ' + (logo.rendered ? logo.rendered.width + 'x' + logo.rendered.height + ' px' : 'size in element list')) +
          (logo.link_href ? ', linked to ' + logo.link_href : '') +
          ', positioned ' + (logo.position && logo.position.relative || 'in flow') + '.');
      }
      (hStructure.navigation && hStructure.navigation.navs || [])
        .forEach(function (nav) {
          lines.push('- Navigation: ' + nav.item_count +
            ' top level items, ' + nav.max_level + ' level(s)' +
            (nav.has_mega_menu ? ', with a mega menu panel'
              : nav.has_dropdown ? ', with dropdown submenus' : '') + '.');
        });
      if (hStructure.mobile_toggle) {
        lines.push('- Mobile menu toggle present in the source; match its position and icon at tablet and mobile widths.');
      }
      autoMenuLines(blueprint).forEach(function (l) {
        lines.push(l);
      });
      (hStructure.ctas || []).forEach(function (cta) {
        lines.push('- Header call to action button: "' + cta.label + '"' +
          (cta.href ? ' linked to ' + cta.href : '') + '.');
      });
      lines.push('');
    }

    var icons = findIcons(rootComp);
    if (icons.length) {
      lines.push('**Header icons found in the source:** ' + icons.join(', ') + '.');
      lines.push('- Search: use the Search Form widget (Pro) or an Icon widget linked to the search popup, matching the source behaviour.');
      lines.push('- Cart: use the Menu Cart widget (Pro) so the count stays live. Do not rebuild the cart icon as a plain image.');
      lines.push('- Account or login: use an Icon or Button widget linked to the account page.');
      lines.push('');
    }

    lines.push('**Header elements in order**');
    lines.push('');
    sectionElements(mapped, 'H', pack).forEach(function (l) { lines.push(l); });

    var navs = collect(rootComp, function (c) { return c.type === 'nav'; });
    navs.forEach(function (nav) {
      var links = collect(nav, function (c) { return c.type === 'link' || c.type === 'button'; });
      var nested = collect(nav, function (c) { return c.type === 'container' || c.type === 'card-group'; });
      lines.push('**Menu behaviour**');
      lines.push('- Menu items captured: ' + (links.length || 'see the Nav Menu element above') + '. Recreate them in Appearance, Menus in the same order, including submenu items.');
      if (nested.length >= 1 && links.length > 8) {
        lines.push('- Mega menu: the source menu opens a wide multi column panel. Elementor Pro Nav Menu submenus are simple dropdown lists, so build the panel either as a container based dropdown (a hidden container styled as the panel, shown on hover) or as an Elementor Popup opened by the menu item. True mega-menu panel behaviour has no verified native path here because native Nav Menu submenus cannot cover multi-column widget panels; any addon recommendation for it appears as a justified record on the menu element and in the page dependency summary, with one addon pack only across the whole site. No-dependency fallback: the container based dropdown or documented nested menu approximation above.');
      } else {
        lines.push('- Dropdowns: standard Nav Menu submenus are enough for this source. Set the Submenu Indicator and the Mobile Dropdown breakpoint (Tablet) in the Nav Menu widget.');
      }
      lines.push('- Mobile menu: below the dropdown breakpoint the Nav Menu collapses behind the toggle button. Check the toggle color and the dropdown background against the source at the narrowest tested width in the responsive behaviour section (or run Responsive Scan first if none was tested).');
      lines.push('');
    });
    if (!(opts && opts.standalone)) {
      lines.push('</details>');
      lines.push('');
    }
    return lines;
  }

  function footerBlock(mapped, partNo, blueprint, pack, opts) {
    var lines = [];
    if (!(opts && opts.standalone)) {
      lines.push('## Part ' + partNo + ': Footer (separate build)');
      lines.push('');
      lines.push('<details>');
      lines.push('<summary>FOOTER: separate build instructions, open to view</summary>');
      lines.push('');
    }
    lines.push('Build the footer once as a Theme Builder template: WordPress dashboard, Templates, Theme Builder, Footer, Add New. Set the display condition to Entire Site. ' + themeBuilderFlag(blueprint));
    lines.push('');
    hierarchyLines(mapped).forEach(function (l) { lines.push(l); });
    containerBlock(mapped, '**Footer structure**', blueprint, pack).forEach(function (l) { lines.push(l); });
    /* Group M structure record: columns, groups, social, newsletter. */
    var fStructure = mapped.section.structure;
    if (fStructure) {
      if (fStructure.columns && fStructure.columns.count > 1) {
        lines.push('- Footer columns: ' + fStructure.columns.count +
          ' columns in one row on desktop, stacking on mobile.');
      }
      (fStructure.link_groups || []).forEach(function (group) {
        lines.push('- Link group' +
          (group.heading ? ' "' + group.heading + '"' : '') + ': ' +
          group.link_count + ' links (' +
          group.links.map(function (l) { return l.label; }).join(', ') +
          '). Use a Heading plus an Icon List or Text Editor with links.');
      });
      if (fStructure.social && fStructure.social.present) {
        lines.push('- Social links present: ' +
          fStructure.social.links.map(function (l) {
            return l.network;
          }).join(', ') +
          '. Use the Social Icons widget with the captured URLs.');
      }
      if (fStructure.newsletter) {
        lines.push('- Newsletter form present' +
          (fStructure.newsletter.heading
            ? ' under the heading "' + fStructure.newsletter.heading + '"'
            : '') +
          '; rebuild it as a Form widget with the captured fields and decide the submission backend before launch.');
      }
      if (fStructure.copyright) {
        lines.push('- Copyright line: "' + fStructure.copyright.text + '"');
      }
      lines.push('');
    }
    lines.push('**Footer elements in order**');
    lines.push('');
    sectionElements(mapped, 'F', pack).forEach(function (l) { lines.push(l); });
    if (!(opts && opts.standalone)) {
      lines.push('</details>');
      lines.push('');
    }
    return lines;
  }

  /* ---------------------------------------------------------------- */
  /* Form detail                                                       */
  /* ---------------------------------------------------------------- */
  /* O3 defence in depth: capture already sanitizes form
   * actions (D5), but the prompt never prints a raw action
   * URL. Origin plus path only, so a token-bearing query,
   * fragment or userinfo in a hand-built Blueprint cannot
   * leak into an export. */
  function safeActionForPrompt(action) {
    if (!action) return 'none captured';
    try {
      var parsed = new URL(String(action));
      return parsed.origin + parsed.pathname;
    } catch (e) {
      return String(action).split(/[?#]/)[0];
    }
  }
  function formDetail(forms) {
    if (!forms.length) return [];
    var lines = ['### Form build detail', ''];
    forms.forEach(function (el, fi) {
      var comp = el.comp;
      var f = comp.form || {};
      lines.push('**Form ' + (fi + 1) + '** (captured method: ' + (f.method || 'get') + ')');
      lines.push('- Add a Form widget (Pro; availability unverified for the target unless Pro was user-declared in Part 1). Build the fields in this exact order:');
      lines.push('');
      lines.push('| # | Type | Label | Placeholder | Width % | Required |');
      lines.push('| --- | --- | --- | --- | --- | --- |');
      (f.fields || []).forEach(function (field, i) {
        lines.push('| ' + (i + 1) + ' | ' + (field.type || field.tag || '') + ' | ' + (field.label || '') +
          ' | ' + (field.placeholder || '') + ' | ' + (field.width_percent || '') + ' | ' + (field.required ? 'Yes' : 'No') + ' |');
      });
      lines.push('');
      if (f.submit_text) lines.push('- Submit button text: "' + f.submit_text + '"');
      lines.push('- Backend decision needed: a form that only looks right does nothing. Before going live, decide where submissions go (site inbox email, a CRM, or a webhook) and set it under the Form widget, Actions After Submit. The source form action (' + safeActionForPrompt(f.action) + ') is a hint only, never copy credentials or endpoints blindly.');
      el.notes.forEach(function (n) { lines.push('- Note: ' + n); });
      lines.push('');
    });
    return lines;
  }


  /* ---------------------------------------------------------------- */
  /* Phase 3 Group M3: pack identity and baseline provenance in the   */
  /* setup part. Baseline values are dump-environment facts, never    */
  /* target settings; unknown target versions get a plain             */
  /* ask-to-confirm line (v4 8.3 fallback).                           */
  /* ---------------------------------------------------------------- */
  function packIdentityLines(pack, targetEnv) {
    var identity = (pack && pack.identity) || null;
    var lines = [];
    if (!identity) {
      lines.push('   - Brain Core: this pack carries no ' +
        'identity record (Not Detected), so widget capability ' +
        'and limitation text below cannot be traced to a pack ' +
        'version. Treat every capability claim as unverified ' +
        'for the target and confirm each widget on the ' +
        'destination site.');
      return lines;
    }
    var env = identity.baseline_environment || {};
    lines.push('   - Brain Core version: ' +
      identity.pack_version + ' (pack schema ' +
      (identity.pack_schema_version || 'Not Detected') +
      '). This is the knowledge identity, separate from the ' +
      'PixelForge extension version.');
    lines.push('   - Baseline environment the pack was ' +
      'observed in: Elementor ' + (env.elementor || 'Not Detected') +
      ', Elementor Pro ' +
      (env.elementor_pro || 'Not Detected') +
      ', WordPress ' + (env.wordpress || 'Not Detected') +
      ', PHP ' + (env.php || 'Not Detected') +
      ', theme ' + (env.theme || 'Not Detected') +
      (env.theme_version ? ' ' + env.theme_version : '') +
      (identity.dump && identity.dump.date
        ? ', dumped ' + identity.dump.date : '') +
      '. Baseline facts are unverified for the target until ' +
      'target evidence exists: they describe the pack source ' +
      'environment only, are not target settings, and the ' +
      'baseline inventory is not a live inspection of the ' +
      'destination site.');
    var fields = (targetEnv && targetEnv.fields) || {};
    function fieldValue(name) {
      return fields[name] ? fields[name].value : null;
    }
    if (!fieldValue('elementor_version') ||
        !fieldValue('elementor_pro_version')) {
      lines.push('   - Please confirm the target versions ' +
        'before building: open the destination site ' +
        'dashboard and check the installed Elementor' +
        (fieldValue('elementor_version')
          ? '' : ' version') +
        (fieldValue('elementor_pro_version')
          ? '' : ' and Elementor Pro version (or confirm Pro ' +
            'is absent)') +
        '. Until then, widgets and controls newer than the ' +
        'target may not exist there, and every Pro-dependent ' +
        'instruction below stays flagged with its fallback.');
    }
    return lines;
  }

  /* ---------------------------------------------------------------- */
  /* Phase 4 Group I2: CSS translation summary, recomputed from the  */
  /* translation records (never from a stored summary), so it can    */
  /* never disagree with the Blueprint records it describes.         */
  /* ---------------------------------------------------------------- */
  function translationRecordsOf(input) {
    if (!input) return null;
    if (Array.isArray(input)) return input;
    if (Array.isArray(input.translations)) return input.translations;
    if (input.css_translations &&
        Array.isArray(input.css_translations.translations)) {
      return input.css_translations.translations;
    }
    if (input.css_translations) return null;
    return null;
  }
  function cssTranslationSummaryLines(input) {
    var records = translationRecordsOf(input);
    var lines = ['**CSS translation summary (recomputed from ' +
      'the translation records in the Blueprint)**'];
    if (!records) {
      lines.push('- No CSS translation records were recorded ' +
        'for this export (Not Detected); no CSS block count ' +
        'is claimed.');
      return lines;
    }
    if (!records.length) {
      lines.push('- Zero CSS gaps: native controls covered ' +
        'every captured property, so no Custom CSS block, ' +
        'unfillable gap or sanitization drop exists on this ' +
        'page.');
      return lines;
    }
    var byKind = {};
    var byStatus = { emitted: 0, 'reference-only': 0,
      unfillable: 0 };
    var drops = 0;
    var unverified = 0;
    var mediaScoped = 0;
    records.forEach(function (r) {
      byKind[r.gap_kind || 'unknown'] =
        (byKind[r.gap_kind || 'unknown'] || 0) + 1;
      if (byStatus[r.status] !== undefined) byStatus[r.status]++;
      drops += (r.sanitization && r.sanitization.counts &&
        r.sanitization.counts.dropped) || 0;
      if (r.selector && r.selector.unverified) unverified++;
      if (r.css && r.css.indexOf('@media') !== -1) mediaScoped++;
    });
    var kindText = Object.keys(byKind).sort().map(function (k) {
      return '`' + k + '` x' + byKind[k];
    }).join(', ');
    lines.push('- CSS blocks: ' + (byStatus.emitted +
      byStatus['reference-only']) + ' pasteable-or-reference ' +
      'block(s) (' + byStatus.emitted + ' emitted, ' +
      byStatus['reference-only'] + ' reference-only because ' +
      'Custom CSS is unavailable on the target) from ' +
      records.length + ' translation record(s) by kind: ' +
      kindText + '.');
    lines.push('- Unfillable gaps: ' + byStatus.unfillable +
      ' gap(s) have no pasteable CSS and carry a labelled ' +
      'limitation with a native approximation instead of an ' +
      'empty block.');
    lines.push('- Sanitization drops: ' + drops +
      ' declaration(s) were dropped by unsafe-rule filtering; ' +
      'every drop is named with its reason in its translation ' +
      'record.');
    lines.push('- Unverified inner targets: ' + unverified +
      ' block(s) target an inner class whose verification ' +
      'status is unverified; each stays flagged in its gap ' +
      'block.');
    lines.push('- Media-scoped blocks: ' + mediaScoped +
      ' block(s) apply only inside a media query; the ' +
      'responsive behaviour line in each gap block states ' +
      'the range and its evidence.');
    return lines;
  }

  /* Phase 4 Group I4: prompt-wide scanner over the generated CSS
   * sections only (fenced css blocks, gap-block header and
   * honesty/placement lines, and the translation summary). It
   * proves no source class, ID or selector fragment, no global
   * selector, no @import or @keyframes, and no em or en dash
   * reached those sections. Source fragments are supplied by
   * the caller from the records (evidence only); visible page
   * copy outside the CSS sections is not scanned. */
  function cssSectionsOf(promptText) {
    var lines = String(promptText || '').split('\n');
    var sections = [];
    var inFence = false;
    var inSummary = false;
    lines.forEach(function (line) {
      if (/^```css\s*$/.test(line)) { inFence = true; return; }
      if (inFence && /^```\s*$/.test(line)) {
        inFence = false; return;
      }
      if (inFence) { sections.push(line); return; }
      if (line.indexOf('**CSS translation summary') === 0) {
        inSummary = true; sections.push(line); return;
      }
      if (inSummary) {
        if (/^- /.test(line)) { sections.push(line); return; }
        inSummary = false;
      }
      if (/^- Custom CSS gap/.test(line) ||
          /^  - (Placement|Class assignment|No class assignment|Selector:|Responsive behaviour|Left to native|Authored conflict|Authored values|Value choice|Unverified inner class|Unknown-origin URL label|Unsafe-rule filtering|Expected fidelity)/.test(line)) {
        sections.push(line);
      }
    });
    return sections;
  }
  function scanCssSections(promptText, sourceFragments) {
    var problems = [];
    var sectionLines = cssSectionsOf(promptText);
    var text = sectionLines.join('\n');
    if (/[—–]/.test(text)) {
      problems.push('em or en dash in a generated CSS section');
    }
    if (/@import\b/i.test(text)) {
      problems.push('@import in a generated CSS section');
    }
    /* PF7-013: translated keyframes are allowed only with
     * the pf- scoped name and only from a measured
     * animation; any other @keyframes is a problem. */
    var kfMatches = text.match(/@keyframes\s+([^\s{]+)/gi) ||
      [];
    kfMatches.forEach(function (m) {
      if (!/^@keyframes\s+pf-[a-z0-9-]+$/i.test(m.trim())) {
        problems.push('unscoped @keyframes in a generated ' +
          'CSS section');
      }
    });
    (sourceFragments || []).forEach(function (fragment) {
      if (fragment && text.indexOf(fragment) !== -1) {
        problems.push('source selector fragment "' + fragment +
          '" leaked into a generated CSS section');
      }
    });
    /* Every rule prelude inside fenced css must start from the
     * selector keyword; @media wrappers are the only at-rule. */
    var fenced = [];
    var inFence = false;
    String(promptText || '').split('\n').forEach(function (line) {
      if (/^```css\s*$/.test(line)) { inFence = true; return; }
      if (inFence && /^```\s*$/.test(line)) {
        inFence = false; return;
      }
      if (inFence) fenced.push(line);
    });
    var cssText = fenced.join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, ' ');
    var preludeRe = /([^{}]+)\{/g;
    var match;
    while ((match = preludeRe.exec(cssText)) !== null) {
      var prelude = match[1].replace(/\s+/g, ' ').trim();
      if (!prelude) continue;
      if (/^@media\b/.test(prelude)) continue;
      if (/^@keyframes\s+pf-[a-z0-9-]+$/i.test(prelude)) {
        continue;
      }
      if (/^(from|to|[\d.]+%)$/.test(prelude)) continue;
      if (!/^selector(?=$|[\s>+~.:])/.test(prelude)) {
        problems.push('global or source selector "' +
          prelude.slice(0, 60) + '" in generated CSS');
      }
      if (prelude.indexOf('#') !== -1 ||
          prelude.indexOf('*') !== -1 ||
          prelude.indexOf(',') !== -1) {
        problems.push('brittle or global selector "' +
          prelude.slice(0, 60) + '" in generated CSS');
      }
    }
    return problems;
  }

  /* ---------------------------------------------------------------- */
  /* Phase 3 Group M4: mapping summary inside the existing prompt     */
  /* structure (interim honesty; the 19-part export stays Phase 6).   */
  /* Every count is recomputed from the decision records, so the      */
  /* summary can never disagree with the Blueprint.                   */
  /* ---------------------------------------------------------------- */
  function mappingSummaryLines(plan) {
    var decisions = (plan && plan.decisions) || [];
    var lines = ['**Mapping summary (from the decision ' +
      'records in the Blueprint)**'];
    if (!decisions.length) {
      lines.push('- No mapping decisions were recorded for ' +
        'this export (Not Detected); widget choices below ' +
        'carry no decision summary.');
      return lines;
    }
    var widgets = {};
    var patterns = {};
    var confidence = {};
    var gapCount = 0;
    var unverified = 0;
    var knownAbsent = 0;
    var addonCount = 0;
    decisions.forEach(function (d) {
      var chosen = d.chosen || {};
      if (chosen.kind === 'widget' && chosen.widget) {
        var key = chosen.widget + ' (' +
          (d.confidence || 'Medium') + ')';
        widgets[key] = (widgets[key] || 0) + 1;
      } else if (chosen.pattern) {
        patterns[chosen.pattern] =
          (patterns[chosen.pattern] || 0) + 1;
      }
      confidence[d.confidence || 'Medium'] =
        (confidence[d.confidence || 'Medium'] || 0) + 1;
      gapCount += (d.gap_classifications || []).length;
      var availability = d.target_availability || {};
      if ((availability.unknown_support || []).length) {
        unverified++;
      }
      if ((availability.absent_support || []).length) {
        knownAbsent++;
      }
      if (d.addon_justification) addonCount++;
    });
    function counted(map) {
      return Object.keys(map).sort().map(function (k) {
        return '`' + k + '` x' + map[k];
      }).join(', ');
    }
    lines.push('- Decisions recorded: ' + decisions.length +
      ' (confidence: ' + counted(confidence) + ').');
    lines.push('- Widgets chosen (slug, decision ' +
      'confidence): ' +
      (Object.keys(widgets).length ? counted(widgets)
        : 'none; every component decided as a container ' +
          'pattern') + '.');
    lines.push('- Container patterns used: ' +
      (Object.keys(patterns).length ? counted(patterns)
        : 'none') + '.');
    lines.push('- Addon dependencies: ' + addonCount +
      ' justified recommendation(s); detail and page ' +
      'dependency summary are in the limitations below. ' +
      'Nothing third-party is assumed installed.');
    lines.push('- Gaps left to scoped Custom CSS: ' +
      gapCount + ' classified gap(s), each named in its ' +
      'element block with the limitation it covers and ' +
      'its Custom CSS availability gate.');
    lines.push('- Unverified for the target: ' + unverified +
      ' decision(s) depend on target facts that are ' +
      'neither declared nor detected (flagged per element ' +
      'with fallbacks); ' + knownAbsent + ' decision(s) ' +
      'depend on something known absent on the target ' +
      'and were rerouted or recorded unfillable.');
    return lines;
  }

  /* ---------------------------------------------------------------- */
  /* Main generator                                                    */
  /* ---------------------------------------------------------------- */

  /* ---------------------------------------------------------------- */
  /* Phase 5 Groups J1/J2: Asset Mapping part (interim placement     */
  /* before Limitations; the full 19-part export structure stays     */
  /* Phase 6). Grouped by header, sections, footer, page and         */
  /* unknown; every record names its original URL, alt, dimensions,  */
  /* variants, destination instruction, download status and          */
  /* provenance/licence warnings. Nothing here instructs hotlinking  */
  /* and no asset is claimed downloaded without its download record.  */
  /* ---------------------------------------------------------------- */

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
  function assetText(value) {
    return str(value).replace(/\s+/g, ' ').trim();
  }

  function assetDimsText(dims, label) {
    if (dims && dims.width && dims.height) {
      return label + ' ' + dims.width + 'x' + dims.height +
        (dims.evidence ? ' (' + dims.evidence + ')' : '');
    }
    return label + ' Not Detected';
  }

  function assetStatusText(record) {
    var status = record.download_status;
    var download = record.download;
    if (status === 'downloaded') {
      if (download && download.user_triggered === true &&
          typeof download.bytes === 'number') {
        return 'downloaded (' + download.bytes +
          ' bytes measured, saved as ' +
          (download.filename || 'a local file') +
          ' by a recorded user-triggered download' +
          (download.sanitized
            ? '; SVG sanitized before saving' : '') + ')';
      }
      return 'downloaded is claimed without a download ' +
        'record; treat this asset as not verified and do not ' +
        'rely on a local copy existing';
    }
    if (status === 'downloadable') {
      return 'downloadable (a recorded user-triggered check ' +
        'succeeded; no file was saved)';
    }
    if (status === 'restricted' || status === 'missing') {
      return status + ' (recorded user-triggered attempt ' +
        'failed: ' +
        assetText(download && download.error ||
          'no error detail recorded') +
        '; no bypass was attempted)';
    }
    if (status === 'generated_css') {
      return 'generated_css (CSS-generated or data content; ' +
        'there is no file to download, recreate it with the ' +
        'destination instruction)';
    }
    if (status === 'inline_vector') {
      return 'inline_vector (inline SVG in the page markup; ' +
        'there is no separate file to download)';
    }
    if (status === 'external_embed') {
      return 'external_embed (third-party embed; recreate it ' +
        'with the provider embed, do not download the ' +
        'provider media)';
    }
    return 'not_verified (discovered only; nothing has been ' +
      'downloaded and availability is not verified)';
  }

  function assetRecordLines(record) {
    var lines = [];
    var classification = record.classification &&
      record.classification.value;
    lines.push('- **' + record.asset_id + '** ' + record.kind +
      (classification ? ' / ' + classification : '') +
      (record.alt ? ' - ' + assetText(record.alt) : ''));
    var provenance = record.provenance || {};
    if (record.source_url) {
      lines.push('  - Original URL: ' +
        (record.resolved_url || record.source_url) +
        ' (' + (provenance.origin_class || 'unknown origin') +
        (provenance.host ? ', host ' + provenance.host : '') +
        ')');
      if (record.resolved_url &&
          record.resolved_url !== record.source_url) {
        lines.push('  - Recorded source URL: ' +
          record.source_url);
      }
    } else {
      lines.push('  - Original URL: none recorded (inline or ' +
        'generated content, Not Detected as a file)');
    }
    lines.push('  - Alt text: ' + (record.alt
      ? '"' + assetText(record.alt) + '" (set this exact alt ' +
        'text on the uploaded copy)'
      : 'missing on the source; write descriptive alt text ' +
        'for the uploaded copy instead of leaving it empty'));
    var fileType = record.file_type && record.file_type.value;
    if (!fileType) {
      var urlForType = String(record.resolved_url ||
        record.source_url || '');
      var extM = /\.(png|jpe?g|webp|svg|gif|avif|ico|mp4|webm)(?:[?#]|$)/i
        .exec(urlForType);
      if (extM) fileType = extM[1].toLowerCase() +
        ' (from recorded URL extension)';
      else if (record.kind === 'svg' ||
          classification === 'inline_vector') {
        fileType = 'svg (inline vector)';
      }
    }
    lines.push('  - Dimensions and format: ' +
      assetDimsText(record.intrinsic, 'intrinsic') + ', ' +
      assetDimsText(record.rendered, 'rendered') +
      '; file type ' + (fileType || 'Not Detected') +
      (record.file_type && record.file_type.evidence
        ? ' (' + record.file_type.evidence + ')' : '') +
      '; file size ' + (typeof record.file_size === 'number'
        ? record.file_size + ' bytes (Measured by the ' +
          'recorded download)'
        : 'not measured (never estimated)'));
    var variants = Array.isArray(record.variants)
      ? record.variants : [];
    if (variants.length) {
      lines.push('  - Variants: ' + variants.map(
        function (variant) {
          return (variant.descriptor || 'candidate') + ' ' +
            (variant.resolved_url || variant.url) +
            (variant.current ? ' (current at capture)' : '') +
            (variant.possibly_expired
              ? ' (possibly expired: stripped URL parameters)'
              : '');
        }).join('; ') +
        '. Choose the variant that covers the rendered size ' +
        'and let WordPress generate responsive sizes from ' +
        'your uploaded copy.');
    }
    var usedIn = Array.isArray(record.used_in)
      ? record.used_in : [];
    lines.push('  - Used in: ' + (usedIn.length
      ? usedIn.map(function (usage) {
          return usage.location +
            (usage.section_name
              ? ' "' + assetText(usage.section_name) + '"' : '') +
            (usage.component_id
              ? ' (' + usage.component_id + ')' : '') +
            (usage.usage ? ', ' + assetText(usage.usage) : '');
        }).join('; ')
      : 'unknown (no usage location was recorded)'));
    var target = record.suggested_elementor_target || {};
    lines.push('  - Destination: ' +
      (assetText(target.instruction) ||
        'no destination instruction was recorded; place it ' +
        'with a native Elementor widget and editable content'));
    lines.push('  - Download status: ' +
      assetStatusText(record) + '.');
    var warnings = [];
    if (provenance.hotlink_risk) {
      warnings.push('hotlink risk: cross-origin file, upload ' +
        'your own copy instead of hotlinking the source');
    }
    if (provenance.third_party_host) {
      warnings.push('third-party host' +
        (provenance.host_category
          ? ' (' + provenance.host_category + ')' : '') +
        ': the file is served by a third party, which says ' +
        'nothing about who owns the rights');
    }
    if (record.possibly_expired) {
      warnings.push('possibly expired or restricted: token/' +
        'signature parameter(s) ' +
        (record.stripped_parameters || []).join(', ') +
        ' were stripped from this URL by the privacy rules, ' +
        'so the cleaned URL may no longer work; the stripped ' +
        'values are never restored');
    }
    (provenance.warnings || []).forEach(function (warning) {
      if (warnings.indexOf(warning) === -1) {
        warnings.push(assetText(warning));
      }
    });
    warnings.push('licence unknown - confirm authorization ' +
      'before reusing this file');
    lines.push('  - Provenance and warnings: ' +
      (provenance.origin_class || 'unknown origin') +
      (provenance.host ? ', host ' + provenance.host : '') +
      '; ' + warnings.join('; ') + '.');
    if (Array.isArray(record.translation_refs) &&
        record.translation_refs.length) {
      lines.push('  - Referenced by CSS translation ' +
        'record(s): ' + record.translation_refs.join(', ') +
        ' (the labelled url() in that gap block resolves to ' +
        'this asset).');
    }
    return lines;
  }

  function assetMappingLines(blueprint) {
    var lines = [];
    lines.push('- ' + assetSummaryLine(blueprint));
    lines.push('- For every asset below: confirm you are ' +
      'authorized to reuse the file (licence is unknown - ' +
      'confirm authorization), download or obtain your own ' +
      'copy, upload that copy to the target Media Library, ' +
      'and point the native widget or container setting at ' +
      'your uploaded copy. Never hotlink the source URL: ' +
      'hotlinking breaks when the source changes, can be ' +
      'blocked by the source, and is not a rebuild.');
    lines.push('- The popup Asset Library panel exports the ' +
      'same records as a manifest (JSON and CSV) with ids, ' +
      'URLs, usage locations, destinations and statuses; ' +
      'every asset named here has a manifest entry with the ' +
      'same id. Downloads there happen only from your ' +
      'explicit click and record their real outcome; a ' +
      'status of not_verified means nothing was downloaded.');
    var assets = blueprint && Array.isArray(blueprint.assets)
      ? blueprint.assets : [];
    var records = assets.filter(function (a) {
      return a && a.asset_id;
    });
    if (!records.length) {
      if (assets.length) {
        lines.push('- Asset library records were not built in ' +
          'this run; ' + assets.length + ' discovered asset ' +
          'reference(s) are in the Blueprint assets list with ' +
          'no download status claimed. Re-run the export with ' +
          'the full prompt stack to get the grouped mapping.');
      } else {
        lines.push('- No assets were discovered on this page: ' +
          'no images, backgrounds, posters, icons, font files ' +
          'or labelled CSS url() references need uploading. ' +
          'If the design needs media, add your own files to ' +
          'the Media Library and confirm their licence ' +
          'yourself.');
      }
      return lines;
    }
    var excluded = blueprint.asset_library &&
      Array.isArray(blueprint.asset_library.excluded)
      ? blueprint.asset_library.excluded : [];
    if (excluded.length) {
      lines.push('- ' + excluded.length + ' tracking/hidden ' +
        'asset(s) were excluded from the library and are ' +
        'recorded with reasons in the manifest excluded ' +
        'list; do not rebuild tracking pixels as design ' +
        'elements.');
    }
    /* Group by usage location: header first, then sections in
     * first-appearance order, footer, page, unknown. A reused
     * asset gets its full block in its first group and a reuse
     * cross-reference in every other group. */
    var groupOrder = [];
    var groups = {};
    function groupFor(usage) {
      var key;
      var title;
      if (usage.location === 'header') {
        key = 'header'; title = 'Header assets';
      } else if (usage.location === 'footer') {
        key = 'footer'; title = 'Footer assets';
      } else if (usage.location === 'section') {
        var name = usage.section_name || usage.section_id ||
          'Unnamed section';
        key = 'section:' + name;
        title = 'Section assets: ' + assetText(name);
      } else if (usage.location === 'page') {
        key = 'page'; title = 'Page assets (head and metadata)';
      } else {
        key = 'unknown'; title = 'Assets with unknown location';
      }
      if (!groups[key]) {
        groups[key] = { title: title, entries: [] };
        groupOrder.push(key);
      }
      return groups[key];
    }
    var rank = { header: 0, section: 1, footer: 2, page: 3,
      unknown: 4 };
    records.forEach(function (record) {
      var usages = Array.isArray(record.used_in) &&
        record.used_in.length ? record.used_in
        : [{ location: 'unknown' }];
      var seenGroups = {};
      usages.forEach(function (usage) {
        var group = groupFor(usage);
        var key = group.title;
        if (!seenGroups[key]) {
          seenGroups[key] = true;
          group.entries.push({ record: record, usage: usage });
        }
      });
    });
    groupOrder.sort(function (a, b) {
      var ra = rank[a.split(':')[0]];
      var rb = rank[b.split(':')[0]];
      if (ra !== rb) return ra - rb;
      return groupOrder.indexOf(a) - groupOrder.indexOf(b);
    });
    var detailed = {};
    groupOrder.forEach(function (key) {
      var group = groups[key];
      lines.push('');
      lines.push('**' + group.title + '**');
      lines.push('');
      group.entries.forEach(function (entry) {
        var record = entry.record;
        if (detailed[record.asset_id]) {
          lines.push('- **' + record.asset_id + '** ' +
            record.kind + ' reused here (' +
            assetText(entry.usage.usage || entry.usage.location) +
            '); full mapping under ' +
            detailed[record.asset_id] +
            '. Upload one copy and reuse it in both places.');
          return;
        }
        detailed[record.asset_id] = group.title;
        assetRecordLines(record).forEach(function (l) {
          lines.push(l);
        });
      });
    });
    return lines;
  }

  /* ---------------------------------------------------------------- */
  /* Phase 6: Export and Build Guides. The four v4 deliverables as    */
  /* separate files: Main Page guide in the section 15 nineteen-part  */
  /* structure, standalone Header and Footer guides, Asset Library    */
  /* manifest JSON/CSV, screenshot references with honest              */
  /* availability, individual downloads plus one user-triggered       */
  /* bundle. Pure: no DOM, fetch or chrome references.                */
  /* ---------------------------------------------------------------- */

  var MAIN_PARTS = [
    '01. Source Website Analysis',
    '02. Global Design System',
    '03. Desktop Layout Geometry',
    '04. Breakpoint and Responsive Analysis',
    '05. Header Reference',
    '06. Section-by-Section Reconstruction',
    '07. Elementor Container Hierarchy',
    '08. Widget Placement and Configuration',
    '09. Exact Typography and Spacing',
    '10. Background and Pattern Reconstruction',
    '11. Border, Radius, and Shadow Analysis',
    '12. Asset Mapping and Original Files',
    '13. Hover, Focus, and Animation Behavior',
    '14. Native Elementor Capability Check',
    '15. Custom CSS Translation and Placement',
    '16. Tablet and Mobile Instructions',
    '17. Screenshot References',
    '18. Known Limitations and Confidence',
    '19. Final Elementor Build Checklist'
  ];

  function exportHostSlug(blueprint) {
    var url = blueprint && blueprint.source &&
      blueprint.source.url;
    var host = '';
    try {
      host = new URL(String(url || '')).hostname || '';
    } catch (e) { host = ''; }
    host = host.toLowerCase()
      .replace(/[^a-z0-9.-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/\.{2,}/g, '.')
      .slice(0, 60)
      .replace(/^-+|-+$/g, '');
    return host || 'page';
  }

  function exportDateStamp(now) {
    var d = now instanceof Date ? now : new Date(now);
    if (isNaN(d.getTime())) d = new Date();
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) +
      pad(d.getUTCDate());
  }

  function exportFilenames(blueprint, now) {
    var base = 'pixelforge-' + exportHostSlug(blueprint) +
      '-' + exportDateStamp(now || new Date());
    return {
      main: base + '-main-page-guide.md',
      header: base + '-header-guide.md',
      footer: base + '-footer-guide.md',
      manifest_json: base + '-asset-manifest.json',
      manifest_csv: base + '-asset-manifest.csv',
      bundle: base + '-export-bundle.zip'
    };
  }

  function safeExportUrl(url) {
    if (!url) return '';
    var privacy = root.PixelForgePrivacy;
    if (privacy && privacy.sanitizeRecordedUrl) {
      return privacy.sanitizeRecordedUrl(String(url));
    }
    return String(url).split(/[?#]/)[0];
  }

  /* PF7-055 strict validation ruler: generated prompt is
   * checked and fixed in loops until clean (max 5).
   * Impossible values never ship: radius never above
   * half the smaller box side, pill/circle stated as
   * half-height px, literal 999px/9999px never in
   * output, no unreadable tokens, no Atomic words in
   * the Classic prompt. */
  function validatorBoxCap(line) {
    var m = /(\d+(?:\.\d+)?)px\s*x\s*(\d+(?:\.\d+)?)px/
      .exec(line);
    if (!m) return null;
    return Math.min(parseFloat(m[1]),
      parseFloat(m[2])) / 2;
  }
  function validatorFixLine(line, model) {
    var out = line;
    /* JSON summary lines inside the prompt stay valid
     * JSON: never rewrite their null/number tokens. */
    if (/^\s*["{}\]]/.test(out)) {
      return out.replace(/9999px|999px/g, '50%');
    }
    out = out.replace(/\[object Object\]/g,
      'Not Detected (unreadable captured object)');
    out = out.replace(/:\s*undefined\b/g, ': Not Detected')
      .replace(/:\s*NaN\b/g, ': Not Detected')
      .replace(/:\s*null\b/g, ': Not Detected')
      .replace(/\bundefinedpx\b/g, 'Not Detected')
      .replace(/\bNaNpx\b/g, 'Not Detected');
    var cap = validatorBoxCap(out);
    /* Exponential computed radius (2.68e+07px) and any
     * literal pill marker become half-box px when the
     * box is on the line, else half-height wording. */
    out = out.replace(
      /-?\d[\d.]*(?:e\+?\d+)px|9999px|999px/gi,
      function () {
        return cap !== null
          ? (Math.round(cap * 100) / 100) + 'px'
          : '50% (pill: half the element height)';
      });
    /* Radius above half the smaller side is impossible. */
    if (cap !== null && /radius/i.test(out)) {
      /* Only values inside a radius declaration or a
       * TL/TR/BR/BL corner list, never other px on
       * the same long line (image width etc). */
      out = out.replace(
        /(border-radius\s*:\s*|radius\s+|TL\s+|TR\s+|BR\s+|BL\s+)(\d+(?:\.\d+)?)px/gi,
        function (m, head, n) {
          var v = parseFloat(n);
          return head + (v > cap
            ? (Math.round(cap * 100) / 100) : v) + 'px';
        });
      out = out.replace(
        /(border-radius\s*:\s*[\d.]+px\s+)(\d+(?:\.\d+)?)px(\s+[\d.]+px\s+)(\d+(?:\.\d+)?)px/gi,
        function (m, a, b, c, d) {
          function capv(x) {
            var v = parseFloat(x);
            return (v > cap
              ? Math.round(cap * 100) / 100 : v) + 'px';
          }
          return a + capv(b) + c + capv(d);
        });
    }
    /* Gap/padding larger than the stated container or
     * absurd (>2000px) is impossible. */
    out = out.replace(
      /\b(gap|padding|margin)([^0-9\n]{0,30})(\d+(?:\.\d+)?)px/gi,
      function (m, kind, mid, n) {
        var v = parseFloat(n);
        if (v > 2000) {
          return kind + mid + 'Not Detected';
        }
        return m;
      });
    if (model === 'classic') {
      out = out.replace(/\bAtomic\b/g, 'Classic')
        .replace(/\batomic\b/g, 'classic');
    }
    return out;
  }
  function validatorIssues(md, model) {
    var issues = [];
    md = String(md).split('\n').filter(function (l) {
      return !/^\s*["{}\]]/.test(l);
    }).join('\n');
    if (/9999px|999px/.test(md)) issues.push('pill-literal');
    if (/\[object Object\]/.test(md)) {
      issues.push('object-object');
    }
    if (/:\s*(undefined|NaN|null)\b/.test(md)) {
      issues.push('unreadable-token');
    }
    if (/-?\d[\d.]*e\+?\d+px/i.test(md)) {
      issues.push('exponential-px');
    }
    if (model === 'classic' && /\bAtomic\b/.test(md)) {
      issues.push('atomic-in-classic');
    }
    return issues;
  }
  function validatePromptText(md, model) {
    var text = String(md || '');
    var loops = 0;
    var fixes = 0;
    while (loops < 5) {
      loops++;
      var before = text;
      text = text.split('\n').map(function (line) {
        return validatorFixLine(line, model);
      }).join('\n');
      if (text !== before) fixes++;
      if (!validatorIssues(text, model).length &&
          text === before) break;
      if (!validatorIssues(text, model).length) break;
    }
    return { text: text, loops: loops, fixes: fixes,
      clean: !validatorIssues(text, model).length,
      issues: validatorIssues(text, model) };
  }
  function finalizeGuide(md, opts) {
    var privacy = root.PixelForgePrivacy;
    if (privacy && privacy.sanitizeUrlsInTextDetailed) {
      md = privacy.sanitizeUrlsInTextDetailed(md).value;
    }
    if (opts && opts.raw) return md;
    md = md.replace(/—/g, '-').replace(/–/g, '-');
    var model = (opts && opts.model) ||
      (typeof currentModel !== 'undefined'
        ? currentModel : null);
    var result = validatePromptText(md, model);
    md = result.text;
    if (opts && opts.footer) {
      md = md.replace(/\s+$/, '') +
        '\n\n---\nStrict validation ruler (PF7-055): ' +
        'checked in ' + result.loops + ' loop(s), ' +
        (result.clean
          ? 'clean: no impossible radius, no pill ' +
            'literal, no unreadable token' +
            (model === 'classic'
              ? ', Classic prompt wording clean'
              : '') + '.'
          : 'remaining issues: ' +
            result.issues.join(', ') + '.') + '\n';
    }
    return md;
  }

  /* Full Page scope (owner correction 2026-12-12): header and
   * footer are separate scans only. A body-only context drops
   * the captured header/footer, any header/footer-typed
   * sections, header/footer screenshot entries and assets used
   * only there, so counts, lists and guides cover page body
   * sections only. The original Blueprint is never mutated. */
  function bodyOnlyBlueprint(blueprint) {
    var clone = {};
    Object.keys(blueprint || {}).forEach(function (k) {
      clone[k] = blueprint[k];
    });
    clone.header = null;
    clone.footer = null;
    var page = (blueprint.pages && blueprint.pages[0]) || {};
    var sections = (page.sections || []).filter(function (sec) {
      return sec && sec.type !== 'header' &&
        sec.type !== 'footer';
    });
    clone.pages = [Object.assign({}, page,
      { sections: sections })];
    if (blueprint.screenshots &&
        Array.isArray(blueprint.screenshots.entries)) {
      clone.screenshots = Object.assign({},
        blueprint.screenshots, {
          entries: blueprint.screenshots.entries.filter(
            function (e) {
              return e && e.type !== 'header' &&
                e.type !== 'footer';
            })
        });
    }
    if (Array.isArray(blueprint.assets)) {
      clone.assets = blueprint.assets.map(function (a) {
        if (!a || !Array.isArray(a.used_in)) return a;
        var used = a.used_in.filter(function (u) {
          return u && u.location !== 'header' &&
            u.location !== 'footer';
        });
        if (!used.length) return null;
        return Object.assign({}, a, { used_in: used });
      }).filter(Boolean);
    }
    return clone;
  }

  function sectionMapModule() {
    if (root.PixelForgeSectionMap) {
      return root.PixelForgeSectionMap;
    }
    try {
      if (typeof require === 'function') {
        return require('./section-map.js');
      }
    } catch (e) { /* browser: script order provides it */ }
    return null;
  }
  /* PF7-022 confidence gate: never convert uncertain
   * detection into confirmed instructions. */
  function confidenceGate() {
    if (root.PixelForgeConfidenceGate) {
      return root.PixelForgeConfidenceGate;
    }
    try {
      if (typeof require === 'function') {
        return require('./confidence-gate.js');
      }
    } catch (e) { /* browser: script order provides it */ }
    return null;
  }
  function gateBand(section) {
    var g = confidenceGate();
    return g ? g.bandOf(g.sectionScore(section)) : null;
  }
  /* PF7-021: auto-merge (dedupe + candidate merge) applies
   * before prompt generation, not only in Section Map UI. */
  function effectiveBlueprint(blueprint, options) {
    options = options || {};
    if (!blueprint || options.auto_merge === false ||
        options.guide_kind === 'header' ||
        options.guide_kind === 'footer' ||
        options.guide_kind === 'section') return blueprint;
    var sm = sectionMapModule();
    if (!sm || !sm.applyAutoMerge) return blueprint;
    try {
      return sm.applyAutoMerge(blueprint,
        options.section_map_pattern || null);
    } catch (e) { return blueprint; }
  }
  function buildContext(blueprint, pack, options) {
    capabilitySeen = {};
    currentModel = (options && options.model) || null;
    pack = pack || root.PF_PACK || {};
    options = options || {};
    var originalBlueprint = blueprint;
    blueprint = effectiveBlueprint(blueprint, options);
    if (options.body_only) {
      blueprint = bodyOnlyBlueprint(blueprint);
    }
    var mapper = root.PixelForgeMapper;
    if (!mapper) throw new Error('PixelForgeMapper is not loaded.');
    var plan = mapper.map(blueprint, pack,
      root.PF_KNOWLEDGE || null, options);
    /* Auto-merge works on a clone; copy derived records
     * back so callers reading the original Blueprint see
     * mapping/CSS/knowledge stamps as before. */
    if (originalBlueprint && blueprint !== originalBlueprint) {
      ['elementor_knowledge_version', 'css_translations',
       'mapping_decisions', 'section_map', 'capture_qa'].forEach(
        function (k) {
          if (blueprint[k] !== undefined) {
            originalBlueprint[k] = blueprint[k];
          }
        });
    }
    var now = options.now ? new Date(options.now) : new Date();
    if (isNaN(now.getTime())) now = new Date();
    return {
      blueprint: blueprint,
      pack: pack,
      options: options,
      plan: plan,
      page: (blueprint.pages && blueprint.pages[0]) ||
        { sections: [] },
      sections: (blueprint.pages && blueprint.pages[0] &&
        blueprint.pages[0].sections) || [],
      src: blueprint.source || {},
      now: now,
      filenames: exportFilenames(blueprint, now),
      screenshotBytes: options.screenshot_bytes || null
    };
  }

  function accuracyModule() {
    if (root.PixelForgeAccuracy) return root.PixelForgeAccuracy;
    try {
      if (typeof require === 'function') {
        return require('./accuracy-engine.js');
      }
    } catch (e) { /* browser script order provides it */ }
    return null;
  }
  function detailAuditModule() {
    if (root.PixelForgeDetailAudit) {
      return root.PixelForgeDetailAudit;
    }
    try {
      if (typeof require === 'function') {
        return require('./detail-audit.js');
      }
    } catch (e) { /* browser script order provides it */ }
    return null;
  }
  function decisionPlaybookModule() {
    if (root.PixelForgeDecisionPlaybook) {
      return root.PixelForgeDecisionPlaybook;
    }
    try {
      if (typeof require === 'function') {
        return require('./decision-playbook.js');
      }
    } catch (e) { /* browser script order provides it */ }
    return null;
  }
  function atomicMixerModule() {
    if (root.PixelForgeAtomicMixer) {
      return root.PixelForgeAtomicMixer;
    }
    try {
      if (typeof require === 'function') {
        return require('./atomic-mixer.js');
      }
    } catch (e) { /* browser script order provides it */ }
    return null;
  }
  function brainModule() {
    if (root.PixelForgeBrain) return root.PixelForgeBrain;
    try {
      if (typeof require === 'function') {
        return require('./brain-architect.js');
      }
    } catch (e) { /* browser script order provides it */ }
    return null;
  }
  /* Brain architect (PF7-045): per-section third-person
   * designer decision, structure tree, exact counts,
   * limitation analysis with ready CSS, lightweight and
   * animation smoothness decisions, step-by-step guide.
   * Structure kind reuses the BUILD SPEC detection so
   * the brain and the spec never disagree. */
  function brainLines(mapped) {
    var brain = brainModule();
    if (!brain || !mapped || !mapped.section ||
        !mapped.section.root) return [];
    var rootComp = mapped.section.root;
    var grid = cardGridOf(rootComp);
    var structure;
    if (grid) {
      structure = { kind: 'grid', cards: grid.cards.length,
        structural_containers: 2,
        tree: '1 parent container > heading first ' +
          'directly inside the same parent (no heading ' +
          'container) + 1 Grid container directly ' +
          'inside the parent > ' + grid.cards.length +
          ' card containers inside the grid; no nested ' +
          'wrapper before the cards, no container per row' };
    } else if (twoColumnCandidates(rootComp)[0]) {
      structure = { kind: 'two-column',
        structural_containers: 3,
        tree: '1 mother container (row) > 2 child ' +
          'containers directly inside it (left, right), ' +
          'total 3 containers, never 4, no wrapper ' +
          'between mother and children' };
    } else {
      structure = { kind: 'single',
        structural_containers: 1,
        tree: '1 mother container only, content ' +
          'directly inside it, no child containers, ' +
          'no wrapper container' };
    }
    return brain.brainLines(mapped, structure);
  }
  function designBlueprintModule() {
    if (root.PixelForgeDesignBlueprint) {
      return root.PixelForgeDesignBlueprint;
    }
    try {
      if (typeof require === 'function') {
        return require('./design-blueprint.js');
      }
    } catch (e) { /* browser script order provides it */ }
    return null;
  }
  /* Canonical Design Blueprint (PF7-046, cloning plan
   * Phase 1): three layers capture/blueprint/build-spec,
   * stable element IDs, per-property confidence and
   * evidence counts, deterministic measurement statement.
   * Derived from the same captured section the BUILD SPEC
   * and brain read, so all three agree. */
  function designBlueprintLines(mapped, sectionKey) {
    var mod = designBlueprintModule();
    if (!mod || !mapped || !mapped.section ||
        !mapped.section.root) return [];
    try {
      return mod.sectionLines(mapped.section,
        sectionKey, mapped);
    } catch (e) { return []; }
  }
  function measurementModule() {
    if (root.PixelForgeMeasurement) {
      return root.PixelForgeMeasurement;
    }
    try {
      if (typeof require === 'function') {
        return require('./measurement-hardening.js');
      }
    } catch (e) { /* browser script order provides it */ }
    return null;
  }
  /* Measurement hardening (PF7-047): layout intent,
   * visual style, pseudo, media and Elementor widths
   * summary after the Design Blueprint block. */
  function measurementLines(mapped) {
    var mod = measurementModule();
    if (!mod || !mapped || !mapped.section ||
        !mapped.section.root) return [];
    try { return mod.sectionLines(mapped.section); }
    catch (e) { return []; }
  }
  function brainUpgradeModule() {
    if (root.PixelForgeBrainUpgrade) {
      return root.PixelForgeBrainUpgrade;
    }
    try {
      if (typeof require === 'function') {
        return require('./brain-upgrade.js');
      }
    } catch (e) { /* browser script order provides it */ }
    return null;
  }
  /* Brain upgrade (PF7-048): tokens, layout translator,
   * widget mapper, compensation table and the layer
   * by layer exact pixel map after measurement. */
  function brainUpgradeLines(mapped, blueprint) {
    var mod = brainUpgradeModule();
    if (!mod || !mapped || !mapped.section ||
        !mapped.section.root) return [];
    try { return mod.sectionLines(mapped.section, blueprint || null); }
    catch (e) { return []; }
  }
  function capabilityModule() {
    if (root.PixelForgeCapability) {
      return root.PixelForgeCapability;
    }
    try {
      if (typeof require === 'function') {
        return require('./capability-engine.js');
      }
    } catch (e) { /* browser script order provides it */ }
    return null;
  }
  /* Capability decisions (PF7-049): per-widget decide
   * engine outcomes after Brain Upgrade. Breakpoint
   * knowledge retained: decisions are per device,
   * tablet 1024 and mobile 767 values stay in the
   * responsive steps of this guide. */
  function capabilityLines(mapped) {
    var mod = capabilityModule();
    var brain = brainUpgradeModule();
    if (!mod || !brain || !mapped || !mapped.section) {
      return [];
    }
    try {
      return mod.sectionLines(mapped.section,
        brain.mapWidget);
    } catch (e) { return []; }
  }
  function boxModelModule() {
    if (root.PixelForgeBoxModel) {
      return root.PixelForgeBoxModel;
    }
    try {
      if (typeof require === 'function') {
        return require('./box-model-audit.js');
      }
    } catch (e) { /* browser script order provides it */ }
    return null;
  }
  function cssMapModule() {
    if (root.PixelForgeCssMap) {
      return root.PixelForgeCssMap;
    }
    try {
      if (typeof require === 'function') {
        return require('./css-elementor-map.js');
      }
    } catch (e) { /* browser script order provides it */ }
    return null;
  }
  function buildRulesLines(blueprint) {
    var accuracy = accuracyModule();
    var detailAudit = detailAuditModule();
    var boxModel = boxModelModule();
    var boxModelBlock = boxModel
      ? boxModel.auditLines(blueprint || {})
      : ['**Box model hardening (PF7-034):** margin ' +
         'and padding on all four sides exact, authored ' +
         'vs computed stated, parent overflow flagged.'];
    var detailBlock = detailAudit
      ? detailAudit.detailLines(blueprint || {})
      : ['**Heading hierarchy (PF7-033):** exactly ONE ' +
         'H1 per page; a two-line/two-colour heading is ' +
         'ONE heading widget with a span inside, never ' +
         'two heading widgets.'];
    var accuracyBlock = accuracy
      ? accuracy.accuracyLines(blueprint || {})
      : ['**Verify loop (PF7-023):** diff under 1 ' +
         'percent excellent, 1 to 3 good, over 3 redo.'];
    var playbook = decisionPlaybookModule();
    var playbookBlock = playbook
      ? playbook.playbookLines()
      : ['**Decision playbook (PF7-040):** identify ' +
         'the section, measure HTML structure, authored ' +
         'CSS, computed boxes, then screenshot verify; ' +
         'animation timing measured per element, never ' +
         'one blanket value; lightweight output, minimal ' +
         'containers, no duplicate CSS, lazy images; ' +
         'verify loop redo over 3 percent diff.'];
    return [
      '**Build rules (read first):** For every element, first use Elementor and Elementor Pro native widget settings. ' +
      'Only where native settings cannot reach the source design, use the Custom CSS block given with that element, pasted into that widget under Advanced > Custom CSS. ' +
      'The Elementor HTML widget is never used and never recommended, because content inside it can only be edited by editing code. ' +
      'All headings, text, images, buttons and form fields stay editable in their widget Content settings. ' +
      'Every widget block below states what the widget can do, its known limits from the Elementor Brain Core, and why it was chosen, so no separate Elementor knowledge is needed to follow this guide. ' +
      'Values carry units and evidence labels (Source, Measured, Inferred, Not Detected); a Not Detected value was not determined from the capture and must not be invented.',
      '',
      '**Confidence gate (mandatory, PF7-022):** Never convert uncertain detection into confirmed Elementor instructions. 90-100%: verified instruction, build as stated. 70-89%: instruction with minor uncertainty noted; confirm flagged values against the source screenshot while building. 40-69%: needs visual verification, marked VERIFY FIRST; compare the source screenshot against the detected structure before building and build only what the screenshot confirms. 0-39%: do not generate confirmed instructions; the item is listed as Not Detected and needs an owner Section Map decision only. A value that was not captured is never shown as a measured value.',
      '',
      accuracyBlock.join('\n\n'),
      '',
      playbookBlock.join('\n'),
      '',
      detailBlock.join('\n'),
      '',
      boxModelBlock.join('\n'),
      '',
      '**CSS to Elementor translation (PF7-034):** layout is captured from the HTML structure first. Each section in part 08 states that structure, then a mapping table translating every applicable CSS declaration (padding, margin, gap, flex, grid, typography, surface) to its Elementor container/widget setting through the Brain Core: source CSS, Elementor setting, value, route. Follow the table row by row; native setting where the table says native, scoped gap Custom CSS only where the table says gap CSS because no native setting exists.',
      '',
      '**Layout discipline (standing rules, owner order 2026-12-12):**',
      '- SECTION-BY-SECTION IS THE PRIMARY BUILD STRUCTURE (owner order 2026-12-14): the prompt and build guide are organised section by section; build one section at a time from its own self-contained BUILD SPEC, container tree and measured values, verify it, then move to the next section. Inside each section every element keeps its exact pixel size, placement and spacing, nothing missed, with per-device values inside that section (tablet 1024, mobile 767, inactive defaults 880/1200/1366/2400 retained). The page is NEVER built as one layer; page layer totals, where stated, are one small reference line only, never the organising method and never a build instruction; never flatten sections into one layer or absolutely position the whole homepage.',
      '- Images: the measured aspect ratio is a hard constraint. Derive box height from box width through that ratio, set max-width and max-height to the measured box, and never stretch an image taller or wider than its measured box. A wide 16:9 image stays wide; the full image must remain visible exactly as the measured object-fit says.',
      '- Section side spacing: sections breathe. Keep the measured container max-width and left/right inset at every breakpoint; content is never made full-bleed edge to edge unless the section record says the source itself is full-bleed.',
      '- Vertical gaps: use the measured gap values named between stacked elements exactly. Do not substitute large approximate spacing; a small measured gap stays small.',
      '- Carousel behaviour is part of the design: capture and reproduce how it moves, not only how it looks: horizontal scroll or transform track, scroll-snap, arrows, dots, autoplay, drag/swipe, cards visible, peek of the next card, gap and loop, all at measured values with Not Detected where unknown. Everything visually on the page, its behaviour included, must be captured and rebuilt.',
      '- Column gap is mandatory and measured: every multi-column section record states the gap between columns in px, derived from the measured column positions even when the source declares no gap property. Set that exact gap on the Elementor row container; never collapse the measured column gap and never put the picture column and text column closer than measured.',
      '- Two-column sections keep their measured ratio: the section record states each column width in px and percent of the container, the column gap, and whether the columns are top-aligned or centre-aligned. Set the Elementor containers to those percentages; never let the image column swallow the text column or the text column swallow the image column, and never default to 50/50 when the measured ratio is different.',
      '- Container structure, section by section (exact tree): each section is ONE mother container. Two-column section = mother + TWO child containers directly inside it (left, right), total 3 containers, never 4, no extra wrapper container between mother and children. Single-column section = mother only, total 1. Each section record states the tree and count; follow it exactly.',
      '- Never add a wrapper container the tree does not state. Extra nesting beyond the stated count is a defect. On mobile the two child containers stack in the measured order stated in the section record.',
      '- Content width frame 1140px: Elementor full width work uses the 1140px default content width, and every section is designed inside that 1140 frame. When the source content width differs from 1140, each section record states explicit TARGET pixel values (source px -> target px table for column widths, gaps, image box, offsets, paddings and font sizes, and ready CSS already in target px). Build with the target px directly, exactly as stated; never recalculate the scaling ratio yourself, never use source px on the 1140 frame, and never substitute a default small gap or width for a stated target value. A measured gap over 64px is flagged LARGE GAP, DO NOT COLLAPSE, with its exact target value; large gaps are deliberate breathing space. Measured proportions are kept exactly and scaled values are labelled target, never presented as measured at 1140.',
      '- Card size sense: judge how big a card should be against the 1140 content frame, not against the capture screen. Sanity ranges inside the frame: a 3-column row near 360px per card, a 4-column row near 270px per card after gaps, a 2-column row near 560px per card. A card far outside its row share was oversized by the capture display; scale it by the section frame ratio. All cards in a row stay equal width and equal height.',
      '- Image crop honesty: every image record compares the rendered box aspect with the intrinsic image aspect and states object-fit and object-position. When the original shows the full image (matching aspect or object-fit contain), the rebuild must show the full image too, with a matching aspect-ratio box or contain; never crop the sides by forcing a wide image into a tall portrait box. When the original itself crops with cover, reproduce exactly that measured crop and no more.',
      '- Offset decorative layers are exact: where a coloured shape peeks out behind an image, the record states the offset on each axis, the right peek width, the bottom peek height, colour, radius and z-order behind the image. Build the offset shape first at the measured offset, then the image on top; a thick measured peek never becomes a thin line.',
      '- Visual QA self-check after every section: before moving to the next section, compare the built section with the measured values at the same viewport width. Image aspect within 2 percent, column ratio within 2 percent, offsets and gaps within 4px, font sizes exact, section padding exact. Anything outside tolerance is fixed immediately by returning to the measured value; a section is not done while a known mismatch remains.',
      '- Wide images stay short: a wide image (16:9 and similar) keeps its measured max-width, max-height and aspect-ratio box with the measured object-fit (contain shows the full image, cover fills and crops as measured, fill stretches with a distortion warning; one instruction per measured fit, never both), never rendered larger or taller than measured. Section content containers measured centred stay centred with equal left and right insets; never left-flush when the original is centred.',
      '- Section hierarchy: card, carousel, accordion and grid groups are Level 2 content groups inside a section, never Level 1 page sections without strong evidence (semantic boundary plus background transition). Sections marked CANDIDATE need visual verification before building as separate sections.',
      '- Cards and carousels: every card in a row or carousel is the same width and the same height, matching the measured card size and aspect ratio, so the row looks balanced. Cards never grow tall because one text is longer.',
      '- Long card text: cards keep their measured size and aspect ratio. If text exceeds the measured line count, truncate with ellipsis using line-clamp and add a See More / Read More toggle (label See More where the source uses See More, otherwise Read More; keep the exact source label where one was detected): pressing it expands that card accordion-style, taller, to show the full story readable inside the card, pressing it again collapses back to the measured size. The See More / Read More control is plain text only: no button background, no pill, no border, no shadow, just text sitting on the card background, and clicking the text itself expands the card. Style it as a text link at the measured colour and weight where captured, otherwise the section accent colour at semibold weight, cursor pointer, background transparent. Never make all cards tall to fit the longest text, and never rely on hover alone to reveal review text. Where the capture detected a See More or Read More control, reproduce it with its exact label; where text is long and no control was detected, still add the toggle and note it was added for fidelity. In Elementor use a toggle/accordion pattern for the full text, or scoped Custom CSS with a checkbox toggle where native widgets lack a read-more control; state which route was used, no custom JavaScript is assumed.',
      '- Limitation rule, same order for EVERY widget: (1) insert the native widget first and place the content basic (carousel slides, image, text, button, icon); (2) use the Elementor settings fully, size, margin, padding, gap, alignment, typography, background, per-corner radius, responsive per device, exact measured values, everything the settings can do; (3) only where the settings cannot reproduce the measured design same to same, at that named limitation, the prompt gives scoped Custom CSS for that widget or container under Advanced > Custom CSS (selector keyword), rewritten from the source, to close the remaining gap. Never start a widget with Custom CSS, never the HTML widget, content always stays editable in native fields.',
      '',
      '**Design knowledge (craft principles; measured values always win):**',
      '- Hierarchy first: eyebrow, heading, paragraph, action is one reading chain. Size, weight and colour steps between them are measured; keep the same relative steps so the eye lands in the same order.',
      '- Spacing rhythm: spacing follows a scale, not random values. Section padding is the largest step, block gaps smaller, element gaps smallest. When a measured value looks off-scale, trust the measurement; when a value is Not Detected, choose the nearest step of the measured scale instead of inventing a new one.',
      '- Alignment and measure: text blocks share edges or a centre axis; paragraph measure stays narrow enough for comfortable reading (the measured px), headings keep their measured line count. Ragged, stretched text is a defect, not a style.',
      '- Cards: consistent radius, border, shadow and inner padding across a row; content starts at the same inset in every card; media keeps its aspect ratio; equal height with truncation plus Read More for long text.',
      '- Colour and surface: one accent colour does the emphasis work (links, badge, key word in heading); backgrounds alternate in measured bands; hairline borders and soft shadows separate surfaces without heavy boxes. Never import another brand colours or fonts; only the measured palette and type of this source.',
      '- Motion and hover: subtle and purposeful. Hover changes colour or lifts slightly with the measured transition timing; entrance motion is one gentle reveal per section (fade, small upward travel, staggered cards) where measured, never animation on every element; respect prefers-reduced-motion.',
      '- Proportion and visual weight: an image column and a text column balance each other; the wider, heavier side is the measured one, and breathing space around the pair is part of the proportion. If the rebuild image feels heavier or taller than the source, its box grew or its crop changed; return to the measured ratio instead of shrinking the text to compensate. Measured values always win over this judgement.',
      '- Pixel distances: judge every gap against its neighbours. Equal gaps stay equal, grouped elements sit closer than separate groups, and nothing touches an edge the source kept clear. If the rebuild looks more spread out than the source, padding or margins were added somewhere; remove them back to the measured values.',
      '- Buttons, links, pills and badges keep their measured size: a small inline button stays small and inline, never stretched edge to edge across its container. Only a button measured as full width in the source is built full width. The Elementor button width setting must match the measured display behaviour; scoped Custom CSS closes the gap where native width settings cannot.',
      '- Review / testimonial card anatomy (when the card record shows this pattern, build it in this order): a coloured badge bar at the card top (icon + label), then the photo with side padding and rounded corners at its measured aspect ratio, then a name row with the rating pill (score + star) on the right, a muted date line, the review text truncated with ellipsis after the measured lines, and a star row with the source logo at the bottom. Every card in the carousel is the same size.',
      '- Badge bar attachment is part of the design: if the measured badge spans the full card width touching the card top edge, build it full-bleed flush to the card edges with radius ONLY on the top two corners and bottom corners 0, ready CSS border-radius: Rpx Rpx 0 0 where R is the measured card top radius, never an all-corner radius on an attached badge bar, and no side or top gaps; never turn it into a detached rounded pill floating inside the card with margins. If the measured badge is inset, keep exactly that inset. The card record states which one was measured.',
      '- Rating pill and inline badge alignment: the score text and star icon sit optically centred inside the pill background at the measured pill height, padding, line-height and radius. Build pills as a flex row with align-items: center and line-height 1 on the inner text, zero inner margins; text sitting high while the rounded background sits low is a defect. Scoped Custom CSS on the pill widget closes it where native settings misalign.',
      '- Badge bar presence is mandatory where captured: if the source card has a top badge bar, the rebuild must include it, full-bleed where measured full-bleed. It is a required element, never optional decoration to drop.',
      '- Tight card internal spacing: name to date and date to comment gaps are the measured px values named in the card record, nothing more. Zero default heading/paragraph margins inside cards; compact measured spacing stays compact.',
      '- Responsive build order: build desktop first at the measured values, then switch Elementor to Tablet device mode and set only the tablet values named in each section responsive steps, then Mobile device mode likewise. Never guess a breakpoint value; use the measured breakpoints and tested widths named in the prompt, and scoped Custom CSS media queries only where a section hits a native limitation.',
      '- Card width against the viewport: keep the measured card width relative to the viewport, especially on mobile. If the next card peeks in at the screen edge, keep that peek width; never widen the card to nearly full viewport width and lose the peek.',
      '- Every section and element is measured pixel by pixel: spacing, gaps between text blocks, font family, size, weight, line height and letter spacing, text colour, background colour, pattern, gradient or image, borders, corners and shadows. Reproduce the measured font, colour and spacing exactly per element; where a native widget control cannot express the measured design, use the scoped Custom CSS given with that widget or container.',
      '- Text measure and line count: every heading and paragraph record states its measured font size, its text measure (max-width / rendered width in px), its alignment, and how many lines it occupies at the capture viewport. The rebuild must occupy the same number of lines at the same viewport width: a heading measured on one line stays on one line, a paragraph measured as a narrow centred column of three lines stays that narrow column. If text wraps to a different line count, the container width or font size is wrong; set them to the measured values, never eyeball a close-enough size.',
      '- Section vertical rhythm: keep the measured section top and bottom padding and the measured gap between each stacked block (eyebrow to heading, heading to paragraph, paragraph to link or button) exactly. Compact measured spacing stays compact; do not add large default section padding or widget margins on top of it.',
      '- Section background: use the exact measured background colour or gradient for each section, band by band. Never substitute a tinted or theme-default background for a measured white or off-white band, and never merge two bands of different measured backgrounds into one.',
      '- Background effects are design: gradient glows, layered gradients and decorative background shapes are reproduced at their measured type, colour stops, positions, size and repeat, through native background settings where possible and scoped Custom CSS (Advanced > Custom CSS) where native cannot. A gradient is STATIC unless an animation was actually measured on it; never invent movement or keyframes, and never drop a gradient for a flat colour.',
      '- Element order is measured: each section record lists its blocks in measured top-to-bottom order. Build in exactly that order and never reorder blocks; a note measured below the button stays below the button.',
      '- Form layout is measured: fields side by side stay side by side on desktop at their measured widths and gap, stacked fields stay stacked, and a form measured bare on the section background is never wrapped in an invented card. Only a measured card surface is reproduced.',
      '- Badge pills stay pills: a measured pill badge (shape, border, background, padding, icon plus text inside) is built as a pill with its icon and text centred inside; never flatten it to a plain text line.',
      '- Ready-to-paste CSS, not improvisation: a general limitation rule is not enough, so every measured gap (gradient background, badge pill, form layout, offset decorative shape) carries a ready-to-paste scoped Custom CSS block labelled with its exact placement, which container or widget Advanced > Custom CSS it goes into and which class to add. Copy each block exactly; never improvise a substitute and never skip a named-limitation block, and never paste it before the widget settings above it are fully set. If a measured visual is missing in the rebuild, that is a defect: first check each CSS block was pasted in its labelled place.',
      '- Line count is a QA fail: if a heading or paragraph occupies a different number of lines than measured at the same viewport width, the section fails QA. Fix the text measure or font size to the measured values before moving on.',
      '- Eyebrow labels and decorative lines: a small-caps eyebrow label may carry short decorative lines either side of the text (pseudo-elements). Where the element record shows them, build both lines at the measured width, height, colour and gap from the text; do not drop them and do not replace them with a border on the whole block.',
      '',
      '**Elementor layout conventions (practice, not official rules; measured source values always win):**',
      '- These are conventions from common practice, not mandatory Elementor rules, and they vary with the design. Use them only as a fallback when a value is Not Detected and as a sanity range check; a measured source value always wins over every convention below.',
      '- Desktop means above 1024px; there is no separate frame size to match. What matters is content width and padding.',
      '- Site Settings > Layout: Content Width default 1140px, commonly set to 1200px or 1280px for large screens. Default breakpoints: Tablet 1024px, Mobile 767px; verify them in the target site settings before relying on them.',
      '- Hero section: container min-height 90vh or 100vh so the first view fills any screen, or 700-800px when a fixed height is needed; boxed content width in a Flexbox container.',
      '- Section vertical padding convention: desktop 80-120px, tablet 60-80px, mobile 40-60px; side padding on mobile 16-20px.',
      '- Inner gap convention: desktop 24-32px, mobile 16-20px.',
      '- Typography convention ranges: H1 desktop 56-72px, mobile 34-44px; body text 16-18px.',
      '- Preview check while building at three widths: 1440px, 1024px and 390px.',
      '- Design sanity ranges (distilled from 84 analysed brand design systems, awesome-design-md; sanity check only, measured source values always win, never copy another brand colours or fonts): spacing scales are built on 4px or 8px bases with steps 2, 4, 8, 12, 16, 24, 32, 48, 64, 96px; a measured gap far off this ladder is still built as measured, a Not Detected gap takes the nearest ladder step. Section vertical padding in analysed systems most often lands 64-96px desktop; card internal padding 24-32px; button padding about 8px vertical, 16px horizontal.',
      '- Radius sanity scale: 0, 2, 4, 6, 8, 12, 16, 24, 32px, then pill (half the element height, stated in px). Inputs and small controls usually 4-8px, cards 8-16px, large media 16-24px, buttons and badges often full pill. A measured radius outside this scale is built as measured; radius consistency across one row matters more than the exact step.',
      '- Shadow sanity levels: flat (no shadow) is a valid level; level 1 is a hairline lift (small offset, 3-6px blur, low alpha); level 2 floats panels (about 8px offset, 24px blur, layered with a tighter 2px/6px shadow); anything stronger is a deliberate measured effect, never added by default. Shadow colour is usually a tinted dark, not pure black at high alpha.',
      '- Type sanity scale: body text most often 14-18px (16px median), captions 12-14px, headings step up through 20, 24, 28, 32, 40, 48, 56px. Line height clusters near 1.4-1.5 for body, 1.1-1.25 for display headings, 1.0 for buttons. Display headings usually carry slight negative letter spacing (about -0.02em), body near 0, small-caps eyebrows positive. Measured type always wins.',
      '- Motion and hover sanity: hover most often changes background or text colour, adds underline on links, or lifts with shadow; pressed states may scale to about 0.95. Transitions where analysed sit near 150-400ms with ease timing; entrance motion is a gentle fade with small upward travel, one orchestrated reveal per section. Never invent motion the capture did not measure, and respect prefers-reduced-motion.',
      ''
    ];
  }


  /* Content replacement (PF7-020, owner order 2026-12-12):
   * design is copied exactly, content is adapted to the
   * target brand. Source text in this prompt is editable
   * placeholder content showing length and structure, never
   * copy to publish on the target site. Detected source
   * brand tokens, phones and emails form a REPLACE list. */
  function collectContentTexts(blueprint) {
    var texts = [];
    var roots = [];
    var page = (blueprint.pages && blueprint.pages[0]) || {};
    (page.sections || []).forEach(function (sec) {
      if (sec && sec.root) roots.push(sec.root);
      if (sec && sec.suggested_name) {
        texts.push(String(sec.suggested_name));
      }
    });
    [blueprint.header, blueprint.footer].forEach(
      function (part) {
        if (part && part.root) roots.push(part.root);
      });
    function walk(node, depth) {
      if (!node || depth > 40 || texts.length > 4000) return;
      ['text', 'alt', 'accessible_name', 'aria_label',
        'placeholder', 'href'].forEach(function (k) {
        if (node[k]) texts.push(String(node[k]));
      });
      (node.children || []).forEach(function (c) {
        walk(c, depth + 1);
      });
    }
    roots.forEach(function (r) { walk(r, 0); });
    return texts;
  }

  function detectBrandTokens(blueprint) {
    var src = blueprint.source || {};
    var texts = collectContentTexts(blueprint);
    var joined = texts.join('\n');
    var brands = [];
    function addBrand(v) {
      v = String(v || '').replace(/\s+/g, ' ').trim();
      if (v.length < 2 || v.length > 60) return;
      if (!brands.some(function (b) {
        return b.toLowerCase() === v.toLowerCase();
      })) brands.push(v);
    }
    /* Logo alt text is the strongest brand signal. */
    texts.forEach(function (t) {
      var m = t.match(/^(.{2,50}?)\s+(logo|brand)\b/i);
      if (m) addBrand(m[1]);
    });
    /* Title segments: "Page | Brand" / "Brand - Page". A
     * segment that also appears in body text is brand-like. */
    String(src.title || '').split(/[|\-–—:·]/)
      .map(function (x) { return x.trim(); })
      .filter(Boolean).forEach(function (seg) {
        var words = seg.split(/\s+/);
        if (words.length <= 5 &&
            joined.toLowerCase().indexOf(
              seg.toLowerCase()) !== -1) addBrand(seg);
        /* Short all-caps token in title, e.g. MTS. */
        words.forEach(function (w) {
          if (/^[A-Z][A-Z0-9]{1,9}$/.test(w) &&
              new RegExp('\\b' + w + '\\b').test(joined)) {
            addBrand(w);
          }
        });
      });
    var phones = [];
    (joined.match(/(\+?\d[\d\s().-]{6,}\d)/g) || [])
      .forEach(function (raw) {
        var digits = raw.replace(/\D/g, '');
        if (digits.length < 7 || digits.length > 15) return;
        var v = raw.replace(/\s+/g, ' ').trim();
        if (phones.indexOf(v) === -1) phones.push(v);
      });
    var emails = [];
    (joined.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || [])
      .forEach(function (v) {
        if (emails.indexOf(v) === -1) emails.push(v);
      });
    return { brands: brands.slice(0, 12),
      phones: phones.slice(0, 12),
      emails: emails.slice(0, 12) };
  }

  function collectContentBlocks(blueprint) {
    var blocks = [];
    var seen = {};
    function add(location, node) {
      var text = String((node && node.text) || '')
        .replace(/\s+/g, ' ').trim();
      if (text.length < 2 || blocks.length >= 60) return;
      var key = location + '|' + text.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      blocks.push({ location: location,
        type: String(node.type || 'text'),
        text: text.slice(0, 200) });
    }
    function walk(location, node, depth) {
      if (!node || depth > 40) return;
      add(location, node);
      (node.children || []).forEach(function (c) {
        walk(location, c, depth + 1);
      });
    }
    var page = (blueprint.pages && blueprint.pages[0]) || {};
    (page.sections || []).forEach(function (sec, i) {
      if (sec && sec.root) {
        walk(sec.suggested_name ||
          ('Section ' + (i + 1)), sec.root, 0);
      }
    });
    if (blueprint.header && blueprint.header.root) {
      walk('Header', blueprint.header.root, 0);
    }
    if (blueprint.footer && blueprint.footer.root) {
      walk('Footer', blueprint.footer.root, 0);
    }
    return blocks;
  }

  function contentReplacementLines(ctx) {
    var found = detectBrandTokens(ctx.blueprint);
    var target = String((ctx.options &&
      ctx.options.target_brand_name) || '')
      .replace(/\s+/g, ' ').trim().slice(0, 120);
    var targetLabel = target ||
      'the target site name (the target box was left ' +
      'empty: read the name from your own target site ' +
      'title and logo, and use that everywhere)';
    var lines = [
      '**Content replacement (standing rule, owner order 2026-12-12):**',
      '- Design is copied exactly; content is adapted to the target brand. Every source heading, paragraph, button label, alt text and link text in this prompt is editable placeholder content showing the measured length, line count and structure. It is NOT copy to publish on the target site.',
      '- Replace source brand names, company references, phone numbers, emails, addresses and city/service-area references with the target site brand and content wherever they appear, including headings, badges, logo alt text, footer text and form placeholders.',
      '- Never publish source brand text on the target site. Before finishing, search the built page for every REPLACE token below; zero matches is the pass condition.',
      '- Where the target content is not yet known, keep the structure and use clearly marked placeholder text (for example [Target brand], [Target phone]) of about the same length and the same line count as the measured source text, so the layout does not shift when real content arrives. Do not leave source text in place as the placeholder.',
      '- Existing text already on the target page is not preserved by default: if it conflicts with the measured structure, rewrite it to fit the structure with target-brand wording. Keeping old target text that breaks line count or length is a defect, and keeping source text is a defect.'
    ];
    lines.push('- REPLACE list detected in this capture ' +
      '(source tokens, replace every occurrence):');
    if (found.brands.length) {
      lines.push('  - Brand / company names: ' +
        found.brands.map(function (b) {
          return '"' + b + '"';
        }).join(', '));
    } else {
      lines.push('  - Brand / company names: Not Detected ' +
        'in capture; still replace any source brand ' +
        'reference found while building.');
    }
    if (found.phones.length) {
      lines.push('  - Phone numbers: ' +
        found.phones.join(', '));
    }
    if (found.emails.length) {
      lines.push('  - Emails: ' + found.emails.join(', '));
    }
    lines.push('- Target brand / domain entered by the ' +
      'owner: ' + (target ? '"' + target + '"' :
      'not entered. Use the target site name from your ' +
      'own site (its title and logo) as the target brand ' +
      'everywhere below.'));
    lines.push('');
    lines.push('**Content Rewrite form (fill every row ' +
      'before building):** rewrite each source content ' +
      'block for ' + targetLabel + '. Same meaning, same ' +
      'approximate length and same line count as the ' +
      'source text. Replace the source brand name with ' +
      'the target name everywhere it appears. Phone and ' +
      'email become target placeholders ([Target phone], ' +
      '[Target email]) unless the target values are ' +
      'known. Build with the rewritten text, never the ' +
      'source text.');
    lines.push('');
    lines.push('| # | Where | Source text | Rewrite ' +
      'instruction |');
    lines.push('|---|---|---|---|');
    var blocks = collectContentBlocks(ctx.blueprint);
    if (!blocks.length) {
      lines.push('| 1 | Page | Not Detected | Rewrite ' +
        'any source text found while building for ' +
        targetLabel + ', same length and line count. |');
    }
    blocks.forEach(function (b, i) {
      function cell(v) {
        return String(v).replace(/\|/g, '/')
          .replace(/\n/g, ' ');
      }
      lines.push('| ' + (i + 1) + ' | ' +
        cell(b.location) + ' (' + cell(b.type) + ') | ' +
        cell(b.text) + ' | Rewrite for ' +
        cell(targetLabel) + ': same meaning, about ' +
        b.text.length + ' characters, same line count; ' +
        'source brand becomes target name; phone/email ' +
        'become [Target phone] / [Target email]. |');
    });
    lines.push('');
    return lines;
  }

  function guideTitleLines(ctx, kind) {
    var blueprint = ctx.blueprint;
    var titles = {
      main: '# PixelForge Main Page Master Build Prompt',
      header: '# PixelForge Header Builder Guide',
      footer: '# PixelForge Footer Builder Guide',
      section: '# PixelForge Section Build Prompt'
    };
    var lines = [titles[kind], ''];
    /* Section, header and footer prompts already carry
     * the STRICT RULE at the top of the BUILD SPEC box;
     * state it once. Main prompt states it here. */
    if (kind === 'main') {
      lines.push(STRICT_RULE_LINE);
      lines.push('');
    }
    lines.push('Source: ' + safeExportUrl(ctx.src.url));
    if (ctx.src.title) lines.push('Page title: ' + ctx.src.title);
    lines.push('Capture ID: ' + (blueprint.capture_id || ''));
    if (blueprint.captured_at) {
      lines.push('Captured: ' + blueprint.captured_at);
    }
    lines.push('Generated: ' + ctx.now.toISOString());
    if (kind === 'main') {
      var typeCounts = {};
      ctx.sections.forEach(function (sec) {
        typeCounts[sec.type] = (typeCounts[sec.type] || 0) + 1;
      });
      var typeSummary = Object.keys(typeCounts).map(
        function (t) { return typeCounts[t] + ' ' + t; })
        .join(', ');
      if (ctx.options.body_only) {
        lines.push('Page type: page with ' +
          ctx.sections.length + ' body sections' +
          (typeSummary ? ' (' + typeSummary + ')' : '') +
          '. Header and footer are excluded from this Full ' +
          'Page prompt; they are separate scans only (Scan ' +
          'Header / Scan Footer) and are not counted here.');
        lines.push('Scope: page body sections only. Do not ' +
          'build a header or footer from this prompt.');
      } else {
        lines.push('Page type: page with ' +
          ctx.sections.length + ' body sections' +
          (typeSummary ? ' (' + typeSummary + ')' : '') +
          (ctx.plan.header
            ? ', plus a separate header (own guide: ' +
              ctx.filenames.header + ')'
            : ', no header captured') +
          (ctx.plan.footer
            ? ' and a separate footer (own guide: ' +
              ctx.filenames.footer + ')'
            : ', no footer captured') + '.');
        lines.push('Export set: this Main Page guide, the ' +
          'Header Builder Guide (' + ctx.filenames.header +
          '), the Footer Builder Guide (' +
          ctx.filenames.footer +
          '), and the Asset Library manifest (' +
          ctx.filenames.manifest_json + ' / ' +
          ctx.filenames.manifest_csv + '). Each guide is ' +
          'self-contained for its part.');
      }
    } else {
      lines.push('This guide is independently usable: it ' +
        'contains everything captured for the ' + kind +
        ' and does not require the Main Page guide. Asset ' +
        'records named here resolve to the Asset Library ' +
        'manifest (' + ctx.filenames.manifest_json + ').');
    }
    lines.push('');
    buildRulesLines(ctx.blueprint).forEach(function (l) { lines.push(l); });
    contentReplacementLines(ctx).forEach(function (l) {
      lines.push(l);
    });
    return lines;
  }

  function bpValueOf(ctx, key) {
    var modes = (ctx.pack.breakpoints &&
      ctx.pack.breakpoints.modes) || {};
    var m = modes[key];
    if (!m) return '';
    if (m.value) return m.value + ' px';
    if (m.max_width) return m.max_width + ' px';
    if (m.min_width) return m.min_width + ' px';
    return '';
  }

  /* Pack identity plus target-environment honesty, repeated in
   * every guide so each file stands alone. */
  function targetHonestyLines(ctx) {
    var blueprint = ctx.blueprint;
    var lines = [];
    packIdentityLines(ctx.pack, blueprint.elementor_environment)
      .forEach(function (l) { lines.push(l); });
    var targetEnv = blueprint.elementor_environment || {};
    var targetFields = targetEnv.fields || {};
    function targetField(name) {
      return targetFields[name] ? targetFields[name].value : null;
    }
    function targetFieldSource(name) {
      return targetFields[name] ? targetFields[name].source
        : 'not-detected';
    }
    if (targetEnv.source === 'user-declared' ||
        targetEnv.source === 'detected' ||
        targetEnv.source === 'declared-and-detected') {
      var sourceLabel = targetEnv.source === 'user-declared'
        ? 'user-declared, not detected'
        : targetEnv.source === 'detected'
          ? 'detected on the user-designated page'
          : 'user-declared plus detected on the ' +
            'user-designated page, sources kept separate';
      lines.push('- Target environment (' + sourceLabel +
        '): Elementor ' +
        (targetField('elementor_version') || 'version unknown') +
        ', Elementor Pro ' +
        (targetField('elementor_pro') || 'unknown') +
        ' (' + targetFieldSource('elementor_pro') + ')' +
        (targetField('elementor_pro_version')
          ? ' ' + targetField('elementor_pro_version') : '') +
        ', Custom CSS ' +
        (targetField('custom_css') || 'unknown') +
        ', Theme Builder ' +
        (targetField('theme_builder') || 'unknown') +
        ' (' + targetFieldSource('theme_builder') + ')' +
        ', editor mode ' +
        (targetField('editor_mode') || 'unknown') +
        ' (' + targetFieldSource('editor_mode') + ')' +
        '. Declared facts were supplied by the user and were ' +
        'not detected; detected facts are presence observed ' +
        'on the designated page only, never a full registry, ' +
        'version, licence, breakpoint-enablement or Custom ' +
        'CSS claim.');
      var detection = targetEnv.detection;
      if (detection && detection.observed_widgets &&
          detection.observed_widgets.length) {
        lines.push('- Widgets observed rendered on the ' +
          'designated page (available there; not the full ' +
          'registry, and widgets not observed are Not ' +
          'Detected, not absent): ' +
          detection.observed_widgets.map(function (w) {
            return w.slug + ' (' + w.origin + ')';
          }).join(', ') + '.');
      }
      if (detection && detection.suggestions &&
          detection.suggestions.length) {
        detection.suggestions.forEach(function (sug) {
          lines.push('- Detection suggestion (not a ' +
            'detected fact): ' + sug);
        });
      }
      (targetEnv.conflicts || []).forEach(function (c) {
        lines.push('- Target source conflict (' + c.field +
          ', winning source ' + c.winning_source + '): ' +
          c.detail);
      });
      var declaredBps = targetField('enabled_breakpoints');
      if (declaredBps) {
        lines.push('- Declared target breakpoints: ' +
          Object.keys(declaredBps).map(function (mode) {
            var b = declaredBps[mode];
            return mode + ' ' + (b.enabled
              ? 'enabled' + (b.value ? ' at ' + b.value + ' px' : '')
              : 'disabled');
          }).join(', ') + ' (user-declared' +
          (targetEnv.breakpoints_complete
            ? ', complete set declared' : '') + ').');
      } else {
        lines.push('- Target breakpoints were not declared; ' +
          'the baseline device model stays unverified for ' +
          'the target. Confirm which devices are enabled on ' +
          'the destination site and at what values. Scoped-' +
          'media-query recommendations in this guide stay ' +
          'valid regardless of device enablement.');
      }
      (targetEnv.warnings || []).forEach(function (w) {
        lines.push('- Target warning: ' + w);
      });
    } else {
      lines.push('- Target environment: not declared and not ' +
        'detected. Before building, confirm on the ' +
        'destination site: Elementor version, whether ' +
        'Elementor Pro is present, which breakpoints are ' +
        'enabled and at what values, whether Custom CSS is ' +
        'available, whether Theme Builder is available, and ' +
        (currentModel === 'atomic'
          ? 'whether the Atomic editor is enabled '
          : 'whether the classic editor is in use ') +
        '(this guide assumes classic containers and widgets, ' +
        'unverified for the target). Every Pro widget, ' +
        'Custom CSS block, Motion Effects setting, Theme ' +
        'Builder instruction and breakpoint value in this ' +
        'guide is unverified for the target until then, with ' +
        'the fallback named per element. The baseline ' +
        'Brain Core inventory is not a live inspection ' +
        'of the destination site. Scoped-media-query ' +
        'recommendations stay valid regardless of device ' +
        'enablement.');
    }
    if (ctx.plan.mapping_decisions &&
        ctx.plan.mapping_decisions.atomic_warning) {
      lines.push('- Atomic editor warning: ' +
        ctx.plan.mapping_decisions.atomic_warning.detail);
    }
    return lines;
  }

  function screenshotEntries(blueprint) {
    var shots = blueprint && blueprint.screenshots;
    return shots && Array.isArray(shots.entries)
      ? shots.entries : [];
  }

  function screenshotFileName(entry) {
    var base = String(entry.id || entry.type || 'shot')
      .replace(/[^a-zA-Z0-9._-]+/g, '-');
    return 'screenshots/' + base + '.png';
  }

  /* Screenshot reference lines. filter: null (all), 'header' or
   * 'footer'. bytesIncluded: true when the caller bundled image
   * bytes for captured entries, false for metadata-only. */
  function screenshotReferenceLines(ctx, filter) {
    var blueprint = ctx.blueprint;
    var entries = screenshotEntries(blueprint).filter(
      function (e) {
        if (!filter) return true;
        return e.type === filter ||
          (e.section_id && String(e.section_id)
            .indexOf(filter) !== -1);
      });
    var lines = [];
    if (!entries.length) {
      lines.push('- Screenshot references: Not Detected. No ' +
        (filter ? filter + ' ' : '') +
        'screenshot evidence was captured with this ' +
        'Blueprint; compare the clone against the live ' +
        'source page at the tested widths.');
      return lines;
    }
    var bytes = ctx.screenshotBytes || {};
    var capturedEntries = entries.filter(function (e) {
      return e.status === 'captured';
    });
    if (capturedEntries.length) {
      lines.push('- Screenshot evidence captured: ' +
        capturedEntries.map(function (e) {
          return e.type +
            (e.section_id ? ' (' + e.section_id + ')' : '') +
            ' via ' + (e.method || 'not recorded');
        }).join(', ') + '.');
    }
    entries.forEach(function (e) {
      var label = '- **' + (e.id || e.type) + '** ' + e.type +
        (e.section_id ? ' (section ' + e.section_id + ')' : '') +
        (e.width ? ' at ' + e.width + 'px width' : '') +
        (e.state ? ', state ' + e.state : '') +
        ', method ' + (e.method || 'not recorded');
      if (e.status === 'captured') {
        if (bytes[e.id]) {
          label += ': image bytes included in the export ' +
            'bundle as ' + screenshotFileName(e) + '.';
        } else {
          label += ': captured; image bytes are stored in ' +
            'the PixelForge extension IndexedDB on the ' +
            'capture device and are not inside this guide. ' +
            'Download the export bundle from the popup to ' +
            'include them, or compare against the source page.';
        }
      } else if (e.status === 'captured-not-stored') {
        label += ': captured but not stored (' +
          (e.reason || 'storage budget') +
          '); no image bytes exist to bundle.';
      } else {
        label = '- Screenshot Not Detected: ' + e.type +
          (e.section_id ? ' (' + e.section_id + ')' : '') +
          ' - ' + (e.reason || 'no reason recorded') +
          ' [entry ' + (e.id || 'no id') + ', method ' +
          (e.method || 'not recorded') + ']';
      }
      if (e.seams && e.seams.length) {
        label += ' Stitched capture with marked seams; treat ' +
          'seam lines as capture artifacts, not design.';
      }
      if (e.normalization) {
        var n = e.normalization;
        var facts = [];
        if (n.fonts_wait) facts.push('fonts wait ' + n.fonts_wait);
        if (n.images_wait) {
          facts.push('images wait ' + n.images_wait);
        }
        if (n.animation_state) {
          facts.push('animation state ' + n.animation_state);
        }
        if (facts.length) {
          label += ' Normalization: ' + facts.join(', ') + '.';
        }
      }
      lines.push(label);
    });
    /* Section screenshot_ref resolution. */
    var ids = {};
    screenshotEntries(blueprint).forEach(function (e) {
      if (e.id) ids[e.id] = true;
    });
    var unresolved = [];
    ctx.sections.forEach(function (sec) {
      if (sec.screenshot_ref && !ids[sec.screenshot_ref]) {
        unresolved.push(sec.id + ' -> ' + sec.screenshot_ref);
      }
    });
    if (unresolved.length) {
      lines.push('- Unresolved section screenshot references ' +
        '(named, never hidden): ' + unresolved.join(', ') +
        '. Those sections have no stored shot under that id.');
    }
    return lines;
  }

  /* Asset subset for one guide location, full record lines,
   * reuse cross-referenced to the manifest and other guides. */
  function assetSubsetLines(ctx, location) {
    var blueprint = ctx.blueprint;
    var lines = [];
    lines.push('- ' + assetSummaryLine(blueprint));
    var assets = Array.isArray(blueprint.assets)
      ? blueprint.assets : [];
    var records = assets.filter(function (a) {
      return a && a.asset_id;
    });
    var subset = records.filter(function (record) {
      return (record.used_in || []).some(function (usage) {
        return usage.location === location;
      });
    });
    if (!subset.length) {
      lines.push('- No ' + location + ' assets were recorded ' +
        'in the asset library (Not Detected for this ' +
        'location). The full library is in the manifest (' +
        ctx.filenames.manifest_json + '); if the ' + location +
        ' design needs media, add your own files and confirm ' +
        'their licence yourself.');
      return lines;
    }
    lines.push('- ' + subset.length + ' asset(s) used in the ' +
      location + '. For each: confirm authorization ' +
      '(licence unknown), upload your own copy to the Media ' +
      'Library, never hotlink the source URL. Every id below ' +
      'resolves to a manifest entry with the same id.');
    subset.forEach(function (record) {
      assetRecordLines(record).forEach(function (l) {
        lines.push(l);
      });
      var others = (record.used_in || [])
        .map(function (u) { return u.location; })
        .filter(function (loc, i, arr) {
          return loc !== location && arr.indexOf(loc) === i;
        });
      if (others.length) {
        lines.push('  - Reused outside the ' + location +
          ' (' + others.join(', ') +
          '); upload one copy and reuse it in both places. ' +
          'Full record in the manifest under ' +
          record.asset_id + '.');
      }
    });
    return lines;
  }

  function limitationsLines(ctx, scope) {
    var blueprint = ctx.blueprint;
    var lines = [];
    mappingSummaryLines(ctx.plan).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    cssTranslationSummaryLines(ctx.plan).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    lines.push('**Limitations found during capture and mapping**');
    (blueprint.limitations || []).forEach(function (l) {
      lines.push('- ' + l);
    });
    if (blueprint.capture_qa && blueprint.capture_qa.checks) {
      var families = [
        ['Capture QA self-checks', null],
        ['Mapping QA self-checks', 'mapping_counts'],
        ['Asset QA self-checks', 'asset_counts'],
        ['CSS QA self-checks', 'css_counts']
      ];
      families.forEach(function (fam) {
        var counts;
        if (!fam[1]) {
          counts = { pass: 0, fail: 0, 'not-applicable': 0 };
          (blueprint.capture_qa.checks || []).forEach(
            function (c) {
              if (c.group !== 'mapping' && c.group !== 'css' &&
                  c.group !== 'assets' &&
                  counts[c.status] !== undefined) {
                counts[c.status]++;
              }
            });
          if (!counts.pass && !counts.fail &&
              !counts['not-applicable']) return;
        } else {
          counts = blueprint.capture_qa[fam[1]];
          if (!counts) return;
        }
        lines.push('- ' + fam[0] + ': ' + counts.pass +
          ' pass, ' + counts.fail + ' fail, ' +
          counts['not-applicable'] +
          ' not-applicable (per-check detail in the ' +
          'Blueprint capture_qa record). Failures also ' +
          'appear above as limitations.');
      });
    }
    var addonSummary = ctx.plan.addon_summary ||
      (ctx.plan.mapping_decisions &&
       ctx.plan.mapping_decisions.addon_summary);
    if (addonSummary) {
      if (!addonSummary.recommendation_count) {
        lines.push('- Addon dependencies: none. Native ' +
          'coverage was sufficient on this page, so no addon ' +
          'recommendation is made and no dependency is ' +
          'introduced.');
      } else {
        lines.push('- Addon dependency summary: ' +
          addonSummary.recommendation_count +
          ' justified recommendation(s), ' +
          addonSummary.dependency_count +
          ' dependency slot(s); ' + addonSummary.detail + '.');
        (ctx.plan.decisions || []).forEach(function (d) {
          if (!d.addon_justification) return;
          var a = d.addon_justification;
          lines.push('  - ' + a.catalogue_id + ' (' +
            d.id + '): ' + a.category + ' for ' +
            a.feature_needed + '; gap: ' + a.capability_gap +
            '; no-addon fallback: ' + a.fallback +
            '; pack slot "' +
            (a.pack_consistency
              ? a.pack_consistency.recommended_pack_slot
              : 'unknown') + '".');
        });
      }
    }
    ctx.plan.limitations.forEach(function (l) {
      lines.push('- Mapping note: ' + l);
    });
    if (scope === 'main' && !ctx.options.body_only) {
      if (!ctx.plan.header) {
        lines.push('- No header was captured for this page; ' +
          'the Header Builder Guide states Not Detected. ' +
          'Build the header from the target site existing ' +
          'Theme Builder header or capture it with Scan ' +
          'Header.');
      }
      if (!ctx.plan.footer) {
        lines.push('- No footer was captured for this page; ' +
          'the Footer Builder Guide states Not Detected.');
      }
    }
    lines.push('- Form backends, logins, checkout and search ' +
      'behaviour are never cloned; only the front end look ' +
      'is rebuilt.');
    lines.push('- Complex JavaScript animation, canvas and ' +
      'WebGL effects are approximated or left out; they are ' +
      'flagged where detected.');
    var interactions = blueprint.interactions;
    if (interactions && interactions.status === 'captured' &&
        interactions.item_count) {
      var kinds = Object.keys(interactions.counts_by_kind || {})
        .map(function (k) {
          return interactions.counts_by_kind[k] + ' ' + k;
        }).join(', ');
      lines.push('- Interaction inventory from capture: ' +
        kinds + '. The mobile/tablet menu is auto-captured ' +
        'during Responsive Scan by clicking only the ' +
        'identified toggle; other open states are captured ' +
        'when the user opens them by hand (Capture Open ' +
        'State). Verify any state listed as not captured in ' +
        'responsive_capture.open_states against the source ' +
        'manually.');
      autoMenuLines(blueprint).forEach(function (l) {
        lines.push(l);
      });
      (interactions.libraries || []).forEach(function (lib) {
        lines.push('- Animation library present on the ' +
          'source: ' + lib.name + ' (presence evidence only; ' +
          'recreate the motion with native Elementor ' +
          'entrance animations or Motion Effects where ' +
          'possible, do not assume identical choreography).');
      });
    }
    var overlays = blueprint.overlays;
    if (overlays && overlays.count) {
      lines.push('- Third party overlays detected and ' +
        'inventoried separately from page sections: ' +
        overlays.items.map(function (o) { return o.kind; })
          .join(', ') +
        '. Do not rebuild cookie banners or chat widgets ' +
        'as page sections; use the target site consent and ' +
        'chat tools.');
    }
    /* Confidence by section and evidence classes. */
    var conf = blueprint.confidence_summary;
    if (conf) {
      var bits = [];
      ['high', 'medium', 'low', 'not_detected'].forEach(
        function (k) {
          if (typeof conf[k] === 'number') {
            bits.push(k.replace('_', ' ') + ' ' + conf[k]);
          }
        });
      if (bits.length) {
        lines.push('- Confidence summary (component counts): ' +
          bits.join(', ') + '.');
      }
    }
    ctx.sections.forEach(function (sec) {
      lines.push('- Section confidence: ' +
        (sec.suggested_name || sec.type || sec.id) + ' ' +
        (sec.confidence_level || sec.confidence ||
          'Not Detected') +
        (typeof sec.confidence === 'number'
          ? ' (' + sec.confidence + ')' : '') + '.');
    });
    return lines;
  }

  /* PF7-016 compact JSON spec summary: counts and key
   * measurements, prose in this prompt is derived from the
   * same records, verification compares against this table. */
  function jsonSpecLines(ctx) {
    var sections = ctx.sections || [];
    var spec = { sections: [], totals: { sections: 0,
      candidate_sections: 0, images: 0, cards: 0,
      carousels: 0 } };
    sections.forEach(function (sec, i) {
      var images = [], cards = 0, carousels = 0;
      walk(sec.root, function (comp) {
        if (isImageComp(comp)) {
          var b = comp.bbox || {};
          var st = comp.styles || {};
          images.push({ w: b.width || null,
            h: b.height || null,
            aspect: b.width && b.height
              ? Math.round(b.width / b.height * 100) / 100
              : null,
            object_fit: st['object-fit'] || null });
        }
        if (comp.type === 'card') cards++;
        if (comp.type === 'carousel') carousels++;
      });
      var candidate = !!(sec.boundary &&
        sec.boundary.candidate);
      spec.sections.push({ index: i + 1,
        name: sec.suggested_name || sec.type || 'section',
        type: sec.type || 'section',
        score: sec.boundary &&
          typeof sec.boundary.score === 'number'
          ? sec.boundary.score : null,
        candidate: candidate,
        width: sec.bbox ? sec.bbox.width : null,
        height: sec.bbox ? sec.bbox.height : null,
        images: images, cards: cards,
        carousels: carousels });
      spec.totals.sections++;
      if (candidate) spec.totals.candidate_sections++;
      spec.totals.images += images.length;
      spec.totals.cards += cards;
      spec.totals.carousels += carousels;
    });
    return ['- JSON spec summary (compact, measured records ' +
      'only; the prose above is derived from these same ' +
      'records, verify the rebuild against this table):',
      '```json', JSON.stringify(spec), '```'];
  }

  function checklistLines(ctx, scope) {
    var blueprint = ctx.blueprint;
    var lines = [];
    lines.push('Build in this order, then run the visual QA ' +
      'checklist. Do not call it done from the editor alone; ' +
      'compare against the source at the tested widths.');
    lines.push('');
    if (scope === 'main' && ctx.options.body_only) {
      lines.push('1. Set up the page (template, Kit globals) ' +
        'from parts 01 and 02.');
      lines.push('2. Build each body section in part 06 ' +
        'order, widgets from part 08, assets from part 12. ' +
        'Header and footer are not part of this prompt.');
      lines.push('3. Apply tablet and mobile instructions ' +
        'from part 16 at the target breakpoints.');
      lines.push('4. Paste only the documented Custom CSS ' +
        'blocks (part 15 index) into their named elements.');
    } else if (scope === 'main') {
      lines.push('1. Set up the page (template, Kit globals) ' +
        'from parts 01 and 02.');
      lines.push('2. Build the header from the Header ' +
        'Builder Guide (' + ctx.filenames.header +
        ') as a Theme Builder template.');
      lines.push('3. Build each body section in part 06 ' +
        'order, widgets from part 08, assets from part 12.');
      lines.push('4. Apply tablet and mobile instructions ' +
        'from part 16 at the target breakpoints.');
      lines.push('5. Build the footer from the Footer ' +
        'Builder Guide (' + ctx.filenames.footer + ').');
      lines.push('6. Paste only the documented Custom CSS ' +
        'blocks (part 15 index) into their named elements.');
    } else if (scope === 'section') {
      lines.push('1. Add one top level Flexbox Container ' +
        'for this section where it belongs on the page.');
      lines.push('2. Build the container hierarchy, then ' +
        'the elements in order, content in native fields. ' +
        'Image boxes first, decorative layers behind them, ' +
        'images placed last.');
      lines.push('3. Upload the section assets from the ' +
        'manifest subset and point the widgets at your copies.');
      lines.push('4. Paste only the documented Custom CSS ' +
        'blocks into their named elements.');
      lines.push('5. Check tablet and mobile behaviour at ' +
        'the tested widths.');
    } else {
      lines.push('1. Create the Theme Builder ' + scope +
        ' template and set the display condition.');
      lines.push('2. Build the container hierarchy, then ' +
        'the elements in order, content in native fields.');
      lines.push('3. Upload the ' + scope +
        ' assets from the manifest subset and point the ' +
        'widgets at your copies.');
      lines.push('4. Paste only the documented Custom CSS ' +
        'blocks into their named elements.');
      lines.push('5. Check tablet and mobile behaviour, ' +
        'including the menu state, at the tested widths.');
    }
    lines.push('');
    lines.push('**Visual QA checklist**');
    var checklistWidths = qaChecklistWidths(blueprint);
    if (checklistWidths.length) {
      lines.push('- [ ] Compare the clone against the source ' +
        'at the widths actually tested (' +
        checklistWidths.join(', ') + ' px; confirmed ' +
        'authored thresholds are checked one pixel either ' +
        'side as well), section by section. No other width ' +
        'was tested, so do not treat an untested width as ' +
        'verified.');
    } else {
      lines.push('- [ ] Responsive widths: Not Detected. No ' +
        'test width was measured in this capture, so ' +
        'compare the clone against the source by eye at ' +
        'widths you choose and run Responsive Scan before ' +
        'calling responsive behaviour done.');
    }
    lines.push(ctx.options.body_only
      ? '- [ ] At each checked width, confirm grid/flex ' +
        'stacking, typography and image crop match the ' +
        'observed change records.'
      : '- [ ] At each checked width, confirm the ' +
        'header navigation mode, grid/flex stacking, ' +
        'typography, image crop and footer stacking match ' +
        'the observed change records.');
    lines.push('- [ ] Check hover and focus states of ' +
      'buttons, links, cards and menu items against the ' +
      'source.');
    lines.push('- [ ] Check spacing: section padding, gaps ' +
      'and margins at every breakpoint in the per device ' +
      'tables.');
    lines.push('- [ ] Open every widget and confirm the ' +
      'content (text, image, link, form fields) is ' +
      'editable in its Content tab.');
    lines.push('- [ ] Confirm every element in the ' +
      'Navigator tree is a native container or a native ' +
      'widget from the classic whitelist, with content ' +
      'editable in its Content tab.');
    if (scope === 'main' || scope === 'footer') {
      lines.push('- [ ] Test the form with a real ' +
        'submission to the chosen backend.');
    }
    lines.push('- [ ] Confirm no asset is hotlinked from ' +
      'the source; every image, font and icon points at ' +
      'your uploaded copy.');
    return lines;
  }

  function partHeading(lines, index, override) {
    lines.push('## ' + (override || MAIN_PARTS[index]));
    lines.push('');
  }

  function mainGuideLines(ctx) {
    var blueprint = ctx.blueprint;
    var plan = ctx.plan;
    var lines = guideTitleLines(ctx, 'main');

    /* 01 Source Website Analysis */
    partHeading(lines, 0);
    lines.push('- Source URL: ' + safeExportUrl(ctx.src.url) +
      ' (token-bearing parameters, if any, were stripped by ' +
      'the privacy rules and are never restored).');
    lines.push('- Page title: ' +
      (ctx.src.title || 'Not Detected'));
    lines.push('- Capture date/time: ' +
      (blueprint.captured_at || 'Not Detected') +
      '; capture ID ' + (blueprint.capture_id || 'unknown') +
      '.');
    var vp = blueprint.viewport ||
      (blueprint.capture_record &&
        blueprint.capture_record.viewport);
    lines.push('- Base capture viewport: ' + (vp && vp.width
      ? vp.width + 'x' + (vp.height || '?') +
        ' px (Measured)'
      : 'Not Detected') + '.');
    var rc = responsiveOf(blueprint);
    var tested = testedWidthsOf(rc);
    lines.push('- Tested viewport widths: ' + (tested.length
      ? tested.join(', ') + ' px (Measured test samples; ' +
        'detail in part 04)'
      : 'Not Detected; Responsive Scan status ' +
        (rc.status || 'not-run') + '.') );
    lines.push('- Source type: ' +
      (blueprint.source_type || (ctx.src.type) ||
        'Not Detected. The source CMS or implementation was ' +
        'not determined from the capture and is never ' +
        'guessed; the rebuild target is Elementor either way.'));
    if (blueprint.hifi_capture) {
      lines.push('- High-fidelity data: matched author rules, ' +
        'pseudo-element styles and hover/focus values were ' +
        'captured for ' +
        blueprint.hifi_capture.nodes_with_hifi +
        ' key elements, so authored units (%, vw, clamp()) ' +
        'are preserved where the source used them.');
      if (blueprint.hifi_capture.conflicts_recorded) {
        lines.push('- Authored CSS conflicts: ' +
          blueprint.hifi_capture.conflicts_recorded +
          ' conflicting declaration groups were recorded ' +
          'with winners marked where determinable; ' +
          'indeterminable conflicts keep every value in the ' +
          'Blueprint and must be checked by eye.');
      }
    } else {
      lines.push('- High-fidelity authored CSS: Not Detected ' +
        '(the opt-in high-fidelity pass did not run); ' +
        'computed values are Measured and authored units ' +
        'may differ from the source declarations.');
    }
    lines.push('- Capture limitations: ' +
      ((blueprint.limitations || []).length
        ? blueprint.limitations.length +
          ' recorded limitation(s), listed in full in ' +
          'part 18.'
        : 'none recorded.'));
    var shotEntries = screenshotEntries(blueprint);
    lines.push('- Screenshot references: ' +
      (shotEntries.length
        ? shotEntries.length + ' entr(ies) listed in ' +
          'part 17 with status and availability.'
        : 'Not Detected; no screenshot evidence was ' +
          'captured (part 17).'));
    var gateCounts = confidenceGate();
    if (gateCounts) {
      lines.push(gateCounts.countsLine(
        gateCounts.bandCounts(ctx.sections)));
    }
    lines.push('');
    lines.push('**Page setup**');
    lines.push('');
    lines.push('1. Create the page as a draft. Set the page template to **Elementor Full Width** (Page Attributes, Template). Use Elementor Canvas only if the source page has no header or footer of its own and the theme header must disappear completely.');
    lines.push('2. Open the page with Elementor and keep the Navigator (F11) open while building.');
    targetHonestyLines(ctx).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');

    /* 02 Global Design System */
    partHeading(lines, 1);
    var tokens = blueprint.design_tokens || {};
    if (tokens.colors && tokens.colors.length) {
      lines.push('Site Settings, Global Colors: add these ' +
        'captured colors as global colors (most used first), ' +
        'then use the globals while building instead of ' +
        'pasting hex values each time:');
      tokens.colors.slice(0, 10).forEach(function (c) {
        lines.push('- ' + c.value + ' (used as ' +
          (c.usage || 'color') + ', ' + (c.count || 0) +
          ' times, Measured)');
      });
      var roles = (tokens.color_roles || []).filter(
        function (r) { return r.value; });
      if (roles.length) {
        lines.push('- Colour roles (Inferred from usage): ' +
          roles.map(function (r) {
            return r.role + ' ' + r.value;
          }).join(', ') + '.');
      }
    } else {
      lines.push('- Color tokens: Not Detected in this ' +
        'capture; take colors from the per-element values ' +
        'in part 08.');
    }
    if (tokens.typography && tokens.typography.length) {
      lines.push('');
      lines.push('Site Settings, Global Fonts: add these ' +
        'captured font stacks (most used first). Load the ' +
        'fonts first (Google Fonts or Custom Fonts), then ' +
        'set the globals:');
      tokens.typography.slice(0, 6).forEach(function (t) {
        lines.push('- ' + t.font_family + ' at ' +
          (t.font_size || '') + ', weight ' +
          (t.font_weight || '') + ', line height ' +
          (t.line_height || '') + ' (Measured)');
      });
    } else {
      lines.push('- Typography tokens: Not Detected; use ' +
        'the per-element typography in part 09.');
    }
    var fontFamilies = (blueprint.fonts &&
      blueprint.fonts.families) || [];
    if (fontFamilies.length) {
      lines.push('- Font sources: ' + fontFamilies.slice(0, 6)
        .map(function (f) {
          return f.family + ' (' +
            (f.source ? f.source.classification : 'unknown') +
            ', weights ' + (f.weights || []).join('/') + ')';
        }).join(', ') +
        '. Unknown means the source was not verified; use ' +
        'the closest available substitute and expect small ' +
        'visual differences. Font files, where discovered, ' +
        'are asset records in part 12 with install guidance.');
    }
    if (tokens.spacing && tokens.spacing.length) {
      lines.push('- Spacing scale (repeated values only, ' +
        'Measured): ' + tokens.spacing.map(function (t) {
          return t.value_px + 'px x' + t.count;
        }).join(', ') +
        '. One-off spacing values are exceptions in the ' +
        'per-element values, not forced into this scale.');
    } else {
      lines.push('- Spacing scale: Not Detected (no repeated ' +
        'spacing values were recorded).');
    }
    ['radius', 'radii', 'shadows', 'buttons', 'icons',
     'widths'].forEach(function (key) {
      var list = tokens[key];
      if (Array.isArray(list) && list.length) {
        lines.push('- ' + key + ' tokens (Measured): ' +
          list.slice(0, 8).map(function (t) {
            return formatDesignToken(key, t) +
              (t.count ? ' x' + t.count : '');
          }).join(' | ') + '.');
      }
    });
    lines.push('- Asset and font notes: every image, icon, ' +
      'poster and font file is an asset record in part 12 ' +
      'and the manifest; upload your own copies, never ' +
      'hotlink, licence unknown - confirm authorization.');
    lines.push('');

    /* 03 Desktop Layout Geometry */
    partHeading(lines, 2);
    if (blueprint.page_geometry &&
        blueprint.page_geometry.content) {
      var content = blueprint.page_geometry.content;
      if (content.max_width_px) {
        lines.push('- Page geometry: main content max-width is about ' +
          content.max_width_px + 'px (Inferred from ' +
          'repeated centred max-width components), actual ' +
          'content width ' + content.actual_width_px +
          'px with ' + content.left_gutter_px + 'px left ' +
          'and ' + content.right_gutter_px + 'px right ' +
          'gutters at the capture viewport (Measured).');
      } else {
        lines.push('- Page geometry: no boxed content max-width was ' +
          'detected at the capture viewport; sections are ' +
          'treated as full-width unless their own records ' +
          'say otherwise (Not Detected for a boxed width).');
      }
    } else {
      lines.push('- Page geometry: Not Detected in this ' +
        'capture; use the per-section container values in ' +
        'part 06.');
    }
    var maxW = 0;
    ctx.sections.concat(blueprint.header ? [blueprint.header]
      : []).concat(blueprint.footer ? [blueprint.footer] : [])
      .forEach(function (sec) {
        if (sec.bbox && sec.bbox.width > maxW) {
          maxW = sec.bbox.width;
        }
        if (sec.root && sec.root.bbox &&
            sec.root.bbox.width > maxW) {
          maxW = sec.root.bbox.width;
        }
      });
    if (maxW) {
      lines.push('- Widest captured content spans about ' +
        Math.round(maxW) + ' px (Measured). If the source ' +
        'design is boxed, set the container width close to ' +
        'the captured content width of the sections; if ' +
        'sections run edge to edge, keep Full Width ' +
        'containers and control width with padding.');
    }
    if (ctx.sections.length) {
      lines.push('');
      lines.push('| Section | Type | Width px | Height px | Top px | Confidence |');
      lines.push('| --- | --- | --- | --- | --- | --- |');
      ctx.sections.forEach(function (sec, i) {
        var box = sec.bbox || (sec.root && sec.root.bbox) || {};
        lines.push('| ' + (i + 1) + '. ' +
          assetText(sec.suggested_name || sec.type ||
            'section') + ' | ' + (sec.type || '') + ' | ' +
          (box.width ? Math.round(box.width) : 'Not Detected') +
          ' | ' +
          (box.height ? Math.round(box.height) : 'Not Detected') +
          ' | ' +
          (typeof box.y === 'number' ? Math.round(box.y)
            : typeof box.top === 'number'
              ? Math.round(box.top) : 'Not Detected') +
          ' | ' + (sec.confidence_level || sec.confidence ||
            'Not Detected') + ' |');
      });
      lines.push('');
      lines.push('Section widths, heights and positions are ' +
        'Measured at the base capture viewport; vertical ' +
        'spacing between sections comes from each section ' +
        'container margin and padding in part 06 (padding, ' +
        'margin and gap are kept distinct there). Container ' +
        'alignment and grid/flex behaviour are recorded per ' +
        'section in parts 06 and 07. Overlaps and positioned ' +
        'elements, where captured, are named in the section ' +
        'records and part 18.');
    } else {
      lines.push(ctx.options.body_only
        ? '- Body sections: none captured (Not Detected).'
        : '- Body sections: none captured (Not ' +
          'Detected). This capture may be header, footer or ' +
          'section only; see their guides.');
    }
    lines.push('');

    /* 04 Breakpoint and Responsive Analysis */
    partHeading(lines, 3);
    responsiveSetupLines(blueprint,
      function (key) { return bpValueOf(ctx, key); },
      (ctx.pack.breakpoints &&
        ctx.pack.breakpoints.feature_name) ||
        'Additional Custom Breakpoints',
      blueprint.elementor_environment)
      .forEach(function (l) {
        lines.push(l.replace(/^3\. /, ''));
      });
    lines.push('');

    /* 05 Header Reference (body-only Full Page: scope note) */
    if (ctx.options.body_only) {
      partHeading(lines, 4,
        '05. Page Scope (Header and Footer Excluded)');
      lines.push('- This Full Page prompt covers the page ' +
        'body sections only (' + ctx.sections.length +
        ' section(s) counted above). The header and footer ' +
        'are excluded: not counted, not listed and not to ' +
        'be built from this prompt. Capture them separately ' +
        'with Scan Header and Scan Footer when needed.');
      lines.push('- Brain architect auto-lock ' +
        '(PF7-045): the sections above are auto-locked ' +
        'by the extension brain (auto-merge, heading ' +
        'binding and fragment rules applied before this ' +
        'prompt) and this prompt was generated ' +
        'automatically for all of them together; the ' +
        'Section Map lock UI stays available as before ' +
        'for owner corrections. Build the sections in ' +
        'order, each with its BUILD SPEC and BRAIN ' +
        'ARCHITECT decision in part 08.');
      if (blueprint.section_map &&
          (blueprint.section_map.locked ||
           blueprint.section_map.source === 'auto-merge')) {
        lines.push('- Section Map ' +
          (blueprint.section_map.locked
            ? 'locked by the owner: '
            : 'auto-merge applied before this prompt: ') +
          blueprint.section_map.detected_count +
          ' section(s) detected, ' +
          blueprint.section_map.locked_count +
          (blueprint.section_map.locked
            ? ' locked for this build'
            : ' after auto-merge for this build') +
          (blueprint.section_map.merges &&
           blueprint.section_map.merges.length
            ? '; merged as content groups: ' +
              blueprint.section_map.merges.map(
                function (m) {
                  return '"' + m.merged_name + '" into "' +
                    m.into_name + '"';
                }).join('; ')
            : '; no merges') +
          (blueprint.section_map.auto_merged_count
            ? '. ' +
              blueprint.section_map.auto_merged_count +
              ' of those merges were auto-merged by rule ' +
              '(candidate fragment, card group, unnamed ' +
              'fragment, heading-content binding or ' +
              'background continuity with no visual ' +
              'separator); reasons: ' +
              (blueprint.section_map.merges || [])
                .filter(function (m) { return m.auto; })
                .map(function (m) {
                  return '"' + m.merged_name + '": ' +
                    (m.reason || 'auto-merge rule');
                }).join('; ')
            : '') +
          '. Build exactly the locked sections; merged ' +
          'parts are Level 2 content groups inside their ' +
          'section, never separate sections.');
      }
      lines.push('');
    } else {
    partHeading(lines, 4);
    if (plan.header) {
      var hRoot = plan.header.section.root || {};
      var hBox = hRoot.bbox || plan.header.section.bbox || {};
      lines.push('- A header was captured' +
        (hBox.height
          ? ', rendered height about ' +
            Math.round(hBox.height) + 'px at the base ' +
            'viewport (Measured)'
          : '') +
        '. Build it from the separate Header Builder Guide: ' +
        ctx.filenames.header +
        '. The full header instructions are not duplicated ' +
        'here (v4 15.05).');
      lines.push('- ' + themeBuilderFlag(blueprint));
      var navModes = rc.nav_modes || [];
      if (navModes.length) {
        lines.push('- Header navigation mode by tested ' +
          'width: ' + navModes.map(function (n) {
            return n.test_width + 'px ' + n.mode;
          }).join(', ') + ' (Measured).');
      }
    } else {
      lines.push('- Header: Not Detected in this capture. ' +
        'The Header Builder Guide (' + ctx.filenames.header +
        ') states this plainly and how to capture it (Scan ' +
        'Header or Pick Header). Do not invent a header ' +
        'from this page guide.');
    }
    lines.push('');
    }

    /* 06 Section-by-Section Reconstruction */
    partHeading(lines, 5);
    if (!plan.sections.length) {
      lines.push(ctx.options.body_only
        ? '- Body sections: Not Detected in this capture. ' +
          'Nothing to reconstruct here.'
        : '- Body sections: Not Detected in this ' +
          'capture. Nothing to reconstruct here; header and ' +
          'footer have their own guides.');
      lines.push('');
    }
    plan.sections.forEach(function (mapped, si) {
      var section = mapped.section;
      lines.push('### Section ' + (si + 1) + ': ' +
        (section.suggested_name || section.type || 'section') +
        ' (' + (section.type || 'section') +
        ', detection confidence ' + (section.confidence || '') +
        (gateBand(section) !== null &&
         confidenceGate() &&
         confidenceGate().sectionScore(section) !== null
          ? ', build confidence ' +
            Math.round(confidenceGate()
              .sectionScore(section) * 100) + '%'
          : '') +
        (section.background_analysis
          ? ', background ' + section.background_analysis.type +
            ', pattern ' +
            section.background_analysis.pattern_classification
          : '') + ')');
      lines.push('');
      var gate = confidenceGate();
      var secBand = gateBand(section);
      if (gate) {
        lines.push(gate.gateLine('Section ' + (si + 1) +
          ' (' + (section.suggested_name ||
            section.type || 'section') + ')',
          gate.sectionScore(section)));
      }
      if (secBand === 'blocked') {
        lines.push('- Reconstruction instructions ' +
          'withheld by the confidence gate: this ' +
          'detection is Not Detected for building. ' +
          'Owner Section Map decision required ' +
          '(merge into a neighbour, keep after visual ' +
          'confirmation, or rescan) before any ' +
          'Elementor instruction is generated.');
        return;
      }
      if (section.boundary && section.boundary.candidate) {
        lines.push('- CANDIDATE section (confidence score ' +
          section.boundary.score + ', need-review): this ' +
          'may be a Level 2 content group (card, carousel, ' +
          'accordion or grid) inside the neighbouring ' +
          'section, not a Level 1 page section. Verify ' +
          'visually against the source before building it ' +
          'as a separate section; if it belongs to the ' +
          'section above, build it as a content group ' +
          'inside that section. Evidence: ' +
          (section.boundary.basis || []).join('; ') + '.');
      }
      if (section.merged_from &&
          section.merged_from.length) {
        lines.push('- Owner Section Map merge: this ' +
          'section also contains ' +
          section.merged_from.map(function (m) {
            return '"' + m.name + '"';
          }).join(', ') +
          ' as Level 2 content group(s) inside it ' +
          '(locked by the owner). Build them inside this ' +
          'section container in measured order, not as ' +
          'separate sections.');
      }
      if (section.screenshot_ref) {
        lines.push('- Source screenshot reference: ' +
          section.screenshot_ref +
          ' (status and availability in part 17).');
      } else {
        lines.push('- Source screenshot reference: Not ' +
          'Detected for this section (part 17).');
      }
      hierarchyLines(mapped).forEach(function (l) {
        lines.push(l);
      });
      containerBlock(mapped, '**Section container**',
        blueprint, ctx.pack).forEach(function (l) {
          lines.push(l);
        });
    });
    formDetail(plan.forms).forEach(function (l) {
      lines.push(l);
    });

    /* 07 Elementor Container Hierarchy */
    partHeading(lines, 6);
    lines.push('```text');
    lines.push('Page');
    if (plan.header) {
      lines.push('|-- Header (Theme Builder template, see ' +
        ctx.filenames.header + ')');
    }
    plan.sections.forEach(function (mapped, si) {
      var last = si === plan.sections.length - 1 &&
        !plan.footer;
      lines.push((last ? '`-- ' : '|-- ') + 'Section ' +
        (si + 1) + ': ' +
        (mapped.section.suggested_name ||
          mapped.section.type || 'section') +
        ' - Parent Container');
      var treeSeen = {};
      mapped.elements.forEach(function (el) {
        var indent = (last ? '    ' : '|   ');
        for (var i = 0; i < el.depth; i++) indent += '  ';
        var label = shortText(el.comp.text, 40);
        var kindLabel = el.kind === 'widget' ? el.title
          : (el.kind === 'pattern' ? el.title : 'Container');
        var sig = indent + kindLabel;
        treeSeen[sig] = (treeSeen[sig] || 0) + 1;
        if (treeSeen[sig] > 3) {
          if (treeSeen[sig] === 4) {
            lines.push(indent + '|-- ' + kindLabel +
              ' (further repeats collapsed in tree; ' +
              'full list in part 08)');
          }
          return;
        }
        lines.push(indent + '|-- ' + kindLabel +
          (label ? ': "' + label + '"' : ''));
      });
    });
    if (plan.footer) {
      lines.push('`-- Footer (Theme Builder template, see ' +
        ctx.filenames.footer + ')');
    }
    if (!plan.sections.length && !plan.header && !plan.footer) {
      lines.push('`-- (no sections captured, Not Detected)');
    }
    lines.push('```');
    lines.push('');
    lines.push('This tree is derived from the captured page. ' +
      'Build it top to bottom; every node is configured in ' +
      'part 08.');
    lines.push('');

    /* 08 Widget Placement and Configuration */
    partHeading(lines, 7);
    if (!plan.sections.length) {
      lines.push('- Widgets: Not Detected; no body sections ' +
        'were captured.');
      lines.push('');
    }
    plan.sections.forEach(function (mapped, si) {
      lines.push('<!-- PF-COPY-SECTION ' + (si + 1) +
        ' START: copy this block alone to build only ' +
        'this section -->');
      lines.push('### Section ' + (si + 1) + ' elements: ' +
        (mapped.section.suggested_name ||
          mapped.section.type || 'section'));
      lines.push('');
      /* PF7-035: BUILD SPEC at the top of every section
       * copy block too, so copying one section alone still
       * starts with the key measured values. */
      if (gateBand(mapped.section) !== 'blocked') {
        buildSpecLines(mapped, blueprint).forEach(function (l) {
          lines.push(l);
        });
        brainLines(mapped).forEach(function (l) {
          lines.push(l);
        });
        designBlueprintLines(mapped, si).forEach(
          function (l) { lines.push(l); });
        measurementLines(mapped).forEach(
          function (l) { lines.push(l); });
        brainUpgradeLines(mapped, blueprint).forEach(
          function (l) { lines.push(l); });
        capabilityLines(mapped).forEach(
          function (l) { lines.push(l); });
      }
      var gate8 = confidenceGate();
      if (gate8) {
        lines.push(gate8.gateLine('Section ' + (si + 1) +
          ' elements',
          gate8.sectionScore(mapped.section)));
      }
      if (gateBand(mapped.section) === 'blocked') {
        lines.push('- Element instructions withheld by ' +
          'the confidence gate (0-39%): Not Detected ' +
          'for building, owner Section Map decision ' +
          'required. No widget, container or CSS ' +
          'instruction is confirmed for this section.');
        return;
      }
      sectionElements(mapped, String(si + 1), ctx.pack)
        .forEach(function (l) { lines.push(l); });
      /* CSS to Elementor mapping table (PF7-034 owner
       * idea): HTML structure first, then per element
       * which CSS rules apply, translated declaration
       * by declaration to Elementor settings through
       * the Brain Core, gap CSS only where no
       * native setting exists. Full detail. */
      var cssMap = cssMapModule();
      if (cssMap) {
        cssMap.sectionTableLines(mapped.section,
          ctx.pack).forEach(function (l) {
            lines.push(l);
          });
        lines.push('');
      }
    });

    /* 09 Exact Typography and Spacing */
    partHeading(lines, 8);
    var typoLines = [];
    plan.sections.forEach(function (mapped, si) {
      mapped.elements.forEach(function (el) {
        var s = el.comp.styles || {};
        var bits = [];
        if (s['font-family']) {
          bits.push('font ' + s['font-family']);
        }
        if (s['font-size']) bits.push('size ' + s['font-size']);
        if (s['font-weight']) {
          bits.push('weight ' + s['font-weight']);
        }
        if (s['line-height']) {
          bits.push('line height ' + s['line-height']);
        }
        if (s['letter-spacing'] &&
            s['letter-spacing'] !== 'normal') {
          bits.push('letter spacing ' + s['letter-spacing']);
        }
        if (s.color) bits.push('color ' + s.color);
        if (bits.length) {
          typoLines.push('- Section ' + (si + 1) + ' ' +
            el.title +
            (shortText(el.comp.text, 30)
              ? ' "' + shortText(el.comp.text, 30) + '"' : '') +
            ': ' + bits.join(', ') + ' (Measured).');
        }
      });
      var rootStyles = (mapped.section.root &&
        mapped.section.root.styles) || {};
      var spacingBits = [];
      ['padding-top', 'padding-right', 'padding-bottom',
       'padding-left', 'margin-top', 'margin-bottom', 'gap']
        .forEach(function (key) {
          if (rootStyles[key] && rootStyles[key] !== '0px' &&
              rootStyles[key] !== 'normal') {
            spacingBits.push(key + ' ' + rootStyles[key]);
          }
        });
      if (spacingBits.length) {
        typoLines.push('- Section ' + (si + 1) +
          ' container spacing: ' + spacingBits.join(', ') +
          ' (Measured; padding, margin and gap kept ' +
          'distinct).');
      }
    });
    if (typoLines.length) {
      typoLines.slice(0, 120).forEach(function (l) {
        lines.push(l);
      });
      if (typoLines.length > 120) {
        lines.push('- Plus ' + (typoLines.length - 120) +
          ' more element typography record(s) in the ' +
          'Blueprint; per-element native settings in part ' +
          '08 carry the exact values and responsive ' +
          'overrides.');
      }
    } else {
      lines.push('- Typography and spacing values: Not ' +
        'Detected in this capture beyond the per-element ' +
        'settings in part 08.');
    }
    lines.push('- Responsive typography and spacing changes ' +
      'are in the per-device tables in part 08 and the ' +
      'change records in part 16; untested device modes ' +
      'are Not Detected, never extrapolated.');
    lines.push('');

    /* 10 Background and Pattern Reconstruction */
    partHeading(lines, 9);
    var bgLines = [];
    plan.sections.forEach(function (mapped, si) {
      var sec = mapped.section;
      var ba = sec.background_analysis;
      var s = (sec.root && sec.root.styles) || {};
      var bits = [];
      if (ba) {
        bits.push('type ' + ba.type + ', pattern ' +
          ba.pattern_classification);
        if (ba.overlay && ba.overlay.present) {
          bits.push('overlay present');
        }
        if (ba.gradient) bits.push('gradient recorded');
      }
      if (s['background-color'] &&
          s['background-color'] !== 'rgba(0, 0, 0, 0)' &&
          s['background-color'] !== 'transparent') {
        bits.push('background-color ' + s['background-color']);
      }
      if (s['background-image'] &&
          s['background-image'] !== 'none') {
        bits.push('background-image ' +
          shortText(s['background-image'], 120));
      }
      if (bits.length) {
        bgLines.push('- Section ' + (si + 1) + ' (' +
          (sec.suggested_name || sec.type || 'section') +
          '): ' + bits.join('; ') +
          '. Use native container background settings ' +
          'first (Style tab, Background); background image ' +
          'files are asset records in part 12, upload your ' +
          'own copy. Gradient, pattern or pseudo-element ' +
          'gaps carry their Custom CSS with the element in ' +
          'part 08 and are indexed in part 15.');
      }
    });
    if (bgLines.length) {
      bgLines.forEach(function (l) { lines.push(l); });
    } else {
      lines.push('- Backgrounds and patterns: Not Detected ' +
        'beyond per-element values in part 08; no gradient, ' +
        'pattern or overlay was recorded for the body ' +
        'sections.');
    }
    lines.push('');

    /* 11 Border, Radius, and Shadow Analysis */
    partHeading(lines, 10);
    var borderLines = [];
    function borderBits(s) {
      var bits = [];
      ['border-top-width', 'border-right-width',
       'border-bottom-width', 'border-left-width']
        .forEach(function (key) {
          if (s[key] && s[key] !== '0px') {
            bits.push(key.replace('-width', '') + ' ' +
              s[key] +
              (s[key.replace('-width', '-style')]
                ? ' ' + s[key.replace('-width', '-style')]
                : '') +
              (s[key.replace('-width', '-color')]
                ? ' ' + s[key.replace('-width', '-color')]
                : ''));
          }
        });
      var corners = ['border-top-left-radius',
        'border-top-right-radius',
        'border-bottom-right-radius',
        'border-bottom-left-radius'].map(function (k) {
          return s[k] || null;
        });
      if (corners.some(function (c) { return c && c !== '0px'; })) {
        bits.push('corner radius TL/TR/BR/BL ' +
          corners.map(function (c) { return c || '0px'; })
            .join(' / ') +
          (new Set(corners).size > 1
            ? ' (asymmetric, keep all four corners)'
            : ''));
      }
      if (s['box-shadow'] && s['box-shadow'] !== 'none') {
        bits.push('box-shadow ' + s['box-shadow']);
      }
      return bits;
    }
    plan.sections.forEach(function (mapped, si) {
      var rootBits = borderBits(
        (mapped.section.root && mapped.section.root.styles) ||
        {});
      if (rootBits.length) {
        borderLines.push('- Section ' + (si + 1) +
          ' container: ' + rootBits.join('; ') +
          ' (Measured).');
      }
      mapped.elements.forEach(function (el) {
        var bits = borderBits(el.comp.styles || {});
        if (bits.length) {
          borderLines.push('- Section ' + (si + 1) + ' ' +
            el.title + ': ' + bits.join('; ') +
            ' (Measured; native border/radius/shadow ' +
            'controls first, gaps in part 08 indexed in ' +
            'part 15).');
        }
      });
    });
    if (borderLines.length) {
      borderLines.slice(0, 120).forEach(function (l) {
        lines.push(l);
      });
      if (borderLines.length > 120) {
        lines.push('- Plus ' + (borderLines.length - 120) +
          ' more border/radius/shadow record(s) in the ' +
          'Blueprint.');
      }
    } else {
      lines.push('- Borders, radius and shadows: none ' +
        'recorded on body elements in this capture (Not ' +
        'Detected); do not add decorative borders the ' +
        'source does not have.');
    }
    lines.push('- Hover-state border, radius and shadow ' +
      'differences, where captured, are in part 13 and the ' +
      'element blocks.');
    lines.push('');

    /* 12 Asset Mapping and Original Files */
    partHeading(lines, 11);
    lines.push('Manifest files in this export set: ' +
      ctx.filenames.manifest_json + ' and ' +
      ctx.filenames.manifest_csv +
      '. Every asset id below has a manifest entry with ' +
      'the same id, original URL, download status, ' +
      'intended Elementor widget/control, alt text, ' +
      'dimensions and responsive variants.');
    lines.push('');
    assetMappingLines(blueprint).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');

    /* 13 Hover, Focus, and Animation Behavior */
    partHeading(lines, 12);
    var interactions = blueprint.interactions;
    if (interactions && interactions.status === 'captured' &&
        interactions.item_count) {
      var kinds = Object.keys(interactions.counts_by_kind || {})
        .map(function (k) {
          return interactions.counts_by_kind[k] + ' ' + k;
        }).join(', ');
      lines.push('- Interaction inventory (Measured ' +
        'presence): ' + kinds + '.');
      (interactions.items || []).slice(0, 40).forEach(
        function (item) {
          lines.push('- ' + (item.kind || 'interaction') +
            (item.label ? ' "' + shortText(item.label, 40) +
              '"' : '') +
            ': trigger ' + formatTrigger(item.trigger) +
            ', state captured ' +
            (item.state_captured ? 'yes' : 'no') +
            '. Native Elementor mapping is named on the ' +
            'element in part 08; behaviour with no native ' +
            'path is flagged there as a limitation with the ' +
            'manual action required.');
        });
      (interactions.libraries || []).forEach(function (lib) {
        lines.push('- Animation library present: ' + lib.name +
          ' (presence evidence only). Recreate motion with ' +
          'native entrance animations or Motion Effects ' +
          'where possible; identical choreography is Not ' +
          'Detected and must not be promised.');
      });
      autoMenuLines(blueprint).forEach(function (l) {
        lines.push(l);
      });
    } else {
      lines.push('- Hover, focus and animation behaviour: ' +
        'Not Detected beyond the per-element hover/focus ' +
        'values in part 08. No interaction inventory was ' +
        'captured; check buttons, links, cards and menus ' +
        'against the source by hand.');
    }
    lines.push('- Keyboard behaviour (focus order, Escape ' +
      'to close, arrow keys in menus) is Not Detected ' +
      'unless a record above says otherwise; test it on ' +
      'the clone with the keyboard only.');
    lines.push('');

    /* 14 Native Elementor Capability Check */
    partHeading(lines, 13);
    mappingSummaryLines(ctx.plan).forEach(function (l) {
      lines.push(l);
    });
    var addonSummary = ctx.plan.addon_summary ||
      (ctx.plan.mapping_decisions &&
       ctx.plan.mapping_decisions.addon_summary);
    if (addonSummary && addonSummary.recommendation_count) {
      lines.push('- Addon recommendations: ' +
        addonSummary.recommendation_count +
        ' justified recommendation(s), one addon pack ' +
        'only across the site, each with category, ' +
        'capability gap and no-addon fallback in part 18.');
    } else {
      lines.push('- Addon recommendations: none. Native ' +
        'Elementor and Elementor Pro coverage was ' +
        'sufficient for the captured design, so no addon ' +
        'dependency is introduced.');
    }
    lines.push('- Widget limitations are stated per element ' +
      'in part 08 from the Brain Core behaviour notes; ' +
      'controls unavailable on the target stay unverified ' +
      'until the target environment is confirmed (part ' +
      '01). The HTML widget is never recommended.');
    lines.push('');

    /* 15 Custom CSS Translation and Placement */
    partHeading(lines, 14);
    cssTranslationSummaryLines(ctx.plan).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    var gapIndex = [];
    function collectGaps(mapped, where) {
      (mapped.container.gaps || []).forEach(function (g) {
        gapIndex.push({ where: where + ' container', gap: g });
      });
      mapped.elements.forEach(function (el) {
        (el.gaps || []).forEach(function (g) {
          gapIndex.push({
            where: where + ' ' + el.title, gap: g });
        });
      });
    }
    plan.sections.forEach(function (mapped, si) {
      collectGaps(mapped, 'Section ' + (si + 1));
    });
    if (plan.header) collectGaps(plan.header, 'Theme Builder Header');
    if (plan.footer) collectGaps(plan.footer, 'Theme Builder Footer');
    if (gapIndex.length) {
      lines.push('Every Custom CSS block in this export ' +
        'set, indexed. The full copy-pasteable block sits ' +
        'with its element (part 08 here, element lists in ' +
        'the header/footer guides); paste it into that ' +
        'element under Advanced > Custom CSS, scoped with ' +
        'the selector keyword exactly as written. Source ' +
        'selectors were translated, never copied blindly.');
      lines.push('');
      gapIndex.forEach(function (entry, i) {
        lines.push('- CSS block ' + (i + 1) + ': ' +
          entry.where + ' - ' + entry.gap.name +
          '. Covers this limitation: ' + entry.gap.reason +
          (entry.gap.css
            ? ' Paste location: that element, Advanced > ' +
              'Custom CSS.'
            : ' No pasteable CSS: unfillable gap, use the ' +
              'native approximation named with the element.'));
      });
    } else {
      lines.push('- Custom CSS blocks: none. Native ' +
        'settings cover the captured design; do not add ' +
        'Custom CSS the guide does not document.');
    }
    lines.push('');

    /* 16 Tablet and Mobile Instructions */
    partHeading(lines, 15);
    if (!tested.length) {
      lines.push('- Tablet and mobile instructions: Not ' +
        'Detected. Responsive Scan status is ' +
        (rc.status || 'not-run') +
        '; no widths were measured, so no tablet or ' +
        'mobile value is presented as tested. Run ' +
        'Responsive Scan, then re-export.');
    } else {
      lines.push('Tested widths: ' + tested.join(', ') +
        ' px (Measured test samples). Apply per-device ' +
        'overrides with the target site actual Elementor ' +
        'breakpoints (part 04); untested modes are Not ' +
        'Detected.');
      lines.push('');
      plan.sections.forEach(function (mapped, si) {
        lines.push('### Section ' + (si + 1) + ' tablet ' +
          'and mobile: ' +
          (mapped.section.suggested_name ||
            mapped.section.type || 'section'));
        lines.push('');
        sectionResponsiveLines(blueprint, mapped.section,
          blueprint.elementor_environment)
          .forEach(function (l) { lines.push(l); });
        lines.push('');
      });
      if (plan.header) {
        lines.push('### Header tablet and mobile');
        lines.push('');
        sectionResponsiveLines(blueprint,
          plan.header.section,
          blueprint.elementor_environment)
          .forEach(function (l) { lines.push(l); });
        autoMenuLines(blueprint).forEach(function (l) {
          lines.push(l);
        });
        lines.push('');
      }
      if (plan.footer) {
        lines.push('### Footer tablet and mobile');
        lines.push('');
        sectionResponsiveLines(blueprint,
          plan.footer.section,
          blueprint.elementor_environment)
          .forEach(function (l) { lines.push(l); });
        lines.push('');
      }
      lines.push('- Full header behaviour at tablet and ' +
        'mobile widths, including the menu state, is in ' +
        'the Header Builder Guide (' + ctx.filenames.header +
        '). Footer stacking is in the Footer Builder Guide ' +
        '(' + ctx.filenames.footer + ').');
    }
    lines.push('');

    /* 17 Screenshot References */
    partHeading(lines, 16);
    screenshotReferenceLines(ctx, null).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');

    /* 18 Known Limitations and Confidence */
    partHeading(lines, 17);
    limitationsLines(ctx, 'main').forEach(function (l) {
      lines.push(l);
    });
    jsonSpecLines(ctx).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');

    /* 19 Final Elementor Build Checklist */
    partHeading(lines, 18);
    checklistLines(ctx, 'main').forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    return lines;
  }

  /* Hover/focus behaviour for the standalone Header/Footer guides
   * (owner order 2026-12-12). Values come only from the
   * high-fidelity forced pseudo-state capture (comp.hifi.hover /
   * .focus diffs against base computed styles) plus the measured
   * base transition. Anything not captured is stated Not Detected;
   * no colour or timing is ever invented. */
  function hoverBehaviourLines(blueprint, kind) {
    var record = kind === 'header' ? blueprint.header
      : blueprint.footer;
    var label = kind === 'header' ? 'Header' : 'Footer';
    var lines = [];
    if (!record || !record.root) {
      lines.push('- ' + label + ' hover and focus behaviour: ' +
        'Not Detected (no ' + kind + ' captured).');
      return lines;
    }
    var interactive = collect(record.root, function (c) {
      return ['link', 'button', 'icon'].indexOf(c.type) !== -1 ||
        c.tag === 'a' || c.tag === 'button';
    });
    if (!interactive.length) {
      lines.push('- No interactive elements (links, buttons, ' +
        'icons) were captured in the ' + kind +
        '; hover behaviour Not Detected.');
      return lines;
    }
    var withHover = 0;
    var testedNoChange = 0;
    var notTested = 0;
    var shown = 0;
    interactive.forEach(function (comp) {
      var hifi = comp.hifi || {};
      var states = hifi.states || {};
      var hoverDiff = hifi.hover || null;
      var focusDiff = hifi.focus || null;
      if (hoverDiff) withHover++;
      else if (states.hover && states.hover.tested) testedNoChange++;
      else notTested++;
      if (!hoverDiff && !focusDiff) return;
      if (shown >= 40) return;
      shown++;
      var name = shortText(comp.text || comp.accessible_name || '', 40) ||
        ('<' + (comp.tag || comp.type || 'element') + '>' +
          ((comp.class_names || []).length
            ? ' .' + comp.class_names[0] : ''));
      var styles = comp.styles || {};
      function diffText(diff) {
        return Object.keys(diff).map(function (prop) {
          var base = styles[prop];
          return prop + ': ' + (has(base) ? base : 'Not Detected') +
            ' -> ' + diff[prop];
        }).join('; ');
      }
      var line = '- ' + name + ' (' + (comp.type || comp.tag) + ')';
      if (hoverDiff) line += ' hover: ' + diffText(hoverDiff) + '.';
      if (focusDiff) line += ' focus: ' + diffText(focusDiff) + '.';
      var duration = styles['transition-duration'];
      if (duration && duration !== '0s') {
        line += ' Transition: ' +
          (styles['transition-property'] || 'all') + ' ' + duration +
          (styles['transition-timing-function']
            ? ' ' + styles['transition-timing-function'] : '') +
          ' (measured base style).';
      } else {
        line += ' Transition timing: Not Detected (no measured ' +
          'transition on the base style).';
      }
      lines.push(line);
    });
    lines.unshift('- Interactive elements captured in the ' + kind +
      ': ' + interactive.length + '. With a measured hover change: ' +
      withHover + '. Hover tested, no change in compared ' +
      'properties: ' + testedNoChange + '. Hover Not Detected ' +
      '(not forced-state tested): ' + notTested + '.');
    if (!withHover) {
      lines.push('- No hover colour or animation change was ' +
        'measured in the ' + kind + '; do not invent one. ' +
        'Dropdown or mega menu open animation is covered by the ' +
        'responsive and menu records above where captured, ' +
        'otherwise Not Detected.');
    }
    if (withHover > shown) {
      lines.push('- ' + (withHover - shown) + ' further elements ' +
        'with hover changes are in the per-element records; ' +
        'this list is capped at 40.');
    }
    return lines;
  }


  /* Section-only guide (owner order 2026-12-12): Scan Section
   * captures one picked section; its prompt is that section
   * alone, with container, elements, image boxes, responsive
   * behaviour, assets, limitations and checklist. */
  function sectionGuideLines(ctx) {
    var blueprint = ctx.blueprint;
    var mapped = ctx.plan.sections && ctx.plan.sections[0];
    /* PF7-035: BUILD SPEC first, inside the first 30
     * lines, before title, rules and full detail. */
    var lines = mapped ? buildSpecLines(mapped, blueprint)
      .concat(brainLines(mapped))
      .concat(designBlueprintLines(mapped, 0))
      .concat(measurementLines(mapped))
      .concat(brainUpgradeLines(mapped, blueprint))
        .concat(capabilityLines(mapped))
      .concat(capabilityLines(mapped))
      : [STRICT_RULE_LINE, ''];
    guideTitleLines(ctx, 'section').forEach(function (l) {
      lines.push(l);
    });
    if (!mapped) {
      lines.push('## Section - Not Detected');
      lines.push('');
      lines.push('- No section was captured (Not Detected). ' +
        'Use Scan Section and click the section on the page, ' +
        'then copy again. Nothing here is a measured section ' +
        'instruction.');
      lines.push('');
      return lines;
    }
    var section = mapped.section;
    lines.push('Section: ' +
      (section.suggested_name || section.type || 'section') +
      ' (' + (section.type || 'section') +
      ', detection confidence ' +
      (section.confidence || 'Not Detected') + ')');
    lines.push('');
    /* PF7-035 dedupe: standing rules and content
     * replacement are stated once, in guideTitleLines
     * above; they were repeated here a second time. */
    hierarchyLines(mapped).forEach(function (l) {
      lines.push(l);
    });
    containerBlock(mapped, '**Section container**',
      blueprint, ctx.pack).forEach(function (l) {
        lines.push(l);
      });
    lines.push('## Elements');
    lines.push('');
    sectionElements(mapped, '1', ctx.pack)
      .forEach(function (l) { lines.push(l); });
    lines.push('## Target environment and knowledge');
    lines.push('');
    targetHonestyLines(ctx).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    lines.push('## Responsive behaviour');
    lines.push('');
    sectionResponsiveLines(blueprint, section,
      blueprint.elementor_environment)
      .forEach(function (l) { lines.push(l); });
    lines.push('');
    lines.push('## Section assets');
    lines.push('');
    assetSubsetLines(ctx, 'section').forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    lines.push('## Screenshot references');
    lines.push('');
    screenshotReferenceLines(ctx, 'section')
      .forEach(function (l) { lines.push(l); });
    lines.push('');
    lines.push('## Known limitations and confidence');
    lines.push('');
    limitationsLines(ctx, 'section').forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    lines.push('## Final build checklist');
    lines.push('');
    checklistLines(ctx, 'section').forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    return lines;
  }

  function standaloneGuideLines(ctx, kind) {
    var blueprint = ctx.blueprint;
    var mapped = kind === 'header' ? ctx.plan.header
      : ctx.plan.footer;
    /* PF7-035: BUILD SPEC and mandatory steps first in
     * header/footer prompts too, when captured. */
    var lines = (mapped && mapped.section &&
      mapped.section.root) ? buildSpecLines(mapped, blueprint)
        .concat(brainLines(mapped))
        .concat(designBlueprintLines(mapped, kind))
        .concat(measurementLines(mapped))
      .concat(brainUpgradeLines(mapped, blueprint))
      : [STRICT_RULE_LINE, ''];
    guideTitleLines(ctx, kind).forEach(function (l) {
      lines.push(l);
    });
    var label = kind === 'header' ? 'Header' : 'Footer';
    if (!mapped) {
      lines.push('## ' + label + ' - Not Detected');
      lines.push('');
      lines.push('- No ' + kind + ' was captured for this ' +
        'page (Not Detected). This file exists so the ' +
        'export set is complete and the absence is stated ' +
        'plainly instead of guessed.');
      lines.push('- To capture it: open the source page, ' +
        'run Scan ' + label + ' (or Pick ' + label +
        ' and click the ' + kind + '), run Responsive Scan ' +
        'for tablet and mobile behaviour, then export ' +
        'again.');
      lines.push('- Until then, keep the target site ' +
        'existing Theme Builder ' + kind +
        ' or build one from your own design decisions; ' +
        'nothing in this file is a measured ' + kind +
        ' instruction.');
      lines.push('');
      lines.push('## Target environment and knowledge');
      lines.push('');
      targetHonestyLines(ctx).forEach(function (l) {
        lines.push(l);
      });
      lines.push('');
      lines.push('## ' + label + ' assets');
      lines.push('');
      assetSubsetLines(ctx, kind).forEach(function (l) {
        lines.push(l);
      });
      lines.push('');
      lines.push('## Screenshot references');
      lines.push('');
      screenshotReferenceLines(ctx, kind).forEach(function (l) {
        lines.push(l);
      });
      lines.push('');
      lines.push('## Known limitations and confidence');
      lines.push('');
      lines.push('- ' + label + ' structure, geometry, ' +
        'typography, behaviour and responsive changes: ' +
        'Not Detected (not captured). Confidence: Not ' +
        'Detected.');
      lines.push('');
      lines.push('## Final build checklist');
      lines.push('');
      lines.push('- [ ] Capture the ' + kind +
        ' (Scan ' + label + '), re-export, and build from ' +
        'the measured guide instead of this stub.');
      lines.push('');
      return lines;
    }
    lines.push('## Theme Builder workflow');
    lines.push('');
    var block = kind === 'header'
      ? headerBlock(mapped, 0, blueprint, ctx.pack,
          { standalone: true })
      : footerBlock(mapped, 0, blueprint, ctx.pack,
          { standalone: true });
    block.forEach(function (l) { lines.push(l); });
    lines.push('## Target environment and knowledge');
    lines.push('');
    targetHonestyLines(ctx).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    lines.push('## Responsive behaviour');
    lines.push('');
    sectionResponsiveLines(blueprint, mapped.section,
      blueprint.elementor_environment)
      .forEach(function (l) { lines.push(l); });
    if (kind === 'header') {
      autoMenuLines(blueprint).forEach(function (l) {
        lines.push(l);
      });
      lines.push('- Keyboard behaviour (focus order, ' +
        'Escape to close, arrow keys in menus): Not ' +
        'Detected unless a record above says otherwise; ' +
        'test the clone with the keyboard only.');
    }
    lines.push('');
    lines.push('## Hover and focus behaviour');
    lines.push('');
    hoverBehaviourLines(blueprint, kind).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    lines.push('## ' + label + ' assets');
    lines.push('');
    assetSubsetLines(ctx, kind).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    lines.push('## Screenshot references');
    lines.push('');
    screenshotReferenceLines(ctx, kind).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    lines.push('## Known limitations and confidence');
    lines.push('');
    limitationsLines(ctx, kind).forEach(function (l) {
      lines.push(l);
    });
    lines.push('- ' + label + ' detection confidence: ' +
      (mapped.section.confidence_level ||
        mapped.section.confidence || 'Not Detected') + '.');
    lines.push('');
    lines.push('## Final build checklist');
    lines.push('');
    checklistLines(ctx, kind).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    return lines;
  }

  /* ---------------- Export QA (v4 24.4) ---------------- */
  function exportQaChecks(ctx, files) {
    var checks = [];
    function check(id, ok, detail, applicable) {
      checks.push({
        id: id,
        status: applicable === false ? 'not-applicable'
          : ok ? 'pass' : 'fail',
        detail: detail
      });
    }
    var byKind = {};
    files.forEach(function (f) { byKind[f.kind] = f; });
    var main = byKind.main ? byKind.main.content : '';
    var header = byKind.header ? byKind.header.content : '';
    var footer = byKind.footer ? byKind.footer.content : '';
    var positions = MAIN_PARTS.map(function (part) {
      return main.indexOf('## ' + part);
    });
    var ordered = positions.every(function (pos, i) {
      return pos !== -1 &&
        (i === 0 || pos > positions[i - 1]);
    });
    check('export-nineteen-parts', ordered,
      ordered ? 'all nineteen section 15 parts present in ' +
        'order'
        : 'missing or out-of-order parts: ' +
          MAIN_PARTS.filter(function (part, i) {
            return positions[i] === -1;
          }).join(', '));
    check('export-guides-separate',
      !!byKind.header && !!byKind.footer &&
        header.indexOf('<details>') === -1 &&
        footer.indexOf('<details>') === -1 &&
        main.indexOf('<details>') === -1 &&
        header.indexOf('## 01.') === -1 &&
        footer.indexOf('## 01.') === -1,
      'header and footer are standalone files, no ' +
      'collapsible parts inside the main guide');
    var manifestIds = {};
    var manifest = null;
    try {
      manifest = JSON.parse(byKind.manifest_json.content);
      (manifest.assets || []).concat(manifest.excluded || [])
        .forEach(function (a) {
          if (a.asset_id) manifestIds[a.asset_id] = true;
        });
    } catch (e) { manifest = null; }
    var dangling = [];
    [main, header, footer].forEach(function (text) {
      var found = text.match(/\*\*(asset-[a-zA-Z0-9-]+)\*\*/g) ||
        [];
      found.forEach(function (m) {
        var id = m.replace(/\*/g, '');
        if (!manifestIds[id] &&
            dangling.indexOf(id) === -1) {
          dangling.push(id);
        }
      });
    });
    check('export-asset-references-resolve',
      !!manifest && dangling.length === 0,
      manifest
        ? (dangling.length
            ? 'dangling asset ids: ' + dangling.join(', ')
            : 'every guide asset id resolves to a manifest ' +
              'entry')
        : 'manifest JSON did not parse');
    var cssProblems = scanCssSections(main + '\n' + header +
      '\n' + footer, []);
    var cssOk = cssProblems.length === 0;
    check('export-css-copy-pasteable', cssOk,
      cssOk ? 'CSS blocks fenced and selector-scoped with ' +
        'placement instructions'
        : 'CSS violations: ' +
          cssProblems.join('; ').slice(0, 200));
    var shotIds = {};
    screenshotEntries(ctx.blueprint).forEach(function (e) {
      if (e.id) shotIds[e.id] = true;
    });
    var unresolvedShots = [];
    ctx.sections.forEach(function (sec) {
      if (sec.screenshot_ref && !shotIds[sec.screenshot_ref]) {
        unresolvedShots.push(sec.screenshot_ref);
      }
    });
    check('export-screenshot-references',
      main.indexOf('## 17. Screenshot References') !== -1,
      unresolvedShots.length
        ? 'screenshot part present; unresolved refs named: ' +
          unresolvedShots.join(', ')
        : 'screenshot part present with status and ' +
          'availability per entry');
    check('export-confidence-limitations-visible',
      main.indexOf('## 18. Known Limitations and ' +
        'Confidence') !== -1 &&
        header.indexOf('Known limitations') !== -1 &&
        footer.indexOf('Known limitations') !== -1,
      'limitations and confidence visible in every guide');
    var tokenPattern =
      /[?&](token|access_token|api_key|apikey|signature|sig|auth|password|secret|session|key)=[^&\s)]+/i;
    var tokenHit = files.filter(function (f) {
      return tokenPattern.test(f.content || '') ||
        tokenPattern.test(f.filename);
    }).map(function (f) { return f.kind; });
    check('export-token-free', tokenHit.length === 0,
      tokenHit.length
        ? 'token-bearing parameters found in: ' +
          tokenHit.join(', ')
        : 'no token-bearing URL parameters in any file');
    check('export-no-html-widget',
      !/(add|insert|use) an? (Elementor )?HTML widget(?! is never)/i
        .test(main + header + footer),
      'HTML widget never recommended');
    check('export-no-em-dashes',
      !/[—–]/.test(main + header + footer),
      'no em or en dashes in guides');
    check('export-manifest-present',
      !!byKind.manifest_json && !!byKind.manifest_csv &&
        byKind.manifest_csv.content.length > 0,
      'manifest JSON and CSV in the export set');
    return checks;
  }

  function exportSummaryLine(set) {
    var qa = set.qa_counts;
    return 'Export set: ' + set.files.length + ' files (' +
      set.files.map(function (f) { return f.kind; })
        .join(', ') + '); export QA ' + qa.pass + ' pass, ' +
      qa.fail + ' fail, ' + qa['not-applicable'] +
      ' not-applicable; screenshots ' +
      (set.screenshot_bytes_included
        ? 'included in bundle (' +
          set.screenshot_bytes_included + ' image(s))'
        : 'metadata-only, no image bytes bundled') + '.';
  }

  function generateExports(blueprint, pack, options) {
    var ctx = buildContext(blueprint, pack, options);
    var assetCore = root.PixelForgeAssets;
    var manifestJson = assetCore && assetCore.buildManifest
      ? JSON.stringify(assetCore.buildManifest(blueprint),
          null, 2) + '\n'
      : JSON.stringify({ assets: [], excluded: [],
          note: 'Asset library core not loaded; manifest ' +
            'Not Detected.' }, null, 2) + '\n';
    var manifestCsv = assetCore && assetCore.buildManifestCsv
      ? assetCore.buildManifestCsv(blueprint)
      : 'asset_id,kind,download_status\n';
    var files = [
      { kind: 'main', filename: ctx.filenames.main,
        mime: 'text/markdown',
        content: finalizeGuide(
          mainGuideLines(ctx).join('\n'),
          { footer: true }) },
      { kind: 'header', filename: ctx.filenames.header,
        mime: 'text/markdown',
        content: finalizeGuide(
          standaloneGuideLines(ctx, 'header').join('\n'),
          { footer: true }) },
      { kind: 'footer', filename: ctx.filenames.footer,
        mime: 'text/markdown',
        content: finalizeGuide(
          standaloneGuideLines(ctx, 'footer').join('\n'),
          { footer: true }) },
      { kind: 'manifest_json',
        filename: ctx.filenames.manifest_json,
        mime: 'application/json',
        content: finalizeGuide(manifestJson, { raw: true }) },
      { kind: 'manifest_csv',
        filename: ctx.filenames.manifest_csv,
        mime: 'text/csv',
        content: finalizeGuide(manifestCsv, { raw: true }) }
    ];
    var checks = exportQaChecks(ctx, files);
    var counts = { pass: 0, fail: 0, 'not-applicable': 0 };
    checks.forEach(function (c) { counts[c.status]++; });
    var set = {
      files: files,
      filenames: ctx.filenames,
      generated_at: ctx.now.toISOString(),
      qa_checks: checks,
      qa_counts: counts,
      screenshot_bytes_included: ctx.screenshotBytes
        ? Object.keys(ctx.screenshotBytes).length : 0,
      header_captured: !!ctx.plan.header,
      footer_captured: !!ctx.plan.footer
    };
    set.summary = exportSummaryLine(set);
    set.exports_record = {
      status: 'recorded',
      generated_at: set.generated_at,
      files: files.map(function (f) {
        return { kind: f.kind, filename: f.filename };
      }),
      bundle_filename: ctx.filenames.bundle,
      main_part_count: MAIN_PARTS.length,
      header_captured: set.header_captured,
      footer_captured: set.footer_captured,
      screenshot_bytes_included:
        set.screenshot_bytes_included,
      export_qa_counts: counts,
      evidence: 'Measured',
      confidence: counts.fail ? 'Medium' : 'High'
    };
    return set;
  }

  /* Copy text per scan scope (owner correction 2026-12-12):
   * Full Page is the page body sections only; header and
   * footer are separate scans (Scan Header / Scan Footer) and
   * are never appended to the Full Page prompt. */
  function combinedPromptText(files) {
    var byKind = {};
    (files || []).forEach(function (f) { byKind[f.kind] = f; });
    var file = byKind.main;
    if (!file || !file.content) return '';
    return '# PixelForge: Main Page Master Build Prompt\n\n' +
      String(file.content).replace(/\s+$/, '') + '\n';
  }

  /* Per-section copy blocks (PF7-021): split the full
   * prompt at PF-COPY-SECTION markers so the builder can
   * take one section at a time instead of an 8MB prompt. */
  function sectionCopyBlocks(text) {
    var parts = String(text || '').split(
      /<!-- PF-COPY-SECTION (\d+) START[^>]*-->/);
    var blocks = [];
    for (var i = 1; i < parts.length; i += 2) {
      blocks.push({ index: Number(parts[i]),
        text: (parts[i + 1] || '').trim() });
    }
    return blocks;
  }

  /* Per-section prompts (PF7-031, owner addition): each
   * section gets a self-contained prompt with full build
   * rules and only that section measurements, so the AI
   * never needs the huge full-page prompt. */
  function sectionPrompts(blueprint, pack, options) {
    var sections = (blueprint && blueprint.pages &&
      blueprint.pages[0] &&
      blueprint.pages[0].sections) || [];
    return sections.map(function (section, i) {
      var clone = JSON.parse(JSON.stringify(blueprint));
      clone.pages[0].sections = [clone.pages[0].sections[i]];
      clone.header = null;
      clone.footer = null;
      var name = section.suggested_name || section.type ||
        ('Section ' + (i + 1));
      var text = '';
      try {
        text = generateSectionPrompt(clone, pack,
          Object.assign({}, options,
            { auto_merge: false }));
      } catch (e) {
        text = '# PixelForge: Section Build Prompt\n\n' +
          'Section ' + (i + 1) + ' (' + name + ') could ' +
          'not be generated: ' + e.message +
          '. Not Detected, do not invent measurements.\n';
      }
      return { index: i + 1, name: name, text: text,
        chars: text.length };
    });
  }

  function generateCombinedPrompt(blueprint, pack, options) {
    var set = generateExports(blueprint, pack, options);
    var byKind = {};
    (set.files || []).forEach(function (f) { byKind[f.kind] = f; });
    function viewText(kind, title) {
      var file = byKind[kind];
      return file && file.content
        ? '# PixelForge: ' + title + '\n\n' +
          String(file.content).replace(/\s+$/, '') + '\n'
        : '';
    }
    /* PF7-052 two brains, two prompts: Classic prompt
     * and Atomic prompt, each self-contained section-
     * wise with own BUILD SPEC/steps/settings order,
     * shared capture/measurement core. */
    var classicText = '# PixelForge: Main Page Master Build Prompt ' +
      '(Classic Prompt, Classic Brain)' +
      '\n\n' + generate(blueprint, pack,
        Object.assign({}, options,
          { body_only: true, model: 'classic' }))
        .replace(/\s+$/, '') + '\n';
    var atomicText = '# PixelForge: Main Page Master Build Prompt ' +
      '(Atomic Prompt, Atomic Brain, Elementor v4)' +
      '\n\n' + generate(blueprint, pack,
        Object.assign({}, options,
          { body_only: true, model: 'atomic' }))
        .replace(/\s+$/, '') + '\n';
    var fullText = classicText;
    return { text: fullText,
      classic_text: classicText,
      atomic_text: atomicText,
      views: {
        full: fullText,
        classic: classicText,
        atomic: atomicText,
        header: viewText('header', 'Header Builder Guide'),
        footer: viewText('footer', 'Footer Builder Guide'),
        section: generateSectionPrompt(blueprint, pack, options)
      },
      section_blocks: sectionCopyBlocks(fullText),
      section_prompts: sectionPrompts(blueprint, pack, options),
      qa_counts: set.qa_counts, summary: set.summary,
      exports_record: set.exports_record,
      generated_at: set.generated_at,
      header_captured: set.header_captured,
      footer_captured: set.footer_captured };
  }

  function generate(blueprint, pack, options) {
    var ctx = buildContext(blueprint, pack, options);
    var text = finalizeGuide(mainGuideLines(ctx).join('\n'),
      { footer: true, model: options && options.model });
    if (options && options.optimized) {
      var brain = brainModule();
      var block = brain && brain.optimizedLines
        ? brain.optimizedLines().join('\n') + '\n'
        : '## OPTIMIZED BUILD (brain in control)\n' +
          '- Lightning fast, pro smooth motion, ' +
          'measured timing per element, visually ' +
          'better where possible, design identity ' +
          'unchanged.\n\n';
      var nl = text.indexOf('\n');
      text = nl === -1 ? block + text
        : text.slice(0, nl + 1) + '\n' + block +
          text.slice(nl + 1);
    }
    return text;
  }

  function generateSectionPrompt(blueprint, pack, options) {
    var ctx = buildContext(blueprint, pack,
      Object.assign({}, options, { guide_kind: 'section' }));
    /* PF7-035: no title preamble; the BUILD SPEC box is
     * the first thing in the section prompt. */
    return finalizeGuide(sectionGuideLines(ctx).join('\n'),
      { footer: true, model: options && options.model })
      .replace(/\s+$/, '') + '\n';
  }

  function generateHeaderGuide(blueprint, pack, options) {
    var ctx = buildContext(blueprint, pack,
      Object.assign({}, options, { guide_kind: 'header' }));
    return finalizeGuide(
      standaloneGuideLines(ctx, 'header').join('\n'),
      { footer: true });
  }

  function generateFooterGuide(blueprint, pack, options) {
    var ctx = buildContext(blueprint, pack,
      Object.assign({}, options, { guide_kind: 'footer' }));
    return finalizeGuide(
      standaloneGuideLines(ctx, 'footer').join('\n'),
      { footer: true });
  }

  /* ---------------- Bundle ZIP (store, no dependency) ------- */
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) {
          c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        }
        CRC_TABLE[n] = c >>> 0;
      }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8Bytes(text) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(text);
    }
    var encoded = unescape(encodeURIComponent(text));
    var bytes = new Uint8Array(encoded.length);
    for (var i = 0; i < encoded.length; i++) {
      bytes[i] = encoded.charCodeAt(i);
    }
    return bytes;
  }

  /* entries: [{name, content(string) | bytes(Uint8Array)}].
   * Deterministic for identical input and date. */
  function buildBundleZip(entries, now) {
    var seen = {};
    entries.forEach(function (entry) {
      if (seen[entry.name]) {
        throw new Error('Duplicate bundle entry: ' +
          entry.name);
      }
      seen[entry.name] = true;
    });
    var date = now instanceof Date ? now : new Date(now);
    if (isNaN(date.getTime())) date = new Date();
    var dosTime = ((date.getUTCHours() & 31) << 11) |
      ((date.getUTCMinutes() & 63) << 5) |
      ((Math.floor(date.getUTCSeconds() / 2)) & 31);
    var dosDate = (((date.getUTCFullYear() - 1980) & 127) << 9) |
      (((date.getUTCMonth() + 1) & 15) << 5) |
      (date.getUTCDate() & 31);
    var chunks = [];
    var central = [];
    var offset = 0;
    function push(bytes) {
      chunks.push(bytes);
      offset += bytes.length;
    }
    function u16(v) {
      return new Uint8Array([v & 255, (v >>> 8) & 255]);
    }
    function u32(v) {
      return new Uint8Array([v & 255, (v >>> 8) & 255,
        (v >>> 16) & 255, (v >>> 24) & 255]);
    }
    entries.forEach(function (entry) {
      var nameBytes = utf8Bytes(entry.name);
      var data = entry.bytes instanceof Uint8Array
        ? entry.bytes : utf8Bytes(String(entry.content || ''));
      var crc = crc32(data);
      var localOffset = offset;
      push(u32(0x04034b50));
      push(u16(20)); push(u16(0x0800)); push(u16(0));
      push(u16(dosTime)); push(u16(dosDate));
      push(u32(crc)); push(u32(data.length));
      push(u32(data.length));
      push(u16(nameBytes.length)); push(u16(0));
      push(nameBytes);
      push(data);
      central.push({ nameBytes: nameBytes, crc: crc,
        size: data.length, offset: localOffset });
    });
    var centralStart = offset;
    central.forEach(function (entry) {
      push(u32(0x02014b50));
      push(u16(20)); push(u16(20)); push(u16(0x0800));
      push(u16(0)); push(u16(dosTime)); push(u16(dosDate));
      push(u32(entry.crc)); push(u32(entry.size));
      push(u32(entry.size));
      push(u16(entry.nameBytes.length));
      push(u16(0)); push(u16(0)); push(u16(0)); push(u16(0));
      push(u32(0)); push(u32(entry.offset));
      push(entry.nameBytes);
    });
    var centralSize = offset - centralStart;
    push(u32(0x06054b50));
    push(u16(0)); push(u16(0));
    push(u16(central.length)); push(u16(central.length));
    push(u32(centralSize)); push(u32(centralStart));
    push(u16(0));
    var total = chunks.reduce(function (sum, c) {
      return sum + c.length;
    }, 0);
    var out = new Uint8Array(total);
    var pos = 0;
    chunks.forEach(function (c) {
      out.set(c, pos);
      pos += c.length;
    });
    return out;
  }

  /* Bundle entries for an export set. screenshotBytes maps
   * entry id -> Uint8Array (popup IndexedDB flow only). */
  function bundleEntries(set, blueprint, screenshotBytes) {
    var entries = set.files.map(function (f) {
      return { name: f.filename, content: f.content };
    });
    if (screenshotBytes) {
      screenshotEntries(blueprint).forEach(function (e) {
        if (e.status === 'captured' && screenshotBytes[e.id]) {
          entries.push({
            name: screenshotFileName(e),
            bytes: screenshotBytes[e.id]
          });
        }
      });
    }
    return entries;
  }

  var PixelForgeMasterPrompt = { generate: generate,
    generateExports: generateExports,
    generateCombinedPrompt: generateCombinedPrompt,
    combinedPromptText: combinedPromptText,
    generateSectionPrompt: generateSectionPrompt,
    generateHeaderGuide: generateHeaderGuide,
    generateFooterGuide: generateFooterGuide,
    exportFilenames: exportFilenames,
    exportQaChecks: function (blueprint, pack, options) {
      var set = generateExports(blueprint, pack, options);
      return set.qa_checks;
    },
    buildBundleZip: buildBundleZip,
    bundleEntries: bundleEntries,
    MAIN_PARTS: MAIN_PARTS,
    mappingSummaryLines: mappingSummaryLines,
    cssTranslationSummaryLines: cssTranslationSummaryLines,
    scanCssSections: scanCssSections,
    gapBlockLines: gapBlockLines,
    placementLines: placementLines,
    packIdentityLines: packIdentityLines,
    knowledgeSourceLine: knowledgeSourceLine,
    assetSummaryLine: assetSummaryLine,
    assetMappingLines: assetMappingLines,
    effectiveBlueprint: effectiveBlueprint,
    sectionCopyBlocks: sectionCopyBlocks,
    detectBrandTokens: detectBrandTokens,
    collectContentBlocks: collectContentBlocks,
    contentReplacementLines: contentReplacementLines,
    validatePromptText: validatePromptText,
    playbookLines: function () {
      var playbook = decisionPlaybookModule();
      return playbook ? playbook.playbookLines() : [];
    } };
  root.PixelForgeMasterPrompt = PixelForgeMasterPrompt;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeMasterPrompt;
  }
})(typeof window !== 'undefined' ? window : globalThis);

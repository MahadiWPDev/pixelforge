/*
 * PixelForge: Master Build Prompt generator (v2, pack powered).
 *
 * Turns a captured Blueprint into the Master Build Prompt: a structured,
 * section by section Markdown document that a human or an AI follows
 * inside Elementor to rebuild the captured page exactly. The mapping
 * decisions come from mapper.js (PixelForgeMapper) driven by the
 * distilled Knowledge Pack (PF_PACK), so every widget block carries the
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
  var DEVICE_ORDER = ['laptop', 'tablet_extra', 'tablet', 'mobile_extra', 'mobile'];

  function str(v) { return v === undefined || v === null ? '' : String(v); }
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
        (ev.direction || 'max-width') +
        ', Source); Phase 4 generates the CSS, none is generated here';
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
      'Knowledge Pack source-environment values, not target ' +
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

  /* J2: gap wording follows the Custom CSS gate. Unavailable
   * means no paste instruction into a control the target is
   * known not to have; the CSS is reference only with the
   * native approximation named. */
  function gapBlockLines(g, availability, where) {
    var gate = g.classification &&
      g.classification.custom_css_gate;
    var state = gate ? gate.state
      : availability && availability.custom_css === 'available'
        ? 'available'
        : availability &&
            availability.custom_css === 'unavailable'
          ? 'unavailable' : 'unknown';
    var lines = [];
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
        absence.name + '" in Knowledge Pack ' +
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
        el.widgetKey + '" in Knowledge Pack ' +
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
        '" in Knowledge Pack ' + packVersionOf(pack) +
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
        ' in Knowledge Pack ' + packVersionOf(pack) +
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
      'Knowledge Pack ' + packVersionOf(pack) +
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
        'Knowledge Pack ' + packVersionOf(pack) + ')';
    }
    if (!slug || slug === 'container' ||
        !(pack && pack.widgets && pack.widgets[slug])) {
      return ' (source: container profile, Knowledge ' +
        'Pack ' + packVersionOf(pack) + ')';
    }
    return ' (source: pack record "' + slug + '")';
  }

  function elementBlock(el, numberLabel, pack) {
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
    if (el.capability) {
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
        ', Knowledge Pack ' + packVersionOf(pack) + ']');
    }
    if (el.limitations && el.limitations.length) {
      lines.push('- Known limits (from the profile record ' +
        'named above; baseline facts, unverified for the ' +
        'target):');
      el.limitations.forEach(function (l) {
        lines.push('  - ' + l +
          limitationSourceSuffix(el, pack, l));
      });
    }
    nativeGroups(lines, el.native);
    el.gaps.forEach(function (g) {
      gapBlockLines(g, availability, 'element')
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
    mapped.elements.forEach(function (el) {
      var indent = '  ';
      for (var i = 0; i < el.depth; i++) indent += '  ';
      var label = shortText(el.comp.text, 40);
      var kindLabel = el.kind === 'widget' ? el.title : (el.kind === 'pattern' ? el.title : 'Container');
      lines.push(indent + '- ' + kindLabel + (label ? ': "' + label + '"' : ''));
    });
    lines.push('');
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
    var table = deviceTable(rootComp, blueprint, mapped.section);
    if (table.length) {
      lines.push('- Per device values for this container:');
      table.forEach(function (l) { lines.push(l); });
    }
    mapped.container.gaps.forEach(function (g) {
      var cAvail = (mapped.container.decision &&
        mapped.container.decision.target_availability) || {};
      gapBlockLines(g, cAvail, 'container')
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

  function sectionElements(mapped, prefix, pack) {
    var lines = [];
    mapped.elements.forEach(function (el, i) {
      elementBlock(el, prefix + '.' + (i + 1), pack).forEach(function (l) { lines.push(l); });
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

  function headerBlock(mapped, partNo, blueprint, pack) {
    var header = mapped.section;
    var rootComp = header.root || {};
    var s = rootComp.styles || {};
    var lines = [];
    lines.push('## Part ' + partNo + ': Header (separate build)');
    lines.push('');
    lines.push('<details>');
    lines.push('<summary>HEADER: separate build instructions, open to view</summary>');
    lines.push('');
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
      lines.push('- Mobile menu: below the dropdown breakpoint the Nav Menu collapses behind the toggle button. Check the toggle color and the dropdown background against the source at the narrowest tested width named in Part 1 (or run Responsive Scan first if none was tested).');
      lines.push('');
    });
    lines.push('</details>');
    lines.push('');
    return lines;
  }

  function footerBlock(mapped, partNo, blueprint, pack) {
    var lines = [];
    lines.push('## Part ' + partNo + ': Footer (separate build)');
    lines.push('');
    lines.push('<details>');
    lines.push('<summary>FOOTER: separate build instructions, open to view</summary>');
    lines.push('');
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
    lines.push('</details>');
    lines.push('');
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
      lines.push('   - Knowledge Pack: this pack carries no ' +
        'identity record (Not Detected), so widget capability ' +
        'and limitation text below cannot be traced to a pack ' +
        'version. Treat every capability claim as unverified ' +
        'for the target and confirm each widget on the ' +
        'destination site.');
      return lines;
    }
    var env = identity.baseline_environment || {};
    lines.push('   - Knowledge Pack version: ' +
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
  function generate(blueprint, pack, options) {
    pack = pack || root.PF_PACK || {};
    var mapper = root.PixelForgeMapper;
    if (!mapper) throw new Error('PixelForgeMapper is not loaded.');
    var plan = mapper.map(blueprint, pack, root.PF_KNOWLEDGE || null, options);
    var lines = [];
    var page = (blueprint.pages && blueprint.pages[0]) || { sections: [] };
    var sections = page.sections || [];
    var src = blueprint.source || {};

    var typeCounts = {};
    sections.forEach(function (sec) { typeCounts[sec.type] = (typeCounts[sec.type] || 0) + 1; });
    var typeSummary = Object.keys(typeCounts).map(function (t) { return typeCounts[t] + ' ' + t; }).join(', ');

    lines.push('# PixelForge Master Build Prompt');
    lines.push('');
    lines.push('Source: ' + (src.url || ''));
    if (src.title) lines.push('Page title: ' + src.title);
    lines.push('Capture ID: ' + (blueprint.capture_id || ''));
    lines.push('Generated: ' + new Date().toISOString());
    lines.push('Page type: page with ' + sections.length + ' body sections' + (typeSummary ? ' (' + typeSummary + ')' : '') +
      (plan.header ? ', plus a separate header' : '') + (plan.footer ? ' and a separate footer' : '') + '.');
    if (blueprint.hifi_capture) {
      lines.push('High-fidelity data: matched author rules, pseudo-element styles and hover/focus values were captured for ' +
        blueprint.hifi_capture.nodes_with_hifi + ' key elements, so authored units (%, vw, clamp()) are preserved where the source used them.');
      if (blueprint.hifi_capture.conflicts_recorded) {
        lines.push('Authored CSS conflicts: ' +
          blueprint.hifi_capture.conflicts_recorded +
          ' conflicting declaration groups were recorded with winners ' +
          'marked where determinable; indeterminable conflicts keep ' +
          'every value in the Blueprint and must be checked by eye.');
      }
    }
    if (blueprint.page_geometry && blueprint.page_geometry.content) {
      var content = blueprint.page_geometry.content;
      if (content.max_width_px) {
        lines.push('Page geometry: main content max-width is about ' +
          content.max_width_px + 'px (Inferred from repeated centred ' +
          'max-width components), actual content width ' +
          content.actual_width_px + 'px with ' + content.left_gutter_px +
          'px left and ' + content.right_gutter_px + 'px right gutters ' +
          'at the capture viewport.');
      } else {
        lines.push('Page geometry: no boxed content max-width was ' +
          'detected at the capture viewport; sections are treated as ' +
          'full-width unless their own records say otherwise.');
      }
    }
    lines.push('');
    lines.push('**Build rules (read first):** For every element, first use Elementor and Elementor Pro native widget settings. ' +
      'Only where native settings cannot reach the source design, use the Custom CSS block given with that element, pasted into that widget under Advanced > Custom CSS. ' +
      'The Elementor HTML widget is never used and never recommended, because content inside it can only be edited by editing code. ' +
      'All headings, text, images, buttons and form fields stay editable in their widget Content settings. ' +
      'Every widget block below states what the widget can do, its known limits from the Elementor Knowledge Pack, and why it was chosen, so no separate Elementor knowledge is needed to follow this prompt.');
    lines.push('');

    /* ---------------- Part 1: Global setup ---------------- */
    var partNo = 1;
    lines.push('## Part 1: Global setup');
    lines.push('');
    lines.push('1. Create the page as a draft. Set the page template to **Elementor Full Width** (Page Attributes, Template). Use Elementor Canvas only if the source page has no header or footer of its own and the theme header must disappear completely.');
    lines.push('2. Open the page with Elementor and keep the Navigator (F11) open while building.');
    packIdentityLines(pack, blueprint.elementor_environment)
      .forEach(function (l) { lines.push(l); });
    var bp = pack.breakpoints || {};
    var modes = bp.modes || {};
    function bpValue(key) {
      var m = modes[key];
      if (!m) return '';
      if (m.value) return m.value + ' px';
      if (m.max_width) return m.max_width + ' px';
      if (m.min_width) return m.min_width + ' px';
      return '';
    }
    responsiveSetupLines(blueprint, bpValue,
      bp.feature_name || 'Additional Custom Breakpoints',
      blueprint.elementor_environment)
      .forEach(function (l) { lines.push(l); });
    /* H2/H4 + I3/J5: ask-and-label and detected summary.
     * Unknown target facts are an explicit question for the
     * builder, never baseline values dressed as target facts.
     * Detected presence, declared facts, conflicts and the
     * Atomic warning each say exactly what they rest on. */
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
      lines.push('   - Target environment (' + sourceLabel +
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
        lines.push('   - Widgets observed rendered on the ' +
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
          lines.push('   - Detection suggestion (not a ' +
            'detected fact): ' + sug);
        });
      }
      (targetEnv.conflicts || []).forEach(function (c) {
        lines.push('   - Target source conflict (' + c.field +
          ', winning source ' + c.winning_source + '): ' +
          c.detail);
      });
      var declaredBps = targetField('enabled_breakpoints');
      if (declaredBps) {
        lines.push('   - Declared target breakpoints: ' +
          Object.keys(declaredBps).map(function (mode) {
            var b = declaredBps[mode];
            return mode + ' ' + (b.enabled
              ? 'enabled' + (b.value ? ' at ' + b.value + ' px' : '')
              : 'disabled');
          }).join(', ') + ' (user-declared' +
          (targetEnv.breakpoints_complete
            ? ', complete set declared' : '') + ').');
      } else {
        lines.push('   - Target breakpoints were not declared; the baseline device model above stays unverified for the target. Confirm which devices are enabled on the destination site and at what values. Scoped-media-query recommendations in this prompt stay valid regardless of device enablement.');
      }
      (targetEnv.warnings || []).forEach(function (w) {
        lines.push('   - Target warning: ' + w);
      });
    } else {
      lines.push('   - Target environment: not declared and not detected. Before building, confirm on the destination site: Elementor version, whether Elementor Pro is present, which breakpoints are enabled and at what values, whether Custom CSS is available, whether Theme Builder is available, and whether the editor is the classic or Atomic editor (this plan assumes classic containers and widgets, unverified for the target). Every Pro widget, Custom CSS block, Motion Effects setting, Theme Builder instruction and breakpoint value in this prompt is unverified for the target until then, with the fallback named per element. The baseline Knowledge Pack inventory is not a live inspection of the destination site. Scoped-media-query recommendations stay valid regardless of device enablement.');
    }
    if (plan.mapping_decisions &&
        plan.mapping_decisions.atomic_warning) {
      lines.push('   - Atomic editor warning: ' +
        plan.mapping_decisions.atomic_warning.detail);
    }
    var tokens = blueprint.design_tokens || {};
    if (tokens.colors && tokens.colors.length) {
      lines.push('4. Site Settings, Global Colors: add these captured colors as global colors (most used first), then use the globals while building instead of pasting hex values each time:');
      tokens.colors.slice(0, 10).forEach(function (c) {
        lines.push('   - ' + c.value + ' (used as ' + (c.usage || 'color') + ', ' + (c.count || 0) + ' times)');
      });
      var roles = (tokens.color_roles || []).filter(function (r) {
        return r.value;
      });
      if (roles.length) {
        lines.push('   Colour roles (Inferred from usage): ' +
          roles.map(function (r) {
            return r.role + ' ' + r.value;
          }).join(', ') + '.');
      }
    }
    if (tokens.typography && tokens.typography.length) {
      lines.push('5. Site Settings, Global Fonts: add these captured font stacks (most used first). Load the fonts first (Google Fonts or Custom Fonts), then set the globals:');
      tokens.typography.slice(0, 6).forEach(function (t) {
        lines.push('   - ' + t.font_family + ' at ' + (t.font_size || '') + ', weight ' + (t.font_weight || '') + ', line height ' + (t.line_height || ''));
      });
    }
    var fontFamilies = (blueprint.fonts && blueprint.fonts.families) || [];
    if (fontFamilies.length) {
      lines.push('   Font sources: ' + fontFamilies.slice(0, 6).map(
        function (f) {
          return f.family + ' (' +
            (f.source ? f.source.classification : 'unknown') +
            ', weights ' + (f.weights || []).join('/') + ')';
        }).join(', ') + '. Unknown means the source was not verified; use the closest available substitute and expect small visual differences.');
    }
    if (tokens.spacing && tokens.spacing.length) {
      lines.push('   Spacing scale (repeated values only): ' +
        tokens.spacing.map(function (t) {
          return t.value_px + 'px x' + t.count;
        }).join(', ') + '. One-off spacing values are listed as exceptions in the Blueprint, not forced into this scale.');
    }
    var maxW = 0;
    sections.concat(blueprint.header ? [blueprint.header] : []).concat(blueprint.footer ? [blueprint.footer] : []).forEach(function (sec) {
      if (sec.bbox && sec.bbox.width > maxW) maxW = sec.bbox.width;
      if (sec.root && sec.root.bbox && sec.root.bbox.width > maxW) maxW = sec.root.bbox.width;
    });
    if (maxW) {
      lines.push('6. Site Settings, Layout: the widest captured content spans about ' + Math.round(maxW) + ' px. If the source design is boxed, set the container width close to the captured content width of the sections (see each section container values); if sections run edge to edge, keep Full Width containers and control width with padding.');
    }
    lines.push('');

    /* ---------------- Header part ---------------- */
    if (plan.header) {
      partNo++;
      headerBlock(plan.header, partNo, blueprint, pack).forEach(function (l) { lines.push(l); });
    }

    /* ---------------- Body sections part ---------------- */
    partNo++;
    lines.push('## Part ' + partNo + ': Page sections (build in this order)');
    lines.push('');
    plan.sections.forEach(function (mapped, si) {
      var section = mapped.section;
      lines.push('### Section ' + (si + 1) + ': ' +
        (section.suggested_name || section.type || 'section') +
        ' (' + (section.type || 'section') +
        ', detection confidence ' + (section.confidence || '') +
        (section.background_analysis
          ? ', background ' + section.background_analysis.type +
            ', pattern ' +
            section.background_analysis.pattern_classification
          : '') + ')');
      lines.push('');
      hierarchyLines(mapped).forEach(function (l) { lines.push(l); });
      containerBlock(mapped, '**Section container**', blueprint, pack).forEach(function (l) { lines.push(l); });
      sectionElements(mapped, String(si + 1), pack).forEach(function (l) { lines.push(l); });
    });
    formDetail(plan.forms).forEach(function (l) { lines.push(l); });

    /* ---------------- Footer part ---------------- */
    if (plan.footer) {
      partNo++;
      footerBlock(plan.footer, partNo, blueprint, pack).forEach(function (l) { lines.push(l); });
    }

    /* ---------------- Limitations and QA part ---------------- */
    partNo++;
    lines.push('## Part ' + partNo + ': Limitations and QA checklist');
    lines.push('');
    mappingSummaryLines(plan).forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    lines.push('**Limitations found during capture and mapping**');
    (blueprint.limitations || []).forEach(function (l) { lines.push('- ' + l); });
    /* Group R QA summary: failures already appear above as
     * limitations; this line keeps the pass/fail counts visible
     * even when every check passed. */
    if (blueprint.capture_qa && blueprint.capture_qa.counts) {
      /* Capture counts exclude the mapping family, which has
       * its own line below (L2); a Blueprint whose capture_qa
       * holds only mapping checks prints no capture line. */
      var qaCounts = { pass: 0, fail: 0, 'not-applicable': 0 };
      (blueprint.capture_qa.checks || []).forEach(function (c) {
        if (c.group !== 'mapping') qaCounts[c.status]++;
      });
      if (qaCounts.pass + qaCounts.fail +
          qaCounts['not-applicable'] > 0) {
        lines.push('- Capture QA self-checks: ' + qaCounts.pass +
          ' pass, ' + qaCounts.fail + ' fail, ' +
          qaCounts['not-applicable'] +
          ' not-applicable (per-check detail in the Blueprint ' +
          'capture_qa record).');
      }
      /* L2: mapping QA counts stay visible separately; failures
       * already appear above as Mapping QA limitations. */
      var mappingCounts = blueprint.capture_qa.mapping_counts;
      if (mappingCounts) {
        lines.push('- Mapping QA self-checks: ' +
          mappingCounts.pass + ' pass, ' + mappingCounts.fail +
          ' fail, ' + mappingCounts['not-applicable'] +
          ' not-applicable (Elementor mapping QA, v4 24.3; ' +
          'per-check detail in the Blueprint capture_qa ' +
          'record, group mapping).');
      }
    }
    /* K4/K5: page-level dependency summary traced to the K1
     * records. Zero recommendations says native coverage was
     * sufficient instead of inserting marketing. */
    var addonSummary = plan.addon_summary ||
      (plan.mapping_decisions &&
       plan.mapping_decisions.addon_summary);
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
        (plan.decisions || []).forEach(function (d) {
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
    plan.limitations.forEach(function (l) { lines.push('- Mapping note: ' + l); });
    if (!plan.header) lines.push('- No header was captured for this page, so this prompt has no header build part. Build the header from the target site existing Theme Builder header.');
    if (!plan.footer) lines.push('- No footer was captured for this page, so this prompt has no footer build part.');
    lines.push('- Form backends, logins, checkout and search behaviour are never cloned; only the front end look is rebuilt.');
    lines.push('- Complex JavaScript animation, canvas and WebGL effects are approximated or left out; they are flagged where detected.');
    /* Groups N/O inventory summary: presence only, untested states. */
    var interactions = blueprint.interactions;
    if (interactions && interactions.status === 'captured' &&
        interactions.item_count) {
      var kinds = Object.keys(interactions.counts_by_kind || {})
        .map(function (k) {
          return interactions.counts_by_kind[k] + ' ' + k;
        }).join(', ');
      lines.push('- Interaction inventory from capture: ' + kinds +
        '. The mobile/tablet menu is auto-captured during Responsive Scan by clicking only the identified toggle; other open states are captured when the user opens them by hand (Capture Open State). Verify any state listed as not captured in responsive_capture.open_states against the source manually.');
      autoMenuLines(blueprint).forEach(function (l) {
        lines.push(l);
      });
      (interactions.libraries || []).forEach(function (lib) {
        lines.push('- Animation library present on the source: ' +
          lib.name + ' (presence evidence only; recreate the motion with native Elementor entrance animations or Motion Effects where possible, do not assume identical choreography).');
      });
    }
    /* Group P screenshot evidence: references and honest gaps.
     * Image bytes live in the extension IndexedDB, not in this
     * prompt; the builder compares against the source page. */
    var shots = blueprint.screenshots;
    if (shots && Array.isArray(shots.entries) && shots.entries.length) {
      var storedShots = shots.entries.filter(function (e) {
        return e.status === 'captured';
      });
      lines.push('- Screenshot evidence captured: ' +
        storedShots.map(function (e) {
          return e.type + (e.section_id ? ' (' + e.section_id + ')' : '') +
            ' via ' + e.method;
        }).join(', ') +
        '. Image bytes are stored in the PixelForge extension ' +
        'IndexedDB on the capture device; section screenshot_ref ' +
        'values in the Blueprint name each shot.');
      shots.entries.filter(function (e) {
        return e.status !== 'captured';
      }).forEach(function (e) {
        lines.push('- Screenshot Not Detected: ' + e.type +
          (e.section_id ? ' (' + e.section_id + ')' : '') + ' - ' +
          (e.reason || 'no reason recorded'));
      });
      var seamShots = shots.entries.filter(function (e) {
        return e.seams && e.seams.length;
      });
      if (seamShots.length) {
        lines.push('- Stitched section screenshots carry marked ' +
          'seams (' + seamShots.map(function (e) {
            return e.section_id || e.type;
          }).join(', ') +
          '); treat seam lines as capture artifacts, not design.');
      }
    } else {
      lines.push('- No screenshot evidence was captured with this ' +
        'Blueprint; compare the clone against the live source page.');
    }
    var overlays = blueprint.overlays;
    if (overlays && overlays.count) {
      lines.push('- Third party overlays detected and inventoried separately from page sections: ' +
        overlays.items.map(function (o) { return o.kind; }).join(', ') +
        '. Do not rebuild cookie banners or chat widgets as page sections; use the target site consent and chat tools.');
    }
    lines.push('');
    lines.push('**QA checklist before calling it done**');
    var checklistWidths = qaChecklistWidths(blueprint);
    if (checklistWidths.length) {
      lines.push('- [ ] Compare the clone against the source at ' +
        'the widths actually tested (' +
        checklistWidths.join(', ') + ' px; confirmed authored ' +
        'thresholds are checked one pixel either side as well), ' +
        'section by section. No other width was tested, so do ' +
        'not treat an untested width as verified.');
    } else {
      lines.push('- [ ] Responsive widths: Not Detected. No test ' +
        'width was measured in this capture, so compare the clone ' +
        'against the source by eye at widths you choose and run ' +
        'Responsive Scan before calling responsive behaviour done.');
    }
    lines.push('- [ ] At each checked width, confirm the header ' +
      'navigation mode, grid/flex stacking, typography, image ' +
      'crop and footer stacking match the observed change records ' +
      'in Part 1 and each section summary.');
    lines.push('- [ ] Check hover and focus states of buttons, links, cards and menu items against the source.');
    lines.push('- [ ] Check spacing: section padding, gaps and margins at every breakpoint in the per device tables.');
    lines.push('- [ ] Open every widget and confirm the content (text, image, link, form fields) is editable in its Content tab.');
    lines.push('- [ ] Confirm every element in the Navigator tree is a native container or a native widget from the classic whitelist, with content editable in its Content tab.');
    lines.push('- [ ] Test the form with a real submission to the chosen backend.');
    lines.push('');

    var md = lines.join('\n');
    // Hard rule: no em dashes or en dashes in generated text.
    md = md.replace(/—/g, '-').replace(/–/g, '-');
    return md;
  }

  var PixelForgeMasterPrompt = { generate: generate,
    mappingSummaryLines: mappingSummaryLines,
    packIdentityLines: packIdentityLines,
    knowledgeSourceLine: knowledgeSourceLine };
  root.PixelForgeMasterPrompt = PixelForgeMasterPrompt;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeMasterPrompt;
  }
})(typeof window !== 'undefined' ? window : globalThis);

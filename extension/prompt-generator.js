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
    if (/@keyframes\b/i.test(text)) {
      problems.push('@keyframes in a generated CSS section');
    }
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

  function finalizeGuide(md) {
    var privacy = root.PixelForgePrivacy;
    if (privacy && privacy.sanitizeUrlsInTextDetailed) {
      md = privacy.sanitizeUrlsInTextDetailed(md).value;
    }
    return md.replace(/—/g, '-').replace(/–/g, '-');
  }

  function buildContext(blueprint, pack, options) {
    pack = pack || root.PF_PACK || {};
    options = options || {};
    var mapper = root.PixelForgeMapper;
    if (!mapper) throw new Error('PixelForgeMapper is not loaded.');
    var plan = mapper.map(blueprint, pack,
      root.PF_KNOWLEDGE || null, options);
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

  function buildRulesLines() {
    return [
      '**Build rules (read first):** For every element, first use Elementor and Elementor Pro native widget settings. ' +
      'Only where native settings cannot reach the source design, use the Custom CSS block given with that element, pasted into that widget under Advanced > Custom CSS. ' +
      'The Elementor HTML widget is never used and never recommended, because content inside it can only be edited by editing code. ' +
      'All headings, text, images, buttons and form fields stay editable in their widget Content settings. ' +
      'Every widget block below states what the widget can do, its known limits from the Elementor Knowledge Pack, and why it was chosen, so no separate Elementor knowledge is needed to follow this guide. ' +
      'Values carry units and evidence labels (Source, Measured, Inferred, Not Detected); a Not Detected value was not determined from the capture and must not be invented.',
      ''
    ];
  }

  function guideTitleLines(ctx, kind) {
    var blueprint = ctx.blueprint;
    var titles = {
      main: '# PixelForge Main Page Master Build Prompt',
      header: '# PixelForge Header Builder Guide',
      footer: '# PixelForge Footer Builder Guide'
    };
    var lines = [titles[kind], ''];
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
      lines.push('Page type: page with ' + ctx.sections.length +
        ' body sections' +
        (typeSummary ? ' (' + typeSummary + ')' : '') +
        (ctx.plan.header
          ? ', plus a separate header (own guide: ' +
            ctx.filenames.header + ')'
          : ', no header captured') +
        (ctx.plan.footer
          ? ' and a separate footer (own guide: ' +
            ctx.filenames.footer + ')'
          : ', no footer captured') + '.');
      lines.push('Export set: this Main Page guide, the Header ' +
        'Builder Guide (' + ctx.filenames.header + '), the ' +
        'Footer Builder Guide (' + ctx.filenames.footer +
        '), and the Asset Library manifest (' +
        ctx.filenames.manifest_json + ' / ' +
        ctx.filenames.manifest_csv + '). Each guide is ' +
        'self-contained for its part.');
    } else {
      lines.push('This guide is independently usable: it ' +
        'contains everything captured for the ' + kind +
        ' and does not require the Main Page guide. Asset ' +
        'records named here resolve to the Asset Library ' +
        'manifest (' + ctx.filenames.manifest_json + ').');
    }
    lines.push('');
    buildRulesLines().forEach(function (l) { lines.push(l); });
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
        'whether the editor is the classic or Atomic editor ' +
        '(this guide assumes classic containers and widgets, ' +
        'unverified for the target). Every Pro widget, ' +
        'Custom CSS block, Motion Effects setting, Theme ' +
        'Builder instruction and breakpoint value in this ' +
        'guide is unverified for the target until then, with ' +
        'the fallback named per element. The baseline ' +
        'Knowledge Pack inventory is not a live inspection ' +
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
    if (scope === 'main') {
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

  function checklistLines(ctx, scope) {
    var blueprint = ctx.blueprint;
    var lines = [];
    lines.push('Build in this order, then run the visual QA ' +
      'checklist. Do not call it done from the editor alone; ' +
      'compare against the source at the tested widths.');
    lines.push('');
    if (scope === 'main') {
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
    lines.push('- [ ] At each checked width, confirm the ' +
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

  function partHeading(lines, index) {
    lines.push('## ' + MAIN_PARTS[index]);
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
            return str(t.value || t.value_px || t.name || t) +
              (t.count ? ' x' + t.count : '');
          }).join(', ') + '.');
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
      lines.push('- Body sections: none captured (Not ' +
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

    /* 05 Header Reference */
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

    /* 06 Section-by-Section Reconstruction */
    partHeading(lines, 5);
    if (!plan.sections.length) {
      lines.push('- Body sections: Not Detected in this ' +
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
        (section.background_analysis
          ? ', background ' + section.background_analysis.type +
            ', pattern ' +
            section.background_analysis.pattern_classification
          : '') + ')');
      lines.push('');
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
      mapped.elements.forEach(function (el) {
        var indent = (last ? '    ' : '|   ');
        for (var i = 0; i < el.depth; i++) indent += '  ';
        var label = shortText(el.comp.text, 40);
        var kindLabel = el.kind === 'widget' ? el.title
          : (el.kind === 'pattern' ? el.title : 'Container');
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
      lines.push('### Section ' + (si + 1) + ' elements: ' +
        (mapped.section.suggested_name ||
          mapped.section.type || 'section'));
      lines.push('');
      sectionElements(mapped, String(si + 1), ctx.pack)
        .forEach(function (l) { lines.push(l); });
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
            ': trigger ' + (item.trigger || 'Not Detected') +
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
      'in part 08 from the Knowledge Pack behaviour notes; ' +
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

  function standaloneGuideLines(ctx, kind) {
    var blueprint = ctx.blueprint;
    var mapped = kind === 'header' ? ctx.plan.header
      : ctx.plan.footer;
    var lines = guideTitleLines(ctx, kind);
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
          mainGuideLines(ctx).join('\n')) },
      { kind: 'header', filename: ctx.filenames.header,
        mime: 'text/markdown',
        content: finalizeGuide(
          standaloneGuideLines(ctx, 'header').join('\n')) },
      { kind: 'footer', filename: ctx.filenames.footer,
        mime: 'text/markdown',
        content: finalizeGuide(
          standaloneGuideLines(ctx, 'footer').join('\n')) },
      { kind: 'manifest_json',
        filename: ctx.filenames.manifest_json,
        mime: 'application/json',
        content: finalizeGuide(manifestJson) },
      { kind: 'manifest_csv',
        filename: ctx.filenames.manifest_csv,
        mime: 'text/csv',
        content: finalizeGuide(manifestCsv) }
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

  /* Combined copy text (owner UI order 2026-12-11): one
   * self-contained master prompt for pasting to an AI builder:
   * Main Page Master Build Prompt, then the standalone Header
   * Builder Guide, then the standalone Footer Builder Guide,
   * exactly as generateExports produces them (asset mapping,
   * section detail, limitations and gap CSS included). */
  function combinedPromptText(files) {
    var byKind = {};
    (files || []).forEach(function (f) { byKind[f.kind] = f; });
    var parts = [];
    [['main', 'Main Page Master Build Prompt'],
     ['header', 'Header Builder Guide'],
     ['footer', 'Footer Builder Guide']].forEach(function (pair) {
      var file = byKind[pair[0]];
      if (!file || !file.content) return;
      parts.push('# PixelForge: ' + pair[1] + '\n\n' +
        String(file.content).replace(/\s+$/, ''));
    });
    return parts.join('\n\n---\n\n') + '\n';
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
    return { text: combinedPromptText(set.files),
      views: {
        full: combinedPromptText(set.files),
        header: viewText('header', 'Header Builder Guide'),
        footer: viewText('footer', 'Footer Builder Guide')
      },
      qa_counts: set.qa_counts, summary: set.summary,
      exports_record: set.exports_record,
      generated_at: set.generated_at,
      header_captured: set.header_captured,
      footer_captured: set.footer_captured };
  }

  function generate(blueprint, pack, options) {
    var ctx = buildContext(blueprint, pack, options);
    return finalizeGuide(mainGuideLines(ctx).join('\n'));
  }

  function generateHeaderGuide(blueprint, pack, options) {
    var ctx = buildContext(blueprint, pack, options);
    return finalizeGuide(
      standaloneGuideLines(ctx, 'header').join('\n'));
  }

  function generateFooterGuide(blueprint, pack, options) {
    var ctx = buildContext(blueprint, pack, options);
    return finalizeGuide(
      standaloneGuideLines(ctx, 'footer').join('\n'));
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
    assetMappingLines: assetMappingLines };
  root.PixelForgeMasterPrompt = PixelForgeMasterPrompt;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeMasterPrompt;
  }
})(typeof window !== 'undefined' ? window : globalThis);

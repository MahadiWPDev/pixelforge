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
  function mappingLine(mapping) {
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
      target = 'native responsive control on the ' +
        (MODE_LABELS[mapping.device_mode] ||
          mapping.device_mode || 'candidate') +
        ' device mode (baseline model unverified for the target)';
    }
    return mapping.behaviour + ' -> ' + target + ' [evidence ' +
      (mapping.evidence || 'Measured') + ', confidence ' +
      (mapping.confidence_level || 'Medium') + ']';
  }
  function responsiveSetupLines(blueprint, bpValue, featureName) {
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
      'Knowledge Pack source-environment values. ' +
      'Do not set them on the target as confirmed settings: ' +
      'verify which devices are enabled on the target and at ' +
      'which values first' +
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
        lines.push('     - ' + mappingLine(mapping));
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
  function sectionResponsiveLines(blueprint, section) {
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
        lines.push('  - ' + mappingLine(mapping));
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

  function elementBlock(el, numberLabel) {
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
    if (el.capability) lines.push('- What it can do: ' + el.capability);
    if (el.limitations && el.limitations.length) {
      lines.push('- Known limits:');
      el.limitations.forEach(function (l) { lines.push('  - ' + l); });
    }
    nativeGroups(lines, el.native);
    el.gaps.forEach(function (g) {
      lines.push('- Custom CSS gap: ' + g.name + '. Covers this limitation: ' + g.reason + ' Paste into this element: Advanced > Custom CSS');
      lines.push(FENCE + 'css');
      lines.push(g.css);
      lines.push(FENCE);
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

  function containerBlock(mapped, headingLabel, blueprint) {
    var lines = [];
    var rootComp = mapped.section.root || {};
    lines.push(headingLabel);
    lines.push('- Container: Flexbox Container (Layout > Container), added as a top level container.');
    nativeGroups(lines, mapped.container.native);
    var table = deviceTable(rootComp, blueprint, mapped.section);
    if (table.length) {
      lines.push('- Per device values for this container:');
      table.forEach(function (l) { lines.push(l); });
    }
    mapped.container.gaps.forEach(function (g) {
      lines.push('- Custom CSS gap: ' + g.name + '. Covers this limitation: ' + g.reason + ' Paste into this container: Advanced > Custom CSS');
      lines.push(FENCE + 'css');
      lines.push(g.css);
      lines.push(FENCE);
    });
    mapped.container.notes.forEach(function (n) { lines.push('- Note: ' + n); });
    if (blueprint) {
      sectionResponsiveLines(blueprint, mapped.section)
        .forEach(function (l) { lines.push(l); });
    }
    lines.push('');
    return lines;
  }

  function sectionElements(mapped, prefix) {
    var lines = [];
    mapped.elements.forEach(function (el, i) {
      elementBlock(el, prefix + '.' + (i + 1)).forEach(function (l) { lines.push(l); });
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

  function headerBlock(mapped, partNo, blueprint) {
    var header = mapped.section;
    var rootComp = header.root || {};
    var s = rootComp.styles || {};
    var lines = [];
    lines.push('## Part ' + partNo + ': Header (separate build)');
    lines.push('');
    lines.push('<details>');
    lines.push('<summary>HEADER: separate build instructions, open to view</summary>');
    lines.push('');
    lines.push('Build the header once as a Theme Builder template: WordPress dashboard, Templates, Theme Builder, Header, Add New. Set the display condition to Entire Site. Do not build it as a normal page section.');
    lines.push('');
    hierarchyLines(mapped).forEach(function (l) { lines.push(l); });
    containerBlock(mapped, '**Header structure**', blueprint).forEach(function (l) { lines.push(l); });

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
    sectionElements(mapped, 'H').forEach(function (l) { lines.push(l); });

    var navs = collect(rootComp, function (c) { return c.type === 'nav'; });
    navs.forEach(function (nav) {
      var links = collect(nav, function (c) { return c.type === 'link' || c.type === 'button'; });
      var nested = collect(nav, function (c) { return c.type === 'container' || c.type === 'card-group'; });
      lines.push('**Menu behaviour**');
      lines.push('- Menu items captured: ' + (links.length || 'see the Nav Menu element above') + '. Recreate them in Appearance, Menus in the same order, including submenu items.');
      if (nested.length >= 1 && links.length > 8) {
        lines.push('- Mega menu: the source menu opens a wide multi column panel. Elementor Pro Nav Menu submenus are simple dropdown lists, so build the panel either as a container based dropdown (a hidden container styled as the panel, shown on hover) or as an Elementor Popup opened by the menu item. Plugin recommendation: if the panel must behave like a true mega menu with columns and widgets, use one mega menu addon only (for example ElementsKit or Essential Addons), and use that same single addon pack across the whole site.');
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

  function footerBlock(mapped, partNo, blueprint) {
    var lines = [];
    lines.push('## Part ' + partNo + ': Footer (separate build)');
    lines.push('');
    lines.push('<details>');
    lines.push('<summary>FOOTER: separate build instructions, open to view</summary>');
    lines.push('');
    lines.push('Build the footer once as a Theme Builder template: WordPress dashboard, Templates, Theme Builder, Footer, Add New. Set the display condition to Entire Site.');
    lines.push('');
    hierarchyLines(mapped).forEach(function (l) { lines.push(l); });
    containerBlock(mapped, '**Footer structure**', blueprint).forEach(function (l) { lines.push(l); });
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
    sectionElements(mapped, 'F').forEach(function (l) { lines.push(l); });
    lines.push('</details>');
    lines.push('');
    return lines;
  }

  /* ---------------------------------------------------------------- */
  /* Form detail                                                       */
  /* ---------------------------------------------------------------- */
  function formDetail(forms) {
    if (!forms.length) return [];
    var lines = ['### Form build detail', ''];
    forms.forEach(function (el, fi) {
      var comp = el.comp;
      var f = comp.form || {};
      lines.push('**Form ' + (fi + 1) + '** (captured method: ' + (f.method || 'get') + ')');
      lines.push('- Add a Form widget (Pro). Build the fields in this exact order:');
      lines.push('');
      lines.push('| # | Type | Label | Placeholder | Width % | Required |');
      lines.push('| --- | --- | --- | --- | --- | --- |');
      (f.fields || []).forEach(function (field, i) {
        lines.push('| ' + (i + 1) + ' | ' + (field.type || field.tag || '') + ' | ' + (field.label || '') +
          ' | ' + (field.placeholder || '') + ' | ' + (field.width_percent || '') + ' | ' + (field.required ? 'Yes' : 'No') + ' |');
      });
      lines.push('');
      if (f.submit_text) lines.push('- Submit button text: "' + f.submit_text + '"');
      lines.push('- Backend decision needed: a form that only looks right does nothing. Before going live, decide where submissions go (site inbox email, a CRM, or a webhook) and set it under the Form widget, Actions After Submit. The source form action (' + (f.action || 'none captured') + ') is a hint only, never copy credentials or endpoints blindly.');
      el.notes.forEach(function (n) { lines.push('- Note: ' + n); });
      lines.push('');
    });
    return lines;
  }

  /* ---------------------------------------------------------------- */
  /* Main generator                                                    */
  /* ---------------------------------------------------------------- */
  function generate(blueprint, pack) {
    pack = pack || root.PF_PACK || {};
    var mapper = root.PixelForgeMapper;
    if (!mapper) throw new Error('PixelForgeMapper is not loaded.');
    var plan = mapper.map(blueprint, pack, root.PF_KNOWLEDGE || null);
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
      bp.feature_name || 'Additional Custom Breakpoints')
      .forEach(function (l) { lines.push(l); });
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
      headerBlock(plan.header, partNo, blueprint).forEach(function (l) { lines.push(l); });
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
      containerBlock(mapped, '**Section container**', blueprint).forEach(function (l) { lines.push(l); });
      sectionElements(mapped, String(si + 1)).forEach(function (l) { lines.push(l); });
    });
    formDetail(plan.forms).forEach(function (l) { lines.push(l); });

    /* ---------------- Footer part ---------------- */
    if (plan.footer) {
      partNo++;
      footerBlock(plan.footer, partNo, blueprint).forEach(function (l) { lines.push(l); });
    }

    /* ---------------- Limitations and QA part ---------------- */
    partNo++;
    lines.push('## Part ' + partNo + ': Limitations and QA checklist');
    lines.push('');
    lines.push('**Limitations found during capture and mapping**');
    (blueprint.limitations || []).forEach(function (l) { lines.push('- ' + l); });
    /* Group R QA summary: failures already appear above as
     * limitations; this line keeps the pass/fail counts visible
     * even when every check passed. */
    if (blueprint.capture_qa && blueprint.capture_qa.counts) {
      var qaCounts = blueprint.capture_qa.counts;
      lines.push('- Capture QA self-checks: ' + qaCounts.pass +
        ' pass, ' + qaCounts.fail + ' fail, ' +
        qaCounts['not-applicable'] +
        ' not-applicable (per-check detail in the Blueprint ' +
        'capture_qa record).');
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

  var PixelForgeMasterPrompt = { generate: generate };
  root.PixelForgeMasterPrompt = PixelForgeMasterPrompt;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeMasterPrompt;
  }
})(typeof window !== 'undefined' ? window : globalThis);

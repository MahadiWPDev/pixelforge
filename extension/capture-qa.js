/*
 * PixelForge capture/measurement QA self-checks (Phase 1 Group R,
 * v4 sections 24.1 and 24.2, audit G11 capture side).
 *
 * Pure functions over a Blueprint: no page, Chrome or network access.
 * The checks run at the end of the base capture (content/capture.js
 * carries an identical copy of the marked block below, because it
 * runs in page context with no shared module; a Node test asserts
 * the two copies are byte-identical) and are refreshed after the
 * screenshot, responsive and high-fidelity merges, so capture_qa
 * always describes the Blueprint as stored, never a stale base
 * capture. Every failed check also lands in limitations (prefix
 * "Capture QA:") and in confidence_summary.not_detected (kind
 * "capture-qa"), so an export cannot hide it (R3).
 *
 * Phase 5 Group K1 adds the assets family (group "assets",
 * computed by the asset-library core at mapping time, preserved
 * across refreshes, failures mirrored with the "Asset QA:"
 * prefix and confidence kind "asset-qa").
 *
 * Status vocabulary is exactly pass / fail / not-applicable.
 * not-applicable is used only where the thing checked genuinely
 * does not exist yet for this capture (for example screenshots
 * before the screenshot pass runs); it is never a soft pass.
 */
(function (root) {
  'use strict';

  /* PF-QA-COPY-START: identical block in content/capture.js. */
  function qaAllSections(blueprint) {
    var sections = [];
    if (blueprint.header) sections.push(blueprint.header);
    var pages = blueprint.pages || [];
    if (pages[0] && Array.isArray(pages[0].sections)) {
      pages[0].sections.forEach(function (s) { sections.push(s); });
    }
    if (blueprint.footer) sections.push(blueprint.footer);
    return sections;
  }

  function qaWalkComponents(blueprint, fn) {
    var count = 0;
    qaAllSections(blueprint).forEach(function (section) {
      (function walk(comp, parent) {
        if (!comp) return;
        count++;
        fn(comp, parent, section);
        (comp.children || []).forEach(function (child) {
          walk(child, comp);
        });
      })(section.root, null);
    });
    return count;
  }

  function qaCheck(id, group, status, detail) {
    return { id: id, group: group, status: status, detail: detail };
  }

  function qaNormalization(blueprint) {
    var shots = blueprint.screenshots;
    return shots && shots.normalization ? shots.normalization : null;
  }

  /* R1: capture QA (v4 section 24.1). */
  function qaCaptureChecks(blueprint) {
    var checks = [];
    var env = blueprint.capture_environment || {};
    var mode = env.mode || 'full';
    var sections = (blueprint.pages && blueprint.pages[0] &&
      blueprint.pages[0].sections) || [];
    var record = blueprint.capture_record || {};

    /* Requested area actually captured. */
    if (blueprint.capture_status &&
        blueprint.capture_status !== 'complete') {
      checks.push(qaCheck('requested-area-captured', 'capture', 'fail',
        'Capture status is ' + blueprint.capture_status +
        ', not complete; the requested ' + mode +
        ' area is stored explicitly as partial.'));
    } else if (mode === 'header' && !blueprint.header) {
      checks.push(qaCheck('requested-area-captured', 'capture', 'fail',
        'Scan Header found no header candidate; header is Not ' +
        'Detected, not guessed. Use Pick Header to select it.'));
    } else if (mode === 'footer' && !blueprint.footer) {
      checks.push(qaCheck('requested-area-captured', 'capture', 'fail',
        'Scan Footer found no footer candidate; footer is Not ' +
        'Detected, not guessed. Use Pick Footer to select it.'));
    } else if (mode === 'section' && sections.length !== 1) {
      checks.push(qaCheck('requested-area-captured', 'capture', 'fail',
        'Section capture holds ' + sections.length +
        ' sections, expected exactly the one picked section.'));
    } else if (mode === 'full' && !sections.length &&
        !blueprint.header && !blueprint.footer) {
      checks.push(qaCheck('requested-area-captured', 'capture', 'fail',
        'Full-page capture holds no header, section or footer ' +
        'record; nothing was captured.'));
    } else {
      checks.push(qaCheck('requested-area-captured', 'capture', 'pass',
        'Requested ' + mode + ' area captured: ' + sections.length +
        ' section(s)' + (blueprint.header ? ' + header' : '') +
        (blueprint.footer ? ' + footer' : '') + '.'));
    }

    /* Viewport recorded, and consistent between the two records. */
    var viewport = env.viewport || {};
    var baseViewport = (blueprint.viewports || [])[0] || {};
    if (!(viewport.width > 0) || !(viewport.height > 0)) {
      checks.push(qaCheck('viewport-recorded', 'capture', 'fail',
        'capture_environment.viewport is missing or not positive; ' +
        'Measured values have no recorded viewport.'));
    } else if (baseViewport.width !== viewport.width ||
        baseViewport.height !== viewport.height) {
      checks.push(qaCheck('viewport-recorded', 'capture', 'fail',
        'viewports[0] (' + baseViewport.width + 'x' +
        baseViewport.height + ') disagrees with ' +
        'capture_environment.viewport (' + viewport.width + 'x' +
        viewport.height + ').'));
    } else {
      checks.push(qaCheck('viewport-recorded', 'capture', 'pass',
        'Base viewport recorded as ' + viewport.width + 'x' +
        viewport.height + ' at device pixel ratio ' +
        (env.device_pixel_ratio || 1) + '.'));
    }

    /* Fonts load status known (normalization wait when the
     * screenshot pass ran; font inventory before that). */
    var normalization = qaNormalization(blueprint);
    var normFonts = normalization && normalization.fonts;
    if (normFonts) {
      if (normFonts.evidence === 'Not Detected') {
        checks.push(qaCheck('fonts-load-status', 'capture', 'fail',
          'Font load check could not run: ' +
          (normFonts.reason || 'reason not recorded') + '.'));
      } else if ((normFonts.failed || 0) + (normFonts.timed_out || 0) > 0) {
        checks.push(qaCheck('fonts-load-status', 'capture', 'fail',
          normFonts.failed + ' font(s) failed and ' +
          normFonts.timed_out + ' timed out during the ' +
          'normalization wait; screenshots may show fallback fonts.'));
      } else {
        checks.push(qaCheck('fonts-load-status', 'capture', 'pass',
          'Fonts loaded within the normalization wait (' +
          (normFonts.loaded || 0) + ' of ' + (normFonts.total || 0) +
          ' checked).'));
      }
    } else if (!blueprint.fonts ||
        blueprint.fonts.status === 'not-captured') {
      checks.push(qaCheck('fonts-load-status', 'capture', 'fail',
        'No font inventory was captured; font load status is ' +
        'unknown.'));
    } else if ((blueprint.fonts.inaccessible_stylesheets || 0) > 0) {
      checks.push(qaCheck('fonts-load-status', 'capture', 'fail',
        blueprint.fonts.inaccessible_stylesheets +
        ' stylesheet(s) refused access, so their @font-face ' +
        'declarations and load status are Not Detected.'));
    } else {
      checks.push(qaCheck('fonts-load-status', 'capture', 'pass',
        'Font inventory captured (' +
        ((blueprint.fonts.families || []).length) +
        ' families); the load wait runs with the screenshot pass.'));
    }

    /* Images load status known. Only the screenshot normalization
     * wait measures this; before that pass it is honestly
     * not-applicable rather than assumed loaded. */
    var normImages = normalization && normalization.images;
    if (!normImages) {
      checks.push(qaCheck('images-load-status', 'capture',
        'not-applicable',
        'Screenshot normalization has not run, so image load ' +
        'status was not waited on or measured for this capture.'));
    } else if (normImages.evidence === 'Not Detected') {
      checks.push(qaCheck('images-load-status', 'capture', 'fail',
        'Image load check could not run: ' +
        (normImages.reason || 'reason not recorded') + '.'));
    } else if ((normImages.failed || 0) +
        (normImages.timed_out || 0) > 0) {
      checks.push(qaCheck('images-load-status', 'capture', 'fail',
        normImages.failed + ' image(s) failed and ' +
        normImages.timed_out + ' timed out during the ' +
        'normalization wait; see screenshots.normalization.images.'));
    } else {
      checks.push(qaCheck('images-load-status', 'capture', 'pass',
        'Images loaded within the normalization wait (' +
        (normImages.loaded || 0) + ' of ' + (normImages.total || 0) +
        ' checked).'));
    }

    /* Lazy sections reached, or the scroll cap noted. */
    var scroll = record.scroll || null;
    if (!scroll) {
      checks.push(qaCheck('lazy-sections-reached', 'capture',
        'not-applicable',
        'No auto-scroll record on this capture, so lazy-load ' +
        'reach was not measured.'));
    } else if (scroll.cap_hit || scroll.time_cap_hit ||
        scroll.possible_infinite_scroll || !scroll.reached_bottom) {
      checks.push(qaCheck('lazy-sections-reached', 'capture', 'fail',
        'Auto-scroll did not confirm the page bottom (' +
        scroll.steps_taken + ' steps' +
        (scroll.cap_hit ? ', step cap hit' : '') +
        (scroll.time_cap_hit ? ', time cap hit' : '') +
        (scroll.possible_infinite_scroll
          ? ', page kept growing (possible infinite scroll)' : '') +
        '); content below may not have lazy-loaded.'));
    } else {
      checks.push(qaCheck('lazy-sections-reached', 'capture', 'pass',
        'Auto-scroll reached the page bottom in ' +
        scroll.steps_taken + ' step(s) and restored the scroll ' +
        'position.'));
    }

    /* Screenshot seams and missing areas listed. Seams that are
     * recorded on the entry satisfy the listing requirement; a
     * missing, not-stored or sticky-obscured shot fails. The
     * standard-path full-page Not Detected entry (high-fidelity
     * off, owner decision D2) is the documented fallback, not a
     * failure. */
    var shots = blueprint.screenshots || {};
    var entries = Array.isArray(shots.entries) ? shots.entries : [];
    if (!entries.length) {
      checks.push(qaCheck('screenshot-seams-missing', 'capture',
        'not-applicable',
        'Screenshot pass has not run for this capture yet; no ' +
        'shots to check for seams or missing areas.'));
    } else {
      var missing = [];
      var seamCount = 0;
      var stickyCount = 0;
      entries.forEach(function (entry) {
        seamCount += (entry.seams || []).length;
        stickyCount += (entry.sticky_interference || []).length;
        if (entry.status === 'captured-not-stored') {
          missing.push(entry.type + ' ' + entry.id +
            ' captured but bytes not stored');
        } else if (entry.status === 'not-detected' &&
            !(entry.type === 'full-page' &&
              /high-fidelity/i.test(entry.reason || ''))) {
          missing.push(entry.type + ' ' + entry.id + ' Not Detected');
        }
      });
      if (missing.length || stickyCount > 0) {
        checks.push(qaCheck('screenshot-seams-missing', 'capture',
          'fail',
          (missing.length
            ? 'Missing screenshot area(s): ' + missing.join('; ') +
              '. '
            : '') +
          (stickyCount
            ? stickyCount + ' sticky-interference record(s) obscure ' +
              'crop(s); see screenshots.entries. '
            : '') +
          seamCount + ' stitch seam(s) recorded.'));
      } else {
        checks.push(qaCheck('screenshot-seams-missing', 'capture',
          'pass',
          entries.length + ' requested shot(s) accounted for; ' +
          seamCount + ' stitch seam(s) recorded on their entries, ' +
          'no missing areas' +
          (entries.some(function (e) {
            return e.type === 'full-page' &&
              e.status === 'not-detected';
          })
            ? ' (full-page Not Detected is the documented ' +
              'standard-path fallback; section shots are the record)'
            : '') + '.'));
      }
    }

    /* Overlays recorded (never hidden or interacted with). */
    var overlays = blueprint.overlays;
    if (!overlays || !Array.isArray(overlays.items)) {
      checks.push(qaCheck('overlays-recorded', 'capture', 'fail',
        'No overlay inventory on this capture; visible overlays ' +
        '(cookie banner, chat, modal) would be unrecorded.'));
    } else {
      var visible = normalization &&
        Array.isArray(normalization.visible_overlays)
        ? normalization.visible_overlays.length : null;
      checks.push(qaCheck('overlays-recorded', 'capture', 'pass',
        overlays.items.length + ' overlay(s) inventoried' +
        (visible === null
          ? '.'
          : '; ' + visible + ' visible during screenshots and ' +
            'named in the normalization record.')));
    }

    /* Privacy exclusions confirmed: the privacy record exists and
     * says form values were never read, and no recorded URL still
     * carries a token-bearing parameter or userinfo. This scans
     * only URL-shaped fields, never visible text (D5 keeps visible
     * email/phone as design content). */
    var privacy = record.privacy || null;
    var tokenPattern =
      /[?&#](access[_-]?token|auth[_-]?token|token|secret|password|passwd|pwd|api[_-]?key|session[_-]?id|sid|signature|sig|jwt|csrf|nonce|otp)=/i;
    var userinfoPattern = /^[a-z][a-z0-9+.-]*:\/\/[^/@\s]+@/i;
    var badUrls = [];
    function scanUrl(url, where) {
      if (typeof url !== 'string' || !url) return;
      if (tokenPattern.test(url) || userinfoPattern.test(url)) {
        badUrls.push(where);
      }
    }
    scanUrl(blueprint.source && blueprint.source.url, 'source.url');
    (blueprint.assets || []).forEach(function (asset, i) {
      scanUrl(asset && asset.url, 'assets[' + i + '].url');
    });
    qaWalkComponents(blueprint, function (comp) {
      scanUrl(comp.href, comp.id + '.href');
      if (comp.media) scanUrl(comp.media.src, comp.id + '.media.src');
    });
    if (!privacy || privacy.form_values !== 'never-read') {
      checks.push(qaCheck('privacy-exclusions-confirmed', 'capture',
        'fail',
        'capture_record.privacy is missing or does not confirm ' +
        'form values were never read.'));
    } else if (badUrls.length) {
      checks.push(qaCheck('privacy-exclusions-confirmed', 'capture',
        'fail',
        badUrls.length + ' recorded URL(s) still carry a ' +
        'token-bearing parameter or userinfo (' +
        badUrls.slice(0, 5).join(', ') + '); the D5 strip did ' +
        'not cover them.'));
    } else {
      checks.push(qaCheck('privacy-exclusions-confirmed', 'capture',
        'pass',
        'Form values never read; ' +
        (privacy.url_params_stripped_count || 0) +
        ' token-bearing URL parameter(s) stripped and no recorded ' +
        'URL still carries one.'));
    }

    return checks;
  }

  /* R2: measurement QA (v4 section 24.2). */
  function qaMeasurementChecks(blueprint) {
    var checks = [];
    var geometry = blueprint.page_geometry || {};
    var consistency = geometry.consistency || null;

    if (!consistency) {
      checks.push(qaCheck('geometry-bbox-consistency', 'measurement',
        'not-applicable',
        'No geometry consistency record on this capture.'));
    } else if ((consistency.violation_count || 0) > 0) {
      checks.push(qaCheck('geometry-bbox-consistency', 'measurement',
        'fail',
        consistency.violation_count + ' component(s) render ' +
        'outside their parent bounds without an overflow, ' +
        'positioning, transform or negative-margin explanation; ' +
        'see page_geometry.consistency.violations.'));
    } else {
      checks.push(qaCheck('geometry-bbox-consistency', 'measurement',
        'pass',
        (consistency.checked_child_count || 0) +
        ' child bounding boxes checked against parent bounds; no ' +
        'unexplained violations.'));
    }

    /* Padding / margin / gap distinction present wherever sibling
     * or parent-edge spacing was measured, with inferred visual
     * space labelled Inferred, never presented as measured. */
    var spacingChecked = 0;
    var spacingMissing = 0;
    var spacingUnlabelled = 0;
    qaWalkComponents(blueprint, function (comp, parent) {
      if (!parent) return;
      var geo = comp.geometry;
      if (!geo) { spacingMissing++; return; }
      var entries = [];
      if (geo.spacing_before) entries.push(geo.spacing_before);
      if (geo.spacing_parent_edge) {
        if (geo.spacing_parent_edge.left) {
          entries.push(geo.spacing_parent_edge.left);
        }
        if (geo.spacing_parent_edge.top) {
          entries.push(geo.spacing_parent_edge.top);
        }
      }
      if (!entries.length) return;
      spacingChecked++;
      entries.forEach(function (entry) {
        if (['padding', 'margin', 'gap', 'margin+gap', 'none',
            'inferred-visual-space']
            .indexOf(entry.by) === -1) {
          spacingUnlabelled++;
        } else if (entry.by === 'inferred-visual-space' &&
            entry.evidence !== 'Inferred') {
          spacingUnlabelled++;
        }
      });
    });
    if (!spacingChecked && !spacingMissing) {
      checks.push(qaCheck('spacing-distinction', 'measurement',
        'not-applicable',
        'No sibling or parent-edge spacing was measured on this ' +
        'capture.'));
    } else if (spacingMissing || spacingUnlabelled) {
      checks.push(qaCheck('spacing-distinction', 'measurement',
        'fail',
        spacingMissing + ' component(s) have no geometry record ' +
        'and ' + spacingUnlabelled + ' spacing entr(ies) lack a ' +
        'padding/margin/gap attribution or present inferred ' +
        'visual space as measured.'));
    } else {
      checks.push(qaCheck('spacing-distinction', 'measurement',
        'pass',
        spacingChecked + ' component(s) carry spacing attributed ' +
        'to padding, margin, gap or labelled inferred visual ' +
        'space.'));
    }

    /* Per-corner radii preserved, never collapsed when asymmetric. */
    var corners = ['border-top-left-radius',
      'border-top-right-radius', 'border-bottom-right-radius',
      'border-bottom-left-radius'];
    var radiusChecked = 0;
    var radiusMissing = 0;
    var asymmetric = 0;
    qaWalkComponents(blueprint, function (comp) {
      radiusChecked++;
      var styles = comp.styles || {};
      var values = corners.map(function (corner) {
        return styles[corner];
      });
      if (values.some(function (v) {
        return v === undefined || v === null || v === '';
      })) {
        radiusMissing++;
      } else if (values.some(function (v) { return v !== values[0]; })) {
        asymmetric++;
      }
    });
    if (!radiusChecked) {
      checks.push(qaCheck('per-corner-radii', 'measurement',
        'not-applicable', 'No components captured.'));
    } else if (radiusMissing) {
      checks.push(qaCheck('per-corner-radii', 'measurement', 'fail',
        radiusMissing + ' of ' + radiusChecked + ' component(s) ' +
        'lack one or more per-corner border-radius values.'));
    } else {
      checks.push(qaCheck('per-corner-radii', 'measurement', 'pass',
        'All ' + radiusChecked + ' component(s) carry four ' +
        'per-corner radius values; ' + asymmetric +
        ' asymmetric corner set(s) preserved as measured.'));
    }

    /* Unknowns labelled Not Detected: every component carries an
     * evidence map with an authored_styles entry (Source after the
     * high-fidelity pass, Not Detected with a reason before it),
     * and the confidence summary lists its Not Detected records. */
    var unknownChecked = 0;
    var unknownUnlabelled = 0;
    qaWalkComponents(blueprint, function (comp) {
      unknownChecked++;
      var evidence = comp.evidence || {};
      var authored = evidence.authored_styles;
      var label = typeof authored === 'string'
        ? authored : authored && authored.label;
      if (!label) unknownUnlabelled++;
      else if (label === 'Not Detected' &&
          !(authored && authored.reason)) unknownUnlabelled++;
    });
    var summary = blueprint.confidence_summary;
    if (!unknownChecked) {
      checks.push(qaCheck('unknowns-not-detected', 'measurement',
        'not-applicable', 'No components captured.'));
    } else if (unknownUnlabelled || !summary ||
        !Array.isArray(summary.not_detected)) {
      checks.push(qaCheck('unknowns-not-detected', 'measurement',
        'fail',
        unknownUnlabelled + ' of ' + unknownChecked +
        ' component(s) lack a labelled authored_styles evidence ' +
        'entry' +
        (!summary || !Array.isArray(summary.not_detected)
          ? '; confidence_summary.not_detected is missing' : '') +
        '.'));
    } else {
      checks.push(qaCheck('unknowns-not-detected', 'measurement',
        'pass',
        'All ' + unknownChecked + ' component(s) label authored ' +
        'styles Source or Not Detected with a reason; ' +
        summary.not_detected.length +
        ' aggregate Not Detected record(s) in the confidence ' +
        'summary.'));
    }

    return checks;
  }


  /* Phase 2 Group N: responsive-difference, ladder/conditions,
   * partial-honesty, open-state and privacy checks (G11 remainder).
   * Pure Blueprint checks: a check that cannot apply yet (pass not
   * run) is not-applicable, never a soft pass; a corrupted record
   * fails and mirrors into limitations/confidence via R3. */
  function qaResponsiveChecks(blueprint) {
    var checks = [];
    var rc = blueprint.responsive_capture || null;
    function add(id, status, detail) {
      checks.push(qaCheck(id, 'responsive', status, detail));
    }
    if (!rc || typeof rc !== 'object' || Array.isArray(rc)) {
      ['responsive-differences-recorded',
       'responsive-threshold-classes',
       'responsive-no-exact-from-bounded',
       'responsive-identity-mismatches',
       'responsive-width-screenshots',
       'responsive-ladder-conditions',
       'responsive-partial-honesty',
       'responsive-open-states',
       'responsive-privacy'].forEach(function (id) {
        add(id, 'fail', 'responsive_capture is missing or not an ' +
          'object; responsive state (including not-run) must be ' +
          'recorded explicitly, never silently absent.');
      });
      return checks;
    }
    var status = rc.status || 'not-run';
    var tested = Array.isArray(rc.tested_widths)
      ? rc.tested_widths : (Array.isArray(rc.widths) ? rc.widths : []);
    var requested = Array.isArray(rc.requested_widths)
      ? rc.requested_widths : [];
    var perWidth = Array.isArray(rc.per_width) ? rc.per_width : [];
    var changes = Array.isArray(rc.observed_changes)
      ? rc.observed_changes : null;
    var thresholds = Array.isArray(rc.thresholds)
      ? rc.thresholds : null;
    var ran = tested.length > 0;

    /* N1: differences recorded when the pass ran. */
    if (!ran) {
      if (changes && changes.length) {
        add('responsive-differences-recorded', 'fail',
          changes.length + ' observed change(s) are recorded but ' +
          'no test width was measured; changes cannot exist ' +
          'without measured widths.');
      } else {
        add('responsive-differences-recorded', 'not-applicable',
          'Responsive pass status is ' + status + ' with no tested ' +
          'widths, so no layout difference could be observed; ' +
          'responsive differences are Not Detected, not absent.');
      }
    } else if (!changes || !rc.classification_summary ||
        typeof rc.classification_summary.change_count !== 'number' ||
        rc.classification_summary.change_count !== changes.length) {
      add('responsive-differences-recorded', 'fail',
        'Test widths were measured but observed_changes / ' +
        'classification_summary are missing or disagree (' +
        (changes ? changes.length : 'no list') + ' change(s) vs ' +
        'summary count ' +
        (rc.classification_summary
          ? rc.classification_summary.change_count : 'missing') +
        ').');
    } else {
      var sectionRefsMissing = qaAllSections(blueprint).filter(
        function (section) {
          return !section.responsive_changes ||
            !Array.isArray(section.responsive_changes.change_refs);
        }).length;
      if (sectionRefsMissing) {
        add('responsive-differences-recorded', 'fail',
          sectionRefsMissing + ' section record(s) lack ' +
          'responsive_changes.change_refs after a measured pass.');
      } else {
        add('responsive-differences-recorded', 'pass',
          changes.length + ' classified observed change(s) ' +
          'recorded across tested widths ' + tested.join(', ') +
          'px (test samples, not breakpoints), with per-section ' +
          'change references.');
      }
    }

    /* N1: every threshold correctly classed. */
    if (!thresholds) {
      add('responsive-threshold-classes', ran ? 'fail'
        : 'not-applicable',
        ran ? 'Threshold list is missing after a measured pass.'
          : 'No threshold analysis has run yet (status ' + status +
            '); thresholds are Not Detected.');
    } else {
      var classProblems = [];
      thresholds.forEach(function (t, i) {
        var where = 'thresholds[' + i + '] (' + (t.id || '?') + ')';
        if (['confirmed', 'bounded', 'inferred']
            .indexOf(t.status) === -1) {
          classProblems.push(where + ' status "' + t.status +
            '" is not confirmed/bounded/inferred');
          return;
        }
        if (t.status === 'confirmed') {
          if (typeof t.exact_value !== 'number' ||
              t.evidence !== 'Source' || !t.authored_ref) {
            classProblems.push(where + ' confirmed without a ' +
              'numeric Source exact_value and authored_ref');
          }
        } else if (t.exact_value !== null &&
            t.exact_value !== undefined) {
          classProblems.push(where + ' ' + t.status +
            ' carries exact_value ' + t.exact_value);
        }
        if (t.status === 'inferred' &&
            (t.evidence !== 'Inferred' || !t.derivation)) {
          classProblems.push(where +
            ' inferred without Inferred evidence/derivation');
        }
        if (t.status === 'bounded' && t.evidence !== 'Measured') {
          classProblems.push(where +
            ' bounded without Measured evidence');
        }
        if (!t.range ||
            typeof t.range.last_width_before !== 'number' ||
            typeof t.range.first_width_after !== 'number') {
          classProblems.push(where + ' lacks its bounded range');
        }
      });
      var summary = rc.breakpoint_summary || {};
      var counts = summary.counts || {};
      if (ran && (counts.authored_confirmed !== thresholds.filter(
            function (t) { return t.status === 'confirmed'; }).length ||
          counts.inferred_thresholds !== thresholds.filter(
            function (t) { return t.status === 'inferred'; }).length)) {
        classProblems.push('breakpoint_summary counts disagree ' +
          'with the threshold list');
      }
      if (classProblems.length) {
        add('responsive-threshold-classes', 'fail',
          classProblems.slice(0, 5).join('; ') + '.');
      } else if (!thresholds.length && !ran) {
        add('responsive-threshold-classes', 'not-applicable',
          'No widths measured and no authored threshold confirmed; ' +
          'threshold classes are Not Detected for this capture.');
      } else {
        add('responsive-threshold-classes', 'pass',
          thresholds.filter(function (t) {
            return t.status === 'confirmed'; }).length +
          ' confirmed, ' + thresholds.filter(function (t) {
            return t.status === 'bounded'; }).length + ' bounded, ' +
          thresholds.filter(function (t) {
            return t.status === 'inferred'; }).length +
          ' inferred threshold(s), each classed with matching ' +
          'evidence; authored-unverified records stay separate.');
      }
    }

    /* N1: no exact threshold claimed from bounded evidence,
     * anywhere in changes, mappings or summary ranges. */
    var exactProblems = [];
    (changes || []).forEach(function (change, i) {
      if ('exact_value' in change &&
          change.exact_value !== null &&
          change.exact_value !== undefined) {
        exactProblems.push('observed_changes[' + i + '] carries ' +
          'exact_value ' + change.exact_value);
      }
      if (change.threshold_status === 'confirmed' &&
          !change.threshold_ref) {
        exactProblems.push('observed_changes[' + i + '] claims a ' +
          'confirmed threshold with no threshold reference');
      }
    });
    (Array.isArray(rc.elementor_mappings)
      ? rc.elementor_mappings : []).forEach(function (m, i) {
      var ev = m.threshold_evidence;
      if (ev && ev.status !== 'confirmed' &&
          ev.exact_value !== null && ev.exact_value !== undefined) {
        exactProblems.push('elementor_mappings[' + i + '] ' +
          ev.status + ' evidence carries exact_value ' +
          ev.exact_value);
      }
      if (m.recommendation === 'scoped-css-media-query' &&
          !(ev && ev.status === 'confirmed' &&
            typeof ev.exact_value === 'number')) {
        exactProblems.push('elementor_mappings[' + i + '] ' +
          'recommends a scoped media query without a confirmed ' +
          'authored threshold');
      }
      if (m.css_generated && !m.css_translation_id) {
        exactProblems.push('elementor_mappings[' + i + '] claims ' +
          'CSS was generated but names no Phase 4 translation ' +
          'record for it');
      }
    });
    if (exactProblems.length) {
      add('responsive-no-exact-from-bounded', 'fail',
        exactProblems.slice(0, 5).join('; ') + '.');
    } else if (!ran && !(thresholds && thresholds.length)) {
      add('responsive-no-exact-from-bounded', 'not-applicable',
        'No measured widths or thresholds yet; nothing claims an ' +
        'exact breakpoint.');
    } else {
      add('responsive-no-exact-from-bounded', 'pass',
        'Exact values exist only on confirmed authored thresholds ' +
        '(Source); bounded/inferred ranges and observed changes ' +
        'claim no exact breakpoint.');
    }

    /* N1: identity mismatches counted and excluded. */
    var mismatchTotal = typeof rc.identity_mismatches === 'number'
      ? rc.identity_mismatches : null;
    var perWidthMismatch = perWidth.reduce(function (sum, rec) {
      return sum + (rec.identity_mismatches || 0);
    }, 0);
    var keyMismatch = rc.key_components &&
      typeof rc.key_components.identity_mismatches === 'number'
      ? rc.key_components.identity_mismatches : null;
    if (!ran) {
      add('responsive-identity-mismatches', 'not-applicable',
        'No widths measured, so cross-width identity was not ' +
        'exercised.');
    } else if (mismatchTotal === null ||
        mismatchTotal < perWidthMismatch ||
        (keyMismatch !== null && mismatchTotal < keyMismatch)) {
      add('responsive-identity-mismatches', 'fail',
        'identity_mismatches total (' + mismatchTotal +
        ') is missing or below the per-width/key-component counts ' +
        '(' + perWidthMismatch + '/' + keyMismatch +
        '); mismatches must be counted, never merged away.');
    } else {
      add('responsive-identity-mismatches', 'pass',
        mismatchTotal + ' identity mismatch(es) counted across ' +
        'widths and excluded from merging (per-width sum ' +
        perWidthMismatch + ').');
    }

    /* N1: width screenshots referenced or explicitly absent. */
    var plan = rc.screenshot_plan || null;
    var refs = Array.isArray(rc.screenshot_refs)
      ? rc.screenshot_refs : null;
    var entries = (blueprint.screenshots &&
      Array.isArray(blueprint.screenshots.entries))
      ? blueprint.screenshots.entries : [];
    var entryIds = {};
    entries.forEach(function (e) { entryIds[e.id] = e; });
    if (!ran) {
      add('responsive-width-screenshots', 'not-applicable',
        'No widths measured, so no width screenshot could be ' +
        'taken; width shots are Not Detected.');
    } else if (!plan || !Array.isArray(plan.shots) || !refs) {
      add('responsive-width-screenshots', 'fail',
        'Measured pass lacks screenshot_plan.shots or ' +
        'screenshot_refs; width shots must be referenced or ' +
        'explicitly absent.');
    } else {
      var shotProblems = [];
      plan.shots.forEach(function (shot) {
        if (tested.indexOf(shot.test_width) === -1) {
          shotProblems.push('planned shot ' + shot.id +
            ' at untested width ' + shot.test_width + 'px');
        }
        if (!entryIds[shot.id]) {
          shotProblems.push('planned shot ' + shot.id +
            ' has no screenshot entry (captured or Not Detected)');
        }
      });
      refs.forEach(function (ref) {
        if (!entryIds[ref.screenshot_id]) {
          shotProblems.push('screenshot_ref ' + ref.screenshot_id +
            ' does not resolve to an entry');
        }
      });
      (changes || []).forEach(function (change, i) {
        if (!change.screenshot_evidence ||
            !change.screenshot_evidence.status) {
          shotProblems.push('observed_changes[' + i + '] lacks ' +
            'explicit screenshot_evidence');
        }
      });
      if (shotProblems.length) {
        add('responsive-width-screenshots', 'fail',
          shotProblems.slice(0, 5).join('; ') + '.');
      } else {
        var capturedRefs = refs.filter(function (r) {
          return r.status === 'captured' ||
            r.status === 'captured-not-stored';
        }).length;
        add('responsive-width-screenshots', 'pass',
          plan.shots.length + ' key-width shot(s) planned at ' +
          'tested widths only; ' + capturedRefs +
          ' captured reference(s), the rest explicit Not ' +
          'Detected/absent records with reasons.');
      }
    }

    /* N2: ladder, per-width conditions, mismatch labelling. */
    var ladderWidths = rc.ladder && Array.isArray(rc.ladder.widths)
      ? rc.ladder.widths : null;
    if (!requested.length && !ladderWidths) {
      add('responsive-ladder-conditions',
        status === 'not-run' ? 'not-applicable' : 'fail',
        status === 'not-run'
          ? 'Responsive Scan has not run; no ladder or per-width ' +
            'conditions exist yet.'
          : 'Pass status is ' + status + ' but no ladder/requested ' +
            'widths are recorded.');
    } else {
      var ladderProblems = [];
      if (ladderWidths && requested.length &&
          JSON.stringify(ladderWidths) !== JSON.stringify(requested)) {
        ladderProblems.push('requested_widths ' +
          requested.join(',') + ' disagree with ladder widths ' +
          ladderWidths.join(','));
      }
      var ladderSet = {};
      (ladderWidths || requested).forEach(function (w) {
        ladderSet[w] = true;
      });
      perWidth.filter(function (rec) {
        return rec.kind !== 'refinement-probe';
      }).forEach(function (rec) {
        if (!ladderSet[rec.requested_width]) {
          ladderProblems.push('per-width record at ' +
            rec.requested_width + 'px is not on the ladder');
        }
      });
      tested.forEach(function (w) {
        var rec = perWidth.filter(function (r) {
          return r.requested_width === w &&
            r.status === 'measured';
        })[0];
        if (!rec) {
          ladderProblems.push('tested width ' + w +
            'px has no measured per-width record');
        }
      });
      perWidth.filter(function (rec) {
        return rec.status === 'measured';
      }).forEach(function (rec) {
        if (typeof rec.actual_width !== 'number' ||
            typeof rec.profile_height !== 'number' ||
            typeof rec.device_scale_factor !== 'number' ||
            !rec.scroll_state || !rec.settle) {
          ladderProblems.push('measured width ' +
            rec.requested_width + 'px lacks recorded conditions ' +
            '(actual width, profile height, scale, scroll, settle)');
        }
        if (typeof rec.actual_width === 'number' &&
            rec.actual_width !== rec.requested_width &&
            !rec.width_mismatch) {
          ladderProblems.push('width ' + rec.requested_width +
            'px actual ' + rec.actual_width +
            'px mismatch is not labelled width_mismatch');
        }
      });
      if (ladderProblems.length) {
        add('responsive-ladder-conditions', 'fail',
          ladderProblems.slice(0, 5).join('; ') + '.');
      } else {
        add('responsive-ladder-conditions', 'pass',
          'Tested widths match the recorded ladder (' +
          (ladderWidths || requested).join(', ') +
          'px test samples); every measured width carries its ' +
          'conditions and any requested/actual mismatch is ' +
          'labelled.');
      }
    }

    /* N2: cancelled/partial/failed never represented complete. */
    var notTested = Array.isArray(rc.not_tested_widths)
      ? rc.not_tested_widths : [];
    var failedWidths = Array.isArray(rc.failed_widths)
      ? rc.failed_widths : [];
    var partialProblems = [];
    if (status === 'complete' &&
        (notTested.length || failedWidths.length ||
         (requested.length && tested.length < requested.length))) {
      partialProblems.push('status complete but not-tested ' +
        notTested.join(',') + ' / failed ' + failedWidths.join(',') +
        ' / tested ' + tested.length + ' of requested ' +
        requested.length);
    }
    if ((status === 'cancelled' || status === 'partial') &&
        !rc.reason && !(blueprint.limitations || []).some(
          function (line) {
            return /Responsive pass (cancelled|partial)/.test(line);
          })) {
      partialProblems.push(status + ' pass carries no reason or ' +
        'limitation naming it partial');
    }
    if (status === 'failed' && tested.length) {
      partialProblems.push('status failed but widths are listed ' +
        'as tested');
    }
    if (status === 'not-run' && tested.length) {
      partialProblems.push('status not-run but widths are listed ' +
        'as tested');
    }
    if (partialProblems.length) {
      add('responsive-partial-honesty', 'fail',
        partialProblems.join('; ') + '.');
    } else {
      add('responsive-partial-honesty', 'pass',
        'Pass status "' + status + '" matches the recorded ' +
        'widths (tested ' + (tested.join(', ') || 'none') +
        '; not tested ' + (notTested.join(', ') || 'none') +
        '; failed ' + (failedWidths.join(', ') || 'none') +
        '); partial data is never presented as complete.');
    }

    /* Open-state honesty: manual captures are user-opened with
     * no clicks; auto-menu captures may claim a click only with
     * method auto-toggle, confident detection evidence, and
     * close verified (or an explicit close-unverified status).
     * Not-captured inventory stays explicit. */
    var openStates = rc.open_states || null;
    if (!openStates || !Array.isArray(openStates.captures)) {
      add('responsive-open-states', 'fail',
        'open_states record is missing; uncaptured open states ' +
        'must be explicit, not absent.');
    } else if (openStates.extension_clicked &&
        !openStates.captures.some(function (c) {
          return c.method === 'auto-toggle' &&
            c.extension_clicked;
        })) {
      add('responsive-open-states', 'fail',
        'open_states claims the extension clicked without an ' +
        'auto-toggle capture with detection evidence.');
    } else if (!openStates.captures.length &&
        !(openStates.not_captured || []).length &&
        !(openStates.auto_attempts || []).length) {
      add('responsive-open-states', 'not-applicable',
        'No open state captured and no inventoried ' +
        'interaction awaiting one; open states are Not Detected ' +
        'until Responsive Scan auto-opens the menu or the user ' +
        'opens a state by hand.');
    } else {
      var stateProblems = [];
      var autoCount = 0;
      var manualCount = 0;
      openStates.captures.forEach(function (capture, i) {
        if (capture.method === 'auto-toggle') {
          autoCount++;
          var detection = capture.detection || {};
          if (!capture.extension_clicked ||
              detection.status !== 'confident' ||
              !detection.selected) {
            stateProblems.push('auto-menu capture ' + i +
              ' lacks confident toggle detection evidence');
          }
          if (capture.status === 'captured' &&
              capture.close_verified !== true) {
            stateProblems.push('auto-menu capture ' + i +
              ' claims captured but close was not verified');
          }
        } else {
          manualCount++;
          if (capture.extension_clicked ||
              capture.synthetic_events_dispatched ||
              (capture.opened_by &&
                capture.opened_by !== 'user-by-hand')) {
            stateProblems.push('manual open-state capture ' + i +
              ' is not recorded as user-opened with no clicks');
          }
        }
        if ((capture.status === 'captured' ||
            capture.status === 'captured-close-unverified') &&
            !(capture.states && capture.states.length)) {
          stateProblems.push('open-state capture ' + i +
            ' claims captured with no states');
        }
      });
      if (openStates.extension_clicked && !autoCount) {
        stateProblems.push('open_states claims the extension ' +
          'clicked without an auto-toggle capture');
      }
      if (stateProblems.length) {
        add('responsive-open-states', 'fail',
          stateProblems.join('; ') + '.');
      } else {
        add('responsive-open-states', 'pass',
          autoCount + ' auto-opened menu capture(s) (only the ' +
          'identified toggle clicked, close verified where ' +
          'captured) and ' + manualCount + ' user-opened state ' +
          'capture(s) recorded; ' +
          (openStates.auto_attempts || []).length +
          ' auto-menu attempt(s) with detection evidence; ' +
          (openStates.not_captured || []).length +
          ' inventoried interaction(s) explicitly not captured.');
      }
    }

    /* N3: privacy across responsive data and screenshot metadata.
     * Scans keys and URL-shaped strings only; visible design text
     * is not scanned (D5). */
    var privacyProblems = [];
    var tokenPattern =
      /[?&#](access[_-]?token|auth[_-]?token|token|secret|password|passwd|pwd|api[_-]?key|session[_-]?id|sid|signature|sig|jwt|csrf|nonce|otp)=/i;
    var userinfoPattern = /^[a-z][a-z0-9+.-]*:\/\/[^/@\s]+@/i;
    var secretKey = /(^|_)(form_value|input_value|password_value|hidden_value|secret|session_id|auth_token|access_token)($|_)/i;
    function scanValue(value, where, depth) {
      if (depth > 14 || value === null || value === undefined) return;
      if (typeof value === 'string') {
        if (/^https?:\/\//i.test(value) &&
            (tokenPattern.test(value) ||
             userinfoPattern.test(value))) {
          privacyProblems.push(where +
            ' carries a token-bearing URL');
        }
        return;
      }
      if (Array.isArray(value)) {
        value.forEach(function (item, i) {
          scanValue(item, where + '[' + i + ']', depth + 1);
        });
        return;
      }
      if (typeof value === 'object') {
        Object.keys(value).forEach(function (key) {
          if (secretKey.test(key) && value[key]) {
            privacyProblems.push(where + '.' + key +
              ' holds a secret-bearing value');
          }
          scanValue(value[key], where + '.' + key, depth + 1);
        });
      }
    }
    scanValue(rc, 'responsive_capture', 0);
    entries.filter(function (e) {
      return e.type === 'width-viewport' ||
        e.type === 'width-header' || e.type === 'state';
    }).forEach(function (entry, i) {
      scanValue(entry, 'screenshots.width/state[' + i + ']', 0);
    });
    if (rc.authored_media && rc.authored_media.privacy &&
        (rc.authored_media.privacy.declaration_values_read ||
         rc.authored_media.privacy.stylesheet_urls_fetched)) {
      privacyProblems.push('authored_media privacy record claims ' +
        'declaration values were read or stylesheet URLs fetched');
    }
    if (privacyProblems.length) {
      add('responsive-privacy', 'fail',
        privacyProblems.slice(0, 5).join('; ') + '.');
    } else {
      add('responsive-privacy', 'pass',
        'Per-width, change, threshold, mapping, state and ' +
        'width/state screenshot metadata carry no form values, ' +
        'hidden/password markers or token-bearing URLs.');
    }
    return checks;
  }

  function buildCaptureQa(blueprint) {
    /* Phase 3 Group L: existing mapping QA checks (group
     * mapping, computed by the mapper at mapping time) are
     * preserved across a capture refresh, because a capture
     * refresh does not change mapping decisions. Re-mapping
     * replaces them. */
    var mappingChecks = blueprint.capture_qa &&
      Array.isArray(blueprint.capture_qa.checks)
      ? blueprint.capture_qa.checks.filter(function (check) {
          return check.group === 'mapping' ||
            check.group === 'css' ||
            check.group === 'assets';
        }) : [];
    var checks = qaCaptureChecks(blueprint)
      .concat(qaMeasurementChecks(blueprint))
      .concat(qaResponsiveChecks(blueprint))
      .concat(mappingChecks);
    var counts = { pass: 0, fail: 0, 'not-applicable': 0 };
    checks.forEach(function (check) { counts[check.status]++; });
    var mappingCounts = { pass: 0, fail: 0,
      'not-applicable': 0 };
    var cssCounts = { pass: 0, fail: 0,
      'not-applicable': 0 };
    var assetCounts = { pass: 0, fail: 0,
      'not-applicable': 0 };
    mappingChecks.forEach(function (check) {
      if (check.group === 'css') cssCounts[check.status]++;
      else if (check.group === 'assets') {
        assetCounts[check.status]++;
      } else mappingCounts[check.status]++;
    });
    return {
      status: counts.fail ? 'fail' : 'pass',
      evidence: 'Measured',
      note: 'Capture and measurement QA self-checks (v4 sections ' +
        '24.1 and 24.2) computed from this Blueprint at the end of ' +
        'capture and refreshed after the screenshot, responsive ' +
        'and high-fidelity merges. Responsive checks (Phase 2 ' +
        'Group N) cover differences, threshold classes, ladder ' +
        'conditions, partial honesty, open states and privacy. ' +
        'Mapping checks (v4 section 24.3, Phase 3 Group L) are ' +
        'computed by the mapper at mapping time and preserved ' +
        'here across capture refreshes. CSS checks (v4 24.3 ' +
        'and 24.4 CSS parts, Phase 4 Group J) are computed ' +
        'the same way and preserved the same way. Asset ' +
        'checks (Phase 5 Group K1, v4 24.4 asset parts) are ' +
        'computed from the asset library records at mapping ' +
        'time and preserved across capture refreshes the ' +
        'same way.',
      counts: counts,
      mapping_counts: mappingCounts,
      css_counts: cssCounts,
      asset_counts: assetCounts,
      checks: checks
    };
  }

  /* R3: store the result and mirror every failure into limitations
   * and confidence_summary.not_detected, replacing any earlier QA
   * mirror so a refresh never leaves stale failures behind. */
  function applyCaptureQa(blueprint) {
    var qa = buildCaptureQa(blueprint);
    blueprint.capture_qa = qa;
    var failures = qa.checks.filter(function (check) {
      return check.status === 'fail';
    });
    blueprint.limitations = (blueprint.limitations || []).filter(
      function (line) {
        return line.indexOf('Capture QA:') !== 0 &&
          line.indexOf('Mapping QA:') !== 0 &&
          line.indexOf('CSS QA:') !== 0 &&
          line.indexOf('Asset QA:') !== 0;
      });
    failures.forEach(function (check) {
      blueprint.limitations.push(
        (check.group === 'mapping' ? 'Mapping QA: '
          : check.group === 'css' ? 'CSS QA: '
          : check.group === 'assets' ? 'Asset QA: '
          : 'Capture QA: ') + check.id +
        ' failed - ' + check.detail);
    });
    var summary = blueprint.confidence_summary;
    if (summary && Array.isArray(summary.not_detected)) {
      summary.not_detected = summary.not_detected.filter(
        function (rec) {
          return rec.kind !== 'capture-qa' &&
            rec.kind !== 'mapping-qa' &&
            rec.kind !== 'css-qa' &&
            rec.kind !== 'asset-qa';
        });
      failures.forEach(function (check) {
        summary.not_detected.push({
          kind: check.group === 'mapping' ? 'mapping-qa'
            : check.group === 'css' ? 'css-qa'
            : check.group === 'assets' ? 'asset-qa'
            : 'capture-qa',
          label: 'Not Detected',
          reason: (check.group === 'mapping' ? 'Mapping QA check '
            : check.group === 'css' ? 'CSS QA check '
            : check.group === 'assets' ? 'Asset QA check '
            : 'QA check ') + check.id + ' failed: ' + check.detail,
          count: 1,
          affects_reconstruction: true,
          examples: [{ check_id: check.id, group: check.group }]
        });
      });
    }
    return qa;
  }
  /* PF-QA-COPY-END */

  /* Phase 5 Group K1: the assets QA family itself lives in the
   * pure asset-library core (assetQaChecks), because capture.js
   * runs in page context without that module and the library
   * records only exist after mapping. The mapper merges the
   * family at mapping time; buildCaptureQa above preserves it
   * across capture refreshes and applyCaptureQa mirrors its
   * failures like the mapping and CSS families.
   * refreshAssetQa recomputes the family from the current
   * records (for example after a recorded download outcome)
   * and re-applies the mirrors, pruning stale failures. */
  function assetLibraryCore() {
    if (root && root.PixelForgeAssets) return root.PixelForgeAssets;
    if (typeof require === 'function' &&
        typeof module !== 'undefined' && module &&
        module.exports) {
      try { return require('./asset-library.js'); }
      catch (e) { return null; }
    }
    return null;
  }

  function assetQaChecks(blueprint) {
    var core = assetLibraryCore();
    return core && core.assetQaChecks
      ? core.assetQaChecks(blueprint) : [];
  }

  function refreshAssetQa(blueprint) {
    var core = assetLibraryCore();
    if (!blueprint || !core || !core.assetQaChecks) return null;
    var fresh = core.assetQaChecks(blueprint);
    var existing = blueprint.capture_qa &&
      Array.isArray(blueprint.capture_qa.checks)
      ? blueprint.capture_qa.checks.filter(function (check) {
          return check.group !== 'assets';
        }) : [];
    blueprint.capture_qa = Object.assign({},
      blueprint.capture_qa || {},
      { checks: existing.concat(fresh) });
    return applyCaptureQa(blueprint);
  }

  var PixelForgeCaptureQa = {
    buildCaptureQa: buildCaptureQa,
    applyCaptureQa: applyCaptureQa,
    assetQaChecks: assetQaChecks,
    refreshAssetQa: refreshAssetQa
  };

  if (root) root.PixelForgeCaptureQa = PixelForgeCaptureQa;
  if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = PixelForgeCaptureQa;
  }
})(typeof self !== 'undefined' ? self
  : typeof window !== 'undefined' ? window : globalThis);

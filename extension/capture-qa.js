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

  /* R2: measurement QA (v4 section 24.2). Responsive-difference
   * checks stay Phase 2 and are not claimed here. */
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

  function buildCaptureQa(blueprint) {
    var checks = qaCaptureChecks(blueprint)
      .concat(qaMeasurementChecks(blueprint));
    var counts = { pass: 0, fail: 0, 'not-applicable': 0 };
    checks.forEach(function (check) { counts[check.status]++; });
    return {
      status: counts.fail ? 'fail' : 'pass',
      evidence: 'Measured',
      note: 'Capture and measurement QA self-checks (v4 sections ' +
        '24.1 and 24.2) computed from this Blueprint at the end of ' +
        'capture and refreshed after the screenshot, responsive ' +
        'and high-fidelity merges. Responsive-difference checks ' +
        'are Phase 2 and are not claimed here.',
      counts: counts,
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
        return line.indexOf('Capture QA:') !== 0;
      });
    failures.forEach(function (check) {
      blueprint.limitations.push('Capture QA: ' + check.id +
        ' failed - ' + check.detail);
    });
    var summary = blueprint.confidence_summary;
    if (summary && Array.isArray(summary.not_detected)) {
      summary.not_detected = summary.not_detected.filter(
        function (rec) { return rec.kind !== 'capture-qa'; });
      failures.forEach(function (check) {
        summary.not_detected.push({
          kind: 'capture-qa',
          label: 'Not Detected',
          reason: 'QA check ' + check.id + ' failed: ' + check.detail,
          count: 1,
          affects_reconstruction: true,
          examples: [{ check_id: check.id, group: check.group }]
        });
      });
    }
    return qa;
  }
  /* PF-QA-COPY-END */

  var PixelForgeCaptureQa = {
    buildCaptureQa: buildCaptureQa,
    applyCaptureQa: applyCaptureQa
  };

  if (root) root.PixelForgeCaptureQa = PixelForgeCaptureQa;
  if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = PixelForgeCaptureQa;
  }
})(typeof self !== 'undefined' ? self
  : typeof window !== 'undefined' ? window : globalThis);

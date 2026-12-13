/*
 * PixelForge canonical Design Blueprint (PF7-046,
 * cloning plan Phase 1, owner order 2026-12-13).
 *
 * One source of truth derived deterministically from the
 * existing capture Blueprint: scanner, analyzer and prompt
 * generator must never hold separate interpretations of
 * the same design. Three stored layers are stated in
 * every prompt and scan report summary:
 *   capture.json    raw evidence, never overwritten
 *   blueprint.json  canonical interpretation (this module)
 *   build-spec.json Elementor instructions derived from it
 *
 * Every element gets a stable ID from its section index,
 * element path and type, so the same capture input always
 * produces the same ID. Confidence belongs to each key
 * property (size, spacing, typography, colour, image box,
 * radius, animation), not to whole sections, and every
 * property carries its evidence label: Measured, Source
 * CSS, Inferred or Not Detected.
 *
 * Deterministic measurement: measurement is deterministic
 * code, not AI guessing. The same capture input produces
 * the same stable IDs, values, confidence and counts on
 * every run. AI interpretation is allowed only where a
 * value is labelled Inferred; Not Detected stays Not
 * Detected and is never invented.
 *
 * Pure shaping over the capture Blueprint: no DOM, no
 * network, no clicks, no Date, no random. The capture
 * Blueprint is read only and never mutated. Loaded before
 * prompt-generator.js and scan-report.js in popup and in
 * the pill prompt-stack injection. Also loadable in Node
 * for tests. No em dashes emitted.
 */
(function (root) {
  'use strict';

  var PROPERTY_KEYS = ['size', 'spacing', 'typography',
    'colour', 'image_box', 'radius', 'animation'];

  var DETERMINISTIC_STATEMENT =
    'Deterministic measurement statement: measurement is ' +
    'deterministic code, not AI guessing. The same capture ' +
    'input produces the same stable element IDs, measured ' +
    'values, per-property confidence and counts on every ' +
    'run. AI interpretation is allowed only where a value ' +
    'is labelled Inferred; a value labelled Not Detected ' +
    'was not measured and must never be invented, ' +
    'estimated or shown as measured.';

  function arr(v) { return Array.isArray(v) ? v : []; }
  function str(v) {
    return v === undefined || v === null ? '' : String(v);
  }
  function num(v) {
    return typeof v === 'number' && isFinite(v) ? v : null;
  }
  function round2(v) { return Math.round(v * 100) / 100; }
  function slug(v) {
    var s = str(v).toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return s || 'element';
  }
  function present(v) {
    return v !== undefined && v !== null &&
      str(v).trim() !== '';
  }

  /* Stable element ID: deterministic from section index
   * (or a named scope such as header/footer), the element
   * path (child indices from the section root) and the
   * element type. Same input, same ID, every run; two
   * different paths can never collide. */
  function stableElementId(sectionKey, path, type) {
    var sectionPart;
    if (typeof sectionKey === 'number' &&
        isFinite(sectionKey)) {
      var n = Math.max(0, Math.floor(sectionKey)) + 1;
      sectionPart = 's' + (n < 10 ? '0' + n : String(n));
    } else {
      sectionPart = slug(sectionKey || 'section');
    }
    var p = arr(path).map(function (i) {
      return String(Math.max(0, Math.floor(Number(i) || 0)));
    });
    var pathPart = p.length ? p.join('-') : 'root';
    return 'pf-' + sectionPart + '-' + pathPart + '-' +
      slug(type || 'element');
  }

  /* Capture evidence labels normalised to the plan
   * taxonomy: Measured, Source CSS, Inferred, Not
   * Detected. Capture writes Source for authored/source
   * evidence; the blueprint states it as Source CSS. */
  function normalizeEvidence(label) {
    var l = str(label && typeof label === 'object'
      ? label.label : label).trim();
    if (l === 'Measured') return 'Measured';
    if (l === 'Source' || l === 'Source CSS') {
      return 'Source CSS';
    }
    if (l === 'Inferred') return 'Inferred';
    if (l === 'Not Detected') return 'Not Detected';
    return null;
  }
  function evidenceOf(comp, field) {
    var ev = (comp && comp.evidence) || {};
    return normalizeEvidence(ev[field]);
  }

  function rec(value, confidence, evidence, basis) {
    return { applicable: true, value: value,
      confidence: confidence === null
        ? null : round2(confidence),
      evidence: evidence, basis: basis };
  }
  function notDetected(basis) {
    return rec(null, 0, 'Not Detected', basis);
  }
  function notApplicable(basis) {
    return { applicable: false, value: null,
      confidence: null, evidence: 'Not Applicable',
      basis: basis };
  }

  function stylesOf(comp) { return (comp && comp.styles) || {}; }
  function px(v) {
    if (!present(v)) return null;
    var m = /^(-?\d+(?:\.\d+)?)px$/.exec(str(v).trim());
    return m ? Number(m[1]) : null;
  }
  /* Authored declarations (Source CSS evidence):
   * high-fidelity matched rules in cascade order, inline
   * style last because it wins. Used only where computed
   * measurement is missing, so authored intent is stated
   * as Source CSS and never passed off as Measured. */
  function authoredDecls(comp) {
    var out = {};
    function apply(decls) {
      if (!decls || typeof decls !== 'object') return;
      Object.keys(decls).forEach(function (k) {
        if (present(decls[k])) out[k] = decls[k];
      });
    }
    arr(comp && comp.hifi && comp.hifi.matched_rules)
      .forEach(function (rule) {
        apply(rule && rule.declarations);
      });
    var inline = comp && (comp.inline_style ||
      (comp.hifi && comp.hifi.inline_style));
    if (inline) apply(inline.declarations || inline);
    return out;
  }
  function isImage(comp) {
    return comp.type === 'image' || comp.tag === 'img' ||
      !!(comp.media &&
        (comp.media.src || comp.media.current_src));
  }

  function sizeProperty(comp) {
    var box = comp.bbox || {};
    var w = num(box.width), h = num(box.height);
    if (w !== null && h !== null && w > 0 && h > 0) {
      return rec({ width_px: round2(w), height_px: round2(h),
        x_px: num(box.x) === null ? null : round2(box.x),
        y_px: num(box.y) === null ? null : round2(box.y) },
        1, 'Measured',
        'rendered bounding box measured in the browser');
    }
    if (w !== null || h !== null) {
      return rec({ width_px: w, height_px: h }, 0.6,
        'Inferred',
        'only one bounding box dimension was measured');
    }
    var st = stylesOf(comp);
    var sw = px(st.width), sh = px(st.height);
    if (sw !== null || sh !== null) {
      return rec({ width_px: sw, height_px: sh }, 0.85,
        evidenceOf(comp, 'styles') || 'Measured',
        'computed style width/height, no bounding box');
    }
    var authored = authoredDecls(comp);
    if (present(authored.width) ||
        present(authored.height)) {
      return rec({ width: authored.width || null,
        height: authored.height || null }, 0.8,
        'Source CSS',
        'authored CSS width/height as written, no ' +
        'rendered bounding box measured');
    }
    var sizing = comp.detail && comp.detail.sizing;
    if (Array.isArray(sizing) &&
        (num(sizing[0]) !== null ||
         num(sizing[1]) !== null)) {
      return rec({ width_px: num(sizing[0]),
        height_px: num(sizing[1]) }, 0.7, 'Inferred',
        'derived detail sizing record, no bounding box');
    }
    return notDetected('no bounding box or computed size ' +
      'was captured for this element');
  }

  var SIDES = ['top', 'right', 'bottom', 'left'];
  function sidesFromArray(a) {
    if (!Array.isArray(a) || a.length !== 4) return null;
    var out = {};
    for (var i = 0; i < 4; i++) {
      if (num(a[i]) === null) return null;
      out[SIDES[i]] = round2(a[i]);
    }
    return out;
  }
  function spacingProperty(comp) {
    var st = stylesOf(comp);
    var gap = present(st.gap) ? st.gap
      : (present(st['row-gap']) ||
         present(st['column-gap'])
        ? str(st['row-gap'] || '') + ' ' +
          str(st['column-gap'] || '')
        : null);
    var bm = comp.box_model || {};
    var margin = sidesFromArray(bm.margin);
    var padding = sidesFromArray(bm.padding);
    if (margin && padding) {
      return rec({ margin: margin, padding: padding,
        gap: gap }, 0.98, 'Measured',
        'box model margin and padding measured on all ' +
        'four sides');
    }
    margin = sidesFromArray(comp.margin);
    padding = sidesFromArray(comp.padding);
    if (margin && padding) {
      return rec({ margin: margin, padding: padding,
        gap: gap }, 0.9,
        evidenceOf(comp, 'margin') || 'Measured',
        'captured margin and padding arrays');
    }
    var found = 0;
    var m2 = {}, p2 = {};
    SIDES.forEach(function (side) {
      if (present(st['margin-' + side])) {
        m2[side] = st['margin-' + side]; found++;
      }
      if (present(st['padding-' + side])) {
        p2[side] = st['padding-' + side]; found++;
      }
    });
    if (found > 0) {
      return rec({ margin: m2, padding: p2, gap: gap },
        0.95 * found / 8,
        evidenceOf(comp, 'styles') || 'Measured',
        'computed margin/padding on ' + found +
        ' of 8 sides');
    }
    var authored = authoredDecls(comp);
    var aFound = 0, am = {}, ap = {};
    SIDES.forEach(function (side) {
      if (present(authored['margin-' + side])) {
        am[side] = authored['margin-' + side]; aFound++;
      }
      if (present(authored['padding-' + side])) {
        ap[side] = authored['padding-' + side]; aFound++;
      }
    });
    if (present(authored.margin)) am.shorthand =
      authored.margin;
    if (present(authored.padding)) ap.shorthand =
      authored.padding;
    if (aFound > 0 || am.shorthand || ap.shorthand) {
      return rec({ margin: am, padding: ap,
        gap: authored.gap || null }, 0.8, 'Source CSS',
        'authored CSS margin/padding as written, no ' +
        'computed box model captured');
    }
    return notDetected('no box model or computed ' +
      'margin/padding was captured');
  }

  function typographyProperty(comp) {
    var st = stylesOf(comp);
    var fields = { font_family: 'font-family',
      font_size: 'font-size', font_weight: 'font-weight',
      line_height: 'line-height',
      letter_spacing: 'letter-spacing' };
    var value = {}, found = 0, total = 0;
    Object.keys(fields).forEach(function (key) {
      total++;
      if (present(st[fields[key]])) {
        value[key] = st[fields[key]]; found++;
      } else {
        value[key] = null;
      }
    });
    value.text_align = present(st['text-align'])
      ? st['text-align'] : null;
    if (found > 0) {
      return rec(value, 0.95 * found / total,
        evidenceOf(comp, 'styles') || 'Measured',
        'computed typography on ' + found + ' of ' +
        total + ' key fields');
    }
    var authored = authoredDecls(comp);
    var aValue = {}, aFound = 0;
    Object.keys(fields).forEach(function (key) {
      if (present(authored[fields[key]])) {
        aValue[key] = authored[fields[key]]; aFound++;
      } else aValue[key] = null;
    });
    if (aFound > 0) {
      return rec(aValue, 0.85 * aFound / total,
        'Source CSS',
        'authored CSS typography as written on ' +
        aFound + ' of ' + total + ' key fields');
    }
    if (comp.detail && comp.detail.typography) {
      return rec({ detail: comp.detail.typography }, 0.7,
        'Inferred',
        'derived detail typography record only');
    }
    return notDetected('no computed typography was ' +
      'captured');
  }

  function colourProperty(comp) {
    var st = stylesOf(comp);
    var value = {
      text: present(st.color) ? st.color : null,
      background: present(st['background-color'])
        ? st['background-color'] : null,
      border: present(st['border-top-color'])
        ? st['border-top-color'] : null };
    var found = (value.text ? 1 : 0) +
      (value.background ? 1 : 0);
    if (found > 0) {
      return rec(value, found === 2 ? 0.95 : 0.7,
        evidenceOf(comp, 'styles') || 'Measured',
        'computed colour on ' + found +
        ' of 2 key fields (text, background)');
    }
    var authored = authoredDecls(comp);
    if (present(authored.color) ||
        present(authored['background-color'])) {
      return rec({ text: authored.color || null,
        background: authored['background-color'] || null,
        border: null }, 0.8, 'Source CSS',
        'authored CSS colour as written, no computed ' +
        'colour captured');
    }
    var bg = comp.background || {};
    if (present(bg.color)) {
      return rec({ text: null, background: bg.color,
        border: null }, 0.7,
        evidenceOf(comp, 'background') || 'Inferred',
        'background analysis colour only');
    }
    return notDetected('no computed text or background ' +
      'colour was captured');
  }

  function imageBoxProperty(comp) {
    if (!isImage(comp)) {
      return notApplicable('element is not an image; ' +
        'image box does not apply and is excluded from ' +
        'confidence counts');
    }
    var box = comp.bbox || {};
    var st = stylesOf(comp);
    var media = comp.media || {};
    var intr = media.intrinsic || {};
    var intrW = num(intr.width) ||
      num(media.intrinsic_width);
    var intrH = num(intr.height) ||
      num(media.intrinsic_height);
    var hasBox = num(box.width) !== null &&
      num(box.height) !== null &&
      box.width > 0 && box.height > 0;
    var fit = present(st['object-fit'])
      ? st['object-fit'] : null;
    var position = present(st['object-position'])
      ? st['object-position'] : null;
    var confidence = (hasBox ? 0.55 : 0) +
      (fit ? 0.2 : 0) + (position ? 0.1 : 0) +
      (intrW && intrH ? 0.15 : 0);
    if (confidence === 0) {
      return notDetected('image element with no displayed ' +
        'box, object-fit or intrinsic size captured');
    }
    return rec({
      displayed_width_px: hasBox ? round2(box.width) : null,
      displayed_height_px: hasBox
        ? round2(box.height) : null,
      aspect_ratio: hasBox
        ? round2(box.width / box.height) : null,
      object_fit: fit, object_position: position,
      intrinsic_width_px: intrW || null,
      intrinsic_height_px: intrH || null },
      Math.min(0.98, confidence),
      hasBox ? 'Measured' : 'Inferred',
      'displayed image box as rendered, not natural ' +
      'resolution; object-fit and intrinsic size where ' +
      'captured');
  }

  function radiusProperty(comp) {
    var st = stylesOf(comp);
    var cornerKeys = { top_left: 'border-top-left-radius',
      top_right: 'border-top-right-radius',
      bottom_right: 'border-bottom-right-radius',
      bottom_left: 'border-bottom-left-radius' };
    var corners = {}, found = 0;
    Object.keys(cornerKeys).forEach(function (key) {
      if (present(st[cornerKeys[key]])) {
        corners[key] = st[cornerKeys[key]]; found++;
      } else {
        corners[key] = null;
      }
    });
    function pattern(c) {
      var on = Object.keys(c).filter(function (k) {
        var v = px(c[k]);
        return v !== null ? v > 0
          : present(c[k]) && str(c[k]) !== '0px' &&
            str(c[k]) !== '0%';
      });
      if (!on.length) return 'none';
      if (on.length === 4) return 'all four corners';
      return on.length + ' corner(s): ' +
        on.join(', ').replace(/_/g, ' ');
    }
    if (found === 4) {
      corners.pattern = pattern(corners);
      return rec(corners, 0.95,
        evidenceOf(comp, 'styles') || 'Measured',
        'computed border radius measured per corner ' +
        '(TL TR BR BL), never one blanket value');
    }
    if (found > 0) {
      corners.pattern = pattern(corners);
      return rec(corners, 0.95 * found / 4,
        evidenceOf(comp, 'styles') || 'Measured',
        'computed border radius on ' + found +
        ' of 4 corners');
    }
    if (present(st['border-radius'])) {
      return rec({ shorthand: st['border-radius'],
        pattern: 'shorthand only, per-corner Not ' +
          'Detected' }, 0.85,
        evidenceOf(comp, 'styles') || 'Measured',
        'computed border-radius shorthand only');
    }
    var authored = authoredDecls(comp);
    if (present(authored['border-radius'])) {
      return rec({ shorthand: authored['border-radius'],
        pattern: 'authored shorthand, per-corner ' +
          'computed values Not Detected' }, 0.8,
        'Source CSS',
        'authored CSS border-radius as written');
    }
    if (comp.detail && comp.detail.radius) {
      return rec({ detail: comp.detail.radius }, 0.7,
        'Inferred', 'derived detail radius record only');
    }
    return notDetected('no computed border radius was ' +
      'captured');
  }

  function durationMs(v) {
    if (!present(v)) return null;
    var first = str(v).split(',')[0].trim();
    var m = /^(-?\d+(?:\.\d+)?)(ms|s)$/.exec(first);
    if (!m) return null;
    return m[2] === 's' ? Number(m[1]) * 1000
      : Number(m[1]);
  }
  function animationProperty(comp) {
    var st = stylesOf(comp);
    var keys = ['transition-duration',
      'transition-timing-function', 'transition-delay',
      'animation-name', 'animation-duration',
      'animation-timing-function', 'animation-delay'];
    var found = keys.filter(function (k) {
      return present(st[k]);
    });
    if (!found.length) {
      var authored = authoredDecls(comp);
      var aKeys = keys.filter(function (k) {
        return present(authored[k]);
      });
      if (aKeys.length) {
        var aValue = { present: true };
        aKeys.forEach(function (k) {
          aValue[k.replace(/-/g, '_')] = authored[k];
        });
        return rec(aValue, 0.8, 'Source CSS',
          'authored CSS transition/animation as ' +
          'written, no computed timing captured');
      }
      return notDetected('no computed transition or ' +
        'animation values were captured; timing is ' +
        'never guessed');
    }
    var tMs = durationMs(st['transition-duration']);
    var aMs = durationMs(st['animation-duration']);
    var presentAnim = (tMs !== null && tMs > 0) ||
      (aMs !== null && aMs > 0);
    return rec({
      present: presentAnim,
      transition_duration: present(st['transition-duration'])
        ? st['transition-duration'] : null,
      transition_easing:
        present(st['transition-timing-function'])
          ? st['transition-timing-function'] : null,
      transition_delay: present(st['transition-delay'])
        ? st['transition-delay'] : null,
      animation_name: present(st['animation-name'])
        ? st['animation-name'] : null,
      animation_duration: present(st['animation-duration'])
        ? st['animation-duration'] : null,
      animation_easing:
        present(st['animation-timing-function'])
          ? st['animation-timing-function'] : null,
      animation_delay: present(st['animation-delay'])
        ? st['animation-delay'] : null },
      0.95, evidenceOf(comp, 'styles') || 'Measured',
      presentAnim
        ? 'computed transition/animation duration and ' +
          'easing measured per element from its CSS'
        : 'computed transition/animation measured as ' +
          'none on this element; do not invent motion');
  }

  /* Per-property confidence and evidence for one captured
   * element. Pure and deterministic. */
  function propertyRecords(comp) {
    comp = comp || {};
    return { size: sizeProperty(comp),
      spacing: spacingProperty(comp),
      typography: typographyProperty(comp),
      colour: colourProperty(comp),
      image_box: imageBoxProperty(comp),
      radius: radiusProperty(comp),
      animation: animationProperty(comp) };
  }

  function buildTargetOf(comp) {
    var type = str(comp.type), tag = str(comp.tag);
    if (isImage(comp)) return 'images';
    if (type === 'heading' || /^h[1-6]$/.test(tag)) {
      return 'headings';
    }
    if (type === 'button' || tag === 'button') {
      return 'buttons';
    }
    if (type === 'card') return 'cards';
    if (tag === 'p' || type === 'paragraph' ||
        type === 'text') return 'paragraphs';
    if (tag === 'a') return 'links';
    if (type === 'icon' || tag === 'svg') return 'icons';
    if (type === 'container' || arr(comp.children).length) {
      return 'containers';
    }
    return 'other';
  }

  function emptySummary() {
    var byProperty = {};
    PROPERTY_KEYS.forEach(function (key) {
      byProperty[key] = { applicable: 0,
        not_applicable: 0, measured: 0, source_css: 0,
        inferred: 0, not_detected: 0,
        confidence_sum: 0, average_confidence: null };
    });
    return { sections: 0, elements: 0, stable_ids: 0,
      unique_stable_ids: 0, duplicate_stable_ids: 0,
      property_records: 0, not_applicable_records: 0,
      by_evidence: { Measured: 0, 'Source CSS': 0,
        Inferred: 0, 'Not Detected': 0 },
      by_property: byProperty,
      low_confidence_records: 0,
      not_detected_records: 0,
      average_confidence: null, confidence_sum: 0 };
  }
  function addToSummary(summary, element) {
    summary.elements++;
    PROPERTY_KEYS.forEach(function (key) {
      var p = element.properties[key];
      var bp = summary.by_property[key];
      if (!p.applicable) {
        bp.not_applicable++;
        summary.not_applicable_records++;
        return;
      }
      summary.property_records++;
      bp.applicable++;
      bp.confidence_sum += p.confidence || 0;
      summary.confidence_sum += p.confidence || 0;
      if (p.evidence === 'Measured') bp.measured++;
      else if (p.evidence === 'Source CSS') {
        bp.source_css++;
      } else if (p.evidence === 'Inferred') bp.inferred++;
      else if (p.evidence === 'Not Detected') {
        bp.not_detected++;
        summary.not_detected_records++;
      }
      if (summary.by_evidence[p.evidence] !== undefined) {
        summary.by_evidence[p.evidence]++;
      }
      if ((p.confidence || 0) < 0.7) {
        summary.low_confidence_records++;
      }
    });
  }
  function finishSummary(summary, elements) {
    var seen = {}, duplicates = 0;
    elements.forEach(function (el) {
      if (seen[el.stable_id]) duplicates++;
      seen[el.stable_id] = true;
    });
    summary.stable_ids = elements.length;
    summary.unique_stable_ids =
      Object.keys(seen).length;
    summary.duplicate_stable_ids = duplicates;
    summary.average_confidence =
      summary.property_records
        ? round2(summary.confidence_sum /
            summary.property_records)
        : null;
    PROPERTY_KEYS.forEach(function (key) {
      var bp = summary.by_property[key];
      bp.average_confidence = bp.applicable
        ? round2(bp.confidence_sum / bp.applicable)
        : null;
      delete bp.confidence_sum;
    });
    delete summary.confidence_sum;
    return summary;
  }

  /* Canonical blueprint from a list of captured sections.
   * options: section_keys (index or named scope per
   * section), capture (raw-layer facts), mapped_sections
   * (mapper output, for build-spec counts only). */
  function buildFromSections(sections, options) {
    options = options || {};
    sections = arr(sections).filter(function (s) {
      return s && typeof s === 'object';
    });
    var elements = [];
    var sectionRecords = [];
    var summary = emptySummary();
    summary.sections = sections.length;
    var buildTargets = { containers: 0, headings: 0,
      paragraphs: 0, buttons: 0, cards: 0, images: 0,
      links: 0, icons: 0, other: 0 };

    sections.forEach(function (section, si) {
      var sectionKey = options.section_keys &&
        options.section_keys[si] !== undefined
        ? options.section_keys[si] : si;
      var sectionSummary = emptySummary();
      sectionSummary.sections = 1;
      var sectionElements = [];
      var seen = [];
      function walk(comp, path) {
        if (!comp || typeof comp !== 'object') return;
        if (seen.indexOf(comp) !== -1) return;
        seen.push(comp);
        var type = str(comp.type || comp.tag ||
          'element');
        var element = {
          stable_id: stableElementId(sectionKey, path,
            type),
          section_index: si,
          section_key: sectionKey,
          path: path.slice(),
          type: type,
          tag: str(comp.tag) || null,
          source_id: comp.id || null,
          text: str(comp.text).replace(/\s+/g, ' ')
            .trim().slice(0, 80) || null,
          properties: propertyRecords(comp) };
        elements.push(element);
        sectionElements.push(element);
        addToSummary(summary, element);
        addToSummary(sectionSummary, element);
        buildTargets[buildTargetOf(comp)]++;
        arr(comp.children).forEach(function (kid, ki) {
          walk(kid, path.concat([ki]));
        });
      }
      if (section.root) walk(section.root, []);
      finishSummary(sectionSummary, sectionElements);
      sectionRecords.push({
        section_index: si,
        section_key: sectionKey,
        name: section.suggested_name ||
          section.type || 'section',
        type: section.type || 'section',
        source_section_id: section.id || null,
        stable_root_id: sectionElements.length
          ? sectionElements[0].stable_id : null,
        element_count: sectionElements.length,
        summary: sectionSummary });
    });
    finishSummary(summary, elements);

    var mapped = arr(options.mapped_sections);
    var mappedElements = null, gapBlocks = null;
    if (mapped.length) {
      mappedElements = 0; gapBlocks = 0;
      mapped.forEach(function (m) {
        if (!m) return;
        mappedElements += arr(m.elements).length;
        gapBlocks += arr(m.container && m.container.gaps)
          .length;
        arr(m.elements).forEach(function (el) {
          gapBlocks += arr(el && el.gaps).length;
        });
      });
    }
    var capture = options.capture || {};
    return {
      kind: 'pixelforge-design-blueprint',
      pf: 'PF7-046',
      version: 1,
      deterministic_measurement: DETERMINISTIC_STATEMENT,
      layers: {
        capture: {
          file: 'capture.json',
          role: 'raw evidence',
          rule: 'Raw capture evidence is never ' +
            'overwritten by interpretation or build ' +
            'instructions.',
          capture_id: capture.capture_id || null,
          schema_version: capture.schema_version || null,
          capture_status: capture.capture_status || null,
          sections: sections.length,
          elements: summary.elements,
          source_ids_preserved: elements.filter(
            function (el) { return !!el.source_id; })
            .length },
        blueprint: {
          file: 'blueprint.json',
          role: 'canonical interpretation',
          rule: 'One canonical Design Blueprint with ' +
            'stable element IDs; scanner, analyzer and ' +
            'prompt generator read this same ' +
            'interpretation, never separate ones.',
          sections: summary.sections,
          elements: summary.elements,
          stable_ids: summary.stable_ids,
          unique_stable_ids: summary.unique_stable_ids,
          duplicate_stable_ids:
            summary.duplicate_stable_ids,
          property_records: summary.property_records,
          by_evidence: summary.by_evidence,
          average_confidence:
            summary.average_confidence },
        build_spec: {
          file: 'build-spec.json',
          role: 'Elementor instructions',
          rule: 'Elementor build instructions are ' +
            'derived from the canonical blueprint only; ' +
            'a value Not Detected in the blueprint never ' +
            'becomes a build instruction.',
          sections: sections.length,
          build_targets: buildTargets,
          mapped_elements: mappedElements,
          gap_css_blocks: gapBlocks } },
      sections: sectionRecords,
      elements: elements,
      summary: summary };
  }

  /* Canonical blueprint from the existing capture
   * Blueprint. Scope: full (body sections), section
   * (first body section), header, footer. Default: body
   * sections when present, else header/footer captured. */
  function buildDesignBlueprint(blueprint, options) {
    options = options || {};
    blueprint = blueprint || {};
    var body = arr(blueprint.pages &&
      blueprint.pages[0] &&
      blueprint.pages[0].sections);
    var sections, keys;
    if (options.scope === 'header') {
      sections = blueprint.header
        ? [blueprint.header] : [];
      keys = ['header'];
    } else if (options.scope === 'footer') {
      sections = blueprint.footer
        ? [blueprint.footer] : [];
      keys = ['footer'];
    } else if (options.scope === 'section') {
      sections = body.slice(0, 1);
      keys = [0];
    } else if (body.length) {
      sections = body;
      keys = body.map(function (s, i) { return i; });
    } else {
      sections = [];
      keys = [];
      if (blueprint.header) {
        sections.push(blueprint.header);
        keys.push('header');
      }
      if (blueprint.footer) {
        sections.push(blueprint.footer);
        keys.push('footer');
      }
    }
    return buildFromSections(sections, {
      section_keys: keys,
      mapped_sections: options.mapped_sections,
      capture: { capture_id: blueprint.capture_id,
        schema_version: blueprint.schema_version,
        capture_status: blueprint.capture_status } });
  }

  function pct(v) {
    return v === null || v === undefined
      ? 'Not Detected' : Math.round(v * 100) + '%';
  }
  function propertySummaryText(summary) {
    return PROPERTY_KEYS.map(function (key) {
      var bp = summary.by_property[key];
      return key.replace('_', ' ') + ' ' + bp.applicable +
        ' applicable, average confidence ' +
        pct(bp.average_confidence) + ' (Measured ' +
        bp.measured + ', Source CSS ' + bp.source_css +
        ', Inferred ' + bp.inferred + ', Not Detected ' +
        bp.not_detected + ')';
    }).join('; ');
  }

  /* Three-layer summary stated in prompt and report.
   * Counts only; the full per-element records stay in
   * the canonical blueprint object. */
  function summaryLines(design, options) {
    options = options || {};
    if (!design || !design.summary) return [];
    var s = design.summary;
    var layers = design.layers || {};
    var cap = layers.capture || {};
    var bp = layers.blueprint || {};
    var spec = layers.build_spec || {};
    var targets = spec.build_targets || {};
    var lines = [];
    lines.push((options.heading_level || '##') +
      ' DESIGN BLUEPRINT (PF7-046, canonical source of ' +
      'truth; scanner, analyzer and prompt generator ' +
      'read this same interpretation)');
    lines.push('- Three layers: capture.json raw ' +
      'evidence (' + (cap.sections || 0) + ' section(s), ' +
      (cap.elements || 0) + ' element(s), ' +
      (cap.source_ids_preserved || 0) +
      ' source ID(s) preserved; raw evidence is never ' +
      'overwritten) > blueprint.json canonical ' +
      'interpretation (' + (bp.elements || 0) +
      ' element(s), ' + (bp.property_records || 0) +
      ' per-property confidence record(s)) > ' +
      'build-spec.json Elementor instructions (' +
      (spec.sections || 0) + ' section(s) to build' +
      (spec.mapped_elements === null ||
       spec.mapped_elements === undefined
        ? '' : ', ' + spec.mapped_elements +
          ' mapped element(s), ' +
          (spec.gap_css_blocks || 0) +
          ' gap CSS block(s)') +
      '). Build targets from the blueprint: ' +
      (targets.containers || 0) + ' container(s), ' +
      (targets.headings || 0) + ' heading(s), ' +
      (targets.paragraphs || 0) + ' paragraph(s), ' +
      (targets.buttons || 0) + ' button(s), ' +
      (targets.cards || 0) + ' card(s), ' +
      (targets.images || 0) + ' image(s), ' +
      (targets.links || 0) + ' link(s), ' +
      (targets.icons || 0) + ' icon(s).');
    var example = design.elements &&
      design.elements.length
      ? design.elements[0].stable_id : 'Not Detected';
    lines.push('- Stable element IDs: ' +
      s.unique_stable_ids + ' unique of ' + s.stable_ids +
      ' element(s), ' + s.duplicate_stable_ids +
      ' duplicate(s). Each ID is deterministic from ' +
      'section index + element path + element type ' +
      '(root example ' + example + '); the same capture ' +
      'input always gives the same IDs, so builder, ' +
      'diff and fix steps refer to the same element by ' +
      'the same ID across rounds.');
    lines.push('- Per-property confidence (confidence ' +
      'belongs to each property, not the whole section; ' +
      'average across ' + s.property_records +
      ' applicable record(s) is ' +
      pct(s.average_confidence) + '): ' +
      propertySummaryText(s) + '.');
    lines.push('- Evidence totals across key properties: ' +
      'Measured ' + s.by_evidence.Measured +
      ', Source CSS ' + s.by_evidence['Source CSS'] +
      ', Inferred ' + s.by_evidence.Inferred +
      ', Not Detected ' + s.by_evidence['Not Detected'] +
      '. Low-confidence record(s) under 70%: ' +
      s.low_confidence_records + '; Not Detected ' +
      'record(s): ' + s.not_detected_records +
      '. Verify Inferred and low-confidence values ' +
      'against the reference screenshot before building; ' +
      'Not Detected is never built as a measured value.');
    lines.push('- ' + DETERMINISTIC_STATEMENT);
    lines.push('');
    return lines;
  }

  /* Per-section prompt lines. mapped is the mapper record
   * for this section when available, used only for
   * build-spec counts. */
  function sectionLines(section, sectionKey, mapped) {
    if (!section || !section.root) return [];
    var design = buildFromSections([section], {
      section_keys: [sectionKey === undefined
        ? 0 : sectionKey],
      mapped_sections: mapped ? [mapped] : [] });
    return summaryLines(design);
  }

  /* Scan report lines for a capture Blueprint scope. */
  function reportLines(blueprint, scope) {
    var design = buildDesignBlueprint(blueprint,
      { scope: scope });
    return summaryLines(design);
  }

  var PixelForgeDesignBlueprint = {
    PROPERTY_KEYS: PROPERTY_KEYS,
    DETERMINISTIC_STATEMENT: DETERMINISTIC_STATEMENT,
    stableElementId: stableElementId,
    normalizeEvidence: normalizeEvidence,
    propertyRecords: propertyRecords,
    buildFromSections: buildFromSections,
    buildDesignBlueprint: buildDesignBlueprint,
    summaryLines: summaryLines,
    sectionLines: sectionLines,
    reportLines: reportLines };
  root.PixelForgeDesignBlueprint =
    PixelForgeDesignBlueprint;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeDesignBlueprint;
  }
})(typeof window !== 'undefined' ? window : globalThis);

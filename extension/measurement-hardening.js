/*
 * PixelForge measurement hardening (PF7-047, agent review
 * roadmap phase 0.0.42, owner order 2026-12-13).
 *
 * Layout intent, not just boxes: every captured element is
 * classified from its measured computed styles into a
 * layoutModel (flex, grid, block, absolute, inline, none)
 * with direction, alignment, gaps, grid tracks, order,
 * flex grow/shrink/basis, inset, transform and z-index, so
 * the Brain translates a layout model to Elementor
 * Container settings instead of guessing structure from
 * positions alone.
 *
 * Visual style pass: backgrounds (layer count, size,
 * position, repeat, blend, clip, origin), border per side,
 * outline, border-image, box/text shadow, filter,
 * backdrop-filter, clip-path, mask, opacity and blend mode
 * are summarised per element; anything native Elementor
 * cannot express is flagged for scoped Custom CSS at that
 * widget only, never the HTML widget.
 *
 * Pseudo-elements: ::before/::after presence, content and
 * classification from the capture pseudo scan, with
 * checked-absent kept distinct from not-inspected.
 *
 * Media: displayed box, intrinsic size, object-fit,
 * object-position, aspect-ratio and currentSrc (the srcset
 * candidate the browser actually chose) per image.
 *
 * Elementor widths: measurement targets 1920, 1440, 1024,
 * 768 and 390. The summary states which of those widths
 * were actually measured in this capture and which are
 * Not Detected, never extrapolated.
 *
 * Pure shaping over the capture Blueprint: no DOM, no
 * network, no clicks, no Date, no random. The capture is
 * read only and never mutated. Loaded before
 * prompt-generator.js and scan-report.js in popup and in
 * the pill prompt-stack injection. Also loadable in Node
 * for tests. No em dashes emitted.
 */
(function (root) {
  'use strict';

  var ELEMENTOR_WIDTHS = [1920, 1440, 1024, 768, 390];
  var WIDTH_DEVICES = { 1920: 'widescreen desktop',
    1440: 'desktop', 1024: 'tablet', 768: 'tablet/mobile ' +
    'boundary', 390: 'mobile' };

  function arr(v) { return Array.isArray(v) ? v : []; }
  function str(v) {
    return v === undefined || v === null ? '' : String(v);
  }
  function present(v) { return str(v).trim() !== ''; }
  function stylesOf(comp) {
    return (comp && comp.styles &&
      typeof comp.styles === 'object') ? comp.styles : {};
  }
  function isDefault(v, defaults) {
    var s = str(v).trim().toLowerCase();
    return !s || defaults.indexOf(s) !== -1;
  }

  /* Split a CSS list on top-level commas only, so gradient
   * and rgba() commas inside parentheses stay in one layer. */
  function splitCssList(value) {
    var out = [];
    var depth = 0;
    var cur = '';
    var s = str(value);
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === '(') depth++;
      if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        if (cur.trim()) out.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  /* Layout intent from measured computed styles. Position
   * absolute/fixed wins over display because the element
   * leaves flow; the display value is still recorded. */
  function layoutModelOf(comp) {
    var st = stylesOf(comp);
    var display = str(st.display).trim().toLowerCase();
    var position = str(st.position).trim().toLowerCase();
    if (!display && !position) {
      return { type: 'not-detected',
        evidence: 'Not Detected', display: '',
        position: '' };
    }
    var type;
    if (position === 'absolute' || position === 'fixed') {
      type = 'absolute';
    } else if (display === 'flex' ||
        display === 'inline-flex') type = 'flex';
    else if (display === 'grid' ||
        display === 'inline-grid') type = 'grid';
    else if (display === 'none') type = 'none';
    else if (display.indexOf('inline') === 0) type = 'inline';
    else type = 'block';
    var model = { type: type, evidence: 'Measured',
      display: display, position: position || 'static' };
    if (type === 'flex' || type === 'grid') {
      model.direction = str(st['flex-direction']);
      model.wrap = str(st['flex-wrap']);
      model.justify_content = str(st['justify-content']);
      model.align_items = str(st['align-items']);
      model.align_content = str(st['align-content']);
      model.row_gap = str(st['row-gap']);
      model.column_gap = str(st['column-gap']);
      model.gap = str(st.gap);
    }
    if (type === 'grid') {
      model.grid_template_columns =
        str(st['grid-template-columns']);
      model.grid_template_rows =
        str(st['grid-template-rows']);
      model.grid_template_areas =
        str(st['grid-template-areas']);
      model.grid_auto_flow = str(st['grid-auto-flow']);
      model.grid_auto_columns =
        str(st['grid-auto-columns']);
      model.grid_auto_rows = str(st['grid-auto-rows']);
      model.named_areas = present(model.grid_template_areas) &&
        model.grid_template_areas !== 'none';
    }
    model.order = str(st.order);
    model.flex_grow = str(st['flex-grow']);
    model.flex_shrink = str(st['flex-shrink']);
    model.flex_basis = str(st['flex-basis']);
    model.align_self = str(st['align-self']);
    if (type === 'absolute' || position === 'relative' ||
        position === 'sticky') {
      model.inset = { top: str(st.top),
        right: str(st.right), bottom: str(st.bottom),
        left: str(st.left) };
      model.transform = str(st.transform);
      model.transform_origin = str(st['transform-origin']);
      model.z_index = str(st['z-index']);
    }
    model.overflow_x = str(st['overflow-x']);
    model.overflow_y = str(st['overflow-y']);
    return model;
  }

  /* Visual style summary plus the flags where native
   * Elementor settings run out and scoped Custom CSS at
   * that widget Advanced is the honest route. */
  function visualStyleOf(comp) {
    var st = stylesOf(comp);
    var bgImage = str(st['background-image']);
    var layers = (!bgImage || bgImage === 'none') ? []
      : splitCssList(bgImage);
    var border = {};
    ['top', 'right', 'bottom', 'left'].forEach(
      function (side) {
        border[side] = {
          width: str(st['border-' + side + '-width']),
          style: str(st['border-' + side + '-style']),
          color: str(st['border-' + side + '-color']) };
      });
    var style = {
      background_layers: layers.length,
      background_image: bgImage,
      background_size: str(st['background-size']),
      background_position: str(st['background-position']),
      background_repeat: str(st['background-repeat']),
      background_blend_mode:
        str(st['background-blend-mode']),
      background_clip: str(st['background-clip']),
      background_origin: str(st['background-origin']),
      border: border,
      outline: { width: str(st['outline-width']),
        style: str(st['outline-style']),
        color: str(st['outline-color']),
        offset: str(st['outline-offset']) },
      border_image_source: str(st['border-image-source']),
      box_shadow: str(st['box-shadow']),
      text_shadow: str(st['text-shadow']),
      filter: str(st.filter),
      backdrop_filter: str(st['backdrop-filter']),
      clip_path: str(st['clip-path']),
      mask_image: str(st['mask-image']),
      opacity: str(st.opacity),
      mix_blend_mode: str(st['mix-blend-mode']),
      needs_css: [] };
    if (layers.length > 1) {
      style.needs_css.push('multiple backgrounds (' +
        layers.length + ' layers)');
    }
    if (!isDefault(style.filter, ['none'])) {
      style.needs_css.push('filter: ' + style.filter);
    }
    if (!isDefault(style.backdrop_filter, ['none'])) {
      style.needs_css.push('backdrop-filter: ' +
        style.backdrop_filter);
    }
    if (!isDefault(style.clip_path, ['none'])) {
      style.needs_css.push('clip-path: ' + style.clip_path);
    }
    if (!isDefault(style.mask_image, ['none'])) {
      style.needs_css.push('mask-image');
    }
    if (!isDefault(style.mix_blend_mode, ['normal'])) {
      style.needs_css.push('mix-blend-mode: ' +
        style.mix_blend_mode);
    }
    if (!isDefault(style.background_blend_mode,
        ['normal'])) {
      style.needs_css.push('background-blend-mode: ' +
        style.background_blend_mode);
    }
    if (!isDefault(style.border_image_source, ['none'])) {
      style.needs_css.push('border-image');
    }
    if (!isDefault(style.outline.style, ['none'])) {
      style.needs_css.push('outline: ' +
        style.outline.width + ' ' + style.outline.style +
        ' ' + style.outline.color);
    }
    style.evidence = Object.keys(st).length
      ? 'Measured' : 'Not Detected';
    return style;
  }

  function pseudoSummaryOf(comp) {
    var status = str(comp && comp.pseudo_status);
    var pseudo = (comp && comp.pseudo &&
      typeof comp.pseudo === 'object') ? comp.pseudo : {};
    var presentList = [];
    ['before', 'after'].forEach(function (which) {
      var entry = pseudo[which];
      if (!entry) return;
      presentList.push({ which: which,
        content: str(entry.content),
        classification: str(entry.classification),
        width: str(entry.styles && entry.styles.width),
        height: str(entry.styles && entry.styles.height),
        background_color: str(entry.background_color),
        background_image: str(entry.background_image) });
    });
    return { status: status || (presentList.length
        ? 'present' : 'not-inspected'),
      present: presentList,
      evidence: (status === 'present' ||
        status === 'checked-absent' || presentList.length)
        ? 'Measured' : 'Not Detected' };
  }

  function mediaSummaryOf(comp) {
    var st = stylesOf(comp);
    var media = (comp && comp.media &&
      typeof comp.media === 'object') ? comp.media : {};
    var bbox = (comp && comp.bbox) || {};
    var isImage = comp && (comp.type === 'image' ||
      comp.tag === 'img' || media.current_src ||
      media.src);
    if (!isImage) return null;
    return {
      displayed_width_px: typeof bbox.width === 'number'
        ? Math.round(bbox.width * 100) / 100 : null,
      displayed_height_px: typeof bbox.height === 'number'
        ? Math.round(bbox.height * 100) / 100 : null,
      intrinsic_width_px: media.intrinsic &&
        typeof media.intrinsic.width === 'number'
        ? media.intrinsic.width : null,
      intrinsic_height_px: media.intrinsic &&
        typeof media.intrinsic.height === 'number'
        ? media.intrinsic.height : null,
      object_fit: str(st['object-fit'] ||
        media.object_fit),
      object_position: str(st['object-position'] ||
        media.object_position),
      aspect_ratio: str(st['aspect-ratio']),
      current_src: str(media.current_src),
      src: str(media.src),
      alt: str(media.alt || (comp && comp.alt)),
      evidence: (media.current_src || st['object-fit'])
        ? 'Measured' : 'Not Detected' };
  }

  function walk(comp, out) {
    if (!comp || typeof comp !== 'object') return;
    out.push(comp);
    arr(comp.children).forEach(function (child) {
      walk(child, out);
    });
  }

  function sectionsOf(blueprint, scope) {
    if (!blueprint) return [];
    if (scope === 'header') {
      return blueprint.header ? [blueprint.header] : [];
    }
    if (scope === 'footer') {
      return blueprint.footer ? [blueprint.footer] : [];
    }
    var page = arr(blueprint.pages)[0] || {};
    var sections = arr(page.sections);
    if (scope === 'section') return sections.slice(0, 1);
    return sections;
  }

  /* Widths actually measured: responsive tested widths
   * wherever the capture recorded them, plus the base
   * capture viewport width. Nothing is extrapolated. */
  function measuredWidthsOf(blueprint) {
    var found = {};
    function add(w) {
      var n = typeof w === 'number' ? w : parseInt(w, 10);
      if (isFinite(n) && n > 0) found[n] = true;
    }
    var page = blueprint && arr(blueprint.pages)[0];
    [blueprint, page,
     blueprint && blueprint.responsive_capture,
     page && page.responsive_capture,
     blueprint && blueprint.responsive,
     page && page.responsive].forEach(function (rec) {
      if (!rec || typeof rec !== 'object') return;
      arr(rec.tested_widths).forEach(add);
      arr(rec.completed_widths).forEach(add);
      if (rec.components_by_width) {
        Object.keys(rec.components_by_width).forEach(add);
      }
      if (rec.capture_environment &&
          rec.capture_environment.viewport) {
        add(rec.capture_environment.viewport.width);
      }
      if (rec.viewport) add(rec.viewport.width);
    });
    return Object.keys(found).map(Number)
      .sort(function (a, b) { return b - a; });
  }

  function analyzeSections(sections, blueprint) {
    var summary = { elements: 0,
      layout: { flex: 0, grid: 0, block: 0, absolute: 0,
        inline: 0, none: 0, 'not-detected': 0 },
      named_area_grids: 0,
      pseudo_present: 0, pseudo_checked_absent: 0,
      pseudo_not_inspected: 0,
      visual_css_elements: 0, visual_css_flags: {},
      multi_background: 0,
      images: 0, images_current_src: 0,
      images_object_fit: 0,
      elementor_widths: ELEMENTOR_WIDTHS.slice(),
      measured_widths: measuredWidthsOf(blueprint),
      elementor_widths_measured: [],
      elementor_widths_not_detected: [] };
    arr(sections).forEach(function (section) {
      var comps = [];
      walk(section && section.root, comps);
      comps.forEach(function (comp) {
        summary.elements++;
        var model = layoutModelOf(comp);
        summary.layout[model.type] =
          (summary.layout[model.type] || 0) + 1;
        if (model.named_areas) summary.named_area_grids++;
        var pseudo = pseudoSummaryOf(comp);
        if (pseudo.present.length) {
          summary.pseudo_present += pseudo.present.length;
        } else if (pseudo.status === 'checked-absent') {
          summary.pseudo_checked_absent++;
        } else summary.pseudo_not_inspected++;
        var visual = visualStyleOf(comp);
        if (visual.background_layers > 1) {
          summary.multi_background++;
        }
        if (visual.needs_css.length) {
          summary.visual_css_elements++;
          visual.needs_css.forEach(function (flag) {
            var key = flag.split(':')[0].split(' (')[0];
            summary.visual_css_flags[key] =
              (summary.visual_css_flags[key] || 0) + 1;
          });
        }
        var media = mediaSummaryOf(comp);
        if (media) {
          summary.images++;
          if (media.current_src) {
            summary.images_current_src++;
          }
          if (media.object_fit) summary.images_object_fit++;
        }
      });
    });
    ELEMENTOR_WIDTHS.forEach(function (w) {
      if (summary.measured_widths.indexOf(w) !== -1) {
        summary.elementor_widths_measured.push(w);
      } else {
        summary.elementor_widths_not_detected.push(w);
      }
    });
    return summary;
  }

  function summaryLines(summary) {
    var s = summary;
    var flags = Object.keys(s.visual_css_flags).sort()
      .map(function (k) {
        return k + ' x' + s.visual_css_flags[k];
      }).join(', ');
    var lines = [];
    lines.push('**MEASUREMENT HARDENING (PF7-047, ' +
      'layout intent, visual style, pseudo, media, ' +
      'Elementor widths):**');
    lines.push('- Layout model per element (measured ' +
      'computed display/position, never guessed from ' +
      'boxes): flex ' + s.layout.flex + ', grid ' +
      s.layout.grid + ', block ' + s.layout.block +
      ', absolute/fixed ' + s.layout.absolute +
      ', inline ' + s.layout.inline + ', display none ' +
      s.layout.none + ', Not Detected ' +
      s.layout['not-detected'] + ' of ' + s.elements +
      ' element(s). Flex/grid direction, justify, align, ' +
      'row/column gap, grid tracks and auto-flow, order, ' +
      'flex grow/shrink/basis and absolute inset, ' +
      'transform and z-index are in the per-element ' +
      'records; translate the layout model to Elementor ' +
      'Container settings, do not rebuild spacing from ' +
      'box positions alone.');
    if (s.named_area_grids) {
      lines.push('- Named-area grid(s): ' +
        s.named_area_grids + '. Elementor Grid cannot ' +
        'express named areas natively; that container ' +
        'gets scoped Custom CSS in Advanced, never the ' +
        'HTML widget.');
    }
    lines.push('- Pseudo-elements (::before/::after ' +
      'content, size, background, classification): ' +
      s.pseudo_present + ' present, ' +
      s.pseudo_checked_absent + ' element(s) checked ' +
      'absent (Measured absence), ' +
      s.pseudo_not_inspected + ' not inspected (Not ' +
      'Detected, never assumed absent). Present pseudo ' +
      'layers are rebuilt with Icon, Divider or scoped ' +
      'Custom CSS, never ignored.');
    lines.push('- Visual style pass (background layers ' +
      'with size/position/repeat/blend/clip/origin, ' +
      'border per side, outline, border-image, ' +
      'box/text shadow, filter, backdrop-filter, ' +
      'clip-path, mask, opacity, blend mode): ' +
      s.multi_background + ' multi-background ' +
      'element(s), ' + s.visual_css_elements +
      ' element(s) need scoped Custom CSS at that ' +
      'widget Advanced where native settings stop' +
      (flags ? ' (' + flags + ')' : '') + '.');
    lines.push('- Media: ' + s.images + ' image(s), ' +
      s.images_current_src + ' with measured currentSrc ' +
      '(the srcset candidate the browser chose at this ' +
      'width), ' + s.images_object_fit + ' with measured ' +
      'object-fit. Displayed box, intrinsic size, ' +
      'object-position and aspect-ratio are per image; ' +
      'the image displays inside the measured box only.');
    lines.push('- Elementor measurement widths ' +
      ELEMENTOR_WIDTHS.join(', ') + ' (' +
      ELEMENTOR_WIDTHS.map(function (w) {
        return w + ' ' + WIDTH_DEVICES[w];
      }).join(', ') + '): measured in this capture ' +
      (s.elementor_widths_measured.length
        ? s.elementor_widths_measured.join(', ')
        : 'none of them') + '; Not Detected ' +
      (s.elementor_widths_not_detected.length
        ? s.elementor_widths_not_detected.join(', ')
        : 'none') + '. All measured widths in capture: ' +
      (s.measured_widths.length
        ? s.measured_widths.join(', ') : 'Not Detected') +
      '. Unmeasured widths are never extrapolated; ' +
      'responsive values come only from measured widths.');
    lines.push('');
    return lines;
  }

  function sectionLines(section) {
    if (!section || !section.root) return [];
    return summaryLines(analyzeSections([section], null));
  }

  function reportLines(blueprint, scope) {
    return summaryLines(analyzeSections(
      sectionsOf(blueprint, scope), blueprint));
  }

  var PixelForgeMeasurement = {
    ELEMENTOR_WIDTHS: ELEMENTOR_WIDTHS,
    splitCssList: splitCssList,
    layoutModelOf: layoutModelOf,
    visualStyleOf: visualStyleOf,
    pseudoSummaryOf: pseudoSummaryOf,
    mediaSummaryOf: mediaSummaryOf,
    measuredWidthsOf: measuredWidthsOf,
    analyzeSections: analyzeSections,
    summaryLines: summaryLines,
    sectionLines: sectionLines,
    reportLines: reportLines };
  root.PixelForgeMeasurement = PixelForgeMeasurement;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeMeasurement;
  }
})(typeof window !== 'undefined' ? window : globalThis);

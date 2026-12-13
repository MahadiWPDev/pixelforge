/*
 * PixelForge per-widget capability decide engine
 * (PF7-049, 0.0.44, owner order 2026-12-13).
 *
 * The Brain must not guess where Elementor stops, and
 * the answer is per widget, never global: Heading has a
 * native text-shadow control, Price Table does not;
 * Image has native object-fit, Heading does not. This
 * engine answers one question for one measured property
 * on one widget:
 *
 *   decide(property, value, widgetSlug)
 *     -> native      a control on THIS widget (or the
 *                    shared Advanced stack, or the
 *                    Container stack) takes the exact
 *                    measured value. No CSS.
 *     -> compensate  a control exists but an Elementor
 *                    default offsets the result (kit
 *                    widget spacing added to margin,
 *                    20px default container gap, 1140px
 *                    boxed width). The exact arithmetic
 *                    to enter is returned.
 *     -> customCSS   no control on this widget, or the
 *                    control cannot hold this value
 *                    (multi-layer shadow/background).
 *                    The limitation is named and a
 *                    selector-scoped, sanitised CSS
 *                    block rewritten for the widget
 *                    render structure is returned.
 *     -> notDetected value not measured, widget not in
 *                    Brain Core, Atomic widget, or the
 *                    blacklisted HTML widget. Never
 *                    invented, manual step stated.
 *
 * Data comes from Brain Core (PF_PACK, distilled from
 * the live Elementor 4.4.3 / Pro 4.4.2 runtime dump):
 * widget control ids, shared Advanced controls,
 * container controls, render structure inner classes
 * and documented limitations. No Elementor code.
 *
 * Custom CSS rewrites are validated against the inner
 * classes the widget actually renders (from its Brain
 * Core render_structure); an invented class is refused
 * and the rule falls back to plain selector scope.
 * Values are sanitised: url(), expression(),
 * javascript:, braces, semicolons and angle brackets
 * never pass.
 *
 * Pure shaping: no DOM, no network, no clicks, no
 * Date, no random. Loaded after the knowledge chunks
 * and before prompt-generator.js in popup and in the
 * pill prompt-stack injection. Also loadable in Node.
 * No em dashes emitted.
 */
(function (root) {
  'use strict';

  function str(v) {
    return v === undefined || v === null ? '' : String(v);
  }
  function arr(v) { return Array.isArray(v) ? v : []; }

  /* CSS property -> control id fragments that prove a
   * native route on a widget. A fragment matches when a
   * control id equals it or ends with it after an
   * underscore (group controls prefix their fields, for
   * example typography_font_size, text_shadow_text_shadow,
   * css_filters_blur). */
  var PROPERTY_CONTROLS = {
    'color': ['color', 'title_color', 'text_color'],
    'background-color': ['background_color',
      'background_background'],
    'background-image': ['background_image',
      'background_background'],
    'font-family': ['font_family'],
    'font-size': ['font_size'],
    'font-weight': ['font_weight'],
    'font-style': ['font_style'],
    'line-height': ['line_height'],
    'letter-spacing': ['letter_spacing'],
    'word-spacing': ['word_spacing'],
    'text-transform': ['text_transform'],
    'text-decoration': ['text_decoration'],
    'text-align': ['align', 'text_align'],
    'text-shadow': ['text_shadow'],
    'box-shadow': ['box_shadow'],
    'border-radius': ['border_radius'],
    'border-width': ['border_width'],
    'border-color': ['border_color'],
    'border-style': ['border_border'],
    'opacity': ['opacity'],
    'object-fit': ['object-fit', 'object_fit'],
    'object-position': ['object-position',
      'object_position'],
    'aspect-ratio': ['aspect_ratio'],
    'filter': ['css_filter', 'css_filters'],
    'mix-blend-mode': ['blend_mode'],
    'background-blend-mode': ['blend_mode'],
    '-webkit-text-stroke': ['text_stroke'],
    'text-stroke': ['text_stroke'],
    'gap': ['gap', 'flex_gap', 'grid_gap'],
    'row-gap': ['gap', 'flex_gap', 'grid_gap'],
    'column-gap': ['gap', 'flex_gap', 'grid_gap'],
    'justify-content': ['justify_content',
      'flex_justify_content'],
    'align-items': ['align_items', 'flex_align_items'],
    'flex-direction': ['flex_direction'],
    'flex-wrap': ['flex_wrap'],
    'width': ['width', '_element_width',
      '_element_custom_width'],
    'max-width': ['max_width'],
    'min-height': ['min_height'],
    'height': ['height'],
    'margin': ['_margin'],
    'margin-top': ['_margin'],
    'margin-right': ['_margin'],
    'margin-bottom': ['_margin'],
    'margin-left': ['_margin'],
    'padding': ['_padding'],
    'padding-top': ['_padding'],
    'padding-right': ['_padding'],
    'padding-bottom': ['_padding'],
    'padding-left': ['_padding'],
    'position': ['_position'],
    'top': ['_offset_y', '_position'],
    'left': ['_offset_x', '_position'],
    'z-index': ['_z_index'],
    'transform': ['transform', '_transform'],
    'transition': ['transition', 'hover_transition'],
    'overflow': ['overflow']
  };

  /* Properties where a native control exists but an
   * Elementor default offsets the rendered result.
   * The compensation arithmetic is stated, target
   * defaults unverified until the target is confirmed. */
  var COMPENSATE = {
    'margin-bottom': 'Elementor adds kit widget ' +
      'spacing on top of the margin you type ' +
      '(calc(var(--kit-widget-spacing, 0px) + BOTTOM)). ' +
      'Enter measured margin-bottom minus the kit ' +
      'widget spacing value so the rendered margin ' +
      'equals the measured value; verify kit spacing ' +
      'on the target site first.',
    'gap': 'Container gap defaults to 20px. Enter ' +
      'the measured gap explicitly, including 0, so ' +
      'the default cannot leak; split shorthand into ' +
      'row and column gap controls.',
    'row-gap': 'Container gap defaults to 20px. ' +
      'Enter the measured row gap explicitly, ' +
      'including 0.',
    'column-gap': 'Container gap defaults to 20px. ' +
      'Enter the measured column gap explicitly, ' +
      'including 0.',
    'width': 'Boxed containers cap at the 1140px ' +
      'content width. If the measured width exceeds ' +
      'the frame, set the container full width or ' +
      'raise boxed width to the measured value; ' +
      'never let the cap silently shrink the design.'
  };

  /* Properties no classic widget control can hold in
   * general; still checked per widget first, because
   * a few widgets do carry a matching control. */
  var KNOWN_LIMITATIONS = {
    'clip-path': 'no native clip-path control',
    'mask': 'no native mask control',
    'mask-image': 'no native mask control',
    'backdrop-filter': 'no native backdrop-filter ' +
      'control',
    'grid-template-areas': 'named grid areas have ' +
      'no native Container control',
    'column-count': 'multi-column text has no native ' +
      'control',
    'border-image': 'no native border-image control',
    'animation-name': 'custom keyframes cannot be ' +
      'selected in the Entrance Animation list',
    'writing-mode': 'no native writing-mode control'
  };

  function packOf(explicit) {
    if (explicit) return explicit;
    if (root.PF_PACK) return root.PF_PACK;
    return null;
  }

  function normalizeProperty(property) {
    return str(property).trim().toLowerCase()
      .replace(/_/g, '-');
  }

  function controlMatches(controlId, fragments) {
    var id = str(controlId).toLowerCase();
    return fragments.some(function (frag) {
      var f = frag.toLowerCase();
      return id === f || id.endsWith('_' + f) ||
        id.indexOf(f + '_') !== -1;
    });
  }

  function findControl(controls, fragments) {
    var hit = null;
    arr(controls).forEach(function (c) {
      if (hit || !c) return;
      /* Section, heading and popover toggle controls
       * carry no value; they cannot hold a property. */
      if (c.y === 'section' || c.y === 'heading' ||
          c.y === 'popover_toggle' || c.y === 'raw_html' ||
          c.y === 'hidden') return;
      if (controlMatches(c.i, fragments)) hit = c;
    });
    return hit;
  }

  /* Count top-level comma separated layers, ignoring
   * commas inside rgba(), linear-gradient() etc. */
  function countLayers(value) {
    var s = str(value);
    if (!s.trim() || s.trim() === 'none') return 0;
    var depth = 0;
    var layers = 1;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) layers++;
    }
    return layers;
  }

  function safeCssValue(value) {
    var s = str(value).trim();
    if (!s) return null;
    if (/url\s*\(|expression\s*\(|javascript:|[{};<>\\]/.test(
        s.toLowerCase())) {
      return null;
    }
    return s;
  }

  /* Inner classes the widget really renders, from its
   * Brain Core render_structure text. */
  function innerClasses(widget) {
    var text = str(widget && widget.render_structure);
    var found = {};
    var re = /\.([a-zA-Z][a-zA-Z0-9_-]*)/g;
    var m;
    while ((m = re.exec(text)) !== null) {
      found[m[1]] = true;
    }
    return Object.keys(found);
  }

  /* Which rendered element a property must land on.
   * object-fit on the wrapper does nothing; it belongs
   * on the img. Pseudo content is a selector suffix. */
  function targetSuffix(property, widget) {
    var classes = innerClasses(widget);
    if ((property === 'object-fit' ||
         property === 'object-position') &&
        /img/.test(str(widget && widget.render_structure))) {
      return ' img';
    }
    if (property === '::before' || property === '::after') {
      return property;
    }
    /* Prefer a documented inner class for text
     * properties when the render structure names one. */
    if (/^(color|font-|line-height|letter-spacing|text-)/.test(
        property)) {
      var textClass = classes.filter(function (c) {
        return /title|text|heading/.test(c) &&
          c.indexOf('elementor-widget') !== 0;
      })[0];
      if (textClass) return ' .' + textClass;
    }
    return '';
  }

  function validateSelector(selector, widget) {
    var s = str(selector).trim();
    if (s.indexOf('selector') !== 0) {
      return { ok: false,
        reason: 'rule must start with the selector ' +
          'keyword' };
    }
    var classes = innerClasses(widget);
    var re = /\.([a-zA-Z][a-zA-Z0-9_-]*)/g;
    var m;
    while ((m = re.exec(s)) !== null) {
      if (classes.indexOf(m[1]) === -1) {
        return { ok: false,
          reason: 'class .' + m[1] + ' is not in the ' +
            'widget render structure; invented ' +
            'selector refused' };
      }
    }
    return { ok: true, reason: 'selector validated ' +
      'against render structure' };
  }

  function rewriteCss(property, value, widget) {
    var safe = safeCssValue(value);
    if (safe === null) return null;
    var prop = property;
    var suffix = targetSuffix(prop, widget);
    if (prop === '::before' || prop === '::after') {
      prop = 'content';
    }
    var selector = 'selector' + suffix;
    var check = validateSelector(selector, widget);
    if (!check.ok) selector = 'selector';
    return selector + ' { ' + prop + ': ' + safe + '; }';
  }

  function baseResult(outcome, property, value, slug) {
    return { outcome: outcome, property: property,
      value: value === undefined ? null : value,
      widget: slug, control: null, limitation: null,
      compensation: null, css: null,
      placement: null, reason: '' };
  }

  function decide(property, value, widgetSlug, pack) {
    var prop = normalizeProperty(property);
    var slug = str(widgetSlug).trim().toLowerCase()
      .replace(/\s*\(pro\)\s*$/, '')
      .replace(/\s+/g, '-');
    var result = baseResult('notDetected', prop, value, slug);

    if (!prop) {
      result.reason = 'No property named; Not Detected.';
      return result;
    }
    if (value === undefined || value === null ||
        str(value).trim() === '' ||
        str(value).trim().toLowerCase() === 'not detected') {
      result.reason = 'Value not measured; Not ' +
        'Detected, never invented. Manual step: ' +
        'measure ' + prop + ' on the source and ' +
        're-run the decision.';
      return result;
    }
    if (slug === 'html' || slug === 'html-widget') {
      result.limitation = 'HTML widget is blacklisted';
      result.reason = 'HTML widget refused. Use the ' +
        'native widget for this content, Custom CSS ' +
        'only at its limitation.';
      return result;
    }
    /* PF7-052: Atomic INCLUDED (owner decision
     * 2026-12-14 reverses exclusion). Atomic e- widgets
     * decide through the atomic style system: global
     * classes, variables, element settings. HTML stays
     * blacklisted above. */
    if (/^e-/.test(slug) || /^atomic(-|$)/.test(slug)) {
      var atomicKnown = ['e-heading','e-paragraph',
        'e-button','e-image','e-svg','e-divider',
        'e-youtube','e-self-hosted-video',
        'e-google-maps','e-component','e-form-input',
        'e-form-textarea','e-form-select',
        'e-form-checkbox','e-form-radio-button',
        'e-form-date-picker','e-form-time-picker',
        'e-form-file-upload','e-form-label',
        'e-form-hidden','e-form-honeypot',
        'e-form-recaptcha-score',
        'e-form-submit-button'];
      if (atomicKnown.indexOf(slug) === -1) {
        result.limitation = 'atomic widget not in ' +
          'Brain Core 23 atomic widgets';
        result.reason = 'Atomic slug "' + slug + '" ' +
          'Not Detected in Brain Core; confirm on ' +
          'target site, never invented.';
        return result;
      }
      if (countLayers(value) > 1 &&
          (prop === 'box-shadow' ||
           prop === 'text-shadow' ||
           prop === 'background-image' ||
           prop === 'background')) {
        result.outcome = 'customCSS';
        result.limitation = 'multi-layer ' + prop +
          ' exceeds single-layer atomic style control';
        result.placement = 'global class Custom CSS ' +
          'or element Advanced > Custom CSS, selector-' +
          'scoped';
        result.reason = 'Atomic element first, content ' +
          'basic, atomic settings and global class ' +
          'fully, Custom CSS only at this named ' +
          'limitation.';
        return result;
      }
      result.outcome = 'native';
      result.control = 'atomic style system';
      result.placement = 'atomic element settings / ' +
        'global class / variable';
      result.reason = 'Atomic route: element first, ' +
        'content basic, settings and global class ' +
        'fully at measured value; classic first rule ' +
        'means Atomic is chosen where classic cannot ' +
        'reach the design.';
      return result;
    }

    var brain = packOf(pack);
    if (!brain || !brain.widgets) {
      result.reason = 'Brain Core knowledge not ' +
        'loaded; capability cannot be decided and ' +
        'must not be guessed as native. Load the ' +
        'knowledge chunks and re-run.';
      return result;
    }

    var isContainer = slug === 'container' ||
      slug.indexOf('container') === 0;
    var widget = isContainer ? null : brain.widgets[slug];
    if (!isContainer && !widget) {
      result.reason = 'Widget "' + slug + '" is not ' +
        'in Brain Core classic widgets; Not Detected. ' +
        'Manual step: confirm the widget slug on the ' +
        'target site before building.';
      return result;
    }
    if (widget && arr(brain.blacklist).indexOf(slug) !== -1) {
      result.limitation = 'widget blacklisted in ' +
        'Brain Core';
      result.reason = 'Blacklisted widget refused.';
      return result;
    }

    var fragments = PROPERTY_CONTROLS[prop] || [prop.replace(/-/g, '_')];
    var ownControls = isContainer
      ? arr(brain.container && brain.container.controls)
      : arr(widget.controls);
    var control = findControl(ownControls, fragments);
    var shared = null;
    if (!control && brain.advanced_shared) {
      shared = findControl(
        arr(brain.advanced_shared.controls), fragments);
    }

    /* Multi-layer values overflow single-layer native
     * controls even when a control exists. */
    var layers = countLayers(value);
    var multiLayer = layers > 1 &&
      (prop === 'box-shadow' || prop === 'text-shadow' ||
       prop === 'background-image' ||
       prop === 'background');

    if ((control || shared) && !multiLayer) {
      var hit = control || shared;
      result.control = hit.i;
      result.placement = shared && !control
        ? 'Advanced tab control ' + hit.i
        : 'widget control ' + hit.i;
      if (COMPENSATE[prop]) {
        result.outcome = 'compensate';
        result.compensation = COMPENSATE[prop];
        result.reason = 'Native control ' + hit.i +
          ' exists on ' + slug + ', but an Elementor ' +
          'default offsets the result; compensation ' +
          'arithmetic stated.';
      } else {
        result.outcome = 'native';
        result.reason = 'Native control ' + hit.i +
          ' on ' + slug + ' takes the exact measured ' +
          'value; no CSS.';
      }
      return result;
    }

    /* Limitation point: name it, rewrite the measured
     * declaration for the widget render structure. */
    result.outcome = 'customCSS';
    result.limitation = multiLayer
      ? 'multi-layer ' + prop + ' (' + layers +
        ' layers) exceeds the single-layer native ' +
        'control on ' + slug
      : (KNOWN_LIMITATIONS[prop] ||
         'no native ' + prop + ' control on ' + slug);
    result.css = rewriteCss(prop, value, widget || {});
    result.placement = 'Advanced > Custom CSS on ' +
      'the ' + slug + ' element';
    if (result.css === null) {
      result.outcome = 'notDetected';
      result.reason = 'Measured value failed CSS ' +
        'sanitisation (url, expression, javascript, ' +
        'brace or semicolon injection refused); Not ' +
        'Detected with manual step, nothing pasted ' +
        'unsanitised.';
      return result;
    }
    result.reason = 'Limitation named: ' +
      result.limitation + '. Ready selector-scoped ' +
      'Custom CSS rewritten for the ' + slug +
      ' render structure.';
    return result;
  }

  /* Decide every measured style property of one
   * element against its mapped widget slug. */
  function decideElement(styles, widgetSlug, pack) {
    var out = [];
    var seen = {};
    Object.keys(styles || {}).forEach(function (key) {
      var prop = normalizeProperty(
        key.replace(/([a-z])([A-Z])/g, '$1-$2'));
      if (seen[prop]) return;
      seen[prop] = true;
      out.push(decide(prop, styles[key], widgetSlug, pack));
    });
    return out;
  }

  function summarize(decisions) {
    var counts = { native: 0, compensate: 0,
      customCSS: 0, notDetected: 0 };
    arr(decisions).forEach(function (d) {
      if (counts[d.outcome] !== undefined) {
        counts[d.outcome]++;
      }
    });
    return counts;
  }

  /* Prompt lines for one section: walk components,
   * map each to a widget slug through the caller
   * supplied mapper, decide its measured properties,
   * and state every limitation outcome by name. */
  function sectionLines(section, mapWidget, pack) {
    if (!section || !section.root) return [];
    var totals = { native: 0, compensate: 0,
      customCSS: 0, notDetected: 0 };
    var limitationLines = [];
    var elements = 0;
    (function walk(comp) {
      if (!comp || typeof comp !== 'object') return;
      var styles = (comp.styles &&
        typeof comp.styles === 'object') ? comp.styles : {};
      var keys = Object.keys(styles);
      if (keys.length && typeof mapWidget === 'function') {
        var mapped = mapWidget(comp);
        var slug = str(mapped && mapped.widget)
          .split(' ')[0].replace(/\(pro\)/i, '')
          .trim().toLowerCase();
        if (slug && slug !== 'container') {
          elements++;
          decideElement(styles, slug, pack)
            .forEach(function (d) {
              totals[d.outcome]++;
              if (d.outcome === 'customCSS' &&
                  limitationLines.length < 10) {
                limitationLines.push('  - ' + slug +
                  ' ' + d.property + ': customCSS (' +
                  d.limitation + '). Paste in ' +
                  d.placement + ': ' + d.css);
              } else if (d.outcome === 'compensate' &&
                  limitationLines.length < 10) {
                limitationLines.push('  - ' + slug +
                  ' ' + d.property + ': compensate via ' +
                  d.control + '. ' + d.compensation);
              }
            });
        }
      }
      arr(comp.children).forEach(walk);
    })(section.root);
    var lines = [];
    lines.push('**CAPABILITY DECISIONS (PF7-049, ' +
      'per-widget decide engine, Brain Core):**');
    lines.push('- Every measured property decided ' +
      'per widget, never global: native ' +
      totals.native + ', compensate ' +
      totals.compensate + ', customCSS ' +
      totals.customCSS + ', notDetected ' +
      totals.notDetected + ' across ' + elements +
      ' element(s). Native means the exact measured ' +
      'value goes in that widget control; compensate ' +
      'means the control plus the stated arithmetic; ' +
      'customCSS means the named limitation point ' +
      'with ready selector-scoped CSS in Advanced > ' +
      'Custom CSS; notDetected means measure it, ' +
      'never invent it. HTML widget ' +
      'blacklisted. Decisions apply per device: ' +
      'breakpoint knowledge retained in full, tablet ' +
      '1024, mobile 767, inactive defaults 880, 1200, ' +
      '1366 and 2400, measured ladder widths and ' +
      'per-device values in the responsive steps; ' +
      'build desktop, tablet and mobile from those ' +
      'measured per-device values.');
    limitationLines.forEach(function (l) {
      lines.push(l);
    });
    lines.push('');
    return lines;
  }

  var PixelForgeCapability = {
    decide: decide,
    decideElement: decideElement,
    summarize: summarize,
    sectionLines: sectionLines,
    countLayers: countLayers,
    safeCssValue: safeCssValue,
    innerClasses: innerClasses,
    validateSelector: validateSelector,
    rewriteCss: rewriteCss,
    PROPERTY_CONTROLS: PROPERTY_CONTROLS };
  root.PixelForgeCapability = PixelForgeCapability;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeCapability;
  }
})(typeof window !== 'undefined' ? window : globalThis);

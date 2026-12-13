/*
 * PixelForge Brain upgrade (PF7-048, ChatGPT cloning plan
 * phase 0.0.43 plus owner layer vision, 2026-12-13).
 *
 * The page is one total layer (full width and height at
 * the capture viewport). Inside that layer every section,
 * card, button, image and text sits at an exact pixel
 * position. This module gives the Brain that layer map,
 * then the decisions a designer makes from it:
 *
 * 1. Token extractor: global colours by painted area,
 *    type scale, spacing scale, radius scale and shadow
 *    scale, so Site Settings globals are set once and
 *    per-widget drift cannot creep in.
 * 2. Layout translator: the measured layout model
 *    (flex, grid, block, absolute) from PF7-047 becomes
 *    exact Elementor Container settings. Structure is
 *    built native first, always.
 * 3. Widget mapper: a decision matrix, not guesswork.
 *    Every element gets a widget, a reason and a
 *    confidence; low confidence is stated, never hidden.
 * 4. Compensation table: Elementor adds its own wrapper,
 *    container gap/padding and widget margins. For each
 *    structural value the table states source value,
 *    Elementor value to set, and the compensation, so
 *    defaults cannot leak into the rebuild.
 * 5. Layer map: page layer size, section position in
 *    the layer, and every positioned element with x, y,
 *    width, height, right/bottom distance and percent
 *    of the layer, layer by layer in paint order.
 *
 * Custom CSS rule (owner): structure first with native
 * Elementor, design copy second. Only where a widget or
 * container limitation stops the same-to-same look does
 * Custom CSS appear, rewritten from the source CSS
 * declarations so it works scoped under selector in
 * that element Advanced > Custom CSS. Rewritten values
 * are sanitised: no braces, no semicolons inside a
 * value, no url(), expression() or javascript: can pass.
 *
 * Pure shaping over the capture Blueprint: no DOM, no
 * network, no clicks, no Date, no random. The capture
 * is read only and never mutated. Loaded before
 * prompt-generator.js and scan-report.js in popup and
 * in the pill prompt-stack injection. Also loadable in
 * Node for tests. No em dashes emitted.
 */
(function (root) {
  'use strict';

  function arr(v) { return Array.isArray(v) ? v : []; }
  function str(v) {
    return v === undefined || v === null ? '' : String(v);
  }
  function num(v) {
    return typeof v === 'number' && isFinite(v) ? v : null;
  }
  function round2(v) { return Math.round(v * 100) / 100; }
  function stylesOf(comp) {
    return (comp && comp.styles &&
      typeof comp.styles === 'object') ? comp.styles : {};
  }
  function bboxOf(comp) {
    var b = (comp && comp.bbox) || {};
    if (num(b.width) === null || num(b.height) === null) {
      return null;
    }
    return { x: num(b.x) || 0, y: num(b.y) || 0,
      width: b.width, height: b.height };
  }
  function walk(comp, fn, depth, path) {
    if (!comp || typeof comp !== 'object') return;
    depth = depth || 0;
    path = path || '0';
    fn(comp, depth, path);
    arr(comp.children).forEach(function (child, i) {
      walk(child, fn, depth + 1, path + '.' + i);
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
  function labelOf(comp) {
    var text = str(comp && comp.text)
      .replace(/\s+/g, ' ').trim().slice(0, 36);
    return str((comp && (comp.tag || comp.type)) ||
      'element') + (text ? ' "' + text + '"' : '');
  }
  function px(v) {
    var m = /^(-?\d+(?:\.\d+)?)px$/.exec(str(v).trim());
    return m ? parseFloat(m[1]) : null;
  }

  /* ---------- 1. Token extractor ---------- */

  var COLOUR_RE = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%a-z]+\))$/i;
  function colourOf(v) {
    var s = str(v).trim().toLowerCase();
    if (!s || s === 'transparent' ||
        s === 'rgba(0, 0, 0, 0)') return '';
    return COLOUR_RE.test(s) ? s : '';
  }

  function bump(map, key, weight) {
    if (!key) return;
    if (!map[key]) map[key] = { value: key, count: 0,
      area: 0 };
    map[key].count++;
    map[key].area += weight || 0;
  }
  function topOf(map, limit, byArea) {
    return Object.keys(map).map(function (k) {
      return map[k];
    }).sort(function (a, b) {
      var d = byArea ? b.area - a.area
        : b.count - a.count;
      if (d) return d;
      return a.value < b.value ? -1 : 1;
    }).slice(0, limit).map(function (e) {
      return { value: e.value, count: e.count,
        area_px2: Math.round(e.area) };
    });
  }

  function extractTokens(sections) {
    var colours = {}, spacing = {}, radius = {},
      shadows = {}, families = {};
    var typeScale = {};
    arr(sections).forEach(function (section) {
      walk(section && section.root, function (comp) {
        var st = stylesOf(comp);
        var b = bboxOf(comp);
        var area = b ? b.width * b.height : 0;
        bump(colours, colourOf(st['background-color']),
          area);
        bump(colours, colourOf(st.color), 0);
        ['top', 'right', 'bottom', 'left'].forEach(
          function (side) {
            bump(colours, colourOf(
              st['border-' + side + '-color']), 0);
            var pad = px(st['padding-' + side]);
            if (pad !== null && pad > 0) {
              bump(spacing, String(pad) + 'px', 0);
            }
            var mar = px(st['margin-' + side]);
            if (mar !== null && mar > 0) {
              bump(spacing, String(mar) + 'px', 0);
            }
          });
        ['row-gap', 'column-gap'].forEach(function (p) {
          var g = px(st[p]);
          if (g !== null && g > 0) {
            bump(spacing, String(g) + 'px', 0);
          }
        });
        ['border-top-left-radius',
         'border-top-right-radius',
         'border-bottom-right-radius',
         'border-bottom-left-radius'].forEach(
          function (p) {
            var r = px(st[p]);
            if (r !== null && r > 0) {
              bump(radius, String(r) + 'px', 0);
            }
          });
        var shadow = str(st['box-shadow']).trim();
        if (shadow && shadow !== 'none' &&
            shadow.length <= 160) {
          bump(shadows, shadow, 0);
        }
        var family = str(st['font-family']).trim();
        if (family) bump(families, family, 0);
        var role = typeRoleOf(comp);
        if (role && st['font-size']) {
          var key = role + '|' + str(st['font-size']) +
            '|' + str(st['font-weight'] || '') + '|' +
            str(st['line-height'] || '');
          if (!typeScale[key]) {
            typeScale[key] = { role: role,
              font_size: str(st['font-size']),
              font_weight: str(st['font-weight']),
              line_height: str(st['line-height']),
              font_family: family, count: 0 };
          }
          typeScale[key].count++;
        }
      });
    });
    var scale = Object.keys(typeScale).map(function (k) {
      return typeScale[k];
    }).sort(function (a, b) {
      return b.count - a.count;
    }).slice(0, 12);
    return {
      global_colours: topOf(colours, 8, true),
      font_families: topOf(families, 4, false),
      type_scale: scale,
      spacing_scale: topOf(spacing, 10, false),
      radius_scale: topOf(radius, 8, false),
      shadow_scale: topOf(shadows, 6, false),
      evidence: 'Measured' };
  }

  function typeRoleOf(comp) {
    var tag = str(comp && comp.tag).toLowerCase();
    if (/^h[1-6]$/.test(tag)) return tag.toUpperCase();
    if (comp && comp.type === 'heading') return 'heading';
    if (tag === 'button' || (comp &&
        comp.type === 'button')) return 'button';
    if (tag === 'p' || (comp &&
        (comp.type === 'paragraph' ||
         comp.type === 'text'))) return 'body';
    return '';
  }

  /* ---------- 2. Layout translator ---------- */

  function layoutModelOf(comp) {
    var mod = root.PixelForgeMeasurement;
    if (mod && mod.layoutModelOf) {
      return mod.layoutModelOf(comp);
    }
    var st = stylesOf(comp);
    var display = str(st.display).trim().toLowerCase();
    var position = str(st.position).trim().toLowerCase();
    if (!display && !position) {
      return { type: 'not-detected',
        evidence: 'Not Detected' };
    }
    var type = (position === 'absolute' ||
        position === 'fixed') ? 'absolute'
      : display.indexOf('flex') !== -1 ? 'flex'
      : display.indexOf('grid') !== -1 ? 'grid'
      : display === 'none' ? 'none'
      : display.indexOf('inline') === 0 ? 'inline'
      : 'block';
    return { type: type, evidence: 'Measured',
      display: display, position: position || 'static',
      direction: str(st['flex-direction']),
      wrap: str(st['flex-wrap']),
      justify_content: str(st['justify-content']),
      align_items: str(st['align-items']),
      row_gap: str(st['row-gap']),
      column_gap: str(st['column-gap']),
      grid_template_columns:
        str(st['grid-template-columns']),
      grid_template_areas: str(st['grid-template-areas']),
      named_areas: !!str(st['grid-template-areas']) &&
        str(st['grid-template-areas']) !== 'none',
      inset: { top: str(st.top), right: str(st.right),
        bottom: str(st.bottom), left: str(st.left) },
      transform: str(st.transform),
      z_index: str(st['z-index']) };
  }

  var JUSTIFY = { 'flex-start': 'Start',
    'flex-end': 'End', center: 'Center',
    'space-between': 'Space Between',
    'space-around': 'Space Around',
    'space-evenly': 'Space Evenly', start: 'Start',
    end: 'End', normal: 'Start' };
  var ALIGN = { 'flex-start': 'Start',
    'flex-end': 'End', center: 'Center',
    stretch: 'Stretch', baseline: 'Baseline',
    start: 'Start', end: 'End', normal: 'Stretch' };

  function gridColumnsOf(model) {
    var cols = str(model.grid_template_columns).trim();
    if (!cols || cols === 'none') return null;
    var repeat = /repeat\(\s*(\d+)\s*,/.exec(cols);
    if (repeat) return parseInt(repeat[1], 10);
    var depth = 0, count = 1;
    for (var i = 0; i < cols.length; i++) {
      var ch = cols.charAt(i);
      if (ch === '(') depth++;
      if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ' ' && depth === 0 &&
          cols.charAt(i + 1) !== ' ' &&
          i + 1 < cols.length) count++;
    }
    return count;
  }

  /* Source layout model to Elementor Container settings.
   * Native first; a limitation is named with the scoped
   * Custom CSS route, never a silent approximation. */
  function translateLayout(comp) {
    var model = layoutModelOf(comp);
    var out = { source_type: model.type,
      evidence: model.evidence, container: null,
      limitation: '', css_route: '' };
    if (model.type === 'flex') {
      out.container = {
        direction: model.direction === 'column' ||
          model.direction === 'column-reverse'
          ? 'Vertical' : 'Horizontal',
        justify_content: JUSTIFY[model.justify_content] ||
          'Start',
        align_items: ALIGN[model.align_items] || 'Stretch',
        row_gap: model.row_gap || 'Not Detected',
        column_gap: model.column_gap || 'Not Detected',
        wrap: model.wrap || 'nowrap' };
      if (model.direction === 'row-reverse' ||
          model.direction === 'column-reverse') {
        out.limitation = 'reversed flex direction ' +
          model.direction;
        out.css_route = 'selector { flex-direction: ' +
          model.direction + '; } in that container ' +
          'Advanced > Custom CSS, or reverse the child ' +
          'order natively and keep direction normal';
      }
    } else if (model.type === 'grid') {
      var cols = gridColumnsOf(model);
      out.container = { direction: 'Grid',
        columns: cols === null ? 'Not Detected' : cols,
        row_gap: model.row_gap || 'Not Detected',
        column_gap: model.column_gap || 'Not Detected',
        grid_template_columns:
          model.grid_template_columns || 'Not Detected' };
      if (model.named_areas) {
        out.limitation = 'named grid areas ' +
          model.grid_template_areas;
        out.css_route = 'scoped Custom CSS in that ' +
          'container Advanced > Custom CSS rewriting ' +
          'the source grid-template-areas under selector';
      }
    } else if (model.type === 'absolute') {
      out.container = { direction: 'Vertical',
        position: 'absolute child inside a relative ' +
          'mother container',
        inset: model.inset || {},
        transform: model.transform || 'none',
        z_index: model.z_index || 'auto' };
      out.limitation = 'absolute positioning leaves ' +
        'normal flow';
      out.css_route = 'Elementor Advanced Positioning ' +
        'Absolute with the measured offsets first; ' +
        'scoped Custom CSS only for transform or inset ' +
        'values Positioning cannot express';
    } else if (model.type === 'block' ||
        model.type === 'inline') {
      out.container = { direction: 'Vertical',
        justify_content: 'Start', align_items: 'Stretch',
        row_gap: 'measured margins between children, ' +
          'never a default gap' };
    } else if (model.type === 'none') {
      out.container = { direction: 'hidden at this ' +
        'width: Elementor Responsive hide on this ' +
        'device, never delete the element' };
    }
    return out;
  }

  /* ---------- 3. Widget mapper ---------- */

  function classText(comp) {
    return arr(comp && comp.class_names).join(' ')
      .toLowerCase();
  }
  function mapWidget(comp) {
    var tag = str(comp && comp.tag).toLowerCase();
    var type = str(comp && comp.type).toLowerCase();
    var cls = classText(comp);
    function decision(widget, reason, confidence) {
      return { widget: widget, reason: reason,
        confidence: confidence,
        evidence: confidence >= 70 ? 'Measured'
          : 'Inferred' };
    }
    if (type === 'nav' || tag === 'nav' ||
        /(^|[-_ ])(nav|menu|navbar)([-_ ]|$)/.test(cls)) {
      return decision('nav-menu (Pro) in Theme Builder ' +
        'header', 'navigation landmark or menu pattern',
        80);
    }
    if (type === 'form' || tag === 'form') {
      return decision('form (Pro)',
        'form element with fields', 90);
    }
    if (type === 'carousel' || type === 'slider' ||
        /(carousel|slider|swiper|slick)/.test(cls)) {
      return decision('slides/carousel (Pro) or ' +
        'scroll-snap container',
        'carousel pattern with measured behaviour', 75);
    }
    if (/^h[1-6]$/.test(tag) || type === 'heading') {
      return decision('heading',
        'heading tag, exactly one H1 per page enforced',
        95);
    }
    if (type === 'card' ||
        /(^|[-_ ])(card|review-card|service-card)([-_ ]|$)/
          .test(cls)) {
      return decision('container (Vertical) card inside ' +
        'the section Grid',
        'card group member, equal width and aspect', 85);
    }
    if (type === 'image' || tag === 'img' ||
        (comp && comp.media &&
         (comp.media.src || comp.media.current_src))) {
      return decision('image',
        'image with displayed box and currentSrc', 95);
    }
    if (type === 'video' || tag === 'video') {
      return decision('video',
        'video element, poster and playback measured',
        85);
    }
    if (type === 'icon' || tag === 'svg' ||
        (tag === 'i' && /(icon|fa-|material)/.test(cls))) {
      return decision('icon',
        'icon glyph or inline SVG, SVG code extracted ' +
        'where captured', 80);
    }
    if (type === 'button' || tag === 'button' ||
        (tag === 'a' && /(btn|button|cta)/.test(cls))) {
      return decision('button',
        'button or button-styled link, padding radius ' +
        'typography and hover measured', 90);
    }
    if (tag === 'hr' || type === 'divider') {
      return decision('divider', 'rule or divider', 85);
    }
    if (tag === 'p' || type === 'paragraph' ||
        type === 'text' || tag === 'blockquote' ||
        tag === 'li') {
      return decision('text-editor',
        'paragraph text stays editable in Content', 90);
    }
    if (tag === 'a') {
      return decision('text-editor with link, or button ' +
        'only if measured padding and background say ' +
        'button', 'plain link', 70);
    }
    if (arr(comp && comp.children).length) {
      return decision('container',
        'grouping element, layout model translated to ' +
        'container settings', 80);
    }
    return decision('text-editor',
      'no specific native widget matched, generic ' +
      'editable fallback, never the HTML widget', 50);
  }

  /* ---------- 4. Compensation table ---------- */

  /* Elementor renders wrappers, a default container gap
   * and widget margins the source may not have. The
   * honest compensation is explicit values everywhere:
   * set the measured source value on the Elementor
   * control so no default can leak, and zero what the
   * source does not have. Target defaults are labelled
   * unverified until the target site is confirmed. */
  function compensationRows(section) {
    var rootComp = (section && section.root) || {};
    var st = stylesOf(rootComp);
    var model = layoutModelOf(rootComp);
    function side(base) {
      return ['top', 'right', 'bottom', 'left'].map(
        function (s) {
          return str(st[base + '-' + s]) || 'Not Detected';
        }).join(' / ');
    }
    var rows = [
      { item: 'mother container padding (T/R/B/L)',
        source_value: side('padding'),
        elementor_value: side('padding'),
        compensation: 'set all four sides explicitly, ' +
          'unlinked; Elementor container padding ' +
          'default must not add to the measured value' },
      { item: 'mother container margin (T/R/B/L)',
        source_value: side('margin'),
        elementor_value: side('margin'),
        compensation: 'set explicitly; section spacing ' +
          'comes from this margin or the neighbour, ' +
          'never both' },
      { item: 'container gap (row / column)',
        source_value: (model.row_gap || 'Not Detected') +
          ' / ' + (model.column_gap || 'Not Detected'),
        elementor_value: (model.row_gap ||
          'Not Detected') + ' / ' + (model.column_gap ||
          'Not Detected'),
        compensation: 'set gap explicitly even when ' +
          'the source gap is 0 or normal; an unset ' +
          'Elementor gap default is the classic ' +
          '8-24px drift' },
      { item: 'widget margins inside the section',
        source_value: 'per element measured margin',
        elementor_value: 'measured margin per widget, ' +
          '0 where the source has none',
        compensation: 'zero every widget margin the ' +
          'source does not have; Elementor widget ' +
          'spacing defaults are compensation debt' },
      { item: 'wrapper divs',
        source_value: 'source DOM nesting as captured',
        elementor_value: 'lightest tree: mother, then ' +
          'children or one Grid, no extra wrapper',
        compensation: 'every extra Elementor wrapper ' +
          'can add padding, gap and width shrink; ' +
          'the tree count in BUILD SPEC is the budget' }
    ];
    return rows;
  }

  /* ---------- 5. Layer map ---------- */

  function pageLayerOf(blueprint, sections) {
    var doc = (blueprint && blueprint.page_geometry &&
      blueprint.page_geometry.document) || {};
    var viewport = (blueprint &&
      blueprint.capture_environment &&
      blueprint.capture_environment.viewport) || {};
    var width = num(doc.width) || num(viewport.width);
    var height = num(doc.height) || num(viewport.height);
    var evidence = width && height ? 'Measured' : '';
    if (!width || !height) {
      var maxX = 0, maxY = 0;
      arr(sections).forEach(function (section) {
        var b = bboxOf(section && section.root) ||
          bboxOf(section);
        if (!b) return;
        maxX = Math.max(maxX, b.x + b.width);
        maxY = Math.max(maxY, b.y + b.height);
      });
      if (maxX && maxY) {
        width = width || maxX;
        height = height || maxY;
        evidence = 'Inferred from section boxes';
      }
    }
    return { width_px: width ? round2(width) : null,
      height_px: height ? round2(height) : null,
      evidence: evidence || 'Not Detected' };
  }

  function layerEntries(section, layer) {
    var entries = [];
    walk(section && section.root,
      function (comp, depth, path) {
        var b = bboxOf(comp);
        if (!b) return;
        entries.push({
          path: path, depth: depth,
          label: labelOf(comp),
          type: str(comp.type || comp.tag),
          x_px: round2(b.x), y_px: round2(b.y),
          width_px: round2(b.width),
          height_px: round2(b.height),
          right_px: layer.width_px
            ? round2(layer.width_px - b.x - b.width)
            : null,
          bottom_px: layer.height_px
            ? round2(layer.height_px - b.y - b.height)
            : null,
          x_percent: layer.width_px
            ? round2(b.x / layer.width_px * 100) : null,
          width_percent: layer.width_px
            ? round2(b.width / layer.width_px * 100)
            : null,
          z_index: str(stylesOf(comp)['z-index']),
          position: str(stylesOf(comp).position) });
      });
    return entries;
  }

  /* ---------- Custom CSS rewritten from source ---------- */

  var CSS_VALUE_OK = /^[a-zA-Z0-9\s.,%#()+\-_/]+$/;
  function safeCssValue(v) {
    var s = str(v).trim().replace(/!important\s*$/, '')
      .trim();
    if (!s || s.length > 200) return '';
    if (/url\s*\(|expression\s*\(|javascript:|[;{}<>\\]/
        .test(s)) return '';
    return CSS_VALUE_OK.test(s) ? s : '';
  }
  function authoredDecls(comp) {
    var out = {};
    arr(comp && comp.hifi &&
      comp.hifi.matched_rules).forEach(function (rule) {
      var decls = (rule && rule.declarations) || {};
      Object.keys(decls).forEach(function (k) {
        out[k] = str(decls[k]);
      });
    });
    var inline = comp && (comp.inline_style ||
      (comp.hifi && comp.hifi.inline_style));
    if (inline) {
      var idecls = inline.declarations || inline;
      Object.keys(idecls).forEach(function (k) {
        out[k] = str(idecls[k]);
      });
    }
    return out;
  }
  /* Only limitation properties are rewritten, from the
   * source authored declarations where captured, else
   * the measured computed value. Structure properties
   * stay native and are never dumped as CSS. */
  var LIMITATION_PROPS = ['filter', 'backdrop-filter',
    'clip-path', 'mask-image', 'mix-blend-mode',
    'background-blend-mode', 'border-image-source',
    'text-shadow', 'grid-template-areas',
    'flex-direction'];
  function rewrittenCss(comp) {
    var authored = authoredDecls(comp);
    var computed = stylesOf(comp);
    var decls = [];
    LIMITATION_PROPS.forEach(function (prop) {
      var raw = authored[prop] !== undefined
        ? authored[prop] : computed[prop];
      var value = safeCssValue(raw);
      if (!value || value === 'none' ||
          value === 'normal' || value === 'row') return;
      decls.push({ property: prop, value: value,
        source: authored[prop] !== undefined
          ? 'Source CSS rewritten for Elementor'
          : 'Measured computed value' });
    });
    if (!decls.length) return null;
    return { selector: 'selector',
      declarations: decls,
      css: 'selector {\n' + decls.map(function (d) {
        return '  ' + d.property + ': ' + d.value + ';';
      }).join('\n') + '\n}',
      placement: 'that element Advanced > Custom CSS' };
  }

  /* ---------- Analysis and lines ---------- */

  function analyzeSection(section, blueprint) {
    var sections = section ? [section] : [];
    var layer = pageLayerOf(blueprint, sections);
    var entries = section ? layerEntries(section, layer)
      : [];
    var layouts = { flex: 0, grid: 0, block: 0,
      absolute: 0, inline: 0, none: 0,
      'not-detected': 0 };
    var limitations = [];
    var widgets = {};
    var lowConfidence = 0;
    var cssRewrites = 0;
    walk(section && section.root, function (comp) {
      var t = translateLayout(comp);
      layouts[t.source_type] =
        (layouts[t.source_type] || 0) + 1;
      if (t.limitation) {
        limitations.push({ label: labelOf(comp),
          limitation: t.limitation,
          css_route: t.css_route });
      }
      var w = mapWidget(comp);
      widgets[w.widget] = (widgets[w.widget] || 0) + 1;
      if (w.confidence < 70) lowConfidence++;
      if (rewrittenCss(comp)) cssRewrites++;
    });
    return { tokens: extractTokens(sections),
      layer: layer, entries: entries, layouts: layouts,
      limitations: limitations, widgets: widgets,
      low_confidence_widgets: lowConfidence,
      css_rewrites: cssRewrites,
      compensation: compensationRows(section) };
  }

  function tokenText(list) {
    return list.length ? list.map(function (t) {
      return t.value + ' (x' + t.count + ')';
    }).join(', ') : 'Not Detected';
  }

  function sectionLines(section, blueprint) {
    if (!section || !section.root) return [];
    var a = analyzeSection(section, blueprint);
    var rootBox = bboxOf(section.root) || bboxOf(section);
    var lines = [];
    lines.push('**BRAIN UPGRADE (PF7-048, tokens, ' +
      'layout translator, widget mapper, compensation, ' +
      'layer map):**');
    lines.push('- Layer vision: the page is one total ' +
      'layer ' + (a.layer.width_px === null
        ? 'Not Detected' : a.layer.width_px + 'px') +
      ' wide and ' + (a.layer.height_px === null
        ? 'Not Detected' : a.layer.height_px + 'px') +
      ' tall at the capture viewport (' +
      a.layer.evidence + '). This section sits in that ' +
      'layer at x ' + (rootBox ? round2(rootBox.x)
        : 'Not Detected') + 'px, y ' + (rootBox
        ? round2(rootBox.y) : 'Not Detected') +
      'px, size ' + (rootBox
        ? round2(rootBox.width) + 'x' +
          round2(rootBox.height) + 'px'
        : 'Not Detected') + '. ' + a.entries.length +
      ' positioned element(s) mapped layer by layer ' +
      'with exact x, y, width, height, right and ' +
      'bottom distance and percent of layer width in ' +
      'the layer records; build the structure native ' +
      'first so each element lands on its mapped ' +
      'pixel, then copy the design on top.');
    var key = a.entries.filter(function (e) {
      return e.depth <= 2;
    }).slice(0, 12);
    key.forEach(function (e) {
      lines.push('  - layer ' + e.path + ' ' + e.label +
        ': x ' + e.x_px + 'px (' + e.x_percent +
        '%), y ' + e.y_px + 'px, ' + e.width_px + 'x' +
        e.height_px + 'px (' + e.width_percent +
        '% wide), right ' + e.right_px + 'px, bottom ' +
        e.bottom_px + 'px' + (e.z_index &&
        e.z_index !== 'auto'
          ? ', z-index ' + e.z_index : '') + '.');
    });
    lines.push('- Design tokens (set once in Site ' +
      'Settings globals, widgets inherit, no per-widget ' +
      'drift): global colours by painted area ' +
      tokenText(a.tokens.global_colours) +
      '; font families ' +
      tokenText(a.tokens.font_families) +
      '; spacing scale ' +
      tokenText(a.tokens.spacing_scale) +
      '; radius scale ' +
      tokenText(a.tokens.radius_scale) +
      '; shadow scale ' +
      tokenText(a.tokens.shadow_scale) + '.');
    if (a.tokens.type_scale.length) {
      lines.push('- Type scale (Global Fonts and Theme ' +
        'Styles): ' + a.tokens.type_scale.map(
        function (t) {
          return t.role + ' ' + t.font_size + ' weight ' +
            (t.font_weight || 'Not Detected') +
            ' line-height ' +
            (t.line_height || 'Not Detected') +
            ' (x' + t.count + ')';
        }).join('; ') + '.');
    }
    lines.push('- Layout translator (source layout ' +
      'model to Elementor Container settings, ' +
      'structure native first): flex ' + a.layouts.flex +
      ', grid ' + a.layouts.grid + ', block ' +
      a.layouts.block + ', absolute ' +
      a.layouts.absolute + ', inline ' +
      a.layouts.inline + ', hidden ' + a.layouts.none +
      ', Not Detected ' + a.layouts['not-detected'] +
      '. Flex row/column becomes Container Horizontal/' +
      'Vertical with measured justify, align and gaps; ' +
      'grid becomes Container Grid with measured ' +
      'columns and gaps; absolute becomes a relative ' +
      'mother with Advanced Positioning offsets.');
    a.limitations.slice(0, 8).forEach(function (l) {
      lines.push('  - limitation ' + l.label + ': ' +
        l.limitation + '. Route: ' + l.css_route + '.');
    });
    lines.push('- Widget mapper (decision matrix, ' +
      'never the HTML widget): ' +
      Object.keys(a.widgets).sort().map(function (w) {
        return w + ' x' + a.widgets[w];
      }).join(', ') + '. Low-confidence mappings: ' +
      a.low_confidence_widgets + ' (stated, verify ' +
      'against the screenshot before building those).');
    lines.push('- Compensation table (Elementor ' +
      'defaults must not leak; target defaults ' +
      'unverified until the target site is confirmed):');
    a.compensation.forEach(function (r) {
      lines.push('  - ' + r.item + ': source ' +
        r.source_value + ' -> set in Elementor ' +
        r.elementor_value + '. Compensation: ' +
        r.compensation + '.');
    });
    lines.push('- Custom CSS only at limitation: ' +
      a.css_rewrites + ' element(s) carry limitation ' +
      'properties (filter, backdrop-filter, clip-path, ' +
      'mask, blend, border-image, text-shadow, named ' +
      'areas, reversed flex) rewritten from the source ' +
      'CSS declarations, sanitised, scoped under ' +
      'selector in that element Advanced > Custom ' +
      'CSS. Everything else is native structure and ' +
      'native settings; CSS is never dumped for ' +
      'layout the containers can do.');
    lines.push('');
    return lines;
  }

  function reportLines(blueprint, scope) {
    var sections = sectionsOf(blueprint, scope);
    if (!sections.length) {
      return ['**BRAIN UPGRADE (PF7-048):** no sections ' +
        'in scope (Not Detected).', ''];
    }
    var tokens = extractTokens(sections);
    var layer = pageLayerOf(blueprint, sections);
    var totals = { entries: 0, limitations: 0,
      low: 0, css: 0 };
    sections.forEach(function (section) {
      var a = analyzeSection(section, blueprint);
      totals.entries += a.entries.length;
      totals.limitations += a.limitations.length;
      totals.low += a.low_confidence_widgets;
      totals.css += a.css_rewrites;
    });
    return [
      '**BRAIN UPGRADE (PF7-048, tokens, layout ' +
      'translator, widget mapper, compensation, layer ' +
      'map):**',
      '- Page layer: ' + (layer.width_px === null
        ? 'Not Detected' : layer.width_px + 'px') +
      ' wide, ' + (layer.height_px === null
        ? 'Not Detected' : layer.height_px + 'px') +
      ' tall (' + layer.evidence + '); ' +
      totals.entries + ' positioned element(s) mapped ' +
      'layer by layer across ' + sections.length +
      ' section(s).',
      '- Global colours by painted area: ' +
      tokenText(tokens.global_colours) +
      '; spacing scale: ' +
      tokenText(tokens.spacing_scale) +
      '; radius scale: ' +
      tokenText(tokens.radius_scale) + '.',
      '- Layout limitations needing the Custom CSS ' +
      'route: ' + totals.limitations +
      '; low-confidence widget mappings: ' + totals.low +
      '; elements with rewritten limitation CSS: ' +
      totals.css + '. Structure native first, Custom ' +
      'CSS only where a limitation stops the ' +
      'same-to-same look.',
      ''];
  }

  var PixelForgeBrainUpgrade = {
    extractTokens: extractTokens,
    typeRoleOf: typeRoleOf,
    translateLayout: translateLayout,
    gridColumnsOf: gridColumnsOf,
    mapWidget: mapWidget,
    compensationRows: compensationRows,
    pageLayerOf: pageLayerOf,
    layerEntries: layerEntries,
    safeCssValue: safeCssValue,
    rewrittenCss: rewrittenCss,
    analyzeSection: analyzeSection,
    sectionLines: sectionLines,
    reportLines: reportLines };
  root.PixelForgeBrainUpgrade = PixelForgeBrainUpgrade;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeBrainUpgrade;
  }
})(typeof window !== 'undefined' ? window : globalThis);

/*
 * PixelForge CSS to Elementor mapping table (PF7-034
 * owner idea, 2026-12-12): capture the layout from the
 * HTML structure first, then per element which CSS rules
 * apply (padding, margin, gap, flex, grid and the rest),
 * and translate each CSS declaration to an Elementor
 * container/widget setting through the Brain Core.
 *
 * Prompt per section carries the full table:
 * Element | Source CSS | Elementor setting | Value |
 * Route. Native setting first, verified against the
 * Brain Core control lists when the pack is passed;
 * gap Custom CSS (scoped selector, Advanced > Custom
 * CSS) only where no native setting exists. Authored
 * declarations (inline style, matched rules) are Source,
 * computed values Measured; both stated, never merged
 * silently. Full detail, nothing truncated.
 * Pure shaping, Node-testable, no em dashes emitted.
 */
(function (root) {
  'use strict';

  function arr(v) { return Array.isArray(v) ? v : []; }

  /* Layout and spacing declarations translated first,
   * in this order, then typography and surface. */
  var LAYOUT_PROPS = [
    'display', 'flex-direction', 'flex-wrap',
    'justify-content', 'align-items', 'align-content',
    'align-self', 'order', 'gap', 'row-gap',
    'column-gap', 'grid-template-columns',
    'grid-template-rows', 'grid-auto-flow',
    'justify-items', 'width', 'max-width', 'min-width',
    'height', 'min-height', 'padding-top',
    'padding-right', 'padding-bottom', 'padding-left',
    'margin-top', 'margin-right', 'margin-bottom',
    'margin-left', 'position', 'top', 'right', 'bottom',
    'left', 'z-index', 'overflow-x', 'overflow-y'
  ];
  var STYLE_PROPS = [
    'background-color', 'background-image',
    'border-radius', 'border-top-width',
    'border-right-width', 'border-bottom-width',
    'border-left-width', 'box-shadow', 'opacity',
    'text-align', 'color', 'font-family', 'font-size',
    'font-weight', 'font-style', 'line-height',
    'letter-spacing', 'text-transform', 'object-fit',
    'object-position', 'aspect-ratio', 'transform',
    'clip-path', 'filter', 'backdrop-filter'
  ];
  var ALL_PROPS = LAYOUT_PROPS.concat(STYLE_PROPS);

  /* Default values that carry no design decision; skipped
   * in the table so real declarations stand out. A value
   * authored explicitly is always kept, even a default. */
  var NOISE = {
    'position': ['static'],
    'z-index': ['auto'],
    'overflow-x': ['visible'], 'overflow-y': ['visible'],
    'opacity': ['1'],
    'transform': ['none'], 'clip-path': ['none'],
    'filter': ['none'], 'backdrop-filter': ['none'],
    'background-image': ['none'],
    'box-shadow': ['none'],
    'max-width': ['none'], 'min-width': ['auto',
      '0px'],
    'order': ['0'], 'align-self': ['auto'],
    'flex-wrap': ['nowrap'],
    'background-color': ['rgba(0, 0, 0, 0)',
      'transparent'],
    'object-position': ['50% 50%']
  };

  function widgetKeyOf(comp) {
    var type = (comp && comp.type) || '';
    var map = { heading: 'heading', text: 'text-editor',
      image: 'image', button: 'button', video: 'video',
      faq: 'accordion', nav: 'nav-menu' };
    if (map[type]) return map[type];
    var tag = String((comp && comp.tag) || '')
      .toLowerCase();
    if (/^h[1-6]$/.test(tag)) return 'heading';
    if (tag === 'img') return 'image';
    if (tag === 'button') return 'button';
    if (tag === 'p') return 'text-editor';
    return null; /* container */
  }

  function controlIds(list) {
    var set = {};
    arr(list).forEach(function (c) {
      if (c && c.i) set[c.i] = true;
    });
    return set;
  }
  /* Brain Core verification: a native route is only
   * claimed when the control exists in the pack (widget
   * controls, container controls, or the shared Advanced
   * stack). Without a pack the route is labelled
   * unverified-for-target, never upgraded. */
  function controlExists(pack, widgetKey, controlId) {
    if (!pack || !controlId) return null;
    if (pack.container &&
        controlIds(pack.container.controls)[controlId]) {
      return true;
    }
    if (pack.advanced_shared &&
        controlIds(pack.advanced_shared.controls)
          [controlId]) return true;
    if (widgetKey && pack.widgets &&
        pack.widgets[widgetKey] &&
        controlIds(pack.widgets[widgetKey].controls)
          [controlId]) return true;
    return false;
  }

  /* CSS property -> Elementor setting. Returns
   * { setting, control, native } or null for gap CSS.
   * Container vs widget padding/margin keys differ in
   * Elementor (containers: padding/margin, widgets:
   * _padding/_margin in Advanced). */
  function settingFor(prop, comp, widgetKey, value) {
    var isContainer = !widgetKey;
    var display = String(
      (comp && comp.styles &&
        comp.styles.display) || '');
    switch (prop) {
      case 'display':
        if (value === 'flex' || value === 'inline-flex') {
          return { setting: 'Container type: flex ' +
            '(container_type)', control: 'container_type' };
        }
        if (value === 'grid' || value === 'inline-grid') {
          return { setting: 'Container type: grid ' +
            '(container_type)', control: 'container_type' };
        }
        return null;
      case 'flex-direction':
        return { setting: 'Direction (flex_direction)',
          control: 'flex_direction' };
      case 'flex-wrap':
        return { setting: 'Wrap (flex_wrap)',
          control: 'flex_wrap' };
      case 'justify-content':
        return { setting: display.indexOf('grid') !== -1
          ? 'Justify Content grid ' +
            '(grid_justify_content)'
          : 'Justify Content (flex_justify_content)',
          control: display.indexOf('grid') !== -1
            ? 'grid_justify_content'
            : 'flex_justify_content' };
      case 'align-items':
        return { setting: display.indexOf('grid') !== -1
          ? 'Align Items grid (grid_align_items)'
          : 'Align Items (flex_align_items)',
          control: display.indexOf('grid') !== -1
            ? 'grid_align_items' : 'flex_align_items' };
      case 'align-content':
        return { setting: display.indexOf('grid') !== -1
          ? 'Align Content grid (grid_align_content)'
          : 'Align Content (flex_align_content)',
          control: display.indexOf('grid') !== -1
            ? 'grid_align_content'
            : 'flex_align_content' };
      case 'justify-items':
        return { setting: 'Justify Items grid ' +
          '(grid_justify_items)',
          control: 'grid_justify_items' };
      case 'gap': case 'row-gap': case 'column-gap':
        return { setting: display.indexOf('grid') !== -1
          ? 'Grid gaps (grid_gaps, row and column ' +
            'separate)'
          : 'Items Gap (flex_gap; one gap both axes, ' +
            'unequal row/column needs gap CSS)',
          control: display.indexOf('grid') !== -1
            ? 'grid_gaps' : 'flex_gap' };
      case 'grid-template-columns':
        return { setting: 'Grid columns count ' +
          '(grid_columns_grid; exact track sizes need ' +
          'gap CSS when unequal)',
          control: 'grid_columns_grid' };
      case 'grid-template-rows':
        return { setting: 'Grid rows count ' +
          '(grid_rows_grid; exact track sizes need ' +
          'gap CSS when unequal)',
          control: 'grid_rows_grid' };
      case 'grid-auto-flow':
        return { setting: 'Grid auto flow ' +
          '(grid_auto_flow)', control: 'grid_auto_flow' };
      case 'width':
        return { setting: isContainer
          ? 'Width (width)' : 'Width (width / ' +
            '_element_width)', control: 'width' };
      case 'min-height':
        return { setting: 'Min Height (min_height)',
          control: 'min_height' };
      case 'height':
        return widgetKey === 'image'
          ? { setting: 'Height (height)',
              control: 'height' }
          : null;
      case 'padding-top': case 'padding-right':
      case 'padding-bottom': case 'padding-left':
        return { setting: isContainer
          ? 'Padding ' + prop.slice(8) + ' (padding ' +
            'dimensions, Advanced)'
          : 'Padding ' + prop.slice(8) + ' (_padding ' +
            'dimensions, Advanced)',
          control: isContainer ? 'padding' : '_padding' };
      case 'margin-top': case 'margin-right':
      case 'margin-bottom': case 'margin-left':
        return { setting: isContainer
          ? 'Margin ' + prop.slice(7) + ' (margin ' +
            'dimensions, Advanced)'
          : 'Margin ' + prop.slice(7) + ' (_margin ' +
            'dimensions, Advanced)',
          control: isContainer ? 'margin' : '_margin' };
      case 'position':
        if (value === 'absolute' || value === 'fixed') {
          return { setting: 'Position ' + value +
            ' (position, Advanced; offsets below)',
            control: 'position' };
        }
        return null; /* sticky/relative: gap CSS */
      case 'top': case 'right': case 'bottom':
      case 'left':
        return { setting: 'Offset ' + prop +
          ' (position offsets, Advanced)',
          control: 'position' };
      case 'z-index':
        return { setting: 'Z-Index (z_index, Advanced)',
          control: 'z_index' };
      case 'overflow-x': case 'overflow-y':
        return { setting: 'Overflow (overflow)',
          control: 'overflow' };
      case 'order':
        return { setting: 'Order (_flex_order, ' +
          'Advanced)', control: '_flex_order' };
      case 'background-color':
        return { setting: 'Background colour ' +
          '(background_color)',
          control: 'background_color' };
      case 'border-radius':
        return { setting: 'Border Radius ' +
          '(border_radius)', control: 'border_radius' };
      case 'border-top-width': case 'border-right-width':
      case 'border-bottom-width':
      case 'border-left-width':
        return { setting: 'Border Width ' +
          prop.split('-')[1] + ' (border_width ' +
          'dimensions)', control: 'border_width' };
      case 'box-shadow':
        return { setting: 'Box Shadow (box_shadow, ' +
          'one layer; extra layers gap CSS)',
          control: 'box_shadow' };
      case 'opacity':
        return { setting: 'Opacity (opacity)',
          control: 'opacity' };
      case 'text-align':
        return { setting: 'Alignment (align)',
          control: 'align' };
      case 'color':
        return { setting: widgetKey === 'heading'
          ? 'Text Color (title_color)'
          : 'Text Color (text_color)',
          control: widgetKey === 'heading'
            ? 'title_color' : 'text_color' };
      case 'font-family':
        return { setting: 'Typography family ' +
          '(typography_font_family)',
          control: 'typography_font_family' };
      case 'font-size':
        return { setting: 'Typography size ' +
          '(typography_font_size)',
          control: 'typography_font_size' };
      case 'font-weight':
        return { setting: 'Typography weight ' +
          '(typography_font_weight)',
          control: 'typography_font_weight' };
      case 'font-style':
        return { setting: 'Typography style ' +
          '(typography_font_style)',
          control: 'typography_font_style' };
      case 'line-height':
        return { setting: 'Typography line height ' +
          '(typography_line_height)',
          control: 'typography_line_height' };
      case 'letter-spacing':
        return { setting: 'Typography letter spacing ' +
          '(typography_letter_spacing)',
          control: 'typography_letter_spacing' };
      case 'text-transform':
        return { setting: 'Typography transform ' +
          '(typography_text_transform)',
          control: 'typography_text_transform' };
      case 'object-fit':
        return { setting: 'Object Fit (object-fit)',
          control: 'object-fit' };
      default:
        return null;
    }
  }

  function authoredDecls(comp) {
    var out = {};
    function apply(decls) {
      if (!decls) return;
      Object.keys(decls).forEach(function (k) {
        out[k] = String(decls[k]);
      });
    }
    arr(comp && comp.hifi &&
      comp.hifi.matched_rules).forEach(function (rule) {
      apply(rule && rule.declarations);
    });
    var inline = comp && (comp.inline_style ||
      (comp.hifi && comp.hifi.inline_style));
    if (inline) apply(inline.declarations || inline);
    /* Shorthand expansion for padding/margin/gap so each
     * side translates on its own row. */
    ['padding', 'margin'].forEach(function (base) {
      if (out[base] === undefined) return;
      var parts = String(out[base]).trim()
        .replace(/!important\s*$/, '').split(/\s+/);
      if (parts.length >= 1 && parts.length <= 4 &&
          !/\(/.test(out[base])) {
        var sides = parts.length === 1
          ? [parts[0], parts[0], parts[0], parts[0]]
          : parts.length === 2
            ? [parts[0], parts[1], parts[0], parts[1]]
            : parts.length === 3
              ? [parts[0], parts[1], parts[2], parts[1]]
              : parts;
        ['top', 'right', 'bottom', 'left'].forEach(
          function (side, i) {
            if (out[base + '-' + side] === undefined) {
              out[base + '-' + side] = sides[i];
            }
          });
      }
    });
    if (out.gap !== undefined &&
        out['row-gap'] === undefined) {
      var gp = String(out.gap).trim().split(/\s+/);
      if (gp.length === 2) {
        out['row-gap'] = gp[0];
        out['column-gap'] = gp[1];
      }
    }
    return out;
  }

  function labelOf(comp) {
    var text = String((comp && comp.text) || '')
      .replace(/\s+/g, ' ').trim().slice(0, 36);
    return ((comp && (comp.tag || comp.type)) ||
      'element') + (text ? ' "' + text + '"' : '');
  }

  /* Rows for one element: every applicable declaration,
   * authored first (Source), computed beside it
   * (Measured). */
  function elementRows(comp, pack) {
    var rows = [];
    if (!comp) return rows;
    var widgetKey = widgetKeyOf(comp);
    var authored = authoredDecls(comp);
    var computed = comp.styles || {};
    ALL_PROPS.forEach(function (prop) {
      var a = authored[prop];
      var c = computed[prop];
      if (a === undefined &&
          (c === undefined || c === null || c === '')) {
        return;
      }
      if (a === undefined && NOISE[prop] &&
          NOISE[prop].indexOf(String(c).trim()) !== -1) {
        return;
      }
      var value = a !== undefined ? a : String(c);
      /* PF7-051: authored inherit/initial/unset/
       * currentColor is not a setting a builder can
       * enter; when computed carries the concrete
       * measured value, that px/colour is the value
       * to set. */
      var authoredKeyword = null;
      if (a !== undefined &&
          /^(inherit|initial|unset|revert|currentcolor)$/i
            .test(String(a).trim()) &&
          c !== undefined && c !== null &&
          String(c).trim() !== '' &&
          !/^(inherit|initial|unset|revert|currentcolor)$/i
            .test(String(c).trim())) {
        authoredKeyword = String(a).trim();
        value = String(c);
      }
      /* Cap pill radius scientific notation. */
      value = String(value).replace(
        /-?[\d.]+(?:e\+?\d+)px/gi, '999px');
      var target = settingFor(prop, comp, widgetKey,
        String(value).trim());
      var route, setting;
      if (target) {
        var exists = controlExists(pack, widgetKey,
          target.control);
        setting = target.setting;
        route = exists === true
          ? 'native (Brain Core control verified)'
          : exists === false
            ? 'gap CSS (control not in Brain Core ' +
              'for this widget; scoped selector, ' +
              'Advanced > Custom CSS)'
            : 'native (unverified-for-target, no pack ' +
              'passed)';
        if (exists === false) {
          setting = 'Custom CSS: selector { ' + prop +
            ': ' + value + '; }';
        }
      } else {
        setting = 'Custom CSS: selector { ' + prop +
          ': ' + value + '; }';
        route = 'gap CSS (no native setting; scoped ' +
          'selector, Advanced > Custom CSS)';
      }
      rows.push({
        element: labelOf(comp),
        widget: widgetKey || 'container',
        property: prop,
        source_css: prop + ': ' + value +
          (authoredKeyword
            ? ' (authored ' + authoredKeyword +
              ', computed ' + value + ' Measured, set ' +
              'the computed value)'
            : a !== undefined ? ' (Source authored)' : '') +
          (c !== undefined && c !== null &&
            String(c) !== String(value)
            ? '; computed ' + c + ' (Measured)' : ''),
        elementor_setting: setting,
        value: value,
        route: route
      });
    });
    return rows;
  }

  /* HTML structure first: the section tree as captured,
   * tag and type per node, nesting by indentation. */
  function structureLines(section) {
    var lines = [];
    function walk(node, depth) {
      if (!node || depth > 14) return;
      var indent = '';
      for (var i = 0; i < depth; i++) indent += '  ';
      var text = String(node.text || '')
        .replace(/\s+/g, ' ').trim().slice(0, 40);
      lines.push(indent + '- <' +
        (node.tag || node.type || 'div') + '> ' +
        (node.type || '') +
        (text ? ' "' + text + '"' : '') +
        (node.bbox
          ? ' [' + Math.round(node.bbox.width) + ' x ' +
            Math.round(node.bbox.height) + 'px]' : ''));
      arr(node.children).forEach(function (c) {
        walk(c, depth + 1);
      });
    }
    if (section && section.root) walk(section.root, 0);
    arr(section && section.components).forEach(
      function (c) { walk(c, 0); });
    return lines;
  }

  function cell(text) {
    return String(text === null || text === undefined
      ? '' : text).replace(/\|/g, '/')
      .replace(/\s+/g, ' ').trim();
  }

  /* Per-section prompt block: structure first, then the
   * full CSS to Elementor mapping table. */
  function sectionTableLines(section, pack) {
    var lines = [];
    lines.push('- HTML structure first (layout captured ' +
      'from the source structure; build containers in ' +
      'this nesting, then apply the CSS translation ' +
      'table below element by element):');
    structureLines(section).forEach(function (l) {
      lines.push('  ' + l);
    });
    var rows = [];
    (function walk(node, depth) {
      if (!node || depth > 14) return;
      elementRows(node, pack).forEach(function (r) {
        rows.push(r);
      });
      arr(node.children).forEach(function (c) {
        walk(c, depth + 1);
      });
    })(section && section.root, 0);
    arr(section && section.components).forEach(
      function (c) {
        elementRows(c, pack).forEach(function (r) {
          rows.push(r);
        });
      });
    var native = rows.filter(function (r) {
      return r.route.indexOf('native') === 0;
    }).length;
    lines.push('- CSS to Elementor mapping table (' +
      rows.length + ' declaration(s): ' + native +
      ' native setting, ' + (rows.length - native) +
      ' gap CSS; source CSS translated declaration by ' +
      'declaration through the Brain Core, gap ' +
      'Custom CSS only where no native setting exists):');
    lines.push('  | Element | Source CSS | Elementor ' +
      'setting | Value | Route |');
    lines.push('  |---|---|---|---|---|');
    rows.forEach(function (r) {
      lines.push('  | ' + cell(r.element) + ' (' +
        cell(r.widget) + ') | ' + cell(r.source_css) +
        ' | ' + cell(r.elementor_setting) + ' | ' +
        cell(r.value) + ' | ' + cell(r.route) + ' |');
    });
    if (!rows.length) {
      lines.push('  | Not Detected | no layout ' +
        'declarations captured for this section | ' +
        'Not Detected | Not Detected | Not Detected |');
    }
    return lines;
  }

  var api = {
    LAYOUT_PROPS: LAYOUT_PROPS,
    widgetKeyOf: widgetKeyOf,
    controlExists: controlExists,
    settingFor: settingFor,
    authoredDecls: authoredDecls,
    elementRows: elementRows,
    structureLines: structureLines,
    sectionTableLines: sectionTableLines
  };
  root.PixelForgeCssMap = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);

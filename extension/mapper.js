/*
 * PixelForge: knowledge-pack mapper and Custom CSS gap engine.
 *
 * Takes a captured Blueprint (with component.hifi data when the
 * high-fidelity pass ran) and the distilled Knowledge Pack (PF_PACK),
 * and decides, per element:
 *
 *   1. Which whitelisted classic widget rebuilds it. The choice from the
 *      capture classification is validated against PF_PACK: a widget that
 *      is missing from the pack or blacklisted (the HTML widget) is never
 *      used; the mapper falls back to the nearest whitelisted alternative
 *      or to a container pattern and records the fallback.
 *   2. Which captured properties map to which native controls of that
 *      widget. A property is only assigned to a control that actually
 *      exists in the widget's pack control list (responsive values use
 *      the Elementor device suffixes from the pack breakpoint model).
 *   3. Which properties remain as gaps. Each gap becomes a ready to
 *      paste Custom CSS block scoped with the selector keyword and aimed
 *      per the widget's advanced_selector_target flavour, with values
 *      taken from the high-fidelity matched author rules when available
 *      (exact units like clamp(), %, vw survive) and from computed
 *      styles otherwise.
 *
 * Content (text, images, links, placeholders) is always assigned to
 * native editable fields, never to CSS.
 *
 * Exposes window.PixelForgeMapper (also module.exports for Node tests).
 * The hand-written knowledge base (PF_KNOWLEDGE) is used only for exact
 * inner CSS target classes and menu paths of the core widgets when it is
 * loaded; everything else comes from PF_PACK.
 */
(function (root) {
  'use strict';

  var DEVICE_ORDER = ['laptop', 'tablet_extra', 'tablet', 'mobile_extra', 'mobile'];
  var DEVICE_LABEL = {
    desktop: 'Desktop', laptop: 'Laptop', tablet_extra: 'Tablet Extra',
    tablet: 'Tablet', mobile_extra: 'Mobile Extra', mobile: 'Mobile',
    widescreen: 'Widescreen'
  };

  var TYPE_TO_WIDGET = {
    heading: 'heading',
    text: 'text-editor',
    image: 'image',
    button: 'button',
    link: 'button',
    video: 'video',
    list: 'icon-list',
    form: 'form',
    faq: 'accordion',
    nav: 'nav-menu',
    divider: 'divider',
    spacer: 'spacer'
  };
  var WIDGET_FALLBACKS = {
    accordion: ['toggle', 'nested-accordion'],
    'icon-list': [],
    'nav-menu': [],
    form: []
  };
  var CONTAINER_TYPES = {
    container: 1, card: 1, hero: 1, section: 1, header: 1, footer: 1, generic: 1
  };
  // Pack widget name -> key in the hand-written knowledge base (patterns differ).
  var OLD_KB_KEY = { 'nav-menu': 'nav', accordion: 'faq', toggle: 'faq' };

  var REASONS = {
    heading: 'The source element is a real heading tag with its own text, so the Heading widget keeps the text editable in its Title field and preserves the heading level.',
    'text-editor': 'The source element is a block of rich text, so the Text Editor widget keeps every paragraph and inline link editable.',
    image: 'The source element is an image, so the Image widget keeps the source, alt text and link editable in its Content tab.',
    button: 'The source element acts as a call to action with a label and a link, so the Button widget keeps text and link editable and carries the button styling natively.',
    video: 'The source element is a video, so the Video widget keeps the source URL and player options editable.',
    'icon-list': 'The source element is a list of short items, so the Icon List widget keeps each item text and icon editable in its repeater.',
    form: 'The source element is a form, so the Pro Form widget rebuilds the same fields in the same order with editable labels and placeholders.',
    accordion: 'The source element expands and collapses items, so the Accordion widget rebuilds the same items with editable titles and content.',
    'nav-menu': 'The source element is the site navigation, so the Pro Nav Menu widget renders a real WordPress menu that stays editable under Appearance, Menus.',
    divider: 'The source element is a horizontal rule, so the Divider widget rebuilds it with native style, weight and width controls.',
    spacer: 'The source element is empty vertical space, so the Spacer widget rebuilds the exact height, responsive per breakpoint.',
    container: 'No single widget matches this element, so it is rebuilt as a Flexbox Container and its children are rebuilt with native widgets inside it. Nothing is faked: the layout stays editable through the container settings.'
  };

  /* ---------------------------------------------------------------- */
  /* Helpers                                                           */
  /* ---------------------------------------------------------------- */
  function str(v) { return v === undefined || v === null ? '' : String(v); }
  function has(v) { return v !== undefined && v !== null && String(v) !== ''; }
  function isTransparent(v) {
    if (!has(v)) return false;
    var t = String(v).replace(/\s+/g, '').toLowerCase();
    return t === 'transparent' || t === 'rgba(0,0,0,0)';
  }
  function isZeroBox(v) {
    if (!has(v)) return true;
    return String(v).replace(/0(px|em|rem|%)?/g, '').replace(/[\s]/g, '') === '';
  }
  function splitTopLevel(value, sep) {
    var out = [], depth = 0, cur = '';
    var s = String(value);
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === sep && depth === 0) { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function shortText(text, max) {
    var t = str(text).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length > (max || 60) ? t.slice(0, (max || 60) - 1) + '...' : t;
  }
  function controlSet(entry) {
    var set = {};
    ((entry && entry.controls) || []).forEach(function (c) { set[c.i] = c; });
    return set;
  }
  function advancedSet(pack) {
    var set = {};
    ((pack.advanced_shared && pack.advanced_shared.controls) || []).forEach(function (c) { set[c.i] = c; });
    return set;
  }
  function anyControl(set, predicate) {
    return Object.keys(set).some(function (id) { return predicate(id, set[id]); });
  }
  function suffixFor(pack, mode) {
    var modes = (pack.breakpoints && pack.breakpoints.modes) || {};
    return (modes[mode] && modes[mode].suffix) || ('_' + mode);
  }

  function oldKbEntry(packName, kb) {
    if (!kb) return null;
    var key = OLD_KB_KEY[packName] || packName;
    return (kb.WIDGETS && kb.WIDGETS[key]) || (kb.PATTERNS && kb.PATTERNS[key]) || null;
  }

  function cssTargetsFor(packName, packEntry, kb) {
    var old = oldKbEntry(packName, kb);
    if (old && old.css_targets) return old.css_targets;
    var base = packEntry && packEntry.advanced_selector_target === 'widget-container'
      ? 'selector > .elementor-widget-container' : 'selector';
    return { root: base, main: base, shadow: base };
  }
  function menuHint(packName, packEntry, kb) {
    var old = oldKbEntry(packName, kb);
    if (old && old.menu_path) return old.menu_path;
    if (!packEntry) return 'Layout > Container';
    return 'Elements panel, search "' + (packEntry.title || packName) + '"' +
      (packEntry.pro ? ' (Elementor Pro)' : '');
  }

  /* ---------------------------------------------------------------- */
  /* Widget choice with whitelist validation                           */
  /* ---------------------------------------------------------------- */
  function chooseWidget(comp, pack, notes) {
    var wanted = TYPE_TO_WIDGET[comp.type];
    if (!wanted) return null;
    var candidates = [wanted].concat(WIDGET_FALLBACKS[wanted] || []);
    for (var i = 0; i < candidates.length; i++) {
      var entry = pack.widgets[candidates[i]];
      if (entry && !entry.blacklisted) {
        if (candidates[i] !== wanted) {
          notes.push('The first choice widget "' + wanted + '" is not available in the Knowledge Pack whitelist, so "' +
            candidates[i] + '" is used instead.');
        }
        return { key: candidates[i], entry: entry };
      }
    }
    notes.push('No whitelisted widget is available for the captured "' + comp.type +
      '" element, so it is rebuilt as a container with native widgets inside.');
    return null;
  }

  /* ---------------------------------------------------------------- */
  /* Native setting lines                                              */
  /* ---------------------------------------------------------------- */
  // cssProp -> candidate pack control ids (first existing one wins).
  var PROP_MAPS = {
    heading: [
      ['color', ['title_color'], 'Text Color'],
      ['font-family', ['typography_font_family'], 'Typography: Font Family'],
      ['font-size', ['typography_font_size'], 'Typography: Font Size'],
      ['font-weight', ['typography_font_weight'], 'Typography: Font Weight'],
      ['line-height', ['typography_line_height'], 'Typography: Line Height'],
      ['letter-spacing', ['typography_letter_spacing'], 'Typography: Letter Spacing'],
      ['text-transform', ['typography_text_transform'], 'Typography: Transform']
    ],
    'text-editor': [
      ['color', ['text_color'], 'Text Color'],
      ['font-family', ['typography_font_family'], 'Typography: Font Family'],
      ['font-size', ['typography_font_size'], 'Typography: Font Size'],
      ['font-weight', ['typography_font_weight'], 'Typography: Font Weight'],
      ['line-height', ['typography_line_height'], 'Typography: Line Height'],
      ['letter-spacing', ['typography_letter_spacing'], 'Typography: Letter Spacing']
    ],
    button: [
      ['color', ['button_text_color', 'text_color'], 'Text Color'],
      ['background-color', ['button_background_color', 'background_color'], 'Background Color'],
      ['font-family', ['typography_font_family'], 'Typography: Font Family'],
      ['font-size', ['typography_font_size'], 'Typography: Font Size'],
      ['font-weight', ['typography_font_weight'], 'Typography: Font Weight'],
      ['line-height', ['typography_line_height'], 'Typography: Line Height'],
      ['letter-spacing', ['typography_letter_spacing'], 'Typography: Letter Spacing'],
      ['padding', ['text_padding'], 'Padding (Style tab, Text Padding)']
    ],
    image: [
      ['object-fit', ['object_fit'], 'Object Fit'],
      ['object-position', ['object_position'], 'Object Position'],
      ['opacity', ['opacity'], 'Opacity']
    ],
    'icon-list': [
      ['color', ['text_color'], 'Text Color'],
      ['font-family', ['typography_font_family'], 'Typography: Font Family'],
      ['font-size', ['typography_font_size'], 'Typography: Font Size'],
      ['gap', ['space_between'], 'Space Between']
    ],
    'nav-menu': [
      ['color', ['text_color_menu', 'text_color'], 'Text Color'],
      ['font-family', ['typography_menu_font_family', 'typography_font_family'], 'Menu Typography: Font Family'],
      ['font-size', ['typography_menu_font_size', 'typography_font_size'], 'Menu Typography: Font Size']
    ],
    accordion: [
      ['color', ['title_color'], 'Title Color'],
      ['font-family', ['title_typography_font_family'], 'Title Typography: Font Family'],
      ['font-size', ['title_typography_font_size'], 'Title Typography: Font Size']
    ],
    form: [
      ['color', ['field_text_color'], 'Field Text Color'],
      ['background-color', ['field_background_color'], 'Field Background Color']
    ]
  };

  function contentLines(comp, key) {
    var lines = [];
    var s = comp.styles || {};
    if (key === 'heading') {
      if (has(comp.text)) lines.push('Title: "' + comp.text + '"');
      var tag = (comp.tag || '').toLowerCase();
      if (/^h[1-6]$/.test(tag)) lines.push('HTML Tag: ' + tag.toUpperCase());
      if (has(comp.href)) lines.push('Link: ' + comp.href);
      if (has(s['text-align'])) lines.push('Alignment: ' + s['text-align']);
    } else if (key === 'text-editor') {
      if (has(comp.text)) lines.push('Text: "' + comp.text + '" (keep the same paragraphs and inline links from the source)');
      if (has(s['text-align'])) lines.push('Alignment: ' + s['text-align']);
    } else if (key === 'image') {
      if (has(comp.src)) lines.push('Image: ' + comp.src + ' (upload to the Media Library first)');
      if (has(comp.alt)) lines.push('Alt Text: "' + comp.alt + '"');
      lines.push('Image Size: Full (or the closest registered size)');
    } else if (key === 'button') {
      if (has(comp.text)) lines.push('Text: "' + comp.text + '"');
      if (has(comp.href)) lines.push('Link: ' + comp.href);
      lines.push('Size: choose the closest preset, then set the exact padding in Style.');
    } else if (key === 'video') {
      if (has(comp.src)) lines.push('Video source URL: ' + comp.src + ' (choose the matching Source type: YouTube, Vimeo or Self Hosted)');
      if (has(comp.poster)) lines.push('Image Overlay: use the poster image ' + comp.poster);
      lines.push('Aspect Ratio: choose the closest preset (16:9 is the common default)');
    } else if (key === 'icon-list') {
      var items = (comp.children || []).map(function (c) { return c.text; }).filter(Boolean);
      if (items.length) {
        lines.push('Layout: Default (vertical) unless the source is a row, then Inline');
        items.forEach(function (t, i) { lines.push('Item ' + (i + 1) + ' Text: "' + t + '" (pick the closest matching icon)'); });
      }
    } else if (key === 'divider') {
      if (has(s['border-top-style'])) lines.push('Style: ' + s['border-top-style']);
      if (has(s['border-top-width'])) lines.push('Weight: ' + s['border-top-width']);
      if (has(s['border-top-color'])) lines.push('Color: ' + s['border-top-color']);
      if (comp.bbox && comp.bbox.width) lines.push('Width: about ' + comp.bbox.width + 'px on desktop');
    } else if (key === 'spacer') {
      if (comp.bbox && comp.bbox.height) lines.push('Space: ' + comp.bbox.height + 'px');
    } else if (key === 'form') {
      var f = comp.form || {};
      lines.push('Form Name: give it a name that matches its purpose on the page.');
      lines.push('Fields: build the ' + ((f.fields || []).length) + ' captured fields in the exact order of the Form build detail at the end of this prompt.');
      if (f.submit_text) lines.push('Submit Button Text: "' + f.submit_text + '"');
    } else if (key === 'accordion') {
      lines.push('Use the Accordion widget (one item open at a time) or Toggle (items open independently), matching the source behaviour.');
      (comp.children || []).forEach(function (q, i) {
        var t = q.text || (q.children && q.children[0] && q.children[0].text) || '';
        if (t) lines.push('Item ' + (i + 1) + ' Title: "' + shortText(t, 80) + '"');
      });
    } else if (key === 'nav-menu') {
      lines.push('Recreate the menu under Appearance, Menus with the same items and order, then select it in the widget.');
    }
    return lines;
  }

  function fmtBoxFromMeasure(m, prefix) {
    if (!m) return '';
    var t = m[prefix + '_top'], r = m[prefix + '_right'],
        b = m[prefix + '_bottom'], l = m[prefix + '_left'];
    if (!has(t) && !has(r) && !has(b) && !has(l)) return '';
    if (t === r && r === b && b === l) return str(t);
    if (t === b && r === l) return str(t) + ' ' + str(r);
    return str(t) + ' ' + str(r) + ' ' + str(b) + ' ' + str(l);
  }

  // Authored declarations for one property across the hifi matched
  // rules (cascade order) plus the inline style (base capture G2 or
  // the CDP inline record). Computed styles are never authored values.
  function authoredValues(comp, prop) {
    var values = [];
    var rules = (comp.hifi && comp.hifi.matched_rules) || [];
    rules.forEach(function (r) {
      if (r.declarations && r.declarations[prop] !== undefined) {
        values.push({
          selector: r.selector, value: r.declarations[prop],
          origin: r.origin || 'author',
          important: !!(r.important && r.important.indexOf(prop) !== -1)
        });
      }
    });
    var inline = (comp.hifi && comp.hifi.inline_style) || comp.inline_style;
    if (inline && inline.declarations &&
        inline.declarations[prop] !== undefined) {
      values.push({
        selector: 'inline style', value: inline.declarations[prop],
        origin: 'inline',
        important: !!(inline.important &&
          inline.important.indexOf(prop) !== -1)
      });
    }
    return values;
  }
  function authoredValue(comp, prop) {
    /* A determinable conflict winner (Group G4) beats order guessing;
     * an indeterminable conflict falls back to cascade order here
     * only for value selection, with both values kept in the
     * Blueprint conflict record. */
    var conflicts = (comp.hifi && comp.hifi.conflicts) || [];
    for (var i = 0; i < conflicts.length; i++) {
      var conflict = conflicts[i];
      if (conflict.property === prop && conflict.determinable &&
          conflict.winner_index !== null &&
          conflict.declarations[conflict.winner_index]) {
        return conflict.declarations[conflict.winner_index].value;
      }
    }
    var v = authoredValues(comp, prop);
    if (!v.length) return '';
    var important = v.filter(function (entry) { return entry.important; });
    if (important.length) {
      var inlineImportant = important.filter(function (entry) {
        return entry.origin === 'inline';
      });
      return (inlineImportant.length
        ? inlineImportant[inlineImportant.length - 1]
        : important[important.length - 1]).value;
    }
    var inlineNormal = v.filter(function (entry) {
      return entry.origin === 'inline';
    });
    if (inlineNormal.length) return inlineNormal[inlineNormal.length - 1].value;
    return v[v.length - 1].value;
  }

  function styleLines(comp, key, entry, advSet) {
    var lines = [];
    var covered = [];
    var s = comp.styles || {};
    var set = controlSet(entry);
    var map = PROP_MAPS[key] || [];
    map.forEach(function (row) {
      var prop = row[0], candidates = row[1], label = row[2];
      var value = s[prop];
      if (!has(value)) return;
      if (prop === 'color' && isTransparent(value)) return;
      if (prop === 'background-color' && isTransparent(value)) return;
      if (prop === 'padding' && isZeroBox(value)) return;
      if (prop === 'letter-spacing' && value === 'normal') return;
      if (prop === 'text-transform' && value === 'none') return;
      if (prop === 'object-fit' && value === 'fill') return;
      if (prop === 'opacity' && value === '1') return;
      var controlId = null;
      candidates.forEach(function (c) { if (!controlId && set[c]) controlId = c; });
      if (!controlId) return; // The pack says this widget has no such control; gap analysis decides.
      lines.push(label + ' (' + controlId + '): ' + value);
      covered.push(prop);
    });
    // Border and single-layer shadow, where the widget carries the groups.
    var bw = s['border-top-width'];
    if (has(bw) && bw !== '0px' && anyControl(set, function (id) { return id.indexOf('border') === 0; })) {
      lines.push('Border: ' + bw + ' ' + str(s['border-top-style'] || 'solid') + ' ' + str(s['border-top-color'] || ''));
      covered.push('border');
    }
    if (has(s['border-radius']) && s['border-radius'] !== '0px' && s['border-radius'].indexOf('/') === -1 &&
        anyControl(set, function (id) { return id.indexOf('border_radius') !== -1 || id === 'border_radius'; })) {
      lines.push('Border Radius: ' + s['border-radius']);
      covered.push('border-radius');
    }
    var shadow = s['box-shadow'];
    if (has(shadow) && shadow !== 'none' && splitTopLevel(shadow, ',').length === 1 &&
        anyControl(set, function (id) { return id.indexOf('box_shadow') === 0; })) {
      lines.push('Box Shadow: ' + shadow + ' (enter the values in the Box Shadow group)');
      covered.push('box-shadow');
    }
    if (key === 'image' && comp.bbox && comp.bbox.width && set.width) {
      lines.push('Width (width): ' + comp.bbox.width + 'px');
    }
    // Advanced spacing from computed styles (shared Advanced stack).
    if (has(s.margin) && !isZeroBox(s.margin) && advSet._margin) {
      lines.push('Margin (_margin, Advanced): ' + s.margin);
    }
    if (key !== 'button' && has(s.padding) && !isZeroBox(s.padding) && advSet._padding) {
      lines.push('Padding (_padding, Advanced): ' + s.padding);
    }
    return { lines: lines, covered: covered };
  }

  /* ---------------------------------------------------------------- */
  /* Groups K5/K6: responsive setting lines + gaps                     */
  /*                                                                   */
  /* Only pack-verified responsive controls are named: the control     */
  /* must exist in the Knowledge Pack record for this widget /         */
  /* container / Advanced stack AND carry responsive evidence in the   */
  /* pack (r flag, a suffixed variant in the pack, membership of a     */
  /* typography group, or the layout/visibility allowlist below, each  */
  /* verified present in the pack). Anything else becomes a gap        */
  /* record for Phase 4, never a dropped diff and never an invented    */
  /* control. The HTML widget is never used.                           */
  /*                                                                   */
  /* K6 inheritance: Elementor inherits wider-device values downward.  */
  /* A value equal to the effective wider value emits no line; a       */
  /* value returning to the desktop base after a narrower override    */
  /* emits an explicit return-to-base line.                            */
  /* ---------------------------------------------------------------- */

  var RESPONSIVE_ALLOWLIST = {
    align: 1, text_align: 1, caption_align: 1, icon_align: 1,
    toggle_align: 1, flex_direction: 1, flex_wrap: 1,
    flex_justify_content: 1, flex_align_items: 1, flex_gap: 1,
    grid_columns_grid: 1, grid_gaps: 1, padding: 1, margin: 1,
    _padding: 1, _margin: 1, width: 1, boxed_width: 1,
    min_height: 1, height: 1, space: 1, _element_width: 1,
    _flex_order_custom: 1, _position: 1, position: 1,
    'object-fit': 1, 'object-position': 1, object_fit: 1,
    object_position: 1, text_padding: 1, border_radius: 1,
    hide_desktop: 1, hide_tablet: 1, hide_mobile: 1,
    layout: 1, full_width: 1, button_width: 1, button_align: 1,
    space_between: 1
  };

  function verifiedResponsiveControl(set, id, suffix) {
    if (!set || !set[id]) return null;
    var control = set[id];
    if (control.r) return 'pack responsive flag';
    if (suffix && set[id + suffix]) {
      return 'suffixed variant in pack';
    }
    if (set[id + '_tablet'] || set[id + '_mobile']) {
      return 'suffixed variant in pack';
    }
    if (control.g && /typography/.test(control.g)) {
      return 'typography group member in pack';
    }
    if (RESPONSIVE_ALLOWLIST[id]) {
      return 'layout/visibility control present in pack';
    }
    return null;
  }

  /* Measured diff property -> candidate controls, in order. */
  var RESPONSIVE_PROP_CANDIDATES = {
    font_size: ['typography_font_size', 'menu_typography_font_size',
      'title_typography_font_size', 'label_typography_font_size'],
    line_height: ['typography_line_height',
      'menu_typography_line_height', 'title_typography_line_height'],
    letter_spacing: ['typography_letter_spacing',
      'menu_typography_letter_spacing'],
    text_align: ['align', 'text_align'],
    flex_direction: ['flex_direction'],
    flex_wrap: ['flex_wrap'],
    justify_content: ['flex_justify_content'],
    align_items: ['flex_align_items'],
    gap: ['flex_gap', 'grid_gaps', 'space_between'],
    grid_template_columns: ['grid_columns_grid'],
    column_count: ['grid_columns_grid'],
    border_radius: ['border_radius', 'image_border_radius'],
    width: ['width', '_element_width', 'boxed_width'],
    height: ['height', 'min_height', 'space'],
    object_fit: ['object-fit', 'object_fit'],
    object_position: ['object-position', 'object_position'],
    order: ['_flex_order_custom'],
    position: ['_position', 'position'],
    display: [],
    visibility: [],
    overflow_x: [],
    overflow_y: []
  };

  var RESPONSIVE_PROP_LABEL = {
    font_size: 'Typography Font Size',
    line_height: 'Typography Line Height',
    letter_spacing: 'Typography Letter Spacing',
    text_align: 'Alignment',
    flex_direction: 'Direction',
    flex_wrap: 'Wrap',
    justify_content: 'Justify Content',
    align_items: 'Align Items',
    gap: 'Items Gap',
    grid_template_columns: 'Grid Columns',
    column_count: 'Grid Columns',
    border_radius: 'Border Radius',
    width: 'Width',
    height: 'Height',
    object_fit: 'Object Fit',
    object_position: 'Object Position',
    order: 'Order',
    position: 'Position',
    display: 'Display',
    visibility: 'Visibility'
  };

  function baseValueOf(comp, prop) {
    var s = comp.styles || {};
    var m = comp.measure || {};
    var cssProp = prop.replace(/_/g, '-');
    if (has(m[prop])) return m[prop];
    if (has(s[cssProp])) return s[cssProp];
    if (prop === 'width' && comp.bbox) return comp.bbox.width + 'px';
    if (prop === 'height' && comp.bbox) return comp.bbox.height + 'px';
    if (prop === 'font_size' && has(s['font-size'])) {
      return s['font-size'];
    }
    return undefined;
  }

  /*
   * responsiveMapping(comp, key, entry, pack, advSet)
   * Returns { lines: [{text, bucket}], gaps: [gapRecord],
   *           inherited_skips: n }
   * Gap record: { name, reason, css: null, property, device_mode,
   *   value, evidence, confidence_level } — Phase 4 decides the
   * scoped CSS; Phase 2 generates none.
   */
  function responsiveMapping(comp, key, entry, pack, advSet) {
    var lines = [];
    var gaps = [];
    var inheritedSkips = 0;
    var resp = comp.responsive || {};
    var set = controlSet(entry);
    var containerSet = {};
    ((pack.container && pack.container.controls) || [])
      .forEach(function (c) { containerSet[c.i] = c; });
    var order = ['widescreen'].concat(DEVICE_ORDER);
    var effective = {};
    var base = {};
    order.forEach(function (mode) {
      var d = resp[mode];
      if (!d) return;
      var label = DEVICE_LABEL[mode] || mode;
      var suffix = suffixFor(pack, mode);
      /* Box properties first (padding/margin sides). */
      ['padding', 'margin'].forEach(function (box) {
        var value = fmtBoxFromMeasure(d, box);
        if (!value) return;
        var prop = box;
        if (base[prop] === undefined) {
          base[prop] = baseValueOf(comp, prop);
          effective[prop] = base[prop];
        }
        if (String(value) === String(effective[prop])) {
          inheritedSkips++;
          return;
        }
        var candidates = box === 'padding' && key === 'button'
          ? ['text_padding', '_padding', 'padding']
          : ['_' + box, box];
        var chosen = null;
        var basis = null;
        candidates.forEach(function (id) {
          if (chosen) return;
          var inSet = set[id] ? set
            : (advSet[id] ? advSet
              : (containerSet[id] ? containerSet : null));
          if (!inSet) return;
          var b = verifiedResponsiveControl(inSet, id, suffix);
          if (b) { chosen = id; basis = b; }
        });
        var returnsToBase = base[prop] !== undefined &&
          String(value) === String(base[prop]) &&
          String(effective[prop]) !== String(base[prop]);
        if (chosen) {
          lines.push({
            bucket: 'advanced',
            text: (box === 'padding' ? 'Padding' : 'Margin') +
              ' [' + label + ', ' + chosen + suffix + ']: ' +
              value + (returnsToBase
                ? ' (returns to the desktop base value; set it ' +
                  'explicitly on this device or the wider ' +
                  'override keeps applying)'
                : '')
          });
        } else {
          gaps.push({
            name: 'Responsive ' + box + ' on ' + label,
            reason: 'Measured ' + box + ' changes to ' + value +
              ' on ' + label + ' but no pack-verified responsive ' +
              box + ' control exists for this element; Phase 4 ' +
              'scoped CSS decides. No control was invented.',
            css: null, property: prop, device_mode: mode,
            value: value, evidence: 'Measured',
            confidence_level: 'Medium'
          });
        }
        effective[prop] = value;
      });
      Object.keys(d).forEach(function (prop) {
        if (/^(padding|margin)_/.test(prop)) return;
        var value = d[prop];
        if (!has(value)) return;
        if (base[prop] === undefined) {
          base[prop] = baseValueOf(comp, prop);
          effective[prop] = base[prop];
        }
        if (String(value) === String(effective[prop])) {
          inheritedSkips++;
          return;
        }
        var returnsToBase = base[prop] !== undefined &&
          String(value) === String(base[prop]) &&
          String(effective[prop]) !== String(base[prop]);
        /* Visibility: hide_* device controls are the native
         * route when the pack carries them. */
        if ((prop === 'display' && value === 'none') ||
            (prop === 'visibility' && value === 'hidden')) {
          var hideId = mode === 'mobile' ||
              mode === 'mobile_extra' ? 'hide_mobile'
            : (mode === 'tablet' || mode === 'tablet_extra'
              ? 'hide_tablet' : 'hide_desktop');
          var hideSet = advSet[hideId] ? advSet
            : (containerSet[hideId] ? containerSet : null);
          if (hideSet &&
              verifiedResponsiveControl(hideSet, hideId, '')) {
            lines.push({
              bucket: 'advanced',
              text: 'Hide on ' + label + ' (' + hideId +
                ', Advanced > Responsive): yes (measured ' +
                prop + ': ' + value + ' at this device)'
            });
            effective[prop] = value;
            return;
          }
        }
        var candidates = RESPONSIVE_PROP_CANDIDATES[prop] || [];
        var chosen = null;
        candidates.forEach(function (id) {
          if (chosen) return;
          var inSet = set[id] ? set
            : (advSet[id] ? advSet
              : (containerSet[id] ? containerSet : null));
          if (!inSet) return;
          if (verifiedResponsiveControl(inSet, id, suffix)) {
            chosen = id;
          }
        });
        if (chosen) {
          lines.push({
            bucket: /^(padding|margin)/.test(prop)
              ? 'advanced' : 'style',
            text: (RESPONSIVE_PROP_LABEL[prop] || prop) +
              ' [' + label + ', ' + chosen + suffix + ']: ' +
              value + (returnsToBase
                ? ' (returns to the desktop base value; set it ' +
                  'explicitly on this device or the wider ' +
                  'override keeps applying)'
                : '')
          });
        } else {
          gaps.push({
            name: 'Responsive ' + prop + ' on ' + label,
            reason: 'Measured ' + prop + ' changes to ' + value +
              ' on ' + label + ' but no pack-verified responsive ' +
              'control for it exists on this element; Phase 4 ' +
              'scoped CSS decides. No control was invented and ' +
              'the HTML widget is never used.',
            css: null, property: prop, device_mode: mode,
            value: value, evidence: 'Measured',
            confidence_level: 'Medium'
          });
        }
        effective[prop] = value;
      });
    });
    return { lines: lines, gaps: gaps,
      inherited_skips: inheritedSkips };
  }

  function responsiveLines(comp, key, entry, pack, advSet) {
    return responsiveMapping(comp, key, entry, pack, advSet)
      .lines.map(function (l) { return l.text; });
  }

  /* ---------------------------------------------------------------- */
  /* Gap engine                                                        */
  /* ---------------------------------------------------------------- */
  function rule(selectorText, decls) {
    if (!decls.length) return '';
    return selectorText + ' {\n  ' + decls.join('\n  ') + '\n}';
  }

  function gapCss(comp, key, entry, targets) {
    var gaps = [];
    var s = comp.styles || {};
    var hifi = comp.hifi || {};
    function push(name, reason, css) {
      if (css) gaps.push({ name: name, reason: reason, css: css });
    }

    // Pseudo-element decorations: hifi matched rules win (authored values),
    // then the computed pseudo capture from the base pass.
    var pseudoSources = {};
    if (hifi.pseudo) {
      ['before', 'after'].forEach(function (which) {
        var decls = [];
        (hifi.pseudo[which] || []).forEach(function (r) {
          Object.keys(r.declarations || {}).forEach(function (p) {
            decls.push(p + ': ' + r.declarations[p] + ';');
          });
        });
        if (decls.length) pseudoSources[which] = decls;
      });
    }
    if (comp.pseudo) {
      ['before', 'after'].forEach(function (which) {
        if (pseudoSources[which]) return;
        var p = comp.pseudo[which];
        if (!p) return;
        var decls = [];
        if (p.styles) {
          /* K1 full computed pseudo set (Measured). */
          ['content', 'display', 'position', 'top', 'right', 'bottom',
           'left', 'width', 'height', 'background-color',
           'background-image', 'background-size', 'background-position',
           'background-repeat', 'color', 'font-family', 'font-size',
           'font-weight', 'font-style', 'line-height', 'letter-spacing',
           'border-top-width', 'border-right-width',
           'border-bottom-width', 'border-left-width',
           'border-top-style', 'border-right-style',
           'border-bottom-style', 'border-left-style',
           'border-top-color', 'border-right-color',
           'border-bottom-color', 'border-left-color',
           'border-top-left-radius', 'border-top-right-radius',
           'border-bottom-right-radius', 'border-bottom-left-radius',
           'transform', 'opacity', 'z-index', 'overflow', 'clip-path',
           'mask-image', 'pointer-events'].forEach(function (prop) {
            var value = p.styles[prop];
            if (!value) return;
            if (prop === 'background-color' && isTransparent(value)) return;
            if (prop === 'background-image' && value === 'none') return;
            if ((prop === 'transform' || prop === 'clip-path' ||
                 prop === 'mask-image') && value === 'none') return;
            decls.push(prop + ': ' + value + ';');
          });
        } else {
          if (p.content) decls.push('content: ' + p.content + ';');
          decls.push('display: block;');
          if (p.background_color && !isTransparent(p.background_color)) decls.push('background-color: ' + p.background_color + ';');
          if (p.background_image && p.background_image !== 'none') decls.push('background-image: ' + p.background_image + ';');
          if (p.color) decls.push('color: ' + p.color + ';');
        }
        if (decls.length) pseudoSources[which] = decls;
      });
    }
    Object.keys(pseudoSources).forEach(function (which) {
      push('Pseudo-element decoration (::' + which + ')',
        'The source builds this decoration with a ::' + which + ' layer; the widget has no native control for it.',
        rule(targets.main + '::' + which, pseudoSources[which]));
    });

    var bgImg = authoredValue(comp, 'background-image') || s['background-image'] || '';
    var hasGradient = bgImg.indexOf('gradient') !== -1;

    if ((key === 'heading' || key === 'text-editor') && hasGradient && isTransparent(s.color)) {
      push('Gradient text',
        'The widget colors text with one flat color; it cannot fill letters with a gradient.',
        rule(targets.main, [
          'background-image: ' + bgImg + ';',
          '-webkit-background-clip: text;',
          'background-clip: text;',
          '-webkit-text-fill-color: transparent;',
          'color: transparent;'
        ]));
    }
    if (key === 'button' && hasGradient) {
      push('Gradient button background',
        'The Button widget background is one flat color in normal and hover states; it has no gradient control.',
        rule(targets.main, ['background: ' + bgImg + ';']));
    }
    if (key === 'form' && hasGradient) {
      push('Gradient submit button',
        'The Form widget submit button background is a flat color; it has no gradient control.',
        rule(targets.button || targets.main, ['background: ' + bgImg + ';']));
    }

    var shadow = s['box-shadow'] || '';
    if (shadow && shadow !== 'none' && splitTopLevel(shadow, ',').length > 1) {
      push('Multiple box-shadow layers',
        'The native Box Shadow group holds a single shadow layer.',
        rule(targets.shadow || targets.main, ['box-shadow: ' + shadow + ';']));
    }
    var tshadow = s['text-shadow'] || '';
    if ((key === 'heading' || key === 'text-editor') && tshadow && tshadow !== 'none' &&
        splitTopLevel(tshadow, ',').length > 1) {
      push('Multiple text-shadow layers',
        'The native Text Shadow group holds a single shadow layer.',
        rule(targets.main, ['text-shadow: ' + tshadow + ';']));
    }

    var radius = s['border-radius'] || '';
    if (radius && radius.indexOf('/') !== -1) {
      push('Elliptical border radius',
        'The radius control stores one value per corner; slash notation radii cannot be entered.',
        rule(targets.main, ['border-radius: ' + radius + ';']));
    }

    var bf = authoredValue(comp, 'backdrop-filter') || s['backdrop-filter'] || '';
    if (bf && bf !== 'none') {
      push('Backdrop filter',
        'No native control blurs what is behind the element.',
        rule(targets.root, ['backdrop-filter: ' + bf + ';', '-webkit-backdrop-filter: ' + bf + ';']));
    }

    // clamp() typography: only visible in authored (hifi) declarations.
    var authoredFont = authoredValue(comp, 'font-size');
    if (authoredFont && authoredFont.indexOf('clamp(') !== -1) {
      push('clamp() fluid font size',
        'The typography slider stores one size per breakpoint; it cannot store a clamp() expression. The exact authored value is kept here.',
        rule(targets.main, ['font-size: ' + authoredFont + ';']));
    }
    var authoredSpacing = authoredValue(comp, 'letter-spacing');
    if (authoredSpacing && authoredSpacing.indexOf('clamp(') !== -1) {
      push('clamp() letter spacing',
        'Letter spacing is a single slider value per breakpoint, not a clamp() expression.',
        rule(targets.main, ['letter-spacing: ' + authoredSpacing + ';']));
    }

    var clip = authoredValue(comp, 'clip-path') || s['clip-path'] || '';
    if (clip && clip !== 'none' && (key === 'image' || key === 'container')) {
      push('Clip-path shape',
        'Native controls cannot cut the element into a polygon or diagonal edge.',
        rule(key === 'image' ? targets.main : targets.root, ['clip-path: ' + clip + ';']));
    }
    return gaps;
  }

  function stateGaps(comp, key, entry, targets) {
    // Hover and focus: native state controls win when the pack lists them,
    // otherwise the differing values become state CSS.
    var gaps = [];
    var notes = [];
    var set = controlSet(entry);
    var hifi = comp.hifi || {};
    var anim = hifi.animation || {};
    var transitionDecls = [];
    if (anim['transition-property'] && anim['transition-property'] !== 'all' || anim['transition-duration']) {
      var tp = anim['transition-property'] || 'all';
      var td = anim['transition-duration'] || '';
      var tt = anim['transition-timing-function'] || '';
      if (td && td !== '0s') transitionDecls.push('transition: ' + tp + ' ' + td + (tt ? ' ' + tt : '') + ';');
    }
    function hasNativeState(state) {
      return anyControl(set, function (id) { return id.indexOf(state) !== -1; });
    }
    if (hifi.hover && Object.keys(hifi.hover).length) {
      if (hasNativeState('hover')) {
        notes.push('Hover (captured): ' + Object.keys(hifi.hover).map(function (p) {
          return p + ': ' + hifi.hover[p];
        }).join('; ') + '. Set these in the widget Hover state controls.');
      } else {
        var decls = Object.keys(hifi.hover).map(function (p) { return p + ': ' + hifi.hover[p] + ';'; });
        var css = rule(targets.main + ':hover', decls);
        if (transitionDecls.length) {
          css = rule(targets.main, transitionDecls) + '\n' + css;
        }
        gaps.push({
          name: 'Hover state styling',
          reason: 'This widget has no native hover controls for these properties; the values were captured by forcing the :hover state on the source.',
          css: css
        });
      }
    }
    if (hifi.focus && Object.keys(hifi.focus).length) {
      if (hasNativeState('focus')) {
        notes.push('Focus (captured): ' + Object.keys(hifi.focus).map(function (p) {
          return p + ': ' + hifi.focus[p];
        }).join('; ') + '. Set these in the widget Focus state controls.');
      } else {
        var fdecls = Object.keys(hifi.focus).map(function (p) { return p + ': ' + hifi.focus[p] + ';'; });
        gaps.push({
          name: 'Focus state styling',
          reason: 'This widget has no native focus controls for these properties; the values were captured by forcing the :focus state on the source.',
          css: rule(targets.main + ':focus', fdecls)
        });
      }
    }
    return { gaps: gaps, notes: notes };
  }

  var AOS_MAP = {
    'fade-up': 'fadeInUp', 'fade-down': 'fadeInDown', 'fade-left': 'fadeInLeft',
    'fade-right': 'fadeInRight', 'fade-in': 'fadeIn', 'zoom-in': 'zoomIn',
    'zoom-out': 'zoomOut', 'flip-left': 'flipInY', 'flip-right': 'flipInY',
    'flip-up': 'flipInX', 'flip-down': 'flipInX', 'slide-up': 'fadeInUp',
    'slide-down': 'fadeInDown', 'slide-left': 'fadeInLeft', 'slide-right': 'fadeInRight'
  };

  function animationNotes(comp) {
    var notes = [];
    var anim = (comp.hifi && comp.hifi.animation) || null;
    if (!anim) return notes;
    if (anim.aos && anim.aos.animation) {
      var mapped = AOS_MAP[anim.aos.animation];
      if (mapped) {
        notes.push('Entrance animation: the source uses AOS "' + anim.aos.animation + '"' +
          (anim.aos.duration ? ' over ' + anim.aos.duration + ' ms' : '') +
          '. Closest native match: Advanced > Motion Effects > Entrance Animation: ' + mapped +
          '. This is an approximation, AOS triggers on scroll position while Motion Effects triggers on viewport entry.');
      } else {
        notes.push('Entrance animation: the source uses AOS "' + anim.aos.animation + '", which has no close Motion Effects match. Flag it and approximate with the nearest entrance animation.');
      }
    }
    if (anim['animation-name'] && anim['animation-name'] !== 'none') {
      notes.push('CSS animation: the source runs keyframe animation "' + anim['animation-name'] + '"' +
        (anim['animation-duration'] ? ' (' + anim['animation-duration'] + ')' : '') +
        '. Elementor Motion Effects cannot reproduce custom keyframes; the keyframe body was not captured, so this needs hand written Custom CSS or stays an approximation.');
    }
    if (anim.gsap_present_on_page) {
      notes.push('GSAP is loaded on the source page. Any GSAP driven choreography on this element cannot be cloned with native settings; only its resting styles above are rebuilt.');
    }
    return notes;
  }

  /* ---------------------------------------------------------------- */
  /* Element mapping                                                   */
  /* ---------------------------------------------------------------- */
  function mapElement(comp, depth, pack, kb, planNotes) {
    var notes = [];
    var chosen = chooseWidget(comp, pack, notes);
    if (!chosen && comp.type === 'card-group') {
      var patternOld = kb && kb.PATTERNS ? kb.PATTERNS['card-group'] : null;
      return {
        comp: comp, depth: depth, kind: 'pattern', widgetKey: 'card-group',
        title: 'Card Group (container of cards)',
        menuHint: 'Layout > Container, then one inner container per card',
        reason: 'The source repeats near identical sibling blocks, so it is rebuilt as one flex or grid container holding one inner container per card. Static card groups never use the Loop Grid widget.',
        capability: patternOld ? patternOld.structure : 'A container holding one inner container per card; each card carries its own background, border, radius, shadow and padding, with native widgets inside.',
        limitations: patternOld ? patternOld.limits.map(function (l) { return l.name + ': ' + l.description; }) : [],
        native: { content: ['Direction: row with Wrap on (or a Grid container) so the cards reflow per breakpoint.', 'Items Gap: set from the captured gap of the source row.'], style: [], advanced: [] },
        gaps: [], notes: notes
      };
    }
    if (!chosen) {
      // Container fallback (also the path for CONTAINER_TYPES).
      if (!CONTAINER_TYPES[comp.type]) {
        notes.push('No specific native widget matched the captured "' + comp.type +
          '" element, so it is rebuilt as a Flexbox Container with native widgets inside. ' +
          'Interactive or embedded behaviour of the source element is not cloned.');
      }
      var cTargets = cssTargetsFor('container', null, kb);
      var cNative = containerNativeLines(comp, pack);
      var cResponsive = responsiveMapping(comp, 'container',
        pack.container || null, pack, advancedSet(pack));
      return {
        comp: comp, depth: depth, kind: 'container', widgetKey: 'container',
        responsive_gaps: cResponsive.gaps,
        responsive_inherited_skips: cResponsive.inherited_skips,
        title: 'Flexbox Container',
        menuHint: 'Layout > Container',
        reason: REASONS.container,
        capability: 'Controls the layout of its children (direction, justify content, align items, gap, wrap), its own width and min height, background, border, shadow, padding and margin. It holds no text or media content of its own; children carry the content.',
        limitations: containerLimitations(kb),
        native: cNative,
        gaps: gapCss(comp, 'container', null, cTargets)
          .concat(cResponsive.gaps),
        notes: notes.concat(animationNotes(comp))
      };
    }

    var key = chosen.key;
    var entry = chosen.entry;
    var targets = cssTargetsFor(key, entry, kb);
    var advSet = advancedSet(pack);
    var style = styleLines(comp, key, entry, advSet);
    var native = {
      content: contentLines(comp, key),
      style: style.lines,
      advanced: []
    };
    var responsiveResult = responsiveMapping(comp, key, entry,
      pack, advSet);
    responsiveResult.lines.forEach(function (l) {
      if (l.bucket === 'advanced') native.advanced.push(l.text);
      else native.style.push(l.text);
    });
    // Advanced spacing lines were appended to style by styleLines; move them.
    native.style = native.style.filter(function (l) {
      if (l.indexOf('Margin (_margin') === 0 || l.indexOf('Padding (_padding') === 0) {
        native.advanced.push(l.replace(', Advanced)', ')'));
        return false;
      }
      return true;
    });

    var gaps = gapCss(comp, key, entry, targets);
    var states = stateGaps(comp, key, entry, targets);
    gaps = gaps.concat(states.gaps).concat(responsiveResult.gaps);
    var allNotes = notes.concat(states.notes).concat(animationNotes(comp));
    if (key === 'form') {
      allNotes.push('Backend decision needed: decide where submissions go (site inbox email, a CRM, or a webhook) and set it under Actions After Submit. A cloned look does not move the backend.');
      var condLimit = (entry.limitations || []).join(' ');
      if (/[Cc]onditional/.test(condLimit)) {
        allNotes.push('Plugin recommendation: if the rebuilt form needs conditional field logic, the Pro Form widget cannot do it; use a dedicated form plugin (Fluent Forms or Gravity Forms) for that form.');
      }
    }

    return {
      comp: comp, depth: depth, kind: 'widget', widgetKey: key,
      title: entry.title || key,
      menuHint: menuHint(key, entry, kb),
      reason: REASONS[key] || REASONS.container,
      capability: entry.capability || '',
      limitations: entry.limitations || [],
      native: native,
      gaps: gaps,
      responsive_gaps: responsiveResult.gaps,
      responsive_inherited_skips:
        responsiveResult.inherited_skips,
      notes: allNotes
    };
  }

  function containerLimitations(kb) {
    if (kb && kb.CONTAINER && kb.CONTAINER.limits) {
      return kb.CONTAINER.limits.map(function (l) { return l.name + ': ' + l.description; });
    }
    return [
      'Multiple box-shadow layers: the native Box Shadow control holds one layer.',
      'Backdrop filter: no native control blurs what is behind a container.',
      'Clip-path shapes: native controls cannot cut a container into a polygon.'
    ];
  }

  function containerNativeLines(comp, pack) {
    var s = (comp && comp.styles) || {};
    var content = [], style = [], advanced = [];
    var cSet = {};
    ((pack.container && pack.container.controls) || []).forEach(function (c) { cSet[c.i] = c; });
    function hasCtl(id) { return !!cSet[id]; }
    if (has(s['flex-direction']) && hasCtl('flex_direction')) content.push('Direction (flex_direction): ' + s['flex-direction']);
    if (has(s['justify-content']) && hasCtl('flex_justify_content')) content.push('Justify Content (flex_justify_content): ' + s['justify-content']);
    if (has(s['align-items']) && hasCtl('flex_align_items')) content.push('Align Items (flex_align_items): ' + s['align-items']);
    if (has(s.gap) && s.gap !== 'normal' && hasCtl('flex_gap')) content.push('Items Gap (flex_gap): ' + s.gap);
    if (has(s['flex-wrap']) && hasCtl('flex_wrap')) content.push('Wrap (flex_wrap): ' + s['flex-wrap']);
    if (comp && comp.bbox && comp.bbox.width && hasCtl('width')) content.push('Width (width): about ' + comp.bbox.width + 'px at the capture viewport');
    if (has(s['background-color']) && !isTransparent(s['background-color'])) {
      style.push('Background Color: ' + s['background-color']);
    }
    var bgImg = s['background-image'];
    if (has(bgImg) && bgImg !== 'none') {
      if (bgImg.indexOf('gradient') !== -1) {
        style.push('Background: Gradient with the captured colors: ' + bgImg);
      } else {
        var m = bgImg.match(/url\(["']?([^"')]+)["']?\)/);
        style.push('Background Image: ' + (m ? m[1] : bgImg) + ' (upload to the Media Library, set Size: Cover and Position: Center Center unless the source differs)');
      }
    }
    var bw = s['border-top-width'];
    if (has(bw) && bw !== '0px') style.push('Border: ' + bw + ' ' + str(s['border-top-style'] || 'solid') + ' ' + str(s['border-top-color'] || ''));
    if (has(s['border-radius']) && s['border-radius'] !== '0px' && s['border-radius'].indexOf('/') === -1) {
      style.push('Border Radius: ' + s['border-radius']);
    }
    var shadow = s['box-shadow'];
    if (has(shadow) && shadow !== 'none' && splitTopLevel(shadow, ',').length === 1) {
      style.push('Box Shadow: ' + shadow + ' (enter the values in the Box Shadow group)');
    }
    if (has(s.padding) && !isZeroBox(s.padding)) advanced.push('Padding (padding): ' + s.padding);
    if (has(s.margin) && !isZeroBox(s.margin)) advanced.push('Margin (margin): ' + s.margin);
    // Responsive container diffs (K5/K6): only pack-verified
    // responsive controls are named; the rest are gap records
    // attached by the caller.
    if (comp && comp.responsive) {
      var mapping = responsiveMapping(comp, 'container',
        pack.container || null, pack, advancedSet(pack));
      mapping.lines.forEach(function (l) {
        if (l.bucket === 'advanced') advanced.push(l.text);
        else content.push(l.text);
      });
    }
    if (comp && has(comp.text) && !(comp.children && comp.children.length)) {
      content.push('Text inside this container in the source: "' + shortText(comp.text, 120) + '" (place it in a Heading or Text Editor widget inside the container)');
    }
    return { content: content, style: style, advanced: advanced };
  }

  function mapSection(section, pack, kb, planNotes) {
    if (!section || !section.root) {
      return { section: section, container: null, elements: [] };
    }
    var rootMapped = mapElement(section.root, 0, pack, kb, planNotes);
    var container = {
      comp: section.root,
      native: rootMapped.native,
      gaps: rootMapped.gaps,
      responsive_gaps: rootMapped.responsive_gaps || [],
      notes: rootMapped.notes
    };
    var elements = [];
    function walkChildren(comp, depth) {
      (comp.children || []).forEach(function (child) {
        elements.push(mapElement(child, depth, pack, kb, planNotes));
        walkChildren(child, depth + 1);
      });
    }
    walkChildren(section.root, 0);
    return { section: section, container: container, elements: elements };
  }

  function map(blueprint, pack, kb) {
    pack = pack || root.PF_PACK || {};
    kb = kb || root.PF_KNOWLEDGE || null;
    var planNotes = [];
    var page = (blueprint.pages && blueprint.pages[0]) || { sections: [] };
    var sections = (page.sections || []).map(function (s) { return mapSection(s, pack, kb, planNotes); });
    var header = blueprint.header ? mapSection(blueprint.header, pack, kb, planNotes) : null;
    var footer = blueprint.footer ? mapSection(blueprint.footer, pack, kb, planNotes) : null;
    var forms = [];
    function collectForms(mapped) {
      if (!mapped) return;
      mapped.elements.forEach(function (el) {
        if (el.widgetKey === 'form') forms.push(el);
      });
    }
    sections.forEach(collectForms);
    collectForms(header);
    collectForms(footer);
    // Deduplicate notes while keeping order.
    var seen = {};
    planNotes = planNotes.filter(function (n) {
      if (seen[n]) return false;
      seen[n] = 1;
      return true;
    });
    /* K5 aggregate: every responsive gap across the page, so
     * Phase 4 sees the full scoped-CSS decision list. */
    var responsiveGaps = [];
    function collectGaps(mapped) {
      if (!mapped) return;
      (mapped.container.responsive_gaps || []).forEach(
        function (g) { responsiveGaps.push(g); });
      mapped.elements.forEach(function (el) {
        (el.responsive_gaps || []).forEach(function (g) {
          responsiveGaps.push(g);
        });
      });
    }
    sections.forEach(collectGaps);
    collectGaps(header);
    collectGaps(footer);
    return {
      blueprint: blueprint,
      header: header,
      sections: sections,
      footer: footer,
      forms: forms,
      responsive_gaps: responsiveGaps,
      limitations: planNotes
    };
  }

  var PixelForgeMapper = {
    map: map,
    responsiveMapping: responsiveMapping,
    verifiedResponsiveControl: verifiedResponsiveControl,
    mapElement: mapElement,
    mapSection: mapSection,
    chooseWidget: chooseWidget,
    TYPE_TO_WIDGET: TYPE_TO_WIDGET
  };
  root.PixelForgeMapper = PixelForgeMapper;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeMapper;
  }
})(typeof window !== 'undefined' ? window : globalThis);

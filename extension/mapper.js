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

  /* Phase 4 Groups D/E: the CSS translation core (sanitizer,
   * selector construction and validation) loads before this file
   * in popup.html and the prompt-stack injection lists. In Node
   * tests that require mapper.js directly, fall back to requiring
   * the sibling module so the safety contract can never be
   * silently absent. */
  var cssTranslation = root.PixelForgeCssTranslation || null;
  if (!cssTranslation && typeof require === 'function' &&
      typeof module !== 'undefined' && module && module.exports) {
    try { cssTranslation = require('./css-translation.js'); }
    catch (e) { cssTranslation = null; }
  }

  /* Phase 5 Groups B/D: the asset-library core normalizes capture
   * discovery into deduplicated records at mapping time. It loads
   * before this file in popup.html and the prompt-stack injection
   * lists; in Node, fall back to requiring the sibling module. */
  var assetLibrary = root.PixelForgeAssets || null;
  if (!assetLibrary && typeof require === 'function' &&
      typeof module !== 'undefined' && module && module.exports) {
    try { assetLibrary = require('./asset-library.js'); }
    catch (e) { assetLibrary = null; }
  }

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
  /* Pack widget name -> key in the hand-written knowledge base.
   * Phase 3 D3: the generated record's hand_written_overlay (D6) is
   * the primary source; this alias table remains only as the
   * fallback for old/fabricated packs without an overlay, and as
   * the documented name translation (nav-menu->nav pattern,
   * accordion/toggle->faq pattern). */
  var OLD_KB_KEY = { 'nav-menu': 'nav', accordion: 'faq', toggle: 'faq' };
  /* Shared stacks are never placeable widgets (Phase 3 C9). */
  var SHARED_STACKS = { 'common-base': 1, common: 1,
    'common-optimized': 1 };
  /* Component types whose natural widget is a known absence from
   * the baseline inventory (Phase 3 C10, owner decision D4). */
  var ABSENCE_TYPES = {
    'product-listing': 'woocommerce-widgets-not-in-baseline',
    'product-grid': 'woocommerce-widgets-not-in-baseline',
    shop: 'woocommerce-widgets-not-in-baseline',
    breadcrumbs: 'breadcrumbs'
  };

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
  function trim(v) { return str(v).replace(/^\s+|\s+$/g, ''); }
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

  /* Phase 3 D3: single knowledge access path. Every knowledge value
   * the mapper uses comes through here with provenance attached:
   * generated pack record first, its hand_written_overlay (D6) for
   * inner classes/menu paths, the raw hand-written base only as a
   * fallback for packs without an overlay. Pack control existence
   * wins for availability; conflicts ride along named (D2). */
  function knowledgeFor(packName, pack, kb) {
    var entry = pack && pack.widgets ? pack.widgets[packName] : null;
    var overlay = entry && entry.hand_written_overlay;
    var provenance = [];
    if (entry) {
      provenance.push('pack record "' + packName + '"' +
        (pack.identity ? ' (' + pack.identity.pack_version + ')' : ''));
    }
    var targets = {};
    var menuPath = null;
    if (overlay) {
      provenance.push(overlay.source);
      Object.keys(overlay.css_targets || {}).forEach(function (slot) {
        targets[slot] = overlay.css_targets[slot];
      });
      if (overlay.menu_path) menuPath = overlay.menu_path;
    } else {
      var old = oldKbEntry(packName, kb);
      if (old && old.css_targets) {
        provenance.push('hand-written knowledge base (fallback, ' +
          'no generated overlay in this pack)');
        Object.keys(old.css_targets).forEach(function (slot) {
          targets[slot] = {
            target: old.css_targets[slot],
            verification: {
              status: 'hand-written-unverified',
              evidence: 'Inferred',
              note: 'No generated overlay verification in this pack.'
            }
          };
        });
      }
      if (old && old.menu_path) {
        menuPath = { value: old.menu_path, verification: {
          status: 'hand-written-unverified', evidence: 'Inferred' } };
      }
    }
    if (!Object.keys(targets).length) {
      var base = cssTranslation
        ? cssTranslation.flavourBase(entry &&
            entry.advanced_selector_target)
        : 'selector';
      ['root', 'main', 'shadow'].forEach(function (slot) {
        targets[slot] = { target: base, verification: {
          status: entry ? 'pack-note-supported' : 'Not Detected',
          evidence: entry ? 'Source' : 'Not Detected',
          note: 'Selector target flavour from the pack record.'
        } };
      });
      if (entry) {
        provenance.push('selector flavour "' +
          (entry.advanced_selector_target || 'none') +
          '" from pack record');
      }
    }
    return {
      name: packName,
      entry: entry || null,
      profile: entry && entry.profile ? entry.profile : null,
      overlay: overlay || null,
      css_targets: targets,
      menu_path: menuPath,
      conflicts: (entry && entry.knowledge_conflicts) || [],
      provenance: provenance
    };
  }

  function cssTargetsFor(packName, packEntry, kb, pack) {
    var knowledge = knowledgeFor(packName,
      pack || { widgets: packEntry ? (function () {
        var w = {}; w[packName] = packEntry; return w;
      })() : {} }, kb);
    var out = {};
    Object.keys(knowledge.css_targets).forEach(function (slot) {
      out[slot] = knowledge.css_targets[slot].target;
    });
    return out;
  }
  function menuHint(packName, packEntry, kb, pack) {
    var knowledge = knowledgeFor(packName,
      pack || { widgets: packEntry ? (function () {
        var w = {}; w[packName] = packEntry; return w;
      })() : {} }, kb);
    if (knowledge.menu_path) return knowledge.menu_path.value;
    if (!packEntry) return 'Layout > Container';
    return 'Elements panel, search "' + (packEntry.title || packName) + '"' +
      (packEntry.pro ? ' (Elementor Pro)' : '');
  }

  /* Limitations are structured records in the generated pack
   * ({text, source}); older/fabricated packs may carry strings. */
  function limitationTexts(entry) {
    return ((entry && entry.limitations) || []).map(function (l) {
      return typeof l === 'string' ? l : (l.text || '');
    }).filter(Boolean);
  }

  function absenceRecordFor(comp, pack) {
    var name = ABSENCE_TYPES[comp && comp.type];
    if (!name) return null;
    var records = pack && pack.absence_records &&
      pack.absence_records.records;
    if (records) {
      for (var i = 0; i < records.length; i++) {
        if (records[i].name === name) return records[i];
      }
    }
    /* Fabricated/old pack without absence records: still honest. */
    return {
      name: name, status: 'not-in-baseline',
      capability: 'Not Detected', controls: [], limitations: [],
      evidence: 'Not Detected', confidence: 'Not Detected',
      fallback: 'Rebuild as a container pattern with native ' +
        'widgets; never fabricate a profile for the absent widget.',
      route_around: 'container-pattern-or-addon-discussion'
    };
  }

  /* ---------------------------------------------------------------- */
  /* Widget choice with whitelist validation                           */
  /* ---------------------------------------------------------------- */
  /* ---------------------------------------------------------------- */
  /* Phase 3 Groups E-F: Widget Capability Decision Matrix             */
  /*                                                                   */
  /* E3 native control coverage index, E4 pattern catalogue, E5        */
  /* confidence rules, F2 candidate generation from captured           */
  /* evidence, F1 six-step decision records, E2 capability claim       */
  /* traceability, F8 evidence-derived reasons. Design:                */
  /* schemas/README.md "Phase 3 Groups E-F". Baseline pack facts are   */
  /* unverified for the target until target evidence exists (8.3);     */
  /* no widget capability is claimed without a profile reference.      */
  /* ---------------------------------------------------------------- */

  /* E3: v4 section 9.2 property families. A family is "covered" only
   * when a control id in the record matches the documented pattern;
   * otherwise "not-detected" (metadata alone shows no such control),
   * never a claim the widget cannot do it another way. */
  var COVERAGE_FAMILIES = {
    'width-height': /(^|_)(width|height|min_height|max_width|boxed_width|space)$|_width$|_height$/,
    'padding-margin': /padding|margin/,
    gap: /(^|_)(gap|gaps|space_between|column_gap|row_gap)$|_gap$/,
    alignment: /align|justify_content|align_items|align_content/,
    typography: /typography|font_family|font_size|font_weight|line_height|letter_spacing/,
    color: /color/,
    background: /background/,
    'border-radius': /border|radius/,
    shadow: /shadow/,
    position: /(^|_)(position|sticky|z_index|offset)/,
    'responsive-visibility': /^hide_(desktop|tablet|mobile)$|visibility/,
    'hover-focus': /hover|focus/,
    'motion-transition': /motion_fx|animation|transition|transform|sticky/
  };
  var COVERAGE_DERIVATION = 'control-id-patterns over pack records ' +
    '(Phase 3 E3); covered means a matching control id exists in ' +
    'the record, not-detected means control metadata alone shows ' +
    'none';

  function coverageForControls(controls) {
    var families = {};
    Object.keys(COVERAGE_FAMILIES).forEach(function (family) {
      var pattern = COVERAGE_FAMILIES[family];
      var ids = [];
      var responsive = [];
      (controls || []).forEach(function (c) {
        if (!pattern.test(c.i)) return;
        ids.push(c.i);
        if (c.r || /_(tablet|mobile|laptop|widescreen)$/.test(c.i) ||
            RESPONSIVE_ALLOWLIST[c.i]) responsive.push(c.i);
      });
      families[family] = {
        status: ids.length ? 'covered' : 'not-detected',
        controls: ids,
        responsive_controls: responsive,
        derivation: COVERAGE_DERIVATION
      };
    });
    return families;
  }

  /* Deterministic: same pack in, deep-equal index out. Generated at
   * mapping time from the loaded pack so it cannot drift from the
   * pack it describes; the Advanced stack is indexed once and merged
   * by reference, not copied per widget. */
  function buildCoverageIndex(pack) {
    pack = pack || {};
    var widgets = {};
    Object.keys(pack.widgets || {}).sort().forEach(function (name) {
      widgets[name] = coverageForControls(pack.widgets[name].controls);
    });
    return {
      derivation: COVERAGE_DERIVATION,
      evidence: 'Inferred',
      pack_version: pack.identity ? pack.identity.pack_version : null,
      families: Object.keys(COVERAGE_FAMILIES),
      widgets: widgets,
      container: coverageForControls(
        pack.container && pack.container.controls),
      advanced_shared: coverageForControls(
        pack.advanced_shared && pack.advanced_shared.controls)
    };
  }

  /* E4: combination / container pattern catalogue, extending the D5
   * pattern profiles (card-group, faq, nav in the loader). Structure
   * descriptions are original words; every named widget is a
   * whitelist slug checked again at decision time. No entry uses the
   * HTML widget or locks content into CSS. content_dynamism states
   * the Loop Grid rule property (v4 8.5): static patterns never name
   * Loop Grid. */
  var PATTERN_CATALOGUE = [
    { name: 'card-grid', title: 'Card Grid (container of cards)',
      structure: 'One flex (wrap, gap) or grid container holding one inner container per card; each card carries its own background, border, radius, shadow and padding with native widgets inside.',
      widgets: ['heading', 'text-editor', 'image', 'button'],
      editable_content: 'Every card title, text, image and link stays in native widget fields inside its card container.',
      limits: ['Equal-height media areas with different image ratios crop differently.',
        'A whole-card link conflicts with separate inner buttons.'],
      evidence_source: 'hand-written pattern profile "card-group" (D5) plus v4 8.6 card grid row',
      content_dynamism: 'static' },
    { name: 'hero-overlay', title: 'Hero (parent container background/overlay + nested content)',
      structure: 'Parent container owns the background image or colour and any overlay; a nested content container holds Heading, Text Editor and Button widgets.',
      widgets: ['heading', 'text-editor', 'button'],
      editable_content: 'Headline, supporting text and call to action stay in native widget fields; only the background lives on the container.',
      limits: ['Overlay gradients beyond the container background controls become a Custom CSS gap.'],
      evidence_source: 'v4 8.6 hero row plus container profile (D5)',
      content_dynamism: 'static' },
    { name: 'pill-badge', title: 'Pill / Badge (small container)',
      structure: 'A small container with pill radius and padding holding one Heading or Text Editor widget; a Button without a link is the alternative when button styling must match.',
      widgets: ['heading', 'text-editor', 'button'],
      editable_content: 'The badge label stays in a native text field.',
      limits: ['No native badge widget is claimed; the shape is container radius plus padding.'],
      evidence_source: 'v4 8.6 pill/badge row',
      content_dynamism: 'static' },
    { name: 'pricing-composition', title: 'Pricing Composition (container of price cards)',
      structure: 'A row/grid container holding one inner container per plan; each plan is a Price Table widget where its capability matches, otherwise Heading, price Text, Icon List and Button widgets composed per card.',
      widgets: ['price-table', 'heading', 'text-editor', 'icon-list', 'button'],
      editable_content: 'Plan names, prices, feature lists and buttons stay in native fields per card.',
      limits: ['Highlighted-plan scaling or overlap beyond container settings becomes a Custom CSS gap.'],
      evidence_source: 'v4 8.6 pricing table row (documented custom Container composition)',
      content_dynamism: 'static' },
    { name: 'icon-text-rows', title: 'Icon + Text Rows (repeated row containers)',
      structure: 'A column container of row containers; each row pairs an Icon or Icon Box with Heading/Text widgets, repeated per captured row.',
      widgets: ['icon', 'icon-box', 'heading', 'text-editor'],
      editable_content: 'Each row icon and text stays editable in its own widgets.',
      limits: ['Exact icon glyphs depend on the target icon library; closest match is chosen by the builder.'],
      evidence_source: 'v4 8.4 control combination check over pack icon/icon-box profiles',
      content_dynamism: 'static' },
    { name: 'image-caption', title: 'Image with Caption',
      structure: 'Image widget with its caption field, or an inner container pairing the Image widget with a Text Editor caption when the caption needs its own styling.',
      widgets: ['image', 'text-editor'],
      editable_content: 'Image, alt text and caption stay in native fields.',
      limits: ['Caption overlays positioned over the image beyond native caption placement become a Custom CSS gap.'],
      evidence_source: 'pack image profile plus v4 8.6 responsive image row',
      content_dynamism: 'static' },
    { name: 'button-group', title: 'Button Group (row container of Buttons)',
      structure: 'A row container with gap and wrap holding one Button widget per captured call to action.',
      widgets: ['button'],
      editable_content: 'Each label and link stays in its Button widget.',
      limits: ['Joined/segmented button borders become a Custom CSS gap.'],
      evidence_source: 'v4 8.4 control combination check over the pack button profile',
      content_dynamism: 'static' },
    { name: 'footer-columns', title: 'Footer Columns (Theme Builder footer guide structure)',
      structure: 'Footer container holding one inner container per column (logo/text, link lists, contact, newsletter form where captured), built as a Theme Builder footer; no template is created automatically.',
      widgets: ['heading', 'text-editor', 'icon-list', 'image', 'form', 'social-icons'],
      editable_content: 'Column headings, links and text stay in native fields; menus stay real WordPress menus.',
      limits: ['Theme Builder availability is unverified for the target until declared or detected.'],
      evidence_source: 'v4 8.5 Theme Builder rule plus 8.6 footer row',
      content_dynamism: 'static' },
    { name: 'nested-menu-approximation', title: 'Nested Menu Approximation (documented)',
      structure: 'Nav Menu widget rendering a real WordPress menu, with dropdown columns approximated by nested menu items; the full mega-menu panel layout is not reproduced.',
      widgets: ['nav-menu'],
      editable_content: 'Menu items stay editable under Appearance, Menus.',
      limits: ['Multi-column mega panels, images and featured blocks inside the dropdown are not reproduced by this approximation.'],
      evidence_source: 'v4 8.6 mega menu row (otherwise documented nested menu approximation)',
      content_dynamism: 'static' },
    { name: 'menu-link-list', title: 'Menu Link List (container of Buttons, no Pro Nav Menu)',
      structure: 'A row or column container holding one Button widget per captured menu item, each label and link editable in its Button widget; dropdown columns are approximated by nested containers of Buttons where captured.',
      widgets: ['button'],
      editable_content: 'Each menu label and link stays editable in its Button widget. Items are not driven by a WordPress menu, so menu edits happen per Button.',
      limits: ['No Appearance, Menus integration and no native mobile hamburger toggle; the collapse behaviour must be approximated with responsive visibility or accepted as a stacked list.', 'Dropdown behaviour is not reproduced by Buttons alone.'],
      evidence_source: 'v4 8.6 navigation row plus J1 Pro gating: documented free alternative when the Pro Nav Menu widget is not available on the target',
      content_dynamism: 'static' },
    { name: 'generic-content-stack', title: 'Generic Content Stack (Container + Heading/Text/Image/Button)',
      structure: 'A clear Flexbox Container holding Heading, Text Editor, Image and Button widgets in the captured order; the low-confidence safe structure (v4 8.5).',
      widgets: ['heading', 'text-editor', 'image', 'button'],
      editable_content: 'All captured text, media and links stay in native widget fields.',
      limits: ['Specialized behaviour of the source element (tabs, slider, filtering) is not cloned by this structure.'],
      evidence_source: 'v4 8.5 low-confidence rule',
      content_dynamism: 'either' }
  ];
  function patternByName(name) {
    for (var i = 0; i < PATTERN_CATALOGUE.length; i++) {
      if (PATTERN_CATALOGUE[i].name === name) return PATTERN_CATALOGUE[i];
    }
    return null;
  }

  /* E5: confidence is derived from recorded inputs, never asserted
   * per widget. Rule table: schemas/README.md E5. Target-unverified
   * caps at Medium; partial coverage, absence, untraceable claims,
   * Low classification or a relied-on conflict force Low, whose
   * consequence is the generic structure preference (v4 8.5). */
  function deriveConfidence(inputs) {
    inputs = inputs || {};
    var reasons = [];
    var level;
    if (inputs.profile_coverage === 'none' &&
        inputs.classification === 'Not Detected') {
      level = 'Not Detected';
      reasons.push('no profile and no captured classification evidence');
    } else if (inputs.target_availability === 'known-absent') {
      level = 'Low';
      reasons.push('needed target support declared absent; the ' +
        'choice is not assumed available on the target');
    } else if (inputs.profile_coverage === 'partial' ||
        inputs.profile_coverage === 'absence' ||
        inputs.traceability === 'untraceable-claim' ||
        inputs.classification === 'Low' ||
        inputs.conflict === true) {
      level = 'Low';
      if (inputs.profile_coverage === 'partial') {
        reasons.push('partial-coverage profile');
      }
      if (inputs.profile_coverage === 'absence') {
        reasons.push('absence record: capability Not Detected');
      }
      if (inputs.traceability === 'untraceable-claim') {
        reasons.push('a capability claim could not be traced');
      }
      if (inputs.classification === 'Low') {
        reasons.push('capture classification confidence is Low');
      }
      if (inputs.conflict === true) {
        reasons.push('knowledge conflict on a relied-on field');
      }
    } else if (inputs.target_conflict === true) {
      /* I3/J: detected and declared sources disagree; the winning
       * source is cited and the loser stays visible, so confidence
       * is capped at Medium instead of High. */
      level = 'Medium';
      reasons.push('target sources conflict; decision rests on ' +
        'the winning source with the losing source still visible');
    } else if (inputs.target_availability === 'verified' ||
        inputs.target_availability === 'declared' ||
        inputs.target_availability === 'declared-and-detected') {
      level = 'High';
      reasons.push('full-coverage profile, traced claims, target ' +
        inputs.target_availability);
    } else {
      level = 'Medium';
      reasons.push('full-coverage profile and traced claims; target ' +
        'availability unverified caps confidence at Medium');
    }
    return {
      level: level,
      reasons: reasons,
      consequence: level === 'Low' || level === 'Not Detected'
        ? 'prefer generic Container + Heading/Text/Image/Button ' +
          'structure over a specialized widget (v4 8.5), unless no ' +
          'generic structure can carry the behaviour'
        : 'specialized choice stands' +
          (level === 'Medium'
            ? ' with target dependence flagged unverified' : '')
    };
  }

  /* ---------------------------------------------------------------- */
  /* Phase 3 Group H: target environment model and ask-and-label       */
  /* (G8, v4 8.3; owner decisions D2 ask-and-label half, D7 local      */
  /* persistence). Design: schemas/README.md Groups G-H. Detection     */
  /* is Group I: nothing here produces a detected fact, and a          */
  /* declaration claiming detection is rejected. Declared facts are   */
  /* labelled user-declared forever, never upgraded. Baseline pack     */
  /* values live under `baseline`, unverified for the target.          */
  /* ---------------------------------------------------------------- */
  var TARGET_MODES = ['widescreen', 'desktop', 'laptop',
    'tablet_extra', 'tablet', 'mobile_extra', 'mobile'];
  var TARGET_PROFILE_KEY = 'pixelforge.targetProfile.v1';

  function unknownTargetField() {
    return { value: null, source: 'not-detected',
      evidence: 'Not Detected', confidence: 'Not Detected',
      date: null };
  }
  function declaredTargetField(value, date) {
    return { value: value, source: 'user-declared',
      evidence: 'Inferred', confidence: 'Medium', date: date };
  }
  function baselineTargetInfo(pack) {
    var env = (pack && pack.identity &&
      pack.identity.baseline_environment) || {};
    var modes = (pack && pack.breakpoints &&
      pack.breakpoints.modes) || {};
    var bps = {};
    TARGET_MODES.forEach(function (mode) {
      if (modes[mode]) {
        bps[mode] = { enabled: !!modes[mode].is_enabled,
          value: modes[mode].value === undefined
            ? null : modes[mode].value };
      }
    });
    return {
      pack_version: pack && pack.identity
        ? pack.identity.pack_version : null,
      elementor_version: env.elementor || null,
      elementor_pro_version: env.elementor_pro || null,
      enabled_breakpoints: bps,
      /* Baseline facts from pack provenance: the dump environment
       * had Pro, so its Custom CSS and Theme Builder existed there.
       * That says nothing about any target. */
      custom_css: env.elementor_pro ? 'available' : 'unknown',
      theme_builder: env.elementor_pro ? 'available' : 'unknown',
      /* J5: baseline Atomic provenance is dump-environment history
       * (experiment active, builds classic). It is never the
       * target editor state. */
      atomic_experiment: env.atomic_experiment || null,
      editor_model: 'classic containers and widgets (baseline ' +
        'whitelist); Atomic experiment state in the dump ' +
        'environment is provenance only',
      baseline_status: 'unverified-for-target',
      evidence: 'Source'
    };
  }
  function compareVersions(a, b) {
    function parts(v) {
      return String(v).split(/[-+]/)[0].split('.')
        .map(function (x) { return parseInt(x, 10) || 0; });
    }
    var pa = parts(a), pb = parts(b);
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d < 0 ? -1 : 1;
    }
    return 0;
  }

  /* H5: baseline-versus-target drift. Records and plain warnings;
   * baseline data is never adjusted to match the target. */
  function compareTargetToBaseline(record, pack) {
    var baseline = baselineTargetInfo(pack);
    var fields = (record && record.fields) || {};
    function val(name) {
      return fields[name] ? fields[name].value : null;
    }
    var records = [];
    var warnings = [];
    function drift(kind, detail, warning, evidence) {
      records.push({ kind: kind, detail: detail,
        evidence: evidence || 'Inferred' });
      if (warning) warnings.push(warning);
    }
    var ev = val('elementor_version');
    if (ev && baseline.elementor_version) {
      var c = compareVersions(ev, baseline.elementor_version);
      drift('elementor-version',
        'declared Elementor ' + ev + ' versus baseline ' +
        baseline.elementor_version + ' (' +
        (c < 0 ? 'older' : c > 0 ? 'newer' : 'same') + ')',
        c < 0 ? 'Target Elementor ' + ev + ' is older than the ' +
          'Knowledge Pack baseline ' + baseline.elementor_version +
          '; controls added after ' + ev + ' may not exist on the ' +
          'target. Verify each widget on the destination site.'
          : c > 0 ? 'Target Elementor ' + ev + ' is newer than ' +
            'the Knowledge Pack baseline ' +
            baseline.elementor_version + '; baseline profiles may ' +
            'miss newer controls, but nothing baseline is assumed ' +
            'removed.'
            : null);
    }
    var pro = val('elementor_pro');
    if (pro === 'absent') {
      drift('elementor-pro-absent',
        'Elementor Pro declared absent; baseline environment had ' +
        'Pro ' + (baseline.elementor_pro_version || 'present'),
        'Elementor Pro is declared absent on the target: Pro ' +
        'widgets, Custom CSS, Motion Effects and Theme Builder ' +
        'instructions in this plan need a native free alternative, ' +
        'an addon discussion, or Pro added. They are not assumed ' +
        'available.');
    } else if (pro === 'present') {
      var pv = val('elementor_pro_version');
      if (pv && baseline.elementor_pro_version) {
        var pc = compareVersions(pv, baseline.elementor_pro_version);
        drift('elementor-pro-version',
          'declared Elementor Pro ' + pv + ' versus baseline ' +
          baseline.elementor_pro_version + ' (' +
          (pc < 0 ? 'older' : pc > 0 ? 'newer' : 'same') + ')',
          pc < 0 ? 'Target Elementor Pro ' + pv + ' is older ' +
            'than the baseline ' + baseline.elementor_pro_version +
            '; newer Pro controls may not exist on the target.'
            : null);
      }
    }
    (val('unavailable_widgets') || []).forEach(function (name) {
      var inBaseline = !!(pack && pack.widgets && pack.widgets[name]);
      drift('widget-declared-unavailable',
        'widget "' + name + '" declared unavailable on the target' +
        (inBaseline ? '; it exists in the baseline inventory'
          : '; it is not in the baseline inventory either'),
        inBaseline ? 'Widget "' + name + '" exists in the ' +
          'baseline pack but is declared unavailable on the ' +
          'target; do not plan on it there.' : null);
    });
    var tbps = val('enabled_breakpoints');
    if (tbps) {
      TARGET_MODES.forEach(function (mode) {
        var t = tbps[mode];
        var b = baseline.enabled_breakpoints[mode];
        if (!t || !b) return;
        if (!!t.enabled !== !!b.enabled) {
          drift('breakpoint-enablement',
            mode + ' declared ' + (t.enabled ? 'enabled' : 'disabled') +
            ' on the target; baseline ' +
            (b.enabled ? 'enabled' : 'disabled'),
            'Breakpoint "' + mode + '" is ' +
            (t.enabled ? 'enabled on the target but disabled in ' +
              'the baseline model' : 'disabled on the target but ' +
              'enabled in the baseline model') +
            '; per-device settings for it follow the declared ' +
            'target state, not the baseline.');
        } else if (t.enabled && t.value !== null &&
            b.value !== null && t.value !== b.value) {
          drift('breakpoint-value',
            mode + ' declared at ' + t.value + 'px; baseline ' +
            b.value + 'px',
            'Breakpoint "' + mode + '" is declared at ' + t.value +
            'px on the target, not the baseline ' + b.value +
            'px; check responsive values against the target width.');
        }
      });
    }
    ['custom_css', 'theme_builder'].forEach(function (name) {
      var v = val(name);
      var label = name === 'custom_css' ? 'Custom CSS'
        : 'Theme Builder';
      if (v === 'unavailable') {
        drift(name.replace('_', '-') + '-unavailable',
          label + ' declared unavailable; baseline environment ' +
          'had it available',
          label + ' is declared unavailable on the target: ' +
          (name === 'custom_css'
            ? 'Custom CSS gap blocks cannot be pasted there; ' +
              'each gap needs a native alternative or an addon ' +
              'discussion instead.'
            : 'header/footer Theme Builder instructions cannot ' +
              'be followed as written on the target.'));
      } else if (v === 'available' && pro === 'absent') {
        drift(name.replace('_', '-') + '-without-pro',
          label + ' declared available while Elementor Pro is ' +
          'declared absent',
          label + ' is declared available without Elementor Pro; ' +
          'that can happen through an addon or theme, so verify ' +
          'where it actually lives on the target before relying ' +
          'on it.');
      }
    });
    /* J5: Atomic target state is a warning, never a setting
     * recommendation. Baseline Atomic provenance is cited as
     * history only and never confused with the target state. */
    var editorMode = val('editor_mode');
    if (editorMode && /atomic|mixed/.test(editorMode)) {
      var editorSource = fields.editor_mode
        ? fields.editor_mode.source : 'not-detected';
      drift('editor-mode-atomic',
        'target editor mode is "' + editorMode + '" (' +
        editorSource + '); PixelForge plans classic containers ' +
        'and widgets. Baseline pack provenance: the dump ' +
        'environment had the Atomic experiment active while its ' +
        'builds were classic; that is baseline history, not the ' +
        'target state',
        'Atomic editor warning: target evidence indicates the ' +
        'Atomic editor (' + editorMode + ', ' + editorSource +
        '), but PixelForge plans classic Elementor containers ' +
        'and widgets and does not recommend Atomic widgets. ' +
        'Treat this plan as a classic-editor build guide and ' +
        'check every widget against the target editor. ' +
        'PixelForge does not recommend changing any site ' +
        'setting.',
        editorSource === 'detected' ? 'Measured' : 'Inferred');
    }
    return {
      status: records.length ? 'drift-recorded'
        : 'no-drift-from-declared-facts',
      records: records, warnings: warnings
    };
  }

  function emptyTargetFields() {
    return {
      elementor_version: unknownTargetField(),
      elementor_pro: { value: 'unknown', source: 'not-detected',
        evidence: 'Not Detected', confidence: 'Not Detected',
        date: null },
      elementor_pro_version: unknownTargetField(),
      available_widgets: unknownTargetField(),
      unavailable_widgets: unknownTargetField(),
      experiments: unknownTargetField(),
      enabled_breakpoints: unknownTargetField(),
      third_party_widgets: unknownTargetField(),
      custom_css: { value: 'unknown', source: 'not-detected',
        evidence: 'Not Detected', confidence: 'Not Detected',
        date: null },
      theme_builder: { value: 'unknown', source: 'not-detected',
        evidence: 'Not Detected', confidence: 'Not Detected',
        date: null },
      features: unknownTargetField(),
      /* I5/J5: declared atomic/classic, detected observed modes,
       * or unknown (classic plan is then an unverified
       * assumption, labelled as such). */
      editor_mode: { value: 'unknown', source: 'not-detected',
        evidence: 'Not Detected', confidence: 'Not Detected',
        date: null }
    };
  }

  /* H2: plain-control declaration contract. Whole-input rejection
   * with recorded reasons (Phase 2 ladder pattern); unknown is the
   * default for every field; declared is never upgraded. */
  function parseTargetDeclaration(input, options) {
    options = options || {};
    input = input || {};
    var errors = [];
    var warnings = [];
    var date = options.now || new Date().toISOString();
    if (input.source === 'detected' || input.evidence === 'Source' &&
        input.source && input.source !== 'user-declared' &&
        input.source !== 'fabricated-test-record') {
      errors.push('a declaration cannot claim detected/Source ' +
        'evidence; detection is a separate, later step (Group I) ' +
        'and declared facts stay labelled user-declared');
    }
    function versionField(raw, label) {
      if (raw === undefined || raw === null || raw === '' ||
          raw === 'unknown') return null;
      var v = String(raw).trim();
      if (!/^\d+(\.\d+){1,3}([-+][0-9A-Za-z.-]+)?$/.test(v)) {
        errors.push(label + ' "' + v + '" is not a parseable ' +
          'version (expected digits and dots, for example 3.25.1)');
        return null;
      }
      return v;
    }
    function choiceField(raw, allowed, label) {
      if (raw === undefined || raw === null || raw === '') {
        return 'unknown';
      }
      var v = String(raw).trim().toLowerCase();
      if (allowed.indexOf(v) === -1) {
        errors.push(label + ' "' + raw + '" is not one of ' +
          allowed.join(', '));
        return 'unknown';
      }
      return v;
    }
    var elementorVersion = versionField(
      input.elementor_version, 'Elementor version');
    var pro = choiceField(input.elementor_pro || input.pro,
      ['present', 'absent', 'unknown'], 'Elementor Pro');
    var proVersion = versionField(
      input.elementor_pro_version, 'Elementor Pro version');
    if (proVersion && pro !== 'present') {
      errors.push('an Elementor Pro version was given but Pro is ' +
        'declared "' + pro + '"; declare Pro present or clear ' +
        'the version');
    }
    var customCss = choiceField(input.custom_css,
      ['available', 'unavailable', 'unknown'], 'Custom CSS');
    var themeBuilder = choiceField(input.theme_builder,
      ['available', 'unavailable', 'unknown'], 'Theme Builder');
    var mega = choiceField(input.mega_menu ||
      (input.features && input.features.mega_menu),
      ['available', 'unavailable', 'unknown'], 'Mega menu');
    var editorMode = choiceField(input.editor_mode,
      ['atomic', 'classic', 'unknown'], 'Editor mode');
    /* Breakpoints: unknown, {mobile: 767} shorthand, or a mode map
     * {mobile: {enabled: true, value: 767}}. */
    var breakpoints = null;
    var rawBps = input.enabled_breakpoints;
    if (rawBps !== undefined && rawBps !== null &&
        rawBps !== 'unknown' && rawBps !== '') {
      if (typeof rawBps !== 'object' || Array.isArray(rawBps)) {
        errors.push('enabled breakpoints must be unknown or a ' +
          'mode map such as {mobile: 767, tablet: 1024}');
      } else {
        breakpoints = {};
        Object.keys(rawBps).forEach(function (mode) {
          if (TARGET_MODES.indexOf(mode) === -1) {
            errors.push('unknown breakpoint mode "' + mode +
              '"; known modes are ' + TARGET_MODES.join(', '));
            return;
          }
          var entry = rawBps[mode];
          var enabled, value;
          if (typeof entry === 'number') {
            enabled = true; value = entry;
          } else if (entry && typeof entry === 'object') {
            enabled = entry.enabled !== false;
            value = entry.value === undefined ? null : entry.value;
          } else if (entry === false || entry === 'disabled') {
            enabled = false; value = null;
          } else {
            errors.push('breakpoint "' + mode + '" has an ' +
              'unreadable value; use a pixel number or ' +
              '{enabled, value}');
            return;
          }
          if (mode === 'desktop') {
            breakpoints[mode] = { enabled: true, value: null };
            return;
          }
          if (enabled && (typeof value !== 'number' ||
              !isFinite(value) || Math.floor(value) !== value)) {
            errors.push('breakpoint "' + mode + '" is enabled ' +
              'without a whole-pixel value');
            return;
          }
          if (enabled && (value < 200 || value > 4000)) {
            errors.push('breakpoint "' + mode + '" value ' +
              value + 'px is outside the plausible 200-4000px ' +
              'range');
            return;
          }
          breakpoints[mode] = { enabled: enabled,
            value: enabled ? value : null };
        });
        /* Ordering: max-width modes strictly narrow; widescreen is
         * a min-width layer above them. Duplicates are impossible
         * sets, rejected whole. */
        var chain = ['laptop', 'tablet_extra', 'tablet',
          'mobile_extra', 'mobile'].filter(function (m) {
            return breakpoints[m] && breakpoints[m].enabled;
          });
        for (var i = 1; i < chain.length; i++) {
          if (breakpoints[chain[i]].value >=
              breakpoints[chain[i - 1]].value) {
            errors.push('breakpoint values are out of order: ' +
              chain[i] + ' (' + breakpoints[chain[i]].value +
              'px) must be narrower than ' + chain[i - 1] + ' (' +
              breakpoints[chain[i - 1]].value + 'px)');
          }
        }
        if (breakpoints.widescreen &&
            breakpoints.widescreen.enabled && chain.length &&
            breakpoints.widescreen.value <=
              breakpoints[chain[0]].value) {
          errors.push('widescreen (' +
            breakpoints.widescreen.value + 'px, min-width) must ' +
            'sit above the widest max-width breakpoint ' +
            chain[0] + ' (' + breakpoints[chain[0]].value + 'px)');
        }
        if (!Object.keys(breakpoints).length) breakpoints = null;
      }
    }
    /* J3: a declared breakpoint map states what the user said;
     * omitted modes are not declared, not disabled, unless the
     * declaration explicitly claims completeness. */
    var breakpointsComplete =
      input.enabled_breakpoints_complete === true;
    if (breakpoints && breakpointsComplete) {
      TARGET_MODES.forEach(function (mode) {
        if (mode !== 'desktop' && !breakpoints[mode]) {
          breakpoints[mode] = { enabled: false, value: null };
        }
      });
    }
    function slugList(raw, label) {
      if (raw === undefined || raw === null) return null;
      if (!Array.isArray(raw)) {
        errors.push(label + ' must be a list of widget slugs');
        return null;
      }
      var out = [];
      raw.forEach(function (name) {
        var slug = String(name).trim();
        if (!/^[a-z0-9][a-z0-9_-]*$/.test(slug)) {
          errors.push(label + ' entry "' + name + '" is not a ' +
            'widget slug');
        } else if (out.indexOf(slug) === -1) out.push(slug);
      });
      return out.length ? out : null;
    }
    var availableWidgets = slugList(input.available_widgets,
      'available widgets');
    var unavailableWidgets = slugList(input.unavailable_widgets,
      'unavailable widgets');
    (availableWidgets || []).forEach(function (name) {
      if ((unavailableWidgets || []).indexOf(name) !== -1) {
        errors.push('widget "' + name + '" is declared both ' +
          'available and unavailable');
      }
    });
    var thirdParty = slugList(input.third_party_widgets,
      'third-party widgets');
    /* I4: full registry only from a user-provided export: slug
     * list only, no settings/licence/user data. Labelled
     * user-provided, never detected. */
    var registryExport = null;
    if (input.widget_registry_export !== undefined &&
        input.widget_registry_export !== null) {
      var rawExport = input.widget_registry_export;
      if (!rawExport || typeof rawExport !== 'object' ||
          Array.isArray(rawExport) ||
          rawExport.format !== 'slug-list' ||
          !Array.isArray(rawExport.widgets)) {
        errors.push('widget registry export must be ' +
          '{format: "slug-list", widgets: [slugs]} with slug ' +
          'strings only');
      } else if (rawExport.widgets.length > 500) {
        errors.push('widget registry export has more than 500 ' +
          'slugs; refusing an unbounded registry claim');
      } else {
        var exportSlugs = slugList(rawExport.widgets,
          'widget registry export');
        if (exportSlugs) {
          registryExport = { format: 'slug-list',
            widgets: exportSlugs,
            source: 'user-provided-export',
            evidence: 'Inferred', confidence: 'Medium',
            date: date,
            detail: 'registry claimed by a user-provided slug ' +
              'list; it can be stale or from another site and ' +
              'was not detected on the target' };
          (unavailableWidgets || []).forEach(function (name) {
            if (exportSlugs.indexOf(name) !== -1) {
              errors.push('widget "' + name + '" is both in ' +
                'the provided registry export and declared ' +
                'unavailable');
            }
          });
        }
      }
    }
    var experiments = null;
    if (input.experiments !== undefined &&
        input.experiments !== null) {
      if (typeof input.experiments !== 'object' ||
          Array.isArray(input.experiments)) {
        errors.push('experiments must be an object of ' +
          'feature name to true/false');
      } else {
        experiments = {};
        /* O3: experiment names are slugs, never free text, so a
         * declaration cannot carry page data in a key. The
         * rejected key itself is not echoed in the error. */
        Object.keys(input.experiments).slice(0, 50).forEach(
          function (k) {
            if (!/^[a-z0-9][a-z0-9_-]*$/.test(k)) {
              errors.push('experiments entry name is not a ' +
                'feature slug; entry refused');
              return;
            }
            experiments[k] = !!input.experiments[k];
          });
        if (!Object.keys(experiments).length) experiments = null;
      }
    }
    if (errors.length) {
      return { ok: false, errors: errors, record: null };
    }
    var fields = emptyTargetFields();
    var anyDeclared = false;
    function setField(name, value) {
      if (value === null || value === 'unknown') return;
      fields[name] = declaredTargetField(value, date);
      anyDeclared = true;
    }
    setField('elementor_version', elementorVersion);
    setField('elementor_pro', pro);
    setField('elementor_pro_version', proVersion);
    setField('available_widgets', availableWidgets);
    setField('unavailable_widgets', unavailableWidgets);
    setField('experiments', experiments);
    setField('enabled_breakpoints', breakpoints);
    setField('third_party_widgets', thirdParty);
    setField('custom_css', customCss);
    setField('theme_builder', themeBuilder);
    if (mega !== 'unknown') {
      setField('features', { mega_menu: mega });
    }
    setField('editor_mode', editorMode);
    if (pro === 'absent' && customCss === 'available') {
      warnings.push('Custom CSS declared available without ' +
        'Elementor Pro; verify where it lives on the target ' +
        '(addon or theme) before relying on gap CSS there.');
    }
    if (pro === 'absent' && themeBuilder === 'available') {
      warnings.push('Theme Builder declared available without ' +
        'Elementor Pro; verify what provides it on the target.');
    }
    if (registryExport) anyDeclared = true;
    var record = {
      status: 'recorded', kind: 'derived',
      evidence: anyDeclared ? 'Inferred' : 'Not Detected',
      confidence: anyDeclared ? 'Medium' : 'Not Detected',
      reason: anyDeclared
        ? 'Target facts declared by the user (ask-and-label, ' +
          'v4 8.3). Declared is not detected or verified; ' +
          'un-declared fields stay unknown and baseline pack ' +
          'values stay unverified for the target.'
        : 'No target facts declared. Every target-dependent ' +
          'claim is unverified for the target; the baseline ' +
          'Knowledge Pack inventory is not a live inspection of ' +
          'the destination site (v4 8.3).',
      value: null,
      source: anyDeclared ? 'user-declared' : 'not-declared',
      declared_at: anyDeclared ? date : null,
      pack_version: options.pack && options.pack.identity
        ? options.pack.identity.pack_version : null,
      fields: fields,
      baseline: baselineTargetInfo(options.pack),
      widget_registry_export: registryExport,
      breakpoints_complete: !!(breakpoints &&
        breakpointsComplete),
      detection: null,
      conflicts: [],
      detected_at: null,
      warnings: warnings
    };
    record.drift = compareTargetToBaseline(record, options.pack);
    record.warnings = warnings.concat(record.drift.warnings);
    return { ok: true, errors: [], record: record };
  }

  /* Recorded-shape input (a saved profile snapshot) is cloned, not
   * re-declared, so its declared_at and labels survive round-trips. */
  function targetEnvironmentRecord(input, pack, options) {
    options = options || {};
    if (options.detection || (input && input.detection)) {
      return mergeTargetSources({
        declaration: input && input.declaration !== undefined
          ? input.declaration : input,
        detection: options.detection || input.detection
      }, pack, options);
    }
    if (input && input.status === 'recorded' && input.fields) {
      var clone = JSON.parse(JSON.stringify(input));
      clone.baseline = baselineTargetInfo(pack);
      clone.pack_version = pack && pack.identity
        ? pack.identity.pack_version : clone.pack_version || null;
      clone.drift = compareTargetToBaseline(clone, pack);
      return clone;
    }
    var parsed = parseTargetDeclaration(input || {},
      { now: options.now, pack: pack });
    if (!parsed.ok) {
      var unknown = parseTargetDeclaration({},
        { now: options.now, pack: pack }).record;
      unknown.warnings = parsed.errors.map(function (e) {
        return 'Target declaration rejected: ' + e;
      });
      unknown.declaration_errors = parsed.errors;
      return unknown;
    }
    return parsed.record;
  }

  /* H3: local persistence (D7). Adapter is any synchronous
   * {get(key), set(key, value), remove(key)} store; Group N wires
   * chrome.storage.local. Clearing removes the profile and says so. */
  function createTargetProfileStore(adapter) {
    if (!adapter || typeof adapter.get !== 'function' ||
        typeof adapter.set !== 'function' ||
        typeof adapter.remove !== 'function') {
      throw new Error('target profile store needs a ' +
        '{get, set, remove} adapter');
    }
    return {
      key: TARGET_PROFILE_KEY,
      save: function (input, options) {
        options = options || {};
        var parsed = input && input.status === 'recorded' &&
            input.fields
          ? { ok: true, errors: [],
              record: targetEnvironmentRecord(input,
                options.pack, options) }
          : parseTargetDeclaration(input || {},
              { now: options.now, pack: options.pack });
        if (!parsed.ok) {
          return { ok: false, errors: parsed.errors,
            saved: false };
        }
        adapter.set(TARGET_PROFILE_KEY, JSON.stringify({
          profile_version: 1,
          saved_at: options.now || new Date().toISOString(),
          environment: parsed.record
        }));
        return { ok: true, errors: [], saved: true,
          record: JSON.parse(JSON.stringify(parsed.record)) };
      },
      load: function () {
        var raw = adapter.get(TARGET_PROFILE_KEY);
        if (!raw) return null;
        try {
          var stored = typeof raw === 'string'
            ? JSON.parse(raw) : raw;
          if (!stored || !stored.environment ||
              stored.environment.status !== 'recorded') {
            return null;
          }
          return JSON.parse(JSON.stringify(stored.environment));
        } catch (e) {
          return null;
        }
      },
      clear: function () {
        var existed = !!adapter.get(TARGET_PROFILE_KEY);
        adapter.remove(TARGET_PROFILE_KEY);
        return { cleared: true, existed: existed,
          message: existed
            ? 'Stored target profile cleared from this device. ' +
              'Exports already made keep the snapshot they used.'
            : 'No stored target profile existed; nothing to ' +
              'clear. Exports already made keep their snapshot.' };
      },
      /* Export snapshot: deep copy, so later profile changes can
       * never mutate an exported Blueprint's meaning. */
      snapshot: function (record, pack) {
        return targetEnvironmentRecord(
          record || this.load() || {}, pack);
      }
    };
  }

  /* Summary the decision engine consumes. Legacy fabricated target
   * shapes (harness) and the H declaration/record shapes all land
   * here; unknown stays unverified, never a baseline fact. */
  function normalizeTarget(options, pack) {
    options = options || {};
    var input = options.targetProfile !== undefined
      ? options.targetProfile : options.target;
    /* I2/I3: a detection record may ride beside the declaration
     * (options.targetDetection, or input.detection). Merge keeps
     * every source visible; see mergeTargetSources. */
    var detection = options.targetDetection ||
      (input && input.detection) || null;
    var declaration = input && input.declaration !== undefined
      ? input.declaration : input;
    var record = detection
      ? mergeTargetSources({ declaration: declaration || {},
          detection: detection }, pack, { now: options.now })
      : targetEnvironmentRecord(declaration || {}, pack,
          { now: options.now });
    var f = record.fields;
    function val(name) { return f[name] ? f[name].value : null; }
    function fieldSource(name) {
      return f[name] ? f[name].source : 'not-detected';
    }
    var fieldSources = {};
    Object.keys(f).forEach(function (name) {
      fieldSources[name] = f[name].source;
    });
    var detectionRecord = record.detection || null;
    return {
      status: record.source === 'detected' ? 'verified'
        : record.source === 'declared-and-detected'
          ? 'declared-and-detected'
          : record.source === 'user-declared' ? 'declared'
          : 'unverified-for-target',
      pro: val('elementor_pro') || 'unknown',
      pro_source: fieldSource('elementor_pro'),
      elementor_version: val('elementor_version'),
      elementor_pro_version: val('elementor_pro_version'),
      custom_css: val('custom_css') || 'unknown',
      custom_css_source: fieldSource('custom_css'),
      theme_builder: val('theme_builder') || 'unknown',
      theme_builder_source: fieldSource('theme_builder'),
      mega_menu: val('features') && val('features').mega_menu
        ? val('features').mega_menu : 'unknown',
      breakpoints: val('enabled_breakpoints'),
      breakpoints_source: fieldSource('enabled_breakpoints'),
      breakpoints_complete: !!record.breakpoints_complete,
      breakpoint_media_suggestions: detectionRecord &&
        detectionRecord.breakpoint_media
        ? detectionRecord.breakpoint_media.queries : [],
      available_widgets: val('available_widgets'),
      unavailable_widgets: val('unavailable_widgets'),
      third_party_widgets: val('third_party_widgets'),
      experiments: val('experiments'),
      editor_mode: val('editor_mode') || 'unknown',
      editor_mode_source: fieldSource('editor_mode'),
      atomic_warning: atomicWarningFor(record),
      observed_widgets: detectionRecord
        ? detectionRecord.observed_widgets || [] : [],
      widget_registry_export: record.widget_registry_export ||
        null,
      conflicts: record.conflicts || [],
      detection_status: detectionRecord
        ? detectionRecord.status : null,
      field_sources: fieldSources,
      source: record.source,
      evidence: record.evidence,
      record: record,
      drift: record.drift,
      warnings: record.warnings || []
    };
  }

  /* J5: one warning shape wherever the Atomic state surfaces.
   * Warn only: no setting change is ever recommended. */
  function atomicWarningFor(record) {
    var field = record && record.fields &&
      record.fields.editor_mode;
    var mode = field ? field.value : null;
    if (!mode || !/atomic|mixed/.test(mode)) return null;
    return {
      kind: 'atomic-editor-warning',
      editor_mode: mode,
      source: field.source,
      evidence: field.evidence,
      detail: 'Target editor mode is "' + mode + '" (' +
        field.source + '), but PixelForge plans classic ' +
        'Elementor containers and widgets and does not ' +
        'recommend Atomic widgets. This mismatch is a recorded ' +
        'limitation: check every planned widget against the ' +
        'target editor. The baseline Knowledge Pack dump ' +
        'environment had the Atomic experiment active while its ' +
        'builds were classic; that provenance is baseline ' +
        'history, not the target state. PixelForge does not ' +
        'recommend enabling or disabling anything on the site.'
    };
  }
  /* Per-decision availability for the dependence actually in play
   * (H4/H5 feeding E5, I3 winning-source citation, J gating):
   * detected only where a signal proved presence, declared only
   * where that fact was declared or export-provided, known-absent
   * where the needed support was declared absent (detection never
   * proves absence), unverified otherwise. Every need names its
   * winning source so the loser stays visible in the record. */
  function targetAvailabilityFor(target, dependence) {
    dependence = dependence || {};
    var absent = [];
    var unknown = [];
    var declared = [];
    var detected = [];
    var supportSources = [];
    function need(name, state, source) {
      supportSources.push({ name: name, state: state,
        source: source || state });
      if (state === 'absent') absent.push(name);
      else if (state === 'declared') declared.push(name);
      else if (state === 'detected') detected.push(name);
      else unknown.push(name);
    }
    var widgetState = dependence.widget
      ? widgetAvailability(target, dependence.widget) : null;
    if (widgetState &&
        (widgetState.status === 'declared-unavailable' ||
         widgetState.status === 'absent-from-provided-export')) {
      need('widget "' + dependence.widget + '"', 'absent',
        widgetState.source);
    } else if (widgetState &&
        widgetState.status ===
          'observed-on-designated-page') {
      need('widget "' + dependence.widget + '"', 'detected',
        'detected');
    } else if (dependence.tier === 'pro') {
      need('Elementor Pro',
        target.pro === 'present'
          ? (target.pro_source === 'detected'
            ? 'detected' : 'declared')
          : target.pro === 'absent' ? 'absent' : 'unknown',
        target.pro_source || target.source);
    } else if (dependence.widget || dependence.tier) {
      var freeKnown = target.elementor_version ||
        target.pro !== 'unknown' ||
        (target.observed_widgets || []).length;
      need('Elementor (free)',
        freeKnown
          ? ((target.observed_widgets || []).length &&
              !target.elementor_version &&
              target.pro === 'unknown'
              ? 'detected' : 'declared')
          : 'unknown',
        freeKnown ? target.source : 'not-detected');
    }
    if (dependence.custom_css) {
      /* I5: Custom CSS has no detection path, ever. */
      need('Custom CSS',
        target.custom_css === 'available' ? 'declared'
        : target.custom_css === 'unavailable' ? 'absent'
        : target.pro === 'absent' ? 'absent' : 'unknown',
        target.custom_css === 'available' ||
          target.custom_css === 'unavailable'
          ? (target.custom_css_source || 'user-declared')
          : target.pro === 'absent'
            ? 'inferred-from-pro-declared-absent'
            : 'not-detected');
    }
    if (dependence.theme_builder) {
      need('Theme Builder',
        target.theme_builder === 'available'
          ? (target.theme_builder_source === 'detected'
            ? 'detected' : 'declared')
          : target.theme_builder === 'unavailable' ? 'absent'
          : target.pro === 'absent' ? 'absent' : 'unknown',
        target.theme_builder_source || target.source);
    }
    if (dependence.motion) {
      need('Motion Effects (Pro)',
        target.pro === 'present'
          ? (target.pro_source === 'detected'
            ? 'detected' : 'declared')
          : target.pro === 'absent' ? 'absent' : 'unknown',
        target.pro_source || target.source);
    }
    (dependence.breakpoint_modes || []).forEach(function (mode) {
      var bps = target.breakpoints;
      if (bps && bps[mode]) {
        need('breakpoint "' + mode + '"',
          bps[mode].enabled ? 'declared' : 'absent',
          target.breakpoints_source || 'user-declared');
      } else if ((target.breakpoint_media_suggestions || [])
          .some(function (q) {
            return (q.suggested_modes || []).indexOf(mode) !== -1;
          })) {
        /* S8 suggestion only: still unverified for enablement. */
        need('breakpoint "' + mode + '"', 'unknown',
          'detected-media-query-suggestion');
      } else {
        need('breakpoint "' + mode + '"', 'unknown',
          'not-detected');
      }
    });
    var status = absent.length ? 'known-absent'
      : unknown.length ? 'unverified-for-target'
      : detected.length && !declared.length ? 'verified'
      : detected.length ? 'declared-and-detected' : 'declared';
    var conflict = (target.conflicts || []).length > 0;
    return {
      status: status,
      pro: target.pro, custom_css: target.custom_css,
      theme_builder: target.theme_builder,
      editor_mode: target.editor_mode || 'unknown',
      source: target.source, evidence: target.evidence,
      dependence: dependence,
      declared_support: declared,
      detected_support: detected,
      unknown_support: unknown,
      absent_support: absent,
      support_sources: supportSources,
      widget_availability: widgetState,
      target_conflict: conflict,
      conflicts: target.conflicts || [],
      detail: status === 'known-absent'
        ? 'needed target support declared absent: ' +
          absent.join(', ') + '; this is not assumed available' +
          (conflict
            ? '; target sources conflict and the losing source ' +
              'stays visible in the target record' : '')
        : status === 'unverified-for-target'
          ? 'baseline pack presence is unverified for the ' +
            'target (' + unknown.join(', ') +
            ' not declared or detected); confirm on the ' +
            'destination site. The baseline inventory is not ' +
            'a live inspection of the target.'
          : status === 'verified'
            ? 'target support detected on the user-designated ' +
              'page (' + detected.join(', ') +
              '); detected presence on that page, not a full ' +
              'registry or licence claim'
            : 'target support ' +
              (detected.length
                ? 'detected (' + detected.join(', ') +
                  ') and user-declared (' +
                  declared.join(', ') + ')'
                : 'declared by the user (' +
                  declared.join(', ') +
                  '); declared is not detected or verified') +
              (conflict
                ? '; target sources conflict, winning source ' +
                  'cited per need and losing source kept visible'
                : '')
    };
  }
  /* ---------------------------------------------------------------- */
  /* Phase 3 Group I: target detection strategy (Q7/Q8, v4 8.3,      */
  /* owner D2 signal-reading half). Inventory:                       */
  /* docs/target-detection.md. Passive observation of a page the    */
  /* user designates only: no network, no click, no login, no       */
  /* admin fetch, no form values, cookies, tokens or inline config. */
  /* Absence of a signal is Not Detected, never proof of absence.   */
  /* ---------------------------------------------------------------- */
  /* Atomic slugs recorded as facts from the pack whitelist
   * excluded_atomic list (23); a test re-reads that list and
   * asserts this table matches it exactly. */
  var ATOMIC_WIDGET_SLUGS = ['e-heading', 'e-image', 'e-paragraph',
    'e-svg', 'e-button', 'e-youtube', 'e-divider',
    'e-self-hosted-video', 'e-google-maps', 'e-component',
    'e-form-input', 'e-form-label', 'e-form-textarea',
    'e-form-submit-button', 'e-form-checkbox', 'e-form-radio-button',
    'e-form-date-picker', 'e-form-time-picker', 'e-form-select',
    'e-form-file-upload', 'e-form-hidden', 'e-form-honeypot',
    'e-form-recaptcha-score'];
  var SIGNAL_INVENTORY = [
    { id: 'S1', name: 'rendered widget type attributes',
      proves: 'a widget of that slug rendered on the designated page and is available there',
      suggests: 'Elementor rendered the page; a baseline-Pro slug suggests Pro is present',
      cannot_prove: 'full registry, unrendered widgets, version, licence, experiments',
      tested: 'fixture target-elementor-classic.html (LV)' },
    { id: 'S2', name: 'widget wrapper classes',
      proves: 'nothing on its own; classes can be copied',
      suggests: 'the named widget rendered here, weak without S1',
      cannot_prove: 'availability, registry, version, Pro presence',
      tested: 'fixture target-ambiguous.html (LV)' },
    { id: 'S3', name: 'container and section markup',
      proves: 'classic container/section structure rendered on the designated page',
      suggests: 'classic editor model in use on that page',
      cannot_prove: 'editor default, Atomic experiment state, other pages',
      tested: 'fixture target-elementor-classic.html (LV)' },
    { id: 'S4', name: 'Atomic element markup',
      proves: 'Atomic elements rendered on the designated page',
      suggests: 'Atomic feature was active when the page was built or rendered',
      cannot_prove: 'current experiment setting or that classic widgets are unavailable',
      tested: 'fixture target-atomic.html (LV); real-site Atomic class names untested' },
    { id: 'S5', name: 'Theme Builder location markup',
      proves: 'a template of that location type rendered on the designated page',
      suggests: 'Theme Builder is available on the target',
      cannot_prove: 'availability when no location renders, conditions, licence',
      tested: 'fixture target-elementor-classic.html (LV); real-site presence untested' },
    { id: 'S6', name: 'generated CSS file references',
      proves: 'the served page references generated Elementor CSS files',
      suggests: 'Elementor rendered the page and generated styles for it',
      cannot_prove: 'version, enabled breakpoints, Custom CSS control availability',
      tested: 'fixture target-elementor-classic.html (LV)' },
    { id: 'S7', name: 'plugin asset URLs and version hints',
      proves: 'the served page references those asset files',
      suggests: 'the plugin was active at render time; ver suggests a version',
      cannot_prove: 'current installed/active state, exact version, licence, registry',
      tested: 'fixtures target-elementor-classic.html and target-ambiguous.html (LV)' },
    { id: 'S8', name: 'breakpoint media queries in served stylesheets',
      proves: 'rules at those widths were served in that stylesheet for this page',
      suggests: 'responsive settings exist at those widths; device modes may be enabled near them',
      cannot_prove: 'the enabled breakpoint set or exact values; disabled modes are invisible',
      tested: 'fixture target-elementor-classic.html with fabricated sheets (LV); real generated-CSS shapes untested' },
    { id: 'S9', name: 'body and document classes',
      proves: 'nothing on its own',
      suggests: 'Elementor built the page; a kit class suggests the Kit id',
      cannot_prove: 'version, registry, experiments, availability',
      tested: 'fixture target-elementor-classic.html (LV); real-site body classes untested' },
    { id: 'S10', name: 'generator meta tag',
      proves: 'only what the tag literally claims',
      suggests: 'nothing reliable about Elementor',
      cannot_prove: 'Elementor presence or version',
      tested: 'fixture target-non-elementor.html (LV)' },
    { id: 'excluded', name: 'inline config, admin, cookies, form values',
      proves: 'not read, by privacy rule',
      suggests: 'not read, by privacy rule',
      cannot_prove: 'excluded even where environment-shaped data might exist',
      tested: 'privacy fixture assertions (LV); untested by design on real pages' }
  ];

  function stripUrlForRecord(raw) {
    if (!raw) return null;
    var text = String(raw);
    try {
      var parsed = new URL(text, 'https://designated.invalid/');
      return { path: parsed.pathname,
        ver: parsed.searchParams.get('ver') };
    } catch (e) {
      return { path: text.split(/[?#]/)[0], ver: null };
    }
  }
  function designatedPageRecord(options) {
    var url = null;
    if (options.page_url) {
      try {
        var parsed = new URL(String(options.page_url));
        url = parsed.origin + parsed.pathname;
      } catch (e) { url = null; }
    }
    return { url: url, designated: !!options.designated,
      user_gesture: !!options.user_gesture };
  }

  /* I2: passive signal reader. documentLike is a real Document in
   * Chrome (wired by Group N after the user designates the page)
   * or a fabricated document in tests. Only allowlisted attributes
   * are read; text content, input values and script contents are
   * never touched. */
  function readTargetSignals(documentLike, options) {
    options = options || {};
    var now = options.now || new Date().toISOString();
    var base = {
      kind: 'derived', method:
        'passive-dom-meta-asset-observation',
      network_calls: 0, synthetic_clicks: 0,
      designated_page: designatedPageRecord(options),
      read_at: now
    };
    if (!options.designated || !options.user_gesture) {
      return Object.assign(base, {
        status: 'not-read', evidence: 'Not Detected',
        confidence: 'Not Detected',
        reason: 'Target signal reading requires a page the ' +
          'user designates and a user gesture (owner D2). ' +
          'Nothing was read; ask-and-label is the recorded ' +
          'fallback.',
        signals: [], observed_widgets: [],
        observed_containers: 0,
        atomic: { observed: false, slugs: [],
          mixed_with_classic: false },
        theme_builder_locations: [],
        asset_hints: { elementor: [], elementor_pro: [],
          generated_css: [], version_hints: [] },
        breakpoint_media: { queries: [],
          inaccessible_stylesheets: 0, status: 'not-read' },
        suggestions: [],
        not_detected: ['elementor_version', 'elementor_pro',
          'available_widgets', 'experiments',
          'enabled_breakpoints', 'third_party_widgets',
          'custom_css', 'theme_builder', 'editor_mode'],
        warnings: ['No designated-page signal reading ran; ' +
          'target facts stay declared or unknown.']
      });
    }
    var pack = options.pack || null;
    function query(selector) {
      try {
        var found = documentLike &&
          documentLike.querySelectorAll
          ? documentLike.querySelectorAll(selector) : [];
        return Array.prototype.slice.call(found || []);
      } catch (e) { return []; }
    }
    function attr(el, name) {
      try {
        return el && el.getAttribute
          ? el.getAttribute(name) : null;
      } catch (e) { return null; }
    }
    var warnings = [];
    var suggestions = [];
    /* S1/S3/S4/S5: rendered markup data attributes. */
    var widgetCounts = {};
    var widgetSkins = {};
    query('[data-widget_type]').forEach(function (el) {
      var raw = attr(el, 'data-widget_type') || '';
      var dot = raw.indexOf('.');
      var slug = dot === -1 ? raw : raw.slice(0, dot);
      var skin = dot === -1 ? null : raw.slice(dot + 1);
      /* O3: the skin suffix is recorded only as a slug; any
       * other attribute content is dropped, never stored. */
      if (skin !== null &&
          !/^[a-z0-9][a-z0-9_-]*$/.test(skin)) skin = null;
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(slug)) return;
      widgetCounts[slug] = (widgetCounts[slug] || 0) + 1;
      if (skin && !widgetSkins[slug]) widgetSkins[slug] = skin;
    });
    var containers = 0;
    var classicStructure = false;
    query('[data-element_type]').forEach(function (el) {
      var kind = attr(el, 'data-element_type');
      if (kind === 'container' || kind === 'section' ||
          kind === 'column') {
        containers++;
        classicStructure = true;
      }
      if (kind === 'widget') classicStructure = true;
    });
    var atomicSlugs = {};
    query('[data-e-type]').forEach(function (el) {
      var kind = attr(el, 'data-e-type');
      if (ATOMIC_WIDGET_SLUGS.indexOf(kind) !== -1) {
        atomicSlugs[kind] = (atomicSlugs[kind] || 0) + 1;
      }
    });
    Object.keys(widgetCounts).forEach(function (slug) {
      if (ATOMIC_WIDGET_SLUGS.indexOf(slug) !== -1) {
        atomicSlugs[slug] = (atomicSlugs[slug] || 0) +
          widgetCounts[slug];
      }
    });
    var locations = [];
    query('[data-elementor-type]').forEach(function (el) {
      var kind = attr(el, 'data-elementor-type');
      if (['header', 'footer', 'popup', 'wp-page', 'wp-post',
           'archive', 'single', 'search-results', '404']
          .indexOf(kind) !== -1 &&
          locations.indexOf(kind) === -1) {
        locations.push(kind);
      }
    });
    /* S2/S9: classes only, weak corroboration. */
    var classWidgets = {};
    query('.elementor-widget').forEach(function (el) {
      String(attr(el, 'class') || '').split(/\s+/)
        .forEach(function (cls) {
          var m = cls.match(/^elementor-widget-([a-z0-9_-]+)$/);
          if (m && m[1] !== 'container') {
            classWidgets[m[1]] = true;
          }
        });
    });
    var bodyClasses = [];
    try {
      bodyClasses = String(documentLike && documentLike.body
        ? attr(documentLike.body, 'class') || '' : '')
        .split(/\s+/).filter(Boolean);
    } catch (e) { bodyClasses = []; }
    var kitClass = bodyClasses.filter(function (c) {
      return /^elementor-kit-\d+$/.test(c);
    })[0] || null;
    /* S6/S7: asset URLs only, query stripped except ver hint. */
    var assetHints = { elementor: [], elementor_pro: [],
      generated_css: [], version_hints: [] };
    function readAsset(rawUrl) {
      var stripped = stripUrlForRecord(rawUrl);
      if (!stripped || !stripped.path) return;
      var path = stripped.path;
      var bucket = null;
      if (/\/uploads\/elementor\/css\//.test(path)) {
        bucket = 'generated_css';
      } else if (/\/plugins\/elementor-pro\//.test(path) ||
          /\/elementor-pro\//.test(path)) {
        bucket = 'elementor_pro';
      } else if (/\/plugins\/elementor\//.test(path)) {
        bucket = 'elementor';
      }
      if (!bucket) return;
      if (assetHints[bucket].indexOf(path) === -1 &&
          assetHints[bucket].length < 20) {
        assetHints[bucket].push(path);
      }
      if (stripped.ver &&
          /^\d+(\.\d+){1,3}$/.test(stripped.ver) &&
          bucket !== 'generated_css') {
        assetHints.version_hints.push({ path: path,
          ver: stripped.ver,
          suggests: bucket === 'elementor_pro'
            ? 'Elementor Pro version near ' + stripped.ver
            : 'Elementor version near ' + stripped.ver,
          evidence: 'Inferred', confidence: 'Low',
          detail: 'asset ver parameter only; optimisation, ' +
            'caching and file-version differences mean this ' +
            'never becomes a detected version' });
      }
    }
    query('link[href]').forEach(function (el) {
      readAsset(attr(el, 'href'));
    });
    query('script[src]').forEach(function (el) {
      readAsset(attr(el, 'src'));
    });
    /* O3 filter for the two free-text signal values (generator
     * meta, media query text): author-published environment
     * text, capped, with token-bearing URLs and long opaque
     * strings removed before anything is recorded. */
    function filterSignalText(raw, cap) {
      if (!raw) return null;
      var text = String(raw)
        .replace(/https?:\/\/[^\s"'<>]+/g, function (url) {
          return url.split(/[?#]/)[0];
        })
        .replace(/[A-Za-z0-9_\-]{40,}/g, '[removed]')
        .trim();
      return text ? text.slice(0, cap) : null;
    }
    /* S10: generator meta, filtered and capped, never upgraded
     * to an Elementor claim. */
    var generator = null;
    query('meta[name="generator"]').forEach(function (el) {
      if (!generator) {
        generator = filterSignalText(attr(el, 'content'), 120);
      }
    });
    /* S8: media queries of already-loaded sheets, attributed by
     * generated-CSS URL. Inaccessible sheets are counted. */
    var mediaQueries = [];
    var inaccessible = 0;
    var sheets = [];
    try {
      sheets = Array.prototype.slice.call(
        (documentLike && documentLike.styleSheets) || []);
    } catch (e) { sheets = []; }
    sheets.forEach(function (sheet) {
      var href = sheet && sheet.href
        ? stripUrlForRecord(sheet.href).path : null;
      var isGenerated = !!href &&
        /\/uploads\/elementor\/css\//.test(href);
      var rules;
      try { rules = sheet.cssRules; } catch (e) {
        inaccessible++;
        return;
      }
      if (!rules) return;
      Array.prototype.slice.call(rules).forEach(function (rule) {
        var text = rule && (rule.conditionText ||
          (rule.media && rule.media.mediaText));
        if (!text) return;
        var widths = [];
        String(text).replace(
          /(max|min)-width\s*:\s*(\d+(?:\.\d+)?)px/g,
          function (m, dir, value) {
            widths.push({ direction: dir,
              value: Math.round(parseFloat(value)) });
            return m;
          });
        if (mediaQueries.length < 50) {
          mediaQueries.push({ text: filterSignalText(text, 200) || '',
            widths: widths, source_path: href,
            attributed_to_elementor_generated_css: isGenerated,
            suggested_modes: [] });
        }
      });
    });
    /* Suggested modes: width equals a baseline mode value. A
     * suggestion only; enablement is never proven by S8. */
    var baselineModes = pack && pack.breakpoints &&
      pack.breakpoints.modes || {};
    mediaQueries.forEach(function (q) {
      if (!q.attributed_to_elementor_generated_css) return;
      q.widths.forEach(function (w) {
        Object.keys(baselineModes).forEach(function (mode) {
          var m = baselineModes[mode];
          if (m && m.value === w.value &&
              ((w.direction === 'max' &&
                m.direction !== 'min') ||
               (w.direction === 'min' &&
                m.direction === 'min')) &&
              q.suggested_modes.indexOf(mode) === -1) {
            q.suggested_modes.push(mode);
          }
        });
      });
    });
    /* Observed widgets with origin classification (I4). */
    var absenceNames = {};
    ((pack && pack.absence_records &&
      pack.absence_records.records) || []).forEach(function (r) {
      absenceNames[r.name] = true;
    });
    var observedWidgets = Object.keys(widgetCounts).sort()
      .slice(0, 200).map(function (slug) {
        var origin;
        if (ATOMIC_WIDGET_SLUGS.indexOf(slug) !== -1) {
          origin = 'atomic-excluded';
        } else if (pack && pack.widgets && pack.widgets[slug]) {
          origin = pack.widgets[slug].pro
            ? 'baseline-pro' : 'baseline-free';
        } else if (absenceNames[slug]) {
          origin = 'absence-record';
        } else {
          origin = 'unknown-origin';
        }
        return { slug: slug, skin: widgetSkins[slug] || null,
          count: widgetCounts[slug], origin: origin,
          evidence: 'Measured', confidence: 'High',
          detail: 'rendered on the designated page ' +
            '(data-widget_type); available there, not a full ' +
            'registry claim' };
      });
    if (!pack) {
      warnings.push('Knowledge Pack was not loaded for signal ' +
        'reading, so observed widget origins are unknown-origin ' +
        'rather than classified against the baseline.');
    }
    var proObserved = observedWidgets.filter(function (w) {
      return w.origin === 'baseline-pro';
    });
    var unknownOrigin = observedWidgets.filter(function (w) {
      return w.origin === 'unknown-origin';
    });
    var atomicObserved = Object.keys(atomicSlugs).length > 0;
    var classicObserved = classicStructure ||
      observedWidgets.some(function (w) {
        return w.origin !== 'atomic-excluded';
      });
    if (proObserved.length) {
      suggestions.push('Elementor Pro present is suggested by ' +
        'rendered baseline-Pro widget(s): ' +
        proObserved.map(function (w) { return w.slug; })
          .join(', ') + '.');
    }
    if (assetHints.elementor_pro.length && !proObserved.length) {
      suggestions.push('Elementor Pro asset references suggest ' +
        'Pro was active at render time; asset-only evidence ' +
        'does not prove current Pro availability.');
    }
    if (unknownOrigin.length) {
      suggestions.push('Unknown-origin widget(s) rendered: ' +
        unknownOrigin.map(function (w) { return w.slug; })
          .join(', ') + ' (third-party plugin or newer ' +
        'Elementor widget; origin Not Detected, never assumed ' +
        'installed for the build).');
    }
    assetHints.version_hints.forEach(function (hint) {
      suggestions.push(hint.suggests + ' (asset ver hint from ' +
        hint.path + ', Low confidence, not a detected version).');
    });
    if (kitClass) {
      suggestions.push('Body class ' + kitClass +
        ' suggests the active Kit id; class-only evidence.');
    }
    var strong = observedWidgets.length > 0 || containers > 0 ||
      atomicObserved || locations.length > 0;
    var weak = Object.keys(classWidgets).length > 0 ||
      bodyClasses.some(function (c) {
        return /^elementor-/.test(c);
      }) || assetHints.elementor.length > 0 ||
      assetHints.elementor_pro.length > 0 ||
      assetHints.generated_css.length > 0;
    var status = strong ? 'detected'
      : weak ? 'ambiguous' : 'not-detected';
    function signal(id, present, evidence, confidence, detail,
        observed) {
      return { id: id, present: !!present, evidence: evidence,
        confidence: confidence, detail: detail,
        observed: observed || [] };
    }
    var signals = [
      signal('S1', observedWidgets.length, 'Measured', 'High',
        observedWidgets.length
          ? 'rendered widget slug(s) observed; each is ' +
            'available on the designated page'
          : 'no data-widget_type markup observed; widgets not ' +
            'rendered here are Not Detected, not absent',
        observedWidgets.map(function (w) { return w.slug; })),
      signal('S2', Object.keys(classWidgets).length,
        'Measured', 'Low',
        'widget wrapper classes are weak corroboration only ' +
          'and prove nothing without S1',
        Object.keys(classWidgets).sort()),
      signal('S3', containers, 'Measured', 'High',
        containers
          ? 'classic container/section structure rendered'
          : 'no classic container markup observed',
        containers ? [containers + ' container(s)'] : []),
      signal('S4', atomicObserved, 'Measured', 'High',
        atomicObserved
          ? 'Atomic elements rendered on the designated page'
          : 'no Atomic markup observed; experiment state ' +
            'stays Not Detected',
        Object.keys(atomicSlugs).sort()),
      signal('S5', locations.length, 'Measured', 'High',
        locations.length
          ? 'Theme Builder location template(s) rendered: ' +
            locations.join(', ')
          : 'no Theme Builder location rendered on this page; ' +
            'availability Not Detected, not absent',
        locations),
      signal('S6', assetHints.generated_css.length,
        'Measured', 'Medium',
        'generated CSS references prove the served page ' +
          'references them, not version or Custom CSS control ' +
          'availability', assetHints.generated_css),
      signal('S7', assetHints.elementor.length +
          assetHints.elementor_pro.length, 'Inferred', 'Low',
        'plugin asset URLs and ver hints suggest presence and ' +
          'version only; never detected facts',
        assetHints.elementor.concat(assetHints.elementor_pro)),
      signal('S8', mediaQueries.length, 'Measured', 'Medium',
        mediaQueries.length
          ? 'media queries served in loaded stylesheets; ' +
            'enablement is suggested, never proven' +
            (inaccessible
              ? '; ' + inaccessible + ' stylesheet(s) ' +
                'inaccessible and counted, not fetched'
              : '')
          : 'no media queries read from loaded stylesheets' +
            (inaccessible
              ? '; ' + inaccessible + ' stylesheet(s) ' +
                'inaccessible and counted, not fetched'
              : ''),
        mediaQueries.map(function (q) { return q.text; })),
      signal('S9', bodyClasses.some(function (c) {
          return /^elementor-/.test(c);
        }), 'Measured', 'Low',
        'body classes corroborate only and prove nothing alone',
        bodyClasses.filter(function (c) {
          return /^elementor-/.test(c);
        })),
      signal('S10', !!generator, 'Measured', 'Low',
        generator
          ? 'generator meta recorded (filtered, capped): ' +
            generator +
            '; no Elementor claim is derived from it'
          : 'no generator meta observed',
        generator ? [generator] : [])
    ];
    var notDetected = ['elementor_version',
      'elementor_pro_version', 'custom_css',
      'enabled_breakpoints'];
    if (!proObserved.length) notDetected.push('elementor_pro');
    if (!locations.some(function (l) {
        return l === 'header' || l === 'footer';
      })) notDetected.push('theme_builder');
    if (!atomicObserved && !classicObserved) {
      notDetected.push('editor_mode');
    }
    notDetected.push('full_widget_registry', 'licence_state',
      'experiments');
    if (status === 'ambiguous') {
      warnings.push('Only weak Elementor-like signals were ' +
        'observed (classes/assets); the reading is ambiguous ' +
        'and degrades to ask-and-label for every target fact.');
    }
    if (status === 'not-detected') {
      warnings.push('No Elementor signals were observed on the ' +
        'designated page. That proves nothing about the ' +
        'target site; ask-and-label remains the route.');
    }
    return Object.assign(base, {
      status: status,
      evidence: status === 'detected' ? 'Measured'
        : status === 'ambiguous' ? 'Inferred' : 'Not Detected',
      confidence: status === 'detected' ? 'High'
        : status === 'ambiguous' ? 'Low' : 'Not Detected',
      reason: status === 'detected'
        ? 'Strong rendered Elementor markup observed on the ' +
          'user-designated page. Presence facts are detected ' +
          'for that page; registry, version, licence, ' +
          'experiments, breakpoints and Custom CSS remain ' +
          'Not Detected or suggestion-only (I1 inventory).'
        : status === 'ambiguous'
          ? 'Only weak signals (classes/assets) observed; ' +
            'ambiguous reading, degraded to ask-and-label.'
          : 'No Elementor signals observed on the designated ' +
            'page; Not Detected, never proof of absence.',
      signals: signals,
      observed_widgets: observedWidgets,
      observed_containers: containers,
      atomic: { observed: atomicObserved,
        slugs: Object.keys(atomicSlugs).sort(),
        mixed_with_classic: atomicObserved && classicObserved },
      classic_observed: classicObserved,
      theme_builder_locations: locations,
      asset_hints: assetHints,
      breakpoint_media: { queries: mediaQueries,
        inaccessible_stylesheets: inaccessible,
        status: mediaQueries.length ? 'observed-suggestion-only'
          : 'not-detected' },
      generator_meta: generator,
      suggestions: suggestions,
      not_detected: notDetected,
      warnings: warnings
    });
  }

  function detectedTargetField(value, evidence, confidence, date,
      detail) {
    return { value: value, source: 'detected',
      evidence: evidence, confidence: confidence, date: date,
      detail: detail };
  }

  /* I3/I4/I5 merge: declared, detected and export sources stay
   * separate and visible; precedence per schemas/README Groups
   * I-J. Detection proves presence only, never absence, and
   * suggestions never become field values. */
  function mergeTargetSources(input, pack, options) {
    input = input || {};
    options = options || {};
    var detection = input.detection || null;
    var declaredInput = input.declaration || {};
    var record = declaredInput &&
        declaredInput.status === 'recorded' &&
        declaredInput.fields
      ? targetEnvironmentRecord(declaredInput, pack, options)
      : parseTargetDeclaration(declaredInput,
          { now: options.now, pack: pack }).record ||
        targetEnvironmentRecord({}, pack, options);
    if (!detection || detection.status === 'not-read') {
      record.detection = detection || null;
      if (detection) {
        record.warnings = (record.warnings || []).concat(
          detection.warnings || []);
      }
      return record;
    }
    var date = detection.read_at || options.now ||
      new Date().toISOString();
    var conflicts = [];
    var observed = detection.observed_widgets || [];
    var observedSlugs = observed.map(function (w) { return w.slug; });
    var proObserved = observed.filter(function (w) {
      return w.origin === 'baseline-pro';
    });
    var unknownOrigin = observed.filter(function (w) {
      return w.origin === 'unknown-origin';
    });
    var locations = detection.theme_builder_locations || [];
    var themeLocation = locations.some(function (l) {
      return l === 'header' || l === 'footer';
    });
    function declaredField(name) {
      var f = record.fields[name];
      return f && f.source === 'user-declared' ? f : null;
    }
    function setSources(name, detectedField, exportField) {
      var f = record.fields[name];
      f.sources = {
        declared: declaredField(name)
          ? JSON.parse(JSON.stringify(declaredField(name)))
          : null,
        detected: detectedField || null,
        export: exportField || null
      };
      return f;
    }
    function conflict(field, declaredValue, detectedValue,
        winningSource, detail) {
      conflicts.push({ field: field,
        declared_value: declaredValue,
        detected_value: detectedValue,
        winning_source: winningSource,
        losing_source: winningSource === 'detected'
          ? 'user-declared' : 'detected',
        evidence: 'Measured', detail: detail });
    }
    /* Elementor Pro: rendered Pro widget wins over declared
     * absent; asset-only hints never become the field. */
    var proDetected = proObserved.length
      ? detectedTargetField('present', 'Inferred', 'Medium',
          date, 'baseline-Pro widget(s) rendered on the ' +
            'designated page: ' + proObserved.map(function (w) {
              return w.slug;
            }).join(', '))
      : null;
    var proField = setSources('elementor_pro', proDetected);
    if (proDetected) {
      if (proField.sources.declared &&
          proField.sources.declared.value === 'absent') {
        conflict('elementor_pro', 'absent', 'present',
          'detected', 'Elementor Pro was declared absent but ' +
            'baseline-Pro widget(s) rendered on the designated ' +
            'page; detected presence wins for planning and the ' +
            'declaration stays visible. Re-check the ' +
            'declaration.');
      }
      record.fields.elementor_pro = Object.assign({},
        proDetected, { sources: proField.sources });
    }
    /* Theme Builder: rendered location wins over declared
     * unavailable; no location proves nothing. */
    var themeDetected = themeLocation
      ? detectedTargetField('available', 'Inferred', 'Medium',
          date, 'Theme Builder location template rendered: ' +
            locations.join(', '))
      : null;
    var themeField = setSources('theme_builder', themeDetected);
    if (themeDetected) {
      if (themeField.sources.declared &&
          themeField.sources.declared.value === 'unavailable') {
        conflict('theme_builder', 'unavailable', 'available',
          'detected', 'Theme Builder was declared unavailable ' +
            'but a location template rendered on the ' +
            'designated page; detected presence wins and the ' +
            'declaration stays visible.');
      }
      record.fields.theme_builder = Object.assign({},
        themeDetected, { sources: themeField.sources });
    }
    /* Editor mode (I5/J5). */
    var atomic = detection.atomic || {};
    var editorDetected = null;
    if (atomic.observed && atomic.mixed_with_classic) {
      editorDetected = detectedTargetField('mixed-observed',
        'Measured', 'High', date,
        'Atomic elements and classic widgets both rendered ' +
          'on the designated page');
    } else if (atomic.observed) {
      editorDetected = detectedTargetField('atomic-observed',
        'Measured', 'High', date,
        'Atomic elements rendered on the designated page: ' +
          (atomic.slugs || []).join(', '));
    } else if (detection.classic_observed) {
      editorDetected = detectedTargetField('classic-observed',
        'Measured', 'High', date,
        'classic containers/widgets rendered and no Atomic ' +
          'markup observed on the designated page; editor ' +
          'default and experiment state remain Not Detected');
    }
    var editorField = setSources('editor_mode', editorDetected);
    if (editorDetected) {
      var declaredMode = editorField.sources.declared &&
        editorField.sources.declared.value;
      if ((declaredMode === 'classic' &&
            /atomic|mixed/.test(editorDetected.value)) ||
          (declaredMode === 'atomic' &&
            editorDetected.value === 'classic-observed')) {
        conflict('editor_mode', declaredMode,
          editorDetected.value, 'detected',
          'Declared editor mode "' + declaredMode +
            '" disagrees with designated-page markup ("' +
            editorDetected.value + '"); observed markup wins ' +
            'for the warning and the declaration stays ' +
            'visible. No setting change is recommended.');
      }
      record.fields.editor_mode = Object.assign({},
        editorDetected, { sources: editorField.sources });
    }
    /* Available widgets: observed subset, declared list and
     * export list stay separate (I4). Winning field value is the
     * declared list when declared, else the observed subset
     * labelled detected; the full registry is never claimed
     * from page signals. */
    var exportRecord = record.widget_registry_export || null;
    var exportField = exportRecord
      ? { value: exportRecord.widgets,
          source: 'user-provided-export', evidence: 'Inferred',
          confidence: 'Medium', date: exportRecord.date,
          detail: exportRecord.detail }
      : null;
    var observedField = observedSlugs.length
      ? detectedTargetField(observedSlugs.slice(), 'Measured',
          'High', date, 'widgets rendered on the designated ' +
            'page; a subset, never the full registry')
      : null;
    var availableField = setSources('available_widgets',
      observedField, exportField);
    (record.fields.unavailable_widgets.value || [])
      .forEach(function (slug) {
        if (observedSlugs.indexOf(slug) !== -1) {
          conflict('available_widgets', slug +
            ' declared unavailable', slug + ' rendered',
            'detected', 'Widget "' + slug + '" was declared ' +
              'unavailable but rendered on the designated ' +
              'page; observed presence wins for that widget ' +
              'and the declaration stays visible.');
        }
      });
    if (exportRecord) {
      observedSlugs.forEach(function (slug) {
        if (exportRecord.widgets.indexOf(slug) === -1) {
          conflict('available_widgets', slug +
            ' absent from provided export', slug + ' rendered',
            'detected', 'Widget "' + slug + '" rendered on ' +
              'the designated page but is absent from the ' +
              'user-provided registry export; observed ' +
              'presence wins and the export may be stale.');
        }
      });
    }
    if (!availableField.sources.declared && observedField) {
      record.fields.available_widgets = Object.assign({},
        observedField, { sources: availableField.sources });
    }
    /* Third-party: unknown-origin observed slugs, labelled
     * unknown origin, never assumed installed. */
    var thirdDetected = unknownOrigin.length
      ? detectedTargetField(unknownOrigin.map(function (w) {
          return w.slug;
        }), 'Measured', 'Medium', date,
        'unknown-origin widget(s) rendered (third-party or ' +
          'newer Elementor; origin Not Detected)')
      : null;
    var thirdField = setSources('third_party_widgets',
      thirdDetected);
    if (thirdDetected && !thirdField.sources.declared) {
      record.fields.third_party_widgets = Object.assign({},
        thirdDetected, { sources: thirdField.sources });
    }
    /* Breakpoints: media widths are suggestions beside the
     * declared state; declared wins, unknown stays unknown. */
    var media = detection.breakpoint_media || {};
    var suggestedModes = [];
    (media.queries || []).forEach(function (q) {
      (q.suggested_modes || []).forEach(function (mode) {
        if (suggestedModes.indexOf(mode) === -1) {
          suggestedModes.push(mode);
        }
      });
    });
    var breakpointSuggestion = suggestedModes.length
      ? { value: { suggested_modes: suggestedModes,
            queries: media.queries },
          source: 'detected', evidence: 'Inferred',
          confidence: 'Low', date: date,
          detail: 'generated-CSS media widths suggest these ' +
            'modes may be enabled; enablement is not proven ' +
            'and this never becomes the enabled set' }
      : null;
    var breakpointField = setSources('enabled_breakpoints',
      breakpointSuggestion);
    var declaredBps = breakpointField.sources.declared &&
      breakpointField.sources.declared.value;
    if (declaredBps) {
      suggestedModes.forEach(function (mode) {
        if (declaredBps[mode] &&
            !declaredBps[mode].enabled) {
          conflict('enabled_breakpoints', mode +
            ' declared disabled', mode +
            ' media width observed in generated CSS',
            'user-declared', 'Breakpoint "' + mode + '" is ' +
              'declared disabled but generated CSS serves a ' +
              'media query at its baseline width; media ' +
              'evidence only suggests, so the declaration ' +
              'wins for gating and both stay visible.');
        }
      });
    }
    /* Versions and Custom CSS: suggestions/declared only. Every
     * remaining field still gets its sources record so no source
     * is silently merged anywhere. */
    ['elementor_version', 'elementor_pro_version',
     'unavailable_widgets', 'experiments', 'custom_css',
     'features'].forEach(function (name) {
      if (!record.fields[name].sources) {
        setSources(name, null);
      }
    });
    record.detection = detection;
    record.conflicts = conflicts;
    record.detected_at = date;
    var anyDeclared = Object.keys(record.fields).some(
      function (name) {
        return record.fields[name].sources &&
          record.fields[name].sources.declared;
      }) || !!exportRecord;
    var anyDetected = Object.keys(record.fields).some(
      function (name) {
        return record.fields[name].source === 'detected';
      });
    record.source = anyDeclared && anyDetected
      ? 'declared-and-detected'
      : anyDetected ? 'detected'
      : anyDeclared ? 'user-declared' : 'not-declared';
    record.evidence = anyDetected ? 'Measured'
      : anyDeclared ? 'Inferred' : 'Not Detected';
    record.confidence = conflicts.length ? 'Medium'
      : anyDetected ? 'High'
      : anyDeclared ? 'Medium' : 'Not Detected';
    record.reason = 'Target facts from ' +
      (anyDeclared ? 'user declaration (ask-and-label) ' : '') +
      (anyDeclared && anyDetected ? 'plus ' : '') +
      (anyDetected
        ? 'passive signal reading on the user-designated page ' +
          '(owner D2). Detected presence wins per field with ' +
          'the losing source kept visible; detection never ' +
          'proves absence, registry, version, licence, ' +
          'breakpoint enablement or Custom CSS availability. '
        : 'ask-and-label only; no detected presence facts. ') +
      'Baseline pack values stay unverified for the target.';
    record.drift = compareTargetToBaseline(record, pack);
    record.warnings = (record.warnings || [])
      .concat(detection.warnings || [])
      .concat(conflicts.map(function (c) {
        return 'Target source conflict (' + c.field + '): ' +
          c.detail;
      }))
      .concat(record.drift.warnings.filter(function (w) {
        return (record.warnings || []).indexOf(w) === -1;
      }));
    return record;
  }

  /* I4: one honest status per widget. Observed beats export
   * absence and declared unavailable (conflict recorded at merge
   * time); not observed is never absent. */
  function widgetAvailability(target, slug) {
    target = target || {};
    var observed = (target.observed_widgets || []).some(
      function (w) { return w.slug === slug; });
    if (observed) {
      return { slug: slug,
        status: 'observed-on-designated-page',
        source: 'detected', evidence: 'Measured',
        confidence: 'High',
        detail: 'rendered on the user-designated page; ' +
          'available there' };
    }
    if ((target.unavailable_widgets || []).indexOf(slug) !== -1) {
      return { slug: slug, status: 'declared-unavailable',
        source: 'user-declared', evidence: 'Inferred',
        confidence: 'Medium',
        detail: 'declared unavailable by the user; not ' +
          'detected absent' };
    }
    var exportRecord = target.widget_registry_export;
    if (exportRecord && exportRecord.widgets) {
      if (exportRecord.widgets.indexOf(slug) !== -1) {
        return { slug: slug, status: 'export-provided',
          source: 'user-provided-export', evidence: 'Inferred',
          confidence: 'Medium',
          detail: 'listed in the user-provided registry ' +
            'export; not detected on a page' };
      }
      return { slug: slug,
        status: 'absent-from-provided-export',
        source: 'user-provided-export', evidence: 'Inferred',
        confidence: 'Medium',
        detail: 'absent from the user-provided registry ' +
          'export, which may be stale; not a detected fact' };
    }
    if ((target.available_widgets || []).indexOf(slug) !== -1 &&
        target.source !== 'detected') {
      return { slug: slug, status: 'declared-available',
        source: 'user-declared', evidence: 'Inferred',
        confidence: 'Medium',
        detail: 'declared available by the user; not detected' };
    }
    return { slug: slug, status: 'not-detected',
      source: 'not-detected', evidence: 'Not Detected',
      confidence: 'Not Detected',
      detail: 'not observed on a designated page and not ' +
        'declared; Not Detected, never absent' };
  }
  /* ---- F2: captured-evidence signals ---- */
  function childList(comp) { return (comp && comp.children) || []; }
  function textOf(comp) {
    return str(comp && comp.text).replace(/\s+/g, ' ').trim();
  }
  function allText(comp) {
    var parts = [textOf(comp)];
    childList(comp).forEach(function (c) { parts.push(allText(c)); });
    return parts.filter(Boolean).join(' ');
  }
  function interactionKind(comp) {
    var i = comp && comp.interaction;
    if (!i) return '';
    return str(i.kind || i.type || '').toLowerCase();
  }
  var PRICE_RE = /(\$|€|£|৳|USD|EUR|GBP)\s?\d|\d+\s?(\$|€|£|৳)|\/\s?(mo|month|yr|year)\b/i;
  var SOCIAL_RE = /(facebook|instagram|twitter|x\.com|linkedin|youtube|tiktok|pinterest|github|whatsapp|telegram)/i;

  function componentSignals(comp) {
    var kids = childList(comp);
    var types = kids.map(function (c) { return c.type || ''; });
    var tags = kids.map(function (c) { return (c.tag || '').toLowerCase(); });
    function countType(t) {
      return types.filter(function (x) { return x === t; }).length;
    }
    var repeated = false;
    if (kids.length >= 2) {
      var sig = {};
      kids.forEach(function (c) {
        var k = (c.type || '') + '/' + (c.tag || '');
        sig[k] = (sig[k] || 0) + 1;
      });
      repeated = Object.keys(sig).some(function (k) { return sig[k] >= 2; });
    }
    var dynamic = null;
    if (comp.dynamic_content === true ||
        (comp.content_source &&
         /dynamic|query|cms|product/.test(str(comp.content_source.kind))) ||
        comp.query || comp.data_source) {
      dynamic = { kind: 'dynamic-query', evidence: 'Source',
        detail: 'captured dynamic/query content evidence: ' +
          str((comp.content_source && comp.content_source.kind) ||
            comp.data_source || 'dynamic_content flag') };
    } else if (comp.dynamic_content === 'unknown' ||
        /listing|cms|dynamic|loop/.test(str(comp.type))) {
      dynamic = { kind: 'ambiguous', evidence: 'Not Detected',
        detail: 'listing-like component without captured dynamic ' +
          'query evidence; static versus dynamic cannot be told ' +
          'from the capture' };
    } else {
      dynamic = { kind: 'static', evidence: 'Inferred',
        detail: 'no dynamic query evidence captured; content treated ' +
          'as static blocks' };
    }
    function countKids(predicate) {
      return kids.filter(predicate).length;
    }
    return {
      kids: kids, types: types, tags: tags, repeated: repeated,
      headings: countKids(function (c) {
        return c.type === 'heading' || /^h[1-6]$/.test(c.tag || '');
      }),
      texts: countKids(function (c) {
        return c.type === 'text' || c.type === 'paragraph';
      }),
      images: countKids(function (c) {
        return c.type === 'image' || c.tag === 'img';
      }),
      buttons: countKids(function (c) {
        return c.type === 'button' || c.type === 'link';
      }),
      icons: countKids(function (c) {
        return c.type === 'icon' || c.tag === 'svg' || c.tag === 'i';
      }),
      lists: countKids(function (c) {
        return c.type === 'list' || c.tag === 'ul' || c.tag === 'ol';
      }),
      interaction: interactionKind(comp),
      priceInText: PRICE_RE.test(allText(comp)),
      priceRows: kids.filter(function (c) {
        return PRICE_RE.test(allText(c));
      }).length,
      socialLinks: kids.filter(function (c) {
        return SOCIAL_RE.test(str(c.href) + ' ' + textOf(c) + ' ' +
          str(c.accessible_name) + ' ' + str(c.alt));
      }).length,
      dynamism: dynamic
    };
  }

  function sig(signal, detail, evidence) {
    return { signal: signal, detail: detail,
      evidence: evidence || 'Inferred' };
  }

  /* Candidate generation beyond the type table (F2). A specialized
   * widget beyond the established type table needs at least two
   * independent captured signals; one weak signal yields a weak
   * candidate the decision rejects for insufficient evidence, never
   * a guessed specialized widget. Candidates are ordered best first;
   * pattern candidates carry kind "pattern". */
  function generateCandidates(comp, pack, options) {
    var s = componentSignals(comp);
    var type = str(comp.type);
    var tag = str(comp.tag).toLowerCase();
    var role = str(comp.role).toLowerCase();
    var target = normalizeTarget(options, pack);
    var out = [];
    function add(widget, pattern, signals, strength) {
      out.push({ kind: 'widget', widget: widget, pattern: pattern,
        signals: signals, strength: strength || 'strong' });
    }
    function addPattern(pattern, signals, strength) {
      out.push({ kind: 'pattern', widget: null, pattern: pattern,
        signals: signals, strength: strength || 'strong' });
    }
    var explicit = function (names) {
      return names.indexOf(type) !== -1
        ? [sig('capture-type', 'captured type "' + type + '"')]
        : null;
    };

    /* Absence-routed types are decided by C10 records, not here. */
    if (absenceRecordFor(comp, pack) &&
        ABSENCE_TYPES[type]) return out;

    /* --- behaviour widgets: interaction inventory is the evidence --- */
    if (/tab/.test(s.interaction) || type === 'tabs' ||
        role === 'tablist') {
      var tabSignals = [];
      if (/tab/.test(s.interaction)) {
        tabSignals.push(sig('interaction',
          'interaction inventory kind "' + s.interaction + '"'));
      }
      if (type === 'tabs' || role === 'tablist') {
        tabSignals.push(sig('capture-type',
          'captured as tabs (type "' + type + '"' +
          (role ? ', role "' + role + '"' : '') + ')'));
      }
      if (s.kids.length >= 2) {
        tabSignals.push(sig('structure',
          s.kids.length + ' child panels/titles captured'));
      }
      var richPanels = s.kids.some(function (c) {
        return childList(c).length >= 2;
      });
      add(richPanels ? 'nested-tabs' : 'tabs', 'tabs', tabSignals,
        tabSignals.length >= 2 ? 'strong' : 'weak');
    }
    if (/accordion|toggle|faq/.test(s.interaction) ||
        type === 'accordion' || type === 'toggle') {
      var accSignals = [];
      if (s.interaction) {
        accSignals.push(sig('interaction',
          'interaction inventory kind "' + s.interaction + '"'));
      }
      if (type === 'accordion' || type === 'toggle' || type === 'faq') {
        accSignals.push(sig('capture-type', 'captured type "' + type + '"'));
      }
      if (s.kids.length >= 2) {
        accSignals.push(sig('structure',
          s.kids.length + ' expandable items captured'));
      }
      var multiOpen = comp.interaction &&
        comp.interaction.multiple_open === true;
      add(type === 'toggle' || multiOpen ? 'toggle' : 'accordion',
        'faq', accSignals, accSignals.length >= 2 ? 'strong' : 'weak');
    }
    if (/carousel|slider|slideshow/.test(s.interaction) ||
        ['slider', 'carousel', 'slides'].indexOf(type) !== -1) {
      var carSignals = [];
      if (s.interaction) {
        carSignals.push(sig('interaction',
          'interaction inventory kind "' + s.interaction + '"'));
      }
      if (['slider', 'carousel', 'slides'].indexOf(type) !== -1) {
        carSignals.push(sig('capture-type', 'captured type "' + type + '"'));
      }
      if (s.kids.length >= 2) {
        carSignals.push(sig('structure',
          s.kids.length + ' slides captured' +
          (s.repeated ? ' as a repeated pattern' : '')));
      }
      var carWidget = 'slides';
      if (s.images >= 2 && s.headings === 0 && s.texts === 0) {
        carWidget = 'image-carousel';
      } else if (/testimonial|review|quote/.test(type + ' ' +
          allText(comp).slice(0, 80).toLowerCase()) &&
          s.kids.length >= 2) {
        carWidget = 'testimonial-carousel';
      } else if (s.images >= 1 && s.headings === 0) {
        carWidget = 'media-carousel';
      }
      add(carWidget, 'slider', carSignals,
        carSignals.length >= 2 ? 'strong' : 'weak');
    }

    /* --- mega menu / navigation (F6) --- */
    var megaEvidence = type === 'mega-menu' ||
      /mega/.test(s.interaction) || comp.mega_menu === true ||
      (comp.header_structure && comp.header_structure.mega_menu);
    if (megaEvidence) {
      var megaSignals = [sig('interaction',
        'mega-menu evidence captured (type "' + type + '"' +
        (s.interaction ? ', interaction "' + s.interaction + '"' : '') +
        ')')];
      if (s.kids.length) {
        megaSignals.push(sig('structure',
          s.kids.length + ' menu columns/items captured'));
      }
      if (target.mega_menu === 'available') {
        add('mega-menu', 'mega-menu', megaSignals, 'strong');
      } else {
        /* Unverified native capability: documented approximation. */
        add('nav-menu', 'nested-menu-approximation', megaSignals,
          'strong');
        out[out.length - 1].mega_unverified = true;
      }
    }

    /* --- search form --- */
    var formFields = (comp.form && comp.form.fields) || [];
    var searchField = formFields.some(function (f) {
      return f.type === 'search' || /search/i.test(str(f.name) + ' ' +
        str(f.label) + ' ' + str(f.placeholder));
    });
    if (type === 'search-form' || type === 'search' ||
        role === 'search' || (type === 'form' && searchField &&
        formFields.length <= 2)) {
      var searchSignals = [];
      if (type === 'search-form' || type === 'search' ||
          role === 'search') {
        searchSignals.push(sig('capture-type',
          'captured as search (type "' + type + '"' +
          (role ? ', role "' + role + '"' : '') + ')'));
      }
      if (searchField) {
        searchSignals.push(sig('structure',
          'form fields include a search input'));
      }
      if (tag === 'form') {
        searchSignals.push(sig('tag', 'source element is a <form>'));
      }
      add('search-form', 'search-form', searchSignals,
        searchSignals.length >= 2 ? 'strong' : 'weak');
    }

    /* --- pricing --- */
    if (type === 'price-list' ||
        (s.priceRows >= 2 && s.buttons === 0 && s.headings <= 1 &&
         type !== 'pricing-table' && type !== 'price-table')) {
      var plSignals = [];
      if (type === 'price-list') {
        plSignals.push(sig('capture-type', 'captured type "price-list"'));
      }
      if (s.priceRows >= 2) {
        plSignals.push(sig('text-shape',
          s.priceRows + ' child rows each carrying a price value'));
        plSignals.push(sig('structure',
          'rows repeat as a list with no buttons or headings'));
      }
      add('price-list', 'price-list', plSignals,
        plSignals.length >= 2 ? 'strong' : 'weak');
    }
    var pricingCards = s.kids.filter(function (c) {
      var cs = componentSignals(c);
      return cs.priceInText && (cs.lists >= 1 || cs.buttons >= 1);
    }).length;
    if (pricingCards >= 2) {
      addPattern('pricing-composition', [
        sig('structure', pricingCards +
          ' repeated pricing cards captured'),
        sig('text-shape', 'each card carries a price and a feature ' +
          'list or button')], 'strong');
    } else if (type === 'pricing-table' || type === 'price-table' ||
        type === 'pricing' ||
        (s.priceInText && s.lists >= 1 && s.buttons >= 1 &&
         s.headings >= 1)) {
      var ptSignals = [];
      if (['pricing-table', 'price-table', 'pricing']
          .indexOf(type) !== -1) {
        ptSignals.push(sig('capture-type',
          'captured type "' + type + '"'));
      }
      if (s.priceInText) {
        ptSignals.push(sig('text-shape', 'a price value is captured'));
      }
      if (s.lists >= 1) {
        ptSignals.push(sig('structure',
          'a feature list is captured'));
      }
      if (s.buttons >= 1) {
        ptSignals.push(sig('structure', 'a plan button is captured'));
      }
      add('price-table', 'pricing-table', ptSignals,
        ptSignals.length >= 2 ? 'strong' : 'weak');
    }

    /* --- composite content widgets --- */
    if (type === 'icon-box' ||
        (s.icons >= 1 && s.headings >= 1 && s.texts >= 1 &&
         s.images === 0 && s.kids.length <= 4 &&
         ['card', 'section', 'hero'].indexOf(type) === -1)) {
      var ibSignals = [];
      if (type === 'icon-box') {
        ibSignals.push(sig('capture-type', 'captured type "icon-box"'));
      }
      if (s.icons >= 1) ibSignals.push(sig('structure', 'an icon child is captured'));
      if (s.headings >= 1 && s.texts >= 1) {
        ibSignals.push(sig('structure', 'heading plus text children captured'));
      }
      add('icon-box', 'icon-box', ibSignals,
        ibSignals.length >= 2 ? 'strong' : 'weak');
    }
    if (type === 'image-box' ||
        (s.images === 1 && s.headings >= 1 && s.texts >= 1 &&
         s.buttons === 0 && s.kids.length <= 4 &&
         ['card', 'section', 'hero', 'card-group'].indexOf(type) === -1)) {
      var imbSignals = [];
      if (type === 'image-box') {
        imbSignals.push(sig('capture-type', 'captured type "image-box"'));
      }
      if (s.images === 1) imbSignals.push(sig('media', 'one image child captured'));
      if (s.headings >= 1 && s.texts >= 1) {
        imbSignals.push(sig('structure', 'heading plus text children captured'));
      }
      add('image-box', 'image-box', imbSignals,
        imbSignals.length >= 2 ? 'strong' : 'weak');
    }
    var numericText = /^[\d][\d,.]*\s?[%+kKmM]?$/.test(textOf(comp)) ||
      s.kids.some(function (c) {
        return /^[\d][\d,.]*\s?[%+kKmM]?$/.test(textOf(c));
      });
    if (type === 'counter' || (numericText && s.texts >= 1 &&
        s.kids.length <= 3 && s.buttons === 0 && s.images === 0 &&
        ['heading', 'text', 'card'].indexOf(type) === -1)) {
      var counterSignals = [];
      if (type === 'counter') {
        counterSignals.push(sig('capture-type', 'captured type "counter"'));
      }
      if (numericText) {
        counterSignals.push(sig('text-shape',
          'a standalone numeric value is captured'));
      }
      if (s.texts >= 1 || textOf(comp)) {
        counterSignals.push(sig('structure', 'a label accompanies the number'));
      }
      add('counter', 'counter', counterSignals,
        counterSignals.length >= 2 ? 'strong' : 'weak');
    }
    if (type === 'gallery' || type === 'image-gallery' ||
        (s.images >= 3 && s.headings === 0 && s.texts === 0 &&
         !/carousel|slider/.test(s.interaction))) {
      var galSignals = [];
      if (type === 'gallery' || type === 'image-gallery') {
        galSignals.push(sig('capture-type', 'captured type "' + type + '"'));
      }
      if (s.images >= 3) {
        galSignals.push(sig('media', s.images + ' image children captured'));
      }
      if (s.repeated) {
        galSignals.push(sig('structure', 'images form a repeated pattern'));
      }
      var filterEvidence = /filter/.test(s.interaction) ||
        comp.filterable === true;
      add(filterEvidence ? 'gallery' : 'image-gallery', 'gallery',
        galSignals, galSignals.length >= 2 ? 'strong' : 'weak');
    }
    if (type === 'testimonial' || tag === 'blockquote' ||
        (s.kids.some(function (c) { return c.tag === 'blockquote'; }) &&
         s.images >= 1)) {
      var tesSignals = [];
      if (type === 'testimonial') {
        tesSignals.push(sig('capture-type', 'captured type "testimonial"'));
      }
      if (tag === 'blockquote' ||
          s.kids.some(function (c) { return c.tag === 'blockquote'; })) {
        tesSignals.push(sig('tag', 'quote markup captured'));
      }
      if (s.images >= 1 || s.headings >= 1 || s.texts >= 2) {
        tesSignals.push(sig('structure',
          'author/name or supporting text captured beside the quote'));
      }
      add('testimonial', 'testimonial', tesSignals,
        tesSignals.length >= 2 ? 'strong' : 'weak');
    }
    var bgImage = comp.styles &&
      has(comp.styles['background-image']) &&
      comp.styles['background-image'] !== 'none';
    if (type === 'call-to-action' || type === 'cta' ||
        (bgImage && s.headings >= 1 && s.buttons >= 1 &&
         type !== 'hero' && type !== 'section')) {
      var ctaSignals = [];
      if (type === 'call-to-action' || type === 'cta') {
        ctaSignals.push(sig('capture-type', 'captured type "' + type + '"'));
      }
      if (bgImage) {
        ctaSignals.push(sig('styles', 'a background image is captured', 'Measured'));
      }
      if (s.headings >= 1 && s.buttons >= 1) {
        ctaSignals.push(sig('structure', 'heading plus button captured'));
      }
      add('call-to-action', 'call-to-action', ctaSignals,
        ctaSignals.length >= 2 ? 'strong' : 'weak');
    }
    if (type === 'social-icons' || type === 'social' ||
        s.socialLinks >= 2) {
      var socSignals = [];
      if (type === 'social-icons' || type === 'social') {
        socSignals.push(sig('capture-type', 'captured type "' + type + '"'));
      }
      if (s.socialLinks >= 2) {
        socSignals.push(sig('structure',
          s.socialLinks + ' social network links captured'));
        socSignals.push(sig('text-shape',
          'link targets name social networks'));
      }
      add('social-icons', 'social-icons', socSignals,
        socSignals.length >= 2 ? 'strong' : 'weak');
    }

    /* --- dynamic listing / Loop rule (F5) --- */
    if (['cms-listing', 'dynamic-listing', 'loop-grid',
         'loop-carousel', 'post-listing', 'posts'].indexOf(type) !== -1 ||
        s.dynamism.kind === 'dynamic-query') {
      var loopSignals = [];
      if (type) {
        loopSignals.push(sig('capture-type', 'captured type "' + type + '"'));
      }
      loopSignals.push(sig('content-source', s.dynamism.detail,
        s.dynamism.evidence));
      if (s.dynamism.kind === 'dynamic-query') {
        add(/carousel|slider/.test(s.interaction)
          ? 'loop-carousel' : 'loop-grid', 'cms-listing',
          loopSignals, 'strong');
      } else {
        /* Ambiguous: recorded as a weak candidate so the decision
         * rejects it explicitly instead of guessing Loop. */
        add('loop-grid', 'cms-listing', loopSignals, 'weak');
      }
    }

    /* --- pattern candidates --- */
    if (type === 'card-group' ||
        (s.repeated && s.kids.length >= 2 &&
         s.kids.every(function (c) { return childList(c).length >= 1; }) &&
         ['section', 'container', 'generic'].indexOf(type) !== -1 &&
         pricingCards < 2)) {
      addPattern('card-grid', [
        sig('structure', s.kids.length +
          ' repeated sibling blocks captured'),
        sig('content-source', s.dynamism.detail, s.dynamism.evidence)],
        type === 'card-group' || s.kids.length >= 3
          ? 'strong' : 'weak');
    }
    if (type === 'hero') {
      addPattern('hero-overlay', [
        sig('capture-type', 'captured type "hero"'),
        sig('structure', s.kids.length +
          ' content children captured inside the hero')], 'strong');
    }
    if (type === 'pill' || type === 'badge' ||
        (textOf(comp) && textOf(comp).length <= 40 && !comp.href &&
         s.kids.length === 0 && comp.styles &&
         /999|50%|pill/.test(str(comp.styles['border-radius'])) &&
         ['heading', 'text', 'button', 'link'].indexOf(type) === -1)) {
      addPattern('pill-badge', [
        sig('capture-type', 'captured type "' + type + '"'),
        sig('styles', 'short label with pill radius captured',
          'Measured')], type === 'pill' || type === 'badge'
          ? 'strong' : 'weak');
    }
    if (s.kids.length >= 2 && s.buttons === s.kids.length) {
      addPattern('button-group', [
        sig('structure', s.buttons + ' button/link children and ' +
          'nothing else captured')], 'strong');
    }
    if (tag === 'figure' && (s.images >= 1 || comp.src)) {
      add('image', 'image-caption', [
        sig('tag', 'source element is a <figure>'),
        sig('media', 'image with caption structure captured')],
        'strong');
    }
    if (type === 'footer' || tag === 'footer') {
      addPattern('footer-columns', [
        sig('capture-type', 'captured footer (type "' + type + '")'),
        sig('structure', s.kids.length + ' footer children captured')],
        'strong');
    }

    /* Established type table: one signal among several (F2), still
     * the door for the core leaf widgets. */
    var tableWidget = TYPE_TO_WIDGET[type];
    if (tableWidget && !out.some(function (c) {
      return c.widget === tableWidget;
    })) {
      var tableSignals = [sig('capture-type',
        'captured type "' + type + '" (type table)')];
      if (tag) tableSignals.push(sig('tag', 'source tag <' + tag + '>'));
      if (textOf(comp)) {
        tableSignals.push(sig('text-shape',
          'captured text "' + shortText(textOf(comp), 40) + '"',
          'Measured'));
      }
      if (s.kids.length) {
        tableSignals.push(sig('structure',
          s.kids.length + ' children captured'));
      }
      add(tableWidget, type, tableSignals, 'strong');
    }
    /* Tag/role evidence for untyped leaf content. */
    if (!out.length) {
      if (/^h[1-6]$/.test(tag) && textOf(comp)) {
        add('heading', 'heading', [sig('tag', 'source tag <' + tag + '>'),
          sig('text-shape', 'heading text captured', 'Measured')],
          'strong');
      } else if (tag === 'img' && comp.src) {
        add('image', 'image', [sig('tag', 'source tag <img>'),
          sig('media', 'image source captured')], 'strong');
      } else if (tag === 'p' && textOf(comp)) {
        add('text-editor', 'text', [sig('tag', 'source tag <p>'),
          sig('text-shape', 'paragraph text captured', 'Measured')],
          'strong');
      }
    }
    return out;
  }

  /* ---------------------------------------------------------------- */
  /* Phase 3 Group J: availability-aware recommendations. A Pro or  */
  /* declared-unavailable widget is never silently planned: present */
  /* proceeds labelled, unknown proceeds only with the unverified   */
  /* flag and the fallback named, absent reroutes to the           */
  /* documented free alternative, container pattern or addon        */
  /* discussion with the trade-off recorded (J1/J4).                */
  /* ---------------------------------------------------------------- */
  var PRO_FREE_ALTERNATIVES = {
    form: { kind: 'addon-discussion', name: 'form',
      trade_off: 'no verified native form widget path without Elementor Pro; fields, validation and submission handling need a dedicated form plugin category or Pro added' },
    'nav-menu': { kind: 'pattern', name: 'menu-link-list',
      trade_off: 'menu items become individual Buttons in a container; no WordPress menu integration and no native hamburger toggle' },
    'mega-menu': { kind: 'pattern', name: 'menu-link-list',
      trade_off: 'mega panels become nested containers of Buttons; panel behaviour is approximated, not reproduced' },
    'search-form': { kind: 'addon-discussion', name: 'search-form',
      trade_off: 'no verified free native search widget path in the baseline pack; search behaviour needs a dedicated search addon category or Pro added' },
    slides: { kind: 'widget', name: 'image-carousel',
      trade_off: 'image carousel carries the images; slide headings, text and buttons are not reproduced inside slides' },
    'media-carousel': { kind: 'widget', name: 'image-carousel',
      trade_off: 'image carousel carries the images; video/media slide behaviour is not reproduced' },
    'testimonial-carousel': { kind: 'widget', name: 'testimonial',
      trade_off: 'one static testimonial structure per quote in a container; carousel rotation is not reproduced' },
    gallery: { kind: 'widget', name: 'image-gallery',
      trade_off: 'basic image grid only; filtering and Pro gallery layouts are not reproduced' },
    'call-to-action': { kind: 'pattern', name: 'hero-overlay',
      trade_off: 'container with background/overlay plus Heading, Text and Button widgets; CTA skin effects are approximated' },
    'price-table': { kind: 'pattern', name: 'pricing-composition',
      trade_off: 'pricing card composed from containers and native widgets; ribbon and table-specific styling are approximated' },
    'price-list': { kind: 'widget', name: 'icon-list',
      trade_off: 'icon list rows carry item text; price alignment columns are approximated' },
    'loop-grid': { kind: 'pattern', name: 'card-grid',
      trade_off: 'static card grid only; dynamic query, pagination and template-driven updates are not reproduced' },
    'loop-carousel': { kind: 'pattern', name: 'card-grid',
      trade_off: 'static card grid only; dynamic query and carousel rotation are not reproduced' },
    posts: { kind: 'pattern', name: 'card-grid',
      trade_off: 'static cards only; post query and archive behaviour are not reproduced' },
    'archive-posts': { kind: 'pattern', name: 'card-grid',
      trade_off: 'static cards only; archive query behaviour is not reproduced' },
    'animated-headline': { kind: 'widget', name: 'heading',
      trade_off: 'static heading text; rotating/animated words are not reproduced' },
    'flip-box': { kind: 'widget', name: 'icon-box',
      trade_off: 'static icon box; flip-on-hover behaviour is not reproduced' },
    hotspot: { kind: 'widget', name: 'image',
      trade_off: 'plain image; hotspot markers and tooltips are not reproduced' },
    countdown: { kind: 'widget', name: 'heading',
      trade_off: 'static text only; live countdown behaviour is not reproduced' },
    'share-buttons': { kind: 'widget', name: 'social-icons',
      trade_off: 'social profile icons only; share actions are not reproduced' },
    'table-of-contents': { kind: 'widget', name: 'icon-list',
      trade_off: 'manual anchor list; automatic heading scanning is not reproduced' },
    'off-canvas': { kind: 'pattern', name: 'generic-content-stack',
      trade_off: 'static container content; slide-in panel behaviour is not reproduced' },
    login: { kind: 'addon-discussion', name: 'login',
      trade_off: 'no verified free native login widget path in the baseline pack; authentication needs a dedicated addon category or Pro added' },
    'author-box': { kind: 'pattern', name: 'icon-text-rows',
      trade_off: 'composed avatar/text rows; dynamic author data is not reproduced' },
    sitemap: { kind: 'widget', name: 'icon-list',
      trade_off: 'manual link list; automatic sitemap generation is not reproduced' },
    blockquote: { kind: 'widget', name: 'text-editor',
      trade_off: 'rich text quote; blockquote-specific styling is approximated' },
    lottie: { kind: 'widget', name: 'image',
      trade_off: 'static image only; Lottie animation is not reproduced' },
    'code-highlight': { kind: 'widget', name: 'text-editor',
      trade_off: 'plain text code block; syntax highlighting is not reproduced' },
    'video-playlist': { kind: 'widget', name: 'video',
      trade_off: 'single video only; playlist behaviour is not reproduced' },
    reviews: { kind: 'widget', name: 'testimonial',
      trade_off: 'static testimonial structures; review aggregation is not reproduced' },
    portfolio: { kind: 'widget', name: 'image-gallery',
      trade_off: 'basic image grid; portfolio filtering is not reproduced' }
  };
  function freeAlternativeFor(widget) {
    return PRO_FREE_ALTERNATIVES[widget] || {
      kind: 'pattern', name: 'generic-content-stack',
      trade_off: 'generic Container plus Heading/Text/Image/' +
        'Button structure; the specialized behaviour of "' +
        widget + '" is not reproduced'
    };
  }
  /* Gate state for one candidate widget against the target.
   * Returns {outcome, ...}; reroute outcomes carry the
   * alternative. Observed presence beats declared absence
   * (conflict already recorded at merge time). */
  function availabilityGateFor(name, entry, target) {
    var widgetState = widgetAvailability(target, name);
    var alternative = freeAlternativeFor(name);
    var base = {
      dependence: entry && entry.pro
        ? 'Elementor Pro widget "' + name + '"'
        : 'widget "' + name + '"',
      widget: name,
      tier: entry && entry.pro ? 'pro' : 'free',
      widget_availability: widgetState,
      fallback: alternative,
      assumed_installed: false
    };
    if (widgetState.status ===
        'observed-on-designated-page') {
      return Object.assign(base, {
        outcome: 'proceed-detected', target_state: 'detected',
        source: 'detected',
        detail: 'widget rendered on the user-designated page; ' +
          'available there' });
    }
    if (widgetState.status === 'declared-unavailable' ||
        widgetState.status ===
          'absent-from-provided-export') {
      return Object.assign(base, {
        outcome: alternative.kind === 'addon-discussion'
          ? 'addon-discussion'
          : alternative.kind === 'pattern'
            ? 'rerouted-container-pattern'
            : 'rerouted-free-alternative',
        target_state: widgetState.status,
        source: widgetState.source, reroute: true,
        detail: 'widget is ' + widgetState.status + ' (' +
          widgetState.source + '); rerouted to ' +
          alternative.kind + ' "' + alternative.name +
          '". Trade-off: ' + alternative.trade_off });
    }
    if (!entry || !entry.pro) {
      return Object.assign(base, {
        outcome: 'not-applicable', target_state: 'free-widget',
        source: widgetState.source,
        detail: 'free baseline widget; no Pro gate applies' });
    }
    if (target.pro === 'present') {
      var detected = target.pro_source === 'detected';
      return Object.assign(base, {
        outcome: detected ? 'proceed-detected'
          : 'proceed-declared',
        target_state: 'present',
        source: target.pro_source || target.source,
        detail: detected
          ? 'Elementor Pro presence detected on the ' +
            'designated page (rendered Pro widget)'
          : 'Elementor Pro declared present by the user ' +
            '(not detected)' });
    }
    if (target.pro === 'absent') {
      return Object.assign(base, {
        outcome: alternative.kind === 'addon-discussion'
          ? 'addon-discussion'
          : alternative.kind === 'pattern'
            ? 'rerouted-container-pattern'
            : 'rerouted-free-alternative',
        target_state: 'absent',
        source: target.pro_source || 'user-declared',
        reroute: true,
        detail: 'Elementor Pro declared absent on the ' +
          'target; Pro widget "' + name + '" is not planned ' +
          'there. Rerouted to ' + alternative.kind + ' "' +
          alternative.name + '". Trade-off: ' +
          alternative.trade_off });
    }
    return Object.assign(base, {
      outcome: 'proceed-unverified-with-fallback',
      target_state: 'unknown', source: 'not-detected',
      detail: 'Elementor Pro availability is unverified for ' +
        'the target; this Pro widget proceeds only with that ' +
        'flag. If Pro is absent there, the fallback is ' +
        alternative.kind + ' "' + alternative.name +
        '". Trade-off: ' + alternative.trade_off });
  }
  /* ---- choice analysis (F2/F3/F5/F6) ---- */
  function analyzeChoice(comp, pack, notes, options) {
    notes = notes || [];
    var target = normalizeTarget(options, pack);
    var absence = absenceRecordFor(comp, pack);
    var candidates = generateCandidates(comp, pack, options);
    var rejected = [];
    var classification = comp.confidence_level || 'Medium';
    if (absence && ABSENCE_TYPES[comp.type]) {
      notes.push('Known absence (Not Detected): "' + absence.name +
        '" is not in the baseline Knowledge Pack inventory, so no ' +
        'widget profile is fabricated for it. ' + absence.fallback);
      rejected.push({ candidate: absence.name,
        reason: 'known absence from the baseline inventory; ' +
          'capability Not Detected, routed around with a container ' +
          'pattern (C10/D4)', evidence: 'Not Detected' });
      if (comp.type === 'product-listing' ||
          comp.type === 'product-grid' || comp.type === 'shop') {
        rejected.push({ candidate: 'loop-grid',
          reason: 'product query capability for the absent ' +
            'WooCommerce widgets is Not Detected in the baseline; ' +
            'Loop is not guessed for a product listing (F5)',
          evidence: 'Not Detected' });
      }
      return { chosen: null, absence: absence, candidates: candidates,
        rejected: rejected, source_pattern: comp.type,
        gate: { outcome: 'rerouted-container-pattern',
          dependence: 'absence-record widget "' + absence.name +
            '"', widget: null, tier: 'absence',
          target_state: 'not-in-baseline',
          source: 'baseline-pack', assumed_installed: false,
          fallback: { kind: 'pattern',
            name: 'generic-content-stack',
            trade_off: absence.fallback },
          detail: 'natural widget absent from the baseline ' +
            'inventory (capability Not Detected); container ' +
            'pattern or addon discussion, never a fabricated ' +
            'profile (C10/J4)' },
        signals: [sig('capture-type',
          'captured type "' + comp.type + '"')],
        classification: classification, target: target };
    }
    var patternCandidate = null;
    candidates.forEach(function (c) {
      if (c.kind === 'pattern' && c.strength === 'strong' &&
          !patternCandidate) patternCandidate = c;
    });
    /* Static repeated blocks never decide Loop Grid (F5). */
    var signals0 = componentSignals(comp);
    if (patternCandidate && patternCandidate.pattern === 'card-grid' &&
        signals0.dynamism.kind === 'static') {
      rejected.push({ candidate: 'loop-grid',
        reason: 'static card grid with no dynamic query evidence; ' +
          'Loop Grid is only for actual dynamic CMS/product query ' +
          'content (v4 8.5)', evidence: 'Inferred' });
    }
    var partialChoice = null;
    var widgetCandidates = candidates.filter(function (c) {
      return c.kind === 'widget';
    });
    for (var i = 0; i < widgetCandidates.length; i++) {
      var cand = widgetCandidates[i];
      if (cand.strength === 'weak') {
        rejected.push({ candidate: cand.widget,
          reason: 'insufficient captured evidence (' +
            cand.signals.length + ' signal); a specialized widget ' +
            'needs at least two independent signals, so this is not ' +
            'guessed (F2/F3)', evidence: 'Not Detected' });
        continue;
      }
      /* F3: Low classification plus evidence-only specialized
       * candidate with no explicit type signal decides generic. */
      var hasTypeSignal = cand.signals.some(function (x) {
        return x.signal === 'capture-type';
      });
      if (classification === 'Low' && !hasTypeSignal &&
          cand.signals.length < 3 &&
          !TYPE_TO_WIDGET[comp.type]) {
        rejected.push({ candidate: cand.widget,
          reason: 'capture classification confidence is Low and the ' +
            'evidence is indirect; generic structure preferred ' +
            '(v4 8.5, F3)', evidence: 'Inferred' });
        continue;
      }
      var wanted = cand.widget;
      var chain = [wanted].concat(WIDGET_FALLBACKS[wanted] || []);
      for (var j = 0; j < chain.length; j++) {
        var name = chain[j];
        var entry = pack.widgets[name];
        if (!entry) {
          rejected.push({ candidate: name,
            reason: 'not present in the Knowledge Pack whitelist',
            evidence: 'Not Detected' });
          continue;
        }
        if (entry.blacklisted || name === 'html') {
          rejected.push({ candidate: name,
            reason: 'blacklisted widget, never recommended' +
              (entry.blacklisted_reason
                ? ': ' + entry.blacklisted_reason : ''),
            evidence: 'Source' });
          continue;
        }
        if (SHARED_STACKS[name] ||
            (entry.profile && entry.profile.status &&
             entry.profile.status.recommendable === false)) {
          notes.push('"' + name + '" is a shared control stack or ' +
            'non-recommendable record, not a placeable widget, so ' +
            'it is never recommended.');
          rejected.push({ candidate: name,
            reason: 'shared stack / non-recommendable profile record',
            evidence: 'Source' });
          continue;
        }
        /* J1/J4 gate: Pro absent / declared unavailable /
         * export-absent reroutes before any choice is made. */
        var gate = availabilityGateFor(name, entry, target);
        if (gate.reroute) {
          rejected.push({ candidate: name,
            reason: gate.detail, evidence: 'Inferred' });
          notes.push('Availability gate: ' + gate.detail);
          var alt = gate.fallback;
          if (alt.kind === 'addon-discussion') {
            return { chosen: { key: null, widget: name,
                entry: entry, addon_discussion: true,
                confidence: 'Low', partial: false, gate: gate },
              absence: null, candidates: candidates,
              rejected: rejected,
              source_pattern: cand.pattern, signals: cand.signals,
              classification: classification, target: target,
              gate: gate, mega_unverified: !!cand.mega_unverified,
              pattern_candidate: patternCandidate };
          }
          if (alt.kind === 'widget' && pack.widgets[alt.name] &&
              !pack.widgets[alt.name].pro &&
              !pack.widgets[alt.name].blacklisted &&
              pack.widgets[alt.name].behaviour_coverage !==
                'partial') {
            return { chosen: { key: alt.name,
                entry: pack.widgets[alt.name],
                confidence: 'Low', partial: false, gate: gate,
                rerouted_from: name },
              absence: null, candidates: candidates,
              rejected: rejected,
              source_pattern: cand.pattern, signals: cand.signals,
              classification: classification, target: target,
              gate: gate, mega_unverified: !!cand.mega_unverified,
              pattern_candidate: patternCandidate };
          }
          return { chosen: null, absence: null,
            candidates: candidates, rejected: rejected,
            source_pattern: cand.pattern, signals: cand.signals,
            classification: classification, target: target,
            gate: gate, mega_unverified: !!cand.mega_unverified,
            pattern_candidate: { kind: 'pattern', widget: null,
              pattern: alt.name, signals: cand.signals,
              strength: 'strong' } };
        }
        if (entry.behaviour_coverage === 'partial') {
          if (!partialChoice) {
            partialChoice = { key: name, entry: entry,
              candidate: cand };
          }
          rejected.push({ candidate: name,
            reason: 'partial-coverage profile; a full-coverage ' +
              'alternative is preferred where one exists (C9)',
            evidence: 'Source' });
          continue;
        }
        if (name !== wanted) {
          notes.push('The first choice widget "' + wanted +
            '" is not available in the Knowledge Pack whitelist' +
            (partialChoice ? ' at full behaviour coverage' : '') +
            ', so "' + name + '" is used instead.');
        }
        return { chosen: { key: name, entry: entry,
            confidence: 'Medium', partial: false, gate: gate,
            mega_unverified: !!cand.mega_unverified },
          absence: null, candidates: candidates, rejected: rejected,
          source_pattern: cand.pattern, signals: cand.signals,
          classification: classification, target: target,
          gate: gate, pattern_candidate: patternCandidate };
      }
    }
    if (partialChoice) {
      /* Remove the deferral rejection for the widget we now choose. */
      rejected = rejected.filter(function (r) {
        return !(r.candidate === partialChoice.key &&
          /partial-coverage/.test(r.reason));
      });
      notes.push('Partial-coverage knowledge: "' + partialChoice.key +
        '" behaviour coverage is partial in the baseline pack, so ' +
        'this choice is lower-confidence (Low) and its limits must ' +
        'be verified against the target. No full-coverage native ' +
        'alternative exists in the whitelist for this component.');
      var partialGate = availabilityGateFor(partialChoice.key,
        partialChoice.entry, target);
      return { chosen: { key: partialChoice.key,
          entry: partialChoice.entry, confidence: 'Low',
          partial: true, gate: partialGate },
        absence: null, candidates: candidates, rejected: rejected,
        source_pattern: partialChoice.candidate.pattern,
        signals: partialChoice.candidate.signals,
        classification: classification, target: target,
        gate: partialGate, pattern_candidate: patternCandidate };
    }
    if (TYPE_TO_WIDGET[comp.type]) {
      notes.push('No whitelisted widget is available for the captured "' +
        comp.type + '" element, so it is rebuilt as a container ' +
        'with native widgets inside.');
    }
    return { chosen: null, absence: absence, candidates: candidates,
      rejected: rejected, gate: null,
      source_pattern: patternCandidate ? patternCandidate.pattern
        : (comp.type || 'generic'),
      signals: patternCandidate ? patternCandidate.signals
        : [sig('capture-type', 'captured type "' +
            (comp.type || 'generic') + '"')],
      classification: classification, target: target,
      pattern_candidate: patternCandidate };
  }

  function chooseWidget(comp, pack, notes, options) {
    var analysis = analyzeChoice(comp, pack, notes || [], options);
    if (!analysis.chosen) return null;
    var chosen = analysis.chosen;
    chosen.candidates = analysis.candidates;
    chosen.rejected_alternatives = analysis.rejected;
    chosen.source_pattern = analysis.source_pattern;
    chosen.signals = analysis.signals;
    return chosen;
  }

  /* ---- E2: capability claim traceability ---- */
  function resolveClaimReference(ref, pack) {
    if (!ref || !ref.kind) return false;
    pack = pack || {};
    var entry = ref.widget && pack.widgets
      ? pack.widgets[ref.widget] : null;
    if (ref.kind === 'control') {
      var controls = ref.widget === 'container'
        ? (pack.container && pack.container.controls)
        : ref.widget === 'advanced_shared'
          ? (pack.advanced_shared && pack.advanced_shared.controls)
          : entry && entry.controls;
      return (controls || []).some(function (c) {
        return c.i === ref.control_id;
      });
    }
    if (ref.kind === 'limitation') {
      return !!entry && Array.isArray(entry.limitations) &&
        !!entry.limitations[ref.index];
    }
    if (ref.kind === 'behaviour-note') {
      return !!entry && !!(entry.capability ||
        (entry.profile && entry.profile.purpose));
    }
    if (ref.kind === 'profile-field') {
      return !!entry && !!entry.profile &&
        entry.profile[ref.field] !== undefined &&
        entry.profile[ref.field] !== null &&
        entry.profile[ref.field] !== '';
    }
    if (ref.kind === 'fallback-pattern') {
      return !!entry && (entry.css_fallbacks || []).some(function (f) {
        return f.id === ref.id;
      });
    }
    if (ref.kind === 'absence-record') {
      var records = pack.absence_records &&
        pack.absence_records.records;
      return (records || []).some(function (r) {
        return r.name === ref.id;
      });
    }
    if (ref.kind === 'pattern-profile') {
      return !!patternByName(ref.id) ||
        !!(pack.pattern_profiles && pack.pattern_profiles[ref.id]) ||
        ref.id === 'container';
    }
    return false;
  }

  function validateCapabilityClaims(claims, pack) {
    var errors = [];
    (claims || []).forEach(function (claim, i) {
      if (!claim || !claim.claim) {
        errors.push('claim ' + i + ' has no claim text');
        return;
      }
      if (!resolveClaimReference(claim.reference, pack)) {
        errors.push('claim ' + i + ' ("' +
          shortText(claim.claim, 60) + '") has no resolvable ' +
          'profile reference; recorded as Not Detected (E2)');
      }
    });
    return { ok: errors.length === 0, errors: errors };
  }

  /* An untraceable claim cannot justify a decision: it is relabelled
   * Not Detected, confidence drops to Low, and the downgrade is
   * recorded on the decision instead of hidden. */
  function sanitizeDecision(decision, pack) {
    var copy = JSON.parse(JSON.stringify(decision));
    var check = validateCapabilityClaims(copy.capability_claims, pack);
    copy.traceability = {
      status: check.ok ? 'traced' : 'untraceable-claim-downgraded',
      errors: check.errors
    };
    if (!check.ok) {
      copy.capability_claims = (copy.capability_claims || [])
        .map(function (claim) {
          if (resolveClaimReference(claim.reference, pack)) {
            return claim;
          }
          return { claim: claim.claim, reference: claim.reference ||
              null, evidence: 'Not Detected',
            downgraded: 'no resolvable profile reference (E2)' };
        });
      copy.confidence = 'Low';
      if (copy.confidence_inputs) {
        copy.confidence_inputs.traceability = 'untraceable-claim';
      }
      copy.evidence_needed = (copy.evidence_needed || []).concat([
        'a profile reference (control id, limitation, behaviour ' +
        'note or fallback pattern) for every capability claim']);
    }
    return copy;
  }

  /* ---- F4: container reconstruction owning properties ---- */
  function wrapperOwningProperties(comp) {
    var s = (comp && comp.styles) || {};
    var owning = [];
    if (has(s['background-color']) &&
        !isTransparent(s['background-color'])) {
      owning.push('background-color: ' + s['background-color']);
    }
    if (has(s['background-image']) && s['background-image'] !== 'none') {
      owning.push('background-image');
    }
    if (['absolute', 'fixed', 'sticky', 'relative']
        .indexOf(s.position) !== -1) {
      owning.push('position: ' + s.position);
    }
    if (has(s.width) && s.width !== 'auto') {
      owning.push('width: ' + s.width);
    }
    if (has(s['max-width']) && s['max-width'] !== 'none') {
      owning.push('max-width: ' + s['max-width']);
    }
    if (has(s.overflow) && s.overflow !== 'visible') {
      owning.push('overflow: ' + s.overflow);
    }
    if (has(s['overflow-x']) && s['overflow-x'] !== 'visible') {
      owning.push('overflow-x: ' + s['overflow-x']);
    }
    if (['flex', 'grid', 'inline-flex', 'inline-grid']
        .indexOf(s.display) !== -1) {
      owning.push('display: ' + s.display + ' (shared layout)');
    }
    if (has(s.gap) && s.gap !== 'normal' && s.gap !== '0px') {
      owning.push('gap: ' + s.gap);
    }
    if (has(s.padding) && !isZeroBox(s.padding)) {
      owning.push('padding: ' + s.padding);
    }
    if (has(s.margin) && !isZeroBox(s.margin)) {
      owning.push('margin: ' + s.margin);
    }
    if (has(s['border-top-width']) && s['border-top-width'] !== '0px') {
      owning.push('border: ' + s['border-top-width']);
    }
    if (has(s['border-radius']) && s['border-radius'] !== '0px') {
      owning.push('border-radius: ' + s['border-radius']);
    }
    if (has(s['box-shadow']) && s['box-shadow'] !== 'none') {
      owning.push('box-shadow');
    }
    return owning;
  }

  function containerReconstruction(comp, kind) {
    var owning = wrapperOwningProperties(comp);
    var kids = childList(comp);
    var ownText = textOf(comp) && !kids.length;
    if (owning.length) {
      return { action: 'keep-container', owning_properties: owning,
        evidence: 'Measured',
        detail: 'parent kept because it owns ' +
          owning.join('; ') + ' (v4 8.5)' };
    }
    if (kids.length === 1 && !ownText) {
      return { action: 'drop-wrapper', owning_properties: [],
        evidence: 'Measured',
        detail: 'single-child wrapper owning no background, ' +
          'positioning, width, overflow or shared layout; merge ' +
          'into the parent instead of adding a meaningless ' +
          'container (v4 8.5)' };
    }
    return { action: 'keep-as-layout', owning_properties: owning,
      evidence: 'Inferred',
      detail: 'container kept to arrange ' + kids.length +
        ' captured children; no owning visual property captured' };
  }

  /* ---- decision record builder (E1/F1/F6/F8) ---- */
  var CONTENT_CONTROLS = {
    heading: ['title', 'header_size', 'link'],
    'text-editor': ['editor'],
    image: ['image', 'caption'],
    button: ['text', 'link'],
    video: ['youtube_url', 'vimeo_url', 'hosted_url'],
    'icon-list': ['icon_list'],
    form: ['form_fields', 'button_text', 'form_name'],
    accordion: ['tabs'], toggle: ['tabs'],
    'nav-menu': ['menu'], tabs: ['tabs'],
    'nested-tabs': ['tabs'], 'nested-accordion': ['tabs'],
    'price-table': ['heading', 'price', 'features_list', 'button_text'],
    'price-list': ['price_list'],
    counter: ['ending_number', 'title'],
    testimonial: ['testimonial_content', 'testimonial_name'],
    'social-icons': ['social_icon_list'],
    'search-form': ['placeholder'],
    'icon-box': ['selected_icon', 'title_text', 'description_text'],
    'image-box': ['image', 'title_text', 'description_text'],
    'call-to-action': ['title', 'description', 'button'],
    gallery: ['gallery', 'galleries'],
    'image-gallery': ['gallery'],
    slides: ['slides'], 'media-carousel': ['slides'],
    'image-carousel': ['carousel'],
    'testimonial-carousel': ['slides'],
    'loop-grid': ['posts_post_type'],
    'loop-carousel': ['posts_post_type'],
    'mega-menu': ['menu_items']
  };

  function nativeControlsUsed(mapped, pack) {
    var used = [];
    var seen = {};
    var key = mapped.widgetKey;
    var entry = key && pack.widgets ? pack.widgets[key] : null;
    function add(id, property, source) {
      if (!id || seen[id]) return;
      var refWidget = source === 'advanced' ? 'advanced_shared'
        : source === 'container' ? 'container' : key;
      if (!resolveClaimReference({ kind: 'control',
          widget: refWidget, control_id: id }, pack)) return;
      seen[id] = 1;
      used.push({ control_id: id, property: property || id,
        source: source || 'widget' });
    }
    (CONTENT_CONTROLS[key] || []).forEach(function (id) {
      add(id, 'content field', 'widget');
    });
    (mapped.property_assignments || []).forEach(function (a) {
      add(a.control_id, a.property, a.source);
    });
    (mapped.responsive_decisions || []).forEach(function (d) {
      if (d.outcome !== 'native') return;
      var baseId = String(d.control_id)
        .replace(/_(tablet|mobile|laptop|widescreen|tablet_extra|mobile_extra)$/, '');
      add(baseId, d.property + ' (' + d.device_mode + ')',
        mapped.kind === 'container' ? 'container' : 'widget');
    });
    ['content', 'style', 'advanced'].forEach(function (bucket) {
      ((mapped.native && mapped.native[bucket]) || [])
        .forEach(function (line) {
          var m = line.match(/\(([a-zA-Z0-9_-]+)(?:[,)]|\s)/g) || [];
          m.forEach(function (raw) {
            var id = raw.slice(1).replace(/[,)\s]$/, '');
            var source = bucket === 'advanced' ? 'advanced'
              : mapped.kind === 'container' || mapped.kind === 'pattern'
                ? 'container' : 'widget';
            add(id, line.split(':')[0], source);
          });
          var bracket = line.match(/\[([^,\]]+),\s*([a-zA-Z0-9_-]+)\]/);
          if (bracket) {
            add(bracket[2].replace(/_(tablet|mobile|laptop|widescreen|tablet_extra|mobile_extra)$/, ''),
              line.split(':')[0],
              mapped.kind === 'container' ? 'container' : 'widget');
          }
        });
    });
    return used;
  }

  /* ---------------------------------------------------------------- */
  /* Phase 3 Group K: addon recommendation rules (v4 8.4 step 4,     */
  /* 8.5, 8.6; owner D5 category first, brands examples only, one    */
  /* pack). Design: schemas/README.md Groups K-L. The catalogue is   */
  /* the only list of situations where a recommendation may fire; a  */
  /* recommendation exists only as a justified record with trigger   */
  /* evidence and a failed native check behind it. No addon          */
  /* capability, price, compatibility or install step is asserted:  */
  /* the two brand example sets already in the repository stay       */
  /* labelled example-only and unverified, other entries name none.  */
  /* ---------------------------------------------------------------- */
  var ADDON_CATALOGUE = [
    { id: 'mega-menu-panel',
      category: 'mega-menu addon pack category',
      pack_family: 'elementor-addon-pack',
      examples: ['ElementsKit', 'Essential Addons'],
      trigger_evidence_required: 'captured mega-menu evidence ' +
        '(type, interaction or header structure) and native ' +
        'mega-menu capability not verified available on the target',
      native_failure_required: 'native Nav Menu submenus are simple ' +
        'dropdown lists and the baseline mega-menu widget is ' +
        'unverified or absent on the target, so multi-column ' +
        'widget panels have no verified native path',
      dependency_cost: 'one more plugin to install, update and ' +
        'keep compatible for the header alone; the menu then ' +
        'depends on that pack staying active',
      fallback: 'documented nested menu approximation with the ' +
        'Nav Menu widget and a real WordPress menu, or a ' +
        'container based dropdown panel' },
    { id: 'conditional-form-logic',
      category: 'dedicated form plugin category',
      pack_family: 'dedicated-form-plugin',
      examples: ['Fluent Forms', 'Gravity Forms'],
      trigger_evidence_required: 'captured conditional field ' +
        'logic on the source form (conditional_logic flag or a ' +
        'field condition), never the widget limitation text alone',
      native_failure_required: 'the Pro Form widget limitation ' +
        'record states there is no native conditional field logic',
      dependency_cost: 'the form moves to a second form system ' +
        'with its own settings, entries storage and updates to ' +
        'maintain',
      fallback: 'rebuild without conditions in the Pro Form ' +
        'widget, splitting the form into separate forms where ' +
        'the conditions only chose between field groups' },
    { id: 'form-without-pro',
      category: 'dedicated form plugin category',
      pack_family: 'dedicated-form-plugin',
      examples: ['Fluent Forms', 'Gravity Forms'],
      trigger_evidence_required: 'captured form component and no ' +
        'verified native form widget path on the declared target',
      native_failure_required: 'the Pro Form widget is absent or ' +
        'declared unavailable and the baseline pack holds no ' +
        'verified free native form path',
      dependency_cost: 'one form plugin to install and maintain, ' +
        'with its own field, validation and submission settings',
      fallback: 'add Elementor Pro and use the Pro Form widget ' +
        'instead of a dedicated form plugin category, or link ' +
        'out to a hosted form; a static container of fields ' +
        'without submission handling is not a form' },
    { id: 'search-without-pro',
      category: 'dedicated search addon category',
      pack_family: 'dedicated-search-addon',
      examples: [],
      trigger_evidence_required: 'captured search-form component ' +
        'and no verified native search widget path on the ' +
        'declared target',
      native_failure_required: 'the Pro search widget is absent ' +
        'or declared unavailable and the baseline pack holds no ' +
        'verified free native search path',
      dependency_cost: 'one more plugin to install, update and ' +
        'keep compatible for search behaviour alone',
      fallback: 'add Elementor Pro and use the Pro widget, or a ' +
        'plain link or button to the site search page' },
    { id: 'login-without-pro',
      category: 'dedicated login addon category',
      pack_family: 'dedicated-login-addon',
      examples: [],
      trigger_evidence_required: 'captured login component and ' +
        'no verified native login widget path on the declared ' +
        'target',
      native_failure_required: 'the Pro login widget is absent ' +
        'or declared unavailable and the baseline pack holds no ' +
        'verified free native login path; authentication is ' +
        'never cloned',
      dependency_cost: 'one more plugin in the authentication ' +
        'path to install, update and keep secure',
      fallback: 'add Elementor Pro and use the Pro widget, or ' +
        'link to the WordPress login page' },
    { id: 'slider-beyond-native',
      category: 'slider addon pack category',
      pack_family: 'elementor-addon-pack',
      examples: [],
      trigger_evidence_required: 'captured slider or carousel ' +
        'component whose native Pro slider widget was rerouted ' +
        'by the availability gate, losing slide content or ' +
        'rotation in the free alternative',
      native_failure_required: 'the verified native slider ' +
        'widget is absent or declared unavailable and the free ' +
        'alternative cannot reproduce the captured slide ' +
        'content or rotation',
      dependency_cost: 'one more plugin to install, update and ' +
        'keep compatible for slider behaviour alone',
      fallback: 'the free alternative named in the availability ' +
        'gate (image carousel or static structures), or add ' +
        'Elementor Pro and use the native slider widget' },
    { id: 'absence-widget',
      category: 'widget category absent from the baseline pack ' +
        '(third-party or Pro-registered, Not Detected)',
      pack_family: 'absence-widget-category',
      examples: [],
      trigger_evidence_required: 'a C10 absence record for the ' +
        'widget the component needs (breadcrumbs or a ' +
        'WooCommerce product listing)',
      native_failure_required: 'the natural widget is absent ' +
        'from the baseline inventory and its capability is ' +
        'Not Detected, so no native profile can be recommended',
      dependency_cost: 'a dependency whose exact plugin, ' +
        'capability and cost are Not Detected from baseline ' +
        'evidence; the owner must verify what provides it on ' +
        'the target before committing',
      fallback: 'container pattern with native widgets inside, ' +
        'as named on the absence record' }
  ];
  function addonCatalogueEntry(id) {
    for (var i = 0; i < ADDON_CATALOGUE.length; i++) {
      if (ADDON_CATALOGUE[i].id === id) return ADDON_CATALOGUE[i];
    }
    return null;
  }
  /* K1: a recommendation without every field, trigger evidence
   * and a failed native check behind it is invalid and cannot be
   * emitted. Examples must stay example-only and unverified. */
  function validateAddonJustification(record) {
    var errors = [];
    if (!record || typeof record !== 'object') {
      return { ok: false, errors: ['addon justification is ' +
        'missing or not an object'] };
    }
    var entry = addonCatalogueEntry(record.catalogue_id);
    if (!entry) {
      errors.push('catalogue_id "' + record.catalogue_id +
        '" is not in the addon catalogue; recommendations may ' +
        'only fire for catalogued situations (K2)');
    }
    ['reference', 'capability_gap', 'feature_needed', 'category',
     'dependency_cost', 'fallback'].forEach(function (field) {
      if (!record[field] || typeof record[field] !== 'string') {
        errors.push('addon justification lacks ' + field);
      }
    });
    if (entry && record.category !== entry.category) {
      errors.push('category "' + record.category + '" does not ' +
        'match the catalogue category "' + entry.category +
        '"; category-first wording comes from the catalogue');
    }
    if (!Array.isArray(record.trigger_evidence) ||
        !record.trigger_evidence.length ||
        record.trigger_evidence.some(function (t) {
          return !t || !t.signal || !t.detail || !t.evidence;
        })) {
      errors.push('addon justification lacks trigger evidence ' +
        '(signal, detail and evidence label per trigger)');
    }
    if (!Array.isArray(record.native_checks_failed) ||
        !record.native_checks_failed.length ||
        record.native_checks_failed.some(function (c) {
          return !c || [1, 2, 3, 4, 5, 6].indexOf(c.step) === -1 ||
            !c.name || !c.detail ||
            ['fail', 'gap', 'fail-for-feature']
              .indexOf(c.outcome) === -1;
        })) {
      errors.push('addon justification lacks a failed native ' +
        'check with a decision step reference; a recommendation ' +
        'without one cannot be emitted (K1)');
    }
    if (record.assumed_installed !== false) {
      errors.push('assumed_installed must be false; nothing ' +
        'third-party is assumed installed');
    }
    (record.examples || []).forEach(function (example) {
      if (!example || example.role !== 'example-only' ||
          example.verified !== false || !example.name) {
        errors.push('example "' +
          (example && example.name) + '" is not labelled ' +
          'example-only and unverified (D5)');
      } else if (entry &&
          entry.examples.indexOf(example.name) === -1) {
        errors.push('example "' + example.name + '" is not a ' +
          'catalogued example for ' + entry.id +
          '; no invented addon capability');
      }
    });
    if ((record.examples || []).length &&
        !record.example_disclaimer) {
      errors.push('named examples lack the example-only ' +
        'disclaimer');
    }
    if (['Source', 'Measured', 'Inferred', 'Not Detected']
        .indexOf(record.evidence) === -1) {
      errors.push('addon justification lacks an evidence label');
    }
    if (['High', 'Medium', 'Low', 'Not Detected']
        .indexOf(record.confidence) === -1) {
      errors.push('addon justification lacks a confidence level');
    }
    return { ok: errors.length === 0, errors: errors };
  }
  /* Build a justification from a catalogue entry plus the exact
   * gap and evidence of this component. Returns null when the
   * record would be unjustified, so the caller emits nothing. */
  function buildAddonJustification(catalogueId, fields) {
    var entry = addonCatalogueEntry(catalogueId);
    if (!entry || !fields) return null;
    var record = {
      reference: fields.reference ||
        'addon-discussion:' + catalogueId,
      catalogue_id: catalogueId,
      status: 'justified',
      capability_gap: fields.capability_gap || '',
      feature_needed: fields.feature_needed || '',
      category: entry.category,
      examples: entry.examples.map(function (name) {
        return { name: name, role: 'example-only',
          verified: false };
      }),
      example_disclaimer: entry.examples.length
        ? 'Brand names are examples of the category only, not ' +
          'verified compatibility or capability claims for the ' +
          'target; verify on the destination site.'
        : null,
      trigger_evidence: fields.trigger_evidence || [],
      native_checks_failed: fields.native_checks_failed || [],
      dependency_cost: entry.dependency_cost,
      fallback: fields.fallback || entry.fallback,
      assumed_installed: false,
      evidence: fields.evidence || 'Inferred',
      confidence: fields.confidence || 'Low',
      source: fields.source || 'not-detected',
      pack_consistency: {
        pack_family: entry.pack_family,
        recommended_pack_slot: entry.pack_family ===
            'elementor-addon-pack'
          ? 'primary-addon-pack' : entry.pack_family,
        consistency: 'single-pack',
        second_pack_reason: null
      }
    };
    record.no_addon_fallback = record.fallback;
    record.needed = record.feature_needed;
    record.why_native_cannot = record.capability_gap;
    return validateAddonJustification(record).ok ? record : null;
  }
  /* K3: one addon pack consistently across the page. Elementor
   * addon-pack entries share the primary slot; a dedicated
   * category takes its own slot only with the recorded reason
   * that no single pack is verified in pack data to cover both
   * categories. Returns the page dependency summary. */
  function applyAddonPackConsistency(decisions) {
    var justified = (decisions || []).filter(function (d) {
      return d && d.addon_justification;
    });
    var slots = {};
    var slotOrder = [];
    justified.forEach(function (d) {
      var pc = d.addon_justification.pack_consistency || {};
      var slot = pc.recommended_pack_slot ||
        pc.pack_family || 'unknown';
      if (!slots[slot]) {
        slots[slot] = { slot: slot,
          pack_family: pc.pack_family || null,
          catalogue_ids: [], decision_ids: [], reason: null };
        slotOrder.push(slot);
      }
      if (slots[slot].catalogue_ids.indexOf(
          d.addon_justification.catalogue_id) === -1) {
        slots[slot].catalogue_ids.push(
          d.addon_justification.catalogue_id);
      }
      slots[slot].decision_ids.push(d.id);
    });
    slotOrder.forEach(function (slot, i) {
      if (i === 0) return;
      slots[slot].reason = 'additional dependency justified: ' +
        'the "' + slots[slot].pack_family + '" category differs ' +
        'from the first dependency category and no single pack ' +
        'is verified in pack data to cover both; the owner ' +
        'decides, and nothing is assumed installed';
    });
    justified.forEach(function (d) {
      var pc = d.addon_justification.pack_consistency;
      var slot = pc.recommended_pack_slot;
      pc.consistency = slotOrder.length <= 1
        ? 'single-pack'
        : slot === slotOrder[0]
          ? 'primary-of-justified-multiple'
          : 'justified-additional-dependency';
      pc.second_pack_reason = slots[slot].reason;
      if (d.dependency_record) {
        d.dependency_record.pack_consistency =
          JSON.parse(JSON.stringify(pc));
      }
    });
    return {
      recommendation_count: justified.length,
      dependency_count: slotOrder.length,
      pack_slots: slotOrder.map(function (slot) {
        return slots[slot];
      }),
      one_pack_consistent: slotOrder.length <= 1,
      native_coverage_sufficient: justified.length === 0,
      detail: justified.length === 0
        ? 'no addon recommendation was justified on this page; ' +
          'native coverage was sufficient and no dependency is ' +
          'introduced'
        : justified.length + ' justified addon ' +
          'recommendation(s) across ' + slotOrder.length +
          ' dependency slot(s)' +
          (slotOrder.length <= 1
            ? '; one addon pack consistently, no second pack'
            : '; each additional slot carries its recorded ' +
              'reason, never two silent packs')
    };
  }
  function conditionalFormEvidence(comp) {
    return !!(comp && comp.form &&
      (comp.form.conditional_logic === true ||
       (comp.form.fields || []).some(function (f) {
         return f && (f.conditional || f.condition);
       })));
  }

  /* ---------------------------------------------------------------- */
  /* Phase 3 Group L: Elementor mapping QA (G11 remainder, v4      */
  /* 24.3 plus hard-rule checks). Design: schemas/README.md        */
  /* Groups K-L. Pure over the recorded decisions (and the mapped  */
  /* elements when a plan is supplied, for gap CSS text); runs at  */
  /* mapping time and refreshes on re-mapping after target facts   */
  /* change. Failures mirror into limitations and the confidence   */
  /* summary exactly like capture QA failures (L2).                 */
  /* ---------------------------------------------------------------- */
  var MAPPING_QA_IDS = [
    'mapping-widget-exists-in-pack',
    'mapping-no-blacklisted-or-shared',
    'mapping-target-availability',
    'mapping-native-preferred-over-css',
    'mapping-css-selector-scope',
    'mapping-content-editable',
    'mapping-addon-justified',
    'mapping-addon-pack-consistency',
    'mapping-capability-claims-traceable',
    'mapping-confidence-within-cap'
  ];
  function mappingQaDecisions(blueprint, plan) {
    if (plan && Array.isArray(plan.decisions)) return plan.decisions;
    var md = blueprint && blueprint.mapping_decisions;
    if (md && md.status === 'recorded' &&
        Array.isArray(md.decisions)) return md.decisions;
    return null;
  }
  function mappingQaGaps(plan, decisions) {
    var gaps = [];
    if (plan) {
      [plan.header, plan.footer].concat(plan.sections || [])
        .forEach(function (mapped) {
          if (!mapped) return;
          var units = [];
          if (mapped.container) units.push(mapped.container);
          (mapped.elements || []).forEach(function (el) {
            units.push(el);
          });
          units.forEach(function (unit) {
            (unit.gaps || []).forEach(function (gap) {
              gaps.push({ decision_id: unit.decision
                  ? unit.decision.id : null,
                widget: unit.widgetKey || null, gap: gap });
            });
          });
        });
      return gaps;
    }
    (decisions || []).forEach(function (d) {
      (d.gap_classifications || []).forEach(function (c) {
        gaps.push({ decision_id: d.id,
          widget: d.chosen && d.chosen.widget,
          gap: { classification: c, css: null,
            property: c && c.property, name: c && c.kind } });
      });
    });
    return gaps;
  }
  function mappingQaChecks(blueprint, pack, plan) {
    pack = pack || {};
    var decisions = mappingQaDecisions(blueprint, plan);
    function check(id, status, detail) {
      return { id: id, group: 'mapping', status: status,
        detail: detail };
    }
    if (!decisions) {
      return MAPPING_QA_IDS.map(function (id) {
        return check(id, 'not-applicable',
          'Mapping has not run for this Blueprint, so no ' +
          'mapping decision exists to check; mapping QA is ' +
          'Not Detected, not passed.');
      });
    }
    var checks = [];
    var widgets = pack.widgets || {};
    var gaps = mappingQaGaps(plan, decisions);
    var byId = {};
    decisions.forEach(function (d) { byId[d.id] = d; });

    /* 24.3: every recommended widget exists in the selected
     * pack version. Patterns, combinations and addon discussions
     * recommend no widget; absence records name the absence. */
    var missing = [];
    decisions.forEach(function (d) {
      var w = d.chosen && d.chosen.widget;
      if (d.chosen && d.chosen.kind === 'widget') {
        if (!w || !widgets[w]) {
          /* O3: echo the name only when it is slug-shaped;
           * arbitrary strings are never mirrored into QA
           * detail, limitations or the prompt. */
          missing.push(d.id + ' recommends widget "' +
            (/^[a-z0-9][a-z0-9_-]{0,63}$/.test(w || '')
              ? w : '(name withheld: not slug-shaped)') +
            '" which is not in pack ' +
            (pack.identity ? pack.identity.pack_version
              : '(no pack identity)'));
        } else if (d.pack_version && pack.identity &&
            d.pack_version !== pack.identity.pack_version) {
          missing.push(d.id + ' was decided under pack ' +
            d.pack_version + ', not the selected pack ' +
            pack.identity.pack_version);
        }
      }
    });
    checks.push(check('mapping-widget-exists-in-pack',
      missing.length ? 'fail' : 'pass',
      missing.length ? missing.slice(0, 5).join('; ') + '.'
        : decisions.filter(function (d) {
            return d.chosen && d.chosen.kind === 'widget';
          }).length + ' recommended widget(s) all exist in ' +
          'pack ' + (pack.identity
            ? pack.identity.pack_version : '(no pack identity)') +
          '; patterns and absence records recommend no widget.'));

    /* Hard rule: blacklisted, shared-stack, Atomic and
     * non-placeable widgets are never recommended. */
    var banned = [];
    decisions.forEach(function (d) {
      var w = d.chosen && d.chosen.widget;
      if (!w) return;
      var entry = widgets[w];
      if (w === 'html' || (entry && entry.blacklisted)) {
        banned.push(d.id + ' recommends blacklisted widget "' +
          w + '"');
      } else if (ATOMIC_WIDGET_SLUGS.indexOf(w) !== -1) {
        banned.push(d.id + ' recommends Atomic widget "' + w +
          '"; Atomic widgets stay excluded');
      } else if (entry && entry.profile && entry.profile.status &&
          (entry.profile.status.placeable === false ||
           entry.profile.status.recommendable === false)) {
        banned.push(d.id + ' recommends non-placeable record "' +
          w + '" (shared stack or proxy)');
      }
    });
    checks.push(check('mapping-no-blacklisted-or-shared',
      banned.length ? 'fail' : 'pass',
      banned.length ? banned.slice(0, 5).join('; ') + '.'
        : 'No decision recommends the blacklisted HTML widget, ' +
          'a shared stack, an Atomic widget or another ' +
          'non-placeable record.'));

    /* 24.3: available in the target or marked unverified, with
     * the fallback named on gated decisions and a source on
     * every availability claim. */
    var availProblems = [];
    decisions.forEach(function (d) {
      var avail = d.target_availability || {};
      if (!avail.status || !avail.source) {
        availProblems.push(d.id + ' availability claim lacks ' +
          'status or source');
        return;
      }
      var gate = d.availability_gate || {};
      if (d.chosen && d.chosen.kind === 'widget' &&
          avail.status === 'known-absent' &&
          gate.outcome !== 'rerouted-free-alternative' &&
          gate.outcome !== 'rerouted-container-pattern') {
        availProblems.push(d.id + ' chooses widget "' +
          d.chosen.widget + '" while needed support is ' +
          'known-absent on the target');
      }
      if (gate.outcome ===
            'proceed-unverified-with-fallback' &&
          !(gate.fallback && gate.fallback.name)) {
        availProblems.push(d.id + ' proceeds unverified ' +
          'without the fallback named');
      }
      if ((gate.outcome === 'rerouted-free-alternative' ||
           gate.outcome === 'rerouted-container-pattern' ||
           gate.outcome === 'addon-discussion') &&
          !(gate.fallback && gate.fallback.name) &&
          !d.addon_justification) {
        availProblems.push(d.id + ' gated decision lacks its ' +
          'named fallback');
      }
      if (avail.status === 'verified' &&
          avail.source !== 'detected' &&
          avail.source !== 'declared-and-detected') {
        availProblems.push(d.id + ' claims verified target ' +
          'availability from source "' + avail.source + '"');
      }
    });
    checks.push(check('mapping-target-availability',
      availProblems.length ? 'fail' : 'pass',
      availProblems.length
        ? availProblems.slice(0, 5).join('; ') + '.'
        : 'Every recommendation is available on the target, ' +
          'rerouted with its fallback named, or marked ' +
          'unverified-for-target with the fallback named; ' +
          'every availability claim carries its source.'));

    /* 24.3 + G5: native settings preferred over CSS. */
    var nativeProblems = [];
    decisions.forEach(function (d) {
      if (d.duplicate_css_check &&
          d.duplicate_css_check.status === 'fail') {
        nativeProblems.push(d.id + ' has ' +
          (d.duplicate_css_check.duplicates || []).length +
          ' undocumented native+gap CSS duplicate(s)');
      }
      (d.gap_classifications || []).forEach(function (c) {
        if (!c || !c.native_check || !c.why_native_cannot) {
          nativeProblems.push(d.id + ' gap "' +
            (c && c.kind) + '" lacks its native-check record');
        }
      });
    });
    checks.push(check('mapping-native-preferred-over-css',
      nativeProblems.length ? 'fail' : 'pass',
      nativeProblems.length
        ? nativeProblems.slice(0, 5).join('; ') + '.'
        : 'Native controls were checked before CSS for every ' +
          'gap, and no property is both native-assigned and in ' +
          'gap CSS without a documented reason.'));

    /* 24.3: CSS gaps scoped to the correct selector target. */
    var scopeProblems = [];
    gaps.forEach(function (rec) {
      var c = rec.gap.classification || {};
      var scope = c.css_scope || {};
      if (scope.scoped_with_selector !== true || !scope.target ||
          scope.target.indexOf('selector') !== 0) {
        scopeProblems.push((rec.decision_id || 'gap') +
          ' gap "' + (rec.gap.name || c.kind) + '" is not ' +
          'scoped with the selector keyword (target "' +
          scope.target + '")');
        return;
      }
      var entry = rec.widget && widgets[rec.widget];
      var flavour = c.css_scope.selector_flavour;
      if (entry && rec.widget !== 'container' && flavour &&
          entry.advanced_selector_target &&
          flavour !== entry.advanced_selector_target) {
        scopeProblems.push((rec.decision_id || 'gap') +
          ' gap selector flavour "' + flavour + '" does not ' +
          'match the pack flavour "' +
          entry.advanced_selector_target + '" for widget "' +
          rec.widget + '"');
      }
      /* Phase 4 J2: scope is checked over the final translated
       * CSS, rule by rule, media wrappers included; a selector
       * keyword merely present somewhere in the text no longer
       * passes a block whose rules leak. */
      if (rec.gap.css && cssTranslation) {
        var parsedFinal = cssTranslation.parseCss(rec.gap.css);
        if (!parsedFinal.rules.length) {
          scopeProblems.push((rec.decision_id || 'gap') +
            ' gap CSS holds no rule in its final form');
        }
        parsedFinal.rules.forEach(function (rule) {
          cssTranslation.selectorGrammarProblems(rule.selector)
            .forEach(function (problem) {
              scopeProblems.push((rec.decision_id || 'gap') +
                ' final CSS rule "' + rule.selector +
                '" is not selector-scoped: ' + problem);
            });
        });
        parsedFinal.at_rules.forEach(function (at) {
          scopeProblems.push((rec.decision_id || 'gap') +
            ' final CSS carries a ' + at.name +
            ' at-rule; only generated @media is allowed');
        });
      } else if (rec.gap.css &&
          !/^\s*selector(\s|\.|#|:|\[|>|\{)/.test(rec.gap.css)) {
        scopeProblems.push((rec.decision_id || 'gap') +
          ' gap CSS does not start from the selector keyword');
      }
    });
    checks.push(check('mapping-css-selector-scope',
      !gaps.length ? 'not-applicable'
        : scopeProblems.length ? 'fail' : 'pass',
      !gaps.length
        ? 'No Custom CSS gap was emitted, so no selector ' +
          'scope exists to check.'
        : scopeProblems.length
          ? scopeProblems.slice(0, 5).join('; ') + '.'
          : gaps.length + ' gap(s) all scoped with the ' +
            'selector keyword to their widget flavour target.'));

    /* 24.3: content fields editable, nothing locked in CSS. */
    var contentProblems = [];
    decisions.forEach(function (d) {
      if (d.chosen && d.chosen.widget === 'html') {
        contentProblems.push(d.id + ' locks content in the ' +
          'HTML widget');
      }
      (d.property_assignments || []).forEach(function (a) {
        if (a && a.content_locked_in_css) {
          contentProblems.push(d.id + ' assignment for "' +
            a.property + '" locks content in CSS');
        }
      });
    });
    gaps.forEach(function (rec) {
      var css = rec.gap.css || '';
      var m = css.match(/content\s*:\s*["']([^"']+)["']/);
      if (m && m[1].trim()) {
        /* L1: never echo the content text itself into QA
         * detail, limitations or the prompt. */
        contentProblems.push((rec.decision_id || 'gap') +
          ' gap CSS carries visible content text (value ' +
          'withheld) instead of a native editable field');
      }
      var c = rec.gap.classification || {};
      if (c.property === 'content' && c.value &&
          String(c.value).indexOf('[redacted:') !== 0 &&
          String(c.value).replace(/["'\s]/g, '')) {
        contentProblems.push((rec.decision_id || 'gap') +
          ' gap classification carries a content value ' +
          '(withheld) in CSS');
      }
    });
    checks.push(check('mapping-content-editable',
      contentProblems.length ? 'fail' : 'pass',
      contentProblems.length
        ? contentProblems.slice(0, 5).join('; ') + '.'
        : 'Content stays in native editable fields; no gap ' +
          'CSS carries visible content and no HTML widget ' +
          'holds content.'));

    /* 24.3 + K1: addon recommendations justified. */
    var addonProblems = [];
    var addonCount = 0;
    decisions.forEach(function (d) {
      var step4 = (d.checks || []).filter(function (c) {
        return c.step === 4;
      })[0];
      if (d.addon_justification) {
        addonCount++;
        var verdict = validateAddonJustification(
          d.addon_justification);
        if (!verdict.ok) {
          addonProblems.push(d.id + ' addon record invalid: ' +
            verdict.errors.join('; '));
        }
        if (!step4 || step4.outcome !== 'gap') {
          addonProblems.push(d.id + ' carries an addon ' +
            'recommendation but decision step 4 is not a gap');
        }
        if (!d.dependency_record ||
            d.dependency_record.assumed_installed !== false ||
            !d.dependency_record.fallback) {
          addonProblems.push(d.id + ' addon recommendation ' +
            'lacks its dependency record with fallback');
        }
      } else if (step4 && step4.outcome === 'gap') {
        addonProblems.push(d.id + ' step 4 is a gap but no ' +
          'justified addon record explains it');
      }
    });
    checks.push(check('mapping-addon-justified',
      addonProblems.length ? 'fail' : 'pass',
      addonProblems.length
        ? addonProblems.slice(0, 5).join('; ') + '.'
        : addonCount + ' addon recommendation(s), each a ' +
          'justified catalogue record with trigger evidence, ' +
          'a failed native check, dependency cost and ' +
          'no-addon fallback' +
          (addonCount === 0
            ? '; native coverage was sufficient' : '') + '.'));

    /* K3: one addon pack consistently across the page. */
    var slotFamilies = {};
    var familySlots = {};
    var packProblems = [];
    decisions.forEach(function (d) {
      var a = d.addon_justification;
      if (!a || !a.pack_consistency) return;
      var pc = a.pack_consistency;
      var slot = pc.recommended_pack_slot;
      if (slotFamilies[slot] &&
          slotFamilies[slot] !== pc.pack_family) {
        packProblems.push('pack slot "' + slot + '" mixes ' +
          'families "' + slotFamilies[slot] + '" and "' +
          pc.pack_family + '"');
      }
      slotFamilies[slot] = pc.pack_family;
      if (familySlots[pc.pack_family] &&
          familySlots[pc.pack_family] !== slot) {
        packProblems.push('pack family "' + pc.pack_family +
          '" is recommended through two slots ("' +
          familySlots[pc.pack_family] + '" and "' + slot +
          '"); conflicting per-component addon suggestions ' +
          'are a QA failure');
      }
      familySlots[pc.pack_family] = slot;
    });
    var slotNames = Object.keys(slotFamilies);
    if (slotNames.length > 1) {
      decisions.forEach(function (d) {
        var a = d.addon_justification;
        if (!a || !a.pack_consistency) return;
        if (a.pack_consistency.consistency ===
              'justified-additional-dependency' &&
            !a.pack_consistency.second_pack_reason) {
          packProblems.push(d.id + ' additional dependency ' +
            'slot lacks its recorded reason');
        }
      });
    }
    checks.push(check('mapping-addon-pack-consistency',
      packProblems.length ? 'fail' : 'pass',
      packProblems.length
        ? packProblems.slice(0, 5).join('; ') + '.'
        : slotNames.length <= 1
          ? 'At most one addon pack slot is recommended ' +
            'across the page (' +
            (slotNames[0] || 'none') + ').'
          : slotNames.length + ' dependency slots, each ' +
            'additional slot carrying its recorded reason; ' +
            'no family is split across slots.'));

    /* E2: capability claims traceable to profile references. */
    var claimProblems = [];
    decisions.forEach(function (d) {
      var verdict = validateCapabilityClaims(
        d.capability_claims || [], pack);
      if (!verdict.ok) {
        claimProblems.push(d.id + ': ' +
          verdict.errors.join('; '));
      }
      if (d.traceability &&
          d.traceability.status ===
            'untraceable-claim-downgraded') {
        claimProblems.push(d.id + ' carries an untraceable ' +
          'capability claim (downgraded to Not Detected, ' +
          'confidence Low)');
      }
    });
    checks.push(check('mapping-capability-claims-traceable',
      claimProblems.length ? 'fail' : 'pass',
      claimProblems.length
        ? claimProblems.slice(0, 5).join('; ') + '.'
        : 'Every capability claim resolves to a pack profile ' +
          'reference (control, limitation, behaviour note, ' +
          'fallback pattern, absence or pattern record).'));

    /* E5: confidence never above the derived cap. */
    var rank = { 'Not Detected': 0, Low: 1, Medium: 2, High: 3 };
    var confProblems = [];
    decisions.forEach(function (d) {
      if (!d.confidence_inputs) {
        confProblems.push(d.id + ' lacks recorded confidence ' +
          'inputs, so its confidence cannot be checked ' +
          'against the E5 cap');
        return;
      }
      var cap = deriveConfidence(d.confidence_inputs).level;
      if (rank[d.confidence] === undefined ||
          rank[d.confidence] > rank[cap]) {
        confProblems.push(d.id + ' confidence ' + d.confidence +
          ' is above the E5 cap ' + cap + ' derived from its ' +
          'recorded inputs');
      }
    });
    checks.push(check('mapping-confidence-within-cap',
      confProblems.length ? 'fail' : 'pass',
      confProblems.length
        ? confProblems.slice(0, 5).join('; ') + '.'
        : 'Every decision confidence is at or below the E5 ' +
          'cap derived from its recorded inputs (target-' +
          'unverified caps at Medium; partial, absence, ' +
          'untraceable or Low classification force Low).'));
    return checks;
  }
  /* ---------------------------------------------------------------- */
  /* Phase 4 Group J1: CSS QA check family (v4 24.3 and 24.4 CSS   */
  /* parts, audit G11 CSS remainder). Pure over the translation    */
  /* records and decisions; runs at mapping time beside mapping    */
  /* QA, group "css" in capture_qa. A Blueprint with no recorded   */
  /* translations is not-applicable, never a soft pass.            */
  /* ---------------------------------------------------------------- */
  var CSS_QA_IDS = [
    'css-scoped-with-selector',
    'css-flavour-match',
    'css-unsafe-filtered',
    'css-placement-complete',
    'css-limitation-labelled',
    'css-duplicate-documented',
    'css-media-labelled',
    'css-content-not-in-css',
    'css-url-labelled',
    'css-syntax-valid'
  ];
  function cssQaRecords(blueprint, plan) {
    if (plan && Array.isArray(plan.translations)) {
      return plan.translations;
    }
    if (plan && plan.css_translations &&
        Array.isArray(plan.css_translations.translations)) {
      return plan.css_translations.translations;
    }
    var field = blueprint && blueprint.css_translations;
    if (field && field.status === 'recorded' &&
        Array.isArray(field.translations)) {
      return field.translations;
    }
    return null;
  }
  function cssQaChecks(blueprint, pack, plan) {
    pack = pack || {};
    function check(id, status, detail) {
      return { id: id, group: 'css', status: status,
        detail: detail };
    }
    var records = cssQaRecords(blueprint, plan);
    if (!records) {
      return CSS_QA_IDS.map(function (id) {
        return check(id, 'not-applicable',
          'CSS translation has not run for this Blueprint, so ' +
          'no translation record exists to check; CSS QA is ' +
          'Not Detected, not passed.');
      });
    }
    var decisions = mappingQaDecisions(blueprint, plan) || [];
    var byDecision = {};
    decisions.forEach(function (d) { byDecision[d.id] = d; });
    var widgets = pack.widgets || {};
    var problems = {};
    CSS_QA_IDS.forEach(function (id) { problems[id] = []; });
    function bad(id, record, message) {
      problems[id].push((record.id || 'record') + ' ' + message);
    }
    records.forEach(function (record) {
      var css = record.css || null;
      var parsed = css && cssTranslation
        ? cssTranslation.parseCss(css) : null;
      /* Scoped with selector: every final rule, media included. */
      if (css) {
        if (!parsed || !parsed.rules.length) {
          bad('css-scoped-with-selector', record,
            'carries CSS with no parseable rule');
        } else {
          parsed.rules.forEach(function (rule) {
            cssTranslation.selectorGrammarProblems(rule.selector)
              .forEach(function (problem) {
                bad('css-scoped-with-selector', record,
                  'rule "' + rule.selector + '": ' + problem);
              });
          });
          parsed.at_rules.forEach(function (at) {
            bad('css-scoped-with-selector', record,
              'carries a ' + at.name + ' at-rule; only ' +
              'generated @media is allowed');
          });
        }
      }
      if (!record.selector || !record.selector.text ||
          (cssTranslation && cssTranslation
            .selectorGrammarProblems(record.selector.text)
            .length)) {
        bad('css-scoped-with-selector', record,
          'selector text is missing or not selector-scoped');
      }
      /* Flavour match against the pack record for the decision. */
      var decision = byDecision[record.decision_ref];
      var widget = decision && decision.chosen &&
        decision.chosen.widget;
      var entry = widget && widgets[widget];
      var flavour = record.selector && record.selector.flavour;
      if (!flavour) {
        bad('css-flavour-match', record,
          'records no selector flavour');
      } else if (entry && widget !== 'container' &&
          entry.advanced_selector_target &&
          flavour !== entry.advanced_selector_target) {
        bad('css-flavour-match', record,
          'flavour "' + flavour + '" does not match the pack ' +
          'flavour "' + entry.advanced_selector_target +
          '" for widget "' + widget + '"');
      } else if (record.placement &&
          record.placement.target_kind === 'container' &&
          flavour !== 'wrapper') {
        bad('css-flavour-match', record,
          'container block flavour "' + flavour +
          '" is not the wrapper flavour');
      }
      /* Unsafe filtered: stored CSS is a sanitizer fixed point. */
      if (css && cssTranslation) {
        cssTranslation.findUnsafeCss(css, record)
          .forEach(function (problem) {
            bad('css-unsafe-filtered', record, problem);
          });
      }
      /* Placement complete (v4 9.4). */
      var placement = record.placement || {};
      ['target_name', 'hierarchy_path', 'paste_location',
       'selector_statement', 'responsive_behaviour']
        .forEach(function (key) {
          if (!placement[key]) {
            bad('css-placement-complete', record,
              'placement lacks ' + key);
          }
        });
      if (placement.uses_selector !== true) {
        bad('css-placement-complete', record,
          'placement does not state selector use');
      }
      if (!Array.isArray(placement.left_to_native)) {
        bad('css-placement-complete', record,
          'placement lacks the left-to-native list');
      }
      var classAssignment = placement.class_assignment;
      if (!classAssignment ||
          typeof classAssignment.required !== 'boolean' ||
          (classAssignment.required &&
            !classAssignment.instruction)) {
        bad('css-placement-complete', record,
          'placement lacks a complete class assignment ' +
          'instruction');
      }
      /* Limitation labelled. */
      if (!record.limitation || !record.gap_kind) {
        bad('css-limitation-labelled', record,
          'does not name the limitation and gap kind it covers');
      }
      /* Duplicate documented: decision duplicate check plus any
       * undocumented overlap recorded on the record itself. */
      if (decision && decision.duplicate_css_check &&
          decision.duplicate_css_check.status === 'fail' &&
          (decision.css_translation_ids || [])
            .indexOf(record.id) !== -1) {
        bad('css-duplicate-documented', record,
          'decision carries undocumented native and CSS ' +
          'duplicate(s)');
      }
      ((record.validation &&
        record.validation.duplicate_overlap) || [])
        .forEach(function (overlap) {
          if (!overlap.reason && !overlap.documented) {
            bad('css-duplicate-documented', record,
              'overlap on "' + overlap.property +
              '" has no documented reason');
          }
        });
      /* Media labelled: a media-scoped block states it, and a
       * record claiming media scope actually carries @media. */
      var hasMedia = !!(css && css.indexOf('@media') !== -1);
      var behaviour = record.responsive_behaviour || '';
      if (hasMedia && behaviour.indexOf('media-scoped') !== 0) {
        bad('css-media-labelled', record,
          'carries @media CSS but its responsive behaviour ' +
          'does not label it media-scoped');
      }
      if (!hasMedia && behaviour.indexOf('media-scoped') === 0 &&
          record.status !== 'unfillable') {
        bad('css-media-labelled', record,
          'claims media-scoped behaviour but carries no ' +
          '@media block');
      }
      /* Content not in CSS; the named exception is pseudo-element
       * decoration content, recorded as decoration only. */
      if (parsed) {
        parsed.rules.forEach(function (rule) {
          var isPseudo = /::(before|after)$/.test(rule.selector);
          rule.declarations.forEach(function (decl) {
            if (decl.property !== 'content') return;
            var value = String(decl.value || '')
              .replace(/^["']|["']$/g, '');
            if (!isPseudo && value.trim()) {
              bad('css-content-not-in-css', record,
                'carries content text on the element itself; ' +
                'content stays in native editable fields (the ' +
                'only exception is pseudo-element decoration ' +
                'content, recorded as decoration)');
            }
          });
        });
      }
      /* URL labelled: every url() in final CSS has a record label
       * with an asset reference; unknown origin stays explicit. */
      if (css && cssTranslation) {
        var labels = (record.sanitization &&
          record.sanitization.url_labels) || [];
        var found = cssTranslation.sanitizeCss(css, {
          justified_important: (record.sanitization &&
            record.sanitization.justified_important) || []
        });
        found.url_labels.forEach(function (label) {
          var covered = labels.some(function (r) {
            return r.url === label.url &&
              r.origin_class === label.origin_class &&
              r.asset_reference;
          });
          if (!covered) {
            bad('css-url-labelled', record,
              'url() "' + label.url + '" (' +
              label.origin_class + ') has no recorded label ' +
              'with an asset reference');
          }
        });
      }
      /* Syntax valid. */
      if (css && cssTranslation) {
        var syntax = cssTranslation.validateCssSyntax(css);
        if (!syntax.valid) {
          bad('css-syntax-valid', record,
            'CSS is not syntactically valid: ' +
            syntax.problems.join('; '));
        }
      }
      if (record.status === 'emitted' && !css) {
        bad('css-syntax-valid', record,
          'is emitted but carries no CSS block');
      }
    });
    var passDetail = {
      'css-scoped-with-selector': records.length +
        ' translation record(s); every final CSS rule starts ' +
        'from the selector keyword, media wrappers included, ' +
        'with no global, source or brittle selector.',
      'css-flavour-match': 'Every block flavour matches the ' +
        'pack advanced_selector_target for its widget (wrapper ' +
        'for containers).',
      'css-unsafe-filtered': 'Stored CSS is a sanitizer fixed ' +
        'point: no expression(), behaviour binding, @import, ' +
        'script URL, content-hiding rule or unjustified ' +
        '!important survives.',
      'css-placement-complete': 'Every block names hierarchy ' +
        'path, paste location, class instruction, selector ' +
        'statement, responsive behaviour and left-to-native ' +
        'properties.',
      'css-limitation-labelled': 'Every block names the ' +
        'limitation and gap kind it covers.',
      'css-duplicate-documented': 'No undocumented native and ' +
        'CSS overlap; documented overlaps carry their reason.',
      'css-media-labelled': 'Media-scoped blocks are labelled ' +
        'media-scoped with their range; no block claims media ' +
        'scope it does not carry.',
      'css-content-not-in-css': 'No page content is locked in ' +
        'CSS; the only content declaration allowed is ' +
        'pseudo-element decoration content, recorded as ' +
        'decoration only.',
      'css-url-labelled': 'Every url() carries a recorded ' +
        'origin label and a Phase 5 asset reference; unknown ' +
        'origin stays explicit.',
      'css-syntax-valid': 'Every emitted block parses clean: ' +
        'balanced braces, known properties, sane values.'
    };
    return CSS_QA_IDS.map(function (id) {
      return check(id, problems[id].length ? 'fail' : 'pass',
        problems[id].length
          ? problems[id].slice(0, 5).join('; ') + '.'
          : passDetail[id]);
    });
  }
  /* L1/L2: merge the mapping family into capture_qa, recompute
   * counts, and mirror failures into limitations (Mapping QA:
   * prefix) and confidence_summary.not_detected (kind
   * mapping-qa), replacing earlier mapping mirrors so a re-run
   * after fixing the input prunes stale failures. */
  function applyMappingQa(blueprint, pack, plan) {
    var mappingChecks = mappingQaChecks(blueprint, pack, plan);
    /* Phase 4 J1/J2: the CSS family runs beside mapping QA and
     * replaces any earlier CSS checks, so a re-map prunes stale
     * CSS failures exactly like stale mapping failures. */
    var cssChecks = cssQaChecks(blueprint, pack, plan);
    /* Phase 5 Group K1: the assets family runs beside mapping
     * and CSS QA over the library records applied above, and
     * replaces any earlier asset checks so a re-map or a
     * recorded download outcome prunes stale failures. */
    var assetChecks = assetLibrary && assetLibrary.assetQaChecks
      ? assetLibrary.assetQaChecks(blueprint) : [];
    var existing = blueprint.capture_qa &&
      Array.isArray(blueprint.capture_qa.checks)
      ? blueprint.capture_qa.checks.filter(function (c) {
          return c.group !== 'mapping' && c.group !== 'css' &&
            c.group !== 'assets';
        }) : [];
    var checks = existing.concat(mappingChecks).concat(cssChecks)
      .concat(assetChecks);
    var counts = { pass: 0, fail: 0, 'not-applicable': 0 };
    checks.forEach(function (c) { counts[c.status]++; });
    var mappingCounts = { pass: 0, fail: 0,
      'not-applicable': 0 };
    mappingChecks.forEach(function (c) {
      mappingCounts[c.status]++;
    });
    var cssCounts = { pass: 0, fail: 0,
      'not-applicable': 0 };
    cssChecks.forEach(function (c) {
      cssCounts[c.status]++;
    });
    var assetCounts = { pass: 0, fail: 0,
      'not-applicable': 0 };
    assetChecks.forEach(function (c) {
      assetCounts[c.status]++;
    });
    blueprint.capture_qa = {
      status: counts.fail ? 'fail' : 'pass',
      evidence: blueprint.capture_qa &&
          blueprint.capture_qa.evidence
        ? blueprint.capture_qa.evidence : 'Measured',
      note: 'Capture, measurement and responsive QA (v4 24.1, ' +
        '24.2, Phase 2 Group N) plus Elementor mapping QA ' +
        '(v4 24.3, Phase 3 Group L) computed at mapping time ' +
        'and refreshed when target facts change, plus CSS ' +
        'translation QA (v4 24.3 and 24.4 CSS parts, Phase 4 ' +
        'Group J), plus asset library QA (v4 24.4 asset ' +
        'parts, Phase 5 Group K1). Mapping, CSS and asset ' +
        'failures mirror into limitations and the confidence ' +
        'summary.',
      counts: counts,
      mapping_counts: mappingCounts,
      css_counts: cssCounts,
      asset_counts: assetCounts,
      checks: checks
    };
    blueprint.limitations = (blueprint.limitations || [])
      .filter(function (line) {
        return line.indexOf('Mapping QA:') !== 0 &&
          line.indexOf('CSS QA:') !== 0 &&
          line.indexOf('Asset QA:') !== 0;
      });
    mappingChecks.concat(cssChecks).concat(assetChecks)
      .filter(function (c) {
        return c.status === 'fail';
      }).forEach(function (c) {
        blueprint.limitations.push(
          (c.group === 'css' ? 'CSS QA: '
            : c.group === 'assets' ? 'Asset QA: '
            : 'Mapping QA: ') +
          c.id + ' failed - ' + c.detail);
      });
    var summary = blueprint.confidence_summary;
    if (summary && Array.isArray(summary.not_detected)) {
      summary.not_detected = summary.not_detected.filter(
        function (rec) {
          return rec.kind !== 'mapping-qa' &&
            rec.kind !== 'css-qa' &&
            rec.kind !== 'asset-qa';
        });
      mappingChecks.concat(cssChecks).concat(assetChecks)
        .filter(function (c) {
          return c.status === 'fail';
        }).forEach(function (c) {
          summary.not_detected.push({
            kind: c.group === 'css' ? 'css-qa'
              : c.group === 'assets' ? 'asset-qa'
              : 'mapping-qa',
            label: 'Not Detected',
            reason: (c.group === 'css' ? 'CSS QA check '
              : c.group === 'assets' ? 'Asset QA check '
              : 'Mapping QA check ') + c.id + ' failed: ' +
              c.detail,
            count: 1,
            affects_reconstruction: true,
            examples: [{ check_id: c.id, group: c.group }]
          });
        });
    }
    return blueprint.capture_qa;
  }

  function buildDecision(comp, mapped, analysis, pack, kb, options) {
    var target = analysis.target;
    var chosen = analysis.chosen;
    var patternName = mapped.pattern_name ||
      (analysis.pattern_candidate &&
       analysis.pattern_candidate.pattern) ||
      analysis.source_pattern;
    var isWidget = mapped.kind === 'widget';
    var isAddon = mapped.kind === 'addon-discussion';
    var entry = isWidget && pack.widgets
      ? pack.widgets[mapped.widgetKey] : null;
    var claims = [];
    if (entry && entry.profile && entry.profile.purpose) {
      claims.push({ claim: entry.profile.purpose,
        reference: { kind: 'profile-field',
          widget: mapped.widgetKey, field: 'purpose' },
        evidence: entry.profile.purpose_evidence || 'Inferred' });
    } else if (entry && entry.capability) {
      claims.push({ claim: shortText(entry.capability, 160),
        reference: { kind: 'behaviour-note',
          widget: mapped.widgetKey, field: 'capability' },
        evidence: 'Source' });
    }
    var controlsUsed = nativeControlsUsed(mapped, pack);
    controlsUsed.forEach(function (c) {
      claims.push({ claim: 'Native control "' + c.control_id +
          '" exists in the baseline record and carries ' +
          c.property + '.',
        reference: { kind: 'control',
          widget: c.source === 'advanced' ? 'advanced_shared'
            : c.source === 'container' ? 'container'
            : mapped.widgetKey,
          control_id: c.control_id },
        evidence: 'Source' });
    });
    var gaps = mapped.gaps || [];
    if (entry && gaps.length && (entry.limitations || []).length) {
      var lim = entry.limitations[0];
      claims.push({ claim: 'Known limitation: ' +
          (typeof lim === 'string' ? lim : lim.text),
        reference: { kind: 'limitation',
          widget: mapped.widgetKey, index: 0 },
        evidence: 'Source' });
    }
    if (entry && gaps.length) {
      var fallback = (entry.css_fallbacks || []).filter(function (f) {
        return f.id === 'custom-css-gap';
      })[0];
      if (fallback) {
        claims.push({ claim: 'CSS fallback pattern: ' +
            fallback.pattern,
          reference: { kind: 'fallback-pattern',
            widget: mapped.widgetKey, id: fallback.id },
          evidence: 'Inferred' });
      }
    }
    if (!isWidget && !isAddon) {
      var catalogue = patternByName(patternName);
      claims.unshift({ claim: catalogue ? catalogue.structure
          : 'Flexbox Container arranges children; content stays in ' +
            'native widgets inside it.',
        reference: { kind: 'pattern-profile',
          id: catalogue ? catalogue.name
            : pack.pattern_profiles && pack.pattern_profiles[patternName]
              ? patternName : 'container' },
        evidence: 'Inferred' });
    }
    if (analysis.absence) {
      claims.push({ claim: 'Capability of "' + analysis.absence.name +
          '" is Not Detected: it is absent from the baseline ' +
          'inventory and no profile is fabricated.',
        reference: { kind: 'absence-record',
          id: analysis.absence.name },
        evidence: 'Not Detected' });
    }

    var unsupported = gaps.map(function (g) {
      var value = g.value || null;
      if (!value && g.css) {
        var decl = g.css.match(/([a-z-]+):\s*([^;]+);/);
        value = decl ? decl[2] : null;
      }
      return { property: g.property ||
          str(g.name).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        value: value, evidence: g.evidence || 'Measured',
        gap_name: g.name,
        classification: g.classification || null };
    });

    /* Group K: addon recommendations only through the catalogue,
     * each with trigger evidence and a failed native check (K1/K2).
     * The old limitation-text regex note is gone: conditional logic
     * fires only on captured conditional evidence. */
    var addon = null;
    var conditionalEvidence = conditionalFormEvidence(comp);
    var addonSource = analysis.gate ? analysis.gate.source
      : target.source;
    function failedNative(detail, references) {
      return [{ step: 1, name: 'native-control',
        outcome: 'fail-for-feature', detail: detail,
        references: references || [] }];
    }
    if (isAddon) {
      var addonWidgetName = (chosen && chosen.widget) || 'form';
      var addonCatalogueId = addonWidgetName === 'form'
        ? 'form-without-pro'
        : addonWidgetName === 'search-form'
          ? 'search-without-pro'
          : addonWidgetName === 'login'
            ? 'login-without-pro' : null;
      if (addonCatalogueId) {
        addon = buildAddonJustification(addonCatalogueId, {
          reference: 'addon-discussion:' + addonWidgetName +
            '-no-verified-native-path',
          capability_gap: 'no verified native "' +
            addonWidgetName + '" widget path on this target (' +
            ((analysis.gate && analysis.gate.detail) ||
              'needed support declared absent') + ')',
          feature_needed: addonWidgetName === 'form'
            ? 'form building with fields, validation and ' +
              'submission handling'
            : addonWidgetName + ' behaviour',
          trigger_evidence: [{ signal: 'component-type',
            detail: 'captured "' + (comp.type || addonWidgetName) +
              '" component needs the "' + addonWidgetName +
              '" widget behaviour',
            evidence: 'Measured' },
            { signal: 'availability-gate',
              detail: (analysis.gate &&
                analysis.gate.detail) ||
                'needed support declared absent',
              evidence: 'Inferred' }],
          native_checks_failed: failedNative(
            'native control check failed: no verified native "' +
            addonWidgetName + '" path on the declared target',
            [{ kind: 'behaviour-note', widget: addonWidgetName,
               field: 'capability' }]),
          source: addonSource
        });
      }
    } else if (mapped.widgetKey === 'form' && conditionalEvidence) {
      var condIndex = (entry && entry.limitations || [])
        .findIndex(function (lim) {
          return /conditional/i.test(
            typeof lim === 'string' ? lim : lim.text || '');
        });
      addon = buildAddonJustification('conditional-form-logic', {
        reference: 'addon-discussion:form-conditional-logic',
        capability_gap: 'captured conditional field logic; the ' +
          'Pro Form widget limitation record is the native ' +
          'check that failed',
        feature_needed: 'conditional field logic',
        trigger_evidence: [{ signal: 'form-conditional-logic',
          detail: 'captured form carries conditional field ' +
            'logic evidence',
          evidence: 'Measured' }],
        native_checks_failed: failedNative(
          'native control check failed for conditional logic: ' +
          'the form profile limitation record states there is ' +
          'no native conditional field logic',
          condIndex >= 0
            ? [{ kind: 'limitation', widget: 'form',
                 index: condIndex }] : []),
        source: addonSource
      });
    } else if ((chosen && chosen.mega_unverified) ||
        analysis.mega_unverified) {
      addon = buildAddonJustification('mega-menu-panel', {
        reference: 'addon-discussion:mega-menu-unverified',
        capability_gap: 'mega-menu panel behaviour is not ' +
          'verified for the target (baseline mega-menu widget ' +
          'unverified, no declared addon capability)',
        feature_needed: 'multi-column mega-menu dropdown panels',
        trigger_evidence: (analysis.signals || []).length
          ? analysis.signals.map(function (sig) {
              return { signal: sig.signal, detail: sig.detail,
                evidence: sig.evidence || 'Inferred' };
            })
          : [{ signal: 'mega-menu',
              detail: 'captured mega-menu evidence',
              evidence: 'Inferred' }],
        native_checks_failed: failedNative(
          'native control check failed for mega panels: Nav ' +
          'Menu submenus are simple dropdown lists and native ' +
          'mega-menu capability is unverified for the target',
          [{ kind: 'pattern-profile',
             id: 'nested-menu-approximation' }]),
        source: addonSource
      });
    } else if (analysis.absence) {
      addon = buildAddonJustification('absence-widget', {
        reference: 'addon-discussion:' + analysis.absence.name,
        capability_gap: 'natural widget absent from the ' +
          'baseline inventory; capability Not Detected',
        feature_needed: analysis.absence.title ||
          analysis.absence.name,
        fallback: analysis.absence.fallback,
        trigger_evidence: [{ signal: 'absence-record',
          detail: '"' + analysis.absence.name + '" is a known ' +
            'absence from the baseline inventory (C10)',
          evidence: 'Not Detected' }],
        native_checks_failed: failedNative(
          'native control check failed: the natural widget is ' +
          'absent from the baseline pack, capability Not ' +
          'Detected, so no native profile can be recommended',
          [{ kind: 'absence-record',
             id: analysis.absence.name }]),
        evidence: 'Not Detected',
        source: addonSource
      });
    } else if (analysis.gate && analysis.gate.reroute &&
        ['slides', 'media-carousel', 'testimonial-carousel']
          .indexOf(analysis.gate.widget) !== -1) {
      /* K2 slider behaviour beyond native widgets: only when the
       * gate rerouted the native Pro slider and the free
       * alternative loses slide content or rotation. */
      addon = buildAddonJustification('slider-beyond-native', {
        reference: 'addon-discussion:slider-beyond-native',
        capability_gap: 'captured slider behaviour beyond the ' +
          'free native alternative: ' +
          (analysis.gate.fallback
            ? analysis.gate.fallback.trade_off : ''),
        feature_needed: 'slider behaviour with the captured ' +
          'slide content and rotation',
        fallback: analysis.gate.fallback
          ? analysis.gate.fallback.kind + ' "' +
            analysis.gate.fallback.name + '", or add Elementor ' +
            'Pro and use the native "' + analysis.gate.widget +
            '" widget'
          : undefined,
        trigger_evidence: (analysis.signals || []).length
          ? analysis.signals.map(function (sig) {
              return { signal: sig.signal, detail: sig.detail,
                evidence: sig.evidence || 'Inferred' };
            })
          : [{ signal: 'slider',
              detail: 'captured slider component',
              evidence: 'Inferred' }],
        native_checks_failed: failedNative(
          'native control check failed for the captured slider: ' +
          analysis.gate.detail,
          [{ kind: 'behaviour-note',
             widget: analysis.gate.widget,
             field: 'capability' }]),
        source: addonSource
      });
    }

    /* J4/K1: dependency record wherever a justified addon path
     * is discussed, mirroring the justification fields. */
    var dependencyRecord = null;
    if (addon) {
      dependencyRecord = {
        needed: addon.feature_needed,
        why_native_cannot: addon.capability_gap,
        fallback: addon.fallback,
        assumed_installed: false,
        source: addon.source,
        catalogue_id: addon.catalogue_id,
        category: addon.category,
        dependency_cost: addon.dependency_cost,
        pack_consistency: JSON.parse(JSON.stringify(
          addon.pack_consistency)),
        detail: 'dependency is explicit and not assumed ' +
          'installed; the no-dependency fallback is named ' +
          'and the owner decides (J4/K1)'
      };
    }
    var availabilityGate = analysis.gate || {
      outcome: 'not-applicable',
      dependence: isWidget ? 'widget "' + mapped.widgetKey + '"'
        : 'container pattern "' + patternName + '"',
      widget: isWidget ? mapped.widgetKey : null,
      tier: entry ? (entry.pro ? 'pro' : 'free') : 'free',
      target_state: target.status, source: target.source,
      assumed_installed: false, fallback: null,
      detail: 'no Pro, unavailable-widget or absence gate ' +
        'applies to this choice'
    };
    /* J2 summary gate over this element's gaps. */
    var customCssGate = null;
    if (gaps.length) {
      var firstGapGate = gaps[0].classification &&
        gaps[0].classification.custom_css_gate;
      customCssGate = firstGapGate || null;
    }
    availabilityGate = Object.assign({}, availabilityGate, {
      custom_css: customCssGate,
      breakpoint_modes: (mapped.responsive_decisions || [])
        .map(function (d) {
          return { device_mode: d.device_mode,
            mode_status: d.mode_status,
            gate: d.gate || null };
        })
    });

    var userTasks = [];
    if (mapped.widgetKey === 'form' || isAddon) {
      userTasks.push('Form backend: decide where submissions go ' +
        '(site inbox email, a CRM, or a webhook) and configure it; ' +
        'a cloned look does not move the backend (v4 8.5).');
    }
    if (mapped.widgetKey === 'nav-menu' ||
        mapped.widgetKey === 'mega-menu') {
      userTasks.push('Recreate the menu under Appearance, Menus ' +
        'with the same items and order, then select it in the ' +
        'widget; navigation uses a real WordPress menu (v4 8.6).');
    }
    if (mapped.widgetKey === 'loop-grid' ||
        mapped.widgetKey === 'loop-carousel') {
      userTasks.push('Create the Loop Builder template item and ' +
        'set the query to match the captured dynamic content; ' +
        'PixelForge does not create templates automatically.');
    }
    /* J3: baseline-only / suggested device modes carry the
     * enable-or-confirm user task; PixelForge never changes a
     * target setting. */
    (mapped.responsive_decisions || []).forEach(function (d) {
      if (d.gate && d.gate.user_task &&
          userTasks.indexOf(d.gate.user_task) === -1) {
        userTasks.push(d.gate.user_task);
      }
    });
    if (customCssGate &&
        customCssGate.outcome ===
          'gap-unfillable-by-custom-css') {
      userTasks.push('Custom CSS is not available on the ' +
        'target for this element: use the named native ' +
        'approximation or decide on an addon category; do ' +
        'not paste the reference CSS into a control the ' +
        'target does not have.');
    }

    var reconstruction = !isWidget
      ? containerReconstruction(comp, mapped.kind) : null;
    var dynamism = componentSignals(comp).dynamism;
    var profileCoverage = analysis.absence ? 'absence'
      : chosen && chosen.partial ? 'partial'
      : isWidget ? 'full' : 'pattern';
    var dependence = {
      widget: isWidget ? mapped.widgetKey : null,
      tier: entry ? (entry.pro ? 'pro' : 'free')
        : isAddon ? 'pro' : 'free',
      custom_css: gaps.length > 0,
      theme_builder: patternName === 'footer-columns' ||
        comp.type === 'header' || comp.type === 'footer',
      motion: (mapped.notes || []).some(function (n) {
        return /Motion Effects/.test(n);
      }) || (mapped.property_assignments || []).some(function (a) {
        return a.target_dependence === 'pro-advanced';
      }),
      breakpoint_modes: (mapped.responsive_decisions || [])
        .map(function (d) { return d.device_mode; })
        .filter(function (m, i, arr) {
          return arr.indexOf(m) === i;
        })
    };
    var availability = targetAvailabilityFor(target, dependence);
    if (isAddon || (analysis.gate && analysis.gate.reroute)) {
      /* Reroute honesty: the approximation stands, but the
       * needed support is absent, so status and Low confidence
       * say so instead of upgrading the fallback. */
      availability.status = 'known-absent';
      if (analysis.gate && analysis.gate.reroute &&
          availability.absent_support.indexOf(
            analysis.gate.dependence) === -1) {
        availability.absent_support.push(
          analysis.gate.dependence);
      }
      availability.detail = (analysis.gate
        ? analysis.gate.detail + ' ' : '') +
        'Chosen structure is the documented fallback; needed ' +
        'support is absent on the target.';
    }
    var confidenceInputs = {
      profile_coverage: profileCoverage,
      traceability: 'traced',
      target_availability: availability.status ===
          'unverified-for-target' ? 'unverified'
        : availability.status,
      classification: analysis.classification,
      target_conflict: availability.target_conflict === true,
      conflict: (mapped.knowledge_conflicts || []).some(function (c) {
        return controlsUsed.some(function (u) {
          return u.control_id === c.key;
        });
      })
    };
    var derived = deriveConfidence(confidenceInputs);
    var confidence = derived.level;
    /* Pattern/combination choices with strong evidence stay Medium
     * in a no-target run even though the profile is a pattern. */
    if (!isWidget && !analysis.absence && confidence === 'Medium') {
      /* already Medium */
    }

    var evidenceNeeded = [];
    if (confidence === 'Low' || confidence === 'Not Detected') {
      if (analysis.classification === 'Low') {
        evidenceNeeded.push('stronger capture classification ' +
          '(interaction inventory, role, or repeated structure)');
      }
      if (profileCoverage === 'partial') {
        evidenceNeeded.push('a full-coverage profile for "' +
          mapped.widgetKey + '" from a future pack update');
      }
      if (analysis.absence) {
        evidenceNeeded.push('target evidence that the absent ' +
          'widget is registered, from a dev environment where it ' +
          'exists');
      }
      analysis.rejected.forEach(function (r) {
        if (/insufficient captured evidence/.test(r.reason)) {
          evidenceNeeded.push('a second independent signal for "' +
            r.candidate + '" (interaction kind, child structure, ' +
            'or media type)');
        }
      });
      if (!evidenceNeeded.length) {
        evidenceNeeded.push('declared or detected target facts');
      }
    }

    var chosenRecord = {
      kind: isAddon ? 'addon-discussion'
        : isWidget ? 'widget'
        : patternName && patternName !== 'generic' &&
          patternName !== comp.type ? 'container-pattern'
        : mapped.kind === 'pattern' ? 'container-pattern'
        : 'combination',
      widget: isWidget ? mapped.widgetKey : null,
      pattern: isWidget ? analysis.source_pattern
        : patternName || 'generic-content-stack',
      title: mapped.title,
      tier: entry ? (entry.pro ? 'pro' : 'free')
        : isAddon ? 'addon' : 'free'
    };
    if (chosenRecord.kind === 'combination' &&
        !patternByName(chosenRecord.pattern)) {
      chosenRecord.pattern = 'generic-content-stack';
    }

    var refs = claims.map(function (c) { return c.reference; });
    var checks = [
      { step: 1, name: 'native-control',
        outcome: isWidget ? 'pass' : 'fail',
        evidence: isWidget ? 'Source' : 'Inferred',
        detail: isWidget
          ? 'native widget "' + mapped.widgetKey + '" reproduces ' +
            'the captured content and behaviour; capability claims ' +
            'trace to its profile'
          : isAddon
            ? 'no verified native widget path for this component ' +
              'on the declared target'
            : 'no single native widget reproduces this component; ' +
              'combination and container checks decide',
        references: refs },
      { step: 2, name: 'control-combination',
        outcome: chosenRecord.kind === 'combination' ||
            chosenRecord.kind === 'container-pattern' ||
            controlsUsed.length > 1 ? 'pass' : 'not-applicable',
        evidence: 'Inferred',
        detail: chosenRecord.kind === 'combination' ||
            chosenRecord.kind === 'container-pattern'
          ? 'structure is a combination of native containers and ' +
            'widgets (' + chosenRecord.pattern + '), content ' +
            'editable in native fields'
          : controlsUsed.length > 1
            ? controlsUsed.length + ' native controls combine to ' +
              'carry content and style'
            : 'single native widget covers the component; no ' +
              'combination needed',
        references: refs },
      { step: 3, name: 'container-reconstruction',
        outcome: reconstruction ? 'pass' : 'not-applicable',
        evidence: reconstruction ? reconstruction.evidence
          : 'Not Detected',
        detail: reconstruction ? reconstruction.detail
          : 'leaf widget component; no wrapper or layout ' +
            'reconstruction to decide',
        references: reconstruction
          ? [{ kind: 'pattern-profile', id: 'container' }] : [] },
      { step: 4, name: 'third-party-dependency',
        outcome: addon ? 'gap' : 'pass',
        evidence: addon ? 'Inferred' : 'Source',
        detail: addon
          ? 'addon discussion required: ' + addon.capability_gap +
            '; dependency is not assumed installed'
          : 'native coverage is sufficient; no third-party ' +
            'dependency is introduced',
        references: [] },
      { step: 5, name: 'custom-css-gap',
        outcome: unsupported.length ? 'gap' : 'pass',
        evidence: unsupported.length ? 'Measured' : 'Inferred',
        detail: unsupported.length
          ? unsupported.length + ' exact propert' +
            (unsupported.length === 1 ? 'y remains' : 'ies remain') +
            ' unsupported after native matching: ' +
            unsupported.map(function (u) {
              return u.property;
            }).join(', ') +
            '; scoped with the selector keyword, content stays in ' +
            'native fields'
          : 'no unsupported properties remain after native matching',
        references: refs },
      { step: 6, name: 'final-decision', outcome: 'pass',
        evidence: 'Inferred',
        detail: 'chosen ' + chosenRecord.kind +
          (chosenRecord.widget ? ' "' + chosenRecord.widget + '"' : '') +
          ' (' + chosenRecord.pattern + ') at ' + confidence +
          ' confidence; ' + derived.consequence,
        references: refs }
    ];

    var decision = {
      id: 'dec-' + (comp.id || 'component'),
      component_ref: { component_id: comp.id || null,
        type: comp.type || null, tag: comp.tag || null,
        role: comp.role || null },
      source_pattern: analysis.source_pattern || comp.type ||
        'generic',
      source_evidence: analysis.signals || [],
      checks: checks,
      chosen: chosenRecord,
      rejected_alternatives: analysis.rejected,
      capability_claims: claims,
      native_controls_used: controlsUsed,
      unsupported_properties: unsupported,
      addon_justification: addon,
      dependency_record: dependencyRecord,
      availability_gate: availabilityGate,
      atomic_warning: target.atomic_warning || null,
      target_availability: availability,
      property_assignments: mapped.property_assignments || [],
      gap_classifications: gaps.map(function (g) {
        return g.classification || null;
      }).filter(Boolean),
      css_translation_ids: (mapped.css_translations || []).map(
        function (r) { return r.id; }),
      duplicate_css_check: mapped.duplicate_css_check || null,
      advanced_matching: mapped.advanced_matching || null,
      responsive_decisions: mapped.responsive_decisions || [],
      container_reconstruction: reconstruction,
      content_dynamism: dynamism,
      user_tasks: userTasks,
      evidence: 'Inferred',
      confidence: confidence,
      confidence_inputs: confidenceInputs,
      confidence_reasons: derived.reasons,
      evidence_needed: evidenceNeeded,
      pack_version: pack.identity ? pack.identity.pack_version : null,
      reason: ''
    };
    if (analysis.absence) decision.absence_record = analysis.absence;
    decision.reason = reasonFromDecision(decision, comp, mapped);
    return sanitizeDecision(decision, pack);
  }

  /* F8: why-chosen text generated from the decision record: source
   * evidence, capability reference, rejected alternative,
   * confidence. Canned text remains only as a labelled generic
   * explanation when no component evidence exists. */
  function reasonFromDecision(decision, comp, mapped) {
    var signals = (decision.source_evidence || []).filter(function (x) {
      return x.detail;
    });
    if (!signals.length) {
      return 'Generic explanation (no component evidence captured): ' +
        (REASONS[mapped.widgetKey] || REASONS.container);
    }
    var parts = [];
    parts.push('Captured evidence: ' + signals.slice(0, 3)
      .map(function (x) { return x.detail; }).join('; ') + '.');
    var claim = (decision.capability_claims || [])[0];
    if (decision.chosen.kind === 'widget') {
      parts.push('The ' + decision.chosen.title + ' widget (' +
        decision.chosen.widget + ') is chosen because its profile ' +
        'records: ' + (claim ? shortText(claim.claim, 140) : '') +
        ' Content stays in native editable fields.');
    } else if (decision.chosen.kind === 'addon-discussion') {
      parts.push('No verified native widget path exists on the ' +
        'declared target, so this is recorded as an addon ' +
        'discussion instead of pretending a widget is available.');
    } else {
      parts.push('It is rebuilt as the ' + decision.chosen.pattern +
        ' structure: ' + (claim ? shortText(claim.claim, 160) : '') +
        ' Nothing is faked and content stays editable.');
    }
    var rejected = (decision.rejected_alternatives || [])[0];
    if (rejected) {
      parts.push('Rejected alternative: ' + rejected.candidate +
        ' because ' + rejected.reason + '.');
    }
    var gate = decision.availability_gate;
    if (gate && gate.outcome ===
        'proceed-unverified-with-fallback' && gate.fallback) {
      parts.push('Availability gate: Pro availability is ' +
        'unverified for the target; if Pro is absent there, ' +
        'the fallback is ' + gate.fallback.kind + ' "' +
        gate.fallback.name + '".');
    } else if (gate && /rerouted|addon-discussion/
        .test(gate.outcome || '')) {
      parts.push('Availability gate: ' + gate.detail);
    }
    parts.push('Decision confidence ' + decision.confidence +
      (decision.target_availability.status ===
        'unverified-for-target'
        ? '; target availability is unverified for the target site.'
        : decision.target_availability.status === 'known-absent'
          ? '; needed target support is absent on the target, ' +
            'so the original widget is not assumed available ' +
            'there.'
          : decision.target_availability.status === 'verified'
            ? '; target support was detected on the ' +
              'user-designated page.'
            : '; target support is user-declared or ' +
              'declared-and-detected, with sources cited in ' +
              'the decision record.'));
    return parts.join(' ');
  }

  /* ---------------------------------------------------------------- */
  /* Native setting lines                                              */
  /* ---------------------------------------------------------------- */
  /* ---------------------------------------------------------------- */
  /* Phase 3 Group G: property-to-control matching depth               */
  /* (native before CSS, v4 9.2). G1 audit + expansion, G2 shared      */
  /* Advanced stack, G4 gap classification, G5 duplicate check.         */
  /* A property is assigned only to a control id verified present in   */
  /* the widget/container/Advanced pack record; anything else stays a  */
  /* classified gap. Content never moves into CSS.                     */
  /* ---------------------------------------------------------------- */
  function typoRows(prefix, label) {
    var p = prefix || '';
    var l = label || 'Typography';
    return [
      ['font-family', [p + 'typography_font_family'], l + ': Font Family'],
      ['font-size', [p + 'typography_font_size'], l + ': Font Size'],
      ['font-weight', [p + 'typography_font_weight'], l + ': Font Weight'],
      ['font-style', [p + 'typography_font_style'], l + ': Font Style'],
      ['line-height', [p + 'typography_line_height'], l + ': Line Height'],
      ['letter-spacing', [p + 'typography_letter_spacing'], l + ': Letter Spacing'],
      ['word-spacing', [p + 'typography_word_spacing'], l + ': Word Spacing'],
      ['text-transform', [p + 'typography_text_transform'], l + ': Transform'],
      ['text-decoration-line', [p + 'typography_text_decoration'], l + ': Decoration']
    ];
  }
  // cssProp -> candidate pack control ids (first existing one wins).
  // Every candidate is checked against the pack record at mapping
  // time; a row whose candidates are all absent assigns nothing.
  var PROP_MAPS = {
    heading: [['color', ['title_color'], 'Text Color'],
      ['text-align', ['align'], 'Alignment'],
      ['text-shadow', ['text_shadow_text_shadow'], 'Text Shadow']]
      .concat(typoRows('', 'Typography')),
    'text-editor': [['color', ['text_color'], 'Text Color'],
      ['text-align', ['align'], 'Alignment'],
      ['text-shadow', ['text_shadow_text_shadow'], 'Text Shadow'],
      ['column-gap', ['column_gap'], 'Column Gap']]
      .concat(typoRows('', 'Typography')),
    button: [['color', ['button_text_color', 'text_color'], 'Text Color'],
      ['background-color', ['background_color', 'button_background_color'], 'Background Color'],
      ['text-align', ['align'], 'Alignment'],
      ['text-shadow', ['text_shadow_text_shadow'], 'Text Shadow'],
      ['padding', ['text_padding'], 'Padding (Style tab, Text Padding)']]
      .concat(typoRows('', 'Typography')),
    image: [['object-fit', ['object-fit', 'object_fit'], 'Object Fit'],
      ['object-position', ['object-position', 'object_position'], 'Object Position'],
      ['opacity', ['opacity'], 'Opacity'],
      ['text-align', ['align'], 'Alignment'],
      ['height', ['height'], 'Height']],
    'icon-list': [['color', ['text_color'], 'Text Color'],
      ['gap', ['space_between'], 'Space Between'],
      ['text-shadow', ['text_shadow_text_shadow'], 'Text Shadow']]
      .concat(typoRows('icon_', 'Icon Typography')),
    'nav-menu': [['color', ['color_menu_item', 'text_color_menu', 'text_color'], 'Menu Item Color'],
      ['background-color', ['background_color_dropdown_item'], 'Dropdown Background Color'],
      ['text-align', ['text_align'], 'Alignment']]
      .concat(typoRows('menu_', 'Menu Typography')),
    accordion: [['color', ['title_color'], 'Title Color'],
      ['background-color', ['title_background'], 'Title Background'],
      ['text-shadow', ['title_shadow_text_shadow'], 'Title Text Shadow']]
      .concat(typoRows('title_', 'Title Typography')),
    toggle: [['color', ['title_color'], 'Title Color'],
      ['background-color', ['title_background'], 'Title Background'],
      ['gap', ['space_between'], 'Space Between']]
      .concat(typoRows('title_', 'Title Typography')),
    tabs: [['color', ['tab_color'], 'Tab Color'],
      ['background-color', ['background_color'], 'Background Color'],
      ['text-align', ['title_align'], 'Title Alignment']]
      .concat(typoRows('tab_', 'Tab Typography')),
    form: [['color', ['field_text_color'], 'Field Text Color'],
      ['background-color', ['field_background_color'], 'Field Background Color'],
      ['gap', ['row_gap', 'column_gap'], 'Field Gap']]
      .concat(typoRows('field_', 'Field Typography')),
    divider: [['color', ['text_color', 'color'], 'Color'],
      ['text-align', ['text_align', 'align'], 'Alignment'],
      ['gap', ['gap'], 'Gap'], ['width', ['width'], 'Width']]
      .concat(typoRows('', 'Typography')),
    spacer: [['height', ['space'], 'Space']],
    video: [['opacity', ['opacity'], 'Opacity']],
    'icon-box': [['color', ['title_color'], 'Title Color'],
      ['text-align', ['text_align'], 'Alignment']]
      .concat(typoRows('title_', 'Title Typography')),
    'image-box': [['color', ['title_color'], 'Title Color'],
      ['text-align', ['text_align'], 'Alignment'],
      ['opacity', ['image_opacity'], 'Image Opacity'],
      ['height', ['image_height'], 'Image Height']]
      .concat(typoRows('title_', 'Title Typography')),
    counter: [['color', ['number_color'], 'Number Color']]
      .concat(typoRows('number_', 'Number Typography')),
    testimonial: [['color', ['content_content_color', 'content_color'], 'Content Color'],
      ['text-align', ['testimonial_alignment'], 'Alignment']]
      .concat(typoRows('content_', 'Content Typography')),
    'price-table': [['color', ['heading_color'], 'Heading Color'],
      ['background-color', ['header_bg_color'], 'Header Background Color']]
      .concat(typoRows('heading_', 'Heading Typography')),
    'price-list': [['color', ['heading_color'], 'Heading Color'],
      ['gap', ['row_gap'], 'Row Gap']]
      .concat(typoRows('heading_', 'Heading Typography')),
    'social-icons': [['color', ['icon_color', 'icon_primary_color'], 'Icon Color'],
      ['text-align', ['align'], 'Alignment'],
      ['gap', ['row_gap'], 'Row Gap']],
    'search-form': [['color', ['input_text_color'], 'Input Text Color'],
      ['background-color', ['input_background_color'], 'Input Background Color']]
      .concat(typoRows('input_', 'Input Typography')),
    gallery: [['color', ['title_color'], 'Title Color'],
      ['gap', ['gap'], 'Gap']]
      .concat(typoRows('title_', 'Title Typography')),
    'image-gallery': [['gap', ['gap'], 'Gap']],
    slides: [['color', ['heading_color'], 'Heading Color'],
      ['text-align', ['slides_text_align'], 'Alignment'],
      ['height', ['slides_height'], 'Slides Height']]
      .concat(typoRows('heading_', 'Heading Typography')),
    'call-to-action': [['color', ['title_color'], 'Title Color'],
      ['background-color', ['content_bg_color'], 'Content Background Color'],
      ['text-align', ['alignment'], 'Alignment'],
      ['height', ['min-height'], 'Min Height']]
      .concat(typoRows('title_', 'Title Typography')),
    icon: [['color', ['primary_color'], 'Primary Color'],
      ['text-align', ['align'], 'Alignment'],
      ['width', ['size'], 'Icon Size']],
    'star-rating': [['color', ['title_color'], 'Title Color'],
      ['text-align', ['align'], 'Alignment'],
      ['gap', ['title_gap'], 'Title Gap']]
      .concat(typoRows('title_', 'Title Typography'))
  };
  /* Primary typography group per widget where several groups exist;
   * generic matching uses it, or a lone group, never a guess among
   * several. Prefix is what precedes "typography_font_size". */
  var PRIMARY_TYPO_PREFIX = {
    heading: '', 'text-editor': '', button: '', divider: '',
    'icon-list': 'icon_', 'nav-menu': 'menu_',
    accordion: 'title_', toggle: 'title_', tabs: 'tab_',
    form: 'field_', 'icon-box': 'title_', 'image-box': 'title_',
    testimonial: 'content_', 'price-table': 'heading_',
    'price-list': 'heading_', 'search-form': 'input_',
    gallery: 'title_', slides: 'heading_',
    'call-to-action': 'title_', 'star-rating': 'title_'
  };
  var AUDIT_PROPERTIES = ['color', 'background-color',
    'background-image', 'font-family', 'font-size', 'font-weight',
    'font-style', 'line-height', 'letter-spacing', 'word-spacing',
    'text-transform', 'text-decoration-line', 'text-align',
    'text-shadow', 'opacity', 'object-fit', 'object-position',
    'gap', 'padding', 'margin', 'border', 'border-radius',
    'box-shadow', 'width', 'height', 'position', 'z-index',
    'transform', 'transition', 'filter', 'clip-path',
    'backdrop-filter', 'visibility', 'overflow'];
  /* Advanced families the baseline provenance records as Pro
   * (pack dump route note + style-system custom_css note). */
  function isProOnlyAdvancedControl(id) {
    return id === 'custom_css' || id === '_attributes' ||
      /^motion_fx_/.test(id) || /^_transform_/.test(id) ||
      /^sticky/.test(id) || id === '_animation' ||
      /^_animation_/.test(id) || id === 'animation_duration' ||
      id === '_animation_delay' || id === 'ai_animation' ||
      id === 'ai_hover_animation' ||
      /^handle_motion_fx/.test(id);
  }
  function selectorFlavourOf(entry) {
    return (entry && entry.advanced_selector_target) || 'none';
  }
  function selectorTargetFor(flavour) {
    if (flavour === 'wrapper') return 'selector';
    if (flavour === 'widget-container') {
      return 'selector > .elementor-widget-container';
    }
    return null;
  }
  function advancedApplies(flavour) {
    return flavour === 'wrapper' ||
      flavour === 'widget-container';
  }
  function firstExisting(set, candidates) {
    for (var i = 0; i < candidates.length; i++) {
      if (set[candidates[i]]) return candidates[i];
    }
    return null;
  }
  function typographyPrefixFor(key, set) {
    if (PRIMARY_TYPO_PREFIX[key] !== undefined) {
      var p = PRIMARY_TYPO_PREFIX[key];
      return set[p + 'typography_font_size'] ? p : null;
    }
    var prefixes = [];
    Object.keys(set).forEach(function (id) {
      var m = id.match(/^(.*)typography_font_size$/);
      if (m && prefixes.indexOf(m[1]) === -1) prefixes.push(m[1]);
    });
    return prefixes.length === 1 ? prefixes[0] : null;
  }
  var TYPO_PROP_SUFFIX = {
    'font-family': 'typography_font_family',
    'font-size': 'typography_font_size',
    'font-weight': 'typography_font_weight',
    'font-style': 'typography_font_style',
    'line-height': 'typography_line_height',
    'letter-spacing': 'typography_letter_spacing',
    'word-spacing': 'typography_word_spacing',
    'text-transform': 'typography_text_transform',
    'text-decoration-line': 'typography_text_decoration'
  };
  /* Native route for one captured property on one widget/container,
   * or null. This is the single rule styleLines and the G1 audit
   * both use, so the audit cannot drift from the engine. Value
   * shape conditions (multi-layer shadow, elliptical radius,
   * gradient text, transform matrix) are applied by the caller. */
  function nativeRouteFor(prop, key, entry, pack) {
    var set = controlSet(entry);
    var advSet = advancedSet(pack || {});
    var flavour = key === 'container' ? 'wrapper'
      : selectorFlavourOf(entry);
    function route(id, source) {
      return id ? { control_id: id, source: source,
        selector_flavour: flavour,
        target_dependence: source === 'advanced' &&
          isProOnlyAdvancedControl(id) ? 'pro-advanced' : null }
        : null;
    }
    var row = (PROP_MAPS[key] || []).filter(function (r) {
      return r[0] === prop;
    })[0];
    if (row) {
      var hit = firstExisting(set, row[1]);
      if (hit) return route(hit, key === 'container'
        ? 'container' : 'widget');
    }
    if (TYPO_PROP_SUFFIX[prop]) {
      var prefix = typographyPrefixFor(key, set);
      if (prefix !== null && set[prefix + TYPO_PROP_SUFFIX[prop]]) {
        return route(prefix + TYPO_PROP_SUFFIX[prop], 'widget');
      }
    }
    if (prop === 'color') {
      var colorCandidates = ['title_color', 'text_color', 'color',
        'primary_color'].filter(function (id) { return set[id]; });
      if (colorCandidates.length === 1) {
        return route(colorCandidates[0], 'widget');
      }
    }
    if (prop === 'text-align') {
      var alignHit = firstExisting(set, ['align', 'text_align']);
      if (alignHit) return route(alignHit, 'widget');
    }
    if (prop === 'gap') {
      var gapHit = firstExisting(set,
        ['space_between', 'gap', 'flex_gap', 'grid_gaps',
         'row_gap', 'column_gap']);
      if (gapHit) return route(gapHit,
        key === 'container' ? 'container' : 'widget');
    }
    if (prop === 'opacity') {
      var opHit = firstExisting(set, ['opacity', 'image_opacity']);
      if (opHit) return route(opHit, 'widget');
    }
    if (prop === 'text-shadow') {
      var tsHit = Object.keys(set).filter(function (id) {
        return /text_shadow_text_shadow$/.test(id) ||
          /_shadow_text_shadow$/.test(id);
      })[0];
      if (tsHit) return route(tsHit, 'widget');
    }
    if (prop === 'filter') {
      var filterHit = firstExisting(set,
        ['css_filters_blur', 'css_filters_brightness',
         'css_filters_contrast', 'css_filters_saturate',
         'css_filters_hue']);
      if (filterHit) return route(filterHit, 'widget');
    }
    if (prop === 'transition') {
      var transHit = Object.keys(set).filter(function (id) {
        return /transition_duration$/.test(id) ||
          id === 'hover_transition' ||
          id === 'background_hover_transition';
      })[0];
      if (transHit) return route(transHit, 'widget');
    }
    if (prop === 'border') {
      var borderHit = Object.keys(set).filter(function (id) {
        return id === 'border_width' ||
          /_border_width$/.test(id);
      }).filter(function (id) {
        return !/hover/.test(id);
      })[0];
      if (borderHit) return route(borderHit,
        key === 'container' ? 'container' : 'widget');
    }
    if (prop === 'border-radius') {
      var radiusHit = Object.keys(set).filter(function (id) {
        return (id === 'border_radius' ||
          /_border_radius$/.test(id)) && !/hover/.test(id);
      })[0];
      if (radiusHit) return route(radiusHit,
        key === 'container' ? 'container' : 'widget');
    }
    if (prop === 'box-shadow') {
      var shadowHit = Object.keys(set).filter(function (id) {
        return /box_shadow_box_shadow$/.test(id) &&
          !/hover/.test(id);
      })[0];
      if (shadowHit) return route(shadowHit,
        key === 'container' ? 'container' : 'widget');
    }
    if (prop === 'background-color' || prop === 'background-image') {
      var bgHit = firstExisting(set, prop === 'background-color'
        ? ['background_color'] : ['background_image',
          'background_background']);
      if (bgHit) return route(bgHit,
        key === 'container' ? 'container' : 'widget');
    }
    if (prop === 'width') {
      var widthHit = firstExisting(set, ['width', 'boxed_width']);
      if (widthHit && (key === 'image' || key === 'divider' ||
          key === 'container')) {
        return route(widthHit, key === 'container'
          ? 'container' : 'widget');
      }
    }
    if (prop === 'height') {
      var heightHit = firstExisting(set,
        ['height', 'space', 'min_height', 'slides_height',
         'image_height']);
      if (heightHit) return route(heightHit,
        key === 'container' ? 'container' : 'widget');
    }
    if (prop === 'overflow' && key === 'container' &&
        set.overflow) {
      return route('overflow', 'container');
    }
    if (prop === 'padding' && key === 'container' && set.padding) {
      return route('padding', 'container');
    }
    if (prop === 'margin' && key === 'container' && set.margin) {
      return route('margin', 'container');
    }
    /* G2: shared Advanced stack, flavour respected. subset-239 and
     * none never assume Advanced targeting. */
    if (!advancedApplies(flavour)) return null;
    var ADVANCED_ROUTES = {
      'background-color': '_background_color',
      'background-image': '_background_image',
      border: '_border_width',
      'border-radius': '_border_radius',
      'box-shadow': '_box_shadow_box_shadow',
      margin: '_margin', padding: '_padding',
      width: '_element_custom_width', position: '_position',
      'z-index': '_z_index', visibility: 'hide_desktop'
    };
    if (key === 'button' && prop === 'padding') return null;
    var advId = ADVANCED_ROUTES[prop];
    if (advId && advSet[advId]) return route(advId, 'advanced');
    return null;
  }
  /* G1 audit: native versus gap outcomes per widget over the fixed
   * captured-property universe, recomputed from the pack. */
  function propertyMatchingAudit(pack) {
    pack = pack || {};
    var perWidget = {};
    var total = { native: 0, gap: 0 };
    var perProperty = {};
    AUDIT_PROPERTIES.forEach(function (prop) {
      perProperty[prop] = { native: 0, gap: 0 };
    });
    Object.keys(pack.widgets || {}).sort().forEach(function (name) {
      var entry = pack.widgets[name];
      if (entry.profile && entry.profile.status &&
          entry.profile.status.recommendable === false) return;
      var native = 0;
      var routes = {};
      AUDIT_PROPERTIES.forEach(function (prop) {
        var r = nativeRouteFor(prop, name, entry, pack);
        if (r) {
          native++;
          routes[prop] = r.control_id + ' (' + r.source + ')';
          perProperty[prop].native++;
        } else {
          perProperty[prop].gap++;
        }
      });
      perWidget[name] = { native: native,
        gap: AUDIT_PROPERTIES.length - native, routes: routes };
      total.native += native;
      total.gap += AUDIT_PROPERTIES.length - native;
    });
    var containerNative = 0;
    var containerRoutes = {};
    AUDIT_PROPERTIES.forEach(function (prop) {
      var r = nativeRouteFor(prop, 'container',
        pack.container || null, pack);
      if (r) {
        containerNative++;
        containerRoutes[prop] = r.control_id + ' (' + r.source + ')';
      }
    });
    return {
      pack_version: pack.identity ? pack.identity.pack_version : null,
      properties: AUDIT_PROPERTIES.slice(),
      derivation: 'nativeRouteFor over pack records (Phase 3 G1): ' +
        'native means a verified control id exists in the widget, ' +
        'container or shared Advanced record for that captured ' +
        'property; value-shape exceptions (multi-layer shadow, ' +
        'elliptical radius, gradient text, transform matrix, ' +
        'backdrop-filter, clip-path) remain classified gaps at ' +
        'mapping time',
      evidence: 'Inferred',
      widget_count: Object.keys(perWidget).length,
      total: total, per_property: perProperty,
      per_widget: perWidget,
      container: { native: containerNative,
        gap: AUDIT_PROPERTIES.length - containerNative,
        routes: containerRoutes }
    };
  }
  /* G2 record: how the shared Advanced stack applies to this
   * element, which matched controls are Pro-only, and Custom CSS
   * availability as a target-dependent fact. */
  function advancedMatchingRecord(key, entry, assignments, target,
      pack) {
    var flavour = key === 'container' ? 'wrapper'
      : selectorFlavourOf(entry);
    var meanings = pack && pack.profile_schema &&
      pack.profile_schema.selector_flavours;
    var matched = (assignments || []).filter(function (a) {
      return a.source === 'advanced';
    }).map(function (a) { return a.control_id; });
    var proOnly = matched.filter(isProOnlyAdvancedControl);
    var customCssState = target ? target.custom_css : 'unknown';
    return {
      flavour: flavour,
      selector_target: selectorTargetFor(flavour),
      meaning: (meanings && meanings[flavour] ? meanings[flavour] +
          (advancedApplies(flavour) ? ''
            : ' Advanced matching is not assumed for this flavour.')
        : null) || (flavour === 'wrapper'
          ? 'Shared Advanced controls target the wrapper (selector).'
          : flavour === 'widget-container'
            ? 'Shared Advanced controls target selector > ' +
              '.elementor-widget-container.'
            : flavour === 'subset-239'
              ? 'Only a subset of the shared Advanced stack ' +
                'applies; the runtime record does not enumerate ' +
                'it, so Advanced matching is not assumed.'
              : 'No shared Advanced selector target applies; ' +
                'Advanced/Custom CSS targeting is not assumed.'),
      applies: advancedApplies(flavour),
      matched_control_ids: matched,
      pro_only_control_ids: proOnly,
      pro_only_target_flag: proOnly.length
        ? 'target-dependent: Pro-only Advanced controls are ' +
          'unverified for the target until Pro is declared or ' +
          'detected there'
        : null,
      custom_css: {
        control_id: 'custom_css',
        pro_required: true,
        availability: customCssState,
        target_flag: customCssState === 'available'
          ? 'declared available by the user (not detected; ' +
            'Custom CSS has no detection path)'
          : customCssState === 'unavailable'
            ? 'declared unavailable on the target; gap CSS ' +
              'cannot be pasted there'
            : target && target.pro === 'absent'
              ? 'unavailable inferred from Elementor Pro ' +
                'declared absent; gap CSS cannot be pasted ' +
                'there unless Custom CSS is declared ' +
                'available through an addon or theme'
              : 'unverified for the target: Custom CSS is a ' +
                'Pro control and no target fact confirms it'
      }
    };
  }

  function contentLines(comp, key, entry) {
    var contentSet = controlSet(entry);
    var lines = [];
    var s = comp.styles || {};
    if (key === 'heading') {
      if (has(comp.text)) lines.push('Title: "' + comp.text + '"');
      var tag = (comp.tag || '').toLowerCase();
      if (/^h[1-6]$/.test(tag)) lines.push('HTML Tag: ' + tag.toUpperCase());
      if (has(comp.href)) lines.push('Link: ' + comp.href);
      if (has(s['text-align']) && !contentSet.align) lines.push('Alignment: ' + s['text-align']);
    } else if (key === 'text-editor') {
      if (has(comp.text)) lines.push('Text: "' + comp.text + '" (keep the same paragraphs and inline links from the source)');
      if (has(s['text-align']) && !contentSet.align) lines.push('Alignment: ' + s['text-align']);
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
      if (!contentSet.style && has(s['border-top-style'])) lines.push('Style: ' + s['border-top-style']);
      if (!contentSet.weight && has(s['border-top-width'])) lines.push('Weight: ' + s['border-top-width']);
      if (!contentSet.color && has(s['border-top-color'])) lines.push('Color: ' + s['border-top-color']);
      if (!contentSet.width && comp.bbox && comp.bbox.width) lines.push('Width: about ' + comp.bbox.width + 'px on desktop');
    } else if (key === 'spacer') {
      if (!contentSet.space && comp.bbox && comp.bbox.height) lines.push('Space: ' + comp.bbox.height + 'px');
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
    } else if (key === 'nav-menu' || key === 'mega-menu') {
      lines.push('Recreate the menu under Appearance, Menus with the same items and order, then select it in the widget.');
    } else if (['tabs', 'nested-tabs', 'accordion', 'toggle',
        'nested-accordion'].indexOf(key) !== -1) {
      (comp.children || []).forEach(function (q, i) {
        var t = q.text || (q.children && q.children[0] &&
          q.children[0].text) || '';
        if (t) lines.push('Item ' + (i + 1) + ' Title: "' +
          shortText(t, 80) + '" (panel content stays editable)');
      });
    } else if (key === 'price-table' || key === 'price-list' ||
        key === 'call-to-action' || key === 'testimonial' ||
        key === 'counter' || key === 'icon-box' ||
        key === 'image-box' || key === 'social-icons' ||
        key === 'search-form' || key === 'gallery' ||
        key === 'image-gallery' || key === 'slides' ||
        key === 'media-carousel' || key === 'image-carousel' ||
        key === 'testimonial-carousel' || key === 'loop-grid' ||
        key === 'loop-carousel') {
      if (has(comp.text)) {
        lines.push('Captured text: "' + shortText(comp.text, 120) +
          '" (place each part in the matching native field)');
      }
      (comp.children || []).forEach(function (c, i) {
        var t = c.text || c.alt || c.src || c.href || '';
        if (t) lines.push('Item ' + (i + 1) + ': "' +
          shortText(t, 80) + '" (native editable field)');
      });
      if (key === 'loop-grid' || key === 'loop-carousel') {
        lines.push('Query: match the captured dynamic content source; create the Loop Builder template item first.');
      }
      if (key === 'search-form') {
        lines.push('Placeholder: match the captured search placeholder text.');
      }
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
          important: !!(r.important && r.important.indexOf(prop) !== -1),
          media_queries: r.media_queries || [],
          cascade_index: r.cascade_index === undefined
            ? null : r.cascade_index,
          conditional_context: r.conditional_context || null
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
          inline.important.indexOf(prop) !== -1),
        media_queries: inline.media_queries || [],
        cascade_index: null,
        conditional_context: null
      });
    }
    return values;
  }
  /* Phase 4 C1: authored declarations for one property on a
   * pseudo-element layer, same evidence shape as authoredValues. */
  function pseudoAuthoredValues(comp, which, prop) {
    var values = [];
    var rules = (comp.hifi && comp.hifi.pseudo &&
      comp.hifi.pseudo[which]) || [];
    rules.forEach(function (r) {
      if (r.declarations && r.declarations[prop] !== undefined) {
        values.push({
          selector: r.selector, value: r.declarations[prop],
          origin: r.origin || 'author',
          important: !!(r.important &&
            r.important.indexOf(prop) !== -1),
          media_queries: r.media_queries || [],
          cascade_index: r.cascade_index === undefined
            ? null : r.cascade_index,
          conditional_context: r.conditional_context || null
        });
      }
    });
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

  /* ---------------------------------------------------------------- */
  /* Phase 4 Group F: gap coverage completion plans                    */
  /*                                                                   */
  /* Each plan splits native versus gap by pack control existence and  */
  /* captured value shape, never by assumption. styleLines,            */
  /* containerNativeLines and gapCss all read the same plan, so a      */
  /* property is native-assigned or gap CSS, never both and never      */
  /* silently dropped. Values are exact as authored (Source) or        */
  /* computed (Measured); a value that was not captured is absent.     */
  /* ---------------------------------------------------------------- */
  function capturedValue(comp, prop) {
    var authored = authoredValue(comp, prop);
    if (authored) return authored;
    var s = comp.styles || {};
    return has(s[prop]) ? s[prop] : '';
  }
  function planSets(key, entry, pack) {
    var flavour = key === 'container' ? 'wrapper'
      : selectorFlavourOf(entry);
    return {
      set: controlSet(key === 'container'
        ? (pack && pack.container) || entry : entry),
      advSet: advancedSet(pack || {}),
      flavour: flavour,
      advancedApplies: key !== 'container' &&
        advancedApplies(flavour)
    };
  }
  function planControl(sets, key, baseId) {
    if (sets.set[baseId]) {
      return { control_id: baseId,
        source: key === 'container' ? 'container' : 'widget' };
    }
    if (sets.advancedApplies && sets.advSet['_' + baseId]) {
      return { control_id: '_' + baseId, source: 'advanced' };
    }
    return null;
  }
  var BG_DEFAULTS = {
    'background-size': /^(auto|auto auto)$/i,
    'background-position': /^(0% 0%|0px 0px|left top)$/i,
    'background-repeat': /^repeat$/i,
    'background-attachment': /^scroll$/i,
    'background-blend-mode': /^normal(,\s*normal)*$/i,
    'background-clip': /^border-box$/i,
    'background-origin': /^padding-box$/i
  };
  function backgroundPlan(comp, key, entry, pack) {
    var sets = planSets(key, entry, pack);
    var s = comp.styles || {};
    var bgImg = capturedValue(comp, 'background-image');
    var gradientText = (key === 'heading' ||
      key === 'text-editor') && bgImg.indexOf('gradient') !== -1 &&
      (isTransparent(s.color) ||
        /transparent/i.test(capturedValue(comp,
          '-webkit-text-fill-color')));
    if (!bgImg || bgImg === 'none' || gradientText) {
      return { mode: gradientText ? 'gradient-text' : 'none',
        declarations: [], layers: [] };
    }
    var layers = cssTranslation
      ? cssTranslation.splitLayers(bgImg)
      : splitTopLevel(bgImg, ',');
    var extraProps = ['background-size', 'background-position',
      'background-repeat', 'background-attachment',
      'background-blend-mode', 'background-clip',
      'background-origin'];
    var extras = [];
    extraProps.forEach(function (prop) {
      var value = capturedValue(comp, prop);
      if (value && !BG_DEFAULTS[prop].test(trim(value))) {
        extras.push({ property: prop, value: value });
      }
    });
    var declarations = [{ property: 'background-image',
      value: bgImg }].concat(extras);
    var blend = extras.some(function (d) {
      return d.property === 'background-blend-mode';
    });
    var clipOrOrigin = extras.some(function (d) {
      return d.property === 'background-clip' ||
        d.property === 'background-origin';
    });
    var imageControl = planControl(sets, key, 'background_image');
    var gradientControl = planControl(sets, key,
      'background_background') && planControl(sets, key,
      'background_gradient_type')
      ? planControl(sets, key, 'background_background') : null;
    var controls = {
      image: imageControl,
      gradient: gradientControl,
      size: planControl(sets, key, 'background_size'),
      position: planControl(sets, key, 'background_position'),
      repeat: planControl(sets, key, 'background_repeat'),
      attachment: planControl(sets, key, 'background_attachment')
    };
    var pattern = layers.some(function (layer) {
      return cssTranslation &&
        cssTranslation.isPatternGradient(layer);
    });
    function gap(name, reason, fidelity) {
      return { mode: 'gap', name: name, reason: reason,
        declarations: declarations, layers: layers,
        controls: controls, fidelity: fidelity || {
          label: 'exact',
          alternative: null,
          reason: 'the captured declarations are emitted ' +
            'exactly, scoped with the selector keyword' } };
    }
    if (layers.length > 1) {
      return gap(pattern
        ? 'Background pattern (multiple layers)'
        : 'Multiple background layers',
        'The native background controls hold a single background ' +
        'layer; this element carries ' + layers.length +
        ' captured layers with their size, position and repeat ' +
        'values, which cannot be entered as one native setting. ' +
        'Padding, radius and background colour stay native.');
    }
    if (pattern) {
      return gap('Background pattern',
        'The native gradient controls hold a smooth two-stop ' +
        'gradient and cannot tile this pattern (repeating, conic ' +
        'or hard-stop radial shape with its captured ' +
        'background-size); only the pattern declarations are ' +
        'Custom CSS, padding and radius stay native (v4 9.5).');
    }
    if (bgImg.indexOf('gradient') !== -1) {
      if (gradientControl && !blend && !clipOrOrigin) {
        return { mode: 'native', native_kind: 'gradient',
          declarations: declarations, layers: layers,
          controls: controls };
      }
      return gap(key === 'form' ? 'Gradient submit button'
          : key === 'button' ? 'Gradient button background'
          : 'Gradient background',
        blend || clipOrOrigin
          ? 'The captured gradient carries a blend mode or clip/' +
            'origin value the native gradient controls cannot ' +
            'represent, so the exact declarations stay a gap.'
          : 'This pack record carries no verified gradient ' +
            'background controls for this element, so the exact ' +
            'gradient stays a gap.');
    }
    if (/^url\(/i.test(trim(bgImg))) {
      if (imageControl && !blend && !clipOrOrigin) {
        return { mode: 'native', native_kind: 'image',
          declarations: declarations, layers: layers,
          controls: controls };
      }
      return gap('Background image layer',
        blend || clipOrOrigin
          ? 'The captured background image carries a blend mode ' +
            'or clip/origin value with no verified native ' +
            'control, so the exact declarations stay a gap.'
          : 'No verified native background image control exists ' +
            'for this element in the pack record, so the exact ' +
            'captured layer stays a gap.');
    }
    return gap('Background layer',
      'This captured background value shape (for example ' +
      'image-set or cross-fade) has no verified native control ' +
      'that can represent it exactly.');
  }
  function maskPlan(comp, key, entry, pack) {
    var sets = planSets(key, entry, pack);
    var image = capturedValue(comp, 'mask-image');
    var webkitImage = capturedValue(comp, '-webkit-mask-image');
    var value = image || webkitImage;
    if (!value || value === 'none') return { mode: 'none' };
    var longhands = ['mask-size', 'mask-position', 'mask-repeat',
      'mask-mode', 'mask-composite', 'mask-clip', 'mask-origin',
      'mask-type', '-webkit-mask-size', '-webkit-mask-position',
      '-webkit-mask-repeat'];
    var defaults = {
      'mask-size': /^auto$/i, 'mask-position': /^(0% 0%|center)$/i,
      'mask-repeat': /^repeat$/i, 'mask-mode': /^match-source$/i,
      'mask-composite': /^add$/i, 'mask-clip': /^border-box$/i,
      'mask-origin': /^border-box$/i, 'mask-type': /^luminance$/i
    };
    var extras = [];
    longhands.forEach(function (prop) {
      var v = capturedValue(comp, prop);
      var base = prop.replace(/^-webkit-/, '');
      if (v && !(defaults[base] && defaults[base].test(trim(v)))) {
        extras.push({ property: prop, value: v });
      }
    });
    var declarations = [{ property: image ? 'mask-image'
      : '-webkit-mask-image', value: value }].concat(extras);
    var layers = cssTranslation
      ? cssTranslation.splitLayers(value) : splitTopLevel(value, ',');
    var complex = layers.length > 1 ||
      value.indexOf('gradient') !== -1 ||
      extras.some(function (d) {
        return /composite|mode|clip|origin|type/.test(d.property);
      });
    var maskControl = sets.advancedApplies &&
      sets.advSet._mask_image && sets.advSet._mask_switch
      ? { control_id: '_mask_image', source: 'advanced' } : null;
    if (!complex && /^url\(/i.test(trim(value)) && maskControl) {
      return { mode: 'native', declarations: declarations,
        controls: { image: maskControl,
          size: sets.advSet._mask_size
            ? { control_id: '_mask_size', source: 'advanced' }
            : null,
          position: sets.advSet._mask_position
            ? { control_id: '_mask_position', source: 'advanced' }
            : null,
          repeat: sets.advSet._mask_repeat
            ? { control_id: '_mask_repeat', source: 'advanced' }
            : null } };
    }
    return { mode: 'gap', name: 'Mask layer',
      reason: complex
        ? 'The native Advanced mask controls hold a single image ' +
          'mask with size, position and repeat; this captured ' +
          'mask (multiple layers, a gradient mask, or ' +
          'composite/mode/clip values) cannot be entered there ' +
          'exactly.'
        : 'No verified native mask control applies to this ' +
          'element in the pack record, so the exact captured ' +
          'mask stays a gap.',
      declarations: declarations,
      fidelity: { label: 'exact', alternative: null,
        reason: 'the captured mask declarations are emitted ' +
          'exactly, scoped with the selector keyword' } };
  }
  function blendPlan(comp, key, entry, pack) {
    var sets = planSets(key, entry, pack);
    var value = capturedValue(comp, 'mix-blend-mode');
    if (!value || value === 'normal') return { mode: 'none' };
    var controlId = sets.set.blend_mode ? 'blend_mode'
      : sets.set.image_blend_mode ? 'image_blend_mode' : null;
    if (controlId) {
      return { mode: 'native', value: value,
        control: { control_id: controlId, source: 'widget' } };
    }
    return { mode: 'gap', name: 'Blend mode',
      reason: 'No verified native blend mode control exists for ' +
        'this element in the pack record; the captured ' +
        'mix-blend-mode stays a gap and its result depends on ' +
        'what is painted beneath the element.',
      declarations: [{ property: 'mix-blend-mode', value: value }],
      fidelity: { label: 'exact with stacking dependence',
        alternative: 'bake the blended colour into a native ' +
          'background or text colour and accept the difference ' +
          'over other backdrops',
        reason: 'the declaration is exact, but the rendered ' +
          'result depends on the backdrop stacking context' } };
  }
  function textStrokePlan(comp, key, entry, pack) {
    var sets = planSets(key, entry, pack);
    var shorthand = capturedValue(comp, '-webkit-text-stroke') ||
      capturedValue(comp, 'text-stroke');
    var width = capturedValue(comp, '-webkit-text-stroke-width') ||
      capturedValue(comp, 'text-stroke-width');
    var color = capturedValue(comp, '-webkit-text-stroke-color') ||
      capturedValue(comp, 'text-stroke-color');
    if (!shorthand && !width && !color) return { mode: 'none' };
    if (shorthand && /^(0|0px|none)/i.test(trim(shorthand)) &&
        !width) {
      return { mode: 'none' };
    }
    var declarations = [];
    if (shorthand) {
      declarations.push({ property: '-webkit-text-stroke',
        value: shorthand });
    }
    if (width) {
      declarations.push({ property: '-webkit-text-stroke-width',
        value: width });
    }
    if (color) {
      declarations.push({ property: '-webkit-text-stroke-color',
        value: color });
    }
    var strokeId = Object.keys(sets.set).filter(function (id) {
      return /text_stroke_text_stroke$/.test(id);
    })[0];
    if (strokeId) {
      return { mode: 'native', declarations: declarations,
        value: shorthand || ((width || '') + ' ' + (color || '')),
        control: { control_id: strokeId, source: 'widget' } };
    }
    return { mode: 'gap', name: 'Text stroke',
      reason: 'No verified native text stroke control exists ' +
        'for this element in the pack record; the captured ' +
        'stroke stays a gap.',
      declarations: declarations,
      fidelity: { label: 'high, vendor-prefixed property',
        alternative: 'use a native text shadow outline ' +
          'approximation, or move the text to a Heading widget ' +
          'where the pack carries text stroke controls',
        reason: '-webkit-text-stroke is supported in current ' +
          'browsers but is not a standard property everywhere' } };
  }
  function borderImagePlan(comp, key, entry, pack) {
    var sets = planSets(key, entry, pack);
    var shorthand = capturedValue(comp, 'border-image');
    var longhands = ['border-image-source', 'border-image-slice',
      'border-image-width', 'border-image-outset',
      'border-image-repeat'];
    var declarations = [];
    if (shorthand && shorthand !== 'none') {
      declarations.push({ property: 'border-image',
        value: shorthand });
    }
    longhands.forEach(function (prop) {
      var v = capturedValue(comp, prop);
      if (v && v !== 'none') {
        declarations.push({ property: prop, value: v });
      }
    });
    if (!declarations.length) return { mode: 'none' };
    var controlId = Object.keys(sets.set).concat(
      Object.keys(sets.advSet)).filter(function (id) {
        return /border_image/.test(id);
      })[0];
    if (controlId) {
      return { mode: 'native', declarations: declarations,
        control: { control_id: controlId,
          source: sets.set[controlId] ? 'widget' : 'advanced' } };
    }
    return { mode: 'gap', name: 'Border image',
      reason: 'No native border-image control exists in this ' +
        'element, container or shared Advanced pack record; ' +
        'the captured border image stays a gap and the plain ' +
        'border width, style and colour stay native.',
      declarations: declarations,
      fidelity: { label: 'exact', alternative:
        'approximate with a native solid or dashed border and ' +
        'accept the missing image frame',
        reason: 'the captured declarations are emitted exactly' } };
  }
  function transformPlan(comp, key, entry, pack) {
    var sets = planSets(key, entry, pack);
    var authored = authoredValue(comp, 'transform');
    var value = authored || (comp.styles || {}).transform || '';
    if (!value || value === 'none') return { mode: 'none' };
    var origin = authoredValue(comp, 'transform-origin');
    var originComplex = origin &&
      !/^(50% 50%|center|center center)$/i.test(trim(origin));
    var single = trim(value).match(
      /^(rotate|scale|scaleX|scaleY|translate|translateX|translateY|skew|skewX|skewY)\(([^)]+)\)$/);
    var controlFor = {
      rotate: ['_transform_rotateZ_effect'],
      scale: ['_transform_scale_effect'],
      scaleX: ['_transform_scaleX_effect'],
      scaleY: ['_transform_scaleY_effect'],
      translateX: ['_transform_translateX_effect'],
      translateY: ['_transform_translateY_effect'],
      skewX: ['_transform_skewX_effect'],
      skewY: ['_transform_skewY_effect']
    };
    if (authored && single && !originComplex &&
        sets.advancedApplies &&
        (controlFor[single[1]] || []).every(function (id) {
          return sets.advSet[id];
        }) && single[1] !== 'translate' && single[1] !== 'skew') {
      return { mode: 'native', value: value,
        assignments: [{ property: 'transform', value: value,
          label: 'Transform ' + single[1],
          control_id: controlFor[single[1]][0],
          source: 'advanced' }] };
    }
    if (authored && single && !originComplex &&
        sets.advancedApplies &&
        (single[1] === 'translate' || single[1] === 'skew')) {
      var parts = single[2].split(',').map(trim);
      var ids = single[1] === 'translate'
        ? ['_transform_translateX_effect',
           '_transform_translateY_effect']
        : ['_transform_skewX_effect', '_transform_skewY_effect'];
      if (ids.every(function (id) { return sets.advSet[id]; })) {
        return { mode: 'native', value: value,
          assignments: parts.map(function (part, i) {
            return { property: 'transform', value: part,
              label: 'Transform ' + single[1] +
                (i === 0 ? ' X' : ' Y'),
              control_id: ids[i], source: 'advanced' };
          }) };
      }
    }
    var declarations = [{ property: 'transform', value: value }];
    if (originComplex) {
      declarations.push({ property: 'transform-origin',
        value: origin });
    }
    return { mode: 'gap', name: 'Transform',
      reason: authored
        ? 'The captured transform cannot be entered into the ' +
          'decomposed native Transform controls exactly (matrix, ' +
          'multiple functions, a 3D function, or a non-centre ' +
          'transform origin), so the exact value stays a gap.'
        : 'The captured transform is a computed matrix/value; ' +
          'the native Transform controls are decomposed rotate, ' +
          'scale, translate and skew settings (Pro Advanced, ' +
          'unverified for the target) and the matrix cannot be ' +
          'entered into them directly without decomposing it ' +
          'by hand.',
      declarations: declarations,
      fidelity: { label: 'exact', alternative:
        'decompose the transform by hand into the native ' +
        'Transform controls and check the result visually',
        reason: 'the captured value is emitted exactly' } };
  }
  function positioningPlan(comp, key, entry, pack) {
    var sets = planSets(key, entry, pack);
    var s = comp.styles || {};
    var position = s.position || '';
    var offsets = ['top', 'right', 'bottom', 'left'].filter(
      function (p) { return has(s[p]) && s[p] !== 'auto'; });
    var zIndex = has(s['z-index']) && s['z-index'] !== 'auto'
      ? s['z-index'] : '';
    var stickySet = key === 'container' ? sets.set : sets.advSet;
    var positionControl = key === 'container'
      ? (sets.set.position
        ? { control_id: 'position', source: 'container' } : null)
      : (sets.advancedApplies && sets.advSet._position
        ? { control_id: '_position', source: 'advanced' } : null);
    var zControl = key === 'container'
      ? (sets.set.z_index
        ? { control_id: 'z_index', source: 'container' } : null)
      : (sets.advancedApplies && sets.advSet._z_index
        ? { control_id: '_z_index', source: 'advanced' } : null);
    var offsetX = key === 'container'
      ? (sets.set._offset_x ? '_offset_x' : null)
      : (sets.advancedApplies && sets.advSet._offset_x
        ? '_offset_x' : null);
    var offsetY = key === 'container'
      ? (sets.set._offset_y ? '_offset_y' : null)
      : (sets.advancedApplies && sets.advSet._offset_y
        ? '_offset_y' : null);
    var assignments = [];
    function assignZ() {
      if (zIndex && zControl) {
        assignments.push({ property: 'z-index', value: zIndex,
          label: 'Z-Index', control_id: zControl.control_id,
          source: zControl.source });
        return true;
      }
      return false;
    }
    var overlap = ' Overlap risk: positioned elements can cover ' +
      'neighbouring content and depend on the parent stacking ' +
      'context and overflow; check the result against the ' +
      'sections above and below.';
    if (position === 'sticky') {
      if (stickySet.sticky && (key === 'container' ||
          sets.advancedApplies)) {
        var edge = offsets.indexOf('bottom') !== -1 &&
          offsets.indexOf('top') === -1 ? 'bottom' : 'top';
        assignments.push({ property: 'sticky', value: edge,
          label: 'Sticky', control_id: 'sticky',
          source: key === 'container' ? 'container' : 'advanced',
          note: '(Pro Advanced control, unverified for the ' +
            'target until Pro is declared or detected)' });
        var offsetValue = s[edge];
        if (has(offsetValue) && offsetValue !== 'auto' &&
            offsetValue !== '0px' && stickySet.sticky_offset) {
          assignments.push({ property: 'sticky-offset',
            value: offsetValue, label: 'Sticky Offset',
            control_id: 'sticky_offset',
            source: key === 'container' ? 'container'
              : 'advanced' });
        }
        assignZ();
        return { mode: 'native', assignments: assignments,
          gap: null };
      }
      var zNativeSticky = assignZ();
      return { mode: 'gap', assignments: assignments,
        gap: { name: 'Sticky positioning',
          reason: 'No verified native sticky control applies ' +
            'to this element in the pack record, so the exact ' +
            'sticky position and offset stay a gap.' + overlap,
          declarations: [{ property: 'position',
            value: 'sticky' }].concat(offsets.map(function (p) {
              return { property: p, value: s[p] };
            })).concat(zIndex && !zNativeSticky
              ? [{ property: 'z-index', value: zIndex }] : []),
          fidelity: { label: 'exact with overlap risk',
            alternative: 'use the native Sticky control where ' +
              'the target provides it (Pro Advanced)',
            reason: 'the declarations are exact; sticking ' +
              'depends on the scrolling ancestor' } } };
    }
    if (position === 'fixed' || position === 'absolute') {
      var bothH = offsets.indexOf('left') !== -1 &&
        offsets.indexOf('right') !== -1;
      var bothV = offsets.indexOf('top') !== -1 &&
        offsets.indexOf('bottom') !== -1;
      if (positionControl && !bothH && !bothV &&
          (!offsets.length || (offsetX && offsetY))) {
        assignments.push({ property: 'position', value: position,
          label: 'Position',
          control_id: positionControl.control_id,
          source: positionControl.source });
        offsets.forEach(function (p) {
          assignments.push({ property: p, value: s[p],
            label: 'Offset ' + p,
            control_id: (p === 'left' || p === 'right')
              ? offsetX : offsetY,
            source: positionControl.source,
            note: '(set the offset orientation to ' + p + ')' });
        });
        assignZ();
        return { mode: 'native', assignments: assignments,
          gap: null };
      }
      var zNativeFixed = assignZ();
      return { mode: 'gap', assignments: assignments,
        gap: { name: position === 'fixed'
            ? 'Fixed positioning' : 'Absolute positioning',
          reason: (bothH || bothV
            ? 'The native offset controls hold one orientation ' +
              'per axis; this element is offset from both sides ' +
              'of an axis, which stretches it and cannot be ' +
              'entered there exactly.'
            : 'No verified native position and offset controls ' +
              'apply to this element in the pack record, so the ' +
              'exact position and offsets stay a gap.') + overlap,
          declarations: [{ property: 'position',
            value: position }].concat(offsets.map(function (p) {
              return { property: p, value: s[p] };
            })).concat(zIndex && !zNativeFixed
              ? [{ property: 'z-index', value: zIndex }] : []),
          fidelity: { label: 'exact with overlap risk',
            alternative: 'use the native Position and offset ' +
              'controls for the dominant edge and set an ' +
              'explicit width or height',
            reason: 'the declarations are exact; layering ' +
              'depends on the parent stacking context' } } };
    }
    assignZ();
    return { mode: position === 'relative' ? 'relative' : 'none',
      assignments: assignments, gap: null };
  }
  /* F5: unsupported effects. Keyframe bodies and GSAP choreography
   * are never generated; each becomes an unfillable gap record with
   * an expected-fidelity label and a practical alternative. AOS
   * keeps its Motion Effects approximation note in animationNotes. */
  function unsupportedEffectGaps(comp) {
    var gaps = [];
    var anim = (comp.hifi && comp.hifi.animation) || null;
    if (!anim) return gaps;
    if (anim['animation-name'] && anim['animation-name'] !== 'none') {
      gaps.push({
        name: 'Unsupported keyframe animation (' +
          anim['animation-name'] + ')',
        reason: 'The source runs keyframe animation "' +
          anim['animation-name'] + '"' +
          (anim['animation-duration']
            ? ' (' + anim['animation-duration'] + ')' : '') +
          '. Elementor Motion Effects cannot reproduce custom ' +
          'keyframes and the keyframe body was not captured, so ' +
          'no keyframe CSS is generated.',
        css: null, property: 'animation-name',
        value: anim['animation-name'], evidence: 'Measured',
        unsupported: true,
        fidelity: { label: 'not reproducible natively',
          alternative: 'approximate with a Motion Effects ' +
            'entrance animation, or hand-write the keyframes in ' +
            'Custom CSS after checking the source design',
          reason: 'custom keyframe timing and intermediate ' +
            'states have no native equivalent' },
        unfillable_reason: 'This effect is unfillable by ' +
          'translated CSS: PixelForge never generates keyframe ' +
          'CSS from a captured animation name. Use the named ' +
          'alternative instead.'
      });
    }
    if (anim.gsap_present_on_page) {
      gaps.push({
        name: 'Unsupported GSAP choreography',
        reason: 'GSAP is loaded on the source page. Any GSAP ' +
          'driven choreography on this element cannot be cloned ' +
          'with native settings; only its resting styles are ' +
          'rebuilt.',
        css: null, property: 'gsap-choreography',
        value: 'GSAP present on page', evidence: 'Measured',
        unsupported: true,
        fidelity: { label: 'not reproducible natively',
          alternative: 'approximate the resting state plus a ' +
            'Motion Effects entrance, or rebuild the ' +
            'choreography by hand outside PixelForge',
          reason: 'scroll-driven timelines and easing curves ' +
            'have no native equivalent' },
        unfillable_reason: 'This effect is unfillable by ' +
          'translated CSS: no GSAP choreography is generated. ' +
          'Use the named alternative instead.'
      });
    }
    return gaps;
  }

  function styleLines(comp, key, entry, advSet, pack) {
    var lines = [];
    var advancedLines = [];
    var covered = [];
    var assignments = [];
    var s = comp.styles || {};
    var set = controlSet(entry);
    pack = pack || { advanced_shared: { controls:
      Object.keys(advSet || {}).map(function (id) {
        return advSet[id];
      }) } };
    function skipValue(prop, value) {
      if (!has(value)) return true;
      if ((prop === 'color' || prop === 'background-color') &&
          isTransparent(value)) return true;
      if ((prop === 'padding' || prop === 'margin') &&
          isZeroBox(value)) return true;
      if (prop === 'letter-spacing' && value === 'normal') return true;
      if (prop === 'word-spacing' && value === 'normal') return true;
      if (prop === 'text-transform' && value === 'none') return true;
      if (prop === 'text-decoration-line' && value === 'none') {
        return true;
      }
      if (prop === 'font-style' && value === 'normal') return true;
      if (prop === 'object-fit' && value === 'fill') return true;
      if (prop === 'opacity' && value === '1') return true;
      if (prop === 'background-image' && value === 'none') return true;
      if (prop === 'box-shadow' && value === 'none') return true;
      if (prop === 'text-shadow' && value === 'none') return true;
      if (prop === 'border-radius' &&
          (value === '0px' || value.indexOf('/') !== -1)) return true;
      if (prop === 'position' && value === 'static') return true;
      if (prop === 'z-index' && value === 'auto') return true;
      if (prop === 'visibility' && value !== 'hidden') return true;
      if (prop === 'gap' && (value === 'normal' || value === '0px')) {
        return true;
      }
      return false;
    }
    function assign(prop, value, label, route, note) {
      if (!route || covered.indexOf(prop) !== -1) return false;
      var line = label + ' (' + route.control_id + '): ' + value +
        (note ? ' ' + note : '');
      if (route.source === 'advanced') advancedLines.push(line);
      else lines.push(line);
      covered.push(prop);
      assignments.push({ property: prop, value: value,
        control_id: route.control_id, source: route.source,
        evidence: 'Measured',
        selector_flavour: route.selector_flavour,
        target_dependence: route.target_dependence || null });
      return true;
    }
    var labels = {
      color: 'Text Color', 'background-color': 'Background Color',
      'background-image': 'Background Image',
      'text-align': 'Alignment', 'text-shadow': 'Text Shadow',
      opacity: 'Opacity', gap: 'Gap', padding: 'Padding',
      margin: 'Margin', border: 'Border',
      'border-radius': 'Border Radius', 'box-shadow': 'Box Shadow',
      width: 'Width', height: 'Height', position: 'Position',
      'z-index': 'Z-Index', visibility: 'Visibility',
      filter: 'CSS Filter', transition: 'Transition Duration',
      'object-fit': 'Object Fit',
      'object-position': 'Object Position'
    };
    /* Gradient text is a gap, never a native background assignment:
     * assigning the gradient to Advanced background would paint the
     * box, not the letters, and duplicate the gap CSS. */
    var bgImg = authoredValue(comp, 'background-image') ||
      s['background-image'] || '';
    var gradientText = (key === 'heading' ||
      key === 'text-editor') && bgImg.indexOf('gradient') !== -1 &&
      (isTransparent(s.color) ||
        /transparent/i.test(capturedValue(comp,
          '-webkit-text-fill-color')));
    var multiShadow = has(s['box-shadow']) &&
      s['box-shadow'] !== 'none' &&
      splitTopLevel(s['box-shadow'], ',').length > 1;
    var multiTextShadow = has(s['text-shadow']) &&
      s['text-shadow'] !== 'none' &&
      splitTopLevel(s['text-shadow'], ',').length > 1;

    (PROP_MAPS[key] || []).forEach(function (row) {
      var prop = row[0], label = row[2];
      var value = s[prop];
      if (skipValue(prop, value)) return;
      if (prop === 'text-shadow' && multiTextShadow) return;
      if (prop === 'font-size' &&
          String(authoredValue(comp, 'font-size'))
            .indexOf('clamp(') !== -1) {
        /* Native slider still gets the computed size; the clamp()
         * gap carries the exact authored expression with a
         * documented duplicate reason (G5). */
        assign(prop, value, label,
          nativeRouteFor(prop, key, entry, pack),
          '(computed size; exact clamp() expression is in the ' +
          'Custom CSS gap below)');
        return;
      }
      assign(prop, value, label,
        nativeRouteFor(prop, key, entry, pack));
    });
    /* Generic routes for properties the per-widget map does not
     * name (G1 expansion): typography groups, lone color control,
     * alignment, gap, opacity, single-function filter, transition
     * duration, border/radius/single shadow, background, spacing,
     * position, visibility, authored width/height. */
    Object.keys(TYPO_PROP_SUFFIX).forEach(function (prop) {
      if (skipValue(prop, s[prop])) return;
      assign(prop, s[prop],
        'Typography: ' + prop.replace(/-/g, ' '),
        nativeRouteFor(prop, key, entry, pack));
    });
    ['color', 'text-align', 'gap', 'opacity',
     'object-fit', 'object-position'].forEach(function (prop) {
      if (skipValue(prop, s[prop])) return;
      assign(prop, s[prop], labels[prop],
        nativeRouteFor(prop, key, entry, pack));
    });
    if (!multiTextShadow && !skipValue('text-shadow',
        s['text-shadow'])) {
      var tsRoute = null;
      var tsHit = Object.keys(set).filter(function (id) {
        return /text_shadow_text_shadow$/.test(id) ||
          /_shadow_text_shadow$/.test(id);
      })[0];
      if (tsHit) {
        tsRoute = { control_id: tsHit, source: 'widget',
          selector_flavour: selectorFlavourOf(entry),
          target_dependence: null };
      }
      assign('text-shadow', s['text-shadow'], labels['text-shadow'],
        tsRoute, '(enter the values in the Text Shadow group)');
    }
    var bw = s['border-top-width'];
    if (has(bw) && bw !== '0px') {
      assign('border',
        bw + ' ' + str(s['border-top-style'] || 'solid') + ' ' +
          str(s['border-top-color'] || ''),
        labels.border, nativeRouteFor('border', key, entry, pack));
    }
    if (!skipValue('border-radius', s['border-radius'])) {
      assign('border-radius', s['border-radius'],
        labels['border-radius'],
        nativeRouteFor('border-radius', key, entry, pack));
    }
    if (!multiShadow && !skipValue('box-shadow', s['box-shadow'])) {
      assign('box-shadow', s['box-shadow'], labels['box-shadow'],
        nativeRouteFor('box-shadow', key, entry, pack),
        '(enter the values in the Box Shadow group)');
    }
    if (!gradientText &&
        !skipValue('background-color', s['background-color'])) {
      assign('background-color', s['background-color'],
        labels['background-color'],
        nativeRouteFor('background-color', key, entry, pack));
    }
    /* Phase 4 F1: one background plan decides native versus gap.
     * A pattern, multi-layer, blend or clip/origin background is
     * gap CSS only; a single native-representable layer assigns
     * here with its size, position, repeat and attachment
     * controls, and gapCss emits nothing for it. */
    var bgPlan = backgroundPlan(comp, key, entry, pack);
    if (bgPlan.mode === 'native') {
      function bgRoute(control) {
        return control ? { control_id: control.control_id,
          source: control.source,
          selector_flavour: selectorFlavourOf(entry),
          target_dependence: null } : null;
      }
      if (bgPlan.native_kind === 'gradient') {
        assign('background-image', bgImg,
          'Background: Gradient (set Background Type to ' +
          'Gradient and enter the captured stops)',
          bgRoute(bgPlan.controls.gradient));
      } else {
        assign('background-image', bgImg,
          labels['background-image'],
          bgRoute(bgPlan.controls.image));
      }
      [['background-size', 'Background Size', 'size'],
       ['background-position', 'Background Position', 'position'],
       ['background-repeat', 'Background Repeat', 'repeat'],
       ['background-attachment', 'Background Attachment',
        'attachment']].forEach(function (row) {
        var decl = bgPlan.declarations.filter(function (d) {
          return d.property === row[0];
        })[0];
        if (decl && bgPlan.controls[row[2]]) {
          assign(row[0], decl.value, row[1],
            bgRoute(bgPlan.controls[row[2]]));
        }
      });
    }
    /* Single-function filter values map to the decomposed native
     * filter group where the pack carries it; compound filters
     * stay gaps. */
    var filterValue = authoredValue(comp, 'filter') || s.filter || '';
    var filterMatch = String(filterValue).trim()
      .match(/^(blur|brightness|contrast|saturate|hue-rotate)\(([^)]+)\)$/);
    if (filterMatch) {
      var filterId = 'css_filters_' +
        (filterMatch[1] === 'hue-rotate' ? 'hue' : filterMatch[1]);
      if (set[filterId]) {
        assign('filter', filterValue, labels.filter,
          { control_id: filterId, source: 'widget',
            selector_flavour: selectorFlavourOf(entry),
            target_dependence: null });
      }
    }
    var transDuration = s['transition-duration'];
    if (has(transDuration) && transDuration !== '0s') {
      assign('transition', transDuration, labels.transition,
        nativeRouteFor('transition', key, entry, pack));
    }
    if (!skipValue('margin', s.margin)) {
      assign('margin', s.margin, labels.margin,
        nativeRouteFor('margin', key, entry, pack));
    }
    if (!skipValue('padding', s.padding)) {
      assign('padding', s.padding, labels.padding,
        nativeRouteFor('padding', key, entry, pack));
    }
    /* Phase 4 F4: positioning plan (sticky/fixed/absolute native
     * controls first, genuine remainder as a gap in gapCss). */
    var posPlan = positioningPlan(comp, key, entry, pack);
    posPlan.assignments.forEach(function (a) {
      assign(a.property, a.value, a.label,
        { control_id: a.control_id, source: a.source,
          selector_flavour: selectorFlavourOf(entry),
          target_dependence: a.source === 'advanced' &&
            isProOnlyAdvancedControl(a.control_id)
            ? 'pro-advanced' : null },
        a.note || null);
    });
    /* Phase 4 F2/F3 native sides: single image mask, blend mode,
     * text stroke and authored single-function transform assign
     * to their verified controls; gapCss covers the rest. */
    var maskNative = maskPlan(comp, key, entry, pack);
    if (maskNative.mode === 'native') {
      maskNative.declarations.forEach(function (decl) {
        var slot = decl.property === 'mask-image' ||
            decl.property === '-webkit-mask-image' ? 'image'
          : decl.property.replace(/^-webkit-mask-|^mask-/, '');
        var control = maskNative.controls[slot];
        if (control) {
          assign(decl.property, decl.value,
            'Mask ' + slot, { control_id: control.control_id,
              source: control.source,
              selector_flavour: selectorFlavourOf(entry),
              target_dependence: null });
        }
      });
    }
    var blendNative = blendPlan(comp, key, entry, pack);
    if (blendNative.mode === 'native') {
      assign('mix-blend-mode', blendNative.value, 'Blend Mode',
        { control_id: blendNative.control.control_id,
          source: blendNative.control.source,
          selector_flavour: selectorFlavourOf(entry),
          target_dependence: null });
    }
    var strokeNative = textStrokePlan(comp, key, entry, pack);
    if (strokeNative.mode === 'native') {
      assign('-webkit-text-stroke', trim(strokeNative.value),
        'Text Stroke',
        { control_id: strokeNative.control.control_id,
          source: strokeNative.control.source,
          selector_flavour: selectorFlavourOf(entry),
          target_dependence: null },
        '(enter the captured stroke width and colour)');
    }
    var borderImageNative = borderImagePlan(comp, key, entry, pack);
    if (borderImageNative.mode === 'native') {
      assign('border-image',
        borderImageNative.declarations[0].value, 'Border Image',
        { control_id: borderImageNative.control.control_id,
          source: borderImageNative.control.source,
          selector_flavour: selectorFlavourOf(entry),
          target_dependence: null });
    }
    var transformNative = transformPlan(comp, key, entry, pack);
    if (transformNative.mode === 'native') {
      transformNative.assignments.forEach(function (a) {
        advancedLines.push(a.label + ' (' + a.control_id + '): ' +
          a.value + ' (authored single-function transform; Pro ' +
          'Advanced control, unverified for the target)');
        assignments.push({ property: 'transform',
          value: a.value, control_id: a.control_id,
          source: 'advanced', evidence: 'Source',
          selector_flavour: selectorFlavourOf(entry),
          target_dependence: 'pro-advanced' });
      });
      covered.push('transform');
    }
    if (!skipValue('visibility', s.visibility)) {
      assign('visibility', s.visibility, labels.visibility,
        nativeRouteFor('visibility', key, entry, pack),
        '(hide on desktop)');
    }
    var authoredWidth = authoredValue(comp, 'width');
    if (key === 'image' && comp.bbox && comp.bbox.width &&
        set.width) {
      assign('width', comp.bbox.width + 'px', labels.width,
        { control_id: 'width', source: 'widget',
          selector_flavour: selectorFlavourOf(entry),
          target_dependence: null });
    } else if (authoredWidth && authoredWidth !== 'auto') {
      assign('width', authoredWidth, labels.width,
        nativeRouteFor('width', key, entry, pack));
    }
    var authoredHeight = authoredValue(comp, 'height');
    if (authoredHeight && authoredHeight !== 'auto') {
      assign('height', authoredHeight, labels.height,
        nativeRouteFor('height', key, entry, pack));
    } else if (key === 'spacer' && comp.bbox && comp.bbox.height &&
        set.space) {
      assign('height', comp.bbox.height + 'px', 'Space',
        { control_id: 'space', source: 'widget',
          selector_flavour: selectorFlavourOf(entry),
          target_dependence: null });
    }
    return { lines: lines, advancedLines: advancedLines,
      covered: covered, assignments: assignments };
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
   *   value, evidence, confidence_level } with css null here;
   * Phase 4 Group G generates the scoped media CSS from the
   * record in translateGap (authored threshold first, baseline
   * device query labelled unverified otherwise).
   */
  function responsiveMapping(comp, key, entry, pack, advSet, target,
      options) {
    var lines = [];
    var gaps = [];
    var decisions = [];
    var inheritedSkips = 0;
    var inheritedSkipRecords = [];
    /* Phase 4 G2: a confirmed non-aligned authored threshold for
     * this component and property routes to scoped CSS at the
     * exact threshold, even where a native device control
     * exists, because the device value would apply at the wrong
     * widths. Bounded or inferred thresholds never match here. */
    var scopedMappings = (options &&
      options.responsive_mappings) || [];
    function scopedMappingFor(prop) {
      var normalized = String(prop).replace(/-/g, '_');
      return scopedMappings.filter(function (m) {
        return m.recommendation === 'scoped-css-media-query' &&
          m.component_id === comp.id &&
          String(m.property || '').replace(/-/g, '_') ===
            normalized &&
          m.threshold_evidence &&
          m.threshold_evidence.status === 'confirmed' &&
          typeof m.threshold_evidence.exact_value === 'number';
      })[0] || null;
    }
    function recordSkip(prop, mode, value) {
      inheritedSkips++;
      inheritedSkipRecords.push({ property: prop,
        device_mode: mode, value: value,
        outcome: 'inherited-equal-skip',
        reason: 'value equals the effective wider-device ' +
          'value; inheritance already applies it, so no line ' +
          'and no CSS block are emitted (Phase 4 G3)',
        evidence: 'Measured' });
    }
    var resp = comp.responsive || {};
    /* G3: device mode status. Baseline enablement comes from the
     * pack breakpoint model; a declared target state overrides the
     * label (never the baseline data). A baseline-disabled mode is
     * conditional, never instructed as confirmed; a target-declared
     * disabled mode emits no native setting at all. */
    function modeStatus(mode) {
      var declared = target && target.breakpoints &&
        target.breakpoints[mode];
      if (declared) {
        return declared.enabled ? 'target-declared'
          : 'target-declared-disabled';
      }
      /* S8/J3: generated-CSS media width suggesting this mode
       * is a suggestion, never proof of enablement. */
      var suggested = target &&
        (target.breakpoint_media_suggestions || []).some(
          function (q) {
            return (q.suggested_modes || []).indexOf(mode) !== -1;
          });
      if (suggested) return 'target-detected-suggested';
      var modes = (pack.breakpoints && pack.breakpoints.modes) || {};
      if (modes[mode]) {
        return modes[mode].is_enabled ? 'baseline-enabled'
          : 'baseline-disabled';
      }
      return 'baseline-disabled';
    }
    /* J3 gate per responsive decision: only declared modes are
     * instructed plainly; baseline/suggested modes carry the
     * flag plus the enable-or-confirm user task. PixelForge
     * never changes a target setting. */
    function modeGate(mode) {
      var status = modeStatus(mode);
      var label = DEVICE_LABEL[mode] || mode;
      if (status === 'target-declared') {
        return { mode_state: 'declared-enabled',
          source: target.breakpoints_source || 'user-declared',
          user_task: null,
          detail: label + ' declared enabled on the target' };
      }
      if (status === 'target-declared-disabled') {
        return { mode_state: 'declared-disabled',
          source: target.breakpoints_source || 'user-declared',
          user_task: 'Breakpoint "' + mode + '" is declared ' +
            'disabled on the target: either enable it yourself ' +
            'in the target Site Settings if you want these ' +
            'per-device values, or use the Phase 2 ' +
            'generated scoped CSS, which stays valid ' +
            'regardless of device enablement. ' +
            'PixelForge never changes target settings.',
          detail: label + ' declared disabled; no native ' +
            'per-device setting instructed' };
      }
      if (status === 'target-detected-suggested') {
        return { mode_state: 'detected-media-query-suggested',
          source: 'detected',
          user_task: 'Confirm breakpoint "' + mode + '" is ' +
            'enabled on the target (generated-CSS media ' +
            'width only suggests it) before setting per-device ' +
            'values; the generated scoped CSS stays valid ' +
            'regardless of device ' +
            'enablement.',
          detail: label + ' suggested by generated-CSS media ' +
            'width; enablement not proven' };
      }
      return { mode_state: status, source: 'baseline-pack',
        user_task: 'Confirm or enable breakpoint "' + mode +
          '" on the target yourself before setting these ' +
          'per-device values: the mode state above is ' +
          'baseline-only and unverified for the target. The ' +
          'generated scoped CSS stays valid regardless of ' +
          'device enablement. PixelForge ' +
          'never changes target settings.',
        detail: label + ' is ' + status + ' in the baseline ' +
          'model only, unverified for the target' };
    }
    function modeNote(mode) {
      var status = modeStatus(mode);
      if (status === 'baseline-disabled') {
        return ' (conditional: this device is disabled in the ' +
          'baseline model and unverified for the target; set it ' +
          'only if the device is enabled on the target. ' +
          'Enable-or-confirm is a user task; the generated ' +
          'scoped CSS stays valid regardless of device ' +
          'enablement)';
      }
      if (status === 'baseline-enabled') {
        return ' (baseline-enabled device, unverified for the ' +
          'target; confirm or enable it on the target first. ' +
          'The generated scoped CSS stays valid regardless ' +
          'of device enablement)';
      }
      if (status === 'target-detected-suggested') {
        return ' (conditional: generated-CSS media width ' +
          'suggests this device on the designated page, but ' +
          'enablement is not proven; confirm it on the ' +
          'target first)';
      }
      return ' (device declared enabled on the target)';
    }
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
          recordSkip(prop, mode, value);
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
        if (chosen && modeStatus(mode) ===
            'target-declared-disabled') {
          gaps.push({
            name: 'Responsive ' + box + ' on ' + label,
            reason: 'Measured ' + box + ' changes to ' + value +
              ' on ' + label + ' but that device is declared ' +
              'disabled on the target, so no native responsive ' +
              'setting is instructed for it; scoped Custom CSS is ' +
              'generated in this element block, or enable the ' +
              'device as a user task.',
            css: null, property: prop, device_mode: mode,
            value: value, base_value: base[prop],
            effective_wider_value: effective[prop],
            returns_to_base: returnsToBase,
            evidence: 'Measured',
            confidence_level: 'Medium',
            mode_status: modeStatus(mode)
          });
          decisions.push({ property: prop, device_mode: mode,
            control_id: chosen, outcome: 'gap',
            control_responsive_evidence: basis,
            mode_status: modeStatus(mode),
            baseline_status: 'unverified-for-target',
            value: value });
        } else if (chosen) {
          lines.push({
            bucket: 'advanced',
            text: (box === 'padding' ? 'Padding' : 'Margin') +
              ' [' + label + ', ' + chosen + suffix + ']: ' +
              value + (returnsToBase
                ? ' (returns to the desktop base value; set it ' +
                  'explicitly on this device or the wider ' +
                  'override keeps applying)'
                : '') + modeNote(mode)
          });
          decisions.push({ property: prop, device_mode: mode,
            control_id: chosen + suffix, outcome: 'native',
            control_responsive_evidence: basis,
            mode_status: modeStatus(mode),
            baseline_status: 'unverified-for-target',
            value: value });
        } else {
          gaps.push({
            name: 'Responsive ' + box + ' on ' + label,
            reason: 'Measured ' + box + ' changes to ' + value +
              ' on ' + label + ' but no pack-verified responsive ' +
              box + ' control exists for this element; scoped ' +
              'Custom CSS is generated in this element block. ' +
              'No control was invented.',
            css: null, property: prop, device_mode: mode,
            value: value, base_value: base[prop],
            effective_wider_value: effective[prop],
            returns_to_base: returnsToBase,
            evidence: 'Measured',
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
          recordSkip(prop, mode, value);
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
            decisions.push({ property: prop, device_mode: mode,
              control_id: hideId, outcome: 'native',
              control_responsive_evidence:
                verifiedResponsiveControl(hideSet, hideId, ''),
              mode_status: modeStatus(mode),
              baseline_status: 'unverified-for-target',
              value: value });
            effective[prop] = value;
            return;
          }
        }
        var candidates = RESPONSIVE_PROP_CANDIDATES[prop] || [];
        var chosen = null;
        var chosenBasis = null;
        candidates.forEach(function (id) {
          if (chosen) return;
          var inSet = set[id] ? set
            : (advSet[id] ? advSet
              : (containerSet[id] ? containerSet : null));
          if (!inSet) return;
          var b = verifiedResponsiveControl(inSet, id, suffix);
          if (b) { chosen = id; chosenBasis = b; }
        });
        var scoped = scopedMappingFor(prop);
        if (scoped) {
          gaps.push({
            name: 'Responsive ' + prop + ' on ' + label,
            reason: 'Measured ' + prop + ' changes to ' + value +
              ' at the confirmed authored threshold ' +
              scoped.threshold_evidence.exact_value + 'px (' +
              (scoped.threshold_evidence.direction ||
                'max-width') + ', Source), which matches no ' +
              'baseline Elementor device value; scoped Custom ' +
              'CSS at exactly that threshold is generated in ' +
              'this element block instead of a native device ' +
              'setting, which would apply at the wrong widths.',
            css: null, property: prop, device_mode: mode,
            value: value, base_value: base[prop],
            effective_wider_value: effective[prop],
            returns_to_base: returnsToBase,
            evidence: 'Measured', confidence_level: 'High',
            mode_status: modeStatus(mode),
            threshold_evidence: scoped.threshold_evidence,
            responsive_mapping_ref: scoped.id || null
          });
          decisions.push({ property: prop, device_mode: mode,
            control_id: chosen, outcome: 'gap',
            control_responsive_evidence: chosenBasis,
            mode_status: modeStatus(mode),
            baseline_status: 'unverified-for-target',
            value: value,
            threshold_evidence: scoped.threshold_evidence });
        } else if (chosen && modeStatus(mode) ===
            'target-declared-disabled') {
          gaps.push({
            name: 'Responsive ' + prop + ' on ' + label,
            reason: 'Measured ' + prop + ' changes to ' + value +
              ' on ' + label + ' but that device is declared ' +
              'disabled on the target, so no native responsive ' +
              'setting is instructed for it; scoped Custom CSS is ' +
              'generated in this element block, or enable the ' +
              'device as a user task. No control was ' +
              'invented and the HTML widget is never used.',
            css: null, property: prop, device_mode: mode,
            value: value, base_value: base[prop],
            effective_wider_value: effective[prop],
            returns_to_base: returnsToBase,
            evidence: 'Measured',
            confidence_level: 'Medium',
            mode_status: modeStatus(mode)
          });
          decisions.push({ property: prop, device_mode: mode,
            control_id: chosen, outcome: 'gap',
            control_responsive_evidence: chosenBasis,
            mode_status: modeStatus(mode),
            baseline_status: 'unverified-for-target',
            value: value });
        } else if (chosen) {
          lines.push({
            bucket: /^(padding|margin)/.test(prop)
              ? 'advanced' : 'style',
            text: (RESPONSIVE_PROP_LABEL[prop] || prop) +
              ' [' + label + ', ' + chosen + suffix + ']: ' +
              value + (returnsToBase
                ? ' (returns to the desktop base value; set it ' +
                  'explicitly on this device or the wider ' +
                  'override keeps applying)'
                : '') + modeNote(mode)
          });
          decisions.push({ property: prop, device_mode: mode,
            control_id: chosen + suffix, outcome: 'native',
            control_responsive_evidence: chosenBasis,
            mode_status: modeStatus(mode),
            baseline_status: 'unverified-for-target',
            value: value });
        } else {
          gaps.push({
            name: 'Responsive ' + prop + ' on ' + label,
            reason: 'Measured ' + prop + ' changes to ' + value +
              ' on ' + label + ' but no pack-verified responsive ' +
              'control for it exists on this element; scoped ' +
              'Custom CSS is generated in this element block. ' +
              'No control was invented and ' +
              'the HTML widget is never used.',
            css: null, property: prop, device_mode: mode,
            value: value, base_value: base[prop],
            effective_wider_value: effective[prop],
            returns_to_base: returnsToBase,
            evidence: 'Measured',
            confidence_level: 'Medium'
          });
        }
        effective[prop] = value;
      });
    });
    decisions.forEach(function (d) {
      d.gate = modeGate(d.device_mode);
    });
    gaps.forEach(function (g) {
      if (!g.mode_status) g.mode_status = modeStatus(g.device_mode);
      if (g.device_mode) g.gate = modeGate(g.device_mode);
      g.baseline_status = 'unverified-for-target';
      /* Bounded or inferred threshold evidence rides along so
       * generation records that it never became an exact media
       * query (owner decision D3). */
      if (!g.threshold_evidence && g.property) {
        var bounded = scopedMappings.filter(function (m) {
          return m.component_id === comp.id &&
            String(m.property || '').replace(/-/g, '_') ===
              String(g.property).replace(/-/g, '_') &&
            m.threshold_evidence &&
            (m.threshold_evidence.status === 'bounded' ||
              m.threshold_evidence.status === 'inferred');
        })[0];
        if (bounded) {
          g.threshold_evidence = bounded.threshold_evidence;
          g.responsive_mapping_ref = bounded.id || null;
        }
      }
    });
    return { lines: lines, gaps: gaps, decisions: decisions,
      inherited_skips: inheritedSkips,
      inherited_skip_records: inheritedSkipRecords };
  }

  function responsiveLines(comp, key, entry, pack, advSet) {
    return responsiveMapping(comp, key, entry, pack, advSet)
      .lines.map(function (l) { return l.text; });
  }

  /* G4: classified gap records. Existing gap CSS text is unchanged;
   * classification is attached beside it. Phase 4 generates and
   * validates CSS from these records. */
  var GAP_KIND_RULES = [
    [/unsupported (keyframe|gsap)/i, 'unsupported-effect'],
    [/background pattern/i, 'background-pattern'],
    [/multiple background layers|background (image )?layer/i,
      'multi-layer-background'],
    [/mask/i, 'mask-layer'],
    [/blend mode/i, 'blend-mode'],
    [/text stroke/i, 'text-stroke'],
    [/border image/i, 'border-image'],
    [/sticky|fixed positioning|absolute positioning/i,
      'positioning'],
    [/gradient text/i, 'gradient-text'],
    [/multiple .*shadow|shadow layers/i, 'multi-layer-shadow'],
    [/box shadow|text shadow/i, 'single-shadow'],
    [/elliptical/i, 'elliptical-radius'],
    [/backdrop/i, 'backdrop-filter'],
    [/clip-path/i, 'clip-path'],
    [/pseudo/i, 'pseudo-decoration'],
    [/clamp/i, 'clamp-typography'],
    [/hover|focus/i, 'hover-focus-state'],
    [/^responsive/i, 'responsive-property'],
    [/filter/i, 'css-filter'],
    [/^transform$/i, 'transform'],
    [/^opacity$/i, 'opacity'],
    [/gradient/i, 'gradient-background']
  ];
  function gapKind(gap) {
    for (var i = 0; i < GAP_KIND_RULES.length; i++) {
      if (GAP_KIND_RULES[i][0].test(gap.name || '')) {
        return GAP_KIND_RULES[i][1];
      }
    }
    return 'other';
  }
  function gapProperties(gap) {
    var props = [];
    if (gap.property) {
      props.push(String(gap.property).replace(/_/g, '-'));
    }
    if (cssTranslation && gap.css) {
      /* Phase 4 E4: properties of the final translated CSS,
       * media-wrapped rules included, from the real parser. */
      cssTranslation.parseCss(gap.css).rules.forEach(function (rule) {
        rule.declarations.forEach(function (decl) {
          if (decl.property && props.indexOf(decl.property) === -1) {
            props.push(decl.property);
          }
        });
      });
      return props;
    }
    String(gap.css || '').split(';').forEach(function (segment) {
      var decl = segment.slice(segment.lastIndexOf('{') + 1);
      var m = decl.trim().match(/^(-?[a-z-]+)\s*:/);
      if (m && props.indexOf(m[1]) === -1) props.push(m[1]);
    });
    return props;
  }
  /* J2: native approximation named for every gap kind, so a
   * Custom-CSS-unavailable target still gets an honest route. */
  var GAP_NATIVE_APPROXIMATIONS = {
    'gradient-text': 'use the closest solid native text colour from the gradient stops',
    'multi-layer-shadow': 'use the single strongest shadow layer in the native Box Shadow control',
    'elliptical-radius': 'use the closest uniform native border radius',
    'backdrop-filter': 'use a solid or translucent native background colour instead of blur behind the element',
    'clip-path': 'approximate the shape with native border radius and image/container sizing',
    'pseudo-decoration': 'rebuild the decoration as a Divider, Icon or small container widget',
    'clamp-typography': 'set native font sizes per device mode instead of one fluid clamp() value',
    'hover-focus-state': 'use native hover controls where the widget has them and accept the resting state elsewhere',
    'responsive-property': 'use the generated scoped CSS, which stays valid regardless of device enablement, or enable the device as a user task',
    'gradient-background': 'use the closest solid native background colour or native gradient controls where verified',
    'background-pattern': 'use a native background colour or single gradient and accept the missing pattern, or upload a pattern image through the Media Library',
    'multi-layer-background': 'use the strongest single native background layer and accept the missing layers',
    'mask-layer': 'approximate with native border radius and container sizing, or pre-mask the image before upload',
    'blend-mode': 'bake the blended colour into native background or text colours',
    'text-stroke': 'use a native text shadow outline approximation, or a Heading widget with text stroke controls',
    'border-image': 'approximate with a native solid or dashed border',
    positioning: 'use the native Position, offset and Sticky controls for the dominant edge',
    'css-filter': 'enter the closest decomposed values in the native CSS Filters group where it exists',
    transform: 'decompose the transform by hand into the native Transform controls',
    opacity: 'bake the transparency into native background and text colours',
    'single-shadow': 'use the closest native shadow group on a container wrapper',
    'unsupported-effect': 'approximate with a Motion Effects entrance animation and accept the missing choreography',
    other: 'use the closest verified native settings and accept the remaining visual difference'
  };
  function customCssGateFor(kind, target) {
    target = target || {};
    var approximation = GAP_NATIVE_APPROXIMATIONS[kind] ||
      GAP_NATIVE_APPROXIMATIONS.other;
    if (target.custom_css === 'available') {
      return { state: 'available', outcome: 'proceed-declared',
        source: target.custom_css_source || 'user-declared',
        native_approximation: approximation,
        addon_alternative: null,
        detail: 'Custom CSS declared available by the user ' +
          '(not detected; Custom CSS has no detection path)' };
    }
    if (target.custom_css === 'unavailable' ||
        target.pro === 'absent') {
      return { state: 'unavailable',
        outcome: 'gap-unfillable-by-custom-css',
        source: target.custom_css === 'unavailable'
          ? (target.custom_css_source || 'user-declared')
          : 'inferred-from-pro-declared-absent',
        native_approximation: approximation,
        addon_alternative: 'a dedicated addon category that ' +
          'provides this styling control, decided by the ' +
          'owner and never assumed installed',
        detail: 'Custom CSS is not available on the target, ' +
          'so this gap is unfillable by Custom CSS there; ' +
          'the CSS text is reference only and must not be ' +
          'pasted into a control the target does not have' };
    }
    return { state: 'unknown',
      outcome: 'proceed-unverified-with-fallback',
      source: 'not-detected',
      native_approximation: approximation,
      addon_alternative: 'a dedicated addon category that ' +
        'provides this styling control, decided by the owner ' +
        'and never assumed installed',
      detail: 'Custom CSS availability is unverified for ' +
        'the target (Pro control, no detection path); if it ' +
        'is unavailable there, use the named native ' +
        'approximation' };
  }
  function classifyGap(gap, key, entry, pack, targets, target) {
    var kind = gapKind(gap);
    var props = gapProperties(gap);
    var primary = props[0] || kind;
    var value = gap.value || null;
    if (!value && gap.css) {
      var decl = gap.css.match(/([a-z-]+):\s*([^;]+);/);
      value = decl ? decl[2] : null;
    }
    /* L1: classification values are recorded evidence; redact
     * text-bearing content and token-bearing URLs before the
     * value can reach a decision record or QA detail. */
    if (value && cssTranslation) {
      value = cssTranslation.redactValueForRecord(primary,
        value);
    }
    /* Limitation reference where a profile limitation actually
     * speaks to this gap; otherwise null and the native check
     * below is the record, never an invented limitation. */
    var limitationRef = null;
    var keywords = {
      'background-pattern': /pattern|background/i,
      'multi-layer-background': /background|layer/i,
      'mask-layer': /mask/i,
      'blend-mode': /blend/i,
      'text-stroke': /stroke|outline/i,
      'border-image': /border/i,
      positioning: /sticky|fixed|position/i,
      'unsupported-effect': /animation|keyframe|motion/i,
      'gradient-text': /gradient|flat color/i,
      'multi-layer-shadow': /shadow/i,
      'elliptical-radius': /radius/i,
      'backdrop-filter': /backdrop|blur/i,
      'clip-path': /clip|polygon|shape/i,
      'pseudo-decoration': /pseudo/i,
      'clamp-typography': /clamp|fluid/i,
      'hover-focus-state': /hover|focus/i,
      'gradient-background': /gradient/i
    }[kind];
    if (entry && keywords) {
      (entry.limitations || []).forEach(function (lim, i) {
        if (limitationRef) return;
        var text = typeof lim === 'string' ? lim : lim.text || '';
        if (keywords.test(text)) {
          limitationRef = { kind: 'limitation', widget: key,
            index: i, text: text };
        }
      });
    }
    var route = nativeRouteFor(primary, key, entry, pack);
    var duplicateReason = null;
    if (kind === 'clamp-typography') {
      duplicateReason = 'the native typography slider stores one ' +
        'size per breakpoint and cannot store the clamp() ' +
        'expression; gap CSS carries the exact authored value ' +
        'over the native computed size (documented, v4 9.2)';
    } else if (kind === 'hover-focus-state') {
      duplicateReason = 'state-specific values: the native ' +
        'assignment carries the resting state, this gap carries ' +
        'only the captured hover/focus difference';
    } else if (kind === 'responsive-property') {
      duplicateReason = 'device-specific value for ' +
        (gap.device_mode || 'a narrower device') + '; the native ' +
        'assignment carries the desktop base';
    } else if (kind === 'pseudo-decoration') {
      duplicateReason = 'pseudo-element layer properties belong ' +
        'to the ::before/::after decoration, not the element ' +
        'itself';
    } else if (kind === 'gradient-text') {
      duplicateReason = 'gradient fill for the letters; no native ' +
        'background assignment is made for this element';
    } else if (/relative position/i.test(gap.name || '')) {
      duplicateReason = 'the native Position control carries ' +
        'absolute and fixed only; the gap carries the relative ' +
        'offset the native control cannot represent (documented, ' +
        'v4 9.2)';
    } else if (/^transform$/i.test(gap.name || '')) {
      duplicateReason = 'native Transform controls are decomposed ' +
        'settings; the gap carries the captured transform value ' +
        'that cannot be entered into them directly (documented, ' +
        'v4 9.2)';
    } else if (/^overflow$/i.test(gap.name || '')) {
      duplicateReason = 'no verified native overflow control ' +
        'exists for this widget; the gap carries the captured ' +
        'overflow (documented, v4 9.2)';
    }
    return {
      kind: kind,
      property: primary,
      properties: props,
      value: value,
      evidence: gap.evidence || 'Measured',
      why_native_cannot: gap.reason || '',
      limitation_reference: limitationRef,
      native_check: {
        outcome: 'gap',
        detail: route
          ? 'native route exists for the plain property (' +
            route.control_id + ', ' + route.source + ') but ' +
            'cannot represent this captured value shape; see ' +
            'why_native_cannot'
          : 'no verified native control for "' + primary +
            '" in the ' + key + ' widget, container or shared ' +
            'Advanced record; native check isolated this gap',
        references: limitationRef ? [limitationRef] : []
      },
      decision_step: 5,
      css_scope: {
        selector_flavour: key === 'container' ? 'wrapper'
          : selectorFlavourOf(entry),
        target: targets ? (targets.main || targets.root ||
          'selector') : selectorTargetFor(
          key === 'container' ? 'wrapper'
            : selectorFlavourOf(entry)) || 'selector',
        scoped_with_selector: true
      },
      target_dependence: 'custom-css',
      custom_css_gate: customCssGateFor(kind, target),
      duplicate_reason: duplicateReason,
      fidelity: gap.fidelity || {
        label: 'exact',
        alternative: GAP_NATIVE_APPROXIMATIONS[kind] ||
          GAP_NATIVE_APPROXIMATIONS.other,
        reason: 'the captured declarations are emitted ' +
          'exactly, scoped with the selector keyword' }
    };
  }
  /* G5: duplicate CSS prevention. A property native-assigned and
   * also present in gap CSS needs a documented reason on the gap
   * classification; anything else is a failure for Group L QA. */
  var DUPLICATE_FAMILIES = {
    border: ['border', 'border-width', 'border-top-width',
      'border-right-width', 'border-bottom-width',
      'border-left-width', 'border-style', 'border-top-style',
      'border-color', 'border-top-color'],
    'background-image': ['background-image', 'background'],
    'background-color': ['background-color', 'background'],
    padding: ['padding', 'padding-top', 'padding-right',
      'padding-bottom', 'padding-left'],
    margin: ['margin', 'margin-top', 'margin-right',
      'margin-bottom', 'margin-left']
  };
  function duplicateCssCheck(assignments, gaps) {
    var duplicates = [];
    var documented = [];
    (gaps || []).forEach(function (gap) {
      var classification = gap.classification || {};
      gapProperties(gap).forEach(function (prop) {
        (assignments || []).forEach(function (a) {
          var family = DUPLICATE_FAMILIES[a.property] ||
            [a.property];
          if (family.indexOf(prop) === -1) return;
          var record = { property: prop,
            native_property: a.property,
            control_id: a.control_id, gap_name: gap.name,
            reason: classification.duplicate_reason || null };
          if (classification.duplicate_reason) {
            documented.push(record);
          } else {
            duplicates.push(record);
          }
        });
      });
    });
    return {
      status: duplicates.length ? 'fail' : 'pass',
      duplicates: duplicates, documented: documented,
      detail: duplicates.length
        ? duplicates.length + ' undocumented duplicate(s): a ' +
          'property is both native-assigned and in gap CSS ' +
          'without a documented reason (v4 9.2); recorded as a ' +
          'mapping QA failure for Group L'
        : 'no undocumented duplicates; ' + documented.length +
          ' documented overlap(s) carry their reason'
    };
  }

  /* ---------------------------------------------------------------- */
  /* Phase 4 Groups B/C/D/E: CSS translation records                   */
  /*                                                                   */
  /* Every classified gap becomes exactly one translation record:     */
  /* authored/computed pairing per property (C1-C4), sanitization     */
  /* verdicts from the css-translation core (D1-D5), selector         */
  /* validation against the widget record (E1-E3), placement fields   */
  /* (B1, Group H fields) and the Custom CSS gate from Phase 3. The   */
  /* gap CSS the prompt prints is the sanitized final CSS; a block    */
  /* emptied by filtering becomes an unfillable record, never an      */
  /* empty paste block. Responsive css:null gaps record honestly as   */
  /* no-css-yet until Group G generates their scoped CSS.             */
  /* ---------------------------------------------------------------- */
  function pseudoWhichOf(gap) {
    var m = String(gap.name || '').match(/::(before|after)/);
    return m ? m[1] : null;
  }
  function stateOfGap(gap) {
    if (/^hover/i.test(gap.name || '')) return 'hover';
    if (/^focus/i.test(gap.name || '')) return 'focus';
    return null;
  }
  function stripImportant(value) {
    return trim(String(value || '').replace(/!\s*important\s*$/i, ''));
  }
  function pairingForProperty(comp, gap, prop, chosenDecl) {
    var which = pseudoWhichOf(gap);
    var authored = which
      ? pseudoAuthoredValues(comp, which, prop)
      : authoredValues(comp, prop);
    if (which && !authored.length) {
      authored = authoredValues(comp, prop);
    }
    var computed = null;
    if (which && comp.pseudo && comp.pseudo[which] &&
        comp.pseudo[which].styles &&
        comp.pseudo[which].styles[prop] !== undefined) {
      computed = comp.pseudo[which].styles[prop];
    } else if (comp.styles && comp.styles[prop] !== undefined) {
      computed = comp.styles[prop];
    }
    var state = stateOfGap(gap);
    var stateValue = state && comp.hifi && comp.hifi[state] &&
      comp.hifi[state][prop] !== undefined
      ? comp.hifi[state][prop] : null;
    var chosen = chosenDecl ? chosenDecl.value
      : (gap.css ? null : (gap.value || null));
    var chosenImportant = chosenDecl ? !!chosenDecl.important : false;
    var conflicts = (comp.hifi && comp.hifi.conflicts) || [];
    var conflict = null;
    conflicts.forEach(function (c) {
      if (c.property === prop) conflict = c;
    });
    var basis;
    var evidence;
    var confidence = 'Medium';
    var conflictRecord = null;
    var justifiedImportant = false;
    var authoredMatch = authored.filter(function (a) {
      return stripImportant(a.value) === stripImportant(chosen);
    });
    if (conflict && !conflict.determinable) {
      confidence = 'Low';
      var why = chosen !== null &&
          stripImportant(chosen) === stripImportant(computed)
        ? 'the measured computed value is used in CSS because ' +
          'the authored winner cannot be determined from origin, ' +
          'importance, specificity and cascade order'
        : 'the cascade-order value is used in CSS because the ' +
          'authored winner cannot be determined from origin, ' +
          'importance, specificity and cascade order';
      conflictRecord = {
        determinable: false,
        values: conflict.declarations.map(function (d) {
          return { value: cssTranslation
              ? cssTranslation.redactValueForRecord(prop, d.value)
              : d.value,
            selector: d.selector,
            origin: d.origin, important: !!d.important,
            media_queries: d.media_queries || [],
            cascade_index: d.cascade_index === undefined
              ? null : d.cascade_index };
        }),
        chosen_value: chosen,
        why: why,
        evidence: 'Inferred'
      };
      basis = chosen !== null &&
          stripImportant(chosen) === stripImportant(computed)
        ? 'computed-measured-value'
        : 'indeterminable-conflict-cascade-order';
      evidence = basis === 'computed-measured-value'
        ? 'Measured' : 'Inferred';
    } else if (conflict && conflict.determinable &&
        conflict.winner_index !== null &&
        conflict.declarations[conflict.winner_index] &&
        stripImportant(
          conflict.declarations[conflict.winner_index].value) ===
          stripImportant(chosen)) {
      var winner = conflict.declarations[conflict.winner_index];
      basis = 'determinable-conflict-winner';
      evidence = 'Inferred';
      justifiedImportant = !!winner.important;
      conflictRecord = {
        determinable: true,
        values: conflict.declarations.map(function (d) {
          return { value: cssTranslation
              ? cssTranslation.redactValueForRecord(prop, d.value)
              : d.value,
            selector: d.selector,
            origin: d.origin, important: !!d.important,
            media_queries: d.media_queries || [],
            cascade_index: d.cascade_index === undefined
              ? null : d.cascade_index };
        }),
        chosen_value: chosen,
        why: 'the determinable conflict winner (origin, ' +
          'importance, specificity and cascade order) is used',
        evidence: 'Inferred'
      };
    } else if (chosen !== null && authoredMatch.length) {
      basis = /clamp\(|calc\(|var\(|vw|vh|%/.test(String(chosen))
        ? 'authored-exact-expression' : 'authored-declaration';
      evidence = 'Source';
      confidence = 'High';
    } else if (chosen !== null && stateValue !== null &&
        stripImportant(chosen) === stripImportant(stateValue)) {
      basis = 'captured-state-value';
      evidence = 'Measured';
    } else if (chosen !== null && computed !== null &&
        stripImportant(chosen) === stripImportant(computed)) {
      basis = 'computed-measured-value';
      evidence = 'Measured';
    } else if (chosen !== null) {
      basis = 'generated-translation-value';
      evidence = 'Inferred';
    } else {
      basis = 'not-detected';
      evidence = 'Not Detected';
      confidence = 'Low';
    }
    var mediaContexts = [];
    authored.forEach(function (a) {
      (a.media_queries || []).forEach(function (q) {
        if (mediaContexts.indexOf(q) === -1) mediaContexts.push(q);
      });
    });
    return {
      property: prop,
      authored: authored.map(function (a) {
        return { value: cssTranslation
            ? cssTranslation.redactValueForRecord(prop, a.value)
            : a.value,
          selector: a.selector,
          origin: a.origin, important: !!a.important,
          media_queries: a.media_queries || [],
          cascade_index: a.cascade_index,
          conditional_context: a.conditional_context || null,
          evidence: 'Source' };
      }),
      authored_evidence: authored.length ? 'Source' : 'Not Detected',
      computed: cssTranslation
        ? cssTranslation.redactValueForRecord(prop, computed)
        : computed,
      computed_evidence: computed !== null ? 'Measured'
        : 'Not Detected',
      state_value: cssTranslation
        ? cssTranslation.redactValueForRecord(prop, stateValue)
        : stateValue,
      chosen_value: cssTranslation
        ? cssTranslation.redactValueForRecord(prop, chosen)
        : chosen,
      chosen_important: chosenImportant,
      basis: basis,
      evidence: evidence,
      confidence: confidence,
      conflict: conflictRecord,
      justified_important: justifiedImportant,
      media_contexts: mediaContexts
    };
  }
  function pairingFor(comp, gap, declarations) {
    var props = [];
    (declarations || []).forEach(function (d) {
      if (d.property && props.indexOf(d.property) === -1) {
        props.push(d.property);
      }
    });
    if (!props.length && gap.property) {
      props.push(String(gap.property).replace(/_/g, '-'));
    }
    if (!props.length && gap.classification &&
        gap.classification.properties) {
      gap.classification.properties.forEach(function (p) {
        if (props.indexOf(p) === -1) props.push(p);
      });
    }
    return props.map(function (prop) {
      var decls = (declarations || []).filter(function (d) {
        return d.property === prop;
      });
      return pairingForProperty(comp, gap, prop,
        decls.length ? decls[decls.length - 1] : null);
    });
  }
  /* C4: a value authored only inside a media query must never be
   * emitted as an unconditional rule. Matching declarations move
   * into a generated @media wrapper carrying the captured query. */
  function mediaWrapDeclarations(comp, gap, parsed) {
    var rules = [];
    var wrapped = [];
    parsed.rules.forEach(function (rule) {
      if (rule.media) { rules.push(rule); return; }
      var plain = [];
      var byMedia = {};
      rule.declarations.forEach(function (decl) {
        var pairing = pairingForProperty(comp, gap, decl.property,
          decl);
        var matching = pairing.authored.filter(function (a) {
          return stripImportant(a.value) ===
            stripImportant(decl.value);
        });
        var unconditional = matching.some(function (a) {
          return !(a.media_queries || []).length;
        });
        var mediaOnly = matching.length && !unconditional &&
          matching.every(function (a) {
            return (a.media_queries || []).length;
          });
        if (mediaOnly) {
          var query = matching[0].media_queries.join(' and ');
          byMedia[query] = byMedia[query] || [];
          byMedia[query].push(decl);
          wrapped.push({ property: decl.property, media: query });
        } else {
          plain.push(decl);
        }
      });
      if (plain.length) {
        rules.push({ selector: rule.selector, media: null,
          declarations: plain });
      }
      Object.keys(byMedia).forEach(function (query) {
        rules.push({ selector: rule.selector, media: query,
          declarations: byMedia[query] });
      });
    });
    return { rules: rules, wrapped: wrapped };
  }
  function translateGap(comp, gap, index, context) {
    var classification = gap.classification || {};
    var kind = classification.kind || gapKind(gap);
    var decisionRef = 'dec-' + (comp.id || 'component');
    var id = 'css-' + (comp.id || 'component') + '-' +
      (index + 1) + '-' + kind;
    var flavour = classification.css_scope
      ? classification.css_scope.selector_flavour
      : context.flavour;
    var knownTargets = Object.keys(context.knowledge.css_targets || {})
      .map(function (slot) {
        var t = context.knowledge.css_targets[slot];
        var verification = t.verification;
        if (context.kind === 'container' && t.target === 'selector') {
          verification = { status: 'selector-keyword-only',
            evidence: 'Source',
            note: 'Container Custom CSS targets the selector ' +
              'keyword itself.' };
        }
        return { slot: slot, target: t.target,
          verification: verification };
      });
    var rawCss = gap.css || null;
    /* Phase 4 Group G: responsive property gap CSS generation.
     * Exact measured device value, wrapped per owner decision
     * D3: confirmed authored threshold first (Source), otherwise
     * the baseline device media query labelled unverified for
     * the target. Bounded or inferred thresholds never become
     * exact media queries. The generated block then passes the
     * same sanitizer and validation as every other block. */
    var responsiveGeneration = null;
    var generationFailure = null;
    if (!rawCss && gap.device_mode && gap.property &&
        gap.value !== undefined && gap.value !== null &&
        cssTranslation) {
      var thresholdEvidence = gap.threshold_evidence ||
        (gap.recommendation &&
          gap.recommendation.threshold_evidence
          ? Object.assign({}, gap.recommendation
              .threshold_evidence,
              { recommendation: gap.recommendation
                  .recommendation })
          : null);
      var media = cssTranslation.mediaQueryForThreshold(
        thresholdEvidence);
      var boundedThreshold = thresholdEvidence &&
        (thresholdEvidence.status === 'bounded' ||
          thresholdEvidence.status === 'inferred');
      if (!media) {
        var modes = (context.pack && context.pack.breakpoints &&
          context.pack.breakpoints.modes) || {};
        media = cssTranslation.mediaQueryForDeviceMode(
          gap.device_mode, modes,
          context.target && context.target.breakpoints);
      }
      if (media) {
        var cssProp = String(gap.property).replace(/_/g, '-');
        var textProps = { 'font-size': 1, 'line-height': 1,
          'letter-spacing': 1, 'text-align': 1, color: 1 };
        var respTarget = textProps[cssProp] &&
            classification.css_scope &&
            classification.css_scope.target
          ? classification.css_scope.target
          : cssTranslation.flavourBase(flavour);
        rawCss = '@media ' + media.query + ' {\n  ' +
          respTarget + ' {\n    ' + cssProp + ': ' +
          gap.value + ';\n  }\n}';
        responsiveGeneration = {
          generated: true,
          media_query: media.query,
          basis: media.basis,
          label: media.label,
          evidence: media.evidence,
          device_mode: gap.device_mode,
          property: cssProp,
          value: gap.value,
          base_value: gap.base_value === undefined
            ? null : gap.base_value,
          returns_to_base: !!gap.returns_to_base,
          bounded_threshold_never_exact: !!boundedThreshold,
          responsive_mapping_ref:
            gap.responsive_mapping_ref || null
        };
        gap.css_generated = true;
      } else {
        generationFailure = boundedThreshold
          ? 'The authored threshold for this change is only ' +
            'bounded or inferred, so no exact media query is ' +
            'generated from it, and no baseline device value ' +
            'exists for this mode either; the gap is ' +
            'unfillable by translated CSS until an authored ' +
            'threshold is confirmed.'
          : 'No baseline device value exists for device mode "' +
            gap.device_mode + '" in the pack breakpoint model, ' +
            'so no media query is invented; the gap is ' +
            'unfillable by translated CSS.';
        responsiveGeneration = { generated: false,
          device_mode: gap.device_mode,
          property: String(gap.property).replace(/_/g, '-'),
          value: gap.value,
          bounded_threshold_never_exact: !!boundedThreshold,
          reason: generationFailure };
      }
    }
    /* Phase 4 H2 / owner decision D4: a PixelForge-suggested
     * class is required only where no inner target exists at
     * all and the gap needs a child element. Unverified inner
     * targets keep selector plus flag instead. */
    var classAssignment = { required: false,
      instruction: 'No class assignment is needed; the block ' +
        'uses the selector keyword and its known inner target.' };
    if (gap.needs_child && rawCss && cssTranslation) {
      var slotTarget = knownTargets.filter(function (kt) {
        return kt.slot === gap.needs_child.slot;
      })[0];
      var flavourBase = cssTranslation.flavourBase(flavour);
      var innerExists = slotTarget &&
        cssTranslation.selectorBase(slotTarget.target) !==
          flavourBase;
      if (!innerExists) {
        var className = ('pf-' + (comp.id || 'element') + '-' +
          gap.needs_child.role).toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '');
        var parsedForClass = cssTranslation.parseCss(rawCss);
        parsedForClass.rules.forEach(function (r) {
          var suffixMatch = r.selector.match(
            /(::(before|after)|:(hover|focus|active|focus-visible|focus-within))$/);
          r.selector = 'selector .' + className +
            (suffixMatch ? suffixMatch[0] : '');
        });
        rawCss = cssTranslation.formatRules(
          parsedForClass.rules);
        knownTargets.push({ slot: gap.needs_child.slot,
          target: 'selector .' + className,
          verification: { status: 'pixelforge-suggested-class',
            evidence: 'Inferred',
            note: 'PixelForge-suggested class, not copied ' +
              'from the source; assign it before pasting.' } });
        classAssignment = { required: true,
          class_name: className,
          role: gap.needs_child.role,
          reason: gap.needs_child.reason,
          assign_location: 'Advanced > CSS Classes on the ' +
            'child element that carries the ' +
            gap.needs_child.role.replace(/-/g, ' '),
          suggested_by: 'PixelForge',
          source_copied: false,
          instruction: 'First assign the class "' + className +
            '" in Advanced > CSS Classes on the child element ' +
            'that carries the ' +
            gap.needs_child.role.replace(/-/g, ' ') +
            ', then paste this block into the parent ' +
            'element Advanced > Custom CSS. The class is ' +
            'PixelForge-suggested, not source-copied.' };
      }
    }

    var sanitized = { css: null, rules: [], verdicts: [],
      counts: { input: 0, kept: 0, rewritten: 0, dropped: 0,
        labelled: 0 }, url_labels: [], emptied: !rawCss };
    var mediaWrapped = [];
    var justifiedImportant = [];
    if (rawCss && cssTranslation) {
      var parsed = cssTranslation.parseCss(rawCss);
      var preDecls = [];
      parsed.rules.forEach(function (rule) {
        rule.declarations.forEach(function (d) { preDecls.push(d); });
      });
      pairingFor(comp, gap, preDecls).forEach(function (p) {
        if (p.justified_important) {
          justifiedImportant.push(p.property);
        }
      });
      var wrappedResult = mediaWrapDeclarations(comp, gap, parsed);
      mediaWrapped = wrappedResult.wrapped;
      /* Pairing-justified importance is restored before filtering
       * so the sanitizer keeps exactly the justified declarations
       * and strips every other !important (D5). */
      wrappedResult.rules.forEach(function (rule) {
        rule.declarations.forEach(function (decl) {
          if (justifiedImportant.indexOf(decl.property) !== -1) {
            decl.important = true;
          }
        });
      });
      var rebuilt = cssTranslation.formatRules(wrappedResult.rules);
      /* At-rules and parse errors from the raw block must reach
       * the sanitizer so their drops are recorded, not lost in
       * the rebuild. */
      var prefix = parsed.at_rules.map(function (at) {
        return at.prelude + ';';
      }).join('\n');
      sanitized = cssTranslation.sanitizeCss(
        (prefix ? prefix + '\n' : '') + rebuilt, {
          justified_important: justifiedImportant,
          source_origin: context.source_origin || null
        });
      if (parsed.errors.length && !sanitized.errors.length) {
        parsed.errors.forEach(function (error) {
          sanitized.verdicts.push({ property: null, value: null,
            verdict: 'dropped',
            reasons: ['malformed CSS dropped: ' + error],
            labels: [], url_labels: [] });
          sanitized.counts.input++;
          sanitized.counts.dropped++;
        });
      }
    }
    var finalDecls = [];
    sanitized.rules.forEach(function (rule) {
      rule.declarations.forEach(function (d) { finalDecls.push(d); });
    });
    var pairing = pairingFor(comp, gap, finalDecls);
    var selectors = sanitized.rules.map(function (r) {
      return r.selector;
    });
    var selectorText = selectors[0] ||
      (classification.css_scope && classification.css_scope.target) ||
      'selector';
    var slot = null;
    knownTargets.forEach(function (t) {
      if (!slot && cssTranslation &&
          cssTranslation.selectorBase(selectorText) ===
            cssTranslation.selectorBase(t.target)) {
        slot = t.slot;
      }
    });
    var selectorValidation = cssTranslation
      ? cssTranslation.validateSelector(selectorText, {
          flavour: flavour, known_targets: knownTargets })
      : { status: 'unverified', problems: ['css-translation core ' +
          'not loaded'], verification_status: 'Not Detected',
          unverified: true, inner_classes: [] };
    var allSelectorValidations = selectors.map(function (s) {
      return cssTranslation.validateSelector(s, {
        flavour: flavour, known_targets: knownTargets });
    });
    var syntax = sanitized.css && cssTranslation
      ? cssTranslation.validateCssSyntax(sanitized.css)
      : null;
    var gate = classification.custom_css_gate ||
      customCssGateFor(kind, context.target);
    var status;
    var unfillableReason = null;
    if (!rawCss) {
      status = 'unfillable';
      unfillableReason = gap.unfillable_reason ||
        generationFailure ||
        'No CSS can be generated for this gap from the ' +
        'captured evidence, so it is unfillable by translated ' +
        'CSS; use the named native approximation or ' +
        'alternative instead of an empty paste block.';
    } else if (!sanitized.css) {
      status = 'unfillable';
      unfillableReason = 'Every declaration in this block was ' +
        'dropped by unsafe-rule filtering, so the gap is ' +
        'unfillable by translated CSS; use the named native ' +
        'approximation instead of an empty paste block.';
    } else if (gate.state === 'unavailable') {
      status = 'reference-only';
    } else {
      status = 'emitted';
    }
    var mediaQueries = [];
    sanitized.rules.forEach(function (r) {
      if (r.media && mediaQueries.indexOf(r.media) === -1) {
        mediaQueries.push(r.media);
      }
    });
    var responsiveBehaviour;
    if (responsiveGeneration && responsiveGeneration.generated) {
      responsiveBehaviour = 'media-scoped: applies only ' +
        'inside @media ' + responsiveGeneration.media_query +
        ' (' + responsiveGeneration.label + ')' +
        (responsiveGeneration.returns_to_base
          ? '; the value returns to the desktop base and is ' +
            'emitted explicitly so the wider override does ' +
            'not keep applying'
          : '');
    } else if (gap.media_query) {
      responsiveBehaviour = 'media-scoped: applies only ' +
        'inside @media ' + gap.media_query.query + ' (' +
        gap.media_query.label + ')';
    } else if (mediaQueries.length) {
      responsiveBehaviour = 'media-scoped: applies only ' +
        'inside ' + mediaQueries.map(function (q) {
          return '@media ' + q;
        }).join(', ') + ' (captured authored context, Source)';
    } else if (gap.device_mode) {
      responsiveBehaviour = 'device-mode conditional: ' +
        'measured on ' +
        (DEVICE_LABEL[gap.device_mode] || gap.device_mode) +
        ', but no scoped CSS could be generated (see the ' +
        'unfillable reason)';
    } else if (gap.state === 'hover') {
      responsiveBehaviour = 'applies at all widths on hover; ' +
        'hover is labelled for touch widths, where it may ' +
        'only apply on tap or not at all';
    } else {
      responsiveBehaviour = 'applies at all widths';
    }
    var sourceSelectors = [];
    pairing.forEach(function (p) {
      p.authored.forEach(function (a) {
        if (a.selector && sourceSelectors.indexOf(a.selector) === -1) {
          sourceSelectors.push(a.selector);
        }
      });
    });
    var hasConflict = pairing.some(function (p) {
      return p.conflict && !p.conflict.determinable;
    });
    var confidence = hasConflict || status === 'unfillable' ||
        selectorValidation.unverified ? 'Low'
      : pairing.length && pairing.every(function (p) {
          return p.confidence === 'High';
        }) && !sanitized.counts.dropped ? 'High' : 'Medium';
    /* Phase 4 H3: properties intentionally left to native
     * controls, reconciled with the Phase 3 assignments for
     * this element. A property also present in the gap CSS is
     * listed only where the overlap is documented. */
    var gapProps = pairing.map(function (p) { return p.property; });
    var leftToNative = [];
    var leftToNativeDetail = [];
    (context.assignments || []).forEach(function (a) {
      var prop = String(a.property)
        .replace(/ \((hover|focus)\)$/, '');
      if (gapProps.indexOf(prop) !== -1 &&
          !classification.duplicate_reason) return;
      if (leftToNative.indexOf(prop) === -1) {
        leftToNative.push(prop);
        leftToNativeDetail.push({ property: prop,
          control_id: a.control_id, source: a.source });
      }
    });
    var record = {
      id: id,
      decision_ref: decisionRef,
      component_ref: comp.id || null,
      section_ref: null,
      gap_name: gap.name,
      gap_kind: kind,
      limitation: gap.reason || '',
      limitation_reference: classification.limitation_reference ||
        null,
      properties: pairing.map(function (p) { return p.property; }),
      chosen_values: pairing.map(function (p) {
        return { property: p.property, value: p.chosen_value,
          evidence: p.evidence, basis: p.basis };
      }),
      pairing: pairing,
      source_context: {
        never_to_paste: true,
        note: 'Source selector and DOM context are evidence only; ' +
          'they do not exist in the Elementor target and must ' +
          'never be pasted.',
        source_selectors: sourceSelectors,
        owning_component: { component_id: comp.id || null,
          type: comp.type || null, tag: comp.tag || null,
          parent_id: comp.parent_id || null }
      },
      selector: {
        text: selectorText,
        selectors: selectors,
        slot: slot,
        flavour: flavour,
        verification_status: selectorValidation.verification_status,
        unverified: !!selectorValidation.unverified,
        inner_classes: selectorValidation.inner_classes || []
      },
      placement: {
        target_name: context.title,
        target_kind: context.kind,
        hierarchy_path: context.hierarchy_path || null,
        paste_location: 'Advanced > Custom CSS',
        class_assignment: classAssignment,
        uses_selector: true,
        selector_statement: 'The block uses the selector ' +
          'keyword, which Elementor replaces with this ' +
          'element wrapper; no source selector is pasted.',
        responsive_behaviour: responsiveBehaviour,
        left_to_native: leftToNative,
        left_to_native_detail: leftToNativeDetail
      },
      fidelity: classification.fidelity || gap.fidelity || {
        label: 'exact', alternative: null,
        reason: 'captured declarations emitted exactly' },
      responsive_generation: responsiveGeneration,
      responsive_behaviour: responsiveBehaviour,
      media_wrapped: mediaWrapped,
      css: sanitized.css,
      status: status,
      unfillable_reason: unfillableReason,
      sanitization: {
        verdicts: sanitized.verdicts,
        counts: sanitized.counts,
        url_labels: sanitized.url_labels,
        justified_important: justifiedImportant
      },
      validation: {
        selector: selectorValidation,
        selectors: allSelectorValidations,
        syntax: syntax,
        duplicate_overlap: []
      },
      custom_css_gate: gate,
      evidence: hasConflict ? 'Inferred'
        : pairing.some(function (p) { return p.evidence === 'Source'; })
          ? 'Source' : 'Measured',
      confidence: confidence
    };
    gap.css = sanitized.css;
    gap.translation_id = id;
    gap.translation_status = status;
    if (gap.classification) gap.classification.translation_id = id;
    return record;
  }


  /* ---------------------------------------------------------------- */
  /* Gap engine                                                        */
  /* ---------------------------------------------------------------- */
  function rule(selectorText, decls) {
    if (!decls.length) return '';
    return selectorText + ' {\n  ' + decls.join('\n  ') + '\n}';
  }
  /* Phase 4 E1: every generated selector is built by the single
   * construction function in css-translation.js from the flavour
   * base plus the known inner target, pseudo or state suffix.
   * Per-gap string concatenation of selectors is not used. */
  function targetSelector(flavour, target, suffix) {
    if (!cssTranslation) return target + (suffix || '');
    var options = { flavour: flavour, target: target };
    if (suffix && suffix.indexOf('::') === 0) {
      options.pseudo = suffix.slice(2);
    } else if (suffix && suffix.charAt(0) === ':') {
      options.state = suffix.slice(1);
    }
    return cssTranslation.buildSelector(options).selector;
  }
  function gapFlavour(key, entry) {
    return key === 'container' ? 'wrapper' : selectorFlavourOf(entry);
  }

  function gapCss(comp, key, entry, targets, pack) {
    var gaps = [];
    var s = comp.styles || {};
    var hifi = comp.hifi || {};
    function push(name, reason, css, extra) {
      if (!css) return;
      var gap = { name: name, reason: reason, css: css };
      Object.keys(extra || {}).forEach(function (k) {
        gap[k] = extra[k];
      });
      gaps.push(gap);
    }
    function declLines(declarations) {
      return declarations.map(function (d) {
        return d.property + ': ' + d.value + ';';
      });
    }
    var effectiveEntry = key === 'container'
      ? (pack && pack.container) || entry : entry;

    // Pseudo-element decorations: hifi matched rules win (authored values),
    // then the computed pseudo capture from the base pass.
    var pseudoSources = {};
    if (hifi.pseudo) {
      ['before', 'after'].forEach(function (which) {
        var decls = [];
        (hifi.pseudo[which] || []).forEach(function (r) {
          Object.keys(r.declarations || {}).forEach(function (p) {
            /* Phase 4 D4: authored pseudo declarations are copied
             * only into the sanitizer, importance included, never
             * verbatim into the emitted block. */
            decls.push(p + ': ' + r.declarations[p] +
              (r.important && r.important.indexOf(p) !== -1
                ? ' !important' : '') + ';');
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
        rule(targetSelector(gapFlavour(key, entry), targets.main,
          '::' + which), pseudoSources[which]));
    });

    var bgImg = authoredValue(comp, 'background-image') || s['background-image'] || '';
    var bgPlan = backgroundPlan(comp, key, entry, pack);

    if (bgPlan.mode === 'gradient-text') {
      push('Gradient text',
        'The widget colors text with one flat color; it cannot fill letters with a gradient.',
        rule(targetSelector(gapFlavour(key, entry), targets.main), [
          'background-image: ' + bgImg + ';',
          '-webkit-background-clip: text;',
          'background-clip: text;',
          '-webkit-text-fill-color: transparent;',
          'color: transparent;'
        ]), { fidelity: { label: 'high, vendor-prefixed ' +
            'property', alternative: 'use the closest solid ' +
            'native text colour from the gradient stops',
            reason: 'background-clip: text relies on the ' +
              '-webkit- prefixed form in current browsers' } });
    } else if (bgPlan.mode === 'gap') {
      /* F1: pattern, multi-layer, blend/clip and no-control
       * backgrounds. Only the pattern/layer declarations are
       * emitted; padding, radius and colour stay native. The
       * form submit gradient targets the button slot, and needs
       * a PixelForge class only where no inner target exists
       * at all (owner decision D4, Group H2). */
      var bgTarget = key === 'form' &&
          /submit/i.test(bgPlan.name)
        ? (targets.button || targets.root) : targets.main;
      var bgExtra = { fidelity: bgPlan.fidelity };
      if (key === 'form' && /submit/i.test(bgPlan.name) &&
          !targets.button) {
        bgExtra.needs_child = { role: 'submit-button',
          slot: 'button',
          reason: 'the gradient must paint the submit button, ' +
            'and the pack record carries no inner target for it' };
      }
      if (key === 'button' && bgPlan.name ===
          'Gradient button background') {
        bgPlan.reason += ' (The baseline pack does carry ' +
          'gradient controls; then style matching assigns the ' +
          'gradient natively and no gap is made.)';
      }
      if (key === 'form' && bgPlan.name ===
          'Gradient submit button') {
        bgPlan.reason = 'The Form widget submit button ' +
          'background is a flat color; it has no gradient ' +
          'control.';
      }
      push(bgPlan.name, bgPlan.reason,
        rule(targetSelector(gapFlavour(key, entry), bgTarget),
          declLines(bgPlan.declarations)), bgExtra);
    }
    /* F1/F2/F3 plan gaps: mask, blend, text stroke, border
     * image. Native sides were assigned in styleLines. */
    [['mask', maskPlan(comp, key, entry, pack), targets.root],
     ['blend', blendPlan(comp, key, entry, pack), targets.root],
     ['stroke', textStrokePlan(comp, key, entry, pack),
      targets.main],
     ['border-image', borderImagePlan(comp, key, entry, pack),
      targets.root]].forEach(function (row) {
      var plan = row[1];
      if (plan.mode !== 'gap') return;
      var extra = { fidelity: plan.fidelity };
      if (key === 'image' && row[0] === 'mask' &&
          targets.main === targets.root) {
        extra.needs_child = { role: 'image', slot: 'main',
          reason: 'the mask must clip the image itself, and ' +
            'the pack record carries no inner target for it' };
      }
      push(plan.name, plan.reason,
        rule(targetSelector(gapFlavour(key, entry),
          key === 'image' && row[0] === 'mask'
            ? targets.main : row[2]),
          declLines(plan.declarations)), extra);
    });
    /* Overlay opacity with no native opacity control. */
    if (has(s.opacity) && s.opacity !== '1' &&
        !nativeRouteFor('opacity', key, effectiveEntry, pack)) {
      push('Opacity',
        'No verified native opacity control exists for this ' +
        'element in the pack record; the captured opacity ' +
        'stays a gap.',
        rule(targetSelector(gapFlavour(key, entry), targets.root),
          ['opacity: ' + s.opacity + ';']),
        { fidelity: { label: 'exact', alternative:
            'bake the transparency into native background and ' +
            'text colours', reason: 'the captured value is ' +
            'emitted exactly' } });
    }

    /* F3 shadows: multi-layer stays a gap with spread values
     * exact; a single layer (spread included) stays native
     * where the Box Shadow group exists, and becomes a gap
     * only where no native shadow route exists at all. */
    var shadow = s['box-shadow'] || '';
    if (shadow && shadow !== 'none' &&
        splitTopLevel(shadow, ',').length > 1) {
      push('Multiple box-shadow layers',
        'The native Box Shadow group holds a single shadow layer.',
        rule(targetSelector(gapFlavour(key, entry), targets.shadow || targets.main), ['box-shadow: ' + shadow + ';']),
        { fidelity: { label: 'exact', alternative: 'use the ' +
            'single strongest shadow layer in the native Box ' +
            'Shadow control', reason: 'every layer, spread ' +
            'included, is emitted exactly' } });
    } else if (shadow && shadow !== 'none' &&
        !nativeRouteFor('box-shadow', key, effectiveEntry, pack)) {
      push('Box shadow',
        'No verified native Box Shadow control applies to this ' +
        'element in the pack record; the captured single ' +
        'shadow, spread included, stays a gap.',
        rule(targetSelector(gapFlavour(key, entry),
          targets.shadow || targets.main),
          ['box-shadow: ' + shadow + ';']));
    }
    var tshadow = s['text-shadow'] || '';
    if (tshadow && tshadow !== 'none' &&
        splitTopLevel(tshadow, ',').length > 1 &&
        (key === 'heading' || key === 'text-editor' ||
          !nativeRouteFor('text-shadow', key, effectiveEntry,
            pack))) {
      push('Multiple text-shadow layers',
        'The native Text Shadow group holds a single shadow layer.',
        rule(targetSelector(gapFlavour(key, entry), targets.main), ['text-shadow: ' + tshadow + ';']));
    } else if (tshadow && tshadow !== 'none' &&
        splitTopLevel(tshadow, ',').length === 1 &&
        !nativeRouteFor('text-shadow', key, effectiveEntry, pack)) {
      push('Text shadow',
        'No verified native Text Shadow control applies to ' +
        'this element in the pack record; the captured shadow ' +
        'stays a gap.',
        rule(targetSelector(gapFlavour(key, entry), targets.main),
          ['text-shadow: ' + tshadow + ';']));
    }

    var radius = s['border-radius'] || '';
    if (radius && radius.indexOf('/') !== -1) {
      push('Elliptical border radius',
        'The radius control stores one value per corner; slash notation radii cannot be entered.',
        rule(targetSelector(gapFlavour(key, entry), targets.main), ['border-radius: ' + radius + ';']));
    } else if (radius && radius !== '0px' &&
        !nativeRouteFor('border-radius', key, effectiveEntry,
          pack)) {
      push('Border radius',
        'No verified native border radius control applies to ' +
        'this element in the pack record; the captured radius ' +
        'stays a gap.',
        rule(targetSelector(gapFlavour(key, entry), targets.main),
          ['border-radius: ' + radius + ';']));
    }
    var borderWidth = s['border-top-width'];
    if (has(borderWidth) && borderWidth !== '0px' &&
        !nativeRouteFor('border', key, effectiveEntry, pack) &&
        borderImagePlan(comp, key, entry, pack).mode !== 'gap') {
      push('Border',
        'No verified native border control applies to this ' +
        'element in the pack record; the captured border ' +
        'stays a gap.',
        rule(targetSelector(gapFlavour(key, entry), targets.root),
          ['border: ' + borderWidth + ' ' +
            str(s['border-top-style'] || 'solid') + ' ' +
            str(s['border-top-color'] || '') + ';']));
    }

    var bf = authoredValue(comp, 'backdrop-filter') || s['backdrop-filter'] || '';
    if (bf && bf !== 'none') {
      push('Backdrop filter',
        'No native control blurs what is behind the element.',
        rule(targetSelector(gapFlavour(key, entry), targets.root), ['backdrop-filter: ' + bf + ';', '-webkit-backdrop-filter: ' + bf + ';']));
    }

    // clamp() typography: only visible in authored (hifi) declarations.
    var authoredFont = authoredValue(comp, 'font-size');
    if (authoredFont && authoredFont.indexOf('clamp(') !== -1) {
      push('clamp() fluid font size',
        'The typography slider stores one size per breakpoint; it cannot store a clamp() expression. The exact authored value is kept here.',
        rule(targetSelector(gapFlavour(key, entry), targets.main), ['font-size: ' + authoredFont + ';']));
    }
    var authoredSpacing = authoredValue(comp, 'letter-spacing');
    if (authoredSpacing && authoredSpacing.indexOf('clamp(') !== -1) {
      push('clamp() letter spacing',
        'Letter spacing is a single slider value per breakpoint, not a clamp() expression.',
        rule(targetSelector(gapFlavour(key, entry), targets.main), ['letter-spacing: ' + authoredSpacing + ';']));
    }

    var clip = authoredValue(comp, 'clip-path') || s['clip-path'] || '';
    if (clip && clip !== 'none') {
      push('Clip-path shape',
        'Native controls cannot cut the element into a polygon or diagonal edge.',
        rule(targetSelector(gapFlavour(key, entry),
          key === 'image' ? targets.main : targets.root), ['clip-path: ' + clip + ';']));
    }
    /* F2 transform completeness: authored single-function
     * transforms assigned natively in styleLines; the rest is
     * the exact gap. */
    var tfPlan = transformPlan(comp, key, entry, pack);
    if (tfPlan.mode === 'gap') {
      push(tfPlan.name, tfPlan.reason,
        rule(targetSelector(gapFlavour(key, entry), targets.root),
          declLines(tfPlan.declarations)),
        { fidelity: tfPlan.fidelity });
    }
    /* F2 filter completeness: a single decomposed function with
     * a verified native control stays native; compound values
     * and functions with no native control are exact gaps. */
    var filterVal = authoredValue(comp, 'filter') || s.filter || '';
    var filterSingle = String(filterVal).trim().match(
      /^(blur|brightness|contrast|saturate|hue-rotate)\(([^)]+)\)$/);
    var filterNativeId = filterSingle ? 'css_filters_' +
      (filterSingle[1] === 'hue-rotate' ? 'hue' : filterSingle[1])
      : null;
    if (filterVal && filterVal !== 'none' &&
        !(filterNativeId && entry &&
          controlSet(entry)[filterNativeId])) {
      var filterFunctions = String(filterVal).match(
        /[a-z-]+\(/gi) || [];
      var compound = filterFunctions.length > 1;
      push(compound ? 'Compound CSS filter' : 'CSS filter',
        compound
          ? 'The native CSS Filters group holds decomposed ' +
            'blur, brightness, contrast, saturate and hue ' +
            'values; this compound filter value cannot be ' +
            'entered as one setting.'
          : 'No verified native CSS Filters control exists for ' +
            'this function on this element in the pack record; ' +
            'the exact captured filter stays a gap.',
        rule(targetSelector(gapFlavour(key, entry), targets.main),
          ['filter: ' + filterVal + ';']),
        { fidelity: { label: 'exact', alternative: 'enter ' +
            'the closest decomposed values in the native CSS ' +
            'Filters group where it exists',
            reason: 'the captured value is emitted exactly' } });
    }
    /* F4 sticky/fixed/absolute remainder from the positioning
     * plan; native sides were assigned in styleLines or
     * containerNativeLines. */
    var posPlan = positioningPlan(comp, key, entry, pack);
    if (posPlan.gap) {
      push(posPlan.gap.name, posPlan.gap.reason,
        rule(targetSelector(gapFlavour(key, entry), targets.root),
          declLines(posPlan.gap.declarations)),
        { fidelity: posPlan.gap.fidelity });
    }
    if (s.position === 'relative' &&
        (['top', 'right', 'bottom', 'left'].some(function (p) {
          return has(s[p]) && s[p] !== 'auto';
        }) || (has(s['z-index']) && s['z-index'] !== 'auto'))) {
      push('Relative position offset',
        'The native Position control offers absolute and fixed only in the baseline pack record; a relative offset cannot be entered there. Overlap risk: a relative offset can cover neighbouring content; check the sections around it.',
        rule(targetSelector(gapFlavour(key, entry), targets.root), ['position: relative;'].concat(
          ['top', 'right', 'bottom', 'left'].filter(function (p) {
            return has(s[p]) && s[p] !== 'auto';
          }).map(function (p) {
            return p + ': ' + s[p] + ';';
          }))),
        { fidelity: { label: 'exact with overlap risk',
            alternative: 'use native margin or padding spacing ' +
              'instead of an offset where the layout allows',
            reason: 'the offset is exact; layering depends on ' +
              'the parent stacking context' } });
    }
    var overflow = s.overflow || '';
    if (overflow && overflow !== 'visible' && key !== 'container') {
      push('Overflow',
        'No verified native overflow control exists for this widget in the pack record (the container carries one); the captured overflow stays a gap.',
        rule(targetSelector(gapFlavour(key, entry), targets.root), ['overflow: ' + overflow + ';']));
    }
    return gaps;
  }

  function stateGaps(comp, key, entry, targets, pack) {
    /* Hover/focus: per-property native state check (G1/G4). A
     * property with a verified hover/focus control in the pack
     * record is a native note naming the control; the rest become
     * classified state CSS. One hover control never covers all
     * hover properties by assumption. */
    var gaps = [];
    var notes = [];
    var assignments = [];
    var set = controlSet(entry);
    var hifi = comp.hifi || {};
    var anim = hifi.animation || {};
    var transitionDecls = [];
    if ((anim['transition-property'] &&
        anim['transition-property'] !== 'all') ||
        anim['transition-duration']) {
      var tp = anim['transition-property'] || 'all';
      var td = anim['transition-duration'] || '';
      var tt = anim['transition-timing-function'] || '';
      if (td && td !== '0s') {
        transitionDecls.push('transition: ' + tp + ' ' + td +
          (tt ? ' ' + tt : '') + ';');
      }
    }
    function stateControl(state, prop) {
      var stem = prop.replace(/-/g, '_');
      var candidates = [
        stem + '_' + state, state + '_' + stem,
        'button_' + stem + '_' + state,
        stem.replace(/^background_/, 'background_') + '_' + state
      ];
      if (prop === 'color') {
        candidates = candidates.concat([
          'hover_color', 'title_hover_color', 'text_hover_color',
          'button_hover_text_color', 'color_menu_item_hover',
          'tab_active_color']);
      }
      if (prop === 'background-color') {
        candidates = candidates.concat([
          'button_hover_background_color',
          'background_hover_color', 'hover_background_color',
          'title_background_hover']);
      }
      if (prop === 'border-color') {
        candidates = candidates.concat([
          'button_hover_border_color', 'border_hover_color',
          'hover_border_color']);
      }
      if (prop === 'opacity') {
        candidates = candidates.concat(['opacity_hover']);
      }
      if (prop === 'transform') {
        candidates = candidates.concat([
          '_transform_rotateZ_effect_hover',
          '_transform_scaleX_effect_hover']);
      }
      return firstExisting(set, candidates.filter(function (id) {
        return id.indexOf(state) !== -1 ||
          id.indexOf('active') !== -1;
      }));
    }
    ['hover', 'focus'].forEach(function (state) {
      var values = hifi[state];
      if (!values || !Object.keys(values).length) return;
      var nativeProps = [];
      var gapDecls = [];
      Object.keys(values).forEach(function (prop) {
        var controlId = stateControl(state, prop);
        if (controlId) {
          nativeProps.push(prop + ': ' + values[prop] +
            ' (' + controlId + ')');
          assignments.push({ property: prop + ' (' + state + ')',
            value: values[prop], control_id: controlId,
            source: 'widget', evidence: 'Measured',
            selector_flavour: selectorFlavourOf(entry),
            target_dependence: null });
        } else {
          gapDecls.push(prop + ': ' + values[prop] + ';');
        }
      });
      if (nativeProps.length) {
        notes.push(state.charAt(0).toUpperCase() + state.slice(1) +
          ' (captured, native): ' + nativeProps.join('; ') +
          '. Set these in the widget ' + state +
          ' state controls named.');
      }
      if (gapDecls.length) {
        var css = rule(targetSelector(gapFlavour(key, entry),
          targets.main, ':' + state), gapDecls);
        if (state === 'hover' && transitionDecls.length) {
          css = rule(targetSelector(gapFlavour(key, entry), targets.main), transitionDecls) + '\n' + css;
        }
        gaps.push({
          name: state.charAt(0).toUpperCase() + state.slice(1) +
            ' state styling',
          reason: 'No verified native ' + state + ' control ' +
            'exists in the pack record for these properties; ' +
            'the values were captured by forcing the :' + state +
            ' state on the source.' +
            (state === 'hover'
              ? ' Hover does not apply the same way on touch ' +
                'widths; the rule is labelled, not hidden, at ' +
                'narrow widths.'
              : ''),
          css: css, state: state,
          fidelity: { label: state === 'hover'
              ? 'exact, touch-width labelled' : 'exact',
            alternative: 'use native ' + state + ' controls ' +
              'where the widget has them and accept the ' +
              'resting state elsewhere',
            reason: 'captured state values are emitted exactly' }
        });
      }
    });
    /* Phase 4 G4: per-device state and pseudo differences, when
     * recorded on the component (responsive_state /
     * responsive_pseudo), carry their media context. The media
     * query is the baseline device query labelled unverified
     * for the target (owner decision D3); values equal to the
     * all-width state value emit nothing and the skip is
     * recorded. Nothing is generated when no per-device state
     * was recorded. */
    var inheritedSkipRecords = [];
    var modes = (pack && pack.breakpoints &&
      pack.breakpoints.modes) || {};
    function deviceMedia(mode) {
      return cssTranslation
        ? cssTranslation.mediaQueryForDeviceMode(mode, modes, null)
        : null;
    }
    var responsiveState = comp.responsive_state || {};
    Object.keys(responsiveState).forEach(function (mode) {
      var media = deviceMedia(mode);
      if (!media) return;
      ['hover', 'focus'].forEach(function (state) {
        var values = responsiveState[mode] &&
          responsiveState[mode][state];
        if (!values) return;
        var decls = [];
        Object.keys(values).forEach(function (prop) {
          var baseState = hifi[state] &&
            hifi[state][prop];
          if (String(values[prop]) === String(baseState)) {
            inheritedSkipRecords.push({ property: prop,
              device_mode: mode, state: state,
              value: values[prop],
              outcome: 'inherited-equal-skip',
              reason: 'per-device ' + state + ' value equals ' +
                'the all-width ' + state + ' value; nothing ' +
                'is emitted (Phase 4 G3/G4)',
              evidence: 'Measured' });
            return;
          }
          if (!stateControl(state, prop)) {
            decls.push(prop + ': ' + values[prop] + ';');
          }
        });
        if (!decls.length) return;
        gaps.push({
          name: state.charAt(0).toUpperCase() + state.slice(1) +
            ' state styling on ' +
            (DEVICE_LABEL[mode] || mode),
          reason: 'Per-device ' + state + ' values were ' +
            'recorded for ' + (DEVICE_LABEL[mode] || mode) +
            ' with no verified native ' + state + ' control ' +
            'for these properties; the rule carries its media ' +
            'context (' + media.label + ').' +
            (state === 'hover'
              ? ' Hover on touch widths is labelled: it may ' +
                'only apply on tap or not at all there.'
              : ''),
          css: '@media ' + media.query + ' {\n' +
            rule(targetSelector(gapFlavour(key, entry),
              targets.main, ':' + state), decls)
              .split('\n').map(function (line) {
                return '  ' + line;
              }).join('\n') + '\n}',
          state: state, device_mode: mode,
          media_query: media,
          fidelity: { label: 'exact, media-scoped',
            alternative: 'use native ' + state + ' controls ' +
              'per device where the widget has them',
            reason: 'recorded per-device values are emitted ' +
              'exactly inside the labelled media query' }
        });
      });
    });
    var responsivePseudo = comp.responsive_pseudo || {};
    Object.keys(responsivePseudo).forEach(function (mode) {
      var media = deviceMedia(mode);
      if (!media) return;
      ['before', 'after'].forEach(function (which) {
        var values = responsivePseudo[mode] &&
          responsivePseudo[mode][which];
        if (!values || !Object.keys(values).length) return;
        var decls = Object.keys(values).map(function (prop) {
          return prop + ': ' + values[prop] + ';';
        });
        gaps.push({
          name: 'Pseudo-element decoration (::' + which +
            ') on ' + (DEVICE_LABEL[mode] || mode),
          reason: 'Per-device ::' + which + ' decoration ' +
            'values were recorded for ' +
            (DEVICE_LABEL[mode] || mode) +
            '; the rule carries its media context (' +
            media.label + ').',
          css: '@media ' + media.query + ' {\n' +
            rule(targetSelector(gapFlavour(key, entry),
              targets.main, '::' + which), decls)
              .split('\n').map(function (line) {
                return '  ' + line;
              }).join('\n') + '\n}',
          device_mode: mode, media_query: media,
          fidelity: { label: 'exact, media-scoped',
            alternative: 'rebuild the decoration as a ' +
              'Divider, Icon or small container widget',
            reason: 'recorded per-device values are emitted ' +
              'exactly inside the labelled media query' }
        });
      });
    });
    return { gaps: gaps, notes: notes, assignments: assignments,
      inherited_skip_records: inheritedSkipRecords };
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
          '. Expected fidelity: approximate. AOS triggers on scroll position while Motion Effects triggers on viewport entry; alternative is the nearest Motion Effects entrance with a matching duration.');
      } else {
        notes.push('Entrance animation: the source uses AOS "' + anim.aos.animation + '", which has no close Motion Effects match. Expected fidelity: not reproducible natively. Alternative: approximate with the nearest Motion Effects entrance animation and flag the difference.');
      }
    }
    /* Phase 4 F5: keyframe and GSAP effects are unfillable gap
     * records with fidelity labels (unsupportedEffectGaps), not
     * notes, and no keyframe CSS is ever generated. */
    return notes;
  }

  /* ---------------------------------------------------------------- */
  /* Element mapping                                                   */
  /* ---------------------------------------------------------------- */
  function mapElement(comp, depth, pack, kb, planNotes, options) {
    var notes = [];
    var analysis = analyzeChoice(comp, pack, notes, options);
    var chosen = analysis.chosen;
    function finish(mapped) {
      /* G4/G5: classify every gap and run the duplicate check
       * before the decision record is built, so the decision
       * carries both. Gap CSS text is untouched. */
      var gapKey = mapped.kind === 'widget' ? mapped.widgetKey
        : 'container';
      var gapEntry = mapped.kind === 'widget' && pack.widgets
        ? pack.widgets[mapped.widgetKey]
        : pack.container || null;
      var gapTargets = cssTargetsFor(gapKey,
        mapped.kind === 'widget' ? gapEntry : null, kb, pack);
      mapped.property_assignments =
        mapped.property_assignments || [];
      mapped.responsive_decisions =
        mapped.responsive_decisions || [];
      mapped.gaps = mapped.gaps || [];
      unsupportedEffectGaps(comp).forEach(function (g) {
        if (!mapped.gaps.some(function (existing) {
          return existing.name === g.name;
        })) mapped.gaps.push(g);
      });
      mapped.unsupported_effects = mapped.gaps.filter(
        function (g) { return g.unsupported; }).map(
        function (g) {
          return { name: g.name, fidelity: g.fidelity,
            evidence: g.evidence || 'Measured' };
        });
      mapped.gaps.forEach(function (g) {
        if (!g.classification) {
          g.classification = classifyGap(g, gapKey, gapEntry,
            pack, gapTargets, analysis.target);
        }
      });
      /* Phase 4 B3/C/D/E: translate every classified gap into a
       * sanitized, validated record cross-referenced with the
       * decision. Gap CSS becomes the final sanitized CSS. */
      var translationContext = {
        flavour: gapKey === 'container' ? 'wrapper'
          : selectorFlavourOf(gapEntry),
        knowledge: knowledgeFor(gapKey, pack, kb),
        title: mapped.title || gapKey,
        kind: mapped.kind,
        assignments: mapped.property_assignments,
        target: analysis.target,
        pack: pack,
        source_origin: options && options.source_origin
          ? options.source_origin : null
      };
      mapped.css_translations = (mapped.gaps || []).map(
        function (g, i) {
          return translateGap(comp, g, i, translationContext);
        });
      /* E4: duplicate and overlap re-check over the final
       * translated CSS, responsive and state blocks included. */
      mapped.duplicate_css_check = duplicateCssCheck(
        mapped.property_assignments, mapped.gaps);
      mapped.css_translations.forEach(function (record) {
        record.validation.duplicate_overlap =
          mapped.duplicate_css_check.documented.concat(
            mapped.duplicate_css_check.duplicates).filter(
            function (d) { return d.gap_name === record.gap_name; });
      });
      if (!mapped.advanced_matching) {
        mapped.advanced_matching = advancedMatchingRecord(
          gapKey, gapEntry, mapped.property_assignments,
          analysis.target, pack);
      }
      mapped.decision = buildDecision(comp, mapped, analysis, pack,
        kb, options);
      mapped.mapping_ref = mapped.decision.id;
      mapped.confidence = mapped.decision.confidence;
      mapped.reason = mapped.decision.reason;
      return mapped;
    }
    if (chosen && chosen.addon_discussion) {
      var addonWidget = chosen.widget || 'form';
      var addonEntry = chosen.entry;
      var isFormAddon = addonWidget === 'form';
      return finish({
        knowledge_provenance:
          knowledgeFor(addonWidget, pack, kb).provenance,
        comp: comp, depth: depth, kind: 'addon-discussion',
        widgetKey: addonWidget + '-addon-discussion',
        pattern_name: isFormAddon ? 'contact-form'
          : addonWidget,
        title: (addonEntry.title || addonWidget) +
          ' (addon discussion: no verified native path)',
        menuHint: isFormAddon
          ? 'Dedicated form plugin category, or Elementor Pro Form if Pro is added'
          : 'Dedicated ' + addonWidget +
            ' addon category, or Elementor Pro if Pro is added',
        capability: addonEntry.capability || '',
        limitations: limitationTexts(addonEntry),
        native: { content: isFormAddon
            ? contentLines(comp, 'form', addonEntry) : [],
          style: [], advanced: [] },
        gaps: [],
        notes: notes.concat(isFormAddon ? [
          'Backend decision needed: decide where submissions go ' +
          '(site inbox email, a CRM, or a webhook). A cloned look ' +
          'does not move the backend.'] : [
          'Dependency decision needed: no verified native path ' +
          'for "' + addonWidget + '" on this target; a ' +
          'dedicated addon category or Elementor Pro is a ' +
          'user decision, never assumed installed.'])
      });
    }
    var patternCandidate = analysis.pattern_candidate;
    if (!chosen && (comp.type === 'card-group' ||
        (patternCandidate && patternCandidate.pattern === 'card-grid'))) {
      var patternOld = kb && kb.PATTERNS ? kb.PATTERNS['card-group'] : null;
      var patternProfile = pack.pattern_profiles &&
        pack.pattern_profiles['card-group'];
      return finish({
        knowledge_provenance: patternProfile ?
          ['pattern profile "card-group" (hand-written overlay, ' +
           'evidence ' + patternProfile.purpose_evidence + ')'] :
          ['hand-written pattern "card-group" (fallback)'],
        comp: comp, depth: depth, kind: 'pattern', widgetKey: 'card-group',
        pattern_name: 'card-grid',
        title: 'Card Group (container of cards)',
        menuHint: 'Layout > Container, then one inner container per card',
        capability: patternOld ? patternOld.structure : 'A container holding one inner container per card; each card carries its own background, border, radius, shadow and padding, with native widgets inside.',
        limitations: patternOld ? patternOld.limits.map(function (l) { return l.name + ': ' + l.description; }) : [],
        native: { content: ['Direction: row with Wrap on (or a Grid container) so the cards reflow per breakpoint.', 'Items Gap: set from the captured gap of the source row.'], style: [], advanced: [] },
        gaps: [], notes: notes
      });
    }
    if (!chosen) {
      // Container fallback (also the path for CONTAINER_TYPES).
      if (!CONTAINER_TYPES[comp.type] && !patternCandidate) {
        notes.push('No specific native widget matched the captured "' + comp.type +
          '" element, so it is rebuilt as a Flexbox Container with native widgets inside. ' +
          'Interactive or embedded behaviour of the source element is not cloned.');
      }
      var absence = analysis.absence || absenceRecordFor(comp, pack);
      var cTargets = cssTargetsFor('container', null, kb, pack);
      var containerProfile = pack.container && pack.container.profile;
      var cNative = containerNativeLines(comp, pack,
        analysis.target, options);
      var cResponsive = cNative.responsive_result;
      var cAssignments = cNative.assignments || [];
      delete cNative.assignments;
      delete cNative.responsive_result;
      var patternName = patternCandidate ? patternCandidate.pattern
        : comp.type === 'hero' ? 'hero-overlay'
        : comp.type === 'footer' ? 'footer-columns'
        : 'generic-content-stack';
      var catalogue = patternByName(patternName);
      var titledPatterns = ['pill-badge', 'button-group',
        'pricing-composition', 'footer-columns',
        'nested-menu-approximation', 'menu-link-list',
        'icon-text-rows', 'image-caption'];
      return finish({
        knowledge_provenance: containerProfile ?
          ['container profile (evidence ' +
           containerProfile.evidence_source.join(', ') + ')'] :
          ['hand-written container entry (fallback)'],
        absence_record: absence || undefined,
        comp: comp, depth: depth, kind: 'container', widgetKey: 'container',
        pattern_name: patternName,
        responsive_gaps: cResponsive.gaps,
        responsive_inherited_skips: cResponsive.inherited_skips,
        responsive_inherited_skip_records:
          cResponsive.inherited_skip_records || [],
        title: titledPatterns.indexOf(patternName) !== -1 && catalogue
          ? catalogue.title : 'Flexbox Container',
        menuHint: 'Layout > Container',
        capability: catalogue && patternName !== 'generic-content-stack'
          ? catalogue.structure
          : 'Controls the layout of its children (direction, justify content, align items, gap, wrap), its own width and min height, background, border, shadow, padding and margin. It holds no text or media content of its own; children carry the content.',
        limitations: catalogue && patternName !== 'generic-content-stack'
          ? catalogue.limits : containerLimitations(kb),
        native: cNative,
        property_assignments: cAssignments,
        responsive_decisions: cResponsive.decisions || [],
        gaps: gapCss(comp, 'container', null, cTargets, pack)
          .concat(cResponsive.gaps),
        notes: notes.concat(animationNotes(comp))
      });
    }

    var key = chosen.key;
    var entry = chosen.entry;
    var knowledge = knowledgeFor(key, pack, kb);
    var targets = cssTargetsFor(key, entry, kb, pack);
    var advSet = advancedSet(pack);
    var style = styleLines(comp, key, entry, advSet, pack);
    var native = {
      content: contentLines(comp, key, entry),
      style: style.lines,
      advanced: style.advancedLines || []
    };
    var responsiveResult = responsiveMapping(comp, key, entry,
      pack, advSet, analysis.target, options);
    responsiveResult.lines.forEach(function (l) {
      if (l.bucket === 'advanced') native.advanced.push(l.text);
      else native.style.push(l.text);
    });

    var gaps = gapCss(comp, key, entry, targets, pack);
    var states = stateGaps(comp, key, entry, targets, pack);
    gaps = gaps.concat(states.gaps).concat(responsiveResult.gaps);
    var allNotes = notes.concat(states.notes).concat(animationNotes(comp));
    if (chosen.mega_unverified) {
      allNotes.push('Mega menu: the baseline pack contains a ' +
        'mega-menu widget, but its availability on the target is ' +
        'unverified, so the documented nested menu approximation ' +
        'is planned. Verify native or addon mega-menu capability ' +
        'on the target before promising panel layouts.');
    }
    if (key === 'form') {
      allNotes.push('Backend decision needed: decide where submissions go (site inbox email, a CRM, or a webhook) and set it under Actions After Submit. A cloned look does not move the backend.');
      /* K2: the old limitation-text regex note is removed. The
       * conditional-logic recommendation fires only on captured
       * conditional evidence, as a justified catalogue record on
       * the decision (see buildDecision). */
      if (conditionalFormEvidence(comp)) {
        allNotes.push('Conditional field logic was captured on ' +
          'this form and the Pro Form widget cannot do it ' +
          'natively; see the justified addon recommendation ' +
          'on this element (dedicated form plugin category, ' +
          'brand names there are examples only).');
      }
    }

    /* D4: flag gaps that depend on unverified inner classes. */
    if (gaps.length) {
      var unverified = Object.keys(knowledge.css_targets).filter(
        function (slot) {
          var t = knowledge.css_targets[slot];
          return t.verification &&
            t.verification.status === 'hand-written-unverified' &&
            gaps.some(function (g) {
              return JSON.stringify(g).indexOf(t.target) !== -1;
            });
        });
      if (unverified.length) {
        var unverifiedTargets = [];
        unverified.forEach(function (slot) {
          var t = knowledge.css_targets[slot].target;
          if (unverifiedTargets.indexOf(t) === -1) {
            unverifiedTargets.push(t);
          }
        });
        allNotes.push('Unverified inner class: the Custom CSS gap ' +
          'above targets ' + unverifiedTargets.join(', ') +
          ', a hand-written-unverified class claim ' +
          '(not render-sample verified). Check it against the ' +
          'target site output before relying on the gap CSS.');
      }
    }
    return finish({
      knowledge_provenance: knowledge.provenance,
      knowledge_conflicts: knowledge.conflicts.length ?
        knowledge.conflicts : undefined,
      partial_coverage: !!chosen.partial,
      comp: comp, depth: depth, kind: 'widget', widgetKey: key,
      pattern_name: analysis.source_pattern,
      title: entry.title || key,
      menuHint: menuHint(key, entry, kb, pack),
      capability: entry.capability || '',
      limitations: limitationTexts(entry),
      native: native,
      property_assignments: (style.assignments || [])
        .concat(states.assignments || []),
      responsive_decisions: responsiveResult.decisions || [],
      gaps: gaps,
      responsive_gaps: responsiveResult.gaps,
      responsive_inherited_skips:
        responsiveResult.inherited_skips,
      responsive_inherited_skip_records:
        responsiveResult.inherited_skip_records || [],
      notes: allNotes
    });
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

  function containerNativeLines(comp, pack, target, options) {
    var s = (comp && comp.styles) || {};
    var content = [], style = [], advanced = [];
    var assignments = [];
    var cSet = {};
    ((pack.container && pack.container.controls) || []).forEach(function (c) { cSet[c.i] = c; });
    function hasCtl(id) { return !!cSet[id]; }
    function assign(bucket, prop, value, label, controlId) {
      if (!controlId || !hasCtl(controlId)) return;
      bucket.push(label + ' (' + controlId + '): ' + value);
      assignments.push({ property: prop, value: value,
        control_id: controlId, source: 'container',
        evidence: 'Measured', selector_flavour: 'wrapper',
        target_dependence: null });
    }
    if (has(s['flex-direction'])) assign(content, 'flex-direction', s['flex-direction'], 'Direction', 'flex_direction');
    if (has(s['justify-content'])) assign(content, 'justify-content', s['justify-content'], 'Justify Content', 'flex_justify_content');
    if (has(s['align-items'])) assign(content, 'align-items', s['align-items'], 'Align Items', 'flex_align_items');
    if (has(s.gap) && s.gap !== 'normal') assign(content, 'gap', s.gap, 'Items Gap', 'flex_gap');
    if (has(s['flex-wrap'])) assign(content, 'flex-wrap', s['flex-wrap'], 'Wrap', 'flex_wrap');
    if (comp && comp.bbox && comp.bbox.width) assign(content, 'width', 'about ' + comp.bbox.width + 'px at the capture viewport', 'Width', 'width');
    if (has(s['background-color']) && !isTransparent(s['background-color'])) {
      assign(style, 'background-color', s['background-color'], 'Background Color', 'background_color');
    }
    /* Phase 4 F1: the shared background plan decides native
     * versus gap for containers too. A radial-dot pattern emits
     * only its pattern declarations as a gap; padding and radius
     * below stay native instructions (v4 9.5). */
    var bgPlan = backgroundPlan(comp, 'container',
      pack.container || null, pack);
    if (bgPlan.mode === 'native') {
      var bgImg = bgPlan.declarations[0].value;
      if (bgPlan.native_kind === 'gradient') {
        style.push('Background: Gradient with the captured colors: ' + bgImg);
        assignments.push({ property: 'background-image',
          value: bgImg,
          control_id: bgPlan.controls.gradient.control_id,
          source: 'container', evidence: 'Measured',
          selector_flavour: 'wrapper',
          target_dependence: null });
      } else {
        var m = bgImg.match(/url\(["']?([^"')]+)["']?\)/);
        assign(style, 'background-image',
          (m ? m[1] : bgImg) + ' (upload to the Media Library; set Size, Position and Repeat from the captured values below when they differ from the defaults)',
          'Background Image',
          bgPlan.controls.image.control_id);
      }
      [['background-size', 'Background Size', 'size'],
       ['background-position', 'Background Position', 'position'],
       ['background-repeat', 'Background Repeat', 'repeat'],
       ['background-attachment', 'Background Attachment',
        'attachment']].forEach(function (row) {
        var decl = bgPlan.declarations.filter(function (d) {
          return d.property === row[0];
        })[0];
        if (decl && bgPlan.controls[row[2]]) {
          assign(style, row[0], decl.value, row[1],
            bgPlan.controls[row[2]].control_id);
        }
      });
    }
    var bw = s['border-top-width'];
    if (has(bw) && bw !== '0px') {
      assign(style, 'border', bw + ' ' + str(s['border-top-style'] || 'solid') + ' ' + str(s['border-top-color'] || ''), 'Border', 'border_width');
    }
    if (has(s['border-radius']) && s['border-radius'] !== '0px' && s['border-radius'].indexOf('/') === -1) {
      assign(style, 'border-radius', s['border-radius'], 'Border Radius', 'border_radius');
    }
    var shadow = s['box-shadow'];
    if (has(shadow) && shadow !== 'none' && splitTopLevel(shadow, ',').length === 1) {
      assign(style, 'box-shadow', shadow + ' (enter the values in the Box Shadow group)', 'Box Shadow', 'box_shadow_box_shadow');
    }
    if (has(s.padding) && !isZeroBox(s.padding)) assign(advanced, 'padding', s.padding, 'Padding', 'padding');
    if (has(s.margin) && !isZeroBox(s.margin)) assign(advanced, 'margin', s.margin, 'Margin', 'margin');
    if (has(s.overflow) && s.overflow !== 'visible') assign(content, 'overflow', s.overflow, 'Overflow', 'overflow');
    /* Phase 4 F4 positioning plan for containers. */
    positioningPlan(comp, 'container', pack.container || null, pack)
      .assignments.forEach(function (a) {
        assign(advanced, a.property, a.value, a.label,
          a.control_id);
      });
    if (s.visibility === 'hidden') assign(advanced, 'visibility', s.visibility + ' (hide on desktop)', 'Visibility', 'hide_desktop');
    var mapping = { lines: [], gaps: [], decisions: [],
      inherited_skips: 0 };
    if (comp && comp.responsive) {
      mapping = responsiveMapping(comp, 'container',
        pack.container || null, pack, advancedSet(pack), target,
        options);
      mapping.lines.forEach(function (l) {
        if (l.bucket === 'advanced') advanced.push(l.text);
        else content.push(l.text);
      });
    }
    if (comp && has(comp.text) && !(comp.children && comp.children.length)) {
      content.push('Text inside this container in the source: "' + shortText(comp.text, 120) + '" (place it in a Heading or Text Editor widget inside the container)');
    }
    return { content: content, style: style, advanced: advanced,
      assignments: assignments, responsive_result: mapping };
  }

  function mapSection(section, pack, kb, planNotes, options) {
    if (!section || !section.root) {
      return { section: section, container: null, elements: [] };
    }
    var rootMapped = mapElement(section.root, 0, pack, kb, planNotes, options);
    function pathSegment(mappedUnit) {
      var label = shortText(mappedUnit.comp &&
        mappedUnit.comp.text, 30);
      return (mappedUnit.title || mappedUnit.widgetKey) +
        (label && mappedUnit.kind === 'widget'
          ? ' "' + label + '"' : '');
    }
    rootMapped.hierarchy_path = pathSegment(rootMapped);
    var container = {
      title: rootMapped.title,
      hierarchy_path: rootMapped.hierarchy_path,
      comp: section.root,
      decision: rootMapped.decision,
      mapping_ref: rootMapped.mapping_ref,
      confidence: rootMapped.confidence,
      widgetKey: rootMapped.widgetKey,
      kind: rootMapped.kind,
      native: rootMapped.native,
      property_assignments: rootMapped.property_assignments || [],
      responsive_decisions: rootMapped.responsive_decisions || [],
      duplicate_css_check: rootMapped.duplicate_css_check,
      advanced_matching: rootMapped.advanced_matching,
      css_translations: rootMapped.css_translations || [],
      gaps: rootMapped.gaps,
      responsive_gaps: rootMapped.responsive_gaps || [],
      notes: rootMapped.notes
    };
    var elements = [];
    /* Phase 4 H1: hierarchy path per element from the mapped
     * structure (section label is prefixed in map(), header and
     * footer named as Theme Builder locations there). */
    function walkChildren(comp, depth, ancestors) {
      (comp.children || []).forEach(function (child) {
        var mappedChild = mapElement(child, depth, pack, kb,
          planNotes, options);
        mappedChild.hierarchy_path = ancestors.concat(
          [pathSegment(mappedChild)]).join(' > ');
        elements.push(mappedChild);
        walkChildren(child, depth + 1,
          ancestors.concat([pathSegment(mappedChild)]));
      });
    }
    walkChildren(section.root, 0, [pathSegment(rootMapped)]);
    return { section: section, container: container, elements: elements };
  }

  /* Phase 3 B4: the knowledge version this mapping run actually
   * used, as a real derived record replacing the Phase 1 placeholder
   * wherever the runtime knowledge is loaded. Baseline versions are
   * provenance from the pack dump environment, explicitly
   * unverified for the target; they are never the target versions.
   * Returns null when the loaded pack carries no identity (an old
   * or fabricated pack), leaving the placeholder honest. */
  function knowledgeVersionRecord(pack) {
    var id = pack && pack.identity;
    if (!id || !id.pack_version || !id.fingerprint) return null;
    var env = id.baseline_environment || {};
    return {
      status: 'recorded',
      kind: 'derived',
      evidence: 'Source',
      confidence: 'High',
      reason: 'Mapping used Knowledge Pack ' + id.pack_version +
        ' (baseline Elementor ' + (env.elementor || 'unknown') +
        ' / Elementor Pro ' + (env.elementor_pro || 'unknown') +
        ' from the pack dump environment). Baseline provenance is ' +
        'unverified for the target site; these are not the target ' +
        'versions.',
      value: id.pack_version,
      pack_version: id.pack_version,
      pack_schema_version: id.pack_schema_version || null,
      fingerprint: {
        algorithm: id.fingerprint.algorithm,
        value: id.fingerprint.value
      },
      baseline_elementor_version: env.elementor || null,
      baseline_elementor_pro_version: env.elementor_pro || null,
      baseline_status: 'unverified-for-target'
    };
  }

  function map(blueprint, pack, kb, options) {
    pack = pack || root.PF_PACK || {};
    kb = kb || root.PF_KNOWLEDGE || null;
    var knowledgeVersion = knowledgeVersionRecord(pack);
    if (knowledgeVersion && blueprint) {
      blueprint.elementor_knowledge_version = knowledgeVersion;
    }
    /* H3/H4: snapshot the target profile this run used into the
     * Blueprint (deep copy via targetEnvironmentRecord), unknown
     * fields labelled unverified. A later profile change cannot
     * silently change this Blueprint's meaning. */
    var targetSummary = normalizeTarget(options, pack);
    if (blueprint) {
      blueprint.elementor_environment = JSON.parse(
        JSON.stringify(targetSummary.record));
    }
    /* Phase 2 responsive mapping records are decision context.
     * Phase 4 Group G consumes the scoped-media-query
     * recommendations to generate CSS and flips css_generated
     * with the translation record reference where generation
     * actually happened; every other field stays untouched. */
    options = options || {};
    if (!options.responsive_mappings && blueprint &&
        blueprint.responsive_capture &&
        Array.isArray(blueprint.responsive_capture
          .elementor_mappings)) {
      options = Object.assign({}, options, {
        responsive_mappings: blueprint.responsive_capture
          .elementor_mappings });
    }
    var responsiveContext = null;
    var rc = blueprint && blueprint.responsive_capture;
    if (rc && Array.isArray(rc.elementor_mappings)) {
      responsiveContext = {
        source: 'blueprint.responsive_capture.elementor_mappings',
        mapping_count: rc.elementor_mappings.length,
        baseline_status: 'unverified-for-target',
        scoped_media_query_recommendations:
          rc.elementor_mappings.filter(function (m) {
            return m.recommendation ===
              'scoped-css-media-query';
          }).length,
        css_generated: rc.elementor_mappings.some(function (m) {
          return !!m.css_generated;
        }),
        detail: 'Phase 2 mapping records consumed as context; ' +
          'scoped-media-query recommendations generate scoped ' +
          'CSS in this mapping run (Phase 4 Group G) and flip ' +
          'css_generated with the translation record ' +
          'reference. Recommendations stay valid regardless ' +
          'of target device enablement (J3).'
      };
    }
    var planNotes = [];
    var page = (blueprint.pages && blueprint.pages[0]) || { sections: [] };
    var sections = (page.sections || []).map(function (s) { return mapSection(s, pack, kb, planNotes, options); });
    var header = blueprint.header ? mapSection(blueprint.header, pack, kb, planNotes, options) : null;
    var footer = blueprint.footer ? mapSection(blueprint.footer, pack, kb, planNotes, options) : null;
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
    /* F7: decision records stored in the Blueprint, replacing the
     * derived placeholder. Raw capture fields are never rewritten;
     * decisions reference components by id. */
    var decisions = [];
    function collectDecisions(mapped) {
      if (!mapped) return;
      if (mapped.container && mapped.container.decision) {
        decisions.push(mapped.container.decision);
      }
      mapped.elements.forEach(function (el) {
        if (el.decision) decisions.push(el.decision);
      });
    }
    collectDecisions(header);
    sections.forEach(collectDecisions);
    collectDecisions(footer);
    /* Phase 4 B3: translation records stored beside the decisions,
     * cross-referenced both ways (record.decision_ref and
     * decision.css_translation_ids). Section references and the
     * hierarchy path are stamped here, where the mapped structure
     * is known. Raw capture fields are never rewritten. */
    var translations = [];
    function collectTranslations(mapped, sectionRef, pathLabel) {
      if (!mapped) return;
      var units = [];
      if (mapped.container) units.push(mapped.container);
      (mapped.elements || []).forEach(function (el) {
        units.push(el);
      });
      units.forEach(function (unit) {
        (unit.css_translations || []).forEach(function (record) {
          record.section_ref = sectionRef;
          record.placement.hierarchy_path = pathLabel + ' > ' +
            (unit.hierarchy_path ||
              record.placement.target_name);
          translations.push(record);
        });
      });
    }
    collectTranslations(header, { kind: 'header' },
      'Theme Builder Header');
    sections.forEach(function (mapped, i) {
      var section = mapped.section || {};
      collectTranslations(mapped,
        { kind: 'section', section_id: section.id || null,
          section_type: section.type || null, index: i },
        section.suggested_name || section.type ||
          ('Section ' + (i + 1)));
    });
    collectTranslations(footer, { kind: 'footer' },
      'Theme Builder Footer');
    /* Phase 4 G2: scoped-media-query recommendations that
     * generated CSS at the confirmed threshold record it. A
     * threshold-only recommendation with no component property
     * value generates nothing by itself and says why; bounded
     * or inferred thresholds never generate an exact block. */
    if (rc && Array.isArray(rc.elementor_mappings)) {
      rc.elementor_mappings.forEach(function (m) {
        if (m.recommendation !== 'scoped-css-media-query') return;
        var record = translations.filter(function (r) {
          return r.responsive_generation &&
            r.responsive_generation.generated &&
            r.responsive_generation.basis ===
              'confirmed-authored-threshold' &&
            (r.responsive_generation.responsive_mapping_ref ===
              m.id ||
              (m.component_id &&
                r.component_ref === m.component_id &&
                r.responsive_generation.property ===
                  String(m.property || '')
                    .replace(/_/g, '-')));
        })[0];
        if (record && record.css) {
          m.css_generated = true;
          m.css_translation_id = record.id;
          m.css_generation_note = 'Scoped CSS generated at ' +
            'the confirmed authored threshold in translation ' +
            'record ' + record.id + ' (Phase 4 Group G).';
        } else if (!m.css_generated) {
          m.css_generated = false;
          m.css_generation_note = m.kind === 'threshold' ||
              !m.component_id || !m.property
            ? 'No CSS is generated from a threshold-only ' +
              'recommendation: it carries no component ' +
              'property value to emit. Change-level ' +
              'recommendations at this threshold carry the ' +
              'generated scoped CSS.'
            : 'No measured per-device value for this ' +
              'component property was recorded, so no scoped ' +
              'CSS value is invented.';
        }
      });
      if (responsiveContext) {
        responsiveContext.css_generated =
          rc.elementor_mappings.some(function (m) {
            return !!m.css_generated;
          });
        responsiveContext.css_generated_count =
          rc.elementor_mappings.filter(function (m) {
            return !!m.css_generated;
          }).length;
      }
    }
    var target = targetSummary;
    /* K3/K4: one-addon-pack consistency over the whole page and
     * the dependency summary (zero recommendations is a recorded
     * native-coverage-sufficient result, not silence). */
    var addonSummary = applyAddonPackConsistency(decisions);
    var mappingDecisions = {
      status: 'recorded',
      kind: 'derived',
      evidence: 'Inferred',
      confidence: decisions.some(function (d) {
        return d.confidence === 'Low' ||
          d.confidence === 'Not Detected';
      }) ? 'Low' : 'Medium',
      reason: 'Six-step Widget Capability Decision Matrix records ' +
        '(v4 8.4) from Knowledge Pack ' +
        (pack.identity ? pack.identity.pack_version
          : 'with no pack identity (fabricated/old pack)') +
        '; target availability ' + target.status +
        '. Raw capture evidence is unchanged; decisions reference ' +
        'components by id.',
      pack_version: pack.identity ? pack.identity.pack_version : null,
      target_status: target.status,
      target_environment: blueprint
        ? blueprint.elementor_environment : target.record,
      responsive_context: responsiveContext,
      atomic_warning: target.atomic_warning || null,
      target_conflicts: target.conflicts || [],
      addon_summary: addonSummary,
      duplicate_css_failures: decisions.filter(function (d) {
        return d.duplicate_css_check &&
          d.duplicate_css_check.status === 'fail';
      }).length,
      decision_count: decisions.length,
      decisions: decisions
    };
    if (blueprint) blueprint.mapping_decisions = mappingDecisions;
    var cssTranslations = {
      status: 'recorded',
      kind: 'derived',
      evidence: 'Inferred',
      confidence: translations.some(function (r) {
        return r.confidence === 'Low';
      }) ? 'Low' : 'Medium',
      reason: 'Phase 4 CSS translation records: one per ' +
        'classified gap, sanitized and selector-validated, ' +
        'cross-referenced with mapping decisions. CSS covers ' +
        'genuine native-control gaps only and is scoped with ' +
        'the selector keyword. Raw capture evidence is unchanged.',
      pack_version: pack.identity ? pack.identity.pack_version
        : null,
      translation_count: translations.length,
      summary: {
        emitted: translations.filter(function (r) {
          return r.status === 'emitted';
        }).length,
        reference_only: translations.filter(function (r) {
          return r.status === 'reference-only';
        }).length,
        unfillable: translations.filter(function (r) {
          return r.status === 'unfillable';
        }).length,
        no_css_yet: translations.filter(function (r) {
          return r.status === 'no-css-yet';
        }).length,
        sanitization_drops: translations.reduce(function (sum, r) {
          return sum + r.sanitization.counts.dropped;
        }, 0),
        unknown_origin_urls: translations.reduce(function (sum, r) {
          return sum + r.sanitization.url_labels.filter(
            function (u) {
              return u.origin_class === 'unknown-origin';
            }).length;
        }, 0),
        unverified_inner_targets: translations.filter(function (r) {
          return r.selector.unverified;
        }).length,
        media_scoped: translations.filter(function (r) {
          return r.css && r.css.indexOf('@media') !== -1;
        }).length,
        responsive_generated: translations.filter(function (r) {
          return r.responsive_generation &&
            r.responsive_generation.generated;
        }).length,
        unsupported_effects: translations.filter(function (r) {
          return r.gap_kind === 'unsupported-effect';
        }).length,
        class_assignments_required: translations.filter(
          function (r) {
            return r.placement.class_assignment &&
              r.placement.class_assignment.required;
          }).length
      },
      translations: translations
    };
    if (blueprint) blueprint.css_translations = cssTranslations;
    /* Phase 5 B3: blueprint.assets carries library records after
     * mapping, with the asset_library summary beside it. Raw
     * component media evidence is unchanged; references are
     * remapped to library ids and excluded tracking/hidden
     * references are marked, not left dangling. No asset file is
     * fetched. If the core is absent (a loader that predates
     * Phase 5), assets stay in flat discovery shape rather than
     * crashing the mapping run. */
    var assetLibraryResult = null;
    if (blueprint && assetLibrary &&
        assetLibrary.applyAssetLibrary) {
      /* Group F1: destination widget slugs are validated against
       * the pack whitelist at mapping time. */
      assetLibraryResult =
        assetLibrary.applyAssetLibrary(blueprint, {
          widget_whitelist: Object.keys(pack.widgets || {}),
          pack_version: pack.identity
            ? pack.identity.pack_version : null
        });
    }
    /* L1/L2: mapping QA at mapping time, merged into capture_qa
     * with failures mirrored; re-mapping refreshes it. */
    var mappingQa = blueprint
      ? applyMappingQa(blueprint, pack,
          { decisions: decisions, header: header,
            sections: sections, footer: footer })
      : null;
    mappingDecisions.mapping_qa_counts = mappingQa
      ? mappingQa.mapping_counts : null;
    mappingDecisions.css_qa_counts = mappingQa
      ? mappingQa.css_counts : null;
    mappingDecisions.asset_qa_counts = mappingQa
      ? mappingQa.asset_counts : null;
    return {
      blueprint: blueprint,
      knowledge_version: knowledgeVersion,
      target_environment: blueprint
        ? blueprint.elementor_environment : target.record,
      target: target,
      responsive_context: responsiveContext,
      mapping_decisions: mappingDecisions,
      css_translations: cssTranslations,
      asset_library: assetLibraryResult,
      translations: translations,
      addon_summary: addonSummary,
      mapping_qa: mappingQa,
      decisions: decisions,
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
    knowledgeFor: knowledgeFor,
    limitationTexts: limitationTexts,
    absenceRecordFor: absenceRecordFor,
    knowledgeVersionRecord: knowledgeVersionRecord,
    generateCandidates: generateCandidates,
    analyzeChoice: analyzeChoice,
    buildCoverageIndex: buildCoverageIndex,
    COVERAGE_FAMILIES: Object.keys(COVERAGE_FAMILIES),
    PATTERN_CATALOGUE: PATTERN_CATALOGUE,
    patternByName: patternByName,
    deriveConfidence: deriveConfidence,
    validateCapabilityClaims: validateCapabilityClaims,
    sanitizeDecision: sanitizeDecision,
    containerReconstruction: containerReconstruction,
    normalizeTarget: normalizeTarget,
    parseTargetDeclaration: parseTargetDeclaration,
    targetEnvironmentRecord: targetEnvironmentRecord,
    createTargetProfileStore: createTargetProfileStore,
    compareTargetToBaseline: compareTargetToBaseline,
    targetAvailabilityFor: targetAvailabilityFor,
    readTargetSignals: readTargetSignals,
    mergeTargetSources: mergeTargetSources,
    widgetAvailability: widgetAvailability,
    atomicWarningFor: atomicWarningFor,
    SIGNAL_INVENTORY: SIGNAL_INVENTORY,
    ATOMIC_WIDGET_SLUGS: ATOMIC_WIDGET_SLUGS,
    availabilityGateFor: availabilityGateFor,
    freeAlternativeFor: freeAlternativeFor,
    customCssGateFor: customCssGateFor,
    PRO_FREE_ALTERNATIVES: PRO_FREE_ALTERNATIVES,
    TARGET_PROFILE_KEY: TARGET_PROFILE_KEY,
    propertyMatchingAudit: propertyMatchingAudit,
    nativeRouteFor: nativeRouteFor,
    advancedMatchingRecord: advancedMatchingRecord,
    classifyGap: classifyGap,
    duplicateCssCheck: duplicateCssCheck,
    translateGap: translateGap,
    pairingFor: pairingFor,
    authoredValues: authoredValues,
    ADDON_CATALOGUE: ADDON_CATALOGUE,
    addonCatalogueEntry: addonCatalogueEntry,
    validateAddonJustification: validateAddonJustification,
    buildAddonJustification: buildAddonJustification,
    applyAddonPackConsistency: applyAddonPackConsistency,
    conditionalFormEvidence: conditionalFormEvidence,
    MAPPING_QA_IDS: MAPPING_QA_IDS,
    mappingQaChecks: mappingQaChecks,
    CSS_QA_IDS: CSS_QA_IDS,
    cssQaChecks: cssQaChecks,
    applyMappingQa: applyMappingQa,
    isProOnlyAdvancedControl: isProOnlyAdvancedControl,
    PROP_MAPS: PROP_MAPS,
    AUDIT_PROPERTIES: AUDIT_PROPERTIES,
    TYPE_TO_WIDGET: TYPE_TO_WIDGET
  };
  root.PixelForgeMapper = PixelForgeMapper;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeMapper;
  }
})(typeof window !== 'undefined' ? window : globalThis);

/*
 * PixelForge: Elementor knowledge base (extension version 0.0.02).
 *
 * A structured, growing inventory of how Classic Elementor and Elementor Pro
 * actually work: breakpoints, the flex container model, every widget the
 * PixelForge mapper can emit (full settings inventory grouped by tab, real
 * output HTML classes, known native limits and the Custom CSS fallback for
 * each limit), and platform rules (the `selector` keyword, responsive setting
 * suffixes, where Motion Effects and Custom CSS live).
 *
 * Loaded by popup.html and used by mapper.js for exact inner CSS target
 * classes and menu paths of the core widgets (the distilled Knowledge
 * Pack, the pack-knowledge.js loader plus the pack-widgets-N.js chunks,
 * carries the full widget inventory). It is
 * deliberately NOT injected into pages by the popup flow: content scripts
 * stay lean. Also loadable in Node for tests (module.exports at the bottom).
 *
 * Setting keys follow Elementor 3.x / 4.x classic controls. Where a key name
 * differs between Elementor versions, the entry carries a note. Grow this
 * file widget by widget; keep every limit honest.
 */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Platform rules                                                      */
  /* ------------------------------------------------------------------ */
  var PLATFORM = {
    custom_css_selector_rule:
      'In Elementor Custom CSS, the word selector stands for the wrapper element of the widget or container the CSS is attached to. ' +
      'A rule written as "selector { ... }" applies only to that one element. Inner parts are reached by appending the widget output classes, ' +
      'for example "selector .elementor-heading-title { ... }". Custom CSS never uses global selectors.',
    custom_css_location:
      'Custom CSS lives in the Advanced tab of every widget and container (Elementor Pro required). Motion Effects, entrance animation, ' +
      'sticky, CSS ID, CSS Classes and responsive visibility controls also live under Advanced.',
    responsive_suffixes: {
      desktop: '(no suffix)',
      laptop: '_laptop',
      tablet_extra: '_tablet_extra',
      tablet: '_tablet',
      mobile_extra: '_mobile_extra',
      mobile: '_mobile',
      widescreen: '_widescreen'
    },
    responsive_rule:
      'A responsive capable setting stores its desktop value under the plain key and each smaller device value under the key plus the device suffix, ' +
      'for example font_size, font_size_tablet, font_size_mobile. Values inherit downward: a device with no stored value uses the next wider device value. ' +
      'Widescreen is the exception: it applies at its minimum width and up, on top of desktop.',
    container_model:
      'Since Elementor 3.6, Flexbox Containers replace the old Section and Column layout. A page is a tree of containers. A top level container is the old section, ' +
      'a nested inner container is the old column. Direction, gap, justify and align on the parent control the children. Widgets are leaves inside containers. ' +
      'Grid containers (container type grid) exist beside flex containers for strict two dimensional grids.',
    editing_rule:
      'All editable content (headings, text, images, button labels, form fields) lives in native widget Content settings. Custom CSS is for appearance only, never for content.',
    common_widget_advanced: [
      { key: '_margin', label: 'Margin', type: 'dimensions', responsive: true, note: 'Advanced tab. Units px, %, em, rem, vw, vh or custom.' },
      { key: '_padding', label: 'Padding', type: 'dimensions', responsive: true, note: 'Advanced tab.' },
      { key: '_z_index', label: 'Z-Index', type: 'number', responsive: false },
      { key: '_element_id', label: 'CSS ID', type: 'text', responsive: false },
      { key: 'css_classes', label: 'CSS Classes', type: 'text', responsive: false },
      { key: 'animation', label: 'Entrance Animation (Motion Effects)', type: 'select', responsive: false, note: 'Advanced tab, Motion Effects section. Values like fadeIn, fadeInUp, zoomIn, none.' },
      { key: 'animation_duration', label: 'Animation Duration', type: 'select', responsive: false, note: 'slow, normal, fast.' },
      { key: 'animation_delay', label: 'Animation Delay (ms)', type: 'number', responsive: false },
      { key: 'hide_desktop', label: 'Hide on Desktop (Responsive visibility)', type: 'switcher', responsive: false, note: 'Advanced tab, Responsive section. Keys hide_desktop, hide_tablet, hide_mobile and the extra breakpoint variants.' },
      { key: 'custom_css', label: 'Custom CSS', type: 'code', responsive: false, note: 'Advanced tab. Elementor Pro required. Rules start with the selector keyword.' }
    ]
  };

  /* ------------------------------------------------------------------ */
  /* Breakpoints                                                         */
  /* ------------------------------------------------------------------ */
  var BREAKPOINTS = {
    feature_name: 'Additional Custom Breakpoints',
    activation:
      'Desktop, Tablet and Mobile are always available. Laptop, Tablet Extra, Mobile Extra and Widescreen only appear after the ' +
      'Additional Custom Breakpoints feature is enabled (WordPress dashboard: Elementor, Settings, Advanced tab), and their pixel values ' +
      'are then set in Site Settings (the Kit) under the breakpoint fields. PixelForge never changes this setting by itself; the Build Prompt ' +
      'lists the values to enter.',
    order_wide_to_narrow: ['widescreen', 'desktop', 'laptop', 'tablet_extra', 'tablet', 'mobile_extra', 'mobile'],
    modes: {
      desktop: {
        label: 'Desktop', kind: 'base', always_on: true, requires_feature: false,
        min_width: 1025, max_width: null, suffix: '',
        note: 'The base device. Every setting is stored here first; smaller devices inherit from it.'
      },
      laptop: {
        label: 'Laptop', kind: 'max', always_on: false, requires_feature: true,
        max_width: 1366, suffix: '_laptop',
        note: 'Applies at 1366 px and below, until the Tablet Extra breakpoint takes over.'
      },
      tablet_extra: {
        label: 'Tablet Extra', kind: 'max', always_on: false, requires_feature: true,
        max_width: 1200, suffix: '_tablet_extra',
        note: 'Applies at 1200 px and below.'
      },
      tablet: {
        label: 'Tablet', kind: 'max', always_on: true, requires_feature: false,
        max_width: 1024, suffix: '_tablet',
        note: 'Always on. Applies at 1024 px and below.'
      },
      mobile_extra: {
        label: 'Mobile Extra', kind: 'max', always_on: false, requires_feature: true,
        max_width: 880, suffix: '_mobile_extra',
        note: 'Applies at 880 px and below. Covers landscape phones and small tablets.'
      },
      mobile: {
        label: 'Mobile', kind: 'max', always_on: true, requires_feature: false,
        max_width: 767, suffix: '_mobile',
        note: 'Always on. Applies at 767 px and below.'
      },
      widescreen: {
        label: 'Widescreen', kind: 'min', always_on: false, requires_feature: true,
        min_width: 2400, suffix: '_widescreen',
        note: 'Applies at 2400 px and above, layered on top of the desktop values.'
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* Flex container                                                      */
  /* ------------------------------------------------------------------ */
  var CONTAINER = {
    display_name: 'Flexbox Container',
    menu_path: 'Layout > Container',
    pro: false,
    type: 'container',
    output: {
      description: 'Renders a div with classes elementor-element, elementor-container, e-flex, plus e-con-boxed (with an inner .e-con-inner wrapper) or e-con-full. Direction row adds e-flex-direction-row style behaviour through generated CSS variables.',
      wrapper_classes: ['elementor-container', 'e-flex', 'e-con', 'e-con-boxed', 'e-con-full'],
      inner_classes: { content_wrapper: '.e-con-inner', child: '.e-child' }
    },
    css_targets: {
      root: 'selector',
      inner: 'selector > .e-con-inner',
      children: 'selector > .e-child'
    },
    settings: {
      content: [
        { key: 'content_width', label: 'Content Width', type: 'select', values: ['boxed', 'full'], responsive: false, note: 'Boxed centers content inside .e-con-inner at the boxed width.' },
        { key: 'boxed_width', label: 'Boxed Width', type: 'slider', unit: 'px', responsive: true, note: 'Only when Content Width is boxed. Defaults to the Site Settings container width.' },
        { key: 'width', label: 'Width', type: 'slider', units: ['px', '%', 'vw'], responsive: true },
        { key: 'min_height', label: 'Min Height', type: 'slider', units: ['px', 'vh', '%'], responsive: true },
        { key: 'flex_direction', label: 'Direction', type: 'select', values: ['row', 'column', 'row-reverse', 'column-reverse'], responsive: true, note: 'Key name is flex_direction in current Elementor; very old 3.6 builds used direction.' },
        { key: 'justify_content', label: 'Justify Content', type: 'select', values: ['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'], responsive: true },
        { key: 'align_items', label: 'Align Items', type: 'select', values: ['stretch', 'flex-start', 'center', 'flex-end', 'baseline'], responsive: true },
        { key: 'gap', label: 'Items Gap', type: 'slider', units: ['px', '%', 'em', 'rem', 'vw'], responsive: true, note: 'One gap for rows and columns in flex containers. Grid containers expose column_gap and row_gap separately.' },
        { key: 'flex_wrap', label: 'Wrap', type: 'select', values: ['nowrap', 'wrap', 'wrap-reverse'], responsive: true },
        { key: 'html_tag', label: 'HTML Tag', type: 'select', values: ['div', 'section', 'article', 'aside', 'header', 'footer', 'main', 'nav', 'a'], responsive: false },
        { key: 'link', label: 'Link (whole container clickable)', type: 'url', responsive: false, note: 'Only when HTML Tag is a.' }
      ],
      style: [
        { key: 'background_type', label: 'Background Type', type: 'select', values: ['classic', 'gradient', 'video', 'slideshow'], responsive: false, note: 'Background group control: color, image, gradient (two colors, location, angle or radial), position, size, repeat, attachment.' },
        { key: 'background_overlay', label: 'Background Overlay', type: 'group', responsive: false, note: 'Overlay color or gradient plus opacity, rendered on a ::before layer above the background and below the content.' },
        { key: 'border_type', label: 'Border Type', type: 'select', values: ['none', 'solid', 'double', 'dotted', 'dashed', 'grooved'], responsive: false },
        { key: 'border_width', label: 'Border Width', type: 'dimensions', responsive: true },
        { key: 'border_color', label: 'Border Color', type: 'color', responsive: false },
        { key: 'border_radius', label: 'Border Radius', type: 'dimensions', units: ['px', '%', 'em', 'rem'], responsive: true },
        { key: 'box_shadow', label: 'Box Shadow', type: 'group', responsive: false, note: 'Single shadow layer: horizontal, vertical, blur, spread, color, position outline or inset.' },
        { key: 'padding', label: 'Padding', type: 'dimensions', responsive: true, note: 'Containers keep padding and margin in the Advanced tab, keys padding and margin (no underscore prefix, unlike widgets).' },
        { key: 'margin', label: 'Margin', type: 'dimensions', responsive: true }
      ],
      advanced: [
        { key: 'custom_css', label: 'Custom CSS', type: 'code', responsive: false, note: 'Advanced tab, Elementor Pro. Same selector rule as widgets.' },
        { key: '_element_id', label: 'CSS ID', type: 'text', responsive: false },
        { key: 'css_classes', label: 'CSS Classes', type: 'text', responsive: false },
        { key: 'overflow', label: 'Overflow', type: 'select', values: ['visible', 'hidden', 'auto'], responsive: false, note: 'Layout section in current versions.' }
      ]
    },
    limits: [
      { id: 'multi-shadow', name: 'Multiple box-shadow layers', description: 'The native Box Shadow control holds one shadow layer only.', css_fallback: 'Write the full comma separated box-shadow value on the selector rule.', target: 'root' },
      { id: 'backdrop-filter', name: 'Backdrop filter (frosted glass)', description: 'No native control blurs what is behind a container.', css_fallback: 'Apply backdrop-filter with the captured blur value on the selector rule, and keep a translucent background color natively.', target: 'root' },
      { id: 'clip-path', name: 'Clip-path shapes and slanted edges', description: 'Native controls cannot cut a container into a polygon or diagonal edge.', css_fallback: 'Apply the captured clip-path polygon on the selector rule.', target: 'root' },
      { id: 'aspect-ratio', name: 'Aspect ratio lock', description: 'Containers size by width and min-height; there is no native aspect-ratio field.', css_fallback: 'Apply aspect-ratio with the captured ratio on the selector rule.', target: 'root' },
      { id: 'masonry-subgrid', name: 'Masonry flow and subgrid', description: 'Flex containers cannot do true masonry columns or subgrid alignment.', css_fallback: 'Approximate with flex wrap natively; use CSS columns or grid only through Custom CSS when the captured layout truly needs it, and flag it in the report.', target: 'root' },
      { id: 'container-queries', name: 'Container queries', description: 'Elementor responsive controls are viewport breakpoints, not container queries.', css_fallback: 'Custom CSS with @container is possible in modern Chrome but changes editing behaviour; prefer the breakpoint settings and flag the difference.', target: 'root' }
    ]
  };

  root.__PF_CONTAINER__ = CONTAINER;
  root.__PF_PLATFORM__ = PLATFORM;
  root.__PF_BREAKPOINTS__ = BREAKPOINTS;
})(typeof window !== 'undefined' ? window : globalThis);

/* ==================================================================== */
/* Widget inventories (chunk 2: heading, text-editor, image, button).   */
/* Each widget: display name, menu path, free or Pro, real output HTML  */
/* classes, css_targets used by the prompt generator, the full settings */
/* inventory grouped by tab, and known native limits with the Custom    */
/* CSS fallback approach for each limit.                                */
/* ==================================================================== */
(function (root) {
  'use strict';

  var WIDGETS = {};

  /* ---------------- Heading (free) ---------------- */
  WIDGETS['heading'] = {
    display_name: 'Heading',
    menu_path: 'Elements > General > Heading',
    pro: false,
    type: 'heading',
    output: {
      description: 'Renders the chosen HTML tag (h1 to h6, div, span or p) with class elementor-heading-title inside the widget wrapper .elementor-widget-heading. When a link is set, the title text is wrapped in an anchor inside the heading tag.',
      wrapper_classes: ['elementor-widget', 'elementor-widget-heading'],
      inner_classes: { title: '.elementor-heading-title', link: '.elementor-heading-title a' }
    },
    css_targets: { root: 'selector', main: 'selector .elementor-heading-title', shadow: 'selector .elementor-heading-title' },
    settings: {
      content: [
        { key: 'title', label: 'Title', type: 'textarea', responsive: false, note: 'The heading text itself. Inline HTML like <span> and <br> is allowed in the field.' },
        { key: 'link', label: 'Link', type: 'url', responsive: false },
        { key: 'header_size', label: 'HTML Tag', type: 'select', values: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div', 'span', 'p'], responsive: false, default: 'h2' },
        { key: 'align', label: 'Alignment', type: 'select', values: ['left', 'center', 'right', 'justify'], responsive: true }
      ],
      style: [
        { key: 'title_color', label: 'Text Color', type: 'color', responsive: false },
        { key: 'typography', label: 'Typography', type: 'typography group', responsive: true, note: 'Group control: typography_font_family, typography_font_size (units px, em, rem, %, vw), typography_font_weight (100 to 900 plus normal and bold), typography_text_transform (none, uppercase, lowercase, capitalize), typography_font_style, typography_text_decoration, typography_line_height, typography_letter_spacing, typography_word_spacing.' },
        { key: 'text_stroke', label: 'Text Stroke', type: 'group', responsive: false, note: 'Stroke width and stroke color around the letters. Present in current Elementor versions.' },
        { key: 'text_shadow', label: 'Text Shadow', type: 'group', responsive: false, note: 'One shadow layer: color, blur, horizontal offset, vertical offset.' },
        { key: 'blend_mode', label: 'Blend Mode', type: 'select', values: ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'], responsive: false }
      ],
      advanced: 'common'
    },
    limits: [
      { id: 'gradient-text', name: 'Gradient text', description: 'The Heading widget colors text with one flat color. It cannot fill letters with a gradient.', css_fallback: 'Rewrite the captured gradient onto the title class with background-image, -webkit-background-clip: text, background-clip: text and transparent text fill.', target: 'main' },
      { id: 'clamp-typography', name: 'clamp() fluid font size', description: 'The typography slider stores one size per breakpoint. It cannot store a CSS clamp() expression.', css_fallback: 'Keep per breakpoint sizes natively where they land close, then set the exact clamp() as font-size on the title class.', target: 'main' },
      { id: 'multi-text-shadow', name: 'Multiple text-shadow layers', description: 'The Text Shadow group holds a single shadow layer.', css_fallback: 'Write the full comma separated text-shadow value on the title class.', target: 'main' },
      { id: 'pseudo-decoration', name: 'Pseudo-element decorations', description: 'Underline bars, side lines and highlight shapes built with ::before or ::after on the source heading have no native control.', css_fallback: 'Recreate the decoration as a ::before or ::after rule on the title class using the captured content, size and colors.', target: 'main' },
      { id: 'mixed-inline-styles', name: 'Different style for part of the title', description: 'One typography group styles the whole title. A single word in another weight, color or font needs inline HTML in the Title field plus CSS.', css_fallback: 'Wrap the differing words in a span with a class inside the Title field, then style that class under the title class with the captured values.', target: 'main' }
    ]
  };

  /* ---------------- Text Editor (free) ---------------- */
  WIDGETS['text-editor'] = {
    display_name: 'Text Editor',
    menu_path: 'Elements > General > Text Editor',
    pro: false,
    type: 'text-editor',
    output: {
      description: 'Renders a div with class elementor-text-editor inside .elementor-widget-text-editor. Paragraphs, lists and links inside keep the editor HTML (p, ul, li, a, strong and so on).',
      wrapper_classes: ['elementor-widget', 'elementor-widget-text-editor'],
      inner_classes: { text: '.elementor-text-editor', paragraph: '.elementor-text-editor p', link: '.elementor-text-editor a', list: '.elementor-text-editor ul' }
    },
    css_targets: { root: 'selector', main: 'selector .elementor-text-editor', shadow: 'selector .elementor-text-editor' },
    settings: {
      content: [
        { key: 'editor', label: 'Text Editor (content)', type: 'wysiwyg', responsive: false, note: 'Full rich text: paragraphs, headings inside text, lists, links, bold and italic.' },
        { key: 'align', label: 'Alignment', type: 'select', values: ['left', 'center', 'right', 'justify'], responsive: true },
        { key: 'drop_cap', label: 'Drop Cap', type: 'switcher', responsive: false, note: 'First letter becomes a large drop cap. View: default or stacked.' }
      ],
      style: [
        { key: 'text_color', label: 'Text Color', type: 'color', responsive: false },
        { key: 'typography', label: 'Typography', type: 'typography group', responsive: true, note: 'Applies to the whole text block: family, size, weight, transform, line height, letter and word spacing.' },
        { key: 'drop_cap_primary_color', label: 'Drop Cap Primary Color', type: 'color', responsive: false, note: 'Only when Drop Cap is on. Also secondary color, size, space and border radius for the drop cap.' },
        { key: 'text_shadow', label: 'Text Shadow', type: 'group', responsive: false, note: 'Single shadow layer for the whole block.' }
      ],
      advanced: 'common'
    },
    limits: [
      { id: 'gradient-text', name: 'Gradient text', description: 'Text color is one flat color for the block.', css_fallback: 'Apply the captured gradient with background-clip: text on the text class or on the specific inner element that carried it.', target: 'main' },
      { id: 'per-paragraph-spacing', name: 'Per paragraph spacing', description: 'There is no native paragraph margin control; paragraphs inherit the theme spacing.', css_fallback: 'Set margin-bottom on the paragraph selector inside the text class with the captured value.', target: 'main' },
      { id: 'link-styling', name: 'Link color and underline style inside text', description: 'The widget has no link color or link hover controls; links follow the Kit and theme.', css_fallback: 'Style the anchor inside the text class with the captured color, decoration and hover values.', target: 'main' },
      { id: 'custom-list-markers', name: 'Custom list markers', description: 'Bullets and numbers follow the browser and theme; there is no marker color, size or custom marker control.', css_fallback: 'Use ::marker or a ::before rule on list items inside the text class with the captured marker styling.', target: 'main' },
      { id: 'multi-column-text', name: 'Multi column text flow', description: 'Text cannot flow into CSS columns natively.', css_fallback: 'Apply column-count and column-gap on the text class with the captured values.', target: 'main' },
      { id: 'clamp-typography', name: 'clamp() fluid font size', description: 'Typography stores one size per breakpoint, not a clamp() expression.', css_fallback: 'Set the exact clamp() as font-size on the text class after the native per breakpoint sizes.', target: 'main' }
    ]
  };

  /* ---------------- Image (free) ---------------- */
  WIDGETS['image'] = {
    display_name: 'Image',
    menu_path: 'Elements > General > Image',
    pro: false,
    type: 'image',
    output: {
      description: 'Renders a div with class elementor-image inside .elementor-widget-image, containing the img (wrapped in an anchor when a link is set). Newer versions also add the attachment size class to the img.',
      wrapper_classes: ['elementor-widget', 'elementor-widget-image'],
      inner_classes: { wrap: '.elementor-image', img: '.elementor-image img', caption: '.widget-image-caption' }
    },
    css_targets: { root: 'selector', main: 'selector .elementor-image img', shadow: 'selector .elementor-image img' },
    settings: {
      content: [
        { key: 'image', label: 'Choose Image', type: 'media', responsive: false, note: 'Stores the attachment id and URL.' },
        { key: 'image_size', label: 'Image Size', type: 'select', values: ['thumbnail', 'medium', 'medium_large', 'large', 'full', 'custom'], responsive: false },
        { key: 'image_custom_dimension', label: 'Custom Dimension', type: 'group', responsive: false, note: 'Width and height for the custom size crop.' },
        { key: 'caption_source', label: 'Caption', type: 'select', values: ['none', 'attachment', 'custom'], responsive: false },
        { key: 'caption', label: 'Custom Caption', type: 'text', responsive: false },
        { key: 'link_to', label: 'Link', type: 'select', values: ['none', 'file', 'custom'], responsive: false },
        { key: 'link', label: 'Link URL', type: 'url', responsive: false },
        { key: 'open_lightbox', label: 'Lightbox', type: 'select', values: ['default', 'yes', 'no'], responsive: false }
      ],
      style: [
        { key: 'align', label: 'Alignment', type: 'select', values: ['left', 'center', 'right'], responsive: true },
        { key: 'width', label: 'Width', type: 'slider', units: ['px', '%', 'vw'], responsive: true },
        { key: 'height', label: 'Height', type: 'slider', units: ['px', 'vh', 'vw'], responsive: true },
        { key: 'max_width', label: 'Max Width', type: 'slider', units: ['px', '%'], responsive: true },
        { key: 'object_fit', label: 'Object Fit', type: 'select', values: ['fill', 'contain', 'cover', 'none', 'scale-down'], responsive: false },
        { key: 'object_position', label: 'Object Position', type: 'select', values: ['center center', 'center left', 'center right', 'top center', 'top left', 'top right', 'bottom center', 'bottom left', 'bottom right'], responsive: false },
        { key: 'opacity', label: 'Opacity', type: 'slider', range: '0 to 1', responsive: false },
        { key: 'css_filters', label: 'CSS Filters', type: 'group', responsive: false, note: 'Blur, brightness, contrast, saturate and hue-rotate, plus a hover state of the same group.' },
        { key: 'hover_animation', label: 'Hover Animation', type: 'select', responsive: false, note: 'Grow, shrink, pulse, push, pop and similar entrance style hover effects.' },
        { key: 'border_type', label: 'Border Type', type: 'select', values: ['none', 'solid', 'double', 'dotted', 'dashed', 'grooved'], responsive: false },
        { key: 'border_width', label: 'Border Width', type: 'dimensions', responsive: true },
        { key: 'border_color', label: 'Border Color', type: 'color', responsive: false },
        { key: 'border_radius', label: 'Border Radius', type: 'dimensions', units: ['px', '%'], responsive: true },
        { key: 'box_shadow', label: 'Box Shadow', type: 'group', responsive: false, note: 'Single shadow layer.' },
        { key: 'caption_align', label: 'Caption Alignment', type: 'select', values: ['left', 'center', 'right', 'justify'], responsive: true, note: 'Caption styling group: text color, typography, text shadow and spacing, only when a caption exists.' }
      ],
      advanced: 'common'
    },
    limits: [
      { id: 'multi-shadow', name: 'Multiple box-shadow layers', description: 'The Box Shadow group holds one layer.', css_fallback: 'Write the full comma separated box-shadow value on the image selector.', target: 'main' },
      { id: 'clip-path', name: 'Clip-path and mask shapes', description: 'Blob, wave and polygon image crops are not native.', css_fallback: 'Apply the captured clip-path or mask value on the image selector.', target: 'main' },
      { id: 'elliptical-radius', name: 'Elliptical border radius', description: 'The radius control stores one value per corner; slash notation radii (horizontal / vertical) cannot be entered.', css_fallback: 'Write the captured border-radius value, including the slash part, on the image selector.', target: 'main' },
      { id: 'blend-mode', name: 'Mix blend mode against the background', description: 'The Image widget has no blend mode control.', css_fallback: 'Apply mix-blend-mode with the captured value on the image selector.', target: 'main' },
      { id: 'aspect-ratio', name: 'Aspect ratio without fixed height', description: 'Width and height are independent sliders; there is no aspect-ratio field.', css_fallback: 'Apply aspect-ratio with the captured ratio and keep object-fit native.', target: 'main' }
    ]
  };

  /* ---------------- Button (free) ---------------- */
  WIDGETS['button'] = {
    display_name: 'Button',
    menu_path: 'Elements > General > Button',
    pro: false,
    type: 'button',
    output: {
      description: 'Renders .elementor-button-wrapper containing an anchor (or button tag) with class elementor-button. Inside: .elementor-button-content-wrapper with .elementor-button-icon and .elementor-button-text spans. Size adds a class like elementor-size-md.',
      wrapper_classes: ['elementor-widget', 'elementor-widget-button'],
      inner_classes: { wrapper: '.elementor-button-wrapper', button: '.elementor-button', content: '.elementor-button-content-wrapper', text: '.elementor-button-text', icon: '.elementor-button-icon' }
    },
    css_targets: { root: 'selector', main: 'selector .elementor-button', shadow: 'selector .elementor-button', text: 'selector .elementor-button-text' },
    settings: {
      content: [
        { key: 'button_type', label: 'Type', type: 'select', values: ['default', 'info', 'success', 'warning', 'danger'], responsive: false, note: 'Preset color scheme from the theme; most rebuilds keep default and set colors in Style.' },
        { key: 'text', label: 'Text', type: 'text', responsive: false },
        { key: 'link', label: 'Link', type: 'url', responsive: false },
        { key: 'align', label: 'Alignment', type: 'select', values: ['left', 'center', 'right', 'justify'], responsive: true, note: 'Justify stretches the button to full width.' },
        { key: 'size', label: 'Size', type: 'select', values: ['xs', 'sm', 'md', 'lg', 'xl'], responsive: false, note: 'Preset padding scale. Exact captured padding usually goes in the Style tab Text Padding instead.' },
        { key: 'selected_icon', label: 'Icon', type: 'icon', responsive: false },
        { key: 'icon_align', label: 'Icon Position', type: 'select', values: ['left', 'right'], responsive: false },
        { key: 'icon_indent', label: 'Icon Spacing', type: 'slider', unit: 'px', responsive: true },
        { key: 'button_id', label: 'Button ID', type: 'text', responsive: false },
        { key: 'button_css_id', label: 'CSS ID', type: 'text', responsive: false }
      ],
      style: [
        { key: 'typography', label: 'Typography', type: 'typography group', responsive: true },
        { key: 'text_shadow', label: 'Text Shadow', type: 'group', responsive: false, note: 'Single layer.' },
        { key: 'button_text_color', label: 'Text Color', type: 'color', responsive: false },
        { key: 'button_background_color', label: 'Background Color', type: 'color', responsive: false, note: 'One flat color. There is no gradient option for the button background.' },
        { key: 'border_type', label: 'Border Type', type: 'select', values: ['none', 'solid', 'double', 'dotted', 'dashed', 'grooved'], responsive: false },
        { key: 'border_width', label: 'Border Width', type: 'dimensions', responsive: true },
        { key: 'border_color', label: 'Border Color', type: 'color', responsive: false },
        { key: 'border_radius', label: 'Border Radius', type: 'dimensions', units: ['px', '%'], responsive: true },
        { key: 'box_shadow', label: 'Box Shadow', type: 'group', responsive: false, note: 'Single layer.' },
        { key: 'text_padding', label: 'Padding', type: 'dimensions', responsive: true, note: 'Padding inside the button, key text_padding.' },
        { key: 'button_hover_text_color', label: 'Hover Text Color', type: 'color', responsive: false, note: 'Hover state group: hover text color, hover background color, hover border color, hover box shadow and a hover animation select (grow, shrink, pulse, push, pop, bounce, float, sink and more).' },
        { key: 'button_background_hover_color', label: 'Hover Background Color', type: 'color', responsive: false },
        { key: 'hover_animation', label: 'Hover Animation', type: 'select', responsive: false }
      ],
      advanced: 'common'
    },
    limits: [
      { id: 'gradient-background', name: 'Gradient button background', description: 'The background control is a single flat color in both normal and hover states.', css_fallback: 'Write the captured background gradient on the button class, and a second rule for the hover state when the source changes the gradient on hover.', target: 'main' },
      { id: 'gradient-text', name: 'Gradient text on the button', description: 'Text color is flat.', css_fallback: 'Apply background-clip: text with the captured gradient on the button text span.', target: 'text' },
      { id: 'multi-shadow', name: 'Multiple box-shadow layers', description: 'One shadow layer only in the native group.', css_fallback: 'Write the full comma separated box-shadow value on the button class.', target: 'main' },
      { id: 'pseudo-decoration', name: 'Shine, sweep and arrow decorations', description: 'Hover sweep effects and decorative shapes are usually ::before or ::after layers on the source button; there is no native equivalent.', css_fallback: 'Recreate the layer as a ::before or ::after rule on the button class with the captured size, color and transition, and add overflow: hidden on the button class when the source clips it.', target: 'main' },
      { id: 'backdrop-filter', name: 'Frosted glass button', description: 'No backdrop-filter control.', css_fallback: 'Apply backdrop-filter with the captured blur on the button class over a translucent native background color.', target: 'main' },
      { id: 'exact-icon-placement', name: 'Icon placement beyond left or right with spacing', description: 'Native icon placement is left or right with one spacing value; stacked or absolutely positioned icons are not possible.', css_fallback: 'Position the icon span with the captured offsets on the button icon class.', target: 'main' }
    ]
  };

  root.__PF_WIDGETS_PART__ = WIDGETS;
})(typeof window !== 'undefined' ? window : globalThis);

/* ==================================================================== */
/* Chunk 3: video, icon-list, divider, spacer, form (Pro).              */
/* ==================================================================== */
(function (root) {
  'use strict';

  var WIDGETS = root.__PF_WIDGETS_PART__;

  /* ---------------- Video (free) ---------------- */
  WIDGETS['video'] = {
    display_name: 'Video',
    menu_path: 'Elements > General > Video',
    pro: false,
    type: 'video',
    output: {
      description: 'Renders .elementor-video-container inside .elementor-widget-video. Hosted videos become an iframe embed; self hosted becomes a video tag. The optional image overlay renders .elementor-custom-embed-image-overlay with a play button .elementor-custom-embed-play.',
      wrapper_classes: ['elementor-widget', 'elementor-widget-video'],
      inner_classes: { container: '.elementor-video-container', iframe: '.elementor-video-container iframe', overlay: '.elementor-custom-embed-image-overlay', play: '.elementor-custom-embed-play' }
    },
    css_targets: { root: 'selector', main: 'selector .elementor-video-container', shadow: 'selector .elementor-video-container' },
    settings: {
      content: [
        { key: 'video_type', label: 'Source', type: 'select', values: ['youtube', 'vimeo', 'dailymotion', 'videopress', 'hosted'], responsive: false },
        { key: 'youtube_url', label: 'YouTube / Vimeo / Dailymotion URL', type: 'url', responsive: false, note: 'Key name follows the source: youtube_url, vimeo_url, dailymotion_url.' },
        { key: 'hosted_url', label: 'Self Hosted File or External URL', type: 'media/url', responsive: false, note: 'Keys hosted_url, external_url and hosted_option select file versus external link.' },
        { key: 'start', label: 'Start Time (seconds)', type: 'number', responsive: false },
        { key: 'end', label: 'End Time (seconds)', type: 'number', responsive: false },
        { key: 'autoplay', label: 'Autoplay', type: 'switcher', responsive: false },
        { key: 'play_on_mobile', label: 'Play On Mobile', type: 'switcher', responsive: false },
        { key: 'loop', label: 'Loop', type: 'switcher', responsive: false },
        { key: 'mute', label: 'Mute', type: 'switcher', responsive: false },
        { key: 'controls', label: 'Player Controls (self hosted)', type: 'switcher', responsive: false },
        { key: 'modestbranding', label: 'Modest Branding (YouTube)', type: 'switcher', responsive: false },
        { key: 'lazy_load', label: 'Lazy Load', type: 'switcher', responsive: false },
        { key: 'show_image_overlay', label: 'Image Overlay', type: 'switcher', responsive: false, note: 'With overlay_image (media) and a play icon: icon_new icon picker or a custom play icon color and size in Style.' }
      ],
      style: [
        { key: 'aspect_ratio', label: 'Aspect Ratio', type: 'select', values: ['169', '219', '43', '32', '11', '916'], responsive: false, note: 'Stored as a code: 169 means 16:9, 219 means 21:9, 43 means 4:3, 32 means 3:2, 11 means 1:1, 916 means 9:16.' },
        { key: 'css_filters', label: 'CSS Filters', type: 'group', responsive: false },
        { key: 'play_icon_color', label: 'Play Icon Color', type: 'color', responsive: false, note: 'Play icon group: color, size (slider) and text shadow.' },
        { key: 'border_type', label: 'Border Type', type: 'select', values: ['none', 'solid', 'double', 'dotted', 'dashed', 'grooved'], responsive: false },
        { key: 'border_radius', label: 'Border Radius', type: 'dimensions', responsive: true },
        { key: 'box_shadow', label: 'Box Shadow', type: 'group', responsive: false, note: 'Single layer, applied to the video container.' }
      ],
      advanced: 'common'
    },
    limits: [
      { id: 'custom-aspect-ratio', name: 'Aspect ratios outside the preset list', description: 'Only the six preset ratios exist natively.', css_fallback: 'Set aspect-ratio with the captured ratio on the video container and remove the preset by choosing the closest one natively.', target: 'main' },
      { id: 'custom-player-ui', name: 'Custom player chrome', description: 'Branded play buttons with shapes, rings or text, and custom control bars are not native.', css_fallback: 'Style the play overlay classes with the captured values; a fully custom control bar cannot be rebuilt with this widget and must be flagged.', target: 'main' },
      { id: 'object-fit-video', name: 'Object fit behaviour for self hosted video', description: 'The widget sizes the frame; cropping behaviour of the video stream itself is limited.', css_fallback: 'Apply object-fit and object-position on the video element inside the container with the captured values.', target: 'main' }
    ]
  };

  /* ---------------- Icon List (free) ---------------- */
  WIDGETS['icon-list'] = {
    display_name: 'Icon List',
    menu_path: 'Elements > General > Icon List',
    pro: false,
    type: 'icon-list',
    output: {
      description: 'Renders a ul with class elementor-icon-list-items inside .elementor-widget-icon-list. Each item is li.elementor-icon-list-item containing .elementor-icon-list-icon (an i or svg) and .elementor-icon-list-text. Horizontal layout adds the class elementor-inline-items.',
      wrapper_classes: ['elementor-widget', 'elementor-widget-icon-list'],
      inner_classes: { items: '.elementor-icon-list-items', item: '.elementor-icon-list-item', icon: '.elementor-icon-list-icon', text: '.elementor-icon-list-text' }
    },
    css_targets: { root: 'selector', main: 'selector .elementor-icon-list-item', shadow: 'selector' },
    settings: {
      content: [
        { key: 'icon_list', label: 'List Items (repeater)', type: 'repeater', responsive: false, note: 'Each item: text, selected_icon (icon picker), link (url). Items are added one by one in the repeater.' },
        { key: 'view', label: 'Layout', type: 'select', values: ['default', 'inline'], responsive: false, note: 'Default stacks items vertically; inline places them in a row.' }
      ],
      style: [
        { key: 'space_between', label: 'Space Between (vertical layout)', type: 'slider', unit: 'px', responsive: true },
        { key: 'icon_align', label: 'Icon Vertical Align', type: 'select', values: ['top', 'center'], responsive: false },
        { key: 'icon_color', label: 'Icon Color', type: 'color', responsive: false, note: 'One color for all icons, plus a hover color.' },
        { key: 'icon_size', label: 'Icon Size', type: 'slider', unit: 'px', responsive: true },
        { key: 'text_color', label: 'Text Color', type: 'color', responsive: false, note: 'Text group: color, hover color, indent (text_indent slider) and typography.' },
        { key: 'text_indent', label: 'Text Indent (gap between icon and text)', type: 'slider', unit: 'px', responsive: true },
        { key: 'typography', label: 'Text Typography', type: 'typography group', responsive: true },
        { key: 'divider', label: 'Divider (switcher)', type: 'switcher', responsive: false, note: 'Divider group: divider_style (solid, dotted, dashed, double, groove, ridge), divider_weight, divider_color, divider_width (percent).' }
      ],
      advanced: 'common'
    },
    limits: [
      { id: 'per-item-colors', name: 'Different icon or text color per item', description: 'Icon color and text color are global for the whole list.', css_fallback: 'Target the specific item with an nth-child rule on the item class using the captured colors.', target: 'main' },
      { id: 'custom-markers', name: 'Image or character markers instead of icons', description: 'Markers come from the icon library or uploaded SVG only.', css_fallback: 'Hide the native icon for the affected items and add the captured marker as a ::before on the item class.', target: 'main' },
      { id: 'numbered-styles', name: 'Styled numbered lists (circles, counters)', description: 'There is no counter styling control.', css_fallback: 'Use CSS counters on the items container with the captured number styling.', target: 'main' },
      { id: 'connector-lines', name: 'Connecting lines between items (timeline look)', description: 'The divider is a plain rule between items; vertical connector lines through the icons are not native.', css_fallback: 'Draw the line as a ::before on the item class with the captured position, width and color, and remove it on the last item with :last-child.', target: 'main' }
    ]
  };

  /* ---------------- Divider (free) ---------------- */
  WIDGETS['divider'] = {
    display_name: 'Divider',
    menu_path: 'Elements > General > Divider',
    pro: false,
    type: 'divider',
    output: {
      description: 'Renders .elementor-divider containing span.elementor-divider-separator. With text or an icon added, the separator holds .elementor-divider__text or an icon element between line segments.',
      wrapper_classes: ['elementor-widget', 'elementor-widget-divider'],
      inner_classes: { wrap: '.elementor-divider', separator: '.elementor-divider-separator', text: '.elementor-divider__text' }
    },
    css_targets: { root: 'selector', main: 'selector .elementor-divider-separator', shadow: 'selector' },
    settings: {
      content: [
        { key: 'style', label: 'Style', type: 'select', values: ['solid', 'double', 'dotted', 'dashed', 'curly', 'multiple', 'pattern'], responsive: false, note: 'Pattern options exist in current versions (curly, zigzag and similar are rendered as background images).' },
        { key: 'weight', label: 'Weight (line thickness)', type: 'slider', unit: 'px', range: '1 to 10', responsive: true },
        { key: 'color', label: 'Color', type: 'color', responsive: false },
        { key: 'width', label: 'Width', type: 'slider', unit: '%', responsive: true },
        { key: 'align', label: 'Alignment', type: 'select', values: ['left', 'center', 'right'], responsive: true },
        { key: 'gap', label: 'Gap (space above and below)', type: 'slider', unit: 'px', range: '1 to 50', responsive: true },
        { key: 'add_element', label: 'Add Element', type: 'select', values: ['none', 'text', 'icon'], responsive: false, note: 'With text: divider_text and its typography and color. With icon: selected_icon, icon color and size.' }
      ],
      style: [
        { key: 'divider_text_color', label: 'Text Color (when text added)', type: 'color', responsive: false },
        { key: 'typography', label: 'Text Typography (when text added)', type: 'typography group', responsive: true }
      ],
      advanced: 'common'
    },
    limits: [
      { id: 'gradient-line', name: 'Gradient divider line', description: 'The line takes one flat color or a preset pattern.', css_fallback: 'Set the captured gradient as background on the separator and remove the border based line by choosing weight 0 look through CSS border: none.', target: 'main' },
      { id: 'vertical-divider', name: 'Vertical divider', description: 'The widget draws horizontal lines only.', css_fallback: 'Prefer a border on the neighbouring container; if the widget must stay, rotate or restyle the separator with the captured height as a vertical rule.', target: 'main' },
      { id: 'animated-dash', name: 'Animated dash movement', description: 'No animation control for the line itself (entrance animation affects the whole widget).', css_fallback: 'Add the captured keyframes through Custom CSS on the separator.', target: 'main' }
    ]
  };

  /* ---------------- Spacer (free) ---------------- */
  WIDGETS['spacer'] = {
    display_name: 'Spacer',
    menu_path: 'Elements > General > Spacer',
    pro: false,
    type: 'spacer',
    output: {
      description: 'Renders .elementor-spacer containing .elementor-spacer-inner whose height is the spacer size. Inside flex containers, container gap and widget margins usually replace spacers.',
      wrapper_classes: ['elementor-widget', 'elementor-widget-spacer'],
      inner_classes: { inner: '.elementor-spacer-inner' }
    },
    css_targets: { root: 'selector', main: 'selector .elementor-spacer-inner', shadow: 'selector' },
    settings: {
      content: [
        { key: 'space', label: 'Space', type: 'slider', units: ['px', '%', 'em', 'rem', 'vh'], range: '0 to 300 in px by default', responsive: true, note: 'The only content setting. Responsive, so each breakpoint can hold its own height.' }
      ],
      style: [],
      advanced: 'common'
    },
    limits: [
      { id: 'negative-space', name: 'Negative spacing (overlap)', description: 'Space cannot go below zero.', css_fallback: 'Use a negative margin on the neighbouring widget under Advanced instead; no Custom CSS is normally needed.', target: 'root' },
      { id: 'fluid-space', name: 'clamp() based fluid spacing', description: 'One value per breakpoint only.', css_fallback: 'Set height with the captured clamp() on the spacer inner class.', target: 'main' }
    ]
  };

  /* ---------------- Form (Elementor Pro) ---------------- */
  WIDGETS['form'] = {
    display_name: 'Form',
    menu_path: 'Elements > Pro > Form',
    pro: true,
    type: 'form',
    output: {
      description: 'Renders form.elementor-form inside .elementor-widget-form. Fields sit in .elementor-form-fields-wrapper; each field is .elementor-field-group with a label.elementor-field-label and an input, select or textarea carrying .elementor-field. The submit button is button.elementor-button inside .elementor-field-group.elementor-column.',
      wrapper_classes: ['elementor-widget', 'elementor-widget-form'],
      inner_classes: { form: '.elementor-form', fields_wrap: '.elementor-form-fields-wrapper', group: '.elementor-field-group', label: '.elementor-field-label', field: '.elementor-field', button: '.elementor-button' }
    },
    css_targets: { root: 'selector', main: 'selector .elementor-field', shadow: 'selector .elementor-field', button: 'selector .elementor-button' },
    settings: {
      content: [
        { key: 'form_name', label: 'Form Name', type: 'text', responsive: false },
        { key: 'form_fields', label: 'Form Fields (repeater)', type: 'repeater', responsive: false, note: 'Per field keys: field_type (text, email, select, textarea, url, tel, number, date, time, password, radio, checkbox, acceptance, upload, hidden, html, step, recaptcha and more), field_label, placeholder, required, field_options (for select, radio, checkbox), width (column width percent: 10 to 100 in steps, responsive via width_tablet and width_mobile), rows (textarea), field_id.' },
        { key: 'input_size', label: 'Input Size', type: 'select', values: ['xs', 'sm', 'md', 'lg', 'xl'], responsive: false },
        { key: 'show_labels', label: 'Label visibility', type: 'switcher', responsive: false, note: 'Key form_fields label display: show_labels switcher plus placeholder visibility and mark_required style.' },
        { key: 'button_text', label: 'Submit Button Text', type: 'text', responsive: false, note: 'Button group: button_text, button_size, button_width (percent), button_align, selected icon and button id.' },
        { key: 'actions', label: 'Actions After Submit', type: 'multi-select', responsive: false, note: 'Email, Email 2, Redirect, Webhook, Mailchimp, Slack, Discord, Popup, Download and others. The destination (inbox, CRM, webhook URL) is a decision for the new site, never copied blindly from the source.' },
        { key: 'success_message', label: 'Success and Error Messages', type: 'text', responsive: false, note: 'Custom messages group: success_message, error_message, required_field_message, invalid_form_message.' },
        { key: 'form_id', label: 'Form ID', type: 'text', responsive: false }
      ],
      style: [
        { key: 'column_gap', label: 'Columns Gap', type: 'slider', unit: 'px', responsive: true },
        { key: 'row_gap', label: 'Rows Gap', type: 'slider', unit: 'px', responsive: true },
        { key: 'label_spacing', label: 'Label Spacing', type: 'slider', unit: 'px', responsive: true },
        { key: 'label_color', label: 'Label Color', type: 'color', responsive: false, note: 'Label group: color and typography.' },
        { key: 'label_typography', label: 'Label Typography', type: 'typography group', responsive: true },
        { key: 'field_text_color', label: 'Field Text Color', type: 'color', responsive: false, note: 'Field group: text color, typography, background color, border color, border width, border radius, and the same set again for the focus state.' },
        { key: 'field_typography', label: 'Field Typography', type: 'typography group', responsive: true },
        { key: 'field_background_color', label: 'Field Background Color', type: 'color', responsive: false },
        { key: 'field_border_color', label: 'Field Border Color', type: 'color', responsive: false },
        { key: 'field_border_width', label: 'Field Border Width', type: 'dimensions', responsive: true },
        { key: 'field_border_radius', label: 'Field Border Radius', type: 'dimensions', responsive: true },
        { key: 'button_typography', label: 'Button Typography', type: 'typography group', responsive: true, note: 'Button group mirrors the Button widget: text color, background color, border, radius and padding, normal and hover.' },
        { key: 'button_background_color', label: 'Button Background Color', type: 'color', responsive: false },
        { key: 'messages_typography', label: 'Messages Typography', type: 'typography group', responsive: true, note: 'Messages group: typography plus success and error colors.' }
      ],
      advanced: 'common'
    },
    limits: [
      { id: 'conditional-logic', name: 'Conditional field logic', description: 'The Pro Form cannot show or hide fields based on other answers.', css_fallback: 'No CSS fix exists. Flag it: recommend a dedicated form plugin (for example Fluent Forms or Gravity Forms) when the source form truly depends on conditional logic.', target: 'root' },
      { id: 'floating-labels', name: 'Floating labels', description: 'Labels sit above fields; animated floating labels are not native.', css_fallback: 'Position the label absolutely inside the field group and animate it on focus with the captured offsets and transition, targeting the field group and label classes.', target: 'root' },
      { id: 'custom-checkbox-radio', name: 'Custom checkbox and radio styling', description: 'Native inputs get basic styling only; custom drawn check marks and cards are not controls.', css_fallback: 'Style the input appearance and the checked state on the field class within the field group using the captured colors and sizes.', target: 'main' },
      { id: 'gradient-button', name: 'Gradient submit button', description: 'The submit button background is a flat color, like the Button widget.', css_fallback: 'Write the captured gradient on the form button class.', target: 'button' },
      { id: 'multi-column-precision', name: 'Column layouts beyond field width percent', description: 'Field rows are built only from the width percent of each field; arbitrary grid placement is not possible.', css_fallback: 'Keep widths native; use Custom CSS on the fields wrapper only when the captured layout cannot be reached with widths, and flag it.', target: 'root' }
    ]
  };

  root.__PF_WIDGETS_PART__ = WIDGETS;
})(typeof window !== 'undefined' ? window : globalThis);

/* ==================================================================== */
/* Chunk 4: mapping patterns (card-group, faq, nav) and final assembly. */
/* Patterns are not single widgets: they describe the native structure  */
/* the mapper builds for a captured pattern, reusing real widgets.      */
/* ==================================================================== */
(function (root) {
  'use strict';

  var PATTERNS = {};

  PATTERNS['card-group'] = {
    display_name: 'Card Group (container of cards)',
    menu_path: 'Layout > Container, then one inner container per card',
    pro: false,
    type: 'card-group',
    structure:
      'A flex container (wrap on, gap set) or a grid container holds one inner container per card. Each card container carries its own background, ' +
      'border, radius, shadow and padding, and inside it an Image, Heading, Text Editor and Button in the captured order. Static card grids never use the Loop Grid widget; Loop Grid is only for real CMS or product queries.',
    css_targets: { root: 'selector', inner: 'selector > .e-con-inner', children: 'selector > .e-child' },
    limits: [
      { id: 'equal-height-media', name: 'Equal height media areas with different image ratios', description: 'Native width and object fit get close; mixed ratios still crop differently.', css_fallback: 'Lock the image wrapper with the captured aspect-ratio on the card image selector.', target: 'root' },
      { id: 'whole-card-link', name: 'Whole card clickable with inner buttons', description: 'A container link (HTML tag a) makes the whole card one link; separate inner buttons then conflict.', css_fallback: 'Keep the button native and stretch its link over the card with an ::after overlay rule on the button class, flagged in the report.', target: 'root' },
      { id: 'hover-lift-shadow', name: 'Hover lift with a different shadow', description: 'Containers have hover background, border and shadow states in current versions, but combined transform plus shadow choreography is limited.', css_fallback: 'Write the captured hover transform and shadow as a :hover rule on the card selector.', target: 'root' }
    ]
  };

  PATTERNS['faq'] = {
    display_name: 'FAQ (Accordion or Toggle)',
    menu_path: 'Elements > General > Accordion / Toggle (Nested Accordion is Pro)',
    pro: false,
    type: 'faq',
    widget_types: ['accordion', 'toggle'],
    output: {
      description: 'Accordion renders .elementor-accordion with .elementor-accordion-item blocks: .elementor-tab-title (with .elementor-accordion-icon) and .elementor-tab-content. Toggle renders the same idea with .elementor-toggle-item. Only one Accordion item opens at a time; Toggle items open independently.',
      wrapper_classes: ['elementor-widget', 'elementor-widget-accordion'],
      inner_classes: { item: '.elementor-accordion-item', title: '.elementor-tab-title', content: '.elementor-tab-content', icon: '.elementor-accordion-icon' }
    },
    css_targets: { root: 'selector', main: 'selector .elementor-tab-title', shadow: 'selector' },
    settings: {
      content: [
        { key: 'tabs', label: 'Items (repeater)', type: 'repeater', responsive: false, note: 'Per item: tab_title (text) and tab_content (editor). Toggle uses the same repeater idea.' },
        { key: 'selected_icon', label: 'Closed Icon', type: 'icon', responsive: false },
        { key: 'selected_active_icon', label: 'Open Icon', type: 'icon', responsive: false },
        { key: 'title_html_tag', label: 'Title HTML Tag', type: 'select', values: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div'], responsive: false },
        { key: 'faq_schema', label: 'FAQ Schema (Accordion)', type: 'switcher', responsive: false, note: 'Outputs FAQPage structured data when on.' }
      ],
      style: [
        { key: 'border_width', label: 'Border Width', type: 'slider', unit: 'px', responsive: true, note: 'Accordion group: border width and border color around items.' },
        { key: 'border_color', label: 'Border Color', type: 'color', responsive: false },
        { key: 'title_background', label: 'Title Background', type: 'color', responsive: false, note: 'Title group: background, color, active color, typography and padding.' },
        { key: 'title_color', label: 'Title Color', type: 'color', responsive: false },
        { key: 'tab_active_color', label: 'Title Active Color', type: 'color', responsive: false },
        { key: 'title_typography', label: 'Title Typography', type: 'typography group', responsive: true },
        { key: 'icon_align', label: 'Icon Alignment', type: 'select', values: ['left', 'right'], responsive: false, note: 'Icon group: alignment, color, active color and spacing.' },
        { key: 'content_background', label: 'Content Background', type: 'color', responsive: false, note: 'Content group: background, color, typography and padding.' },
        { key: 'content_typography', label: 'Content Typography', type: 'typography group', responsive: true }
      ],
      advanced: 'common'
    },
    limits: [
      { id: 'numbered-items', name: 'Numbered or lettered items', description: 'Titles are plain text; automatic numbering badges are not a control.', css_fallback: 'Use CSS counters on the accordion item titles with the captured badge styling.', target: 'main' },
      { id: 'custom-open-animation', name: 'Custom open and close animation timing', description: 'The slide animation is built in and not configurable.', css_fallback: 'Flag it: the native animation stays; only icon rotation and color transitions can be tuned with CSS on the title and icon classes.', target: 'main' }
    ]
  };

  PATTERNS['nav'] = {
    display_name: 'Nav Menu (Elementor Pro) in a Theme Builder Header',
    menu_path: 'Elements > Pro > Nav Menu (placed in Theme Builder > Header)',
    pro: true,
    type: 'nav-menu',
    output: {
      description: 'Renders nav.elementor-nav-menu__container with ul.elementor-nav-menu inside .elementor-widget-nav-menu. Top level items are li.menu-item with anchors; submenus are ul.sub-menu shown on hover or click. The mobile toggle renders .elementor-menu-toggle and the dropdown panel gets .elementor-nav-menu--dropdown.',
      wrapper_classes: ['elementor-widget', 'elementor-widget-nav-menu'],
      inner_classes: { menu: '.elementor-nav-menu', item_link: '.elementor-item', submenu: '.sub-menu', toggle: '.elementor-menu-toggle', dropdown: '.elementor-nav-menu--dropdown' }
    },
    css_targets: { root: 'selector', main: 'selector .elementor-item', shadow: 'selector' },
    settings: {
      content: [
        { key: 'menu', label: 'Menu', type: 'select', responsive: false, note: 'Chooses an existing WordPress menu (Appearance, Menus). The menu itself is rebuilt in WordPress, not inside the widget.' },
        { key: 'layout', label: 'Layout', type: 'select', values: ['horizontal', 'vertical', 'dropdown'], responsive: true },
        { key: 'align_items', label: 'Align', type: 'select', values: ['left', 'center', 'right', 'stretch'], responsive: true },
        { key: 'pointer', label: 'Pointer (hover effect)', type: 'select', values: ['none', 'underline', 'overline', 'double-line', 'framed', 'background', 'text'], responsive: false },
        { key: 'animation_line', label: 'Pointer Animation', type: 'select', values: ['fade', 'slide', 'grow', 'drop-in', 'drop-out', 'none'], responsive: false, note: 'Animation select changes with the pointer type (line, framed, background variants).' },
        { key: 'submenu_icon', label: 'Submenu Indicator', type: 'select', values: ['classic', 'chevron', 'angle', 'plus', 'none'], responsive: false },
        { key: 'dropdown', label: 'Mobile Dropdown Breakpoint', type: 'select', values: ['tablet', 'mobile', 'none'], responsive: false, note: 'Below this breakpoint the menu collapses behind the toggle. Key mobile_dropdown_breakpoint in some versions.' },
        { key: 'full_width', label: 'Full Width Dropdown', type: 'switcher', responsive: false, note: 'Stretches the mobile dropdown panel to the full header width.' },
        { key: 'toggle_align', label: 'Toggle Alignment', type: 'select', values: ['left', 'center', 'right'], responsive: true }
      ],
      style: [
        { key: 'text_color_menu', label: 'Text Color', type: 'color', responsive: false, note: 'Main menu group: text color, hover color, active color and typography.' },
        { key: 'text_color_menu_hover', label: 'Text Color Hover', type: 'color', responsive: false },
        { key: 'text_color_menu_active', label: 'Text Color Active', type: 'color', responsive: false },
        { key: 'typography_menu', label: 'Menu Typography', type: 'typography group', responsive: true },
        { key: 'pointer_color_menu', label: 'Pointer Color', type: 'color', responsive: false, note: 'Pointer group: color, hover color, width for line pointers.' },
        { key: 'distance_from_menu', label: 'Pointer Width / spacing group', type: 'slider', responsive: true, note: 'Horizontal and vertical padding of menu items live here as menu_item_padding dimensions.' },
        { key: 'background_color_dropdown', label: 'Dropdown Background Color', type: 'color', responsive: false, note: 'Dropdown group: background, text colors for normal, hover and active, typography, border, shadow and item padding.' },
        { key: 'toggle_color', label: 'Toggle Color', type: 'color', responsive: false, note: 'Toggle group: color, hover color, background and border radius of the hamburger button.' }
      ],
      advanced: 'common'
    },
    mega_menu:
      'Elementor Pro Nav Menu submenus are simple dropdown lists. A true mega menu (multi column panel with images and widgets) is built either as a container based dropdown: ' +
      'a hidden container styled as the panel and shown on hover with Custom CSS or Motion Effects, or as an Elementor Popup opened by the menu item (Popups are Pro, trigger set to hover or click). ' +
      'The Build Prompt states which approach matches the captured structure and lists the panel containers to build.',
    limits: [
      { id: 'mega-menu-native', name: 'Mega menu panels', description: 'No native mega menu content inside Nav Menu submenus.', css_fallback: 'Build the panel as containers or a Popup as described in the mega menu note; Custom CSS only handles show and hide behaviour and panel positioning.', target: 'root' },
      { id: 'per-item-styling', name: 'Different styling for one menu item (for example a CTA item)', description: 'Menu item colors are global.', css_fallback: 'Give the WordPress menu item a CSS class in Appearance, Menus, then target that class on the item anchor with the captured colors and padding.', target: 'main' },
      { id: 'hover-intent', name: 'Hover intent delays and bridge areas', description: 'Dropdown timing follows the browser and the widget defaults.', css_fallback: 'Add transition-delay and an invisible bridge via ::before on the parent item with the captured values; flag that behaviour still differs slightly from JavaScript driven menus.', target: 'main' }
    ]
  };

  /* ---------------- Final assembly ---------------- */
  var PF_KNOWLEDGE = {
    version: '0.0.02',
    PLATFORM: root.__PF_PLATFORM__,
    BREAKPOINTS: root.__PF_BREAKPOINTS__,
    CONTAINER: root.__PF_CONTAINER__,
    WIDGETS: root.__PF_WIDGETS_PART__,
    PATTERNS: PATTERNS,
    widgetForType: {
      'heading': 'heading',
      'text': 'text-editor',
      'image': 'image',
      'button': 'button',
      'link': 'button',
      'video': 'video',
      'list': 'icon-list',
      'divider': 'divider',
      'spacer': 'spacer',
      'form': 'form',
      'faq': 'faq',
      'nav': 'nav',
      'card-group': 'card-group',
      'card': 'container',
      'hero': 'container',
      'header': 'container',
      'footer': 'container',
      'section': 'container',
      'container': 'container',
      'generic': 'container'
    }
  };

  root.PF_KNOWLEDGE = PF_KNOWLEDGE;
  delete root.__PF_PLATFORM__;
  delete root.__PF_BREAKPOINTS__;
  delete root.__PF_CONTAINER__;
  delete root.__PF_WIDGETS_PART__;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PF_KNOWLEDGE;
  }
})(typeof window !== 'undefined' ? window : globalThis);

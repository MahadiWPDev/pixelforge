'use strict';
/* PF7-052 (0.0.47): Elementor v4 Atomic INCLUDED.
 * Owner decision 2026-12-14 reverses the 2026-12-13
 * Atomic exclusion. Brain decides classic vs Atomic per
 * element/section: classic Elementor/Pro first, Atomic
 * Builder when classic cannot reach the design. Prompt
 * is a mixer of both models. Atomic facts below are
 * extracted knowledge (widget names, setting concepts)
 * from Brain Core (23 atomic e- widgets registered on
 * Global Transport, e_atomic_elements active in
 * Elementor 4.4) and Pro zip study; no licensed code.
 * HTML widget stays blacklisted. Same widget order:
 * native element first, content basic, settings fully,
 * Custom CSS only at a named limitation. */
(function (root) {
  var ATOMIC_WIDGETS = [
    ['e-heading', 'Heading', 'heading'],
    ['e-paragraph', 'Paragraph', 'text-editor'],
    ['e-button', 'Button', 'button'],
    ['e-image', 'Image', 'image'],
    ['e-svg', 'SVG', 'icon'],
    ['e-divider', 'Divider', 'divider'],
    ['e-youtube', 'YouTube', 'video'],
    ['e-self-hosted-video', 'Video', 'video'],
    ['e-google-maps', 'Google Maps', 'google_maps'],
    ['e-component', 'Component', null],
    ['e-form-input', 'Input', 'form'],
    ['e-form-textarea', 'Text area', 'form'],
    ['e-form-select', 'Select', 'form'],
    ['e-form-checkbox', 'Checkbox', 'form'],
    ['e-form-radio-button', 'Radio button', 'form'],
    ['e-form-date-picker', 'Date picker', 'form'],
    ['e-form-time-picker', 'Time picker', 'form'],
    ['e-form-file-upload', 'File Upload', 'form'],
    ['e-form-label', 'Label', 'form'],
    ['e-form-hidden', 'Hidden', 'form'],
    ['e-form-honeypot', 'Honeypot', 'form'],
    ['e-form-recaptcha-score', 'Score-based reCAPTCHA',
      'form'],
    ['e-form-submit-button', 'Submit button', 'form']
  ];
  var ATOMIC_SLUGS = {};
  ATOMIC_WIDGETS.forEach(function (w) {
    ATOMIC_SLUGS[w[0]] = { slug: w[0], title: w[1],
      classic: w[2] };
  });

  /* 30 unique video techniques (2026-12-14 playlist +
   * owner videos, deduped). Each: id, name, source,
   * appliesWhen signals, instruction. Wired into prompt
   * per section only when its signal matches, so detail
   * is present where it matters, never blanket bloat. */
  var TECHNIQUES = [
    [1, 'Align Content only with Wrap on', 'lelqx2No7xQ',
      ['wrap'],
      'container Wrap on plus measured align-content ' +
      'distributes wrapped lines; never state ' +
      'align-content alone, it does nothing without Wrap'],
    [2, 'Button row inner container', 'lelqx2No7xQ',
      ['button-row'],
      'two buttons side by side get ONE inner horizontal ' +
      'container for the row (gap/justify/align there); ' +
      'the one justified extra container, no wrappers ' +
      'elsewhere'],
    [3, 'Header direction first', 'pbZk9AAdSM0',
      ['header'],
      'set header parent direction vertical before ' +
      'dropping nested containers; min-height gives ' +
      'justify/align room; justify end pushes buttons ' +
      'right without margin hacks'],
    [4, 'Popup three-layer publish model', 'kt1AjiaDiIM',
      ['popup'],
      'state Conditions (where), Triggers (load delay, ' +
      'scroll, click, inactivity, exit intent) and ' +
      'Advanced Rules (show count, source, URL) as three ' +
      'separate layers; side nav is a popup, fit height, ' +
      'measured width, slide entrance/exit duration; ' +
      'trigger Not Detected if unmeasured, never guessed'],
    [5, 'Display Conditions vs Hide On', '_rVy_FDjvt4',
      ['visibility'],
      'distinguish context hiding (Pro Display ' +
      'Conditions, Advanced > Layout: homepage only, ' +
      'logged in, date) from device hiding (Hide On ' +
      'tablet/mobile); state which matches, Not ' +
      'Detected if unsure'],
    [6, 'Radial gradient hero', 'qTw-HvYF-DM',
      ['gradient'],
      'state gradient type linear or radial, angle or ' +
      'centre position and stops measured; radial darker ' +
      'outside lighter centre draws eye to middle; never ' +
      'default radial to linear'],
    [7, 'Motion Effects native route', 'qTw-HvYF-DM',
      ['motion'],
      'map measured scroll/mouse motion to Pro Motion ' +
      'Effects first (scrolling vertical, blur, ' +
      'transparency, mouse track) with measured speed; ' +
      'Custom CSS keyframes only when no Motion Effects ' +
      'setting expresses it; sticky lives in same ' +
      'Advanced area'],
    [8, 'Transform Offset depth', 'qTw-HvYF-DM',
      ['offset'],
      'offset image over coloured box: Transform > ' +
      'Offset X/Y px native route before negative ' +
      'margin; text/box shadow exact measured values'],
    [9, 'Transparent header over hero', 'yhQj1xYxm2E',
      ['header'],
      'transparent header overlapping hero: state ' +
      'transparent background, measured z-index, sticky ' +
      'on/off as measured (not assumed sticky), hero top ' +
      'padding compensation so content is not hidden'],
    [10, 'Background slideshow Ken Burns', 'yhQj1xYxm2E',
      ['slideshow'],
      'background slideshow: images, duration, Ken Burns ' +
      'on/off, overlay colour plus opacity, attachment ' +
      'fixed/scroll, overlay gradient stops; check fixed ' +
      'attachment on mobile, it often breaks there'],
    [11, 'Sequence entrance delays 50ms steps',
      'yhQj1xYxm2E', ['entrance'],
      'entrance delays in arithmetic sequence (50, 100, ' +
      '150ms steps) state step ms and element order so ' +
      'builder reproduces the sequence, fast duration'],
    [12, 'Slider settings complete set', 'yhQj1xYxm2E',
      ['carousel'],
      'carousel line carries autoplay interval ms, ' +
      'infinite loop, pause on hover/interaction, arrows ' +
      'vs dots, slides to show; measured or Not ' +
      'Detected, never assumed'],
    [13, 'Theme Builder template type', 'pKdFpoprS98',
      ['template'],
      'shop/product/archive/single/404 source names the ' +
      'Theme Builder template type to build, not a ' +
      'normal page; header/footer/popup are separate ' +
      'kit parts'],
    [14, 'Navigator and History verify', 'QaH1xpoX5C4',
      ['verify'],
      'verify tree in Navigator against BUILD SPEC ' +
      'container count, rename sections to prompt names; ' +
      'History revision before risky edits'],
    [15, 'Space and colour cohesiveness', 'qTw-HvYF-DM',
      ['tokens'],
      'premium look from generous measured padding and ' +
      'few hero elements; two to three brand colours ' +
      'reused everywhere including text; flag stray ' +
      'colours outside the measured dominant set'],
    [16, 'CPT plus ACF field group', 'hrqlFLOl7YY',
      ['dynamic'],
      'repeating structured cards offer the dynamic ' +
      'route: Custom Post Type plus ACF field group ' +
      '(location rule post type equals X) with named ' +
      'fields and types; static build stays default for ' +
      'one-off sections, dynamic never forced'],
    [17, 'Dynamic tag Before After Fallback',
      'hrqlFLOl7YY', ['dynamic'],
      'bind widget content by exact ACF field key via ' +
      'Dynamic Tags; state Before text, After text and ' +
      'Fallback measured around the value; never ' +
      'hard-code a value that repeats per item'],
    [18, 'Relationship query limitation', 'hrqlFLOl7YY',
      ['dynamic'],
      'related items from an ACF Relationship field: ' +
      'Elementor Pro query alone cannot filter to that ' +
      'field, named limitation with Advanced Queries ' +
      'addon route (one addon only) or manual step; ' +
      'field name copied exact or it silently shows ' +
      'nothing'],
    [19, 'Loop Item plus Loop Grid', 'hrqlFLOl7YY',
      ['loop'],
      'data cards route is Loop Item template (dynamic ' +
      'image, title, link, hover) plus Loop Grid/Posts ' +
      'query with measured columns and gap; Loop ' +
      'Carousel for data carousel; static Grid only for ' +
      'fixed one-off content'],
    [20, 'Single and archive template reuse',
      'hrqlFLOl7YY', ['template'],
      'single-item source names Single template plus ' +
      'condition post type; archive reuses archive ' +
      'template and changes only the widget query'],
    [21, 'Synchronized slider system', 'B5LJtXf6QTY',
      ['synced'],
      'one carousel drives background, heading stack, ' +
      'paragraph stack, button stack and indicators; ' +
      'counts must match; native Elementor cannot sync ' +
      'separate widgets, class hooks plus custom JS is ' +
      'the named limitation, background interval off so ' +
      'it changes only on slide change'],
    [22, 'Testimonial Carousel as card carousel',
      'B5LJtXf6QTY', ['carousel'],
      'card carousel route: Testimonial Carousel widget ' +
      'first, slides basic, slides-per-view and custom ' +
      'track width and space between in settings, ' +
      'autoplay/loop settings; Custom CSS only for ' +
      'active-card height, peek and overlay limitation ' +
      'with measured values'],
    [23, 'Custom arrow buttons', 'B5LJtXf6QTY',
      ['carousel'],
      'measured custom arrows build as icon-only round ' +
      'buttons at measured size/shape/position with ' +
      'class hooks slider-left/slider-right plus JS ' +
      'limitation named; native arrows hidden; mobile ' +
      'absolute position per device'],
    [24, 'Changing text stacks', 'B5LJtXf6QTY',
      ['synced'],
      'each changing text type its own overflow-hidden ' +
      'stack container, shared class, transition speed ' +
      'per type in ms, text shadow measured over ' +
      'background; indicators justify space-between, ' +
      'mobile indicator row absolute bottom centre'],
    [25, 'Responsive first item before duplicating',
      'B5LJtXf6QTY', ['duplicate'],
      'finish first card/slide/item desktop, tablet and ' +
      'mobile, verify, then duplicate and change content ' +
      'only; measured intermediate breakpoint gets ' +
      'scoped media query CSS on the container'],
    [26, 'Decorative keyframe loop', 'jrfL1bzPg5Q',
      ['decoration'],
      'decorative absolute image: exact offsets incl. ' +
      'negative bleed, z-index, named pf- keyframe loop ' +
      'in that image widget Advanced > Custom CSS, ' +
      'transform/opacity only, prefers-reduced-motion, ' +
      'never HTML widget'],
    [27, 'Button centred in input by transform',
      'jrfL1bzPg5Q', ['form'],
      'button inside input: absolute right offset, top ' +
      '50 percent, Transform Offset Y minus 50 percent ' +
      'centres it; settings first (Advanced Positioning, ' +
      'Transform), CSS only at limitation, per device'],
    [28, 'Tabs styling order', 'jrfL1bzPg5Q', ['tabs'],
      'Tabs widget first, titles/icons basic, Style gap ' +
      'between tabs and distance from content, ' +
      'transparent normal/active/hover backgrounds, then ' +
      'one scoped class CSS for remaining look; content ' +
      'wrapper duplicated across tabs, text only changed'],
    [29, 'Hover transition duration state',
      'dGndiT8vWPY', ['hover'],
      'hover carries its own measured transition-' +
      'duration ms and easing with the hover values, ' +
      'never one blanket duration'],
    [30, 'Reusable pre-title and checkpoints',
      'dGndiT8vWPY', ['reuse'],
      'repeated eyebrow/pre-title built once, saved as ' +
      'template/global widget or reusable component, ' +
      'inserted everywhere text only changed; save/' +
      'publish checkpoint after each verified section']
  ];

  function signalsOf(section, rootComp) {
    var s = {};
    var name = String((section &&
      (section.suggested_name || section.name)) || '')
      .toLowerCase();
    var type = String((section && section.type) || '')
      .toLowerCase();
    var hay = name + ' ' + type;
    var text = '';
    var counts = { button: 0, image: 0, heading: 0,
      form: 0, card: 0 };
    var styles = [];
    (function walk(c, depth) {
      if (!c || depth > 8) return;
      hay += ' ' + String(c.tag || '') + ' ' +
        (c.class_names || []).join(' ');
      if (c.text) text += ' ' + c.text;
      var st = c.styles || {};
      Object.keys(st).forEach(function (k) {
        styles.push(k + ':' + st[k]);
      });
      if (c.tag === 'button' || c.type === 'button') {
        counts.button++;
      }
      if (c.tag === 'img' || c.type === 'image') {
        counts.image++;
      }
      if (/^h[1-6]$/.test(c.tag || '')) counts.heading++;
      if (c.tag === 'form' || c.type === 'form' ||
          c.tag === 'input') counts.form++;
      if (c.type === 'card') counts.card++;
      (c.children || []).forEach(function (k) {
        walk(k, depth + 1);
      });
    })(rootComp, 0);
    hay = hay.toLowerCase();
    var css = styles.join(';').toLowerCase();
    if (/flex-wrap:\s*wrap/.test(css)) s.wrap = true;
    if (counts.button >= 2) s['button-row'] = true;
    if (type === 'header' || /header/.test(name)) {
      s.header = true;
    }
    if (/popup|modal|offcanvas|off-canvas|drawer/.test(hay)) {
      s.popup = true;
    }
    s.visibility = true;
    if (/gradient/.test(css)) s.gradient = true;
    if (/animation|transition|transform/.test(css) ||
        /motion|parallax|scroll/.test(hay)) s.motion = true;
    if (/position:\s*absolute/.test(css)) {
      s.offset = true; s.decoration = true;
    }
    if (/slideshow|kenburns|ken-burns/.test(hay)) {
      s.slideshow = true;
    }
    if (/animation/.test(css)) s.entrance = true;
    if (/carousel|slider|swiper|slick/.test(hay)) {
      s.carousel = true;
    }
    if (/shop|product|archive|single|404/.test(hay)) {
      s.template = true;
    }
    s.verify = true; s.tokens = true;
    if (counts.card >= 3) {
      s.dynamic = true; s.loop = true; s.duplicate = true;
    }
    if (/sync/.test(hay)) s.synced = true;
    if (counts.form) s.form = true;
    if (/tabs|tab-/.test(hay)) s.tabs = true;
    s.hover = true; s.reuse = true;
    return s;
  }

  /* Brain decision: classic first; Atomic when a named
   * classic limitation signal is present. */
  function decideModel(section, rootComp) {
    var s = signalsOf(section, rootComp);
    var reasons = [];
    if (s.synced) {
      reasons.push('synchronized slider sync is beyond ' +
        'classic widget settings; Atomic Interactions ' +
        'or class hooks plus JS');
    }
    if (s.form) {
      reasons.push('composable atomic form fields ' +
        '(e-form-*) express per-field layout classic ' +
        'Form widget cannot');
    }
    if (s.dynamic && s.loop) {
      reasons.push('repeated data cards suit Atomic ' +
        'component plus loop/global classes for exact ' +
        'reuse');
    }
    var atomic = reasons.length > 0;
    return {
      model: atomic ? 'atomic' : 'classic',
      signals: s,
      reasons: reasons,
      rule: 'classic Elementor/Pro first; enable ' +
        'Atomic Builder only where classic settings ' +
        'cannot reach the measured design'
    };
  }

  function techniqueLines(section, rootComp, model) {
    var s = signalsOf(section, rootComp);
    var lines = [];
    TECHNIQUES.forEach(function (t) {
      var hit = t[3].some(function (sig) { return s[sig]; });
      if (!hit) return;
      lines.push('- Technique ' + t[0] + ' (' + t[1] +
        ', video ' + t[2] + '): ' + t[4] + '.');
    });
    return lines;
  }

  /* Two brains (owner steer 2026-12-14): Classic Brain
   * and Atomic Brain, shared capture/measurement core,
   * separate decision/prompt layers, two separate
   * self-contained prompts. */
  function classicBrainLines(section, rootComp) {
    var d = decideModel(section, rootComp);
    return [
      '- CLASSIC BRAIN DECISION: build this section ' +
        'with classic Elementor/Pro widgets and classic ' +
        'containers only. Native widget first, content ' +
        'basic, Elementor settings fully (size, margin, ' +
        'padding, gap, alignment, typography, ' +
        'background, per-corner radius, responsive per ' +
        'device), Custom CSS only at a named limitation ' +
        'in Advanced > Custom CSS, selector-scoped. ' +
        'HTML widget blacklisted.' +
        (d.reasons.length
          ? ' Classic limitation signal measured here ' +
            '(solve inside this prompt with the stated ' +
            'classic route or scoped Custom CSS/JS ' +
            'limitation route, named per element).'
          : ' No classic limitation signal measured; ' +
            'classic settings reach this design.')
    ];
  }
  function atomicBrainLines(section, rootComp) {
    var d = decideModel(section, rootComp);
    return [
      '- ATOMIC BRAIN DECISION: build this section ' +
        'with Atomic Builder elements only (enable ' +
        'Atomic Editor). Atomic element first, content ' +
        'basic, atomic settings and global class fully ' +
        'at measured values (size, margin, padding, ' +
        'gap, alignment, typography, background, ' +
        'per-corner radius, responsive per device), ' +
        'variables for measured tokens, components for ' +
        'repeated blocks, Interactions for measured ' +
        'triggers, Custom CSS only at a named ' +
        'limitation. HTML widget blacklisted.' +
        (d.reasons.length
          ? ' Atomic advantage here: ' +
            d.reasons.join('; ') + '.'
          : ' Atomic route chosen by builder for this ' +
            'prompt; build every measured value with ' +
            'Atomic elements and global classes.'),
      '- Atomic equivalents (Brain Core 23 atomic ' +
        'widgets): heading e-heading, paragraph ' +
        'e-paragraph, button e-button, image e-image, ' +
        'icon e-svg, divider e-divider, video e-youtube ' +
        '/ e-self-hosted-video, map e-google-maps, ' +
        'repeated block e-component, form fields ' +
        'e-form-input, e-form-textarea, e-form-select, ' +
        'e-form-checkbox, e-form-radio-button, ' +
        'e-form-date-picker, e-form-time-picker, ' +
        'e-form-file-upload, e-form-label, ' +
        'e-form-hidden, e-form-honeypot, ' +
        'e-form-recaptcha-score, e-form-submit-button. ' +
        'Layout: div-block/flexbox atomic containers, ' +
        'global classes for repeated styles, variables ' +
        'for colours/fonts/spacing, components, ' +
        'Interactions tab (page load, scroll, hover, ' +
        'click).',
      '- Global classes/variables from measured ' +
        'tokens: one global class per repeated card/' +
        'button/heading pattern with measured padding, ' +
        'gap, radius per corner, typography; variables ' +
        'hold brand colours, font sizes, spacing scale.'
    ];
  }
  function mixerLines(section, rootComp, model) {
    if (model === 'classic') {
      return classicBrainLines(section, rootComp);
    }
    if (model === 'atomic') {
      return atomicBrainLines(section, rootComp);
    }
    var d = decideModel(section, rootComp);
    var lines = [];
    lines.push('- MODEL DECISION (classic + Atomic ' +
      'mixer, PF7-052): build this section with ' +
      (d.model === 'atomic'
        ? 'Atomic Builder elements'
        : 'classic Elementor/Pro widgets') +
      '. Rule: ' + d.rule + '.' +
      (d.reasons.length
        ? ' Atomic reason: ' + d.reasons.join('; ') + '.'
        : ' No classic limitation signal measured in ' +
          'this section, so classic route stands; if a ' +
          'setting cannot reach the measured design ' +
          'while building, switch that element to its ' +
          'Atomic equivalent below and state the ' +
          'limitation, never approximate.'));
    lines.push('- Atomic equivalents when needed ' +
      '(Brain Core 23 atomic widgets): e-heading, ' +
      'e-paragraph, e-button, e-image, e-svg, ' +
      'e-divider, e-youtube, e-self-hosted-video, ' +
      'e-google-maps, e-component, atomic form fields ' +
      'e-form-input, e-form-textarea, e-form-select, ' +
      'e-form-checkbox, e-form-radio-button, ' +
      'e-form-date-picker, e-form-time-picker, ' +
      'e-form-file-upload, e-form-label, e-form-hidden, ' +
      'e-form-honeypot, e-form-recaptcha-score, ' +
      'e-form-submit-button. Atomic structure differs: ' +
      'div-block/flexbox atomic layout, global classes ' +
      'for repeated styles, variables for measured ' +
      'colours/fonts/spacing tokens, components for ' +
      'repeated blocks, Interactions tab for page-load/' +
      'scroll/hover/click triggers. Same order: atomic ' +
      'element first, content basic, atomic settings ' +
      'and global class fully at measured values, ' +
      'Custom CSS only at a named limitation. HTML ' +
      'widget stays blacklisted in both models.');
    lines.push('- Global classes/variables from measured ' +
      'tokens: create one global class per repeated ' +
      'card/button/heading pattern with the measured ' +
      'padding, gap, radius per corner and typography; ' +
      'variables hold the measured brand colours, font ' +
      'sizes and spacing scale; change the class once, ' +
      'every instance follows. Component for a repeated ' +
      'block whose content changes per instance.');
    return lines;
  }

  var VISUAL_METHOD = [
    '- VISUAL WORKING METHOD (how Muse works, follow ' +
      'it): open the reference site, screenshot the ' +
      'whole page, examine each section visually ' +
      '(heading size, text side, image side, gap, ' +
      'colour, corner radius), measure from CSS ' +
      '(animation ms, spacing, typography), build with ' +
      'native widgets/elements settings first, Custom ' +
      'CSS only at a named limitation in Advanced, ' +
      'screenshot reference and rebuilt at the same ' +
      'width, compare side by side and by pixel diff, ' +
      'fix every mismatch, repeat per section before ' +
      'moving on. Detail is never shrunk to make the ' +
      'prompt smaller; every measured detail stays, ' +
      'section-wise copy is the delivery answer.'
  ];

  var api = {
    ATOMIC_WIDGETS: ATOMIC_WIDGETS,
    ATOMIC_SLUGS: ATOMIC_SLUGS,
    TECHNIQUES: TECHNIQUES,
    signalsOf: signalsOf,
    decideModel: decideModel,
    techniqueLines: techniqueLines,
    mixerLines: mixerLines,
    classicBrainLines: classicBrainLines,
    atomicBrainLines: atomicBrainLines,
    VISUAL_METHOD: VISUAL_METHOD
  };
  root.PixelForgeAtomicMixer = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window :
  (typeof globalThis !== 'undefined' ? globalThis : this));

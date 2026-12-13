/*
 * PixelForge Brain architect (PF7-045, owner order
 * 2026-12-13): the extension thinks like a third-person
 * designer standing between the reference site and
 * Elementor. For every section it states the structure
 * tree it decided, the exact widget counts, where native
 * Elementor stops (limitation analysis) with ready
 * scoped Custom CSS for that widget Advanced tab, the
 * lightweight decisions, and animation smoothness at the
 * measured timing. Knowledge basis: decision playbook
 * (PF7-040), structure playbook (PF7-041) and
 * YouTube-learned craft (PF7-042/043/044).
 *
 * PF7-046 (cloning plan Phase 1, owner addition
 * 2026-12-13): the brain itself is updated per the
 * cloning-100 plan. It thinks in the plan phases
 * (measure, decide structure, build with the verify
 * loop, knowledge compounds, proof standard) around one
 * canonical Design Blueprint, and follows the owner
 * brain thinking example: third-person designer
 * thinking, section structure counts, limitation CSS,
 * minimal code, smooth animation.
 *
 * Pure text shaping from the mapped section record:
 * no DOM, no network, no clicks. A value not captured
 * is Not Detected, never invented. No em dashes emitted.
 */
(function (root) {
  'use strict';

  function walk(comp, fn, seen) {
    if (!comp || typeof comp !== 'object') return;
    seen = seen || [];
    if (seen.indexOf(comp) !== -1) return;
    seen.push(comp);
    fn(comp);
    (comp.children || []).forEach(function (c) {
      walk(c, fn, seen);
    });
  }

  function textOf(comp) {
    return String((comp && comp.text) || '')
      .replace(/\s+/g, ' ').trim().slice(0, 60);
  }

  function isHeading(c) {
    return c.type === 'heading' ||
      /^h[1-6]$/.test(c.tag || '');
  }
  function isParagraph(c) {
    return c.tag === 'p' || c.type === 'paragraph' ||
      c.type === 'text';
  }
  function isButton(c) {
    if (c.type === 'button' || c.tag === 'button') return true;
    return c.tag === 'a' &&
      /btn|button|cta/.test((c.class_names || [])
        .join(' ').toLowerCase());
  }
  function isImage(c) {
    return c.type === 'image' || c.tag === 'img' ||
      !!(c.media && (c.media.src || c.media.current_src));
  }
  function isCard(c) {
    return c.type === 'card' ||
      /(^|[-_ ])(card|review-card|service-card)([-_ ]|$)/.test(
        (c.class_names || []).join(' ').toLowerCase());
  }

  /* Exact counts from the captured tree, deduplicated by
   * node identity and id. Paragraphs are built with the
   * Text Editor widget, so paragraph count and text
   * editor count are the same decision stated both ways.
   * Mapped widget decisions can raise a count (for
   * example a blockquote mapped to text-editor) but
   * never lower the captured count. */
  function countsOf(mapped, structure) {
    var section = (mapped && mapped.section) || {};
    var rootComp = section.root || {};
    var counts = { headings: 0, paragraphs: 0,
      text_editors: 0, buttons: 0, cards: 0,
      image_widgets: 0, links: 0, icons: 0 };
    var seenIds = {};
    walk(rootComp, function (c) {
      if (c === rootComp) return;
      if (c.id) {
        if (seenIds[c.id]) return;
        seenIds[c.id] = true;
      }
      if (isHeading(c)) counts.headings++;
      else if (isParagraph(c)) counts.paragraphs++;
      if (isButton(c)) counts.buttons++;
      if (isCard(c)) counts.cards++;
      if (isImage(c)) counts.image_widgets++;
      if (c.tag === 'a' && !isButton(c)) counts.links++;
      if (c.type === 'icon' || c.tag === 'svg' ||
          c.tag === 'i') counts.icons++;
    });
    var mappedTextEditors = ((mapped &&
      mapped.elements) || []).filter(function (el) {
      return (el.widgetKey || el.widget) ===
        'text-editor';
    }).length;
    counts.text_editors = Math.max(counts.paragraphs,
      mappedTextEditors);
    if (structure && structure.kind === 'grid' &&
        typeof structure.cards === 'number') {
      counts.cards = Math.max(counts.cards,
        structure.cards);
    }
    var structural = structure &&
      typeof structure.structural_containers === 'number'
      ? structure.structural_containers : 1;
    counts.structural_containers = structural;
    counts.containers = structural + counts.cards;
    counts.total_widgets = counts.headings +
      counts.text_editors + counts.buttons +
      counts.image_widgets;
    return counts;
  }

  function structureOf(mapped, structure) {
    if (structure && structure.kind) return structure;
    var counts = countsOf(mapped, null);
    if (counts.cards >= 3) {
      return { kind: 'grid', cards: counts.cards,
        structural_containers: 2,
        tree: '1 parent container > heading first ' +
          'directly inside the same parent + 1 Grid ' +
          'container directly inside the parent > ' +
          counts.cards + ' card containers inside ' +
          'the grid' };
    }
    return { kind: 'single', structural_containers: 1,
      tree: '1 mother container only, content directly ' +
        'inside it, no child containers, no wrapper' };
  }

  /* Limitation analysis: every mapped gap is a place
   * where native Elementor settings stop. The brain
   * names the element, why native stops, and gives the
   * ready scoped CSS for that element Advanced tab.
   * No gaps means native covers the measured design. */
  function limitationsOf(mapped) {
    var out = [];
    function add(gap, where) {
      if (!gap) return;
      out.push({ name: gap.name || 'measured gap',
        reason: gap.reason ||
          'no native setting reaches the measured look',
        css: gap.css || null, where: where });
    }
    var container = (mapped && mapped.container) || {};
    (container.gaps || []).forEach(function (g) {
      add(g, 'section mother container');
    });
    ((mapped && mapped.elements) || []).forEach(
      function (el) {
        var where = (el.title || el.widgetKey ||
          'element') +
          (textOf(el.comp) ? ' "' + textOf(el.comp) + '"'
            : '');
        (el.gaps || []).forEach(function (g) {
          add(g, where + ' widget');
        });
      });
    return out;
  }

  function animationOf(mapped) {
    var section = (mapped && mapped.section) || {};
    var timings = [];
    var easings = [];
    walk(section.root || {}, function (c) {
      var st = c.styles || {};
      ['transition-duration', 'animation-duration']
        .forEach(function (k) {
          var v = st[k];
          if (v && v !== '0s' && v !== '0ms' &&
              timings.indexOf(v) === -1) timings.push(v);
        });
      ['transition-timing-function',
       'animation-timing-function'].forEach(function (k) {
        var v = st[k];
        if (v && v !== 'ease' &&
            easings.indexOf(v) === -1) easings.push(v);
      });
    });
    return { timings: timings, easings: easings };
  }

  /* Image brain (owner addition 2026-12-13): every
   * image stated with full resolution AND displayed
   * box px, plus its margin and padding on all sides
   * and position inside the section, so the builder
   * places it exactly and never stretches it. */
  function imageBrainLines(mapped) {
    var section = (mapped && mapped.section) || {};
    var rootComp = section.root || {};
    var rootBox = rootComp.bbox || {};
    var images = [];
    var seenIds = {};
    walk(rootComp, function (c) {
      if (c === rootComp || !isImage(c)) return;
      if (c.id) {
        if (seenIds[c.id]) return;
        seenIds[c.id] = true;
      }
      images.push(c);
    });
    if (!images.length) {
      return ['- Image brain: no image measured in ' +
        'this section.'];
    }
    var lines = ['- Image brain (full resolution and ' +
      'displayed box, margin and padding every side):'];
    images.forEach(function (img, i) {
      var media = img.media || {};
      var intr = media.intrinsic || {};
      var fullW = intr.width || media.intrinsic_width ||
        null;
      var fullH = intr.height ||
        media.intrinsic_height || null;
      var box = img.bbox || {};
      var st = img.styles || {};
      function side(prefix) {
        return ['top', 'right', 'bottom', 'left'].map(
          function (k) {
            return k + ' ' +
              (st[prefix + '-' + k] || 'Not Detected');
          }).join(', ');
      }
      var offsetTop = typeof box.y === 'number' &&
        typeof rootBox.y === 'number'
        ? Math.round(box.y - rootBox.y) + 'px'
        : 'Not Detected';
      var offsetLeft = typeof box.x === 'number' &&
        typeof rootBox.x === 'number'
        ? Math.round(box.x - rootBox.x) + 'px'
        : 'Not Detected';
      lines.push('  - Image ' + (i + 1) +
        ': full resolution ' +
        (fullW && fullH ? fullW + ' x ' + fullH + 'px'
          : 'Not Detected') +
        ', displayed box ' +
        (box.width ? Math.round(box.width) + 'px' :
          'Not Detected') + ' x ' +
        (box.height ? Math.round(box.height) + 'px' :
          'Not Detected') +
        ', position in section top ' + offsetTop +
        ', left ' + offsetLeft +
        ', margin (' + side('margin') +
        '), padding (' + side('padding') +
        '), object-fit ' +
        (st['object-fit'] || 'Not Detected') +
        '. Box constraint: however large the full ' +
        'resolution is, the image displays inside ' +
        'this measured box px only, never larger, ' +
        'never taller, never wider; serve the full ' +
        'resolution file scaled down into the box.');
    });
    return lines;
  }

  /* Optimized prompt directive (owner addition
   * 2026-12-13): Optimize This Prompt regenerates the
   * Full Page prompt with this block in control.
   * Lightning fast, pro motion, timing choices under
   * brain control, visually better than the reference
   * where possible without changing design identity. */
  function optimizedLines() {
    return [
      '## OPTIMIZED BUILD (brain in control, PF7-045)',
      '- This is the optimized regeneration of the ' +
        'Full Page prompt. Same measured design, same ' +
        'sections, same BUILD SPEC values and brain ' +
        'decisions below; optimization changes how it ' +
        'is built, never what it looks like. Design ' +
        'identity (layout, colours, typography, ' +
        'spacing, imagery) stays exactly as measured.',
      '- Lightning fast: minimal containers per the ' +
        'brain tree, global colours and fonts, one ' +
        'scoped CSS block per gap with no duplicates, ' +
        'images at displayed size with width and ' +
        'height set, lazy-load below the fold, hero ' +
        'image eager, no spacer widgets, no unused ' +
        'widget or addon, reuse finished sections by ' +
        'duplicate or template.',
      '- Pro motion and animation, smooth: timing ' +
        'choices are under brain control. Measured ' +
        'per-element duration and easing win (300ms ' +
        'where the reference uses 300ms, 500ms where ' +
        'it uses 500ms); where the reference timing ' +
        'was Not Detected, the brain chooses 300ms ' +
        'for hover and button feedback, 500ms for ' +
        'card movement and carousel slide, 600ms ' +
        'entrance reveal with staggered delay 0, ' +
        '100, 200ms across siblings, easing ' +
        'cubic-bezier(.22,1,.36,1). Animate transform ' +
        'and opacity only, never layout properties; ' +
        'respect prefers-reduced-motion.',
      '- Visually better than the reference where ' +
        'possible, identity unchanged: crisper image ' +
        'scaling at the displayed box, exact per-corner ' +
        'radius, aligned baselines and equal card ' +
        'heights, clean focus states, no layout shift, ' +
        'smoother hover lift. Any improvement that ' +
        'would change the measured look is forbidden.',
      '- Build section by section in order, verify ' +
        'each against its BUILD SPEC and brain counts, ' +
        'then the whole page at desktop, tablet and ' +
        'mobile before calling it done.',
      ''
    ];
  }

  /* Cloning plan brain (PF7-046): how the brain thinks
   * across the plan phases, plus the owner brain
   * thinking example stated as the standing pattern for
   * every section decision. */
  function planLines() {
    return [
      '- Cloning plan brain (PF7-046, plan phases): ' +
        'Phase 1 measure like the browser, not like a ' +
        'scraper (computed styles, bounding boxes, box ' +
        'model, type, displayed image box, per-corner ' +
        'radius, hover and animation timing from CSS, ' +
        'evidence label on every value). Phase 2 the ' +
        'brain decides structure (visual section ' +
        'boundaries, lightest Elementor tree, exact ' +
        'counts, native widget first, pixel width ' +
        'converted to intent percent, max-width or grid ' +
        'fraction where the CSS proves it). Phase 3 ' +
        'build with the loop, not one shot (one section ' +
        'at a time, screenshot built and reference at ' +
        'the same width, diff visually and numerically, ' +
        'fix by patch never regenerate the page for a ' +
        'small diff, spacing and sizes within 2px, ' +
        'colours and type exact, then tablet and mobile ' +
        'fixing only that device mode). Phase 4 ' +
        'knowledge compounds (Brain Core widget limits ' +
        'and ready CSS fixes; every finished clone ' +
        'teaches which mapping, CSS fix and measurement ' +
        'was right or wrong). Phase 5 proof standard ' +
        '(done means screenshot proof at desktop, ' +
        'tablet and mobile against the reference, honest ' +
        'counts captured, built, verified and awaiting ' +
        'owner phone check, dev sites only). Around all ' +
        'phases sits one canonical Design Blueprint ' +
        '(PF7-046): capture.json raw evidence never ' +
        'overwritten, blueprint.json canonical ' +
        'interpretation with stable element IDs and ' +
        'per-property confidence, build-spec.json ' +
        'Elementor instructions. Measurement is ' +
        'deterministic code; AI only interprets and ' +
        'finds root cause, never guesses a measurement.',
      '- Owner brain thinking example (standing pattern ' +
        'for every section): think like a third-person ' +
        'designer standing between the reference site ' +
        'and Elementor, seeing the design section by ' +
        'section (never as one page layer); state the ' +
        'section structure and exact ' +
        'counts (containers, headings, paragraphs as ' +
        'text editors, buttons, cards, image widgets); ' +
        'where native Elementor stops, name the ' +
        'limitation and give ready scoped CSS for that ' +
        'element Advanced > Custom CSS; keep code ' +
        'minimal, light and fast (fewest containers and ' +
        'widgets, no duplicate CSS, displayed-size ' +
        'images); keep animation smooth at the measured ' +
        'per-element timing and easing, transform and ' +
        'opacity only, equal to or better than the ' +
        'reference; then a numbered step-by-step guide ' +
        'and verify. That example is how this brain ' +
        'decision below was made.'
    ];
  }

  function brainLines(mapped, structure) {
    var section = (mapped && mapped.section) || {};
    var name = section.suggested_name ||
      section.type || 'section';
    var st = structureOf(mapped, structure);
    var counts = countsOf(mapped, st);
    var limits = limitationsOf(mapped);
    var anim = animationOf(mapped);
    var lines = [];
    lines.push('## BRAIN ARCHITECT (PF7-045, how the ' +
      'extension thinks about this section as a ' +
      'third-person designer; build exactly this ' +
      'decision, knowledge basis: decision playbook, ' +
      'Elementor structure playbook and YouTube-learned ' +
      'craft)');
    lines.push('- Brain decision for "' + name + '": ' +
      'structure kind ' + st.kind + '. Structure tree: ' +
      st.tree + '.');
    planLines().forEach(function (l) {
      lines.push(l);
    });
    lines.push('- Brain Core completeness (Elementor ' +
      'core knowledge verified from the Brain Core, ' +
      'nothing it contains is omitted from the ' +
      'decision): baseline Elementor 4.4.3 and Pro ' +
      '4.4.2, 153 widgets recorded (69 free, 84 Pro), ' +
      '130 classic whitelisted widgets the brain may ' +
      'choose, 23 v4 widgets recorded for their ' +
      'own prompt, HTML ' +
      'widget blacklisted and never used, 10,664 ' +
      'widget controls, 454 container controls, 295 ' +
      'shared Advanced controls, 2,286 group-control ' +
      'fields, 10,961 unique controls. Every widget ' +
      'choice, native setting, responsive suffix, ' +
      'selector flavour and limitation in the full ' +
      'detail below is checked against these records; ' +
      'a control not in the Brain Core is never ' +
      'claimed native and becomes gap CSS or Not ' +
      'Detected. Breakpoints in the Brain Core: ' +
      'Mobile 767 and Tablet 1024 active, Mobile ' +
      'Extra 880, Tablet Extra 1200, Laptop 1366 and ' +
      'Widescreen 2400 inactive defaults, verified ' +
      'against the target before use. Optimized ' +
      'Markup safe: never assume a widget-container ' +
      'wrapper exists, scope with selector. Honest ' +
      'limits toward 99.9 percent accuracy: 23 free ' +
      'widgets carry partial behaviour records, 30 ' +
      'WooCommerce widgets and breadcrumbs were not ' +
      'registered in the baseline and stay Not ' +
      'Detected, and the baseline is unverified for ' +
      'the target site until its versions are ' +
      'confirmed; a wrong capture still gives a ' +
      'wrong measurement, stated never hidden.');
    lines.push('- Exact counts to build (count them in ' +
      'the Navigator before calling the section done): ' +
      counts.containers + ' container(s) total (' +
      counts.structural_containers + ' structural + ' +
      counts.cards + ' card container(s)), ' +
      counts.headings + ' heading widget(s), ' +
      counts.paragraphs + ' paragraph(s) built as ' +
      counts.text_editors + ' text editor widget(s), ' +
      counts.buttons + ' button widget(s), ' +
      counts.cards + ' card(s), ' +
      counts.image_widgets + ' image widget(s), ' +
      counts.links + ' link(s), ' + counts.icons +
      ' icon(s). Total content widgets: ' +
      counts.total_widgets + '. No extra container, ' +
      'heading, button or image beyond these counts; ' +
      'a different count means the structure decision ' +
      'was not followed.');
    imageBrainLines(mapped).forEach(function (l) {
      lines.push(l);
    });
    if (limits.length) {
      lines.push('- Limitation analysis: native ' +
        'Elementor settings cover this section except ' +
        limits.length + ' measured gap(s) below. For ' +
        'each gap, first insert the native widget with ' +
        'content basic and set every setting that reaches ' +
        'the design (size, margin, padding, gap, ' +
        'alignment, typography, background, per-corner ' +
        'radius, responsive per device); native stops ' +
        'where stated, only then paste ' +
        'the ready CSS exactly into that element ' +
        'Advanced > Custom CSS (selector keyword, ' +
        'never a source selector, never the HTML ' +
        'widget).');
      limits.forEach(function (g, i) {
        lines.push('  - Gap ' + (i + 1) + ' on ' +
          g.where + ': ' + g.name + '. Where native ' +
          'stops: ' + g.reason);
        if (g.css) {
          lines.push('    Ready CSS for ' + g.where +
            ' Advanced > Custom CSS:');
          lines.push('```css');
          lines.push(g.css);
          lines.push('```');
        } else {
          lines.push('    No safe CSS block was ' +
            'generated for this gap (unfillable from ' +
            'the capture); use the closest verified ' +
            'native settings and state the difference, ' +
            'never invent a value.');
        }
      });
    } else {
      lines.push('- Limitation analysis: no measured ' +
        'gap in this section; native Elementor ' +
        'container and widget settings reach the ' +
        'measured design, so no Custom CSS is needed ' +
        'here. Do not add CSS the brain did not ask ' +
        'for.');
    }
    lines.push('- Lightweight decision: minimal ' +
      'containers (' + counts.containers + ' total, ' +
      'tree above), ' +
      (st.kind === 'grid'
        ? 'one Grid container carries columns, gaps ' +
          'and equal aspect, no container per row, ' +
          'duplicate one finished card for the rest, '
        : st.kind === 'two-column'
          ? 'two direct children only, no wrapper, '
          : 'mother only, no child container, ') +
      'global colours and fonts from Site Settings ' +
      'for repeated values, one scoped CSS block per ' +
      'gap and none duplicated, images sized to the ' +
      'measured displayed box and lazy-loaded below ' +
      'the fold with width and height set so layout ' +
      'never shifts, spacing by margin, padding and ' +
      'gap, never spacer widgets. Minimal code, ' +
      'fast page, same look.');
    lines.push('- Animation smoothness decision: ' +
      (anim.timings.length
        ? 'measured timing on this section: ' +
          anim.timings.join(', ') +
          (anim.easings.length
            ? ', easing ' + anim.easings.join(', ')
            : '') +
          '. Match each element at its own measured ' +
          'duration and easing, 300ms where the ' +
          'reference uses 300ms, 500ms where it uses ' +
          '500ms, never one blanket value. Smoothness ' +
          'equal to or better than the reference comes ' +
          'from animating transform and opacity only, ' +
          'never width, height, margin or padding, ' +
          'with the measured easing kept; respect ' +
          'prefers-reduced-motion.'
        : 'no animation timing was measured on this ' +
          'section (Not Detected); do not invent ' +
          'entrance or hover animation. Where the ' +
          'full detail below states a measured hover ' +
          'change, match that timing per element, ' +
          'transform and opacity only, so smoothness ' +
          'is equal to or better than the reference.'));
    lines.push('- Brain step-by-step build guide for ' +
      'this section (every detail, in order):');
    lines.push('  1. Create the structure tree above ' +
      'exactly: ' + counts.containers +
      ' container(s) total, nothing more.');
    lines.push('  2. Place ' + counts.headings +
      ' heading widget(s), ' + counts.text_editors +
      ' text editor widget(s) and ' + counts.buttons +
      ' button widget(s) in the measured order: insert ' +
      'each native widget first with content basic, then ' +
      'settings fully at the BUILD SPEC values (size, ' +
      'margin, padding, gap, alignment, typography, ' +
      'background, per-corner radius, responsive per ' +
      'device); exactly one H1 on the ' +
      'page, two-line or two-colour heading as one ' +
      'widget with a span.');
    lines.push('  3. Build ' + counts.cards +
      ' card(s) and ' + counts.image_widgets +
      ' image widget(s) at the measured boxes; image ' +
      'displayed size, aspect and object-fit locked ' +
      'inside the measured box px only however large ' +
      'the full resolution is, ' +
      'by the Image settings first (place the image, ' +
      'then measured box via settings), ready CSS only ' +
      'for the remaining named limitation (aspect lock); ' +
      'long card text ' +
      'ellipsis with bold plain-text See More / ' +
      'Read More at the corner, click expands that ' +
      'card taller.');
    lines.push('  4. Only after every widget above is ' +
      'placed and its settings fully set, apply the ' +
      'limitation analysis: ' +
      (limits.length
        ? limits.length + ' ready CSS block(s) into ' +
          'the named element Advanced > Custom CSS, ' +
          'exactly as given.'
        : 'no Custom CSS, native settings only.'));
    lines.push('  5. Responsive and motion: desktop ' +
      'first, then Tablet device mode, then Mobile, ' +
      'override only what changes; animation timing ' +
      'per element as decided above.');
    lines.push('  6. Lightweight check: container ' +
      'count, widget counts and CSS blocks match ' +
      'this brain decision; remove anything extra ' +
      'the brain did not ask for.');
    lines.push('  7. Verify against the BUILD SPEC ' +
      'and the source screenshot; any count or ' +
      'measurement mismatch means redo that part. ' +
      'Only then is this section done.');
    lines.push('');
    return lines;
  }

  var PixelForgeBrain = { brainLines: brainLines,
    planLines: planLines,
    imageBrainLines: imageBrainLines,
    optimizedLines: optimizedLines,
    countsOf: countsOf, limitationsOf: limitationsOf,
    animationOf: animationOf };
  root.PixelForgeBrain = PixelForgeBrain;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeBrain;
  }
})(typeof window !== 'undefined' ? window : globalThis);

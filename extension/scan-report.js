/*
 * PixelForge scan report (owner order 2026-12-12, PF7-015).
 *
 * After any scan the owner can copy or download a capture
 * report (.md) built from the existing Blueprint data only:
 * what was captured (sections with names, elements, headings,
 * paragraphs, images, cards, carousels, videos, icons,
 * buttons, links, forms, badges, accordions, menus,
 * backgrounds, animations, hover states), what was NOT
 * captured (Not Detected records, limitations, excluded
 * overlays, merged fragments, low-confidence components,
 * skipped elements and why), a per-section summary table and
 * a coverage summary. The report is compared against the real
 * page visually so weak detection areas can be improved.
 *
 * Pure shaping over the Blueprint: no new capture, no
 * network, no DOM. Loaded by popup.html and by the in-page
 * pill bar (service worker injects it with the prompt stack).
 * Also loadable in Node for tests. No em dashes emitted.
 */
(function (root) {
  'use strict';

  function str(v) {
    return v === undefined || v === null ? '' : String(v);
  }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function shortText(text, max) {
    var t = str(text).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length > (max || 70)
      ? t.slice(0, (max || 70) - 1) + '...' : t;
  }
  function cell(text) {
    return shortText(text, 60).replace(/\|/g, '/') || '-';
  }

  /* URL shown in the report is sanitized again here even
   * though capture already strips token parameters: userinfo
   * and token-like query values never reach the report. */
  var TOKEN_PARAM = /token|secret|password|passwd|auth|session|cookie|api[-_]?key|access[-_]?key|signature|sig|jwt|otp/i;
  function sanitizeUrl(url) {
    var raw = str(url).trim();
    if (!raw) return '(not recorded)';
    try {
      var u = new URL(raw);
      u.username = '';
      u.password = '';
      var drop = [];
      u.searchParams.forEach(function (value, key) {
        if (TOKEN_PARAM.test(key)) drop.push(key);
      });
      drop.forEach(function (key) { u.searchParams.delete(key); });
      u.hash = '';
      return u.toString();
    } catch (e) {
      return raw.replace(/\/\/[^/@\s]+@/, '//')
        .split('#')[0];
    }
  }

  function walk(comp, fn) {
    if (!comp) return;
    fn(comp);
    arr(comp.children).forEach(function (kid) { walk(kid, fn); });
  }

  /* Which scan produced this Blueprint, same shape rule as
   * popup/pill scanScopeOf. An explicit scope from the UI
   * wins. */
  function deriveScope(blueprint, scope) {
    if (scope) return scope;
    var sections = bodySections(blueprint);
    if (blueprint.header && !blueprint.footer &&
        !sections.length) return 'header';
    if (blueprint.footer && !blueprint.header &&
        !sections.length) return 'footer';
    if (sections.length === 1 && !blueprint.header &&
        !blueprint.footer) return 'section';
    return 'full';
  }
  function bodySections(blueprint) {
    return arr(blueprint.pages && blueprint.pages[0] &&
      blueprint.pages[0].sections);
  }
  /* Sections the report counts for the scan scope. Full Page
   * is body sections only (header/footer are separate scans,
   * PF7-014); the report says so instead of silently mixing
   * them in. */
  function scopedSections(blueprint, scope) {
    if (scope === 'header') {
      return blueprint.header ? [blueprint.header] : [];
    }
    if (scope === 'footer') {
      return blueprint.footer ? [blueprint.footer] : [];
    }
    return bodySections(blueprint);
  }
  function sectionName(section) {
    return shortText(section.suggested_name, 70) ||
      ('Unnamed ' + str(section.type || 'section') +
        ' section');
  }

  function isBadgePill(comp) {
    var st = comp.styles || {};
    if (!comp.bbox || comp.bbox.height > 64 ||
        comp.bbox.height < 16 || comp.bbox.width < 60) {
      return false;
    }
    var radius = parseFloat(st['border-radius']) || 0;
    var pillRadius = radius >= comp.bbox.height / 2 ||
      /999|50%/.test(st['border-radius'] || '');
    if (!pillRadius) return false;
    var kids = arr(comp.children);
    var label = (comp.text || '').trim() ||
      (kids.filter(function (k) {
        return k.text && k.text.trim();
      })[0] || {}).text || '';
    var hay = (arr(comp.class_names).join(' ') + ' ' +
      str(comp.type)).toLowerCase();
    if (!label && !/badge|pill|chip|tag/.test(hay)) {
      return false;
    }
    var iconKid = kids.filter(function (k) {
      return k.tag === 'img' || k.tag === 'svg' ||
        k.type === 'image' || k.type === 'icon';
    })[0];
    return !!(label || iconKid);
  }

  /* PF7-021 carousel derivation from captured geometry
   * when interaction inventory missed it: horizontal
   * overflow track, transform track wider than its
   * viewport, or repeated wide slides with arrows/dots. */
  function deriveCarousels(section) {
    var found = [];
    var seenRoots = [];
    walk(section.root, function (comp) {
      var kids = arr(comp.children).filter(function (k) {
        return k.bbox && k.bbox.width >= 120 &&
          k.bbox.height >= 60;
      });
      if (kids.length < 3) return;
      var st = comp.styles || {};
      var ox = str(st['overflow-x']);
      var trackKids = [];
      walk(comp, function (n) {
        if (n === comp) return;
        var nst = n.styles || {};
        var tr = str(nst.transform);
        if ((tr && tr !== 'none') ||
            /(track|wrapper|inner)/.test(
              arr(n.class_names).join(' ').toLowerCase())) {
          trackKids.push(n);
        }
      });
      var wideTrack = trackKids.some(function (n) {
        return n.bbox && comp.bbox &&
          n.bbox.width > comp.bbox.width * 1.2;
      });
      var controls = 0;
      walk(comp, function (n) {
        var hay = (arr(n.class_names).join(' ') + ' ' +
          str(n.accessible_name)).toLowerCase();
        if (/prev|next|arrow|chevron|dot|bullet|pagination/.test(hay)) {
          controls++;
        }
      });
      var repeated = {};
      kids.forEach(function (k) {
        var key = Math.round(k.bbox.width) + 'x' +
          Math.round(k.bbox.height);
        repeated[key] = (repeated[key] || 0) + 1;
      });
      var maxRepeat = Math.max.apply(null,
        Object.keys(repeated).map(function (k) {
          return repeated[k];
        }).concat([0]));
      var isCarousel =
        ((ox === 'auto' || ox === 'scroll') &&
          maxRepeat >= 3) ||
        (wideTrack && maxRepeat >= 3) ||
        (maxRepeat >= 3 && controls >= 2);
      if (!isCarousel) return;
      if (seenRoots.some(function (r) {
        return r === comp;
      })) return;
      /* Skip nested duplicates inside a found carousel. */
      var nested = false;
      found.forEach(function (f) {
        walk(f, function (n) { if (n === comp) nested = true; });
      });
      if (nested) return;
      seenRoots.push(comp);
      found.push(comp);
    });
    return found.length;
  }
  function countSection(section, interactionsBySection) {
    var c = {
      elements: 0, headings: 0, paragraphs: 0, text_blocks: 0,
      images: 0, icons: 0, videos: 0, embeds: 0,
      cards: 0, card_groups: 0, buttons: 0, links: 0,
      forms: 0, form_fields: 0, badges: 0, navs: 0,
      nav_items: 0, lists: 0, backgrounds: 0, gradients: 0,
      animations: 0, hover_tested: 0, hover_changed: 0,
      low_confidence: []
    };
    var cardGroupKids = {};
    walk(section.root, function (comp) {
      c.elements++;
      var type = str(comp.type);
      var tag = str(comp.tag).toLowerCase();
      var st = comp.styles || {};
      if (type === 'heading') c.headings++;
      if (tag === 'p') c.paragraphs++;
      if (type === 'text') c.text_blocks++;
      var iconClass = /(^|[-_\s])(icon|star|chevron|arrow|check|quote)([-_\s]|$)/.test(
        arr(comp.class_names).join(' ').toLowerCase());
      var smallBox = comp.bbox && comp.bbox.width <= 64 &&
        comp.bbox.height <= 64;
      if (tag === 'svg' || tag === 'i' ||
          (comp.media && comp.media.svg_role === 'icon') ||
          (smallBox && iconClass)) {
        c.icons++;
      } else if (type === 'image') {
        c.images++;
      }
      if (type === 'icon' && tag !== 'svg' && tag !== 'i') {
        c.icons++;
      }
      if (type === 'video') c.videos++;
      if (type === 'embed' || tag === 'iframe') c.embeds++;
      if (type === 'card-group') {
        c.card_groups++;
        arr(comp.children).forEach(function (kid) {
          if (kid && kid.id) cardGroupKids[kid.id] = true;
        });
      }
      if (type === 'card') c.cards++;
      if (type === 'button') c.buttons++;
      if (tag === 'a' || type === 'link') c.links++;
      if (type === 'form') c.forms++;
      if (tag === 'input' || tag === 'select' ||
          tag === 'textarea') c.form_fields++;
      if (type === 'nav') {
        c.navs++;
        walk(comp, function (inner) {
          if (inner !== comp &&
              (inner.type === 'link' ||
               inner.type === 'button')) c.nav_items++;
        });
      }
      if (type === 'list') c.lists++;
      if (isBadgePill(comp)) c.badges++;
      var bgImage = str(st['background-image']);
      var bgType = comp.detail && comp.detail.background_type;
      if (bgImage && bgImage !== 'none') {
        c.backgrounds++;
        if (/gradient\(/.test(bgImage)) c.gradients++;
      } else if (bgType && bgType !== 'none' &&
          bgType !== 'solid') {
        c.backgrounds++;
        if (/gradient/.test(str(bgType))) c.gradients++;
      }
      var animName = str(st['animation-name']);
      if (animName && animName !== 'none') c.animations++;
      var hover = comp.hifi && comp.hifi.states &&
        comp.hifi.states.hover;
      if (hover && hover.tested) {
        c.hover_tested++;
        if (hover.difference) c.hover_changed++;
      }
      if (comp.confidence_level === 'Low' ||
          (typeof comp.confidence === 'number' &&
           comp.confidence < 0.6)) {
        c.low_confidence.push(comp);
      }
    });
    /* Cards are the repeated children of a card-group when
     * they carry no card type of their own. */
    c.cards += Object.keys(cardGroupKids).length;
    var kinds = interactionsBySection[section.id] || {};
    c.carousels = Math.max(kinds.carousel || 0,
      deriveCarousels(section));
    /* Unique card patterns: duplicate slides counted once
     * as a pattern, total stated separately. */
    var cardSigs = {};
    walk(section.root, function (comp) {
      if (comp.type === 'card' ||
          (comp.bbox && comp.bbox.width >= 160 &&
           comp.bbox.height >= 120 &&
           /card|review|testimonial|slide/.test(
             arr(comp.class_names).join(' ')
               .toLowerCase()))) {
        var texts = [];
        walk(comp, function (n) {
          if (n.text) texts.push(n.text.trim());
        });
        var sig = Math.round(comp.bbox.width) + 'x' +
          Math.round(comp.bbox.height) + '|' +
          texts.join(' ').slice(0, 120);
        cardSigs[sig] = (cardSigs[sig] || 0) + 1;
      }
    });
    c.unique_cards = Object.keys(cardSigs).length;
    c.duplicate_cards = Object.keys(cardSigs).reduce(
      function (sum, k) { return sum + cardSigs[k] - 1; },
      0);
    c.accordions = kinds.accordion || 0;
    c.interaction_animations = (kinds.animation || 0) +
      (kinds['scroll-triggered'] || 0);
    return c;
  }

  function buildReport(blueprint, options) {
    options = options || {};
    if (!blueprint || typeof blueprint !== 'object') {
      return '# PixelForge Scan Report\n\nNo capture data ' +
        'was available, so no counts are claimed.\n';
    }
    var scope = deriveScope(blueprint, options.scope);
    /* PF7-021: auto-merge before report generation. */
    if (scope === 'full' && options.auto_merge !== false &&
        !(blueprint.section_map &&
          blueprint.section_map.locked)) {
      var sm = root.PixelForgeSectionMap;
      if (!sm) {
        try {
          if (typeof require === 'function') {
            sm = require('./section-map.js');
          }
        } catch (e) { sm = null; }
      }
      if (sm && sm.applyAutoMerge) {
        try {
          blueprint = sm.applyAutoMerge(blueprint,
            options.section_map_pattern || null);
        } catch (e) { /* report raw capture honestly */ }
      }
    }
    var accuracy = root.PixelForgeAccuracy;
    if (!accuracy) {
      try {
        if (typeof require === 'function') {
          accuracy = require('./accuracy-engine.js');
        }
      } catch (e) { accuracy = null; }
    }
    var accuracySummary = accuracy
      ? accuracy.accuracySummary(blueprint) : null;
    /* PF7-022 confidence gate counts. */
    var gate = root.PixelForgeConfidenceGate;
    if (!gate) {
      try {
        if (typeof require === 'function') {
          gate = require('./confidence-gate.js');
        }
      } catch (e) { gate = null; }
    }
    var detailAudit = root.PixelForgeDetailAudit;
    if (!detailAudit) {
      try {
        if (typeof require === 'function') {
          detailAudit = require('./detail-audit.js');
        }
      } catch (e) { detailAudit = null; }
    }
    var scopeLabel = { section: 'Scan Section',
      full: 'Scan Full Page', header: 'Scan Header',
      footer: 'Scan Footer' }[scope] || scope;
    var env = blueprint.capture_environment || {};
    var source = blueprint.source || {};
    var sections = scopedSections(blueprint, scope);

    var interactions = blueprint.interactions || {};
    var kindsTotal = interactions.counts_by_kind || {};
    var bySection = {};
    arr(interactions.items).forEach(function (item) {
      if (!item || !item.section_id) return;
      bySection[item.section_id] =
        bySection[item.section_id] || {};
      bySection[item.section_id][item.kind] =
        (bySection[item.section_id][item.kind] || 0) + 1;
    });

    var perSection = sections.map(function (section) {
      return { section: section,
        counts: countSection(section, bySection) };
    });
    var total = { elements: 0, headings: 0, paragraphs: 0,
      text_blocks: 0, images: 0, icons: 0, videos: 0,
      embeds: 0, cards: 0, card_groups: 0, carousels: 0,
      buttons: 0, links: 0, forms: 0, form_fields: 0,
      badges: 0, accordions: 0, navs: 0, nav_items: 0,
      lists: 0, backgrounds: 0, gradients: 0,
      animations: 0, interaction_animations: 0,
      hover_tested: 0, hover_changed: 0,
      unique_cards: 0, duplicate_cards: 0 };
    var lowConfidence = [];
    perSection.forEach(function (row) {
      Object.keys(total).forEach(function (key) {
        total[key] += row.counts[key] || 0;
      });
      row.counts.low_confidence.forEach(function (comp) {
        lowConfidence.push({ section: row.section,
          comp: comp });
      });
    });

    var lines = [];
    lines.push('# PixelForge Scan Report');
    lines.push('');
    lines.push('Compare this report against the real page ' +
      'visually. Anything visible on the page but missing ' +
      'or low here is a detection gap to improve.');
    lines.push('');
    lines.push('- Page: ' + sanitizeUrl(source.url));
    if (source.title) {
      lines.push('- Page title: ' + shortText(source.title, 90));
    }
    lines.push('- Scan mode: ' + scopeLabel);
    lines.push('- Captured at: ' +
      (env.captured_at || '(not recorded)'));
    lines.push('- Report generated: ' +
      (options.generated_at || new Date().toISOString()));
    lines.push('- Extension version: ' +
      (options.extension_version || env.extension_version ||
        '(not recorded)'));
    var vp = env.viewport || {};
    lines.push('- Capture viewport: ' +
      (vp.width && vp.height
        ? vp.width + ' x ' + vp.height + ' px'
        : '(not recorded)'));
    lines.push('- Capture status: ' +
      str(blueprint.capture_status || 'unknown'));
    if (scope === 'full' &&
        (blueprint.header || blueprint.footer)) {
      lines.push('- Scope note: header and footer were ' +
        'captured separately and are excluded from this ' +
        'Full Page report and prompt (Scan Header / Scan ' +
        'Footer cover them).');
    }
    lines.push('');

    /* Canonical Design Blueprint (PF7-046): three layers
     * capture/blueprint/build-spec, stable element IDs,
     * per-property confidence and evidence counts and the
     * deterministic measurement statement, derived from
     * this same capture. */
    var designBlueprint = root.PixelForgeDesignBlueprint;
    if (!designBlueprint) {
      try {
        if (typeof require === 'function') {
          designBlueprint =
            require('./design-blueprint.js');
        }
      } catch (e) { designBlueprint = null; }
    }
    if (designBlueprint &&
        designBlueprint.reportLines) {
      try {
        designBlueprint.reportLines(blueprint, scope)
          .forEach(function (l) { lines.push(l); });
      } catch (e) { /* report raw counts honestly */ }
    }

    var measurement = root.PixelForgeMeasurement;
    if (!measurement) {
      try {
        if (typeof require === 'function') {
          measurement =
            require('./measurement-hardening.js');
        }
      } catch (e) { measurement = null; }
    }
    if (measurement && measurement.reportLines) {
      try {
        measurement.reportLines(blueprint, scope)
          .forEach(function (l) { lines.push(l); });
      } catch (e) { /* report raw counts honestly */ }
    }

    var brainUpgrade = root.PixelForgeBrainUpgrade;
    if (!brainUpgrade) {
      try {
        if (typeof require === 'function') {
          brainUpgrade = require('./brain-upgrade.js');
        }
      } catch (e) { brainUpgrade = null; }
    }
    if (brainUpgrade && brainUpgrade.reportLines) {
      try {
        brainUpgrade.reportLines(blueprint, scope)
          .forEach(function (l) { lines.push(l); });
      } catch (e) { /* report raw counts honestly */ }
    }

    lines.push('## Captured');
    lines.push('');
    var smapEarly = blueprint.section_map;
    lines.push('- Sections: ' + sections.length +
      (smapEarly && smapEarly.detected_count &&
       smapEarly.detected_count !== sections.length
        ? ' after auto-merge (' +
          smapEarly.detected_count + ' detected, ' +
          (smapEarly.deduped_count || 0) +
          ' duplicate/zero-height dropped, ' +
          (smapEarly.auto_merged_count || 0) +
          ' auto-merged)'
        : ''));
    sections.forEach(function (section, i) {
      lines.push('  ' + (i + 1) + '. ' +
        sectionName(section) + ' (' +
        str(section.type || 'section') + ', confidence ' +
        str(section.confidence_level || 'not recorded') +
        (typeof section.confidence === 'number'
          ? ' ' + section.confidence : '') + ')');
    });
    /* PF7-016 candidate sections: confidence scoring. */
    var scored = sections.map(function (section) {
      var b = section.boundary || {};
      return { section: section,
        score: typeof b.score === 'number' ? b.score
          : typeof section.confidence === 'number'
            ? section.confidence : null,
        candidate: b.candidate === true ||
          (typeof b.score === 'number' && b.score < 0.6),
        basis: arr(b.basis) };
    });
    var needReview = scored.filter(function (r) {
      return r.candidate;
    });
    lines.push('- Candidate sections: ' + sections.length +
      ' detected, ' + (sections.length - needReview.length) +
      ' high-confidence, ' + needReview.length +
      ' need-review (score below 0.60).');
    needReview.forEach(function (r) {
      lines.push('  - NEED REVIEW: ' +
        sectionName(r.section) + ' (score ' +
        (r.score === null ? 'Not Detected' : r.score) +
        '): may be a Level 2 content group inside the ' +
        'neighbouring section. Reasons: ' +
        (r.basis.length
          ? r.basis.map(function (x) {
              return shortText(x, 140);
            }).join('; ')
          : 'no boundary evidence recorded') + '.');
    });
    if (detailAudit) {
      var ha = detailAudit.headingAudit(blueprint);
      lines.push('- Heading hierarchy audit (PF7-033): ' +
        ha.total + ' heading(s), H1 count ' +
        ha.h1_count + ' (' + ha.verdict + '); rebuild ' +
        'keeps exactly one H1, extra visual H1 demoted ' +
        'to H2 keeping the look, two-line/two-colour ' +
        'heading is one heading widget with a span.');
    }
    var boxModel = root.PixelForgeBoxModel;
    if (!boxModel) {
      try {
        if (typeof require === 'function') {
          boxModel = require('./box-model-audit.js');
        }
      } catch (e) { boxModel = null; }
    }
    if (boxModel) {
      boxModel.auditLines(blueprint).forEach(
        function (l) { lines.push(l); });
    }
    if (gate) {
      lines.push('- Confidence gate (mandatory: never ' +
        'convert uncertain detection into confirmed ' +
        'Elementor instructions).');
      lines.push(gate.countsLine(
        gate.bandCounts(sections)));
      if (accuracySummary) {
        lines.push('- Verify loop: diff under 1% ' +
          'excellent, 1-3% good, over 3% redo; SSIM ' +
          'target 0.98 (PF7-023).');
        lines.push('- Discovered breakpoints: ' +
          (accuracySummary.breakpoints.breakpoints.length
            ? accuracySummary.breakpoints.breakpoints
              .map(function (b) { return b.width + 'px'; })
              .join(', ') + ' (Source)'
            : 'Not Detected') +
          '; unaligned bands ' +
          accuracySummary.unaligned_bands.length + '.');
        lines.push('- Responsive ladder from discovered ' +
          'breakpoints: ' +
          accuracySummary.ladder.widths.join(', ') +
          'px (' + accuracySummary.ladder.evidence + ').');
        lines.push('- Confidence calibration: ' +
          accuracySummary.calibration.status + '.');
      }
      sections.forEach(function (section, i) {
        var score = gate.sectionScore(section);
        var band = gate.bandOf(score);
        if (band === 'blocked') {
          lines.push('  - BLOCKED (Not Detected, ' +
            gate.percent(score) + '): ' +
            sectionName(section) +
            ' - no confirmed instruction generated; ' +
            'needs an owner Section Map decision.');
        } else if (band === 'verify-first') {
          lines.push('  - VERIFY FIRST (' +
            gate.percent(score) + '): ' +
            sectionName(section) +
            ' - screenshot comparison required ' +
            'before building.');
        }
      });
    }
    var smap = blueprint.section_map;
    if (smap && (smap.locked || smap.source === 'auto-merge')) {
      lines.push('- Section Map: ' +
        smap.detected_count + ' detected, ' +
        smap.locked_count + (smap.locked
          ? ' locked, ' : ' after auto-merge, ') +
        (smap.auto_merged_count || 0) +
        ' auto-merged by rule (owner undoes exceptions ' +
        'only; corrections stored per site origin and ' +
        'reapplied on rescan).');
      (smap.merges || []).forEach(function (m) {
        lines.push('  - ' + (m.auto ? 'AUTO-MERGED: '
          : 'MERGED: ') + '"' + m.merged_name +
          '" into "' + m.into_name + '"' +
          (m.reason ? ' - ' + m.reason : '') + '.');
      });
    }
    lines.push('- Elements total: ' + total.elements);
    lines.push('- Headings: ' + total.headings);
    lines.push('- Paragraphs: ' + total.paragraphs +
      ' (text blocks total: ' + total.text_blocks + ')');
    lines.push('- Images: ' + total.images);
    lines.push('- Cards: ' + total.cards +
      ' in ' + total.card_groups + ' card group(s)' +
      (total.unique_cards
        ? '; unique card patterns: ' + total.unique_cards +
          ', duplicate slides/cards: ' +
          total.duplicate_cards
        : ''));
    lines.push('- Carousels: ' + total.carousels);
    lines.push('- Videos: ' + total.videos +
      ' (embeds/iframes: ' + total.embeds + ')');
    lines.push('- Icons: ' + total.icons);
    lines.push('- Buttons: ' + total.buttons);
    lines.push('- Links: ' + total.links);
    lines.push('- Forms: ' + total.forms +
      ' with ' + total.form_fields + ' field(s)');
    lines.push('- Badges/pills: ' + total.badges);
    lines.push('- Accordions: ' + total.accordions);
    lines.push('- Menus/navs: ' + total.navs +
      ' with ' + total.nav_items + ' nav item(s)');
    lines.push('- Lists: ' + total.lists);
    lines.push('- Backgrounds (image/gradient layers): ' +
      total.backgrounds + ', of which gradients: ' +
      total.gradients);
    lines.push('- Animations: ' +
      (total.animations + total.interaction_animations) +
      ' (' + total.animations +
      ' measured animation-name, ' +
      total.interaction_animations +
      ' interaction inventory: animation/scroll-triggered)');
    var stateCapture = interactions.state_capture || {};
    var hoverState = stateCapture.hover || {};
    lines.push('- Hover states: ' + total.hover_tested +
      ' element(s) tested, ' + total.hover_changed +
      ' with a measured hover difference' +
      (hoverState.tested === false
        ? '; hover was Not Detected in this capture (' +
          shortText(hoverState.reason, 120) + ')'
        : ''));
    var otherKinds = Object.keys(kindsTotal).filter(
      function (k) {
        return ['carousel', 'accordion', 'animation',
          'scroll-triggered'].indexOf(k) === -1;
      });
    if (otherKinds.length) {
      lines.push('- Other interactions inventoried: ' +
        otherKinds.map(function (k) {
          return k + ' x' + kindsTotal[k];
        }).join(', '));
    }
    lines.push('');

    lines.push('## Per-section summary');
    lines.push('');
    lines.push('| # | Section | Type | Elements | Images | ' +
      'Cards | Carousel | Confidence |');
    lines.push('|---|---|---|---|---|---|---|---|');
    perSection.forEach(function (row, i) {
      lines.push('| ' + (i + 1) + ' | ' +
        cell(sectionName(row.section)) + ' | ' +
        cell(row.section.type) + ' | ' +
        row.counts.elements + ' | ' + row.counts.images +
        ' | ' + row.counts.cards + ' | ' +
        (row.counts.carousels
          ? 'yes (' + row.counts.carousels + ')' : 'no') +
        ' | ' + cell(row.section.confidence_level) + ' |');
    });
    if (!perSection.length) {
      lines.push('| - | (no sections in scope) | - | 0 | ' +
        '0 | 0 | no | - |');
    }
    lines.push('');

    lines.push('## Not captured / weak areas');
    lines.push('');
    var summary = blueprint.confidence_summary || {};
    var notDetected = arr(summary.not_detected);
    var notDetectedTotal = 0;
    lines.push('### Not Detected records: ' +
      notDetected.length + ' kind(s)');
    if (notDetected.length) {
      notDetected.forEach(function (record) {
        var count = typeof record.count === 'number'
          ? record.count : 0;
        notDetectedTotal += count;
        lines.push('- ' + str(record.kind || 'unknown') +
          ' x' + count + ': ' +
          shortText(record.reason, 220));
      });
    } else {
      lines.push('- None recorded.');
    }
    lines.push('');

    var limitations = arr(blueprint.limitations)
      .map(str).filter(Boolean);
    var excludedOverlays = limitations.filter(function (l) {
      return l.indexOf('Excluded overlay:') === 0;
    });
    var otherLimitations = limitations.filter(function (l) {
      return l.indexOf('Excluded overlay:') !== 0;
    });
    lines.push('### Excluded overlays: ' +
      excludedOverlays.length);
    if (excludedOverlays.length) {
      excludedOverlays.forEach(function (l) {
        lines.push('- ' + shortText(l, 220));
      });
    } else {
      var overlayCount = blueprint.overlays &&
        typeof blueprint.overlays.count === 'number'
        ? blueprint.overlays.count : 0;
      lines.push('- None excluded as overlay/toast. ' +
        'Overlays inventoried on the page: ' + overlayCount +
        '.');
    }
    lines.push('');

    var merged = [];
    sections.forEach(function (section) {
      arr(section.boundary && section.boundary.basis)
        .forEach(function (basis) {
          if (str(basis).indexOf('merged band') !== -1) {
            merged.push(sectionName(section) + ': ' +
              shortText(basis, 200));
          }
        });
    });
    lines.push('### Merged fragments: ' + merged.length);
    if (merged.length) {
      merged.forEach(function (m) { lines.push('- ' + m); });
    } else {
      lines.push('- None. No card-group or unnamed fragment ' +
        'was merged into a neighbouring section.');
    }
    lines.push('');

    lines.push('### Low-confidence components: ' +
      lowConfidence.length);
    if (lowConfidence.length) {
      lowConfidence.slice(0, 30).forEach(function (entry) {
        var comp = entry.comp;
        lines.push('- ' + str(comp.type || 'element') +
          ' <' + str(comp.tag || '?') + '> in "' +
          sectionName(entry.section) + '" (confidence ' +
          str(comp.confidence_level || 'not recorded') +
          (typeof comp.confidence === 'number'
            ? ' ' + comp.confidence : '') + ')' +
          (comp.selector_evidence
            ? ' at ' + shortText(comp.selector_evidence, 90)
            : '') +
          ': classification is weak, check this element ' +
          'against the real page.');
      });
      if (lowConfidence.length > 30) {
        lines.push('- ... and ' +
          (lowConfidence.length - 30) +
          ' more low-confidence component(s) not listed.');
      }
    } else {
      lines.push('- None.');
    }
    lines.push('');

    var record = blueprint.capture_record || {};
    var hidden = arr(record.hidden_elements);
    var hiddenTotal = typeof record.hidden_elements_total ===
      'number' ? record.hidden_elements_total : hidden.length;
    lines.push('### Skipped elements');
    lines.push('- Hidden at capture time: ' + hiddenTotal +
      (record.hidden_inventory_truncated
        ? ' (inventory truncated)' : ''));
    hidden.slice(0, 15).forEach(function (h) {
      lines.push('  - <' + str(h.tag || '?') + '> ' +
        str(h.reason || 'hidden') +
        (h.likely_role
          ? ', likely role ' + h.likely_role : '') +
        (h.selector_evidence
          ? ' at ' + shortText(h.selector_evidence, 90)
          : ''));
    });
    var caps = record.caps || {};
    var capLines = Object.keys(caps).filter(function (k) {
      return caps[k] && caps[k].hit;
    }).map(function (k) {
      return k + ' cap hit (limit ' + caps[k].limit +
        ', ' + (caps[k].count || 0) + ' over)';
    });
    lines.push('- Capture caps hit: ' +
      (capLines.length ? capLines.join('; ') : 'none'));
    lines.push('- PixelForge own UI excluded: ' +
      (record.excluded_pixelforge_ui_count || 0) +
      ' element(s)');
    lines.push('');

    lines.push('### Limitations');
    if (otherLimitations.length) {
      otherLimitations.forEach(function (l) {
        lines.push('- ' + shortText(l, 300));
      });
    } else {
      lines.push('- None recorded.');
    }
    lines.push('');

    /* PF7-016 JSON spec summary. */
    var spec = { sections: [], totals: {
      sections: sections.length,
      candidate_sections: needReview.length,
      images: total.images, cards: total.cards,
      carousels: total.carousels } };
    perSection.forEach(function (row, i) {
      var b = row.section.boundary || {};
      var imgs = [];
      walk(row.section.root, function (comp) {
        if (comp.type === 'image' || comp.tag === 'img') {
          var bb = comp.bbox || {};
          var st = comp.styles || {};
          imgs.push({ w: bb.width || null,
            h: bb.height || null,
            aspect: bb.width && bb.height
              ? Math.round(bb.width / bb.height * 100) / 100
              : null,
            object_fit: st['object-fit'] || null });
        }
      });
      var imgSeen = {};
      imgs = imgs.filter(function (im) {
        var k = im.w + 'x' + im.h + '|' + im.object_fit;
        if (imgSeen[k]) return false;
        imgSeen[k] = true;
        return true;
      }).slice(0, 12);
      spec.sections.push({ index: i + 1,
        name: sectionName(row.section),
        type: row.section.type || 'section',
        score: typeof b.score === 'number' ? b.score : null,
        candidate: b.candidate === true,
        width: row.section.bbox
          ? row.section.bbox.width : null,
        height: row.section.bbox
          ? row.section.bbox.height : null,
        images: imgs, cards: row.counts.cards,
        carousels: row.counts.carousels });
    });
    lines.push('## JSON spec summary');
    lines.push('');
    lines.push('Compact measured records; the prose above ' +
      'is derived from these same records. Verify against ' +
      'the real page using this table.');
    lines.push('');
    lines.push('```json');
    lines.push(JSON.stringify(spec));
    lines.push('```');
    lines.push('');

    lines.push('## Coverage summary');
    lines.push('');
    var byLabel = (summary.overall &&
      summary.overall.by_label) || {};
    lines.push('- Captured: ' + sections.length +
      ' section(s), ' + total.elements + ' element(s), ' +
      total.images + ' image(s), ' + total.cards +
      ' card(s), ' + total.carousels + ' carousel(s).');
    lines.push('- Not Detected: ' + notDetected.length +
      ' record kind(s) covering ' + notDetectedTotal +
      ' item(s); ' + excludedOverlays.length +
      ' excluded overlay(s); ' + hiddenTotal +
      ' hidden element(s) skipped; ' +
      lowConfidence.length +
      ' low-confidence component(s) to verify visually.');
    if (Object.keys(byLabel).length) {
      lines.push('- Evidence labels across sections and ' +
        'components: ' + Object.keys(byLabel).map(
          function (k) { return k + ' ' + byLabel[k]; })
          .join(', ') + '.');
    }
    lines.push('- Honest limit: this report counts only ' +
      'what the capture recorded. Something visible on ' +
      'the real page but absent here was not detected; ' +
      'that gap is exactly what to report for the next ' +
      'improvement.');
    lines.push('');
    return lines.join('\n');
  }

  var PixelForgeScanReport = {
    buildReport: buildReport,
    sanitizeUrl: sanitizeUrl,
    deriveScope: deriveScope
  };
  root.PixelForgeScanReport = PixelForgeScanReport;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeScanReport;
  }
})(typeof window !== 'undefined' ? window : globalThis);

/*
 * PixelForge auto-menu: pure menu/nav toggle detection.
 *
 * Owner order 2026-12-10 (reverses Phase 2 decision D3 for menu
 * toggles only): during the responsive pass, at collapsed-nav
 * widths, PixelForge may click ONLY a confidently identified
 * menu/nav toggle (and the same toggle again to close it), capture
 * the open state, then close and verify closed. Everything else
 * stays never-clicked: links, submit/form controls, purchase,
 * login, cookie-consent accept, or anything that navigates or
 * transacts. No confident toggle means Not Detected with a reason,
 * never a guess-click.
 *
 * This module is pure: it scores fabricated or page-collected
 * candidate descriptors (extension/content/capture.js mode
 * 'menu-toggle-candidates') and returns a detection record with
 * identification signals, confidence and evidence label. It never
 * touches the DOM, never clicks, and never reads input values,
 * passwords, cookies or tokens; descriptors carry labels, classes,
 * ARIA state, geometry and an href KIND only, never a full href.
 *
 * No DOM access at load: safe for popup, service worker
 * (importScripts) and Node tests (module.exports at the bottom).
 * The Device View preview is deferred by owner and is NOT built
 * here or anywhere in this change.
 */
(function (root) {
  'use strict';

  var CONFIDENT_SCORE = 60;
  var HIGH_SCORE = 85;
  var AMBIGUITY_MARGIN = 15;
  /* Collapsed-nav widths: tablet and below in the Standard ladder
   * (1024 and narrower). Wider widths keep the full nav and are
   * not auto-clicked. */
  var COLLAPSED_MAX_WIDTH = 1024;

  var STRONG_CLASS = /(^|[-_\s])(menu[-_]?toggle|nav[-_]?toggle|navbar[-_]?toggler|hamburger|burger|mobile[-_]?menu[-_]?toggle|offcanvas[-_]?toggle|drawer[-_]?toggle|sidenav[-_]?toggle|mega[-_]?menu[-_]?toggle)([-_\s]|$)/;
  var WEAK_CLASS = /(^|[-_\s])(toggle|toggler|menu[-_]?button|nav[-_]?button|menu[-_]?icon|hamburger[-_]?icon)([-_\s]|$)/;
  var MENU_LABEL = /\b(menu|navigation|nav|open menu|close menu|toggle menu|main menu|site menu)\b/;
  /* Refusal patterns: consent, login, purchase, account, search
   * submit, subscribe. Matched against label/text/class/id. */
  var REFUSAL_LABEL = /(cookie|consent|accept all|accept cookies|gdpr|privacy choices|log ?in|sign ?in|sign ?up|register|account|checkout|buy now|add to cart|cart|purchase|order now|subscribe|newsletter|search|submit|send|pay|donate|book now|get started|start a project|contact us|call now)/;

  function textOf(d) {
    return [d.aria_label, d.text, d.title].filter(Boolean)
      .join(' ').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function classOf(d) {
    var classes = Array.isArray(d.classes) ? d.classes.join(' ')
      : (d.class_name || '');
    return (classes + ' ' + (d.id_attr || '')).toLowerCase();
  }

  /* B2 refusal rules. A refused candidate is never selected, even
   * when every other signal is strong. Returns reason strings. */
  function refusalReasons(d) {
    var reasons = [];
    var tag = String(d.tag || '').toLowerCase();
    var type = String(d.type || '').toLowerCase();
    var label = textOf(d);
    var cls = classOf(d);
    if (!d.visible) reasons.push('not visible at this test width');
    if (d.disabled) reasons.push('disabled');
    if (tag === 'a') {
      reasons.push('link element: links are never auto-clicked' +
        (d.href_kind && d.href_kind !== 'none'
          ? ' (href kind: ' + d.href_kind + ')' : ''));
    }
    if (tag === 'input' || tag === 'select' || tag === 'textarea' ||
        tag === 'label') {
      reasons.push('form control: never auto-clicked');
    }
    if (type === 'submit' || type === 'reset' || type === 'image') {
      reasons.push('submit/reset control: never auto-clicked');
    }
    if (d.in_form) {
      reasons.push('inside a form: form controls are never ' +
        'auto-clicked');
    }
    if (d.role === 'menuitem' || d.role === 'tab' ||
        d.role === 'link' || d.role === 'checkbox' ||
        d.role === 'radio' || d.role === 'switch') {
      reasons.push('role ' + d.role + ' is not a menu toggle');
    }
    if (d.aria_expanded === true || d.aria_expanded === 'true') {
      reasons.push('already expanded: not an opening toggle ' +
        'candidate');
    }
    if (REFUSAL_LABEL.test(label) || REFUSAL_LABEL.test(cls)) {
      /* A pure "Menu" label with a stray refusal word in a class
       * (for example header-search-menu-toggle) is still refused:
       * conservative beats clever when a click is involved. */
      reasons.push('label/class matches a never-click pattern ' +
        '(consent, login, purchase, search, submit or similar)');
    }
    return reasons;
  }

  /* B1 candidate scoring over a descriptor. Signals are recorded
   * verbatim so the Blueprint shows how the toggle was identified. */
  function scoreCandidate(d) {
    d = d || {};
    var refused = refusalReasons(d);
    var signals = [];
    var score = 0;
    var tag = String(d.tag || '').toLowerCase();
    var label = textOf(d);
    var cls = classOf(d);
    function add(points, signal) {
      score += points;
      signals.push(signal + ' (+' + points + ')');
    }
    if (d.aria_expanded === false || d.aria_expanded === 'false') {
      add(30, 'aria-expanded="false" (collapsed toggle semantics)');
    }
    if (d.aria_controls) {
      if (d.panel_exists) {
        add(25, 'aria-controls="' + d.aria_controls +
          '" resolves to a panel in the DOM');
      } else {
        add(10, 'aria-controls="' + d.aria_controls +
          '" present but panel not found');
      }
    }
    if (d.aria_haspopup === true || d.aria_haspopup === 'true' ||
        d.aria_haspopup === 'menu') {
      add(10, 'aria-haspopup indicates a popup menu');
    }
    if (STRONG_CLASS.test(cls)) {
      add(30, 'toggle class/id pattern (menu/nav/hamburger toggle)');
    } else if (WEAK_CLASS.test(cls)) {
      add(15, 'generic toggle class/id pattern');
    }
    if (MENU_LABEL.test(label)) {
      add(20, 'accessible label/text names a menu or navigation');
    }
    if (d.in_header) add(15, 'located inside the header/banner');
    if (d.in_nav) add(5, 'located inside a nav landmark');
    if (tag === 'button') add(10, 'native button element');
    else if (d.role === 'button') add(5, 'role="button"');
    if (d.panel_exists && d.panel_visible === false) {
      add(10, 'controlled panel exists and is currently hidden ' +
        '(collapsed state)');
    }
    if (d.bbox && d.bbox.width >= 20 && d.bbox.width <= 160 &&
        d.bbox.height >= 20 && d.bbox.height <= 100) {
      add(5, 'toggle-sized visible box (' +
        Math.round(d.bbox.width) + 'x' +
        Math.round(d.bbox.height) + 'px)');
    }
    return {
      candidate_index: d.candidate_index !== undefined
        ? d.candidate_index : null,
      selector_evidence: d.selector_evidence || null,
      tag: tag || null,
      label: (d.aria_label || d.text || d.title || null),
      score: score,
      signals: signals,
      refused: refused.length > 0,
      refusal_reasons: refused,
      descriptor: d
    };
  }

  function confidenceForScore(score) {
    if (score >= HIGH_SCORE) return 'High';
    if (score >= CONFIDENT_SCORE) return 'Medium';
    return 'Low';
  }

  /* B1/B3: pick at most one toggle. Confident only when the best
   * non-refused candidate clears the threshold AND beats the
   * runner-up by the ambiguity margin. Otherwise the record is
   * ambiguous or Not Detected with the reason; nothing is clicked
   * on either of those outcomes. */
  function selectToggle(candidates, opts) {
    opts = opts || {};
    var scored = (candidates || []).map(scoreCandidate);
    var eligible = scored.filter(function (c) { return !c.refused; })
      .sort(function (a, b) { return b.score - a.score; });
    var refused = scored.filter(function (c) { return c.refused; });
    var base = {
      method: 'auto-toggle-detection',
      test_width: opts.width !== undefined ? opts.width : null,
      viewport_width: opts.width !== undefined ? opts.width : null,
      state: 'collapsed-nav',
      candidate_count: scored.length,
      eligible_count: eligible.length,
      refused: refused.map(function (c) {
        return {
          selector_evidence: c.selector_evidence,
          tag: c.tag, label: c.label,
          refusal_reasons: c.refusal_reasons
        };
      }),
      candidates: scored.map(function (c) {
        return {
          candidate_index: c.candidate_index,
          selector_evidence: c.selector_evidence,
          tag: c.tag, label: c.label, score: c.score,
          signals: c.signals, refused: c.refused,
          refusal_reasons: c.refusal_reasons
        };
      }),
      selected: null
    };
    if (!eligible.length) {
      base.status = 'not-detected';
      base.evidence = 'Not Detected';
      base.confidence_level = 'Not Detected';
      base.reason = scored.length
        ? 'No eligible menu toggle at test width ' + opts.width +
          'px: every candidate was refused (' +
          refused.map(function (c) {
            return (c.selector_evidence || c.tag) + ': ' +
              c.refusal_reasons.join(', ');
          }).join('; ') + '). Nothing was clicked.'
        : 'No menu toggle candidate was found in the header at ' +
          'test width ' + opts.width + 'px. Recorded Not ' +
          'Detected; nothing was guess-clicked.';
      return base;
    }
    var best = eligible[0];
    var runnerUp = eligible[1] || null;
    if (best.score < CONFIDENT_SCORE) {
      base.status = 'not-detected';
      base.evidence = 'Not Detected';
      base.confidence_level = 'Not Detected';
      base.reason = 'Best toggle candidate at test width ' +
        opts.width + 'px scored ' + best.score + ' (signals: ' +
        (best.signals.join('; ') || 'none') + '), below the ' +
        'confident threshold ' + CONFIDENT_SCORE + '. Recorded ' +
        'Not Detected; nothing was guess-clicked.';
      return base;
    }
    if (runnerUp && runnerUp.score >= CONFIDENT_SCORE &&
        best.score - runnerUp.score < AMBIGUITY_MARGIN) {
      base.status = 'ambiguous';
      base.evidence = 'Measured';
      base.confidence_level = 'Low';
      base.reason = 'Two toggle candidates at test width ' +
        opts.width + 'px scored ' + best.score + ' and ' +
        runnerUp.score + ', within the ambiguity margin ' +
        AMBIGUITY_MARGIN + '; the evidence does not decide ' +
        'which one opens the menu, so neither was clicked.';
      return base;
    }
    base.status = 'confident';
    base.evidence = 'Measured';
    base.confidence_level = confidenceForScore(best.score);
    base.selected = {
      candidate_index: best.candidate_index,
      selector_evidence: best.selector_evidence,
      tag: best.tag,
      label: best.label,
      score: best.score,
      signals: best.signals,
      aria_controls: best.descriptor.aria_controls || null,
      panel_selector_evidence:
        best.descriptor.panel_selector_evidence || null,
      bbox: best.descriptor.bbox || null,
      identification: 'Identified by: ' + best.signals.join('; ') +
        '. Score ' + best.score + ' clears the confident ' +
        'threshold ' + CONFIDENT_SCORE +
        (runnerUp
          ? ' and beats the runner-up (' + runnerUp.score +
            ') by at least ' + AMBIGUITY_MARGIN + '.'
          : ' with no eligible runner-up.')
    };
    base.reason = 'Confident menu toggle identified at test ' +
      'width ' + opts.width + 'px: ' +
      (best.selector_evidence || best.tag) + ' (score ' +
      best.score + '). Only this toggle may be clicked.';
    return base;
  }

  function isCollapsedWidth(width) {
    return typeof width === 'number' && width <= COLLAPSED_MAX_WIDTH;
  }

  var PixelForgeAutoMenu = {
    CONFIDENT_SCORE: CONFIDENT_SCORE,
    HIGH_SCORE: HIGH_SCORE,
    AMBIGUITY_MARGIN: AMBIGUITY_MARGIN,
    COLLAPSED_MAX_WIDTH: COLLAPSED_MAX_WIDTH,
    scoreCandidate: scoreCandidate,
    refusalReasons: refusalReasons,
    selectToggle: selectToggle,
    isCollapsedWidth: isCollapsedWidth
  };
  root.PixelForgeAutoMenu = PixelForgeAutoMenu;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeAutoMenu;
  }
})(typeof window !== 'undefined' ? window : globalThis);

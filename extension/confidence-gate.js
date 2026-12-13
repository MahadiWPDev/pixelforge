/*
 * PixelForge confidence gate (PF7-022, owner order
 * 2026-12-12, from the pasted pipeline evaluation).
 *
 * Mandatory rule: Never convert uncertain detection into
 * confirmed Elementor instructions.
 *
 * Bands (score is 0..1, shown as percent):
 *   90-100  verified instruction
 *   70-89   instruction with minor uncertainty noted
 *   40-69   needs visual verification: instruction marked
 *           VERIFY FIRST, screenshot comparison step
 *           before building
 *   0-39    do not generate confirmed instructions:
 *           listed as Not Detected / needs owner
 *           Section Map decision only
 *
 * Pure shaping over captured records: no DOM, no network.
 * Loaded by popup.html and the in-page pill bar before
 * prompt-generator.js and scan-report.js. Also loadable
 * in Node for tests. No em dashes emitted.
 */
(function (root) {
  'use strict';

  function arr(v) { return Array.isArray(v) ? v : []; }

  /* Normalize any recorded confidence to 0..1, or null
   * when nothing was recorded. A missing score is never
   * upgraded to a guessed one: null means Not Detected
   * and falls in the blocked band. Level words map to
   * the middle of their evidence range only when no
   * numeric score exists, and are labelled as level
   * based by callers. */
  function normalizeScore(value) {
    if (typeof value === 'number' && isFinite(value)) {
      if (value > 1 && value <= 100) return value / 100;
      if (value >= 0 && value <= 1) return value;
      return null;
    }
    if (typeof value === 'string') {
      var s = value.trim().toLowerCase();
      if (s === 'high') return 0.9;
      if (s === 'medium') return 0.75;
      if (s === 'low') return 0.5;
      var n = parseFloat(s);
      if (isFinite(n)) return normalizeScore(n);
    }
    return null;
  }

  /* Section score: boundary evidence score wins (it is
   * the section-detection confidence), then numeric
   * confidence, then confidence level. */
  /* PF7-051: boundary score alone left complete,
   * buildable sections blocked at 32% and most at
   * 54-62% VERIFY FIRST. Measurement completeness is
   * real evidence: measured box, component tree,
   * heading/text, styles and boundary signals each add
   * a small bonus, capped at 0.89 so completeness alone
   * never claims verified. Honest gate kept: a section
   * with no measurements gets no bonus. */
  function completenessBonus(section) {
    if (!section || !section.root) return 0;
    var root = section.root;
    var bonus = 0;
    if (root.bbox && root.bbox.width > 0 &&
        root.bbox.height > 0) bonus += 0.05;
    var comps = 0, hasText = false, hasHeading = false;
    var hasMedia = false, styled = 0;
    walk(root, function (c) {
      comps++;
      if (String((c && c.text) || '').trim().length >= 3) {
        hasText = true;
      }
      if (/^h[1-6]$/.test((c && c.tag) || '') ||
          (c && c.type) === 'heading') hasHeading = true;
      if ((c && c.tag) === 'img' ||
          (c && c.type) === 'image' ||
          (c && c.tag) === 'form' ||
          ((c && c.styles) || {})['background-image'] &&
          c.styles['background-image'] !== 'none') {
        hasMedia = true;
      }
      if (c && c.styles &&
          Object.keys(c.styles).length >= 3) styled++;
    });
    if (comps >= 4) bonus += 0.05;
    if (comps >= 12) bonus += 0.05;
    if (comps >= 30) bonus += 0.05;
    if (hasText) bonus += 0.05;
    if (hasHeading) bonus += 0.05;
    if (hasMedia) bonus += 0.05;
    if (styled >= 4) bonus += 0.05;
    if (styled >= 12) bonus += 0.05;
    var st = root.styles || {};
    if (Object.keys(st).length >= 3) bonus += 0.05;
    var w = section.boundary &&
      section.boundary.evidence_weights;
    if (Array.isArray(w) && w.length >= 2) bonus += 0.05;
    return bonus;
  }
  function sectionScore(section) {
    if (!section) return null;
    var b = section.boundary || {};
    var base = null;
    if (typeof b.score === 'number') {
      base = normalizeScore(b.score);
    } else if (typeof section.confidence === 'number') {
      base = normalizeScore(section.confidence);
    } else {
      base = normalizeScore(section.confidence_level ||
        section.confidence);
    }
    if (base === null) return null;
    if (base >= 0.9) return base;
    return Math.min(0.89, base + completenessBonus(section));
  }

  function componentScore(comp) {
    if (!comp) return null;
    if (typeof comp.confidence === 'number') {
      return normalizeScore(comp.confidence);
    }
    return normalizeScore(comp.confidence_level ||
      comp.confidence);
  }

  function bandOf(score) {
    if (score === null || score === undefined) {
      return 'blocked';
    }
    if (score >= 0.9) return 'verified';
    if (score >= 0.7) return 'minor-uncertainty';
    if (score >= 0.4) return 'verify-first';
    return 'blocked';
  }

  var BAND_LABELS = {
    'verified': '90-100 verified instruction',
    'minor-uncertainty':
      '70-89 instruction with minor uncertainty',
    'verify-first': '40-69 needs visual verification',
    'blocked':
      '0-39 no confirmed instruction (Not Detected)'
  };

  function percent(score) {
    return score === null || score === undefined
      ? 'Not Detected'
      : Math.round(score * 100) + '%';
  }

  /* One gate line for a section or component. The
   * instruction wording is the contract the builder
   * follows; blocked items carry no build instruction
   * at all. */
  function gateLine(subject, score) {
    var band = bandOf(score);
    var head = '- Confidence gate (' + percent(score) +
      ', ' + BAND_LABELS[band] + '): ';
    if (band === 'verified') {
      return head + subject + ' is a verified ' +
        'instruction; build it as stated.';
    }
    if (band === 'minor-uncertainty') {
      return head + subject + ' may be built as ' +
        'stated; minor uncertainty is noted, so ' +
        'confirm the flagged values against the ' +
        'source screenshot while building.';
    }
    if (band === 'verify-first') {
      return head + 'VERIFY FIRST: ' + subject +
        ' needs visual verification before building. ' +
        'Compare the source screenshot for this ' +
        'section against the detected structure ' +
        '(boundary, grouping, element order) first; ' +
        'build only what the screenshot confirms, ' +
        'and treat anything it contradicts as Not ' +
        'Detected.';
    }
    return head + subject + ' is Not Detected for ' +
      'building purposes. No confirmed Elementor ' +
      'instruction is generated for it. It needs an ' +
      'owner Section Map decision (merge, keep, or ' +
      'rescan) before anything is built from it.';
  }

  function ruleLines() {
    return [
      '**Confidence gate (mandatory, PF7-022):** Never ' +
      'convert uncertain detection into confirmed ' +
      'Elementor instructions.',
      '- 90-100%: verified instruction, build as stated.',
      '- 70-89%: instruction with minor uncertainty ' +
      'noted; confirm flagged values against the ' +
      'source screenshot while building.',
      '- 40-69%: needs visual verification. The ' +
      'instruction is marked VERIFY FIRST; compare ' +
      'the source screenshot against the detected ' +
      'structure before building, and build only ' +
      'what the screenshot confirms.',
      '- 0-39%: do not generate confirmed ' +
      'instructions. The item is listed as Not ' +
      'Detected and needs an owner Section Map ' +
      'decision only; nothing is built from it.',
      '- A value that was not captured is never shown ' +
      'as a measured value. Uncertainty is labelled, ' +
      'never silently upgraded.'
    ];
  }

  function walk(comp, fn) {
    if (!comp) return;
    fn(comp);
    arr(comp.children).forEach(function (kid) {
      walk(kid, fn);
    });
  }

  /* Counts per band for sections and for every
   * component inside them. */
  function bandCounts(sections) {
    var counts = {
      sections: { verified: 0, 'minor-uncertainty': 0,
        'verify-first': 0, blocked: 0, total: 0 },
      components: { verified: 0, 'minor-uncertainty': 0,
        'verify-first': 0, blocked: 0, total: 0 }
    };
    arr(sections).forEach(function (section) {
      counts.sections[bandOf(sectionScore(section))]++;
      counts.sections.total++;
      walk(section && section.root, function (comp) {
        counts.components[bandOf(componentScore(comp))]++;
        counts.components.total++;
      });
    });
    return counts;
  }

  function countsLine(counts) {
    function part(c) {
      return '90-100 verified ' + c.verified +
        ', 70-89 minor uncertainty ' +
        c['minor-uncertainty'] +
        ', 40-69 VERIFY FIRST ' + c['verify-first'] +
        ', 0-39 blocked (Not Detected) ' + c.blocked +
        ' of ' + c.total;
    }
    return '- Confidence gate counts: sections: ' +
      part(counts.sections) + '; components: ' +
      part(counts.components) + '.';
  }

  var PixelForgeConfidenceGate = {
    normalizeScore: normalizeScore,
    sectionScore: sectionScore,
    componentScore: componentScore,
    bandOf: bandOf,
    percent: percent,
    gateLine: gateLine,
    ruleLines: ruleLines,
    bandCounts: bandCounts,
    countsLine: countsLine,
    BAND_LABELS: BAND_LABELS
  };
  root.PixelForgeConfidenceGate = PixelForgeConfidenceGate;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeConfidenceGate;
  }
})(typeof window !== 'undefined' ? window : globalThis);

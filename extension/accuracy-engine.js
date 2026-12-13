/*
 * PixelForge accuracy engine (PF7-023 onward, owner order
 * 2026-12-12 full speed, from the visual capture accuracy
 * research report). Pure shaping and math over captured
 * records: no DOM, no network, no clicks. Loaded by
 * popup.html and the pill before prompt-generator.js and
 * scan-report.js. Also loadable in Node for tests.
 * Evidence labels stay honest: a value not captured is
 * Not Detected, never invented. No em dashes emitted.
 */
(function (root) {
  'use strict';

  function arr(v) { return Array.isArray(v) ? v : []; }
  function num(v) {
    return (typeof v === 'number' && isFinite(v)) ? v : null;
  }
  function round(v, places) {
    var f = Math.pow(10, places || 0);
    return Math.round(v * f) / f;
  }

  /* ---- Step 1: verify loop (PF7-023) ----
   * Per-section screenshot diff panel: pixel diff ratio,
   * SSIM approximation on luminance, bbox deltas and text
   * line count. Thresholds from research: under 1 percent
   * excellent, 1 to 3 percent good, over 3 percent redo.
   * Inputs are raw RGBA arrays (canvas ImageData.data in
   * the browser, plain arrays in tests). */
  var VERIFY_THRESHOLDS = {
    excellentBelowPercent: 1,
    goodUpToPercent: 3,
    ssimTarget: 0.98,
    textBboxTolerancePx: 2,
    mediaBboxTolerancePx: 4
  };

  function luminance(data, i) {
    return 0.2126 * data[i] + 0.7152 * data[i + 1] +
      0.0722 * data[i + 2];
  }

  /* Pixel diff ratio. A pixel differs when the mean
   * absolute channel difference exceeds the per-pixel
   * threshold (default 12 of 255, anti-aliasing tolerant).
   * The per-pixel threshold and the resulting ratio are
   * different knobs and both are reported. */
  function pixelDiff(a, b, opts) {
    opts = opts || {};
    var threshold = num(opts.perPixelThreshold);
    if (threshold === null) threshold = 12;
    if (!a || !b || !a.length || !b.length) {
      return { status: 'not-detected',
        reason: 'screenshot pixels missing on one side' };
    }
    var pixels = Math.floor(Math.min(a.length, b.length) / 4);
    if (!pixels) {
      return { status: 'not-detected',
        reason: 'no comparable pixels' };
    }
    var diff = 0;
    var sumA = 0, sumB = 0, sumA2 = 0, sumB2 = 0, sumAB = 0;
    for (var p = 0; p < pixels; p++) {
      var i = p * 4;
      var d = (Math.abs(a[i] - b[i]) +
        Math.abs(a[i + 1] - b[i + 1]) +
        Math.abs(a[i + 2] - b[i + 2])) / 3;
      if (d > threshold) diff++;
      var la = luminance(a, i), lb = luminance(b, i);
      sumA += la; sumB += lb;
      sumA2 += la * la; sumB2 += lb * lb; sumAB += la * lb;
    }
    var meanA = sumA / pixels, meanB = sumB / pixels;
    var varA = Math.max(0, sumA2 / pixels - meanA * meanA);
    var varB = Math.max(0, sumB2 / pixels - meanB * meanB);
    var cov = sumAB / pixels - meanA * meanB;
    var c1 = 6.5025, c2 = 58.5225; /* (0.01*255)^2, (0.03*255)^2 */
    var ssim = ((2 * meanA * meanB + c1) * (2 * cov + c2)) /
      ((meanA * meanA + meanB * meanB + c1) *
       (varA + varB + c2));
    var ratio = diff / pixels * 100;
    return {
      status: 'measured',
      evidence: 'Measured',
      compared_pixels: pixels,
      differing_pixels: diff,
      per_pixel_threshold: threshold,
      diff_percent: round(ratio, 3),
      ssim: round(Math.max(-1, Math.min(1, ssim)), 4),
      verdict: verifyVerdict(ratio)
    };
  }

  function verifyVerdict(diffPercent) {
    if (num(diffPercent) === null) return 'not-detected';
    if (diffPercent < VERIFY_THRESHOLDS.excellentBelowPercent) {
      return 'excellent';
    }
    if (diffPercent <= VERIFY_THRESHOLDS.goodUpToPercent) {
      return 'good';
    }
    return 'redo';
  }

  function bboxDelta(source, rebuilt, kind) {
    if (!source || !rebuilt) {
      return { status: 'not-detected',
        reason: 'bbox missing on one side' };
    }
    var dx = round((rebuilt.x || 0) - (source.x || 0), 2);
    var dy = round((rebuilt.y || 0) - (source.y || 0), 2);
    var dw = round((rebuilt.width || 0) - (source.width || 0), 2);
    var dh = round((rebuilt.height || 0) -
      (source.height || 0), 2);
    var tol = kind === 'media'
      ? VERIFY_THRESHOLDS.mediaBboxTolerancePx
      : VERIFY_THRESHOLDS.textBboxTolerancePx;
    var worst = Math.max(Math.abs(dx), Math.abs(dy),
      Math.abs(dw), Math.abs(dh));
    return { status: 'measured', evidence: 'Measured',
      dx: dx, dy: dy, dwidth: dw, dheight: dh,
      tolerance_px: tol, within_tolerance: worst <= tol };
  }

  /* One section verify record. Any missing input stays
   * Not Detected; the verdict never upgrades past the
   * weakest measured input. */
  function verifySection(input) {
    input = input || {};
    var diff = pixelDiff(input.source_pixels,
      input.rebuilt_pixels, input);
    var bbox = bboxDelta(input.source_bbox,
      input.rebuilt_bbox, input.kind);
    var lines = { status: 'not-detected',
      reason: 'line counts missing on one side' };
    if (num(input.source_lines) !== null &&
        num(input.rebuilt_lines) !== null) {
      lines = { status: 'measured', evidence: 'Measured',
        source: input.source_lines,
        rebuilt: input.rebuilt_lines,
        match: input.source_lines === input.rebuilt_lines };
    }
    var verdict = diff.status === 'measured'
      ? diff.verdict : 'not-detected';
    if (verdict !== 'redo' && lines.status === 'measured' &&
        !lines.match) {
      verdict = 'redo';
    }
    if (verdict === 'excellent' &&
        bbox.status === 'measured' && !bbox.within_tolerance) {
      verdict = 'good';
    }
    return {
      section: input.section || 'unnamed',
      diff: diff, bbox: bbox, lines: lines,
      verdict: verdict,
      action: verdict === 'redo'
        ? 'Redo this section: fix the largest measured ' +
          'delta first, re-screenshot at the same viewport, ' +
          'and accept the fix only if the diff percent ' +
          'measurably improves.'
        : verdict === 'not-detected'
          ? 'Not Detected: capture both screenshots before ' +
            'claiming a match.'
          : 'Accept and move to the next section.'
    };
  }

  function verifyLines() {
    return [
      '**Verify loop (mandatory, PF7-023):** after building ' +
      'each section, screenshot the rebuilt section and the ' +
      'source section at the same viewport width and DPR, ' +
      'then compare per section, never whole page. Diff ' +
      'under 1 percent is excellent, 1 to 3 percent is ' +
      'good, over 3 percent means redo the section. SSIM ' +
      'target 0.98 or higher. Text bbox delta within 2px, ' +
      'media within 4px, heading line count must match ' +
      'exactly. Fix the largest measured delta first ' +
      '(padding, gap, font size, image box), re-screenshot, ' +
      'and accept a fix only if the diff measurably ' +
      'improves. Measure the noise floor first: two ' +
      'screenshots of the same build must diff near zero ' +
      'before any threshold means anything. No detail ' +
      'is truncated to shrink the prompt: every measured ' +
      'value stays; section-wise prompts solve size, ' +
      'never detail removal.'
    ];
  }

  /* ---- Step 2: authored CSS preservation (PF7-024) ----
   * Authored intent (clamp, percent, fr, vw, var) is kept
   * beside the computed px fallback. Computed alone
   * reproduces one viewport and breaks at other widths. */
  function authoredKind(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    var v = value.toLowerCase();
    if (v.indexOf('clamp(') !== -1) return 'clamp';
    if (v.indexOf('var(') !== -1) return 'variable';
    if (/(^|[^a-z])calc\(/.test(v)) return 'calc';
    if (/%/.test(v)) return 'percent';
    if (/\bfr\b/.test(v)) return 'fr';
    if (/\b(vw|vh|vmin|vmax|svw|svh|dvw|dvh)\b/.test(v)) {
      return 'viewport-unit';
    }
    if (/\b(em|rem)\b/.test(v)) return 'relative-unit';
    if (/\bpx\b/.test(v)) return 'px';
    return 'keyword';
  }
  function isFluidKind(kind) {
    return ['clamp','variable','calc','percent','fr',
      'viewport-unit','relative-unit'].indexOf(kind) !== -1;
  }
  /* One property record. Authored missing stays
   * Not Detected; computed is never relabelled authored. */
  function authoredRecord(property, authored, computed) {
    var kind = authoredKind(authored);
    return {
      property: property,
      authored: kind ? String(authored).trim() : null,
      authored_kind: kind,
      authored_evidence: kind ? 'Source' : 'Not Detected',
      fluid: isFluidKind(kind),
      computed: (computed === undefined || computed === null ||
        computed === '') ? null : String(computed),
      computed_evidence: computed ? 'Measured' : 'Not Detected',
      instruction: kind
        ? (isFluidKind(kind)
          ? 'Preserve the authored value exactly in scoped ' +
            'Custom CSS or the native fluid control; use the ' +
            'computed px only as the fallback at the capture ' +
            'viewport. Never freeze a fluid value to px.'
          : 'Use the authored value; computed confirms it.')
        : 'Authored value Not Detected: use the computed ' +
          'value and verify at tablet and mobile widths.'
    };
  }
  /* Scan authored declarations (matched rules / inline)
   * and keep only fluid or variable ones worth preserving. */
  function fluidDeclarations(declarations) {
    var out = [];
    arr(declarations).forEach(function (d) {
      if (!d) return;
      var rec = authoredRecord(d.property || d.name,
        d.authored || d.value, d.computed);
      if (rec.fluid) out.push(rec);
    });
    return out;
  }
  function authoredLines(records) {
    var fluid = arr(records).filter(function (r) {
      return r && r.fluid;
    });
    var lines = ['**Authored CSS preservation ' +
      '(PF7-024):** clamp(), percent, fr, vw and var() ' +
      'values are authored intent (Source). Preserve them ' +
      'exactly; the computed px beside each is only the ' +
      'fallback at the capture viewport. Freezing a fluid ' +
      'value to px breaks every other width.'];
    fluid.forEach(function (r) {
      lines.push('- ' + r.property + ': authored "' +
        r.authored + '" (' + r.authored_kind + ', Source)' +
        (r.computed ? ', computed fallback ' + r.computed +
          ' (Measured)' : ', computed Not Detected') + '.');
    });
    if (!fluid.length) {
      lines.push('- No fluid authored declarations were ' +
        'captured (Not Detected where high-fidelity did ' +
        'not run); computed values stand, verified per ' +
        'breakpoint.');
    }
    return lines;
  }


  /* ---- Step 3: breakpoint discovery (PF7-025) ----
   * Discover real breakpoints from same-origin CSSOM
   * media/container rules instead of assuming a ladder.
   * Cross-origin sheets that refuse cssRules are counted
   * Not Detected, never fetched or guessed. */
  function parseConditionWidths(condition, rootFontPx) {
    var out = [];
    if (typeof condition !== 'string') return out;
    var root = num(rootFontPx) || 16;
    var re = /(min|max)-width\s*:\s*([0-9.]+)\s*(px|em|rem)/gi;
    var m;
    while ((m = re.exec(condition)) !== null) {
      var v = parseFloat(m[2]);
      if (m[3].toLowerCase() !== 'px') v = v * root;
      out.push({ kind: m[1].toLowerCase(), width: round(v, 2),
        unit: m[3].toLowerCase() });
    }
    /* Range syntax: (width <= 900px), (600px < width) */
    var re2 = /width\s*(<=|<|>=|>)\s*([0-9.]+)\s*(px|em|rem)/gi;
    while ((m = re2.exec(condition)) !== null) {
      var v2 = parseFloat(m[2]);
      if (m[3].toLowerCase() !== 'px') v2 = v2 * root;
      out.push({ kind: (m[1].indexOf('<') !== -1)
        ? 'max' : 'min', width: round(v2, 2),
        unit: m[3].toLowerCase() });
    }
    return out;
  }
  /* rules: [{condition, type:'media'|'container'}] from a
   * CSSOM walk. Returns discovered widths with evidence. */
  function discoverBreakpoints(rules, opts) {
    opts = opts || {};
    var byWidth = {};
    arr(rules).forEach(function (r) {
      if (!r) return;
      parseConditionWidths(r.condition || r.conditionText,
        opts.rootFontPx).forEach(function (w) {
        var key = String(w.width);
        if (!byWidth[key]) {
          byWidth[key] = { width: w.width, kinds: [],
            sources: [], evidence: 'Source' };
        }
        if (byWidth[key].kinds.indexOf(w.kind) === -1) {
          byWidth[key].kinds.push(w.kind);
        }
        var src = (r.type || 'media') + ': ' +
          (r.condition || r.conditionText);
        if (byWidth[key].sources.indexOf(src) === -1) {
          byWidth[key].sources.push(src);
        }
      });
    });
    var widths = Object.keys(byWidth).map(function (k) {
      return byWidth[k];
    }).sort(function (a, b) { return a.width - b.width; });
    return {
      status: widths.length ? 'measured' : 'not-detected',
      evidence: widths.length ? 'Source' : 'Not Detected',
      breakpoints: widths,
      inaccessible_sheets: num(opts.inaccessibleSheets) || 0,
      note: widths.length
        ? 'Discovered from authored CSS rules (Source).'
        : 'No media/container width rules captured: ' +
          'breakpoints Not Detected, fixed test ladder ' +
          'stands labelled as test widths only.'
    };
  }
  /* Responsive ladder driven by discovered breakpoints:
   * probe just inside and outside each edge, plus the
   * Elementor bucket edges 1024 and 767 and a desktop
   * representative. Capped, deduplicated, sorted desc. */
  function ladderFromBreakpoints(discovered, opts) {
    opts = opts || {};
    var cap = num(opts.cap) || 12;
    var set = { 1440: true, 1024: true, 767: true, 390: true };
    arr(discovered && discovered.breakpoints).forEach(
      function (b) {
        [b.width - 1, b.width, b.width + 1].forEach(
          function (w) {
            w = Math.round(w);
            if (w >= 320 && w <= 1920) set[w] = true;
          });
      });
    var widths = Object.keys(set).map(Number)
      .sort(function (a, b) { return b - a; });
    var truncated = widths.length > cap;
    if (truncated) {
      /* Keep bucket edges and the widest/narrowest, then
       * evenly sample the rest. Truncation is recorded. */
      var keep = [1440, 1024, 767, 390];
      var rest = widths.filter(function (w) {
        return keep.indexOf(w) === -1;
      });
      var room = cap - keep.length;
      for (var i = 0; i < room && rest.length; i++) {
        keep.push(rest[Math.floor(i * rest.length / room)]);
      }
      widths = keep.sort(function (a, b) { return b - a; });
    }
    return { widths: widths, truncated: truncated,
      evidence: discovered && discovered.breakpoints &&
        discovered.breakpoints.length ? 'Source' : 'Inferred' };
  }
  /* Bands that do not align with Elementor 1024/767 are
   * flagged, never averaged away. */
  function unalignedBands(discovered) {
    var out = [];
    arr(discovered && discovered.breakpoints).forEach(
      function (b) {
        if (b.width === 1024 || b.width === 767) return;
        var bucket = b.width > 1024 ? 'desktop/tablet edge ' +
          'inside desktop' : b.width > 767
          ? 'inside Elementor tablet (768-1024)'
          : 'inside Elementor mobile (up to 767)';
        out.push({ width: b.width, bucket: bucket,
          evidence: 'Source',
          instruction: 'Source switches at ' + b.width +
            'px, ' + bucket + '. Either enable a matching ' +
            'Elementor breakpoint or reproduce with a scoped ' +
            'media query at ' + b.width + 'px. Never average ' +
            'the two sides into one setting.' });
      });
    return out;
  }
  function breakpointLines(discovered) {
    var lines = ['**Breakpoint discovery (PF7-025):** ' +
      'responsive widths come from the page authored CSS, ' +
      'not an assumed ladder.'];
    if (!discovered || !arr(discovered.breakpoints).length) {
      lines.push('- Discovered breakpoints: Not Detected ' +
        '(no same-origin media/container rules captured' +
        (discovered && discovered.inaccessible_sheets
          ? ', ' + discovered.inaccessible_sheets +
            ' cross-origin sheet(s) inaccessible' : '') +
        '). Test widths are samples only.');
      return lines;
    }
    lines.push('- Discovered (Source): ' +
      discovered.breakpoints.map(function (b) {
        return b.width + 'px (' + b.kinds.join('/') + ')';
      }).join(', ') + '.');
    unalignedBands(discovered).forEach(function (b) {
      lines.push('- Unaligned band: ' + b.instruction);
    });
    return lines;
  }


  /* ---- Step 4: deterministic capture (PF7-026) ----
   * Same page, same pixels, every run: fonts ready,
   * images decoded, lazy content pre-scrolled, baseline
   * animations frozen, two identical stability hashes
   * before measuring. Animation inventory is recorded
   * separately so freezing never erases the motion spec. */
  var FREEZE_CSS = '*,*::before,*::after{' +
    'animation-play-state:paused !important;' +
    'transition:none !important;' +
    'caret-color:transparent !important}';
  function deterministicPlan() {
    return [
      { step: 'fonts-ready', evidence: 'Measured',
        detail: 'Wait document.fonts.ready and load each ' +
          'used face before measuring text.' },
      { step: 'image-decode', evidence: 'Measured',
        detail: 'Decode in-viewport images; a timed-out ' +
          'image is recorded, never silently measured.' },
      { step: 'lazy-pre-scroll', evidence: 'Measured',
        detail: 'Scroll through the page once to trigger ' +
          'lazy content, then return to top and settle.' },
      { step: 'animation-freeze', evidence: 'Measured',
        detail: 'Freeze animations for baseline screenshots ' +
          'only; inventory keyframes and transitions ' +
          'separately before freezing.' },
      { step: 'stability', evidence: 'Measured',
        detail: 'Two consecutive section-rect hashes must ' +
          'match before capture; mismatch is recorded as ' +
          'unstable, not averaged.' },
      { step: 'dpr-normalize', evidence: 'Measured',
        detail: 'Measure at DPR 1, record DPR with every ' +
          'screenshot, normalize coordinates to CSS px.' }
    ];
  }
  /* Hash of section rects for the stability check. */
  function rectHash(rects) {
    var text = arr(rects).map(function (r) {
      return [Math.round(r.x || 0), Math.round(r.y || 0),
        Math.round(r.width || 0),
        Math.round(r.height || 0)].join(',');
    }).join(';');
    var h = 5381;
    for (var i = 0; i < text.length; i++) {
      h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
    }
    return 'pf-' + h.toString(16);
  }
  function stabilityRecord(firstRects, secondRects) {
    var a = rectHash(firstRects), b = rectHash(secondRects);
    return { stable: a === b, first_hash: a, second_hash: b,
      evidence: 'Measured',
      note: a === b
        ? 'Two consecutive measurements identical.'
        : 'Layout still moving between measurements: ' +
          'values from this capture carry instability, ' +
          're-capture after settle.' };
  }
  function deterministicLines(record) {
    var lines = ['**Deterministic capture (PF7-026):** ' +
      'fonts ready, images decoded, lazy content ' +
      'pre-scrolled, baseline animations frozen for ' +
      'screenshots (motion inventoried separately), DPR ' +
      'recorded and normalized to CSS px.'];
    if (record && record.stability) {
      lines.push('- Stability: ' +
        (record.stability.stable ? 'stable (' +
          record.stability.first_hash + ')'
          : 'UNSTABLE between measurements, re-capture ' +
            'after settle before trusting pixel values') +
        ' (Measured).');
    } else {
      lines.push('- Stability: Not Detected in this ' +
        'capture record.');
    }
    return lines;
  }


  /* ---- Step 5: image geometry (PF7-027) ----
   * Visible source rect from object-fit/position,
   * clipping-ancestor intersection, background layer
   * parsing with cyclic alignment. Missing intrinsic
   * size stays Not Detected. */
  function parseObjectPosition(pos) {
    var x = 0.5, y = 0.5;
    if (typeof pos !== 'string') return { x: x, y: y };
    var parts = pos.trim().toLowerCase().split(/\s+/);
    function val(t, axis) {
      if (t === 'left' || t === 'top') return 0;
      if (t === 'right' || t === 'bottom') return 1;
      if (t === 'center') return 0.5;
      if (/%$/.test(t)) return parseFloat(t) / 100;
      return null;
    }
    if (parts.length >= 1) {
      var vx = val(parts[0]);
      if (vx !== null) x = vx;
    }
    if (parts.length >= 2) {
      var vy = val(parts[1]);
      if (vy !== null) y = vy;
    }
    return { x: x, y: y };
  }
  function visibleSourceRect(box, intrinsic, fit, position) {
    if (!box || !intrinsic || !num(box.width) ||
        !num(box.height) || !num(intrinsic.width) ||
        !num(intrinsic.height) || !intrinsic.width ||
        !intrinsic.height) {
      return { status: 'not-detected',
        reason: 'box or intrinsic size missing' };
    }
    fit = (fit || 'fill').toLowerCase();
    var pos = parseObjectPosition(position);
    var scaleX = box.width / intrinsic.width;
    var scaleY = box.height / intrinsic.height;
    var scale, renderedW, renderedH;
    if (fit === 'cover') {
      scale = Math.max(scaleX, scaleY);
    } else if (fit === 'contain') {
      scale = Math.min(scaleX, scaleY);
    } else if (fit === 'none') {
      scale = 1;
    } else if (fit === 'scale-down') {
      scale = Math.min(1, scaleX, scaleY);
    } else { /* fill: distortion, whole source visible */
      return { status: 'measured', evidence: 'Measured',
        fit: 'fill', distorted: scaleX !== scaleY,
        source_rect: { x: 0, y: 0,
          width: intrinsic.width, height: intrinsic.height },
        rendered: { width: box.width, height: box.height },
        cropped_percent: { x: 0, y: 0 } };
    }
    renderedW = intrinsic.width * scale;
    renderedH = intrinsic.height * scale;
    var offsetX = (box.width - renderedW) * pos.x;
    var offsetY = (box.height - renderedH) * pos.y;
    var srcX = Math.max(0, -offsetX / scale);
    var srcY = Math.max(0, -offsetY / scale);
    var srcW = Math.min(intrinsic.width - srcX,
      box.width / scale);
    var srcH = Math.min(intrinsic.height - srcY,
      box.height / scale);
    return { status: 'measured', evidence: 'Measured',
      fit: fit, scale: round(scale, 4),
      rendered: { width: round(renderedW, 2),
        height: round(renderedH, 2) },
      offset: { x: round(offsetX, 2), y: round(offsetY, 2) },
      source_rect: { x: round(srcX, 2), y: round(srcY, 2),
        width: round(srcW, 2), height: round(srcH, 2) },
      cropped_percent: {
        x: round((1 - srcW / intrinsic.width) * 100, 2),
        y: round((1 - srcH / intrinsic.height) * 100, 2) },
      letterbox: fit === 'contain'
        ? { x: round(Math.max(0, offsetX), 2),
            y: round(Math.max(0, offsetY), 2) } : null };
  }
  /* Intersect rect with clipping ancestors. Each clip:
   * {x,y,width,height,radius?}. Returns visible rect. */
  function clippingIntersection(rect, clips) {
    if (!rect || !num(rect.width)) {
      return { status: 'not-detected',
        reason: 'rect missing' };
    }
    var x1 = rect.x || 0, y1 = rect.y || 0;
    var x2 = x1 + rect.width, y2 = y1 + rect.height;
    var applied = 0;
    arr(clips).forEach(function (c) {
      if (!c || !num(c.width)) return;
      x1 = Math.max(x1, c.x || 0);
      y1 = Math.max(y1, c.y || 0);
      x2 = Math.min(x2, (c.x || 0) + c.width);
      y2 = Math.min(y2, (c.y || 0) + c.height);
      applied++;
    });
    var w = Math.max(0, x2 - x1), h = Math.max(0, y2 - y1);
    return { status: 'measured', evidence: 'Measured',
      clips_applied: applied,
      visible: { x: round(x1, 2), y: round(y1, 2),
        width: round(w, 2), height: round(h, 2) },
      fully_clipped: w === 0 || h === 0,
      visible_percent: rect.width && rect.height
        ? round(w * h / (rect.width * rect.height) * 100, 2)
        : null };
  }
  /* Split a CSS list on top-level commas only. */
  function splitCssList(value) {
    var out = [], depth = 0, cur = '';
    String(value || '').split('').forEach(function (ch) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) {
        out.push(cur.trim()); cur = '';
      } else cur += ch;
    });
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  /* Background layers aligned cyclically: shorter
   * size/position/repeat lists repeat. First layer is
   * topmost. */
  function backgroundLayers(styles) {
    styles = styles || {};
    var images = splitCssList(styles['background-image']);
    if (!images.length || images[0] === 'none') {
      return { status: 'not-detected',
        reason: 'no background image layers', layers: [] };
    }
    var sizes = splitCssList(styles['background-size']);
    var positions = splitCssList(
      styles['background-position']);
    var repeats = splitCssList(styles['background-repeat']);
    function pick(list, i, fallback) {
      return list.length ? list[i % list.length] : fallback;
    }
    var layers = images.map(function (img, i) {
      var kind = /^url\(/i.test(img) ? 'image'
        : /gradient\(/i.test(img) ? 'gradient' : 'other';
      return { index: i, kind: kind, image: img,
        size: pick(sizes, i, 'auto'),
        position: pick(positions, i, '0% 0%'),
        repeat: pick(repeats, i, 'repeat'),
        topmost: i === 0, evidence: 'Measured' };
    });
    return { status: 'measured', evidence: 'Measured',
      layers: layers,
      note: 'First layer paints on top; gradient over ' +
        'photo is the common hero pattern. Reproduce ' +
        'layer order exactly.' };
  }
  function imageGeometryLines(record) {
    var lines = ['**Image geometry (PF7-027):** build ' +
      'the visible clipped box, never the raw image. ' +
      'Cover crops, contain letterboxes, fill distorts; ' +
      'the captured object-fit decides.'];
    if (record && record.visible_source &&
        record.visible_source.status === 'measured') {
      var v = record.visible_source;
      lines.push('- Visible source rect ' +
        v.source_rect.width + 'x' + v.source_rect.height +
        ' of the intrinsic image, cropped ' +
        v.cropped_percent.x + '% horizontally and ' +
        v.cropped_percent.y + '% vertically (Measured).');
    } else {
      lines.push('- Visible source rect: Not Detected ' +
        '(intrinsic size missing); verify crop visually.');
    }
    return lines;
  }


  /* ---- Step 6: section fusion (PF7-028) ----
   * VIPS-style signals added to boundary confidence:
   * whitespace XY-cut gaps, background discontinuity,
   * repeated-sibling mining. Signals adjust a score,
   * they never invent a section alone. */
  /* Horizontal whitespace bands between stacked boxes:
   * projection-profile gaps taller than minGap. */
  function whitespaceBands(boxes, minGap) {
    var sorted = arr(boxes).filter(function (b) {
      return b && num(b.y) !== null && num(b.height);
    }).slice().sort(function (a, b) { return a.y - b.y; });
    var bands = [], cursor = null;
    sorted.forEach(function (b) {
      if (cursor !== null && b.y - cursor >= (minGap || 24)) {
        bands.push({ y: cursor, height: round(b.y - cursor, 2),
          evidence: 'Measured' });
      }
      cursor = Math.max(cursor === null ? -Infinity : cursor,
        b.y + b.height);
    });
    return bands;
  }
  function backgroundDiscontinuity(above, below) {
    var a = above && (above.background ||
      (above.styles && above.styles['background-color']));
    var b = below && (below.background ||
      (below.styles && below.styles['background-color']));
    if (!a || !b) {
      return { status: 'not-detected',
        reason: 'background missing on one side' };
    }
    var transparent = function (v) {
      return /transparent|rgba\([^)]*,\s*0\)/.test(
        String(v).toLowerCase());
    };
    if (transparent(a) || transparent(b)) {
      return { status: 'measured', evidence: 'Measured',
        discontinuity: false,
        note: 'Transparent side inherits page background: ' +
          'no visual boundary from colour alone.' };
    }
    return { status: 'measured', evidence: 'Measured',
      discontinuity: String(a) !== String(b),
      above: a, below: b };
  }
  /* Repeated siblings: same tag/type, similar size.
   * Three or more is a component pattern, not sections. */
  function repeatedSiblings(children) {
    var groups = {};
    arr(children).forEach(function (c) {
      if (!c) return;
      var w = c.bbox ? Math.round((c.bbox.width || 0) / 20)
        : 0;
      var key = (c.type || c.tag || 'node') + ':' + w;
      groups[key] = (groups[key] || 0) + 1;
    });
    return Object.keys(groups).filter(function (k) {
      return groups[k] >= 3;
    }).map(function (k) {
      return { signature: k, count: groups[k],
        evidence: 'Measured',
        note: 'Repeated component pattern: build once, ' +
          'repeat ' + groups[k] + ' times inside one ' +
          'section. Never promote each repeat to a section.' };
    });
  }
  /* Fuse signals into a boundary score adjustment.
   * Weights stay small: fusion breaks ties, the base
   * evidence still decides. */
  function fusionAdjustment(signals) {
    signals = signals || {};
    var delta = 0, reasons = [];
    if (signals.whitespace_gap_px >= 48) {
      delta += 0.06;
      reasons.push('whitespace separator ' +
        signals.whitespace_gap_px + 'px (+0.06)');
    } else if (signals.whitespace_gap_px >= 24) {
      delta += 0.03;
      reasons.push('whitespace separator ' +
        signals.whitespace_gap_px + 'px (+0.03)');
    }
    if (signals.background_discontinuity === true) {
      delta += 0.08;
      reasons.push('background discontinuity (+0.08)');
    } else if (signals.background_discontinuity === false) {
      delta -= 0.05;
      reasons.push('same background, no separator (-0.05)');
    }
    if (signals.repeated_pattern === true) {
      delta -= 0.1;
      reasons.push('repeated sibling pattern, component ' +
        'not section (-0.10)');
    }
    if (signals.identical_rect_wrapper === true) {
      delta -= 0.12;
      reasons.push('identical-rect wrapper chain, ' +
        'collapse (-0.12)');
    }
    return { delta: round(delta, 3), reasons: reasons,
      evidence: reasons.length ? 'Measured' : 'Not Detected' };
  }
  function fusedScore(baseScore, signals) {
    if (num(baseScore) === null) {
      return { status: 'not-detected',
        reason: 'base score missing, fusion cannot ' +
          'invent one' };
    }
    var adj = fusionAdjustment(signals);
    var score = Math.max(0, Math.min(1, baseScore + adj.delta));
    return { status: 'measured', evidence: 'Measured',
      base: baseScore, delta: adj.delta,
      score: round(score, 3), reasons: adj.reasons };
  }


  /* ---- Step 7: interaction state graph (PF7-029) ----
   * Hover/focus/active diffs summarized from forced
   * pseudo-state records; accordion/carousel/tab/menu
   * states inventoried. No extra clicking beyond the
   * approved mobile menu toggle: states not captured
   * stay Not Detected. */
  function stateDiff(baseStyles, stateStyles) {
    var changes = [];
    var keys = {};
    Object.keys(baseStyles || {}).forEach(function (k) {
      keys[k] = true;
    });
    Object.keys(stateStyles || {}).forEach(function (k) {
      keys[k] = true;
    });
    Object.keys(keys).sort().forEach(function (k) {
      var from = baseStyles ? baseStyles[k] : undefined;
      var to = stateStyles ? stateStyles[k] : undefined;
      if (String(from) !== String(to)) {
        changes.push({ property: k,
          from: from === undefined ? null : from,
          to: to === undefined ? null : to,
          evidence: 'Measured' });
      }
    });
    return changes;
  }
  /* records: [{id,label,states:{hover:{...},focus:{...},
   * active:{...}},base:{...}}] */
  function interactionGraph(records) {
    var nodes = [], edges = [];
    var tested = 0, changed = 0;
    arr(records).forEach(function (r) {
      if (!r) return;
      var states = r.states || {};
      ['hover', 'focus', 'active'].forEach(function (st) {
        if (!states[st]) return;
        tested++;
        var diff = stateDiff(r.base || {}, states[st]);
        if (diff.length) changed++;
        edges.push({ from: (r.id || r.label || 'element') +
          ':base', to: (r.id || r.label || 'element') +
          ':' + st, state: st, changes: diff,
          evidence: 'Measured' });
      });
      nodes.push({ id: r.id || r.label || 'element',
        label: r.label || r.id || 'element',
        states_captured: Object.keys(states),
        evidence: Object.keys(states).length
          ? 'Measured' : 'Not Detected' });
    });
    return { nodes: nodes, edges: edges,
      summary: { elements: nodes.length,
        states_tested: tested, states_changed: changed,
        evidence: tested ? 'Measured' : 'Not Detected' } };
  }
  /* Discrete component inventory from captured kinds. */
  function componentStates(components) {
    var kinds = { accordion: 0, carousel: 0, tabs: 0,
      menu: 0, dropdown: 0, modal: 0 };
    var details = [];
    arr(components).forEach(function (c) {
      if (!c) return;
      var kind = String(c.kind || c.type || '').toLowerCase();
      Object.keys(kinds).forEach(function (k) {
        if (kind.indexOf(k) !== -1) {
          kinds[k]++;
          details.push({ kind: k,
            label: c.label || c.suggested_name || k,
            open_state: c.open_state || 'Not Detected',
            slides: num(c.unique_slide_count) ||
              num(c.slide_count) || null,
            evidence: 'Measured' });
        }
      });
    });
    return { counts: kinds, details: details,
      evidence: details.length ? 'Measured' : 'Not Detected',
      note: 'Hidden slides and panels are captured from ' +
        'the DOM in local track coordinates; open states ' +
        'not captured stay Not Detected, never guessed.' };
  }
  function interactionLines(graph, components) {
    var lines = ['**Interaction state graph (PF7-029):** ' +
      'hover, focus and active differences below are ' +
      'measured by forced pseudo-state; reproduce them ' +
      'in native hover controls first, scoped Custom CSS ' +
      'only where native cannot.'];
    if (graph && graph.summary) {
      lines.push('- States tested ' +
        graph.summary.states_tested + ', changed ' +
        graph.summary.states_changed + ' (' +
        graph.summary.evidence + ').');
    }
    if (components) {
      var c = components.counts || {};
      lines.push('- Components: accordion ' +
        (c.accordion || 0) + ', carousel ' +
        (c.carousel || 0) + ', tabs ' + (c.tabs || 0) +
        ', menu ' + (c.menu || 0) + ', dropdown ' +
        (c.dropdown || 0) + ' (' + components.evidence +
        ').');
    }
    return lines;
  }


  /* ---- Step 8: confidence recalibration (PF7-030) ----
   * Confidence must predict measured QA diff. Given
   * past outcomes (predicted score, measured diff
   * percent), compute calibration error per band and a
   * bounded adjustment. No outcomes: Not Detected, the
   * recorded confidence stands unchanged. */
  function recalibrate(outcomes) {
    var rows = arr(outcomes).filter(function (o) {
      return o && num(o.predicted) !== null &&
        num(o.diff_percent) !== null;
    });
    if (!rows.length) {
      return { status: 'not-detected',
        reason: 'no QA outcomes recorded yet; confidence ' +
          'stands as recorded, recalibration hook ready' };
    }
    var bands = [
      { name: 'verified', min: 0.9, max: 1.01 },
      { name: 'minor-uncertainty', min: 0.7, max: 0.9 },
      { name: 'verify-first', min: 0.4, max: 0.7 },
      { name: 'blocked', min: 0, max: 0.4 }
    ];
    var report = bands.map(function (b) {
      var inBand = rows.filter(function (o) {
        return o.predicted >= b.min && o.predicted < b.max;
      });
      if (!inBand.length) {
        return { band: b.name, samples: 0,
          status: 'not-detected' };
      }
      var meanDiff = inBand.reduce(function (t, o) {
        return t + o.diff_percent;
      }, 0) / inBand.length;
      var redoRate = inBand.filter(function (o) {
        return o.diff_percent > 3;
      }).length / inBand.length;
      return { band: b.name, samples: inBand.length,
        status: 'measured', evidence: 'Measured',
        mean_diff_percent: round(meanDiff, 3),
        redo_rate: round(redoRate, 3),
        /* Bounded nudge: high redo rate lowers future
         * scores in this band, clean history raises
         * slightly. Never crosses a band by itself. */
        adjustment: round(Math.max(-0.15,
          Math.min(0.05, 0.05 - redoRate * 0.2)), 3) };
    });
    return { status: 'measured', evidence: 'Measured',
      samples: rows.length, bands: report };
  }
  function applyRecalibration(score, calibration) {
    if (num(score) === null || !calibration ||
        calibration.status !== 'measured') {
      return { score: score, adjusted: false,
        evidence: 'Not Detected' };
    }
    var band = calibration.bands.filter(function (b) {
      return b.status === 'measured' &&
        ((b.band === 'verified' && score >= 0.9) ||
         (b.band === 'minor-uncertainty' && score >= 0.7 &&
          score < 0.9) ||
         (b.band === 'verify-first' && score >= 0.4 &&
          score < 0.7) ||
         (b.band === 'blocked' && score < 0.4));
    })[0];
    if (!band) {
      return { score: score, adjusted: false,
        evidence: 'Not Detected' };
    }
    return { score: round(Math.max(0, Math.min(1,
      score + band.adjustment)), 3), adjusted: true,
      band: band.band, adjustment: band.adjustment,
      evidence: 'Measured' };
  }

  /* Aggregate accuracy summary from a Blueprint:
   * discovered breakpoints from authored media rules,
   * interaction counts, verify thresholds. Every field
   * carries evidence; missing capture stays
   * Not Detected. */
  function accuracySummary(blueprint) {
    blueprint = blueprint || {};
    var responsive = blueprint.responsive || {};
    var media = responsive.authored_media || {};
    var rules = arr(media.media_rules ||
      media.conditional_records).map(function (r) {
        return { condition: r.query_text || r.condition ||
          r.condition_text || '',
          type: r.type || 'media' };
      });
    var discovered = discoverBreakpoints(rules, {
      rootFontPx: media.root_font_size_px,
      inaccessibleSheets: media.sheets_inaccessible || 0
    });
    var interactions = blueprint.interactions || {};
    var counts = interactions.counts_by_kind || {};
    var components = componentStates(
      Object.keys(counts).reduce(function (acc, k) {
        for (var i = 0; i < counts[k]; i++) {
          acc.push({ kind: k });
        }
        return acc;
      }, []));
    var calibration = recalibrate(
      blueprint.qa_outcomes || []);
    return {
      verify_thresholds: VERIFY_THRESHOLDS,
      breakpoints: discovered,
      ladder: ladderFromBreakpoints(discovered),
      unaligned_bands: unalignedBands(discovered),
      components: components,
      calibration: calibration,
      evidence: 'Measured'
    };
  }
  function accuracyLines(blueprint) {
    var summary = accuracySummary(blueprint);
    var lines = [];
    lines = lines.concat(verifyLines());
    lines = lines.concat(authoredLines(
      blueprint && blueprint.fluid_declarations));
    lines = lines.concat(breakpointLines(
      summary.breakpoints));
    lines = lines.concat(deterministicLines(
      blueprint && blueprint.deterministic_capture));
    lines = lines.concat(imageGeometryLines(null));
    lines = lines.concat(interactionLines(null,
      summary.components));
    lines = lines.concat(regionLines(blueprint));
    lines.push('**Confidence recalibration (PF7-030):** ' +
      (summary.calibration.status === 'measured'
        ? 'calibrated against ' + summary.calibration.samples +
          ' measured QA outcome(s) (Measured).'
        : 'no QA outcomes recorded yet (Not Detected); ' +
          'record each section diff percent after rebuild ' +
          'so confidence learns from measured results.'));
    return lines;
  }


  /* ---- Drag-select region capture (PF7-032) ----
   * Owner addition: drag a box like a screenshot tool,
   * everything intersecting the box is captured, with
   * geometry relative to the box. Pure filter over a
   * Blueprint; the drag overlay lives in the pill. */
  function rectsIntersect(a, b) {
    if (!a || !b) return false;
    return (a.x || 0) < (b.x || 0) + (b.width || 0) &&
      (a.x || 0) + (a.width || 0) > (b.x || 0) &&
      (a.y || 0) < (b.y || 0) + (b.height || 0) &&
      (a.y || 0) + (a.height || 0) > (b.y || 0);
  }
  function relativeBbox(bbox, region) {
    if (!bbox) return bbox;
    return Object.assign({}, bbox, {
      x: round((bbox.x || 0) - (region.x || 0), 2),
      y: round((bbox.y || 0) - (region.y || 0), 2),
      page_x: bbox.x, page_y: bbox.y
    });
  }
  function filterComponent(comp, region) {
    if (!comp) return null;
    var kids = arr(comp.children).map(function (c) {
      return filterComponent(c, region);
    }).filter(Boolean);
    var hit = rectsIntersect(comp.bbox, region);
    if (!hit && !kids.length) return null;
    var clone = Object.assign({}, comp);
    clone.bbox = relativeBbox(comp.bbox, region);
    clone.children = kids;
    clone.region_intersects = hit;
    return clone;
  }
  function regionFilter(blueprint, region) {
    if (!blueprint || !region || !num(region.width) ||
        !num(region.height) || region.width < 8 ||
        region.height < 8) {
      return { status: 'not-detected',
        reason: 'region box missing or too small' };
    }
    var clone = JSON.parse(JSON.stringify(blueprint));
    var kept = 0, total = 0;
    arr(clone.pages).forEach(function (page) {
      page.sections = arr(page.sections).map(
        function (section) {
          total++;
          var root = filterComponent(section.root, region);
          if (!root &&
              !rectsIntersect(section.bbox, region)) {
            return null;
          }
          kept++;
          var out = Object.assign({}, section);
          out.root = root || section.root;
          out.bbox = relativeBbox(section.bbox, region);
          out.region_intersects = true;
          return out;
        }).filter(Boolean);
    });
    clone.header = null;
    clone.footer = null;
    clone.region_capture = {
      status: 'measured', evidence: 'Measured',
      region: region,
      sections_kept: kept, sections_total: total,
      note: 'Drag-selected region only. Geometry is ' +
        'relative to the region box top-left; page_x and ' +
        'page_y keep the original page position. Elements ' +
        'outside the box are excluded, never invented.'
    };
    return { status: 'measured', evidence: 'Measured',
      blueprint: clone, sections_kept: kept,
      sections_total: total };
  }
  function regionLines(blueprint) {
    var r = blueprint && blueprint.region_capture;
    if (!r) return [];
    return ['**Region capture (PF7-032):** this prompt ' +
      'covers only the drag-selected box ' +
      r.region.width + 'x' + r.region.height + 'px at ' +
      'page position ' + r.region.x + ',' + r.region.y +
      '. All geometry is relative to the box top-left. ' +
      r.sections_kept + ' of ' + r.sections_total +
      ' sections intersect the box (Measured).'];
  }


  var PixelForgeAccuracy = {
    VERIFY_THRESHOLDS: VERIFY_THRESHOLDS,
    pixelDiff: pixelDiff,
    verifyVerdict: verifyVerdict,
    bboxDelta: bboxDelta,
    verifySection: verifySection,
    verifyLines: verifyLines,
    authoredKind: authoredKind,
    authoredRecord: authoredRecord,
    fluidDeclarations: fluidDeclarations,
    authoredLines: authoredLines,
    parseConditionWidths: parseConditionWidths,
    discoverBreakpoints: discoverBreakpoints,
    ladderFromBreakpoints: ladderFromBreakpoints,
    unalignedBands: unalignedBands,
    breakpointLines: breakpointLines,
    FREEZE_CSS: FREEZE_CSS,
    deterministicPlan: deterministicPlan,
    rectHash: rectHash,
    stabilityRecord: stabilityRecord,
    deterministicLines: deterministicLines,
    parseObjectPosition: parseObjectPosition,
    visibleSourceRect: visibleSourceRect,
    clippingIntersection: clippingIntersection,
    splitCssList: splitCssList,
    backgroundLayers: backgroundLayers,
    imageGeometryLines: imageGeometryLines,
    whitespaceBands: whitespaceBands,
    backgroundDiscontinuity: backgroundDiscontinuity,
    repeatedSiblings: repeatedSiblings,
    fusionAdjustment: fusionAdjustment,
    fusedScore: fusedScore,
    stateDiff: stateDiff,
    interactionGraph: interactionGraph,
    componentStates: componentStates,
    interactionLines: interactionLines,
    recalibrate: recalibrate,
    applyRecalibration: applyRecalibration,
    accuracySummary: accuracySummary,
    accuracyLines: accuracyLines,
    rectsIntersect: rectsIntersect,
    regionFilter: regionFilter,
    regionLines: regionLines
  };
  root.PixelForgeAccuracy = PixelForgeAccuracy;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeAccuracy;
  }
})(typeof window !== 'undefined' ? window : globalThis);

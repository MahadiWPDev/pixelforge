/*
 * PixelForge in-extension Diff Verify loop
 * (PF7-049, 0.0.44, owner order 2026-12-13).
 *
 * Load the original screenshot and the rebuilt
 * screenshot at the same width, run the diff inside
 * the extension, and get: pixel diff percent, SSIM,
 * maximum layout shift, a heatmap, the worst regions
 * with a local region gate, a PASS/FAIL verdict, and
 * a copyable delta fix prompt for the failing
 * sections only.
 *
 * Pass condition: pixel diff under 2 percent, no
 * layout shift over 2px, and no single region above
 * 8 percent local diff. The local gate exists
 * because an area-averaged check can pass while one
 * section is visibly wrong.
 *
 * Breakpoints stay first class: run the loop per
 * device width (desktop, tablet 1024, mobile 767,
 * and the measured responsive ladder widths) and
 * compare same width against same width. A width
 * mismatch is reported, never silently rescaled into
 * a fake pass.
 *
 * Pure core: comparePixels works on RGBA pixel
 * arrays, testable in Node with no browser. The UI
 * helpers read local files only through FileReader
 * and canvas; no network, no eval, nothing uploaded.
 * Loaded in popup and injected with the pill stack.
 * No em dashes emitted.
 */
(function (root) {
  'use strict';

  var PASS_DIFF_PERCENT = 2;
  var PASS_SHIFT_PX = 2;
  var PASS_REGION_PERCENT = 8;
  var CHANNEL_THRESHOLD = 32;

  function num(v) {
    return typeof v === 'number' && isFinite(v) ? v : null;
  }
  function round2(v) { return Math.round(v * 100) / 100; }

  function gray(data, i) {
    return 0.299 * data[i] + 0.587 * data[i + 1] +
      0.114 * data[i + 2];
  }

  /* SSIM over the whole frame from grayscale moments.
   * Supporting evidence only: SSIM is blind to flat
   * colour error, so PASS/FAIL is driven by pixel
   * diff plus the local region gate. */
  function ssimOf(a, b, count) {
    var sumA = 0, sumB = 0;
    var i;
    for (i = 0; i < count; i++) {
      sumA += gray(a, i * 4);
      sumB += gray(b, i * 4);
    }
    var meanA = sumA / count;
    var meanB = sumB / count;
    var varA = 0, varB = 0, cov = 0;
    for (i = 0; i < count; i++) {
      var da = gray(a, i * 4) - meanA;
      var db = gray(b, i * 4) - meanB;
      varA += da * da;
      varB += db * db;
      cov += da * db;
    }
    varA /= count; varB /= count; cov /= count;
    var c1 = 6.5025, c2 = 58.5225;
    var numerator = (2 * meanA * meanB + c1) *
      (2 * cov + c2);
    var denominator = (meanA * meanA + meanB * meanB + c1) *
      (varA + varB + c2);
    return denominator === 0 ? 1 : numerator / denominator;
  }

  /* Best small translation of b against a, searched
   * in a window, sampled for speed. Returns the
   * shift that minimises mismatch; a rebuild that is
   * uniformly offset reports that offset instead of
   * a huge diff with no diagnosis. */
  function estimateShift(a, b, width, height, maxShift) {
    var limit = Math.max(0, Math.min(16,
      num(maxShift) === null ? 8 : maxShift));
    var step = width * height > 400000 ? 4 : 2;
    function mismatchAt(dx, dy) {
      var bad = 0, total = 0;
      for (var y = 0; y < height; y += step) {
        var by = y + dy;
        if (by < 0 || by >= height) continue;
        for (var x = 0; x < width; x += step) {
          var bx = x + dx;
          if (bx < 0 || bx >= width) continue;
          var ia = (y * width + x) * 4;
          var ib = (by * width + bx) * 4;
          var d = Math.abs(a[ia] - b[ib]) +
            Math.abs(a[ia + 1] - b[ib + 1]) +
            Math.abs(a[ia + 2] - b[ib + 2]);
          if (d > CHANNEL_THRESHOLD) bad++;
          total++;
        }
      }
      return total ? bad / total : 1;
    }
    var best = { dx: 0, dy: 0, ratio: mismatchAt(0, 0) };
    for (var dy = -limit; dy <= limit; dy++) {
      for (var dx = -limit; dx <= limit; dx++) {
        if (!dx && !dy) continue;
        var r = mismatchAt(dx, dy);
        if (r < best.ratio) best = { dx: dx, dy: dy, ratio: r };
      }
    }
    return best;
  }

  /*
   * comparePixels(a, b, width, height, options)
   * a and b are RGBA arrays (Uint8ClampedArray or
   * plain arrays) of width*height*4.
   * options: { sections: [{name, y, height}],
   *            regionRows, regionCols, maxShift }
   */
  function comparePixels(a, b, width, height, options) {
    options = options || {};
    if (!a || !b || !width || !height ||
        a.length < width * height * 4 ||
        b.length < width * height * 4) {
      return { ok: false,
        error: 'Pixel data missing or smaller than ' +
          'the stated frame; diff Not Detected.' };
    }
    var count = width * height;
    var rows = Math.max(1, options.regionRows || 8);
    var cols = Math.max(1, options.regionCols || 4);
    var regions = [];
    var r, c;
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        regions.push({ row: r, col: c,
          x: Math.floor(c * width / cols),
          y: Math.floor(r * height / rows),
          width: Math.floor((c + 1) * width / cols) -
            Math.floor(c * width / cols),
          height: Math.floor((r + 1) * height / rows) -
            Math.floor(r * height / rows),
          bad: 0, total: 0 });
      }
    }
    var heat = new Uint8ClampedArray(count * 4);
    var bad = 0;
    for (var y = 0; y < height; y++) {
      var rowIdx = Math.min(rows - 1,
        Math.floor(y * rows / height));
      for (var x = 0; x < width; x++) {
        var i = (y * width + x) * 4;
        var d = Math.abs(a[i] - b[i]) +
          Math.abs(a[i + 1] - b[i + 1]) +
          Math.abs(a[i + 2] - b[i + 2]);
        var colIdx = Math.min(cols - 1,
          Math.floor(x * cols / width));
        var region = regions[rowIdx * cols + colIdx];
        region.total++;
        if (d > CHANNEL_THRESHOLD) {
          bad++;
          region.bad++;
          heat[i] = 255; heat[i + 1] = 48;
          heat[i + 2] = 48; heat[i + 3] = 255;
        } else {
          var g = Math.round(gray(a, i) * 0.35);
          heat[i] = g; heat[i + 1] = g;
          heat[i + 2] = g; heat[i + 3] = 255;
        }
      }
    }
    regions.forEach(function (region) {
      region.pixelDiffPercent = region.total
        ? round2(region.bad / region.total * 100) : 0;
      delete region.bad;
      delete region.total;
    });
    var worst = regions.slice().sort(function (p, q) {
      return q.pixelDiffPercent - p.pixelDiffPercent;
    });
    var diffPercent = round2(bad / count * 100);
    var shift = estimateShift(a, b, width, height,
      options.maxShift);
    var maxShiftPx = Math.max(Math.abs(shift.dx),
      Math.abs(shift.dy));
    /* A uniform offset that the search can fully
     * explain still counts as layout shift: the
     * rebuild must land on the measured pixel. */
    var localFail = worst.length &&
      worst[0].pixelDiffPercent > PASS_REGION_PERCENT;
    var pass = diffPercent < PASS_DIFF_PERCENT &&
      maxShiftPx <= PASS_SHIFT_PX && !localFail;
    var sections = (options.sections || []).map(
      function (s) {
        var sy = Math.max(0, s.y || 0);
        var sh = Math.max(1, s.height || height);
        var sbad = 0, stotal = 0;
        for (var yy = sy; yy < Math.min(height, sy + sh);
             yy++) {
          for (var xx = 0; xx < width; xx++) {
            var ii = (yy * width + xx) * 4;
            var dd = Math.abs(a[ii] - b[ii]) +
              Math.abs(a[ii + 1] - b[ii + 1]) +
              Math.abs(a[ii + 2] - b[ii + 2]);
            if (dd > CHANNEL_THRESHOLD) sbad++;
            stotal++;
          }
        }
        return { name: s.name || 'section', y: sy,
          height: sh,
          pixelDiffPercent: stotal
            ? round2(sbad / stotal * 100) : 0 };
      });
    return { ok: true, width: width, height: height,
      pixelDiffPercent: diffPercent,
      ssim: Math.round(ssimOf(a, b, count) * 10000) / 10000,
      shift: shift, maxShiftPx: maxShiftPx,
      regions: regions, worstRegions: worst.slice(0, 5),
      localGateFailed: !!localFail,
      sections: sections,
      verdict: pass ? 'PASS' : 'FAIL',
      heatmap: heat,
      thresholds: { diffPercent: PASS_DIFF_PERCENT,
        shiftPx: PASS_SHIFT_PX,
        regionPercent: PASS_REGION_PERCENT } };
  }

  function deltaPrompt(result, widthLabel) {
    if (!result || !result.ok) {
      return 'Diff Verify: no result. Load the ' +
        'original and rebuilt screenshots at the ' +
        'same width and run the loop again.';
    }
    var lines = [];
    lines.push('DELTA FIX PROMPT (PixelForge Diff ' +
      'Verify, ' + (widthLabel || result.width + 'px') +
      '): verdict ' + result.verdict + ', pixel diff ' +
      result.pixelDiffPercent + '%, SSIM ' +
      result.ssim + ', max shift ' +
      result.maxShiftPx + 'px. Pass needs diff under ' +
      PASS_DIFF_PERCENT + '%, shift at most ' +
      PASS_SHIFT_PX + 'px, no region above ' +
      PASS_REGION_PERCENT + '%.');
    if (result.verdict === 'PASS') {
      lines.push('No fix needed at this width. ' +
        'Repeat per device: desktop, tablet 1024, ' +
        'mobile 767, same width against same width.');
      return lines.join('\n');
    }
    var failing = result.sections.filter(function (s) {
      return s.pixelDiffPercent > PASS_REGION_PERCENT;
    });
    if (failing.length) {
      lines.push('Fix ONLY these failing sections, ' +
        'leave passing sections untouched:');
      failing.forEach(function (s) {
        lines.push('- ' + s.name + ' (y ' + s.y +
          ', height ' + s.height + '): local diff ' +
          s.pixelDiffPercent + '%. Rebuild this ' +
          'section from its BUILD SPEC values, check ' +
          'container tree, gaps, image box, typography ' +
          'and per-corner radius against the original ' +
          'screenshot, then re-run Diff Verify.');
      });
    } else {
      lines.push('Worst regions to fix first:');
      result.worstRegions.forEach(function (r) {
        lines.push('- region x ' + r.x + ' y ' + r.y +
          ' size ' + r.width + 'x' + r.height +
          ': local diff ' + r.pixelDiffPercent +
          '%. Compare this area against the original, ' +
          'correct spacing, size and colour to the ' +
          'measured values, then re-run Diff Verify.');
      });
    }
    if (result.maxShiftPx > PASS_SHIFT_PX) {
      lines.push('Layout shift detected: rebuild is ' +
        'offset by dx ' + result.shift.dx + 'px, dy ' +
        result.shift.dy + 'px. Fix the offset at its ' +
        'source (section padding, container gap or ' +
        'widget margin compensation), do not nudge ' +
        'individual elements.');
    }
    lines.push('Keep breakpoint values per device: ' +
      'tablet 1024, mobile 767, measured ladder ' +
      'widths as recorded. Never invent a breakpoint.');
    return lines.join('\n');
  }

  /* Browser helper: read a local image File into
   * pixels. Local only, object URL revoked after. */
  function fileToPixels(file) {
    return new Promise(function (resolve, reject) {
      if (!file || typeof document === 'undefined') {
        reject(new Error('No local image file.'));
        return;
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          var data = ctx.getImageData(0, 0,
            canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          resolve({ data: data.data,
            width: canvas.width, height: canvas.height });
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Screenshot could not be read.'));
      };
      img.src = url;
    });
  }

  function compareFiles(originalFile, rebuiltFile, options) {
    return Promise.all([fileToPixels(originalFile),
      fileToPixels(rebuiltFile)]).then(function (pair) {
      var a = pair[0], b = pair[1];
      if (a.width !== b.width) {
        return { ok: false,
          error: 'Width mismatch: original ' + a.width +
            'px, rebuilt ' + b.width + 'px. Compare ' +
            'same width against same width per device ' +
            '(desktop, tablet 1024, mobile 767); ' +
            'rescaling would fake the result.' };
      }
      var height = Math.min(a.height, b.height);
      var result = comparePixels(a.data, b.data,
        a.width, height, options);
      result.heightNote = a.height === b.height
        ? 'heights match at ' + a.height + 'px'
        : 'height differs: original ' + a.height +
          'px, rebuilt ' + b.height + 'px; diffed ' +
          'the shared top ' + height + 'px, the ' +
          'height gap itself is a defect to fix';
      if (a.height !== b.height) result.verdict = 'FAIL';
      result.deltaPrompt = deltaPrompt(result,
        a.width + 'px');
      return result;
    });
  }

  var PixelForgeDiffVerify = {
    comparePixels: comparePixels,
    compareFiles: compareFiles,
    fileToPixels: fileToPixels,
    deltaPrompt: deltaPrompt,
    thresholds: { diffPercent: PASS_DIFF_PERCENT,
      shiftPx: PASS_SHIFT_PX,
      regionPercent: PASS_REGION_PERCENT } };
  root.PixelForgeDiffVerify = PixelForgeDiffVerify;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeDiffVerify;
  }
})(typeof window !== 'undefined' ? window : globalThis);

/*
 * PixelForge screenshot compare (Phase 0, simple).
 *
 * Loaded by popup.html before popup.js and exposed as window.PixelForgeCompare.
 *
 * This is deliberately NOT the full QA module (that is Phase 3 in the plan):
 * it compares only the visible viewport of two pages, pixel by pixel.
 *
 * How it works:
 *   1. Screenshots are downscaled to a maximum width of 800 px before they
 *      are stored in chrome.storage.local, to stay well inside its quota.
 *   2. For the comparison both images are drawn onto canvases normalized to
 *      the same size: the target width is the smaller of the two widths and
 *      the target height is the smaller of the two (scaled) heights. Both
 *      images are drawn top aligned, so any extra height on the taller
 *      screenshot is cropped away at the bottom.
 *   3. A pixel counts as mismatched when the sum of the absolute differences
 *      of its R, G and B channels exceeds 32. The result is the percentage of
 *      mismatched pixels, plus a simple verdict line.
 */
'use strict';

var PixelForgeCompare = (function () {
  var MAX_WIDTH = 800;
  var CHANNEL_SUM_THRESHOLD = 32;

  function loadImage(dataUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('A stored screenshot could not be read.')); };
      img.src = dataUrl;
    });
  }

  /*
   * Downscale a captureVisibleTab PNG data URL to at most MAX_WIDTH px wide.
   * Resolves to { dataUrl, width, height } with the stored dimensions.
   * PNG is kept (not JPEG) so compression artifacts do not skew the diff.
   */
  async function downscaleScreenshot(dataUrl) {
    var img = await loadImage(dataUrl);
    if (img.naturalWidth <= MAX_WIDTH) {
      return { dataUrl: dataUrl, width: img.naturalWidth, height: img.naturalHeight };
    }
    var scale = MAX_WIDTH / img.naturalWidth;
    var width = MAX_WIDTH;
    var height = Math.max(1, Math.round(img.naturalHeight * scale));
    var canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    var ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);
    return { dataUrl: canvas.toDataURL('image/png'), width: width, height: height };
  }

  function drawNormalized(img, width, height) {
    var canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    var ctx = canvas.getContext('2d');
    // Scale the image to the target width, keep its aspect ratio, align to
    // the top; anything below the target height is cropped.
    var scaledHeight = Math.round(img.naturalHeight * (width / img.naturalWidth));
    ctx.drawImage(img, 0, 0, width, scaledHeight);
    return ctx.getImageData(0, 0, width, height).data;
  }

  function verdictFor(mismatchPercent) {
    if (mismatchPercent < 2) return 'Very close';
    if (mismatchPercent <= 10) return 'Close, check details';
    return 'Noticeable differences';
  }

  /*
   * Compare two stored screenshots ({ dataUrl, ... }).
   * Resolves to { mismatchPercent, verdict, width, height }.
   */
  async function compareScreenshots(source, clone) {
    var images = await Promise.all([loadImage(source.dataUrl), loadImage(clone.dataUrl)]);
    var srcImg = images[0];
    var cloneImg = images[1];

    var width = Math.min(srcImg.naturalWidth, cloneImg.naturalWidth);
    var srcScaledHeight = Math.round(srcImg.naturalHeight * (width / srcImg.naturalWidth));
    var cloneScaledHeight = Math.round(cloneImg.naturalHeight * (width / cloneImg.naturalWidth));
    var height = Math.min(srcScaledHeight, cloneScaledHeight);
    if (width < 1 || height < 1) {
      throw new Error('The screenshots have no comparable area.');
    }

    var a = drawNormalized(srcImg, width, height);
    var b = drawNormalized(cloneImg, width, height);

    var total = width * height;
    var mismatched = 0;
    for (var i = 0; i < a.length; i += 4) {
      var diff = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      if (diff > CHANNEL_SUM_THRESHOLD) mismatched++;
    }

    var mismatchPercent = (mismatched / total) * 100;
    return {
      mismatchPercent: mismatchPercent,
      verdict: verdictFor(mismatchPercent),
      width: width,
      height: height
    };
  }

  return {
    MAX_WIDTH: MAX_WIDTH,
    downscaleScreenshot: downscaleScreenshot,
    compareScreenshots: compareScreenshots
  };
})();

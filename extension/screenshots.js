/*
 * PixelForge screenshot engine (Phase 1 Group P, v4 section 6,
 * owner decisions D2/D3/D8).
 *
 * What it captures, tied to the Blueprint it is given:
 *   - viewport screenshot at capture time via captureVisibleTab
 *     (standard path, no debugger needed, P2);
 *   - header, section and footer crops (P3): scroll-and-crop on the
 *     standard path (tall/wide sections are tiled and stitched, with
 *     seams and sticky-header interference recorded per shot), or
 *     CDP Page.captureScreenshot with a clip when the high-fidelity
 *     toggle is on (D3 opt-in), falling back to scroll-and-crop with
 *     the fallback reason recorded when CDP fails;
 *   - full-page screenshot (P4): CDP beyond-viewport capture when
 *     high-fidelity is enabled. The standard fallback is section
 *     shots plus an honest Not Detected full-page entry (D2: the CDP
 *     method is the full-page method; stitching a whole page would
 *     present seams, sticky repetition and lazy-load drift as one
 *     seamless image, which section 6.2 forbids).
 *
 * Every requested shot that fails becomes a Not Detected entry with
 * a reason and the rest of the capture completes (P7). Image bytes
 * go to IndexedDB via capture-store.js (D2); the Blueprint keeps
 * metadata and a storage reference only. Quota pressure degrades to
 * downscaled shots, then to metadata-only entries with a limitation,
 * never a crash or silent loss (P6). Nothing on the source page is
 * hidden except PixelForge's own UI during the shot, and that mask
 * is recorded in the normalization record (P5). Screenshots show the
 * page as the user left it; form values visible on screen are the
 * user's own view and are never OCR'd or extracted.
 *
 * The manual Mark Source/Clone compare (compare.js) is a separate
 * tool and is not reused or claimed here (P8); only the
 * captureVisibleTab primitive is shared.
 *
 * Loaded by popup.html and imported by the service worker. The
 * engine takes injected dependencies so Node tests can drive it
 * with fake chrome/CDP/IndexedDB/cropper harnesses; defaults use the
 * real extension APIs. captureVisibleTab runs under the existing
 * activeTab/host permissions and IndexedDB needs no permission, so
 * the manifest is unchanged.
 */
(function (root) {
  'use strict';

  var DEFAULT_BUDGET_BYTES = 64 * 1024 * 1024;
  var MAX_SECTION_SHOTS = 60;
  var MAX_CDP_DIMENSION = 16000;
  var DOWNSCALE_WIDTHS = [1600, 1280, 960, 640];

  function round(n) { return Math.round(n * 100) / 100; }

  function dataUrlBytes(dataUrl) {
    if (!dataUrl) return 0;
    var comma = String(dataUrl).indexOf(',');
    var base64 = comma === -1 ? '' : String(dataUrl).slice(comma + 1);
    var padding = base64.slice(-2) === '=='
      ? 2 : base64.slice(-1) === '=' ? 1 : 0;
    return Math.max(0, Math.floor(base64.length * 3 / 4) - padding);
  }

  function allSections(blueprint) {
    var sections = [];
    if (blueprint.header) sections.push(blueprint.header);
    var pages = blueprint.pages || [];
    if (pages[0] && pages[0].sections) {
      pages[0].sections.forEach(function (s) { sections.push(s); });
    }
    if (blueprint.footer) sections.push(blueprint.footer);
    return sections;
  }

  function viewportOf(blueprint) {
    var env = blueprint.capture_environment || {};
    var viewport = env.viewport ||
      (blueprint.viewports && blueprint.viewports[0]) || {};
    return {
      width: viewport.width || 0,
      height: viewport.height || 0,
      device_pixel_ratio: env.device_pixel_ratio ||
        viewport.device_pixel_ratio || 1
    };
  }

  /*
   * The shot plan (P1): viewport first (storage priority), then
   * header, sections in page order, footer, full-page last. Section
   * shots are capped; sections beyond the cap still get an entry,
   * as Not Detected with the cap reason, never silently skipped.
   */
  function planShots(blueprint, opts) {
    opts = opts || {};
    var maxSections = opts.maxSectionShots || MAX_SECTION_SHOTS;
    var mode = (blueprint.capture_environment &&
      blueprint.capture_environment.mode) || 'full';
    var plan = [{ type: 'viewport', section: null }];
    if (blueprint.header) {
      plan.push({ type: 'header', section: blueprint.header });
    }
    var sections = (blueprint.pages && blueprint.pages[0] &&
      blueprint.pages[0].sections) || [];
    sections.forEach(function (section, index) {
      plan.push({
        type: 'section',
        section: section,
        overCap: index >= maxSections
      });
    });
    if (blueprint.footer) {
      plan.push({ type: 'footer', section: blueprint.footer });
    }
    if (mode === 'full') plan.push({ type: 'full-page', section: null });
    plan.forEach(function (item, index) {
      item.id = 'shot-' + (index + 1);
    });
    return plan;
  }

  function baseRecord(item, blueprint, normalizationId) {
    var section = item.section || null;
    return {
      id: item.id,
      type: item.type,
      status: 'not-detected',
      evidence: 'Not Detected',
      method: null,
      viewport: viewportOf(blueprint),
      section_id: section ? section.id : null,
      component_id: section && section.root ? section.root.id : null,
      bbox: section && section.bbox ? {
        x: section.bbox.x, y: section.bbox.y,
        width: section.bbox.width, height: section.bbox.height
      } : null,
      crop: null,
      image: null,
      storage: null,
      normalization_ref: normalizationId,
      seams: [],
      sticky_interference: [],
      captured_at: null,
      reason: null
    };
  }

  /*
   * Tile plan for scroll-and-crop (P3). Pure geometry: given a page
   * bbox, the CSS viewport and the height of any sticky/fixed bar
   * pinned to the viewport top, returns tiles with the scroll
   * position to use and the crop rectangle inside that viewport
   * shot, plus the seam positions in the stitched image. Subsequent
   * vertical tiles crop below the sticky bar so its repeated image
   * does not cover section content; the interference is still
   * recorded by the caller.
   */
  function tilePlan(bbox, viewport, stickyTopHeight) {
    var sticky = Math.max(0, Math.min(stickyTopHeight || 0,
      viewport.height - 1));
    var tiles = [];
    var seams = [];
    var y = bbox.y;
    var firstRow = true;
    while (y < bbox.y + bbox.height) {
      var scrollY = Math.max(0, Math.floor(y) - (firstRow ? 0 : sticky));
      var cropTop = y - scrollY;
      var rowHeight = Math.min(bbox.y + bbox.height - y,
        viewport.height - cropTop);
      if (rowHeight <= 0) break;
      var x = bbox.x;
      var firstColumn = true;
      while (x < bbox.x + bbox.width) {
        var scrollX = Math.max(0, Math.floor(x));
        var cropLeft = x - scrollX;
        var tileWidth = Math.min(bbox.x + bbox.width - x,
          viewport.width - cropLeft);
        if (tileWidth <= 0) break;
        tiles.push({
          scroll_x: scrollX,
          scroll_y: scrollY,
          crop: {
            x: round(cropLeft), y: round(cropTop),
            width: round(tileWidth), height: round(rowHeight)
          },
          dest_x: round(x - bbox.x),
          dest_y: round(y - bbox.y)
        });
        if (!firstColumn) {
          seams.push({ axis: 'vertical', at_px: round(x - bbox.x) });
        }
        x += tileWidth;
        firstColumn = false;
      }
      if (!firstRow) {
        seams.push({ axis: 'horizontal', at_px: round(y - bbox.y) });
      }
      y += rowHeight;
      firstRow = false;
    }
    return { tiles: tiles, seams: seams, sticky_top_height: sticky };
  }

  /* Sticky/fixed elements that will overlap a crop (P3). */
  function stickyInterferenceFor(blueprint, bbox) {
    var inventory = (blueprint.page_geometry &&
      blueprint.page_geometry.sticky_fixed) || [];
    return inventory.filter(function (entry) {
      if (!entry.bbox) return false;
      var top = entry.offsets ? entry.offsets.top : null;
      var pinnedTop = top !== null && top !== undefined &&
        top !== 'auto' && parseFloat(top) <= 0;
      /* A pinned bar overlays the viewport while scrolling even
       * when its captured bbox sits above this section. */
      var inScrollPath = !bbox || bbox.y + bbox.height > 0;
      return (pinnedTop || entry.position === 'fixed') && inScrollPath;
    }).map(function (entry) {
      return {
        component_id: entry.component_id,
        selector_evidence: entry.selector_evidence,
        position: entry.position,
        height_px: entry.bbox.height,
        note: 'Sticky/fixed element stays pinned during scroll-and-' +
          'crop; tiles below the first crop under it and the seam ' +
          'is marked. CDP clip capture avoids this where enabled.'
      };
    });
  }

  function stickyTopHeight(blueprint) {
    var inventory = (blueprint.page_geometry &&
      blueprint.page_geometry.sticky_fixed) || [];
    var height = 0;
    inventory.forEach(function (entry) {
      var top = entry.offsets ? entry.offsets.top : null;
      var pinnedTop = top !== null && top !== undefined &&
        top !== 'auto' && parseFloat(top) <= 0;
      if ((pinnedTop || entry.position === 'fixed') && entry.bbox &&
          entry.bbox.y <= 1) {
        height = Math.max(height, entry.bbox.height);
      }
    });
    return height;
  }

  /* Confidence summary recompute after section evidence changes.
   * Mirrors the counting method stored in the summary itself. */
  function recomputeConfidence(blueprint) {
    var summary = blueprint.confidence_summary;
    if (!summary) return;
    var labels = ['Source', 'Measured', 'Inferred', 'Not Detected'];
    function empty() {
      var out = {};
      labels.forEach(function (label) { out[label] = 0; });
      return out;
    }
    function labelOf(entry) {
      return typeof entry === 'string' ? entry : entry && entry.label;
    }
    var overall = empty();
    var perSection = {};
    allSections(blueprint).forEach(function (section) {
      var counts = empty();
      function countEvidence(evidence) {
        Object.keys(evidence || {}).forEach(function (key) {
          var label = labelOf(evidence[key]);
          if (counts[label] !== undefined) {
            counts[label]++;
            overall[label]++;
          }
        });
      }
      countEvidence(section.evidence);
      (function walk(comp) {
        if (!comp) return;
        countEvidence(comp.evidence);
        (comp.children || []).forEach(walk);
      })(section.root);
      perSection[section.id] = counts;
    });
    if (summary.overall) summary.overall.by_label = overall;
    (summary.per_section || []).forEach(function (entry) {
      if (perSection[entry.section_id]) {
        entry.by_label = perSection[entry.section_id];
      }
    });
  }

  /*
   * Apply finished entries to the Blueprint (P1/P7): container,
   * section screenshot_ref links + evidence, aggregate Not Detected
   * record and limitations brought in line with what happened, and
   * the confidence summary recomputed. Metadata is always kept,
   * including for failed and not-stored shots.
   */
  function applyScreenshotResults(blueprint, result) {
    /* Group L width/state entries survive a base re-run. */
    var preserved = ((blueprint.screenshots &&
      blueprint.screenshots.entries) || []).filter(function (e) {
        return e.type === 'width-viewport' ||
          e.type === 'width-header' || e.type === 'state';
      });
    var preservedNormalizations = (blueprint.screenshots &&
      blueprint.screenshots.normalizations) || [];
    var entries = result.entries.concat(preserved.filter(
      function (e) {
        return !result.entries.some(function (r) {
          return r.id === e.id;
        });
      }));
    var captured = entries.filter(function (e) {
      return e.status === 'captured';
    });
    var notStored = entries.filter(function (e) {
      return e.status === 'captured-not-stored';
    });
    var failed = entries.filter(function (e) {
      return e.status === 'not-detected';
    });
    blueprint.screenshots = {
      status: captured.length || notStored.length
        ? (failed.length || notStored.length ? 'partial' : 'captured')
        : 'not-captured',
      evidence: captured.length || notStored.length
        ? 'Measured' : 'Not Detected',
      reason: captured.length || notStored.length ? null
        : 'No screenshot could be captured; every requested shot ' +
          'is a Not Detected entry with its reason.',
      method_policy: 'Viewport via captureVisibleTab; header/' +
        'section/footer via CDP clip when high-fidelity is enabled, ' +
        'otherwise scroll-and-crop with seams marked; full-page ' +
        'via CDP beyond-viewport only when high-fidelity is ' +
        'enabled, otherwise Not Detected with section shots as the ' +
        'standard fallback (D2).',
      normalization: result.normalization,
      normalizations: preservedNormalizations,
      storage: result.storage,
      counts: {
        requested: entries.length,
        captured: captured.length,
        captured_not_stored: notStored.length,
        not_detected: failed.length
      },
      entries: entries
    };
    if (blueprint.capture_environment) {
      blueprint.capture_environment.screenshots_pass =
        blueprint.screenshots.status === 'captured'
          ? 'captured'
          : blueprint.screenshots.status === 'partial'
            ? 'partial' : 'failed';
    }
    var bySection = {};
    entries.forEach(function (entry) {
      if (entry.section_id) bySection[entry.section_id] = entry;
    });
    allSections(blueprint).forEach(function (section) {
      var entry = bySection[section.id];
      if (!entry) return;
      section.screenshot_ref = entry.id;
      section.evidence = section.evidence || {};
      section.evidence.screenshot_ref = entry.status === 'captured'
        ? 'Measured'
        : {
            label: 'Not Detected',
            reason: entry.reason ||
              'Screenshot bytes were not stored; metadata kept.'
          };
    });
    /* Aggregate record + limitations: replace the base-capture
     * screenshots record with the real outcome. */
    if (blueprint.confidence_summary &&
        Array.isArray(blueprint.confidence_summary.not_detected)) {
      blueprint.confidence_summary.not_detected =
        blueprint.confidence_summary.not_detected.filter(function (rec) {
          return rec.kind !== 'screenshots' &&
            rec.kind !== 'screenshot-failures';
        });
      if (failed.length || notStored.length) {
        blueprint.confidence_summary.not_detected.push({
          kind: 'screenshot-failures',
          label: 'Not Detected',
          reason: (failed.length + notStored.length) +
            ' requested screenshot(s) could not be captured or ' +
            'stored; each entry in screenshots.entries carries its ' +
            'own reason. The rest of the capture is intact.',
          count: failed.length + notStored.length,
          affects_reconstruction: true,
          examples: failed.concat(notStored).slice(0, 10).map(
            function (entry) {
              return {
                id: entry.id, type: entry.type,
                section_id: entry.section_id, reason: entry.reason
              };
            })
        });
      }
    }
    blueprint.limitations = (blueprint.limitations || []).filter(
      function (line) {
        return line.indexOf('Not Detected: screenshots (') !== 0 &&
          line.indexOf('Not Detected: screenshot-failures (') !== 0 &&
          line.indexOf('Screenshots:') !== 0;
      });
    if (failed.length) {
      blueprint.limitations.push('Screenshots: ' + failed.length +
        ' requested shot(s) are Not Detected (' +
        failed.map(function (e) {
          return e.type + (e.section_id ? ' ' + e.section_id : '');
        }).join(', ') +
        '); see screenshots.entries for each reason.');
    }
    if (notStored.length) {
      blueprint.limitations.push('Screenshots: ' + notStored.length +
        ' shot(s) were captured but their image bytes could not be ' +
        'stored within the storage budget/quota; metadata is kept ' +
        'and the entries are marked captured-not-stored.');
    }
    if (result.storage && result.storage.degraded) {
      blueprint.limitations.push('Screenshots: storage degraded ' +
        'under quota pressure (' + result.storage.degradation +
        '); fewer/smaller shots were stored, metadata always kept.');
    }
    recomputeConfidence(blueprint);
    /* Group R QA refresh: seams/missing/load-status checks now
     * describe the real screenshot outcome. */
    if (root && root.PixelForgeCaptureQa) {
      root.PixelForgeCaptureQa.applyCaptureQa(blueprint);
    }
    return blueprint.screenshots;
  }

  /* ---------------------------------------------------------------- */
  /* Default browser dependencies                                      */
  /* ---------------------------------------------------------------- */

  function defaultCaptureVisibleTab(windowId) {
    return new Promise(function (resolve, reject) {
      chrome.tabs.captureVisibleTab(windowId, { format: 'png' },
        function (dataUrl) {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else if (!dataUrl) {
            reject(new Error('Chrome returned no screenshot.'));
          } else resolve(dataUrl);
        });
    });
  }

  function dbg(tabId, method, params) {
    return new Promise(function (resolve, reject) {
      chrome.debugger.sendCommand({ tabId: tabId }, method,
        params || {}, function (result) {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else resolve(result);
        });
    });
  }

  /* CDP screenshot (P3/P4). Attaches for this pass only and always
   * detaches. clip is in CSS pixels, page coordinates. */
  function defaultCdpCapture(tabId, request) {
    return new Promise(function (resolve, reject) {
      chrome.debugger.attach({ tabId: tabId }, '1.3', function () {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        (async function () {
          try {
            await dbg(tabId, 'Page.enable', {});
            var params = {
              format: 'png',
              captureBeyondViewport: !!request.beyondViewport
            };
            if (request.clip) params.clip = request.clip;
            var result = await dbg(tabId, 'Page.captureScreenshot', params);
            if (!result || !result.data) {
              throw new Error('CDP returned no screenshot data.');
            }
            resolve('data:image/png;base64,' + result.data);
          } catch (err) {
            reject(err);
          } finally {
            chrome.debugger.detach({ tabId: tabId }, function () {});
          }
        })();
      });
    });
  }

  function dataUrlToBlob(dataUrl) {
    var comma = dataUrl.indexOf(',');
    var header = dataUrl.slice(0, comma);
    var mime = (header.match(/data:([^;]+)/) || [])[1] || 'image/png';
    var binary = atob(dataUrl.slice(comma + 1));
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }

  function blobToDataUrl(blob) {
    return blob.arrayBuffer().then(function (buffer) {
      var bytes = new Uint8Array(buffer);
      var binary = '';
      var chunk = 0x8000;
      for (var i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null,
          bytes.subarray(i, i + chunk));
      }
      return 'data:' + (blob.type || 'image/png') + ';base64,' +
        btoa(binary);
    });
  }

  function decodeImage(dataUrl) {
    if (typeof createImageBitmap !== 'undefined') {
      return createImageBitmap(dataUrlToBlob(dataUrl));
    }
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () {
        reject(new Error('A screenshot could not be decoded.'));
      };
      img.src = dataUrl;
    });
  }

  function imageSize(img) {
    return {
      width: img.width || img.naturalWidth || 0,
      height: img.height || img.naturalHeight || 0
    };
  }

  function drawToDataUrl(width, height, draw, format, quality) {
    var canvas;
    if (typeof OffscreenCanvas !== 'undefined') {
      canvas = new OffscreenCanvas(width, height);
    } else {
      canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
    }
    var ctx = canvas.getContext('2d');
    draw(ctx);
    var type = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    if (canvas.convertToBlob) {
      return canvas.convertToBlob({ type: type, quality: quality })
        .then(blobToDataUrl);
    }
    return Promise.resolve(canvas.toDataURL(type, quality));
  }

  var defaultCropper = {
    inspect: function (dataUrl) {
      return decodeImage(dataUrl).then(function (img) {
        var size = imageSize(img);
        if (img.close) img.close();
        return size;
      });
    },
    /* crop is in CSS pixels inside the viewport shot; scale is
     * image pixels per CSS pixel, measured from the actual shot. */
    crop: function (dataUrl, crop, scale) {
      return decodeImage(dataUrl).then(function (img) {
        var width = Math.max(1, Math.round(crop.width * scale));
        var height = Math.max(1, Math.round(crop.height * scale));
        return drawToDataUrl(width, height, function (ctx) {
          ctx.drawImage(img,
            Math.round(crop.x * scale), Math.round(crop.y * scale),
            width, height, 0, 0, width, height);
        }, 'png').then(function (out) {
          if (img.close) img.close();
          return { dataUrl: out, width: width, height: height };
        });
      });
    },
    stitch: function (tiles, widthCss, heightCss, scale) {
      var width = Math.max(1, Math.round(widthCss * scale));
      var height = Math.max(1, Math.round(heightCss * scale));
      return Promise.all(tiles.map(function (tile) {
        return decodeImage(tile.dataUrl).then(function (img) {
          return { img: img, tile: tile };
        });
      })).then(function (decoded) {
        return drawToDataUrl(width, height, function (ctx) {
          decoded.forEach(function (entry) {
            var tile = entry.tile;
            ctx.drawImage(entry.img,
              Math.round(tile.crop.x * scale),
              Math.round(tile.crop.y * scale),
              Math.round(tile.crop.width * scale),
              Math.round(tile.crop.height * scale),
              Math.round(tile.dest_x * scale),
              Math.round(tile.dest_y * scale),
              Math.round(tile.crop.width * scale),
              Math.round(tile.crop.height * scale));
            if (entry.img.close) entry.img.close();
          });
        }, 'png').then(function (out) {
          return { dataUrl: out, width: width, height: height };
        });
      });
    },
    resize: function (dataUrl, maxWidth) {
      return decodeImage(dataUrl).then(function (img) {
        var size = imageSize(img);
        if (size.width <= maxWidth) {
          if (img.close) img.close();
          return { dataUrl: dataUrl, width: size.width,
            height: size.height, resized: false };
        }
        var width = maxWidth;
        var height = Math.max(1,
          Math.round(size.height * maxWidth / size.width));
        return drawToDataUrl(width, height, function (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
        }, 'jpeg', 0.82).then(function (out) {
          if (img.close) img.close();
          return { dataUrl: out, width: width, height: height,
            resized: true };
        });
      });
    }
  };

  /* ---------------------------------------------------------------- */
  /* Engine                                                            */
  /* ---------------------------------------------------------------- */

  function createEngine(deps) {
    deps = deps || {};
    var captureVisibleTab = deps.captureVisibleTab ||
      defaultCaptureVisibleTab;
    var cdpCapture = deps.cdpCapture || defaultCdpCapture;
    var cropper = deps.cropper || defaultCropper;
    var store = deps.store || null;
    var now = deps.now || function () { return new Date().toISOString(); };

    function cancelled(opts) {
      return !!(opts && opts.isCancelled && opts.isCancelled());
    }

    function progress(opts, detail, counts) {
      if (opts && opts.onProgress) {
        opts.onProgress(Object.assign({
          type: 'PF_CAPTURE_PROGRESS', phase: 'screenshot',
          detail: detail
        }, counts || {}));
      }
    }

    /* Shared IndexedDB budget/degradation (Phase 1 P4, reused
     * by Group L width/state shots): downscale first, then
     * metadata-only; never silent loss. */
    function makeStoreShot(storage, budget, blueprint,
        fallbackWidth) {
    return async function storeShot(entry, dataUrl, image) {
      var bytes = dataUrlBytes(dataUrl);
      var current = { dataUrl: dataUrl, image: image, bytes: bytes };
      var attempts = [null].concat(DOWNSCALE_WIDTHS);
      for (var i = 0; i < attempts.length; i++) {
        var maxWidth = attempts[i];
        if (maxWidth !== null) {
          if (current.image.width <= maxWidth) continue;
          var resized = await cropper.resize(
            current.dataUrl, maxWidth);
          if (!resized.resized) continue;
          current = {
            dataUrl: resized.dataUrl,
            image: {
              width: resized.width, height: resized.height,
              format: 'jpeg',
              scale_factor: round(resized.width /
                (entry.bbox ? entry.bbox.width : fallbackWidth))
            },
            bytes: dataUrlBytes(resized.dataUrl)
          };
          storage.degraded = true;
          storage.degradation = 'shots downscaled to at most ' +
            maxWidth + ' px wide (JPEG) to fit the storage budget';
          entry.downscaled = true;
        }
        var overBudget = storage.stored_bytes + current.bytes > budget;
        if (overBudget && i < attempts.length - 1) continue;
        if (overBudget) break;
        if (!store || !store.putScreenshot) {
          entry.status = 'captured-not-stored';
          entry.reason = 'Screenshot captured but no IndexedDB ' +
            'store was available; metadata kept, bytes not stored.';
          storage.not_stored_count++;
          entry.image = Object.assign({}, current.image,
            { bytes: current.bytes });
          return;
        }
        var ref = 'shot:' + blueprint.capture_id + ':' + entry.id;
        try {
          await store.putScreenshot(ref, {
            capture_id: blueprint.capture_id,
            screenshot_id: entry.id,
            type: entry.type,
            section_id: entry.section_id,
            data_url: current.dataUrl,
            width: current.image.width,
            height: current.image.height,
            bytes: current.bytes,
            captured_at: entry.captured_at
          });
          storage.stored_bytes += current.bytes;
          storage.stored_count++;
          entry.status = 'captured';
          entry.evidence = 'Measured';
          entry.storage = {
            kind: 'indexeddb', ref: ref, stored: true,
            bytes: current.bytes
          };
          entry.image = Object.assign({}, current.image,
            { bytes: current.bytes });
          return;
        } catch (err) {
          var quota = err && (err.name === 'QuotaExceededError' ||
            /quota/i.test(err.message || ''));
          if (quota && i < attempts.length - 1) {
            storage.degraded = true;
            storage.degradation = 'IndexedDB quota reached; ' +
              'shots downscaled before retrying';
            continue;
          }
          entry.status = 'captured-not-stored';
          entry.reason = 'Screenshot captured but storing its ' +
            'bytes failed (' +
            (err && err.message ? err.message : err) +
            '); metadata kept, bytes not stored.';
          storage.not_stored_count++;
          entry.image = Object.assign({}, current.image,
            { bytes: current.bytes });
          return;
        }
      }
      entry.status = 'captured-not-stored';
      entry.reason = 'Screenshot captured but its bytes exceed ' +
        'the remaining storage budget (' + budget + ' bytes) ' +
        'even after downscaling; metadata kept, bytes not stored.';
      storage.not_stored_count++;
      storage.degraded = true;
      storage.degradation = storage.degradation ||
        'storage budget reached; later shots kept as metadata only';
      entry.image = Object.assign({}, current.image,
        { bytes: current.bytes });
    }
    }

    /*
     * capture(tab, blueprint, opts)
     * tab: { id, windowId }
     * opts: { highFidelity, viewportDataUrl, viewportCapturedAt,
     *         budgetBytes, maxSectionShots, isCancelled, onProgress,
     *         runInPage(mode, opts) }
     * runInPage drives capture.js screenshot modes in the page:
     * screenshot-normalize / screenshot-scroll / screenshot-state /
     * screenshot-hide-ui / screenshot-restore-ui. Without it the
     * engine still works from Blueprint geometry alone and the
     * normalization record says what could not be checked.
     */
    async function capture(tab, blueprint, opts) {
      opts = opts || {};
      var budget = opts.budgetBytes || DEFAULT_BUDGET_BYTES;
      var viewport = viewportOf(blueprint);
      var plan = planShots(blueprint, opts);
      var normalizationId = 'norm-1';
      var entries = plan.map(function (item) {
        return baseRecord(item, blueprint, normalizationId);
      });
      var storage = {
        kind: 'indexeddb',
        budget_bytes: budget,
        stored_bytes: 0,
        stored_count: 0,
        not_stored_count: 0,
        degraded: false,
        degradation: null,
        policy: 'Image bytes in IndexedDB under a soft budget; ' +
          'viewport/header/footer stored first, then sections, ' +
          'then full-page. Quota pressure downscales shots, then ' +
          'keeps metadata only. Blueprint JSON carries references, ' +
          'not bytes.'
      };
      var normalization = {
        id: normalizationId,
        status: 'not-run',
        evidence: 'Not Detected',
        reason: 'Normalization check did not run.',
        fonts: null,
        images: null,
        animations: null,
        carousels: [],
        visible_overlays: [],
        masks: [],
        policy: 'Nothing on the source page is hidden for ' +
          'screenshots except PixelForge own UI, recorded as a ' +
          'mask. Animations are recorded, not frozen, so the page ' +
          'is shown as the user left it.'
      };
      var originalScroll = null;
      var uiHidden = false;
      var wasCancelled = false;

      function runInPage(mode, pageOpts) {
        if (!opts.runInPage) return Promise.resolve(null);
        return opts.runInPage(mode, pageOpts || null);
      }

      var storeShot = makeStoreShot(storage, budget,
        blueprint, viewport.width);

      async function finishShot(entry, shot) {
        entry.captured_at = shot.capturedAt || now();
        entry.method = shot.method;
        if (shot.crop) entry.crop = shot.crop;
        if (shot.seams) entry.seams = shot.seams;
        if (shot.sticky) entry.sticky_interference = shot.sticky;
        if (shot.note) entry.note = shot.note;
        await storeShot(entry, shot.dataUrl, shot.image);
      }

      function failShot(entry, reason, method) {
        entry.status = 'not-detected';
        entry.evidence = 'Not Detected';
        entry.method = method || entry.method || null;
        entry.reason = reason;
      }

      async function viewportShot(entry) {
        var dataUrl = opts.viewportDataUrl || null;
        var capturedAt = opts.viewportCapturedAt || null;
        var scroll = originalScroll;
        if (!dataUrl) {
          dataUrl = await captureVisibleTab(tab.windowId);
          capturedAt = now();
          var state = await runInPage('screenshot-state');
          if (state) scroll = state;
        }
        var size = await cropper.inspect(dataUrl);
        var expectedWidth = Math.round(
          viewport.width * viewport.device_pixel_ratio);
        var expectedHeight = Math.round(
          viewport.height * viewport.device_pixel_ratio);
        var note = null;
        if (Math.abs(size.width - expectedWidth) > 2 ||
            Math.abs(size.height - expectedHeight) > 2) {
          note = 'Image dimensions ' + size.width + 'x' + size.height +
            ' differ from the recorded viewport ' + viewport.width +
            'x' + viewport.height + ' CSS px at device pixel ratio ' +
            viewport.device_pixel_ratio + ' (expected about ' +
            expectedWidth + 'x' + expectedHeight +
            '); browser zoom or window state may have changed ' +
            'between capture and screenshot.';
        }
        await finishShot(entry, {
          dataUrl: dataUrl,
          capturedAt: capturedAt,
          method: 'captureVisibleTab',
          crop: {
            x: 0, y: 0, width: viewport.width, height: viewport.height,
            scroll_x: scroll ? scroll.scroll_x : null,
            scroll_y: scroll ? scroll.scroll_y : null,
            scale: viewport.width
              ? round(size.width / viewport.width) : null
          },
          image: {
            width: size.width, height: size.height, format: 'png',
            scale_factor: viewport.width
              ? round(size.width / viewport.width) : null
          },
          note: note
        });
      }

      async function cdpClipShot(entry, bbox) {
        var scale = Math.min(1,
          MAX_CDP_DIMENSION / Math.max(1, bbox.width),
          MAX_CDP_DIMENSION / Math.max(1, bbox.height));
        var dataUrl = await cdpCapture(tab.id, {
          beyondViewport: true,
          clip: {
            x: bbox.x, y: bbox.y,
            width: bbox.width, height: bbox.height, scale: scale
          }
        });
        var size = await cropper.inspect(dataUrl);
        await finishShot(entry, {
          dataUrl: dataUrl,
          method: 'CDP',
          crop: {
            x: bbox.x, y: bbox.y,
            width: bbox.width, height: bbox.height,
            scroll_x: null, scroll_y: null, scale: round(scale)
          },
          image: {
            width: size.width, height: size.height, format: 'png',
            scale_factor: bbox.width
              ? round(size.width / bbox.width) : null
          },
          note: scale < 1
            ? 'CDP clip scaled to ' + round(scale) +
              ' to stay within the ' + MAX_CDP_DIMENSION +
              ' px capture dimension limit.'
            : null
        });
      }

      async function scrollCropShot(entry, bbox) {
        var sticky = stickyInterferenceFor(blueprint, bbox);
        var planTiles = tilePlan(bbox, viewport,
          stickyTopHeight(blueprint));
        if (!planTiles.tiles.length) {
          throw new Error('Section has no capturable area ' +
            '(zero-size bbox).');
        }
        var tiles = [];
        var scale = viewport.device_pixel_ratio || 1;
        for (var i = 0; i < planTiles.tiles.length; i++) {
          if (cancelled(opts)) {
            var cancelErr = new Error('Screenshot capture cancelled.');
            cancelErr.code = 'PF_CANCELLED';
            throw cancelErr;
          }
          var tile = planTiles.tiles[i];
          var state = await runInPage('screenshot-scroll', {
            x: tile.scroll_x, y: tile.scroll_y
          });
          var actualScrollX = state ? state.scroll_x : tile.scroll_x;
          var actualScrollY = state ? state.scroll_y : tile.scroll_y;
          /* Recompute the crop from where the page actually
           * scrolled to (bottom clamp, scroll anchoring). */
          var crop = {
            x: round(bbox.x + tile.dest_x - actualScrollX),
            y: round(bbox.y + tile.dest_y - actualScrollY),
            width: tile.crop.width,
            height: tile.crop.height
          };
          var dataUrl = await captureVisibleTab(tab.windowId);
          var size = await cropper.inspect(dataUrl);
          if (viewport.width) scale = size.width / viewport.width;
          tiles.push({
            dataUrl: dataUrl, crop: crop,
            dest_x: tile.dest_x, dest_y: tile.dest_y,
            scroll_x: actualScrollX, scroll_y: actualScrollY
          });
        }
        var image;
        var outDataUrl;
        if (tiles.length === 1 &&
            Math.abs(tiles[0].crop.width - bbox.width) < 0.5 &&
            Math.abs(tiles[0].crop.height - bbox.height) < 0.5) {
          var cropped = await cropper.crop(
            tiles[0].dataUrl, tiles[0].crop, scale);
          outDataUrl = cropped.dataUrl;
          image = {
            width: cropped.width, height: cropped.height,
            format: 'png', scale_factor: round(scale)
          };
        } else {
          var stitched = await cropper.stitch(
            tiles, bbox.width, bbox.height, scale);
          outDataUrl = stitched.dataUrl;
          image = {
            width: stitched.width, height: stitched.height,
            format: 'png', scale_factor: round(scale)
          };
        }
        await finishShot(entry, {
          dataUrl: outDataUrl,
          method: tiles.length > 1
            ? 'captureVisibleTab-stitch' : 'captureVisibleTab',
          crop: {
            x: bbox.x, y: bbox.y,
            width: bbox.width, height: bbox.height,
            scroll_x: tiles[0].scroll_x,
            scroll_y: tiles[0].scroll_y,
            scale: round(scale),
            tiles: tiles.map(function (tile) {
              return {
                scroll_x: tile.scroll_x, scroll_y: tile.scroll_y,
                crop: tile.crop,
                dest_x: tile.dest_x, dest_y: tile.dest_y
              };
            })
          },
          seams: planTiles.seams.map(function (seam) {
            return {
              axis: seam.axis, at_px: seam.at_px,
              note: 'Stitch seam from scroll-and-crop; not a ' +
                'seamless capture (section 6.2).'
            };
          }),
          sticky: sticky,
          image: image
        });
      }

      async function sectionShot(entry, item) {
        var bbox = entry.bbox;
        if (!bbox || bbox.width <= 0 || bbox.height <= 0) {
          failShot(entry, 'Section bbox is empty; no screenshot ' +
            'area exists for this section.');
          return;
        }
        if (item.overCap) {
          failShot(entry, 'Section screenshot cap (' +
            (opts.maxSectionShots || MAX_SECTION_SHOTS) +
            ') reached; this section was not screenshotted. ' +
            'Metadata kept so the gap is explicit.');
          return;
        }
        if (opts.highFidelity) {
          try {
            await cdpClipShot(entry, bbox);
            return;
          } catch (err) {
            entry.method_fallback_reason = 'CDP clip capture ' +
              'failed (' + (err && err.message ? err.message : err) +
              '); fell back to scroll-and-crop.';
          }
        }
        await scrollCropShot(entry, bbox);
      }

      async function fullPageShot(entry) {
        if (!opts.highFidelity) {
          failShot(entry, 'Full-page screenshot needs the ' +
            'high-fidelity CDP beyond-viewport method (D2), which ' +
            'was not enabled. Standard fallback: viewport, header, ' +
            'section and footer shots; no stitched full-page image ' +
            'is presented as seamless.');
          return;
        }
        var doc = (blueprint.page_geometry &&
          blueprint.page_geometry.document) || {};
        var width = doc.width || viewport.width;
        var height = doc.height || viewport.height;
        var scale = Math.min(1,
          MAX_CDP_DIMENSION / Math.max(1, width),
          MAX_CDP_DIMENSION / Math.max(1, height));
        if (scale < 0.25) {
          failShot(entry, 'Page is ' + width + 'x' + height +
            ' CSS px; a beyond-viewport capture would need scale ' +
            round(scale) + ', below the 0.25 readability floor. ' +
            'Section shots are the record for this page.', 'CDP');
          return;
        }
        var dataUrl = await cdpCapture(tab.id, {
          beyondViewport: true,
          clip: { x: 0, y: 0, width: width, height: height,
            scale: scale }
        });
        var size = await cropper.inspect(dataUrl);
        entry.bbox = { x: 0, y: 0, width: width, height: height };
        await finishShot(entry, {
          dataUrl: dataUrl,
          method: 'CDP',
          crop: {
            x: 0, y: 0, width: width, height: height,
            scroll_x: null, scroll_y: null, scale: round(scale)
          },
          image: {
            width: size.width, height: size.height, format: 'png',
            scale_factor: width ? round(size.width / width) : null
          },
          note: scale < 1
            ? 'Beyond-viewport capture scaled to ' + round(scale) +
              ' to stay within the ' + MAX_CDP_DIMENSION +
              ' px capture dimension limit.'
            : null
        });
      }

      try {
        /* Normalization (P5): wait for fonts/images with a timeout
         * in the page, record failures, animation state, carousel
         * active slides and visible overlays. Nothing is hidden. */
        progress(opts, 'normalization (fonts/images)');
        var pageNormalization = opts.normalization || null;
        try {
          if (!pageNormalization) {
            pageNormalization = await runInPage(
              'screenshot-normalize',
              { timeout_ms: opts.normalizationTimeoutMs || 3000 });
          }
        } catch (err) {
          normalization.reason = 'Normalization check failed (' +
            (err && err.message ? err.message : err) +
            '); screenshots were still taken and the failure is ' +
            'recorded here.';
        }
        if (pageNormalization) {
          normalization = Object.assign(normalization,
            pageNormalization, { id: normalizationId });
          normalization.status = 'captured';
          normalization.evidence = 'Measured';
          normalization.reason = null;
        }
        normalization.carousels = (
          (blueprint.interactions && blueprint.interactions.items) || []
        ).filter(function (item) {
          return item.kind === 'carousel';
        }).map(function (item) {
          return {
            interaction_id: item.id,
            section_id: item.section_id || null,
            active_slide_index: item.active_slide_index !== undefined
              ? item.active_slide_index : null,
            active_slide_component_id:
              item.active_slide_component_id || null,
            evidence: 'Measured'
          };
        });
        normalization.visible_overlays = (
          (blueprint.overlays && blueprint.overlays.items) || []
        ).filter(function (overlay) {
          return overlay.current_state === 'visible';
        }).map(function (overlay) {
          return {
            id: overlay.id, kind: overlay.kind,
            section_id: overlay.section_id || null,
            note: 'Visible overlay left in place for screenshots; ' +
              'never silently hidden (section 6.3).'
          };
        });

        var state0 = await runInPage('screenshot-state');
        if (state0) originalScroll = state0;
        try {
          var hidden = await runInPage('screenshot-hide-ui');
          if (hidden && hidden.hidden_count > 0) {
            uiHidden = true;
            normalization.masks.push({
              what: 'PixelForge own UI (' + hidden.hidden_count +
                ' element(s): pill bar / picker / progress)',
              why: 'Extension UI is not part of the source design; ' +
                'hidden only during screenshot capture and restored ' +
                'afterwards.',
              method: 'visibility:hidden during shots'
            });
          }
        } catch (err) { /* own UI may simply not be present */ }

        for (var index = 0; index < plan.length; index++) {
          var item = plan[index];
          var entry = entries[index];
          if (cancelled(opts)) {
            wasCancelled = true;
            failShot(entry, 'Screenshot capture was cancelled ' +
              'before this shot was taken.');
            continue;
          }
          progress(opts,
            item.type + (item.section ? ' ' + item.section.id : ''),
            { shots_done: index, shots_total: plan.length });
          try {
            if (item.type === 'viewport') await viewportShot(entry);
            else if (item.type === 'full-page') {
              await fullPageShot(entry);
            } else await sectionShot(entry, item);
          } catch (err) {
            if (err && err.code === 'PF_CANCELLED') {
              wasCancelled = true;
              failShot(entry, 'Screenshot capture was cancelled ' +
                'during this shot.');
            } else {
              failShot(entry, 'Screenshot failed: ' +
                (err && err.message ? err.message : err) +
                '. The rest of the capture is intact.',
                opts.highFidelity && item.type !== 'viewport'
                  ? 'CDP' : 'captureVisibleTab');
            }
          }
        }
      } finally {
        if (uiHidden) {
          try { await runInPage('screenshot-restore-ui'); }
          catch (err) { /* best effort restore */ }
        }
        if (originalScroll) {
          try {
            await runInPage('screenshot-scroll', {
              x: originalScroll.scroll_x, y: originalScroll.scroll_y
            });
          } catch (err) { /* best effort restore */ }
        }
      }

      var result = {
        entries: entries,
        normalization: normalization,
        storage: storage,
        cancelled: wasCancelled
      };
      applyScreenshotResults(blueprint, result);
      progress(opts, 'complete',
        { shots_done: plan.length, shots_total: plan.length });
      return result;
    }

    /* ---------------------------------------------------------- */
    /* Group L: width screenshots under emulation + state shots   */
    /* ---------------------------------------------------------- */

    function sharedStorage(blueprint, budget) {
      if (!blueprint.screenshots) blueprint.screenshots = {};
      if (!blueprint.screenshots.entries) {
        blueprint.screenshots.entries = [];
      }
      if (!blueprint.screenshots.normalizations) {
        blueprint.screenshots.normalizations = [];
      }
      var storage = blueprint.screenshots.storage;
      if (!storage) {
        storage = {
          kind: 'indexeddb', budget_bytes: budget,
          stored_bytes: 0, stored_count: 0, not_stored_count: 0,
          degraded: false, degradation: null,
          policy: 'Image bytes in IndexedDB under a soft budget; ' +
            'base viewport first, then key-width viewport/header ' +
            'shots, then open-state shots (auto-menu and ' +
            'user-opened). Quota pressure ' +
            'downscales shots, then keeps metadata only.'
        };
        blueprint.screenshots.storage = storage;
      }
      return storage;
    }

    function recordNormalization(blueprint, record) {
      var list = blueprint.screenshots.normalizations;
      var existing = -1;
      list.forEach(function (n, i) {
        if (n.id === record.id) existing = i;
      });
      if (existing !== -1) list[existing] = record;
      else list.push(record);
      return record;
    }

    async function normalizeAt(runInPage, id, width, stateLabel) {
      var record = {
        id: id, status: 'not-run', evidence: 'Not Detected',
        reason: 'Normalization check did not run at this width.',
        viewport_width: width, state: stateLabel,
        fonts: null, images: null, animations: null,
        carousels: [], visible_overlays: [], masks: [],
        policy: 'Nothing on the source page is hidden except ' +
          'PixelForge own UI, recorded as a mask. Animations ' +
          'are recorded, not frozen.'
      };
      if (!runInPage) return record;
      try {
        var norm = await runInPage('screenshot-normalize', {});
        if (norm) {
          record.status = 'captured';
          record.evidence = 'Measured';
          record.reason = null;
          record.fonts = norm.fonts || null;
          record.images = norm.images || null;
          record.animations = norm.animations || null;
          record.carousels = norm.carousels || [];
          record.visible_overlays = norm.visible_overlays || [];
        }
      } catch (err) {
        record.reason = 'Normalization failed at ' + width +
          'px (' + (err && err.message || err) +
          '); the shot is still attempted and labelled.';
      }
      try {
        var hidden = await runInPage('screenshot-hide-ui', {});
        if (hidden && hidden.masked) {
          record.masks = hidden.masked.map(function (m) {
            return typeof m === 'string' ? m
              : (m.selector_evidence || 'pixelforge-ui');
          });
        }
      } catch (err) { /* mask attempt recorded by absence */ }
      return record;
    }

    async function restoreUi(runInPage) {
      if (!runInPage) return;
      try { await runInPage('screenshot-restore-ui', {}); }
      catch (err) { /* best effort; pill restores on next run */ }
    }

    /*
     * captureWidthShots(ctx): called by the responsive pass
     * while emulation for ctx.width is still active.
     * ctx: { tabId, debuggerApi, runInPage(mode,opts), blueprint,
     *        width, shots:[{id,type,test_width}], roots,
     *        actualWidth, actualHeight, budgetBytes,
     *        headerSectionId }
     * Returns entries; a failure is a Not Detected entry, never
     * a thrown pass failure.
     */
    async function captureWidthShots(ctx) {
      var blueprint = ctx.blueprint;
      var budget = ctx.budgetBytes || DEFAULT_BUDGET_BYTES;
      var storage = sharedStorage(blueprint, budget);
      var storeShot = makeStoreShot(storage, budget, blueprint,
        ctx.width);
      var normalization = recordNormalization(blueprint,
        await normalizeAt(ctx.runInPage, 'norm-w' + ctx.width,
          ctx.width, 'top-of-page'));
      var headerRoot = (ctx.roots || []).filter(function (r) {
        return r.type === 'header' ||
          (ctx.headerSectionId && r.section_id ===
            ctx.headerSectionId);
      })[0] || (ctx.roots || [])[0] || null;
      var entries = [];
      try {
        for (var i = 0; i < ctx.shots.length; i++) {
          var shot = ctx.shots[i];
          var entry = {
            id: shot.id, type: shot.type,
            status: 'not-detected', evidence: 'Not Detected',
            confidence_level: 'Not Detected',
            method: null,
            viewport: {
              width: ctx.actualWidth || ctx.width,
              height: ctx.actualHeight ||
                (ctx.width <= 767 ? 800 : 900),
              device_pixel_ratio: 1
            },
            test_width: ctx.width,
            section_id: shot.type === 'width-header'
              ? (ctx.headerSectionId || null) : null,
            component_id: null,
            bbox: shot.type === 'width-header' && headerRoot &&
                headerRoot.bbox
              ? { x: headerRoot.bbox.x, y: headerRoot.bbox.y,
                  width: headerRoot.bbox.width,
                  height: headerRoot.bbox.height }
              : null,
            crop: null, image: null, storage: null,
            normalization_ref: normalization.id,
            seams: [], sticky_interference: [],
            captured_at: null, reason: null,
            state: 'top-of-page'
          };
          try {
            if (!ctx.debuggerApi ||
                !ctx.debuggerApi.sendCommand) {
              throw new Error('no debugger session available ' +
                'for CDP capture under emulation');
            }
            var params = {
              format: 'png', captureBeyondViewport: false
            };
            if (shot.type === 'width-header') {
              if (!entry.bbox) {
                throw new Error('header bbox was not measured ' +
                  'at this width');
              }
              params.captureBeyondViewport = true;
              params.clip = {
                x: entry.bbox.x, y: entry.bbox.y,
                width: entry.bbox.width,
                height: entry.bbox.height, scale: 1
              };
              entry.crop = {
                x: entry.bbox.x, y: entry.bbox.y,
                width: entry.bbox.width,
                height: entry.bbox.height,
                scroll_x: 0, scroll_y: 0, scale: 1
              };
            }
            var result = await ctx.debuggerApi.sendCommand(
              { tabId: ctx.tabId }, 'Page.captureScreenshot',
              params);
            if (!result || !result.data) {
              throw new Error('CDP capture returned no image data');
            }
            var dataUrl = 'data:image/png;base64,' + result.data;
            var size = await cropper.inspect(dataUrl);
            entry.captured_at = now();
            entry.method = 'CDP-emulation';
            await storeShot(entry, dataUrl, {
              width: size.width, height: size.height,
              format: 'png', scale_factor: 1
            });
            if (entry.status === 'captured') {
              entry.confidence_level = 'Medium';
            }
          } catch (err) {
            entry.status = 'not-detected';
            entry.evidence = 'Not Detected';
            entry.reason = 'Width screenshot failed at ' +
              ctx.width + 'px (' +
              (err && err.message || err) +
              '); measurements at this width are unaffected.';
          }
          entries.push(entry);
        }
      } finally {
        await restoreUi(ctx.runInPage);
      }
      return entries;
    }

    /*
     * captureStateShot(ctx): screenshot of a user-opened state
     * at the actual current width. ctx: { tab:{id,windowId},
     * blueprint, stateName, stateKind, width, height,
     * runInPage, budgetBytes, index }
     */
    async function captureStateShot(ctx) {
      var blueprint = ctx.blueprint;
      var budget = ctx.budgetBytes || DEFAULT_BUDGET_BYTES;
      var storage = sharedStorage(blueprint, budget);
      var storeShot = makeStoreShot(storage, budget, blueprint,
        ctx.width || 0);
      var existing = blueprint.screenshots.entries.filter(
        function (e) { return e.type === 'state'; }).length;
      var index = ctx.index || (existing + 1);
      var normalization = recordNormalization(blueprint,
        await normalizeAt(ctx.runInPage, 'norm-state-' + index,
          ctx.width || null, 'user-opened'));
      var entry = {
        id: 'shot-state-' + index, type: 'state',
        status: 'not-detected', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        method: null,
        viewport: { width: ctx.width || 0,
          height: ctx.height || 0, device_pixel_ratio: 1 },
        test_width: ctx.width || null,
        section_id: null, component_id: null,
        bbox: null, crop: null, image: null, storage: null,
        normalization_ref: normalization.id,
        seams: [], sticky_interference: [],
        captured_at: null, reason: null,
        state: 'user-opened',
        state_name: ctx.stateName || null,
        state_kind: ctx.stateKind || null
      };
      try {
        var dataUrl = await captureVisibleTab(
          ctx.tab && ctx.tab.windowId);
        var size = await cropper.inspect(dataUrl);
        entry.captured_at = now();
        entry.method = 'captureVisibleTab';
        entry.crop = {
          x: 0, y: 0, width: ctx.width || size.width,
          height: ctx.height || size.height,
          scroll_x: ctx.scrollX || 0, scroll_y: ctx.scrollY || 0,
          scale: ctx.width ? round(size.width / ctx.width) : 1
        };
        await storeShot(entry, dataUrl, {
          width: size.width, height: size.height,
          format: 'png', scale_factor: entry.crop.scale
        });
        if (entry.status === 'captured') {
          entry.confidence_level = 'Medium';
        }
      } catch (err) {
        entry.status = 'not-detected';
        entry.evidence = 'Not Detected';
        entry.reason = 'State screenshot failed (' +
          (err && err.message || err) +
          '); the open-state record itself is unaffected.';
      } finally {
        await restoreUi(ctx.runInPage);
      }
      return entry;
    }


    /*
     * captureAutoMenuShot(ctx): screenshot of the auto-opened
     * mobile/tablet menu while emulation for ctx.width is still
     * active (CDP, like width shots). ctx: { tabId, debuggerApi,
     * runInPage(mode,opts), blueprint, width, actualWidth,
     * actualHeight, budgetBytes }
     */
    async function captureAutoMenuShot(ctx) {
      var blueprint = ctx.blueprint;
      var budget = ctx.budgetBytes || DEFAULT_BUDGET_BYTES;
      var storage = sharedStorage(blueprint, budget);
      var storeShot = makeStoreShot(storage, budget, blueprint,
        ctx.width);
      var normalization = recordNormalization(blueprint,
        await normalizeAt(ctx.runInPage,
          'norm-auto-menu-' + ctx.width, ctx.width,
          'auto-opened'));
      var entry = {
        id: 'shot-state-auto-' + ctx.width, type: 'state',
        status: 'not-detected', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        method: null,
        viewport: {
          width: ctx.actualWidth || ctx.width,
          height: ctx.actualHeight ||
            (ctx.width <= 767 ? 800 : 900),
          device_pixel_ratio: 1
        },
        test_width: ctx.width,
        section_id: null, component_id: null,
        bbox: null, crop: null, image: null, storage: null,
        normalization_ref: normalization.id,
        seams: [], sticky_interference: [],
        captured_at: null, reason: null,
        state: 'auto-opened',
        state_name: 'auto-menu-' + ctx.width,
        state_kind: 'mobile-nav'
      };
      try {
        if (!ctx.debuggerApi || !ctx.debuggerApi.sendCommand) {
          throw new Error('no debugger session available for ' +
            'CDP capture under emulation');
        }
        var result = await ctx.debuggerApi.sendCommand(
          { tabId: ctx.tabId }, 'Page.captureScreenshot',
          { format: 'png', captureBeyondViewport: false });
        if (!result || !result.data) {
          throw new Error('CDP capture returned no image data');
        }
        var dataUrl = 'data:image/png;base64,' + result.data;
        var size = await cropper.inspect(dataUrl);
        entry.captured_at = now();
        entry.method = 'CDP-emulation';
        await storeShot(entry, dataUrl, {
          width: size.width, height: size.height,
          format: 'png', scale_factor: 1
        });
        if (entry.status === 'captured') {
          entry.confidence_level = 'Medium';
        }
      } catch (err) {
        entry.status = 'not-detected';
        entry.evidence = 'Not Detected';
        entry.reason = 'Auto-menu screenshot failed at ' +
          ctx.width + 'px (' + (err && err.message || err) +
          '); the open-state record itself is unaffected.';
      } finally {
        await restoreUi(ctx.runInPage);
      }
      return entry;
    }

    return {
      capture: capture,
      captureWidthShots: captureWidthShots,
      captureStateShot: captureStateShot,
      captureAutoMenuShot: captureAutoMenuShot
    };
  }

  var PixelForgeScreenshots = {
    createEngine: createEngine,
    planShots: planShots,
    tilePlan: tilePlan,
    stickyInterferenceFor: stickyInterferenceFor,
    applyScreenshotResults: applyScreenshotResults,
    recomputeConfidence: recomputeConfidence,
    dataUrlBytes: dataUrlBytes,
    DEFAULT_BUDGET_BYTES: DEFAULT_BUDGET_BYTES,
    MAX_SECTION_SHOTS: MAX_SECTION_SHOTS,
    /* Convenience default engine wired to the real store. */
    capture: function (tab, blueprint, opts) {
      var store = root && root.PixelForgeCaptureStore
        ? root.PixelForgeCaptureStore.defaultStore() : null;
      return createEngine({ store: store }).capture(tab, blueprint, opts);
    },
    captureWidthShots: function (ctx) {
      var store = root && root.PixelForgeCaptureStore
        ? root.PixelForgeCaptureStore.defaultStore() : null;
      return createEngine({ store: store }).captureWidthShots(ctx);
    },
    captureStateShot: function (ctx) {
      var store = root && root.PixelForgeCaptureStore
        ? root.PixelForgeCaptureStore.defaultStore() : null;
      return createEngine({ store: store }).captureStateShot(ctx);
    },
    captureAutoMenuShot: function (ctx) {
      var store = root && root.PixelForgeCaptureStore
        ? root.PixelForgeCaptureStore.defaultStore() : null;
      return createEngine({ store: store })
        .captureAutoMenuShot(ctx);
    }
  };

  if (root) root.PixelForgeScreenshots = PixelForgeScreenshots;
  if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = PixelForgeScreenshots;
  }
})(typeof self !== 'undefined' ? self
  : typeof window !== 'undefined' ? window : globalThis);

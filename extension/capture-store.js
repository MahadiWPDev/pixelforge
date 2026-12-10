/*
 * PixelForge capture storage (Phase 1 Groups P6/Q5, owner decisions
 * D2 and D8).
 *
 * Storage design, honestly:
 *   - Screenshot image bytes live in IndexedDB (D2), never in the
 *     Blueprint JSON and never in chrome.storage.local. The Blueprint
 *     carries screenshot metadata plus a storage reference only, so a
 *     downloaded Blueprint does not contain the image bytes; the
 *     bytes stay in this extension's IndexedDB on this device until
 *     the clear-capture control removes them (D8) or a newer capture
 *     replaces them.
 *   - The Blueprint itself also lives in IndexedDB. Measured size at
 *     the 5,000-element cap is about 22 MB compact JSON (Groups M/N/O,
 *     schemas/README.md), which exceeds the chrome.storage.local
 *     quota (about 10 MB), so chrome.storage.local cannot be the
 *     primary Blueprint store. It now holds only settings, the
 *     high-fidelity toggle, a small last-capture meta record (so the
 *     popup can notice a picker capture) and the manual compare marks.
 *   - If IndexedDB is unavailable, a Blueprint small enough for
 *     chrome.storage.local is stored there as a fallback; a Blueprint
 *     too large for the fallback is reported as not stored (the popup
 *     keeps it in memory for download), never silently dropped.
 *   - Retention (D8): only the last capture is kept. Saving a new
 *     capture deletes the previous capture's screenshots. The
 *     clear-capture control deletes the stored Blueprint, all
 *     screenshot bytes, the manual compare marks, the meta/error
 *     records and the stored target profile with any designated-
 *     page detection (Phase 3 Group O2: declared and detected
 *     target facts follow the same clear behaviour; the separate
 *     Clear Target Profile control removes only the target data).
 *     User settings (WordPress URL/token, high-fidelity toggle,
 *     responsive ladder) are not capture or target data and are
 *     kept. Exports already made keep the target snapshot they
 *     used; clearing never rewrites a downloaded file.
 *
 * Loaded by popup.html and imported by the service worker. The pill
 * bar runs in page context, where IndexedDB would belong to the
 * visited site's origin, so it reaches this store only through
 * service-worker messages. No new manifest permission is needed:
 * IndexedDB is available to extension pages and the service worker
 * under the existing permissions.
 */
(function (root) {
  'use strict';

  /* Phase 4 B4: the css-translation core validates recorded
   * translations before storage. It loads before this file in
   * popup.html and the service worker; in Node, fall back to
   * requiring the sibling module. */
  var cssTranslation = root && root.PixelForgeCssTranslation
    ? root.PixelForgeCssTranslation : null;
  if (!cssTranslation && typeof require === 'function' &&
      typeof module !== 'undefined' && module && module.exports) {
    try { cssTranslation = require('./css-translation.js'); }
    catch (e) { cssTranslation = null; }
  }
  function cssTranslationsErrors(blueprint) {
    if (!blueprint || !blueprint.css_translations ||
        !cssTranslation) return [];
    return cssTranslation.validateCssTranslationsField(
      blueprint.css_translations);
  }

  /* Phase 5 B4: the asset-library core validates asset records
   * before storage (downloaded claims, token-bearing URLs,
   * reference integrity). It loads before this file in popup.html
   * and the service worker; in Node, fall back to requiring the
   * sibling module. */
  var assetLibrary = root && root.PixelForgeAssets
    ? root.PixelForgeAssets : null;
  if (!assetLibrary && typeof require === 'function' &&
      typeof module !== 'undefined' && module && module.exports) {
    try { assetLibrary = require('./asset-library.js'); }
    catch (e) { assetLibrary = null; }
  }
  function assetErrors(blueprint) {
    if (!blueprint || !assetLibrary) return [];
    return assetLibrary.validateBlueprintAssets(blueprint);
  }

  /* Phase 6 B3: the exports field is the derived placeholder
   * until an export run records it. A recorded export must
   * name real file kinds with token-free filenames; guide
   * content itself is never stored in the Blueprint. */
  var EXPORT_KINDS = ['main', 'header', 'footer',
    'manifest_json', 'manifest_csv'];
  var EXPORT_TOKEN_RE =
    /[?&](token|access_token|api_key|apikey|signature|sig|auth|password|secret|session|key)=/i;
  function exportsErrors(blueprint) {
    var errors = [];
    if (!blueprint || !blueprint.exports) return errors;
    var record = blueprint.exports;
    if (record.status !== 'recorded') return errors;
    if (!record.generated_at ||
        typeof record.generated_at !== 'string') {
      errors.push('exports.generated_at missing');
    }
    if (!Array.isArray(record.files) || !record.files.length) {
      errors.push('exports.files missing');
    } else {
      record.files.forEach(function (file, i) {
        if (!file || EXPORT_KINDS.indexOf(file.kind) === -1) {
          errors.push('exports.files[' + i + '] kind invalid');
        }
        var name = file && file.filename;
        if (!name || typeof name !== 'string' ||
            name.indexOf('/') !== -1 ||
            name.indexOf('\\') !== -1 ||
            EXPORT_TOKEN_RE.test(name)) {
          errors.push('exports.files[' + i +
            '] filename invalid or token-bearing');
        }
      });
    }
    if (record.bundle_filename &&
        (String(record.bundle_filename).indexOf('/') !== -1 ||
         EXPORT_TOKEN_RE.test(record.bundle_filename))) {
      errors.push('exports.bundle_filename invalid or ' +
        'token-bearing');
    }
    var counts = record.export_qa_counts;
    if (!counts || typeof counts.pass !== 'number' ||
        typeof counts.fail !== 'number') {
      errors.push('exports.export_qa_counts missing');
    }
    return errors;
  }

  var DB_NAME = 'pixelforge';
  var DB_VERSION = 1;
  var LAST_CAPTURE_KEY = 'pf_last_capture';
  var LAST_CAPTURE_META_KEY = 'pf_last_capture_meta';
  var LAST_ERROR_KEY = 'pf_last_capture_error';
  var COMPARE_KEYS = ['pf_shot_source', 'pf_shot_clone'];
  /* Phase 3 target profile key (target-ui.js TARGET_PROFILE_KEY;
   * duplicated here so the store can clear it without loading
   * the target module; a Group O test asserts the two agree). */
  var TARGET_PROFILE_KEY = 'pixelforge.targetProfile.v1';
  /* Conservative ceiling for the chrome.storage.local fallback: the
   * quota is about 10 MB shared with settings and compare marks. */
  var FALLBACK_MAX_BYTES = 8500000;

  function estimateBytes(value) {
    try {
      return JSON.stringify(value).length;
    } catch (e) {
      return 0;
    }
  }

  function dataUrlBytes(dataUrl) {
    if (!dataUrl) return 0;
    var comma = String(dataUrl).indexOf(',');
    var base64 = comma === -1 ? '' : String(dataUrl).slice(comma + 1);
    var padding = base64.slice(-2) === '=='
      ? 2 : base64.slice(-1) === '=' ? 1 : 0;
    return Math.max(0, Math.floor(base64.length * 3 / 4) - padding);
  }

  /*
   * createStore(deps): deps may inject indexedDB and a promise-shaped
   * chromeStorage { get(keys), set(object), remove(keys) } for the
   * Node harness. Defaults read the real extension globals.
   */
  function createStore(deps) {
    deps = deps || {};
    var idbFactory = deps.indexedDB ||
      (typeof indexedDB !== 'undefined' ? indexedDB : null);
    var chromeStorage = deps.chromeStorage || defaultChromeStorage();
    var dbPromise = null;

    function defaultChromeStorage() {
      if (typeof chrome === 'undefined' || !chrome.storage ||
          !chrome.storage.local) return null;
      return {
        get: function (keys) {
          return new Promise(function (resolve, reject) {
            chrome.storage.local.get(keys, function (data) {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else resolve(data || {});
            });
          });
        },
        set: function (object) {
          return new Promise(function (resolve, reject) {
            chrome.storage.local.set(object, function () {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else resolve();
            });
          });
        },
        remove: function (keys) {
          return new Promise(function (resolve, reject) {
            chrome.storage.local.remove(keys, function () {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else resolve();
            });
          });
        }
      };
    }

    function openDb() {
      if (!idbFactory) {
        return Promise.reject(new Error('IndexedDB is not available.'));
      }
      if (!dbPromise) {
        dbPromise = new Promise(function (resolve, reject) {
          var request = idbFactory.open(DB_NAME, DB_VERSION);
          request.onupgradeneeded = function () {
            var db = request.result;
            if (!db.objectStoreNames.contains('blueprints')) {
              db.createObjectStore('blueprints', { keyPath: 'key' });
            }
            if (!db.objectStoreNames.contains('screenshots')) {
              db.createObjectStore('screenshots', { keyPath: 'ref' });
            }
          };
          request.onsuccess = function () { resolve(request.result); };
          request.onerror = function () {
            reject(request.error || new Error('IndexedDB open failed.'));
          };
        });
        /* A failed open must not poison later attempts. */
        dbPromise.catch(function () { dbPromise = null; });
      }
      return dbPromise;
    }

    function idbRequest(storeName, mode, operation) {
      return openDb().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(storeName, mode);
          var store = tx.objectStore(storeName);
          var request = operation(store);
          var result;
          request.onsuccess = function () { result = request.result; };
          request.onerror = function () {
            reject(request.error || new Error('IndexedDB request failed.'));
          };
          tx.oncomplete = function () { resolve(result); };
          tx.onerror = function () {
            reject(tx.error || new Error('IndexedDB transaction failed.'));
          };
          tx.onabort = function () {
            reject(tx.error || new Error('IndexedDB transaction aborted.'));
          };
        });
      });
    }

    function putScreenshot(ref, record) {
      return idbRequest('screenshots', 'readwrite', function (store) {
        return store.put(Object.assign({ ref: ref }, record));
      }).then(function () { return { stored: true, ref: ref }; });
    }

    function getScreenshot(ref) {
      return idbRequest('screenshots', 'readonly', function (store) {
        return store.get(ref);
      }).then(function (record) { return record || null; });
    }

    function listScreenshots() {
      return idbRequest('screenshots', 'readonly', function (store) {
        return store.getAll();
      }).then(function (records) { return records || []; });
    }

    function deleteScreenshot(ref) {
      return idbRequest('screenshots', 'readwrite', function (store) {
        return store.delete(ref);
      });
    }

    /* Retention: screenshots of any other capture are deleted when a
     * new Blueprint is saved, so bytes never accumulate silently. */
    function pruneScreenshotsExcept(captureId) {
      return listScreenshots().then(function (records) {
        var stale = records.filter(function (record) {
          return record.capture_id !== captureId;
        });
        return stale.reduce(function (chain, record) {
          return chain.then(function () {
            return deleteScreenshot(record.ref);
          });
        }, Promise.resolve()).then(function () {
          return { pruned: stale.length };
        });
      }).catch(function () { return { pruned: 0 }; });
    }

    function writeMeta(blueprint, storedIn) {
      if (!chromeStorage) return Promise.resolve();
      var meta = {};
      meta[LAST_CAPTURE_META_KEY] = {
        capture_id: blueprint.capture_id || null,
        stored_in: storedIn,
        stored_at: new Date().toISOString(),
        source_url: blueprint.source ? blueprint.source.url || '' : ''
      };
      return chromeStorage.set(meta).catch(function () { /* meta only */ });
    }

    /*
     * Save the Blueprint. Resolves { stored, bytes, error } where
     * stored is 'indexeddb', 'chrome-storage' (fallback) or 'none'.
     * 'none' is reported, never hidden: the caller keeps the
     * Blueprint in memory and tells the user to download it.
     */
    function saveBlueprint(blueprint) {
      var bytes = estimateBytes(blueprint);
      /* Phase 4 B4: a Blueprint whose translation records carry
       * unfiltered unsafe CSS is not stored; the prior capture
       * stays untouched and the refusal is reported, not hidden. */
      var translationErrors = cssTranslationsErrors(blueprint)
        .concat(assetErrors(blueprint))
        .concat(exportsErrors(blueprint));
      if (translationErrors.length) {
        return Promise.resolve({ stored: 'none', bytes: bytes,
          error: 'Blueprint rejected and not stored: ' +
            translationErrors.join('; ') });
      }
      return idbRequest('blueprints', 'readwrite', function (store) {
        return store.put({
          key: 'last',
          capture_id: blueprint.capture_id || null,
          saved_at: new Date().toISOString(),
          blueprint: blueprint
        });
      }).then(function () {
        var cleanup = chromeStorage
          ? chromeStorage.remove([LAST_CAPTURE_KEY])
              .catch(function () { /* legacy copy may not exist */ })
          : Promise.resolve();
        return cleanup
          .then(function () {
            return pruneScreenshotsExcept(blueprint.capture_id);
          })
          .then(function () { return writeMeta(blueprint, 'indexeddb'); })
          .then(function () {
            return { stored: 'indexeddb', bytes: bytes, error: null };
          });
      }).catch(function (idbError) {
        if (!chromeStorage || bytes > FALLBACK_MAX_BYTES) {
          return {
            stored: 'none',
            bytes: bytes,
            error: 'IndexedDB storage failed (' +
              (idbError && idbError.message ? idbError.message : idbError) +
              ')' + (bytes > FALLBACK_MAX_BYTES
                ? ' and the Blueprint (' + bytes + ' bytes) is too large ' +
                  'for the chrome.storage.local fallback.'
                : '.')
          };
        }
        var data = {};
        data[LAST_CAPTURE_KEY] = blueprint;
        return chromeStorage.set(data).then(function () {
          return writeMeta(blueprint, 'chrome-storage');
        }).then(function () {
          return {
            stored: 'chrome-storage',
            bytes: bytes,
            error: 'IndexedDB unavailable; stored in ' +
              'chrome.storage.local fallback.'
          };
        }).catch(function (storageError) {
          return {
            stored: 'none',
            bytes: bytes,
            error: 'Storing the Blueprint failed: ' +
              (storageError && storageError.message
                ? storageError.message : storageError)
          };
        });
      });
    }

    /* Load the last Blueprint: IndexedDB first, legacy
     * chrome.storage.local copy as fallback (pre-Group-P captures). */
    function loadBlueprint() {
      return idbRequest('blueprints', 'readonly', function (store) {
        return store.get('last');
      }).then(function (record) {
        if (record && record.blueprint) {
          return { blueprint: record.blueprint, stored_in: 'indexeddb' };
        }
        throw new Error('No Blueprint in IndexedDB.');
      }).catch(function () {
        if (!chromeStorage) return { blueprint: null, stored_in: null };
        return chromeStorage.get([LAST_CAPTURE_KEY]).then(function (data) {
          var blueprint = data[LAST_CAPTURE_KEY] || null;
          return {
            blueprint: blueprint,
            stored_in: blueprint ? 'chrome-storage' : null
          };
        }).catch(function () {
          return { blueprint: null, stored_in: null };
        });
      });
    }

    /*
     * Clear-capture control (D8/Q5): deletes the stored Blueprint,
     * every screenshot byte record, the manual compare marks and the
     * meta/error records. Settings and the high-fidelity toggle are
     * user preferences, not capture data, and are kept. Resolves a
     * per-part report so partial failure is visible, not silent.
     */
    function clearCapture() {
      var report = {
        blueprint_cleared: false,
        screenshots_cleared: 0,
        compare_marks_cleared: false,
        meta_cleared: false,
        target_profile_cleared: false,
        errors: []
      };
      var idbPart = listScreenshots().then(function (records) {
        report.screenshots_cleared = records.length;
        return idbRequest('screenshots', 'readwrite', function (store) {
          return store.clear();
        });
      }).then(function () {
        return idbRequest('blueprints', 'readwrite', function (store) {
          return store.clear();
        });
      }).then(function () {
        report.blueprint_cleared = true;
      }).catch(function (err) {
        report.errors.push('IndexedDB clear failed: ' +
          (err && err.message ? err.message : err));
      });
      var chromePart = chromeStorage
        ? chromeStorage.remove([LAST_CAPTURE_KEY, LAST_CAPTURE_META_KEY,
            LAST_ERROR_KEY, TARGET_PROFILE_KEY].concat(COMPARE_KEYS))
          .then(function () {
            report.compare_marks_cleared = true;
            report.meta_cleared = true;
            report.target_profile_cleared = true;
            report.blueprint_cleared = true;
          }).catch(function (err) {
            report.errors.push('chrome.storage clear failed: ' +
              (err && err.message ? err.message : err));
          })
        : Promise.resolve();
      return Promise.all([idbPart, chromePart]).then(function () {
        return report;
      });
    }

    return {
      saveBlueprint: saveBlueprint,
      loadBlueprint: loadBlueprint,
      putScreenshot: putScreenshot,
      getScreenshot: getScreenshot,
      listScreenshots: listScreenshots,
      deleteScreenshot: deleteScreenshot,
      pruneScreenshotsExcept: pruneScreenshotsExcept,
      clearCapture: clearCapture
    };
  }

  var PixelForgeCaptureStore = {
    createStore: createStore,
    cssTranslationsErrors: cssTranslationsErrors,
    assetErrors: assetErrors,
    exportsErrors: exportsErrors,
    estimateBytes: estimateBytes,
    dataUrlBytes: dataUrlBytes,
    DB_NAME: DB_NAME,
    LAST_CAPTURE_KEY: LAST_CAPTURE_KEY,
    LAST_CAPTURE_META_KEY: LAST_CAPTURE_META_KEY,
    LAST_ERROR_KEY: LAST_ERROR_KEY,
    COMPARE_KEYS: COMPARE_KEYS.slice(),
    FALLBACK_MAX_BYTES: FALLBACK_MAX_BYTES,
    /* Shared default instance for popup/service-worker use. */
    store: null,
    defaultStore: function () {
      if (!PixelForgeCaptureStore.store) {
        PixelForgeCaptureStore.store = createStore();
      }
      return PixelForgeCaptureStore.store;
    }
  };

  if (root) root.PixelForgeCaptureStore = PixelForgeCaptureStore;
  if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = PixelForgeCaptureStore;
  }
})(typeof self !== 'undefined' ? self
  : typeof window !== 'undefined' ? window : null);

/*
 * PixelForge popup (Phase 0).
 *
 * Wires the pill bar in popup.html:
 *   btn-scan     -> lightweight summary of the active page
 *   btn-capture  -> full Blueprint capture (content/capture.js, mode "capture")
 *   btn-section  -> arms the click-to-pick overlay; the result is stored by the
 *                   service worker in chrome.storage.local and picked up here
 *                   the next time the popup opens (the popup closes as soon as
 *                   the user clicks on the page).
 *   btn-download -> saves the current Blueprint as a JSON file
 *   btn-send     -> POST {wpUrl}/wp-json/pixelforge/v1/blueprint with the
 *                   X-PixelForge-Token header
 *   btn-mark-source / btn-mark-clone -> store a downscaled screenshot of the
 *                   visible tab as the source / clone side of a comparison
 *   btn-compare  -> simple Phase 0 pixel compare of the two stored
 *                   screenshots (logic in compare.js, PixelForgeCompare)
 * Settings (wp-url, wp-token) persist in chrome.storage.local.
 */
'use strict';

var STORAGE_KEYS = {
  wpUrl: 'pf_wp_url',
  wpToken: 'pf_wp_token',
  lastCapture: 'pf_last_capture',
  shotSource: 'pf_shot_source',
  shotClone: 'pf_shot_clone'
};

var els = {};
var lastBlueprint = null;
var shotSource = null;
var shotClone = null;
var busy = false;

document.addEventListener('DOMContentLoaded', init);

function init() {
  ['btn-scan', 'btn-capture', 'btn-section', 'btn-download', 'btn-send',
   'btn-mark-source', 'btn-mark-clone', 'btn-compare', 'compare-info',
   'compare-result', 'wp-url', 'wp-token', 'status', 'summary'].forEach(function (id) {
    els[id] = document.getElementById(id);
  });

  els['btn-scan'].addEventListener('click', onScan);
  els['btn-capture'].addEventListener('click', onCapture);
  els['btn-section'].addEventListener('click', onSection);
  els['btn-download'].addEventListener('click', onDownload);
  els['btn-send'].addEventListener('click', onSend);
  els['btn-mark-source'].addEventListener('click', function () { onMarkShot('source'); });
  els['btn-mark-clone'].addEventListener('click', function () { onMarkShot('clone'); });
  els['btn-compare'].addEventListener('click', onCompare);
  els['wp-url'].addEventListener('input', saveSettings);
  els['wp-token'].addEventListener('input', saveSettings);

  chrome.storage.local.get(
    [STORAGE_KEYS.wpUrl, STORAGE_KEYS.wpToken, STORAGE_KEYS.lastCapture,
     STORAGE_KEYS.shotSource, STORAGE_KEYS.shotClone],
    function (data) {
      if (data[STORAGE_KEYS.wpUrl]) els['wp-url'].value = data[STORAGE_KEYS.wpUrl];
      if (data[STORAGE_KEYS.wpToken]) els['wp-token'].value = data[STORAGE_KEYS.wpToken];
      shotSource = data[STORAGE_KEYS.shotSource] || null;
      shotClone = data[STORAGE_KEYS.shotClone] || null;
      refreshCompareInfo();
      if (data[STORAGE_KEYS.lastCapture]) {
        setBlueprint(data[STORAGE_KEYS.lastCapture]);
        setStatus('Loaded the last captured Blueprint. You can download it or send it to WordPress.', 'ok');
        if (chrome.action && chrome.action.setBadgeText) {
          chrome.action.setBadgeText({ text: '' });
        }
      }
    }
  );

  // A section picked while the popup was closed lands in storage; if the
  // popup happens to still be open, refresh live as well.
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === 'local' && changes[STORAGE_KEYS.lastCapture] &&
        changes[STORAGE_KEYS.lastCapture].newValue) {
      setBlueprint(changes[STORAGE_KEYS.lastCapture].newValue);
      setStatus('Section captured. You can download the Blueprint or send it to WordPress.', 'ok');
    }
  });
}

/* ------------------------------------------------------------------ */
/* Status and summary                                                  */
/* ------------------------------------------------------------------ */
function setStatus(message, kind) {
  els.status.textContent = message;
  els.status.className = 'status' + (kind ? ' ' + kind : '');
}

function showSummary(lines) {
  if (!lines || !lines.length) {
    els.summary.hidden = true;
    els.summary.textContent = '';
    return;
  }
  els.summary.textContent = lines.join('\n');
  els.summary.hidden = false;
}

function setBusy(value) {
  busy = value;
  ['btn-scan', 'btn-capture', 'btn-section', 'btn-mark-source',
   'btn-mark-clone', 'btn-compare'].forEach(function (id) {
    els[id].disabled = value;
  });
  updateActionButtons();
}

function updateActionButtons() {
  var has = !!lastBlueprint;
  els['btn-download'].disabled = busy || !has;
  els['btn-send'].disabled = busy || !has;
}

function setBlueprint(blueprint) {
  lastBlueprint = blueprint;
  updateActionButtons();
  if (!blueprint) {
    showSummary(null);
    return;
  }
  var sections = (blueprint.pages && blueprint.pages[0] && blueprint.pages[0].sections) || [];
  var components = sections.reduce(function (sum, s) {
    return sum + (s.component_count || 0);
  }, 0);
  showSummary([
    'Blueprint ready',
    'Page: ' + (blueprint.source ? blueprint.source.title || blueprint.source.url : ''),
    'Sections: ' + sections.length,
    'Components: ' + components,
    'Assets: ' + (blueprint.assets ? blueprint.assets.length : 0)
  ]);
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */
function saveSettings() {
  var data = {};
  data[STORAGE_KEYS.wpUrl] = els['wp-url'].value.trim();
  data[STORAGE_KEYS.wpToken] = els['wp-token'].value.trim();
  chrome.storage.local.set(data);
}

function wpBaseUrl() {
  return els['wp-url'].value.trim().replace(/\/+$/, '');
}

/* ------------------------------------------------------------------ */
/* Tab helpers                                                         */
/* ------------------------------------------------------------------ */
function getActiveTab() {
  return new Promise(function (resolve, reject) {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (!tabs || !tabs.length) {
        reject(new Error('No active tab found.'));
      } else {
        resolve(tabs[0]);
      }
    });
  });
}

function assertCapturable(tab) {
  if (!tab.url || !/^https?:\/\//i.test(tab.url)) {
    throw new Error('This page cannot be captured. Open a normal http or https website first.');
  }
}

async function injectCapture(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId: tabId },
    files: ['content/capture.js']
  });
}

async function runInPage(tabId, mode) {
  var results = await chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: function (m) { return window.__pixelForgeCapture.run(m); },
    args: [mode]
  });
  if (!results || !results.length) {
    throw new Error('No result came back from the page.');
  }
  return results[0].result;
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */
async function onScan() {
  if (busy) return;
  setBusy(true);
  setStatus('Scanning the page...');
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    var scan = await runInPage(tab.id, 'scan');
    var c = scan.counts || {};
    showSummary([
      'Scan: ' + (scan.title || scan.url),
      'Sections detected: ' + scan.sections_detected,
      'Headings: ' + (c.headings || 0) + '  Images: ' + (c.images || 0) +
        '  Videos: ' + (c.videos || 0),
      'Forms: ' + (c.forms || 0) + '  Links: ' + (c.links || 0) +
        '  Buttons: ' + (c.buttons || 0),
      'Viewport: ' + scan.viewport.width + ' x ' + scan.viewport.height
    ]);
    setStatus('Scan complete. Use Capture Page for the full Blueprint.', 'ok');
  } catch (err) {
    setStatus('Scan failed: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

async function onCapture() {
  if (busy) return;
  setBusy(true);
  setStatus('Capturing the page. PixelForge scrolls through it first to load lazy content...');
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    var blueprint = await runInPage(tab.id, 'capture');
    if (!blueprint || blueprint.schema_version !== '1.0') {
      throw new Error('The page returned an invalid Blueprint.');
    }
    var data = {};
    data[STORAGE_KEYS.lastCapture] = blueprint;
    chrome.storage.local.set(data);
    setBlueprint(blueprint);
    setStatus('Capture complete. Download the Blueprint or send it to WordPress.', 'ok');
  } catch (err) {
    setStatus('Capture failed: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

async function onSection() {
  if (busy) return;
  setBusy(true);
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    await injectCapture(tab.id);
    await runInPage(tab.id, 'pick');
    setStatus('Click the element on the page you want to capture. Then reopen PixelForge: ' +
      'the Blueprint will be waiting here.', 'ok');
  } catch (err) {
    setStatus('Could not start section capture: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

function onDownload() {
  if (!lastBlueprint) return;
  var blob = new Blob([JSON.stringify(lastBlueprint, null, 2)], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'pixelforge-blueprint-' + (lastBlueprint.capture_id || 'capture') + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  setStatus('Blueprint downloaded.', 'ok');
}

async function onSend() {
  if (!lastBlueprint || busy) return;
  var base = wpBaseUrl();
  var token = els['wp-token'].value.trim();
  if (!base) {
    setStatus('Add your WordPress URL in the settings first.', 'error');
    return;
  }
  if (!token) {
    setStatus('Add the pairing token from the PixelForge plugin first.', 'error');
    return;
  }
  setBusy(true);
  setStatus('Sending the Blueprint to WordPress...');
  try {
    var response = await fetch(base + '/wp-json/pixelforge/v1/blueprint', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PixelForge-Token': token
      },
      body: JSON.stringify(lastBlueprint)
    });
    var payload = null;
    try { payload = await response.json(); } catch (e) { /* non-JSON response */ }
    if (!response.ok) {
      var detail = (payload && (payload.message || payload.code)) || ('HTTP ' + response.status);
      throw new Error(detail);
    }
    var idNote = payload && (payload.id || payload.blueprint_id)
      ? ' Stored as Blueprint #' + (payload.id || payload.blueprint_id) + '.'
      : '';
    setStatus('Blueprint sent to WordPress.' + idNote, 'ok');
  } catch (err) {
    setStatus('Send failed: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

/* ------------------------------------------------------------------ */
/* Screenshot compare (Phase 0, simple)                                */
/*                                                                     */
/* The user marks the visible tab once on the original page (Source)   */
/* and once on the rebuilt page (Clone), in the same tab or a new one. */
/* Screenshots are downscaled to max 800 px wide before storage. The   */
/* pixel comparison itself lives in compare.js.                        */
/* ------------------------------------------------------------------ */
function formatShotTime(iso) {
  if (!iso) return '';
  var d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString();
}

function describeShot(label, shot) {
  if (!shot) return label + ': not marked yet';
  return label + ': ' + (shot.url || '') + '\n  ' + formatShotTime(shot.capturedAt) +
    ' (' + shot.width + ' x ' + shot.height + ')';
}

function refreshCompareInfo() {
  els['compare-info'].textContent =
    describeShot('Source', shotSource) + '\n' + describeShot('Clone', shotClone);
}

function showCompareResult(lines) {
  if (!lines || !lines.length) {
    els['compare-result'].hidden = true;
    els['compare-result'].textContent = '';
    return;
  }
  els['compare-result'].textContent = lines.join('\n');
  els['compare-result'].hidden = false;
}

function captureVisibleTab(windowId) {
  return new Promise(function (resolve, reject) {
    chrome.tabs.captureVisibleTab(windowId, { format: 'png' }, function (dataUrl) {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (!dataUrl) {
        reject(new Error('Chrome returned no screenshot.'));
      } else {
        resolve(dataUrl);
      }
    });
  });
}

async function onMarkShot(kind) {
  if (busy) return;
  var label = kind === 'source' ? 'Source' : 'Clone';
  setBusy(true);
  setStatus('Taking the ' + label + ' screenshot...');
  try {
    var tab = await getActiveTab();
    assertCapturable(tab);
    var raw = await captureVisibleTab(tab.windowId);
    var shot = await PixelForgeCompare.downscaleScreenshot(raw);
    var record = {
      dataUrl: shot.dataUrl,
      url: tab.url,
      title: tab.title || '',
      capturedAt: new Date().toISOString(),
      width: shot.width,
      height: shot.height
    };
    var data = {};
    data[kind === 'source' ? STORAGE_KEYS.shotSource : STORAGE_KEYS.shotClone] = record;
    await new Promise(function (resolve, reject) {
      chrome.storage.local.set(data, function () {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve();
        }
      });
    });
    if (kind === 'source') { shotSource = record; } else { shotClone = record; }
    refreshCompareInfo();
    showCompareResult(null);
    setStatus(label + ' screenshot marked for ' + tab.url + '.', 'ok');
  } catch (err) {
    setStatus('Could not mark the ' + label + ' screenshot: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

async function onCompare() {
  if (busy) return;
  if (!shotSource && !shotClone) {
    showCompareResult([
      'Nothing to compare yet.',
      'Open the original page and click Mark as Source, then open the rebuilt page and click Mark as Clone.'
    ]);
    return;
  }
  if (!shotSource) {
    showCompareResult([
      'The Source screenshot is missing.',
      'Open the original page and click Mark as Source first.'
    ]);
    return;
  }
  if (!shotClone) {
    showCompareResult([
      'The Clone screenshot is missing.',
      'Open the rebuilt page and click Mark as Clone first.'
    ]);
    return;
  }
  setBusy(true);
  setStatus('Comparing the screenshots...');
  try {
    var result = await PixelForgeCompare.compareScreenshots(shotSource, shotClone);
    showCompareResult([
      'Mismatch: ' + result.mismatchPercent.toFixed(2) + '% of pixels',
      'Verdict: ' + result.verdict,
      'Compared area: ' + result.width + ' x ' + result.height + ' (top aligned)',
      'Source: ' + (shotSource.url || '') + ' - ' + formatShotTime(shotSource.capturedAt),
      'Clone: ' + (shotClone.url || '') + ' - ' + formatShotTime(shotClone.capturedAt)
    ]);
    setStatus('Compare complete. This is a Phase 0 viewport check only, not a full page QA.', 'ok');
  } catch (err) {
    showCompareResult(null);
    setStatus('Compare failed: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

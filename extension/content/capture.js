/*
 * PixelForge content capture engine (Phase 0).
 *
 * Injected into the active tab by popup.js via chrome.scripting.executeScript.
 * Exposes window.__pixelForgeCapture with:
 *   run('scan')     -> lightweight page summary (no styles, no auto-scroll)
 *   run('capture')  -> full Design Blueprint (schema_version "1.0", additive
 *                      Phase 1 fields: capture_environment, evidence labels,
 *                      confidence summary, Not Detected records; see
 *                      schemas/blueprint.schema.json and schemas/README.md)
 *   run('header') / run('footer')
 *                   -> Scan Header / Scan Footer (Group D5): auto-detected
 *                      candidate, or an honest Not Detected record.
 *   run('pick-header') / run('pick-footer')
 *                   -> user-picked header/footer (override route).
 *   run('controls') -> pre-capture controls summary (Group D1).
 *   run('screenshot-normalize'|'screenshot-scroll'|'screenshot-state'|
 *       'screenshot-hide-ui'|'screenshot-restore-ui')
 *                   -> page-side hands for the Group P screenshot
 *                      engine (normalization record, scroll-crop).
 *   run('cancel') / cancel()
 *                   -> cancel the running capture (Group D3); the result is
 *                      stored explicitly partial/cancelled, never complete.
 * Progress (Group D2) is reported as { type: 'PF_CAPTURE_PROGRESS', phase,
 * ...counts } runtime messages and, when run() is called in-page with an
 * options object, through opts.onProgress. Phases: scroll, walk, assemble,
 * screenshot, debugger-responsive, debugger-hifi, complete, cancelled.
 *   armPicker()     -> click-to-pick overlay; the picked subtree is sent to the
 *                      service worker as a Blueprint via chrome.runtime.sendMessage
 *                      and stored in chrome.storage.local (the popup closes when
 *                      the user clicks the page, so the result cannot be returned
 *                      to the popup directly).
 *
 * Privacy rules (spec Sections 3.3 and 14): input values, password values,
 * cookies, tokens and any user-typed data are NEVER read. Form fields record
 * only type, name, label text and placeholder.
 */
(function () {
  'use strict';

  if (typeof window !== 'undefined' && window.__pixelForgeCapture) {
    return; // Already injected in this page.
  }

  var SCHEMA_VERSION = '1.0';
  /* Keep in sync with manifest.json version_name; read from the manifest
   * at capture time when chrome.runtime is available (see
   * captureEnvironment). Version bumps every update (owner order 2026-12-12). */
  var EXTENSION_VERSION = '0.0.50';
  var EVIDENCE_LABELS = ['Source', 'Measured', 'Inferred', 'Not Detected'];
  var CONFIDENCE_LEVELS = ['High', 'Medium', 'Low', 'Not Detected'];
  /* Full reason lives once in the aggregate authored-css Not Detected
   * record; the per-component entry carries the short form so the
   * reason text is not repeated on every component (size, C1). */
  var AUTHORED_NOT_DETECTED_REASON =
    'Matched authored CSS rules are only captured by the optional ' +
    'high-fidelity pass, which had not run when this base capture was ' +
    'taken. Inline style attributes are captured separately in the ' +
    'base capture (component.inline_style, Source) where present.';
  var AUTHORED_NOT_DETECTED_SHORT =
    'Matched authored CSS rules not captured; high-fidelity pass had not run.';

  var MAX_ELEMENTS = 5000;
  var MAX_DEPTH = 14;
  var MAX_TEXT = 500;
  /* Inline SVG markup is recorded only at or below this size and
   * only when script/handler-free (N4); larger or unsafe markup
   * becomes an asset reference, never Blueprint bloat. */
  var MAX_SVG_MARKUP = 2000;
  /* Phase 5 C5: asset discovery cap. Beyond it, sightings are
   * truncated and counted in capture_record.asset_discovery,
   * never silently dropped. Mirrors asset-library.js MAX_ASSETS. */
  var MAX_ASSETS = 500;
  var MAX_HIDDEN_ASSET_SCAN = 50;
  var SCROLL_MAX_STEPS = 40;
  var SCROLL_MAX_MS = 30000;
  var SCROLL_DWELL_MS = 350;

  /* Computed property list (Group F, v4 section 5.2). Value
   * normalization rule (F6, documented in schemas/README.md): values are
   * stored exactly as the browser reports them (trimmed only), INCLUDING
   * 'none', 'auto', 'normal', transparent / rgba(0, 0, 0, 0) and zero
   * values. A property absent from `styles` therefore means the browser
   * returned no value for it: Not Detected, never an implied zero/none.
   * Margin/padding/border-radius shorthands are kept as a convenience
   * copy only; the per-side / per-corner longhands are authoritative
   * (F2, asymmetric values are never collapsed). */
  var STYLE_PROPS = [
    'display', 'position', 'width', 'height',
    'min-width', 'max-width', 'min-height', 'max-height',
    'top', 'right', 'bottom', 'left', 'float', 'clear',
    'margin', 'padding', 'gap', 'row-gap', 'column-gap',
    'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis',
    'order', 'justify-content', 'align-items', 'align-self',
    'justify-self', 'justify-items', 'align-content',
    'grid-template-columns', 'grid-template-rows', 'grid-template-areas',
    'grid-auto-flow', 'grid-auto-columns', 'grid-auto-rows',
    'flex', 'inset', 'transform-origin',
    'background-color', 'background-image', 'background-size',
    'background-position', 'background-repeat', 'background-attachment',
    'background-blend-mode', 'background-clip', 'background-origin',
    'color', 'opacity',
    'font-family', 'font-size', 'font-weight', 'font-style',
    'line-height', 'letter-spacing', 'word-spacing',
    'text-transform', 'text-decoration-line', 'text-align', 'text-indent',
    'text-shadow', 'white-space', 'vertical-align',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
    'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
    'border-radius',
    'border-top-left-radius', 'border-top-right-radius',
    'border-bottom-right-radius', 'border-bottom-left-radius',
    'box-shadow', 'box-sizing',
    'object-fit', 'object-position', 'aspect-ratio',
    '-webkit-line-clamp', 'line-clamp', 'text-overflow',
    'z-index', 'overflow', 'overflow-x', 'overflow-y', 'visibility',
    'scroll-snap-type', 'scroll-snap-align', 'scroll-behavior',
    'touch-action', 'overscroll-behavior-x',
    'transform', 'filter', 'backdrop-filter', 'clip-path', 'mask-image',
    'mix-blend-mode', 'outline-width', 'outline-style',
    'outline-color', 'outline-offset', 'border-image-source',
    'border-image-slice', 'font-feature-settings', 'text-wrap',
    'cursor',
    /* PF7-050: icon paint. Without fill/stroke the prompt
     * could state icon size but not its colour treatment,
     * so rebuilt icons lost fill/stroke/shape. Background
     * and per-corner radius were already captured above. */
    'fill', 'stroke', 'stroke-width', 'stroke-linecap',
    'stroke-linejoin', 'fill-opacity', 'stroke-opacity',
    'transition-property', 'transition-duration',
    'transition-timing-function', 'transition-delay',
    'animation-name', 'animation-duration', 'animation-timing-function',
    'animation-delay', 'animation-iteration-count'
  ];

  var SKIP_TAGS = {
    SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, LINK: 1, META: 1,
    TITLE: 1, HEAD: 1, BR: 1, WBR: 1, SOURCE: 1, TRACK: 1, PARAM: 1
  };

  /* Pre-capture controls summary (D1): exactly what capture inspects,
   * and what it never touches. Shown in popup and pill before starting. */
  var DATA_CATEGORIES = [
    'Page structure: sections, components, hierarchy and selector paths',
    'Visible text, headings, links and accessible names',
    'Computed styles and rendered geometry at the current viewport',
    'Images, video, iframe, icon, font-file and metadata asset sources with size candidates (discovery only; no asset file is downloaded)',
    'Allowlisted design attributes (id, role, link target/rel, animation data-*)',
    'Inline style attributes, design properties only (Group G2)',
    'Box model, parent/child geometry and layout reasoning (Groups H/I)',
    'Section/component records, pseudo-elements, design tokens, backgrounds and font inventory (Groups J/K/L)',
    'Header/footer detection and structure, open shadow-root content, iframe/canvas/SVG/video presence, overlay and interaction/motion inventory (Groups M/N/O); iframe interiors are record-only and menus are never opened automatically',
    'Form structure only: labels, placeholders, field types and required flags',
    'Hidden elements inventory (tag, selector and reason only, no hidden text)',
    'Screenshots: viewport, header/section/footer crops and, with high-fidelity on, a full-page CDP shot; image bytes stay in this extension IndexedDB on this device (Group P)'
  ];
  var NEVER_COLLECTED = [
    'Input values, passwords, cookies, session ids or auth tokens',
    'Hidden form values or payment details',
    'Token-bearing URL parameters (stripped from every recorded URL)',
    'Anything behind a login the user has not already opened'
  ];

  /* Allowlisted design-relevant data-* attributes (E2). Nothing else is
   * recorded: no data-token / data-config style attributes that can carry
   * secrets, and suspicious-looking values are dropped even here. */
  var DATA_ATTR_ALLOWLIST = [
    'data-aos', 'data-aos-duration', 'data-aos-delay', 'data-aos-easing',
    'data-animation', 'data-animate', 'data-wow-duration', 'data-wow-delay',
    'data-parallax', 'data-speed', 'data-scroll', 'data-reveal',
    'data-hover', 'data-icon', 'data-color', 'data-theme', 'data-layout',
    'data-columns', 'data-align', 'data-bg', 'data-background',
    'data-src', 'data-lazy-src', 'data-srcset', 'data-sizes',
    'data-autoplay', 'data-interval', 'data-autoplay-delay',
    'data-autoplay-timeout', 'data-loop', 'data-draggable'
  ];
  var MAX_HIDDEN_INVENTORY = 200;

  /* ------------------------------------------------------------------ */
  /* Privacy URL policy (Group Q3, owner decision D5)                    */
  /*                                                                     */
  /* Token-bearing query/fragment parameters and URL userinfo are        */
  /* stripped from every recorded URL; ordinary parameters are kept.     */
  /* Identical copy of extension/privacy.js (page context has no shared  */
  /* module); a Node test checks both copies against the same table.     */
  /* Visible email/phone text is kept as design content (Q4/D5).         */
  /* ------------------------------------------------------------------ */
  /* Parameter names that can carry credentials. Matched on the
   * normalized name (lowercase, - and _ removed) so access_token,
   * access-token and accessToken all match. */
  var TOKEN_PARAM_EXACT = {
    token: 1, accesstoken: 1, refreshtoken: 1, idtoken: 1,
    authtoken: 1, session: 1, sessionid: 1, sid: 1, auth: 1,
    authorization: 1, secret: 1, clientsecret: 1, password: 1,
    passwd: 1, pwd: 1, apikey: 1, accesskey: 1, accesskeyid: 1,
    privatekey: 1, signature: 1, sig: 1, credential: 1,
    credentials: 1, jwt: 1, csrf: 1, xsrf: 1, csrftoken: 1,
    xsrftoken: 1, nonce: 1, otp: 1, keypairid: 1, policy: 1,
    hdnea: 1, hdnts: 1, awsaccesskeyid: 1, googaccessid: 1
  };
  /* Substrings that mark a parameter as credential-bearing wherever
   * they appear in the name (x-amz-signature, __session_token, ...).
   * 'auth' is deliberately not a substring: it would strip 'author'. */
  var TOKEN_PARAM_SUBSTRINGS = ['token', 'secret', 'password',
    'session', 'signature', 'credential', 'apikey'];
  /* Ordinary design/marketing parameters whose values may be long
   * without being credentials; exempt from the opaque-value rule. */
  var SAFE_LONG_VALUE_PARAMS = {
    family: 1, width: 1, height: 1, quality: 1, format: 1, fit: 1,
    crop: 1, auto: 1, version: 1, ver: 1, v: 1, lang: 1, locale: 1,
    page: 1, sort: 1, order: 1, view: 1, display: 1, rel: 1,
    controls: 1, text: 1, subset: 1
  };

  function normalizeParamName(name) {
    return String(name || '').toLowerCase().replace(/[-_]/g, '');
  }

  function isTokenParamName(name, value) {
    var normalized = normalizeParamName(name);
    if (!normalized) return false;
    if (TOKEN_PARAM_EXACT[normalized]) return true;
    if (normalized.indexOf('xamz') === 0 ||
        normalized.indexOf('xgoog') === 0) return true;
    for (var i = 0; i < TOKEN_PARAM_SUBSTRINGS.length; i++) {
      if (normalized.indexOf(TOKEN_PARAM_SUBSTRINGS[i]) !== -1) return true;
    }
    var text = value === undefined || value === null ? '' : String(value);
    /* OAuth authorization codes and API keys under generic names. */
    if (normalized === 'code' && text.length >= 8) return true;
    if (normalized === 'key' && text.length >= 16) return true;
    /* Signed-URL expiry companions: expires/exp with a unix-time or
     * long numeric value only travel with a signature. */
    if ((normalized === 'expires' || normalized === 'exp') &&
        /^\d{9,}$/.test(text)) return true;
    /* Long opaque values under unknown names look like credentials,
     * not design parameters (utm_* and the safe list are exempt). */
    if (text.length >= 48 &&
        /^[A-Za-z0-9._~+/=-]+$/.test(text) &&
        normalized.indexOf('utm') !== 0 &&
        !SAFE_LONG_VALUE_PARAMS[normalized]) return true;
    return false;
  }

  function stripTokenParams(params, stripped) {
    var names = [];
    params.forEach(function (value, name) {
      if (names.indexOf(name) === -1) names.push(name);
    });
    names.forEach(function (name) {
      var values = params.getAll(name);
      var tokenBearing = values.some(function (value) {
        return isTokenParamName(name, value);
      });
      if (tokenBearing) {
        params.delete(name);
        if (stripped.indexOf(name) === -1) stripped.push(name);
      }
    });
  }

  /*
   * Sanitize one recorded URL. Returns { url, stripped } where
   * stripped lists the parameter names removed (names only, never
   * values), plus markers 'userinfo', 'data-uri-payload' or
   * 'unsafe-scheme' when those applied.
   */
  function sanitizeRecordedUrlDetailed(rawUrl) {
    var stripped = [];
    if (rawUrl === null || rawUrl === undefined) {
      return { url: '', stripped: stripped };
    }
    var text = String(rawUrl).trim();
    if (!text) return { url: '', stripped: stripped };
    if (/^(javascript|vbscript):/i.test(text)) {
      return { url: '', stripped: ['unsafe-scheme'] };
    }
    if (/^data:/i.test(text)) {
      var mediaType = text.slice(5).split(/[;,]/)[0].trim();
      return {
        url: 'data:' + (mediaType || 'application/octet-stream'),
        stripped: ['data-uri-payload']
      };
    }
    if (/^blob:/i.test(text)) {
      return { url: 'blob:', stripped: ['blob-url-payload'] };
    }
    if (/^file:/i.test(text)) {
      return { url: 'file:', stripped: ['file-url-path'] };
    }
    /* Visible contact links are design content under D5. */
    if (/^(mailto|tel|sms):/i.test(text)) {
      return { url: text, stripped: stripped };
    }
    var hadScheme = /^[a-z][a-z0-9+.-]*:/i.test(text);
    var protocolRelative = text.indexOf('//') === 0;
    var parsed;
    try {
      parsed = new URL(text, 'http://pixelforge.invalid/');
    } catch (e) {
      /* Unparseable: keep only the part before any query/fragment so
       * a malformed token-bearing string cannot slip through whole. */
      var cut = text.split(/[?#]/)[0];
      return {
        url: cut,
        stripped: cut === text ? stripped : ['unparseable-query']
      };
    }
    if (parsed.username || parsed.password) {
      parsed.username = '';
      parsed.password = '';
      stripped.push('userinfo');
    }
    stripTokenParams(parsed.searchParams, stripped);
    /* OAuth implicit-flow tokens ride in the fragment. A plain anchor
     * fragment has no '=' and is kept untouched. */
    if (parsed.hash && parsed.hash.indexOf('=') !== -1) {
      var fragmentParams = new URLSearchParams(parsed.hash.slice(1));
      var before = stripped.length;
      stripTokenParams(fragmentParams, stripped);
      if (stripped.length > before) {
        var rest = fragmentParams.toString();
        parsed.hash = rest ? '#' + rest : '';
      }
    }
    var out;
    if (hadScheme || protocolRelative) {
      out = parsed.href;
      if (protocolRelative) out = out.replace(/^http:/i, '');
    } else if (text.charAt(0) === '#') {
      out = parsed.hash;
    } else if (text.charAt(0) === '?') {
      out = parsed.search + parsed.hash;
    } else {
      out = parsed.pathname + parsed.search + parsed.hash;
    }
    return { url: out, stripped: stripped };
  }

  function sanitizeRecordedUrl(rawUrl) {
    return sanitizeRecordedUrlDetailed(rawUrl).url;
  }

  /* Sanitize every url(...) inside a CSS value (computed background,
   * mask, authored declarations). Returns { value, stripped }. */
  function sanitizeCssUrlsDetailed(value) {
    var stripped = [];
    if (!value) return { value: value || '', stripped: stripped };
    var out = String(value).replace(
      /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)/gi,
      function (match, doubleQuoted, singleQuoted, bare) {
        var inner = (doubleQuoted !== undefined ? doubleQuoted
          : singleQuoted !== undefined ? singleQuoted
          : String(bare || '').trim());
        var result = sanitizeRecordedUrlDetailed(inner);
        result.stripped.forEach(function (name) {
          if (stripped.indexOf(name) === -1) stripped.push(name);
        });
        return 'url("' + result.url + '")';
      });
    return { value: out, stripped: stripped };
  }

  function sanitizeCssUrls(value) {
    return sanitizeCssUrlsDetailed(value).value;
  }

  /* Sanitize absolute http(s) URLs embedded in visible text. The
   * surrounding text (including email/phone, D5) is untouched. */
  function sanitizeUrlsInTextDetailed(text) {
    var stripped = [];
    if (!text) return { value: text || '', stripped: stripped };
    var out = String(text).replace(
      /https?:\/\/[^\s"'<>\\)]+/gi,
      function (match) {
        var trailing = '';
        var core = match;
        while (/[.,;:!?]$/.test(core)) {
          trailing = core.slice(-1) + trailing;
          core = core.slice(0, -1);
        }
        var result = sanitizeRecordedUrlDetailed(core);
        result.stripped.forEach(function (name) {
          if (stripped.indexOf(name) === -1) stripped.push(name);
        });
        return result.url + trailing;
      });
    var css = sanitizeCssUrlsDetailed(out);
    css.stripped.forEach(function (name) {
      if (stripped.indexOf(name) === -1) stripped.push(name);
    });
    return { value: css.value, stripped: stripped };
  }

  var privacyCounters = null;
  function resetPrivacyCounters() {
    privacyCounters = {
      url_params_stripped_count: 0,
      url_param_names_stripped: [],
      data_uris_redacted_count: 0,
      unsafe_urls_dropped_count: 0
    };
    return privacyCounters;
  }
  resetPrivacyCounters();
  function noteStripped(stripped) {
    (stripped || []).forEach(function (name) {
      if (name === 'data-uri-payload' || name === 'blob-url-payload' ||
          name === 'file-url-path') {
        privacyCounters.data_uris_redacted_count++;
      } else if (name === 'unsafe-scheme') {
        privacyCounters.unsafe_urls_dropped_count++;
      } else {
        privacyCounters.url_params_stripped_count++;
        if (privacyCounters.url_param_names_stripped.indexOf(name) === -1 &&
            privacyCounters.url_param_names_stripped.length < 30) {
          privacyCounters.url_param_names_stripped.push(name);
        }
      }
    });
  }
  function trackedUrl(url) {
    return trackedUrlDetailed(url).url;
  }
  /* Phase 5: same cleaning, but the stripped parameter names
   * (never values) travel with the asset entry so the library can
   * label a possibly-expired signed URL honestly. */
  function trackedUrlDetailed(url) {
    var result = sanitizeRecordedUrlDetailed(url);
    noteStripped(result.stripped);
    return {
      url: result.url,
      stripped_parameters: result.stripped.filter(function (name) {
        return name !== 'data-uri-payload' &&
          name !== 'blob-url-payload' &&
          name !== 'file-url-path' && name !== 'unsafe-scheme';
      })
    };
  }
  function trackedCssUrls(value) {
    var result = sanitizeCssUrlsDetailed(value);
    noteStripped(result.stripped);
    return result.value;
  }
  function privacyRecord() {
    return {
      url_policy: 'Token-bearing query/fragment parameters and URL ' +
        'userinfo stripped from every recorded URL (D5); ordinary ' +
        'parameters kept as design evidence.',
      url_params_stripped_count:
        privacyCounters.url_params_stripped_count,
      url_param_names_stripped:
        privacyCounters.url_param_names_stripped.slice(),
      data_uris_redacted_count:
        privacyCounters.data_uris_redacted_count,
      unsafe_urls_dropped_count:
        privacyCounters.unsafe_urls_dropped_count,
      visible_text_policy: 'Visible email/phone text kept as design ' +
        'content (D5); no redaction applied, so no redaction count.',
      form_values: 'never-read',
      screenshots: 'Page as the user left it; visible form values ' +
        'in a screenshot are the user own view and are never OCRd ' +
        'or extracted.'
    };
  }
  /* Defense-in-depth sweep at assembly: any absolute URL or CSS
   * url() that reached a string field by a path the source-level
   * sanitizers did not cover (visible text, SVG markup, accessible
   * names) still loses its token parameters before storage. */
  function privacySweep(value) {
    if (typeof value === 'string') {
      if (value.indexOf('://') === -1 &&
          value.toLowerCase().indexOf('url(') === -1) return value;
      var result = sanitizeUrlsInTextDetailed(value);
      noteStripped(result.stripped);
      return result.value;
    }
    if (Array.isArray(value)) {
      for (var i = 0; i < value.length; i++) {
        value[i] = privacySweep(value[i]);
      }
      return value;
    }
    if (value && typeof value === 'object') {
      Object.keys(value).forEach(function (key) {
        value[key] = privacySweep(value[key]);
      });
      return value;
    }
    return value;
  }


  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function round(n) {
    return Math.round(n * 100) / 100;
  }

  function cleanText(text) {
    if (!text) return '';
    return String(text).replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
  }

  /* ------------------------------------------------------------------ */
  /* Evidence labels and confidence (Phase 1 Group C; v4 sections 17-18) */
  /*                                                                     */
  /* Attachment shape (C1): one `evidence` map per component/section,    */
  /* keyed by value group (tag, text, bbox, styles, type, ...), not a   */
  /* wrapper around every value. A plain label string is the shorthand;  */
  /* an object { label, reason?, kind?, note? } is used only when a      */
  /* reason (Not Detected) or a kind (derived hint) must travel with     */
  /* the label. Measured values are measured at the viewport recorded    */
  /* in capture_environment unless an entry says otherwise, so the       */
  /* viewport is stored once, not per component. Rationale and size      */
  /* impact: schemas/README.md.                                          */
  /* ------------------------------------------------------------------ */
  function evidenceLabel(entry) {
    if (!entry) return null;
    return typeof entry === 'string' ? entry : (entry.label || null);
  }

  /* Confidence level from evidence (C4). The classifier's numeric       */
  /* heuristic is only an input: a single heuristic can never produce    */
  /* High, and no level is a numeric precision claim.                    */
  /*   Source     -> High (directly read from authored/DOM data)         */
  /*   Measured   -> Medium, or High when corroborated by a repeat pass  */
  /*   Inferred   -> Medium only with a strong heuristic (>= 0.85, e.g.  */
  /*                 a semantic tag), otherwise Low                      */
  /*   Not Detected -> Not Detected                                      */
  function confidenceLevel(label, opts) {
    opts = opts || {};
    if (label === 'Not Detected') return 'Not Detected';
    if (label === 'Source') return 'High';
    if (label === 'Measured') return opts.corroborated ? 'High' : 'Medium';
    if (label === 'Inferred') {
      return (typeof opts.heuristic === 'number' && opts.heuristic >= 0.85)
        ? 'Medium' : 'Low';
    }
    return 'Not Detected';
  }

  /* Schema-version acceptance (B5, owner decision D1): additive fields  */
  /* ship under "1.0", so old-shape and new-shape "1.0" Blueprints are   */
  /* both accepted; a future additive 1.x is accepted, a breaking 2.x    */
  /* or a missing/garbled version is not. The same function is copied    */
  /* into popup.js, pill/pill.js and background/service-worker.js        */
  /* because each runs in a separate context with no shared module;      */
  /* keep the four copies identical.                                     */
  function acceptsSchemaVersion(version) {
    return typeof version === 'string' && /^1\.\d+$/.test(version);
  }

  function derivedHintEvidence() {
    /* kind marks the hint as derived; the schema documents the
     * meaning so no note text repeats per component. */
    return { label: 'Inferred', kind: 'derived-hint' };
  }

  /* Aggregate Not Detected records (C3): one record per kind+reason,    */
  /* with a count and a capped example list, instead of silence or one   */
  /* record per skipped element. Examples never carry text or form       */
  /* field names/values.                                                 */
  var MAX_NOT_DETECTED_EXAMPLES = 10;
  function recordNotDetected(state, kind, reason, example, affectsReconstruction) {
    if (!state || !state.notDetected) return;
    var found = null;
    for (var i = 0; i < state.notDetected.length; i++) {
      var rec = state.notDetected[i];
      if (rec.kind === kind && rec.reason === reason) { found = rec; break; }
    }
    if (!found) {
      found = {
        kind: kind,
        label: 'Not Detected',
        reason: reason,
        count: 0,
        affects_reconstruction: affectsReconstruction !== false,
        examples: []
      };
      state.notDetected.push(found);
    }
    found.count++;
    if (example && found.examples.length < MAX_NOT_DETECTED_EXAMPLES) {
      found.examples.push(example);
    }
    return found;
  }


  /* ------------------------------------------------------------------ */
  /* Progress and cancellation (Groups D2/D3)                            */
  /*                                                                     */
  /* Progress message shape (documented in schemas/README.md):           */
  /*   { type: 'PF_CAPTURE_PROGRESS', phase, target?, ...counts }        */
  /* phases: scroll | walk | assemble | screenshot |                     */
  /*         debugger-responsive | debugger-hifi | complete | cancelled  */
  /* Sent via chrome.runtime (popup/pill status lines listen) and via    */
  /* opts.onProgress when run() is called in-page. Cancellation: the     */
  /* running capture holds a token; cancel() flips it, the scroll/walk/  */
  /* CDP loops check it, cleanup (scroll restore, pseudo-state release,  */
  /* emulation clear, debugger detach) runs in finally blocks, and the   */
  /* Blueprint is assembled explicitly partial/cancelled. A cancelled    */
  /* capture is never presented as complete.                             */
  /* ------------------------------------------------------------------ */
  var activeCapture = null;

  function emitProgress(opts, phase, detail) {
    var message = { type: 'PF_CAPTURE_PROGRESS', phase: phase };
    if (detail) {
      Object.keys(detail).forEach(function (k) { message[k] = detail[k]; });
    }
    if (opts && typeof opts.onProgress === 'function') {
      try { opts.onProgress(message); } catch (e) { /* listener errors never break capture */ }
    }
    sendToWorker(message);
    return message;
  }

  function cancelActiveCapture() {
    if (pickerCancelFn) return pickerCancelFn('Section capture cancelled.');
    if (!activeCapture) return { cancelled: false, reason: 'no capture running' };
    activeCapture.cancelled = true;
    return { cancelled: true, phase: activeCapture.phase || null };
  }

  function isCancelled(opts) {
    return !!((opts && opts.token && opts.token.cancelled) ||
      (opts && typeof opts.isCancelled === 'function' && opts.isCancelled()));
  }

  function cancelledError(phase) {
    var err = new Error('Capture cancelled during ' + phase + '.');
    err.code = 'PF_CANCELLED';
    err.phase = phase;
    return err;
  }

  /* Pre-capture controls summary (D1). */
  function captureControls(opts) {
    opts = opts || {};
    return {
      url: trackedUrl(window.location.href),
      title: document.title || '',
      mode: opts.mode || 'capture',
      target: opts.target || 'full page',
      viewport: { width: window.innerWidth, height: window.innerHeight },
      high_fidelity: !!opts.high_fidelity,
      data_categories: DATA_CATEGORIES.slice(),
      never_collected: NEVER_COLLECTED.slice()
    };
  }

  /* PixelForge's own UI (D7): excluded by explicit identity, never by
   * accident of DOM placement. Pill host, picker highlight/label and
   * any progress overlay carry data-pixelforge-ui (the pill host also
   * has the fixed id pf-pill-host). */
  function isPixelForgeUI(el) {
    if (!el || !el.getAttribute) return false;
    if (el.id === 'pf-pill-host') return true;
    if (el.getAttribute('data-pixelforge-ui') !== null) return true;
    if (el.closest) {
      try { return !!el.closest('[data-pixelforge-ui]'); } catch (e) { return false; }
    }
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* Selector evidence (E1)                                              */
  /*                                                                     */
  /* A DOM path of tag[#id][:nth-of-type(n)] segments from <body> down   */
  /* that re-finds the element. cmp-N ids are capture-local and          */
  /* order-based (documented honestly); this path is the cross-pass      */
  /* anchor responsive/hifi re-finding can rely on. Form controls in     */
  /* the hidden inventory get id-redacted segments: a hidden field's id  */
  /* can identify a token field and must never reach the Blueprint.      */
  /* ------------------------------------------------------------------ */
  function cssEscapeIdent(value) {
    if (typeof CSS !== 'undefined' && CSS.escape) return CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }

  function selectorSegment(el, nthOfType, redactId) {
    var seg = el.tagName.toLowerCase();
    var id = !redactId && el.getAttribute ? el.getAttribute('id') : null;
    /* A suspicious-looking id (token/session-shaped) is never
     * recorded, in attributes or in selector evidence (Q1). */
    if (id && !suspiciousAttrValue(id)) seg += '#' + cssEscapeIdent(id);
    if (nthOfType) seg += ':nth-of-type(' + nthOfType + ')';
    return seg;
  }

  function nthOfType(el) {
    var parent = el.parentNode;
    if (!parent || !parent.children) return 0;
    var same = 0;
    var index = 0;
    for (var i = 0; i < parent.children.length; i++) {
      if (parent.children[i].tagName === el.tagName) {
        same++;
        if (parent.children[i] === el) index = same;
      }
    }
    return same > 1 ? index : 0;
  }

  function selectorPath(el, redactIds) {
    var segments = [];
    var node = el;
    while (node && node.tagName && node.tagName !== 'HTML') {
      var redact = redactIds && FORM_CONTROL_TAGS[node.tagName];
      segments.unshift(selectorSegment(node, nthOfType(node), redact));
      if (node.tagName === 'BODY') break;
      node = node.parentNode;
    }
    return segments.join(' > ');
  }

  /* Child selector segments with nth-of-type computed in one pass over
   * the siblings, so a 5,000-element walk stays linear. */
  function childSelectors(el, parentPath) {
    var totals = {};
    var running = {};
    var kids = el.children;
    var i;
    for (i = 0; i < kids.length; i++) {
      totals[kids[i].tagName] = (totals[kids[i].tagName] || 0) + 1;
    }
    var out = [];
    for (i = 0; i < kids.length; i++) {
      var kid = kids[i];
      running[kid.tagName] = (running[kid.tagName] || 0) + 1;
      var nth = totals[kid.tagName] > 1 ? running[kid.tagName] : 0;
      var seg = selectorSegment(kid, nth, false);
      out.push(parentPath ? parentPath + ' > ' + seg : seg);
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Allowlisted attributes and accessible name (E2)                     */
  /* ------------------------------------------------------------------ */
  function suspiciousAttrValue(value) {
    if (!value) return false;
    if (value.length > 200) return true;
    if (/token|secret|password|api[-_]?key|session|auth/i.test(value)) return true;
    /* Long opaque blobs (hex/base64) look like credentials, not design. */
    if (/^[A-Za-z0-9+/=_-]{64,}$/.test(value)) return true;
    return false;
  }

  /* ARIA state/relationship attributes (Groups M/O): short enumerated
   * or id-reference values that describe interaction structure
   * (dropdowns, tabs, accordions, dialogs). Values still pass the
   * suspicious-value filter; nothing here can carry field data. */
  var ARIA_STATE_ATTRS = [
    'aria-haspopup', 'aria-expanded', 'aria-controls', 'aria-selected',
    'aria-hidden', 'aria-modal', 'aria-roledescription', 'aria-current',
    'aria-pressed', 'aria-checked'
  ];

  function attributesOf(el) {
    var out = {};
    if (!el.getAttribute) return out;
    var id = el.getAttribute('id');
    if (id && !suspiciousAttrValue(id)) out.id = id;
    var role = el.getAttribute('role');
    if (role && !suspiciousAttrValue(role)) out.role = role;
    ARIA_STATE_ATTRS.forEach(function (name) {
      var value = el.getAttribute(name);
      if (value !== null && value !== '' && !suspiciousAttrValue(value)) {
        out[name] = value;
      }
    });
    /* Presence-only boolean state (details open, hidden attribute):
     * recorded as 'true' so current state is Source evidence. */
    if (el.getAttribute('open') !== null) out.open = 'true';
    if (el.getAttribute('hidden') !== null) out.hidden = 'true';
    if (el.tagName === 'A') {
      var target = el.getAttribute('target');
      if (target && !suspiciousAttrValue(target)) out.target = target;
      var rel = el.getAttribute('rel');
      if (rel && !suspiciousAttrValue(rel)) out.rel = rel;
    }
    DATA_ATTR_ALLOWLIST.forEach(function (name) {
      var value = el.getAttribute(name);
      if (value !== null && value !== '' && !suspiciousAttrValue(value)) {
        /* URL-valued design attributes follow the D5 URL policy. */
        if (name === 'data-src' || name === 'data-lazy-src' ||
            name === 'data-bg' || name === 'data-background') {
          value = trackedUrl(value);
        } else if (name === 'data-srcset') {
          value = parseSrcset(value).map(function (cand) {
            return trackedUrl(cand.url) +
              (cand.descriptor ? ' ' + cand.descriptor : '');
          }).join(', ');
        }
        if (value) out[name] = value;
      }
    });
    return out;
  }

  /* Accessible name from aria-label / aria-labelledby / alt / title
   * only (E2). Labelledby text is visible-page text referenced by id;
   * form values are never read. */
  function accessibleNameOf(el) {
    if (!el.getAttribute) return '';
    var aria = el.getAttribute('aria-label');
    if (aria && aria.trim()) return cleanText(aria);
    var labelledby = el.getAttribute('aria-labelledby');
    if (labelledby) {
      var parts = [];
      labelledby.split(/\s+/).filter(Boolean).forEach(function (id) {
        var ref = null;
        try {
          ref = document.querySelector('[id="' + id.replace(/"/g, '') + '"]');
        } catch (e) { ref = null; }
        /* Never pull text out of a form control: its textContent
         * can be a user-entered value (Q2). */
        if (ref && ref.tagName !== 'INPUT' &&
            ref.tagName !== 'TEXTAREA' && ref.tagName !== 'SELECT') {
          parts.push(cleanText(ref.textContent || ''));
        }
      });
      var joined = cleanText(parts.join(' '));
      if (joined) return joined;
    }
    if (el.tagName === 'IMG') {
      var alt = el.getAttribute('alt');
      if (alt && alt.trim()) return cleanText(alt);
    }
    var title = el.getAttribute('title');
    if (title && title.trim()) return cleanText(title);
    return '';
  }

  /* ------------------------------------------------------------------ */
  /* Media candidates (E3)                                               */
  /* ------------------------------------------------------------------ */
  function parseSrcset(srcset) {
    if (!srcset) return [];
    var trimmed = String(srcset).trim();
    if (!trimmed) return [];
    /* Data URIs contain commas; keep a lone data URI as one candidate. */
    if (trimmed.indexOf('data:') === 0 && trimmed.indexOf(' ') === -1) {
      return [{ url: trackedUrl(trimmed), descriptor: '' }];
    }
    return trimmed.split(',').map(function (part) {
      var bits = part.trim().split(/\s+/).filter(Boolean);
      if (!bits.length) return null;
      return { url: trackedUrl(bits[0]), descriptor: bits[1] || '' };
    }).filter(Boolean);
  }

  function pictureSourcesOf(pictureEl) {
    var out = [];
    if (!pictureEl || !pictureEl.children) return out;
    for (var i = 0; i < pictureEl.children.length; i++) {
      var child = pictureEl.children[i];
      if (child.tagName !== 'SOURCE') continue;
      out.push({
        srcset: parseSrcset(child.getAttribute('srcset') || '').map(function (cand) { return cand.url + (cand.descriptor ? ' ' + cand.descriptor : ''); }).join(', '),
        candidates: parseSrcset(child.getAttribute('srcset') || ''),
        sizes: child.getAttribute('sizes') || '',
        type: child.getAttribute('type') || '',
        media: child.getAttribute('media') || ''
      });
    }
    return out;
  }

  function splitCssList(value) {
    /* Split a CSS list on top-level commas (gradient/url parens and
     * quoted strings keep their commas). */
    var parts = [];
    var depth = 0;
    var quote = null;
    var current = '';
    var text = String(value || '');
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (quote) {
        current += ch;
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch; current += ch;
      } else if (ch === '(') { depth++; current += ch; }
      else if (ch === ')') { depth = Math.max(0, depth - 1); current += ch; }
      else if (ch === ',' && depth === 0) { parts.push(current.trim()); current = ''; }
      else current += ch;
    }
    if (current.trim()) parts.push(current.trim());
    return parts;
  }

  /* Background layers in order (F4): raw capture, no gradient parsing
   * or pattern classification (Group L analysis is separate). */
  function backgroundOf(cs) {
    var image = trackedCssUrls((cs.getPropertyValue('background-image') || '').trim());
    var color = (cs.getPropertyValue('background-color') || '').trim();
    var clipPath = (cs.getPropertyValue('clip-path') || '').trim();
    var mask = trackedCssUrls((cs.getPropertyValue('mask-image') || '').trim());
    var hasImage = image && image !== 'none';
    var hasColor = color && color !== 'transparent' && color !== 'rgba(0, 0, 0, 0)';
    if (!hasImage && !hasColor && (!clipPath || clipPath === 'none') &&
        (!mask || mask === 'none')) {
      return null;
    }
    var images = hasImage ? splitCssList(image) : [];
    function layerValues(prop) {
      var raw = (cs.getPropertyValue(prop) || '').trim();
      return raw ? splitCssList(raw) : [];
    }
    var sizes = layerValues('background-size');
    var positions = layerValues('background-position');
    var repeats = layerValues('background-repeat');
    var attachments = layerValues('background-attachment');
    var blends = layerValues('background-blend-mode');
    function at(list, i) {
      if (!list.length) return '';
      return list[Math.min(i, list.length - 1)];
    }
    var layers = images.map(function (img, i) {
      return {
        image: img,
        size: at(sizes, i),
        position: at(positions, i),
        repeat: at(repeats, i),
        attachment: at(attachments, i),
        blend_mode: at(blends, i)
      };
    });
    var out = { color: color, layers: layers };
    if (clipPath && clipPath !== 'none') out.clip_path = clipPath;
    if (mask && mask !== 'none') out.mask_image = mask;
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Inline style attribute capture (Group G2) and box model (H1)       */
  /*                                                                     */
  /* The style attribute is authored data (Source) and needs no         */
  /* debugger. Only design properties are recorded: custom properties   */
  /* (--*) are excluded because they can carry page configuration, and  */
  /* any declaration whose value looks secret-bearing (token/auth/      */
  /* signature query parameters in a url(), long opaque blobs, data:    */
  /* URIs, expression()/javascript:) is dropped and counted, never      */
  /* stored (v4 section 27). Exact authored units are preserved.        */
  /* ------------------------------------------------------------------ */
  var INLINE_PROP_PREFIXES = ['font', 'line-height', 'letter-spacing',
    'word-spacing', 'text-', 'color', 'background', 'padding', 'margin',
    'border', 'outline', 'box-shadow', 'box-sizing', 'width', 'height',
    'max-', 'min-', 'display', 'position', 'top', 'right', 'bottom',
    'left', 'inset', 'flex', 'order', 'gap', 'row-gap', 'column-gap',
    'justify-', 'align-', 'grid', 'opacity', 'transform', 'object-',
    'aspect-ratio', 'backdrop-filter', 'filter', 'clip-path', 'mask',
    'overflow', 'z-index', 'cursor', 'visibility', 'float', 'clear',
    'white-space', 'vertical-align', 'transition', 'animation'];
  var MAX_INLINE_DECLS = 32;

  function isDesignProp(name) {
    for (var i = 0; i < INLINE_PROP_PREFIXES.length; i++) {
      if (name.indexOf(INLINE_PROP_PREFIXES[i]) === 0) return true;
    }
    return false;
  }

  /* True when a declaration value must not be stored (section 27).
   * The same rule is copied into hifi.js for matched-rule declarations
   * because the two files run in separate contexts; keep them in sync. */
  function suspiciousDeclValue(value) {
    if (!value) return false;
    if (value.length > 500) return true;
    if (/expression\s*\(|javascript:|vbscript:|-moz-binding/i.test(value)) {
      return true;
    }
    if (/data\s*:/i.test(value)) return true;
    var urls = value.match(/url\(([^)]*)\)/gi) || [];
    for (var i = 0; i < urls.length; i++) {
      var url = urls[i].replace(/^url\(["']?/i, '').replace(/["']?\)$/, '');
      if (/[?&](token|access_token|refresh_token|id_token|api[-_]?key|access[-_]?key|auth|authorization|signature|sig|secret|password|passwd|pwd|session|sessionid|sid|credential|jwt|csrf|xsrf|nonce|otp|expires|exp|key|code|x-amz-[a-z-]+|x-goog-[a-z-]+|key-pair-id|policy|hdnea|hdnts)=/i.test(url)) {
        return true;
      }
      if (/token|secret|password|api[-_]?key|signature|credential/i.test(url)) return true;
      if (/^[a-z][a-z0-9+.-]*:\/\/[^/@]+:[^/@]+@/i.test(url)) return true;
      /* Long opaque path/query segment: looks like a credential. */
      if (/[A-Za-z0-9+/=_-]{64,}/.test(url)) return true;
    }
    if (/^[A-Za-z0-9+/=_-]{64,}$/.test(value.trim())) return true;
    return false;
  }

  function splitDeclarations(text) {
    var parts = [];
    var depth = 0;
    var quote = null;
    var current = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (quote) {
        current += ch;
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch; current += ch;
      } else if (ch === '(') { depth++; current += ch; }
      else if (ch === ')') { depth = Math.max(0, depth - 1); current += ch; }
      else if (ch === ';' && depth === 0) { parts.push(current); current = ''; }
      else current += ch;
    }
    if (current.trim()) parts.push(current);
    return parts;
  }

  /* Returns null when the element has no style attribute at all (none
   * recorded, not an empty guess). When a style attribute exists the
   * record is always returned, even if every declaration was filtered,
   * with the filter/redact/truncate counts saying why. */
  function inlineStyleOf(el) {
    if (!el || !el.getAttribute) return null;
    var raw = el.getAttribute('style');
    if (raw === null || raw === undefined || !String(raw).trim()) return null;
    var declarations = {};
    var important = [];
    var filtered = 0;
    var redacted = 0;
    var truncated = 0;
    splitDeclarations(String(raw)).forEach(function (part) {
      var colon = part.indexOf(':');
      if (colon === -1) { if (part.trim()) filtered++; return; }
      var name = part.slice(0, colon).trim().toLowerCase();
      var value = part.slice(colon + 1).trim();
      var isImportant = /!important\s*$/i.test(value);
      if (isImportant) value = value.replace(/!important\s*$/i, '').trim();
      if (!/^-?[a-z][a-z0-9-]*$/.test(name) || !value) { filtered++; return; }
      if (name.indexOf('--') === 0 || !isDesignProp(name)) { filtered++; return; }
      if (suspiciousDeclValue(value)) { redacted++; return; }
      var already = Object.prototype.hasOwnProperty.call(declarations, name);
      if (!already && Object.keys(declarations).length >= MAX_INLINE_DECLS) {
        truncated++;
        return;
      }
      /* Within one inline style an !important declaration beats a later
       * normal one for the same property; otherwise the later wins. */
      if (already && important.indexOf(name) !== -1 && !isImportant) return;
      declarations[name] = value;
      var at = important.indexOf(name);
      if (isImportant && at === -1) important.push(name);
      if (!isImportant && at !== -1) important.splice(at, 1);
    });
    var out = { declarations: declarations };
    if (important.length) out.important = important;
    if (filtered) out.filtered_count = filtered;
    if (redacted) out.redacted_count = redacted;
    if (truncated) {
      out.truncated = true;
      out.truncated_count = truncated;
    }
    return out;
  }

  /* Pixel value of a computed style string, or null when the browser
   * reported a non-pixel value (auto, %, normal). The raw computed
   * string stays in styles; null here means "not a pixel number",
   * never an implied zero. */
  function parsePx(value) {
    if (value === null || value === undefined) return null;
    var text = String(value).trim();
    if (text === '0') return 0;
    var match = text.match(/^(-?\d+(?:\.\d+)?)px$/);
    return match ? round(parseFloat(match[1])) : null;
  }

  /* Side arrays are [top, right, bottom, left]; box arrays are
   * [x, y, width, height]. Documented in schemas/README.md; the array
   * form keeps the per-component size cost down at the element cap. */
  function sidePx(styles, names) {
    return names.map(function (name) { return parsePx(styles[name]); });
  }

  /* Box-model split (H1) as first-class fields, derived only from the
   * measured bbox and computed per-side values. content_box is null
   * with a reason when it cannot be determined honestly (transformed
   * bbox, non-pixel padding/border, or a negative result); it is
   * never estimated silently. */
  function boxModelOf(bbox, styles) {
    styles = styles || {};
    var padding = sidePx(styles, ['padding-top', 'padding-right',
      'padding-bottom', 'padding-left']);
    var margin = sidePx(styles, ['margin-top', 'margin-right',
      'margin-bottom', 'margin-left']);
    var border = sidePx(styles, ['border-top-width', 'border-right-width',
      'border-bottom-width', 'border-left-width']);
    var out = {
      box_sizing: styles['box-sizing'] || null,
      outer_box: [bbox.x, bbox.y, bbox.width, bbox.height],
      padding: padding,
      margin: margin,
      border_width: border,
      content_box: null
    };
    var transform = styles.transform;
    if (transform && transform !== 'none') {
      out.content_box_not_detected_reason =
        'Element is transformed, so its bbox is the transformed bounding ' +
        'box and content-box arithmetic from it would be unreliable.';
      return out;
    }
    var insetKnown = padding.concat(border).every(function (v) {
      return v !== null;
    });
    if (!insetKnown) {
      out.content_box_not_detected_reason =
        'Computed padding or border width was not reported in pixels, ' +
        'so the content box could not be determined.';
      return out;
    }
    var contentWidth = bbox.width - padding[1] - padding[3] -
      border[1] - border[3];
    var contentHeight = bbox.height - padding[0] - padding[2] -
      border[0] - border[2];
    if (contentWidth < 0 || contentHeight < 0) {
      out.content_box_not_detected_reason =
        'Padding and border exceed the measured outer box, so the ' +
        'content box could not be determined.';
      return out;
    }
    out.content_box = [
      round(bbox.x + border[3] + padding[3]),
      round(bbox.y + border[0] + padding[0]),
      round(contentWidth),
      round(contentHeight)
    ];
    return out;
  }

  /* Likely role of a hidden element (E4), Inferred from tag/class/id/
   * role keywords. Form controls get no class/id reading at all. */
  function hiddenLikelyRole(el) {
    var tag = el.tagName.toLowerCase();
    if (FORM_CONTROL_TAGS[el.tagName]) return 'form-field';
    var hay = ((el.getAttribute('class') || '') + ' ' +
      (el.getAttribute('id') || '') + ' ' +
      (el.getAttribute('role') || '')).toLowerCase();
    if (/menu|nav|drawer/.test(hay) || tag === 'nav') return 'menu';
    if (/dropdown|submenu|popover/.test(hay)) return 'dropdown';
    if (/modal|dialog|popup|overlay/.test(hay) || tag === 'dialog') return 'modal';
    if (/accordion|collapse|panel/.test(hay)) return 'accordion-panel';
    if (/tab/.test(hay)) return 'tab-panel';
    if (/tooltip/.test(hay)) return 'tooltip';
    if (/carousel|slider|slide/.test(hay)) return 'carousel-slide';
    if (tag === 'header') return 'header';
    if (tag === 'footer') return 'footer';
    return 'unknown';
  }

  /* Picker candidate label (D4): tag, id/class, rendered size. */
  function pickerCandidateLabel(el) {
    if (!el || !el.tagName) return 'PixelForge: click an element to capture it.';
    var name = el.tagName.toLowerCase();
    var id = el.getAttribute && el.getAttribute('id');
    if (id) name += '#' + id;
    var cls = el.getAttribute && el.getAttribute('class');
    if (cls) {
      var first = cls.split(/\s+/).filter(Boolean).slice(0, 2);
      if (first.length) name += '.' + first.join('.');
    }
    var rect = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 0, height: 0 };
    return name + ' ' + Math.round(rect.width) + 'x' + Math.round(rect.height);
  }

  function expandCandidate(el) {
    var parent = el && el.parentNode;
    if (!parent || !parent.tagName) return null;
    if (parent.tagName === 'HTML') return null;
    if (isPixelForgeUI(parent)) return null;
    return parent;
  }

  /* ------------------------------------------------------------------ */
  /* Auto-scroll: triggers lazy loading and scroll reveal (spec 3.8).    */
  /* ------------------------------------------------------------------ */
  /* Full-page auto-scroll with honesty record (D6): steps taken, cap
   * hit, page-height growth (possible infinite scroll), and scroll
   * restoration in every path including cancel and error. Returns the
   * record stored in blueprint.capture_record.scroll. Throws a
   * PF_CANCELLED error after restoring scroll when cancelled. */
  async function autoScroll(opts) {
    opts = opts || {};
    var startY = window.scrollY || 0;
    var startX = window.scrollX || 0;
    var startTime = Date.now();
    var step = Math.max(200, Math.floor(window.innerHeight * 0.9));
    function pageHeight() {
      return Math.max(
        document.documentElement ? document.documentElement.scrollHeight || 0 : 0,
        document.body ? document.body.scrollHeight || 0 : 0
      );
    }
    var initialHeight = pageHeight();
    var lastHeight = initialHeight;
    var grewDuringScroll = false;
    var steps = 0;
    var capHit = false;
    var timeCapHit = false;
    var reachedBottom = false;
    var cancelled = false;
    try {
      while (steps < SCROLL_MAX_STEPS) {
        if (isCancelled(opts)) { cancelled = true; break; }
        if ((Date.now() - startTime) >= SCROLL_MAX_MS) { timeCapHit = true; break; }
        var heightNow = pageHeight();
        if (heightNow > lastHeight) grewDuringScroll = true;
        lastHeight = Math.max(lastHeight, heightNow);
        var maxScroll = Math.max(heightNow - window.innerHeight, 0);
        var y = Math.min((steps + 1) * step, maxScroll);
        window.scrollTo(0, y);
        await sleep(SCROLL_DWELL_MS);
        steps++;
        var heightAfter = pageHeight();
        if (heightAfter > lastHeight) grewDuringScroll = true;
        lastHeight = Math.max(lastHeight, heightAfter);
        emitProgress(opts, 'scroll', {
          target: opts.target || 'full page',
          steps_taken: steps,
          max_steps: SCROLL_MAX_STEPS,
          page_height: heightAfter
        });
        if (isCancelled(opts)) { cancelled = true; break; }
        if (y >= Math.max(heightAfter - window.innerHeight, 0) &&
            heightAfter === heightNow) {
          reachedBottom = true;
          break;
        }
        if (steps >= SCROLL_MAX_STEPS) capHit = true;
      }
      if (steps >= SCROLL_MAX_STEPS && !reachedBottom) capHit = true;
    } catch (e) {
      /* Scrolling is best effort; capture continues regardless. The
       * record below still reports what actually happened. */
    } finally {
      window.scrollTo(startX, startY);
    }
    await sleep(300);
    var finalHeight = pageHeight();
    if (finalHeight > initialHeight) grewDuringScroll = true;
    var record = {
      steps_taken: steps,
      max_steps: SCROLL_MAX_STEPS,
      cap_hit: capHit,
      time_cap_hit: timeCapHit,
      reached_bottom: reachedBottom,
      initial_page_height: initialHeight,
      final_page_height: finalHeight,
      height_grew: grewDuringScroll,
      possible_infinite_scroll: !!(capHit && grewDuringScroll && !reachedBottom),
      initial_scroll_y: startY,
      restored_scroll_y: window.scrollY || 0,
      scroll_restored: (window.scrollY || 0) === startY,
      cancelled: cancelled
    };
    if (cancelled) {
      var err = cancelledError('scroll');
      err.scrollRecord = record;
      throw err;
    }
    return record;
  }

  /* ------------------------------------------------------------------ */
  /* Element helpers                                                     */
  /* ------------------------------------------------------------------ */
  function isVisible(el, cs) {
    if (!cs) cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    var rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    return true;
  }

  /* Ancestor clipping chain (PF7-017): an image often looks
   * cropped not because of its own styles but because an
   * ancestor has overflow hidden, a max-height, or an
   * aspect-ratio frame. Walk parents and record every such
   * ancestor plus the visible intersection box, so the
   * prompt can lock the visible dimensions, not the raw
   * img box. Measured from rendered boxes and computed
   * styles; no class names are needed as evidence. */
  function clippingChainOf(el, imgBox) {
    var chain = [];
    var visible = { x: imgBox.x, y: imgBox.y,
      width: imgBox.width, height: imgBox.height };
    var node = el.parentNode;
    var depth = 0;
    while (node && node.tagName && depth < 12) {
      depth++;
      var cs = null;
      try { cs = window.getComputedStyle(node); }
      catch (e) { cs = null; }
      if (cs) {
        var overflow = cs.overflow || '';
        var overflowX = cs.overflowX ||
          (cs.getPropertyValue
            ? cs.getPropertyValue('overflow-x') : '');
        var overflowY = cs.overflowY ||
          (cs.getPropertyValue
            ? cs.getPropertyValue('overflow-y') : '');
        var maxHeight = cs.maxHeight ||
          (cs.getPropertyValue
            ? cs.getPropertyValue('max-height') : '');
        var aspect = cs.aspectRatio ||
          (cs.getPropertyValue
            ? cs.getPropertyValue('aspect-ratio') : '');
        var clips = /hidden|clip/.test(
          overflow + ' ' + overflowX + ' ' + overflowY);
        var hasMaxHeight = !!maxHeight &&
          maxHeight !== 'none';
        var hasAspect = !!aspect && aspect !== 'auto' &&
          aspect !== 'auto / auto';
        if (clips || hasMaxHeight || hasAspect) {
          var box = bboxOf(node);
          chain.push({
            tag: node.tagName.toLowerCase(),
            depth: depth,
            overflow: overflow || null,
            overflow_x: overflowX || null,
            overflow_y: overflowY || null,
            max_height: hasMaxHeight ? maxHeight : null,
            aspect_ratio: hasAspect ? aspect : null,
            bbox: box,
            clips: clips
          });
          if (clips) {
            var x = Math.max(visible.x, box.x);
            var y = Math.max(visible.y, box.y);
            var right = Math.min(
              visible.x + visible.width, box.x + box.width);
            var bottom = Math.min(
              visible.y + visible.height,
              box.y + box.height);
            visible = { x: round(x), y: round(y),
              width: round(Math.max(0, right - x)),
              height: round(Math.max(0, bottom - y)) };
          }
        }
      }
      if (node.tagName === 'BODY') break;
      node = node.parentNode;
    }
    return {
      chain: chain,
      img_box: { x: imgBox.x, y: imgBox.y,
        width: imgBox.width, height: imgBox.height },
      visible_box: visible,
      clipped: visible.width < imgBox.width - 0.5 ||
        visible.height < imgBox.height - 0.5,
      evidence: 'Measured'
    };
  }

  function bboxOf(el) {
    var rect = el.getBoundingClientRect();
    return {
      x: round(rect.left + (window.scrollX || 0)),
      y: round(rect.top + (window.scrollY || 0)),
      width: round(rect.width),
      height: round(rect.height)
    };
  }

  /* Text capture rule (E5), explicit: a component's text is its OWN
   * text only - direct text-node children, whitespace-collapsed. Text
   * inside descendant elements is captured on those descendants, never
   * duplicated onto ancestors. The one fallback: a leaf element (no
   * element children) with no direct text nodes uses its textContent.
   * ownTextRaw returns the normalized text before the 500-char cap so
   * truncation can be flagged exactly (text_truncated). */
  function ownTextRaw(el) {
    /* Form-control text is user-entered value territory (textarea
     * content, selected option) and contenteditable text may be
     * user-typed: neither is ever captured as component text (Q2).
     * Labels/placeholders carry the design evidence instead. */
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' || el.tagName === 'OPTION') return '';
    var editable = el.getAttribute &&
      el.getAttribute('contenteditable');
    if (editable !== null && editable !== undefined &&
        editable !== 'false') return '';
    var parts = [];
    for (var i = 0; i < el.childNodes.length; i++) {
      var node = el.childNodes[i];
      if (node.nodeType === 3) parts.push(node.textContent);
    }
    var text = String(parts.join(' ')).replace(/\s+/g, ' ').trim();
    if (!text && el.children.length === 0) {
      text = String(el.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return text;
  }

  function ownText(el) {
    return ownTextRaw(el).slice(0, MAX_TEXT);
  }

  function stylesOf(cs) {
    var out = {};
    for (var i = 0; i < STYLE_PROPS.length; i++) {
      var prop = STYLE_PROPS[i];
      var value = cs.getPropertyValue(prop);
      if (value) {
        value = value.trim();
        /* Computed url() values (background/mask) follow D5. */
        if (value.toLowerCase().indexOf('url(') !== -1) {
          value = trackedCssUrls(value);
        }
        out[prop] = value;
      }
    }
    return out;
  }

  function roleGuess(el) {
    var explicit = el.getAttribute && el.getAttribute('role');
    if (explicit) return explicit;
    var tag = el.tagName.toLowerCase();
    var map = {
      nav: 'navigation', header: 'banner', footer: 'contentinfo', main: 'main',
      form: 'form', button: 'button', a: 'link', img: 'image',
      ul: 'list', ol: 'list', li: 'listitem', table: 'table',
      input: 'field', select: 'field', textarea: 'field',
      h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading',
      h5: 'heading', h6: 'heading', p: 'text', section: 'section',
      article: 'article', aside: 'complementary', figure: 'figure',
      video: 'video', iframe: 'embed', svg: 'image'
    };
    return map[tag] || 'generic';
  }

  function mappingFor(type) {
    var map = {
      'hero': 'container (hero) with heading, text-editor and button widgets',
      'heading': 'heading',
      'text': 'text-editor',
      'image': 'image',
      'video': 'video',
      'button': 'button',
      'link': 'button (link style) or text-editor link',
      'card-group': 'container with repeated card containers (heading, text-editor, image, button)',
      'card': 'container (card) with heading, text-editor, image and button widgets',
      'form': 'form widget (Elementor Pro) or a recommended form plugin',
      'faq': 'accordion or toggle widget',
      'nav': 'nav-menu widget (Elementor Pro) inside a header container',
      'header': 'Theme Builder header template: container with site-logo and nav-menu',
      'footer': 'Theme Builder footer template: container with widgets',
      'list': 'icon-list or nested containers',
      'section': 'container',
      'container': 'container',
      'generic': 'container (generic fallback)'
    };
    return map[type] || 'container';
  }

  /* ------------------------------------------------------------------ */
  /* Form capture: structure only, never values (spec 3.3, 14).          */
  /* ------------------------------------------------------------------ */
  function findLabel(field) {
    var id = field.getAttribute('id');
    if (id) {
      var byFor = document.querySelector('label[for="' + CSS.escape(id) + '"]');
      if (byFor) return cleanText(byFor.textContent);
    }
    var wrap = field.closest ? field.closest('label') : null;
    if (wrap) return cleanText(wrap.textContent);
    var aria = field.getAttribute('aria-label');
    if (aria) return cleanText(aria);
    return '';
  }

  /* Authored @keyframes body for a measured animation name
   * (PF7-013). Same-origin sheets only; cross-origin sheets that
   * refuse access are skipped and the body stays Not Detected.
   * Only safe visual declarations are kept; anything carrying a
   * URL, expression or binding is dropped, never stored. */
  var KEYFRAME_SAFE_PROPS = {
    'background-position': 1, 'background-size': 1,
    'background-color': 1, 'transform': 1, 'opacity': 1,
    'filter': 1, 'color': 1, 'left': 1, 'top': 1, 'right': 1,
    'bottom': 1, 'width': 1, 'height': 1
  };
  function keyframesFor(name) {
    if (!name || name === 'none' ||
        typeof document === 'undefined' || !document.styleSheets) {
      return null;
    }
    var found = null;
    function scanRules(rules, depth) {
      if (found || !rules || depth > 3) return;
      for (var i = 0; i < rules.length && !found; i++) {
        var rule = rules[i];
        var type = rule.type;
        var isKeyframes = type === 7 ||
          (typeof CSSRule !== 'undefined' &&
            type === CSSRule.KEYFRAMES_RULE) ||
          /keyframes/i.test(rule.constructor &&
            rule.constructor.name || '');
        if (isKeyframes && rule.name === name && rule.cssRules) {
          var frames = [];
          for (var j = 0; j < rule.cssRules.length; j++) {
            var frame = rule.cssRules[j];
            var decls = {};
            var style = frame.style;
            if (style) {
              for (var k = 0; k < style.length; k++) {
                var prop = style[k];
                if (!KEYFRAME_SAFE_PROPS[prop]) continue;
                var value = style.getPropertyValue(prop);
                if (!value || /url\(|expression|javascript:/i
                    .test(value)) continue;
                decls[prop] = value.trim();
              }
            }
            if (Object.keys(decls).length) {
              frames.push({ key: frame.keyText ||
                frame.selectorText || '', declarations: decls });
            }
          }
          if (frames.length) {
            found = { name: name, frames: frames,
              evidence: 'Source' };
          }
        } else if (rule.cssRules) {
          scanRules(rule.cssRules, depth + 1);
        }
      }
    }
    try {
      for (var i = 0; i < document.styleSheets.length && !found;
          i++) {
        try {
          scanRules(document.styleSheets[i].cssRules, 0);
        } catch (e) { /* cross-origin sheet: Not Detected */ }
      }
    } catch (e) { /* no sheets readable */ }
    return found;
  }

  function captureForm(formEl) {
    var formRect = formEl.getBoundingClientRect();
    var fields = [];
    var controls = formEl.querySelectorAll('input, select, textarea');
    for (var i = 0; i < controls.length; i++) {
      var field = controls[i];
      var type = (field.getAttribute('type') || field.tagName.toLowerCase()).toLowerCase();
      if (type === 'submit' || type === 'button' || type === 'reset' || type === 'hidden') {
        continue; // Hidden fields can carry tokens; never record them.
      }
      var rect = field.getBoundingClientRect();
      fields.push({
        tag: field.tagName.toLowerCase(),
        type: type,
        name: field.getAttribute('name') || '',
        label: findLabel(field),
        placeholder: field.getAttribute('placeholder') || '',
        required: !!field.required,
        /* Visual state without values (Q2): disabled/readonly/
         * focused are presentation state; checked/selected and
         * autocomplete CONTENTS are user data and never read. The
         * autocomplete attribute itself is an author hint. */
        disabled: field.getAttribute('disabled') !== null,
        readonly: field.getAttribute('readonly') !== null,
        focused: typeof document !== 'undefined' &&
          document.activeElement === field,
        autocomplete: field.getAttribute('autocomplete') || '',
        width_percent: formRect.width > 0 ? round((rect.width / formRect.width) * 100) : 0,
        /* PF7-013: measured field geometry so side-by-side vs
         * stacked layout, widths and gaps survive into the
         * prompt. Position is relative to the form box. */
        bbox: {
          x: round(rect.left - formRect.left),
          y: round(rect.top - formRect.top),
          width: round(rect.width),
          height: round(rect.height)
        }
      });
    }
    var submitText = '';
    var submitBtn = formEl.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');
    /* PF7-055: submit may be type=button or sit just
     * outside the form element; associate nearest. */
    if (!submitBtn) {
      submitBtn = formEl.querySelector('button, input[type="button"]');
    }
    if (!submitBtn && formEl.id) {
      try {
        submitBtn = document.querySelector(
          '[form="' + formEl.id + '"]');
      } catch (e) { submitBtn = null; }
    }
    if (!submitBtn) {
      var host = formEl.parentElement;
      for (var up = 0; host && up < 3 && !submitBtn; up++) {
        var cand = host.querySelectorAll('button');
        var fRect2 = formEl.getBoundingClientRect();
        var best = null, bestDist = 1e9;
        for (var bi = 0; bi < cand.length; bi++) {
          var br = cand[bi].getBoundingClientRect();
          var dist = Math.abs(br.top - fRect2.bottom) +
            Math.abs(br.left - fRect2.left);
          if (br.top >= fRect2.top - 8 && dist < bestDist &&
              cleanText(cand[bi].textContent || '')) {
            best = cand[bi]; bestDist = dist;
          }
        }
        if (best && bestDist < 600) submitBtn = best;
        host = host.parentElement;
      }
    }
    if (submitBtn) {
      if (submitBtn.tagName === 'INPUT') {
        // The value ATTRIBUTE of a submit input is its caption, set by the
        // site author; it is not user data. The live .value property is
        // never read for any field.
        submitText = cleanText(submitBtn.getAttribute('value') || '');
      } else {
        submitText = cleanText(submitBtn.textContent || '');
      }
    }
    /* PF7-013 form layout: arrangement from measured field
     * boxes (same row = side by side), gaps from positions,
     * and whether the form sits bare on the section
     * background or inside its own card surface. */
    var rows = [];
    fields.forEach(function (field, index) {
      var row = null;
      rows.forEach(function (r) {
        var first = fields[r[0]];
        if (!row && first && first.bbox && field.bbox &&
            Math.abs(first.bbox.y - field.bbox.y) <
              Math.max(8, Math.min(first.bbox.height,
                field.bbox.height) / 2)) {
          row = r;
        }
      });
      if (row) row.push(index);
      else rows.push([index]);
    });
    var colGaps = [], rowGaps = [];
    rows.forEach(function (r) {
      var sorted = r.slice().sort(function (a, b) {
        return fields[a].bbox.x - fields[b].bbox.x;
      });
      for (var i = 0; i + 1 < sorted.length; i++) {
        colGaps.push(fields[sorted[i + 1]].bbox.x -
          (fields[sorted[i]].bbox.x +
            fields[sorted[i]].bbox.width));
      }
    });
    var sortedRows = rows.slice().sort(function (a, b) {
      return fields[a[0]].bbox.y - fields[b[0]].bbox.y;
    });
    for (var ri = 0; ri + 1 < sortedRows.length; ri++) {
      var above = sortedRows[ri].map(function (i) {
        return fields[i].bbox.y + fields[i].bbox.height;
      });
      rowGaps.push(fields[sortedRows[ri + 1][0]].bbox.y -
        Math.max.apply(null, above));
    }
    function medianOf(list) {
      if (!list.length) return null;
      var v = list.slice().sort(function (a, b) { return a - b; });
      return round(v[Math.floor(v.length / 2)]);
    }
    var arrangement = !fields.length ? 'no-fields'
      : rows.length === 1 && fields.length > 1 ? 'side-by-side'
      : rows.every(function (r) { return r.length === 1; })
        ? 'stacked' : 'mixed-rows';
    var surface = null;
    try {
      var fcs = window.getComputedStyle(formEl);
      var fbg = fcs.getPropertyValue('background-color') || '';
      var fbgImg = fcs.getPropertyValue('background-image') || '';
      var borderW = ['top', 'right', 'bottom', 'left'].map(
        function (side) {
          return parseFloat(fcs.getPropertyValue(
            'border-' + side + '-width')) || 0;
        });
      var shadow = fcs.getPropertyValue('box-shadow') || '';
      var hasSurface = (!isTransparentColor(fbg)) ||
        (fbgImg && fbgImg !== 'none') ||
        borderW.some(function (w) { return w > 0; }) ||
        (shadow && shadow !== 'none');
      surface = {
        kind: hasSurface ? 'card' : 'bare',
        background_color: fbg || null,
        background_image: fbgImg && fbgImg !== 'none'
          ? fbgImg : null,
        border_width: borderW,
        border_radius: fcs.getPropertyValue(
          'border-radius') || null,
        padding: ['top', 'right', 'bottom', 'left'].map(
          function (side) {
            return fcs.getPropertyValue('padding-' + side) ||
              null;
          }),
        box_shadow: shadow && shadow !== 'none' ? shadow : null,
        evidence: 'Measured'
      };
    } catch (e) { surface = null; }
    var submitBox = null;
    if (submitBtn) {
      var sRect = submitBtn.getBoundingClientRect();
      submitBox = {
        x: round(sRect.left - formRect.left),
        y: round(sRect.top - formRect.top),
        width: round(sRect.width),
        height: round(sRect.height),
        width_percent: formRect.width > 0
          ? round((sRect.width / formRect.width) * 100) : 0
      };
    }
    return {
      action: trackedUrl(formEl.getAttribute('action') || ''),
      method: (formEl.getAttribute('method') || 'get').toLowerCase(),
      fields: fields,
      submit_text: submitText,
      submit_bbox: submitBox,
      layout: {
        arrangement: arrangement,
        rows: rows,
        column_gap_px: medianOf(colGaps),
        row_gap_px: medianOf(rowGaps),
        surface: surface,
        evidence: 'Measured'
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Component classification                                            */
  /* ------------------------------------------------------------------ */
  function siblingGroups(el) {
    // Returns true when el has 3+ similar element children (card pattern).
    var kids = el.children;
    if (kids.length < 3) return false;
    var signatures = {};
    var best = 0;
    for (var i = 0; i < kids.length; i++) {
      var kid = kids[i];
      var sig = kid.tagName + '|' + (kid.querySelector('img') ? 'img' : '') +
        '|' + (kid.querySelector('h1,h2,h3,h4,h5,h6') ? 'h' : '') +
        '|' + (kid.querySelector('p') ? 'p' : '') +
        '|' + (kid.querySelector('a,button') ? 'a' : '');
      signatures[sig] = (signatures[sig] || 0) + 1;
      if (signatures[sig] > best) best = signatures[sig];
    }
    return best >= 3;
  }

  function classify(el, depth) {
    var tag = el.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) return { type: 'heading', confidence: 0.98 };
    if (tag === 'p') return { type: 'text', confidence: 0.95 };
    if (tag === 'i' && /(^|[-_\s])(icon|fa|fas|far|fab|material-icons)([-_\s]|$)/.test(
        ((el.getAttribute('class') || '')).toLowerCase())) {
      return { type: 'icon', confidence: 0.85 };
    }
    if (tag === 'svg') {
      var svgRect = el.getBoundingClientRect();
      if (svgRect.width <= 64 && svgRect.height <= 64) {
        return { type: 'icon', confidence: 0.85 };
      }
      return { type: 'image', confidence: 0.95 };
    }
    if (tag === 'img' || tag === 'picture') return { type: 'image', confidence: 0.95 };
    if (tag === 'video') return { type: 'video', confidence: 0.95 };
    if (tag === 'form') return { type: 'form', confidence: 0.98 };
    if (tag === 'nav') return { type: 'nav', confidence: 0.95 };
    if (tag === 'button') return { type: 'button', confidence: 0.95 };
    if (tag === 'a') {
      var cs = window.getComputedStyle(el);
      var looksButton = cs.display === 'inline-block' || cs.display === 'block' || cs.display === 'flex' ||
        (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent');
      return looksButton ? { type: 'button', confidence: 0.8 } : { type: 'link', confidence: 0.85 };
    }
    if (tag === 'ul' || tag === 'ol') return { type: 'list', confidence: 0.85 };
    if (tag === 'details') return { type: 'faq', confidence: 0.7 };
    if (depth > 0 && siblingGroups(el)) return { type: 'card-group', confidence: 0.75 };
    if (el.children.length === 0 && ownText(el)) return { type: 'text', confidence: 0.6 };
    return { type: 'container', confidence: 0.5 };
  }

  function classifySection(rootEl, componentsFlat) {
    var tag = rootEl.tagName.toLowerCase();
    var hay = ((rootEl.getAttribute('class') || '') + ' ' + (rootEl.getAttribute('id') || '')).toLowerCase();
    if (tag === 'footer' || /footer/.test(hay)) return { type: 'footer', confidence: 0.95 };
    if (tag === 'header' || rootEl.querySelector('nav')) {
      if (tag === 'header' || /header/.test(hay)) return { type: 'header', confidence: 0.9 };
    }
    if (/hero|banner|jumbotron/.test(hay)) return { type: 'hero', confidence: 0.85 };

    var hasH1 = !!rootEl.querySelector('h1');
    var hasForm = !!rootEl.querySelector('form');
    var hasCTA = !!rootEl.querySelector('a, button');
    var rect = rootEl.getBoundingClientRect();
    if (hasH1 && (hasCTA || hasForm) && rect.height >= window.innerHeight * 0.5) {
      return { type: 'hero', confidence: 0.8 };
    }
    if (hasForm) return { type: 'form', confidence: 0.8 };
    var detailsCount = rootEl.querySelectorAll('details').length;
    if (detailsCount >= 2 || /faq|accordion/.test(hay)) return { type: 'faq', confidence: 0.7 };
    var hasCards = componentsFlat.some(function (c) { return c.type === 'card-group'; });
    if (hasCards) return { type: 'card-group', confidence: 0.7 };
    return { type: 'section', confidence: 0.5 };
  }

  /* ------------------------------------------------------------------ */
  /* Recursive component capture                                         */
  /* ------------------------------------------------------------------ */
  var FORM_CONTROL_TAGS = { INPUT: 1, SELECT: 1, TEXTAREA: 1, BUTTON: 1 };

  function hiddenReason(el, cs) {
    if (cs.display === 'none') return 'display-none';
    if (cs.visibility === 'hidden') return 'visibility-hidden';
    var rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return 'zero-size';
    return null;
  }

  /* Async walk (D3): yields periodically so a cancel message can land
   * mid-walk in a real page, and checks the cancel token per element.
   * `selector` is this element's selector-evidence path, computed by
   * the caller (roots via selectorPath, children via childSelectors). */
  async function captureComponent(el, parentId, depth, state, opts, selector) {
    opts = opts || {};
    if (isCancelled(opts)) throw cancelledError('walk');
    var tag = el.tagName;
    if (isPixelForgeUI(el)) {
      /* D7: our own UI, excluded by identity and counted honestly. */
      state.excludedPixelForgeUi++;
      return null;
    }
    if (SKIP_TAGS[tag]) return null;
    if (state.count >= MAX_ELEMENTS) {
      state.caps.elements.hit = true;
      state.caps.elements.count++;
      recordNotDetected(state, 'element-cap',
        'Element cap (' + MAX_ELEMENTS + ') reached; remaining elements were not captured.',
        { tag: tag.toLowerCase(), parent_id: parentId });
      return null;
    }
    if (depth > MAX_DEPTH) {
      state.caps.depth.hit = true;
      state.caps.depth.count++;
      recordNotDetected(state, 'depth-cap',
        'Depth cap (' + MAX_DEPTH + ') reached; deeper elements were not captured.',
        { tag: tag.toLowerCase(), parent_id: parentId });
      return null;
    }
    var cs = window.getComputedStyle(el);
    var hidden = hiddenReason(el, cs);
    if (hidden) {
      /* Hidden-element inventory (E4) plus the aggregate Not Detected
       * record (C3). The inventory lists the hidden ROOT (descendants
       * of a hidden root are not individually listed) with tag,
       * selector evidence, reason and Inferred likely role. No inner
       * text is harvested; form controls contribute tag+reason and an
       * id-redacted selector only, so a hidden token field's name/id
       * can never reach the Blueprint. */
      var isFormControl = !!FORM_CONTROL_TAGS[tag];
      var entry = {
        tag: tag.toLowerCase(),
        selector_evidence: isFormControl
          ? selectorPath(el, true) : (selector || selectorPath(el)),
        reason: hidden,
        likely_role: hiddenLikelyRole(el),
        likely_role_evidence: 'Inferred',
        parent_id: parentId,
        evidence: { label: 'Not Detected', reason: 'Hidden at capture time (' + hidden + '); open/visible state was not captured.' }
      };
      if (!isFormControl) {
        entry.class_names = el.getAttribute('class')
          ? el.getAttribute('class').split(/\s+/).filter(Boolean)
              .filter(function (name) {
                return !suspiciousAttrValue(name);
              }).slice(0, 12) : [];
      }
      state.hiddenTotal++;
      if (state.hiddenInventory.length < MAX_HIDDEN_INVENTORY) {
        state.hiddenInventory.push(entry);
      }
      var example = {
        tag: entry.tag, parent_id: parentId, reason: hidden,
        selector_evidence: entry.selector_evidence,
        likely_role: entry.likely_role
      };
      if (!isFormControl) example.class_names = entry.class_names;
      recordNotDetected(state, 'hidden-element',
        'Element was hidden at capture time (' + hidden + '); its rendered ' +
        'state (for example an open menu or dropdown) was not captured.',
        example);
      /* Phase 5 C4: material hidden imagery (menu promotion and
       * similar) is still discovered with visibility noted;
       * tracking/hidden-decorative classification and exclusion
       * happen in the Asset Library, recorded with reasons. Only
       * media source attributes are read, never hidden text or
       * form values. */
      scanHiddenAssets(state, el, hidden, parentId);
      return null;
    }

    state.count++;
    var id = 'cmp-' + state.count;
    if (state.count % 100 === 0) {
      emitProgress(opts, 'walk', {
        target: opts.target || 'full page',
        elements_captured: state.count,
        max_elements: MAX_ELEMENTS
      });
    }
    if (state.count % 250 === 0) await sleep(0);
    var cls = classify(el, depth);
    var classAttr = el.getAttribute('class');
    var classNames = classAttr ? classAttr.split(/\s+/).filter(Boolean)
      .filter(function (name) { return !suspiciousAttrValue(name); }) : [];
    if (classNames.length > 12) {
      state.caps.class_names.hit = true;
      state.caps.class_names.count++;
      recordNotDetected(state, 'class-name-cap',
        'Class name list truncated at 12 names for some elements.',
        { id: id, tag: tag.toLowerCase() }, false);
      classNames = classNames.slice(0, 12);
    }
    var rawText = ownTextRaw(el);
    var text = rawText.slice(0, MAX_TEXT);
    var explicitRole = el.getAttribute && el.getAttribute('role');
    var attributes = attributesOf(el);
    var accessibleName = accessibleNameOf(el);
    var comp = {
      id: id,
      type: cls.type,
      tag: tag.toLowerCase(),
      role: roleGuess(el),
      parent_id: parentId,
      child_ids: [],
      depth: depth,
      selector_evidence: selector || selectorPath(el),
      class_names: classNames,
      attributes: attributes,
      text: text,
      href: tag === 'A' ? trackedUrl(el.getAttribute('href') || '') : '',
      bbox: bboxOf(el),
      styles: stylesOf(cs),
      /* Numeric classifier heuristic: an input to confidence_level,
       * never a standalone precision claim (C4). */
      confidence: cls.confidence,
      confidence_level: confidenceLevel('Inferred', { heuristic: cls.confidence }),
      /* Derived hint, not evidence (B4). */
      elementor_mapping: mappingFor(cls.type),
      /* K4: updated by pseudoOf below; not-inspected until checked. */
      pseudo_status: 'not-inspected',
      evidence: {
        tag: 'Source',
        class_names: 'Source',
        attributes: 'Source',
        selector_evidence: 'Source',
        child_ids: 'Source',
        depth: 'Source',
        text: 'Source',
        bbox: 'Measured',
        styles: 'Measured',
        box_model: 'Measured',
        type: 'Inferred',
        role: explicitRole ? 'Source' : 'Inferred',
        authored_styles: { label: 'Not Detected', reason: AUTHORED_NOT_DETECTED_SHORT },
        elementor_mapping: derivedHintEvidence()
      },
      children: []
    };
    comp.box_model = boxModelOf(comp.bbox, comp.styles);
    /* Inline style attribute (G2): authored, Source, no debugger. */
    var inlineStyle = inlineStyleOf(el);
    if (inlineStyle) {
      comp.inline_style = inlineStyle;
      comp.evidence.inline_style = 'Source';
    }
    /* Grid placement longhands are not in the 108-property computed
     * set; stash them only when non-auto so Group I can attach exact
     * placement to grid items without growing every styles bag. */
    if (state.gridPlacement) {
      var placement = {};
      ['grid-column-start', 'grid-column-end',
       'grid-row-start', 'grid-row-end'].forEach(function (prop) {
        var value = cs.getPropertyValue(prop);
        if (value && value.trim() && value.trim() !== 'auto') {
          placement[prop] = value.trim();
        }
      });
      if (Object.keys(placement).length) state.gridPlacement[id] = placement;
    }
    if (accessibleName) {
      comp.accessible_name = accessibleName;
      comp.evidence.accessible_name = 'Source';
    }
    if (tag === 'A') comp.evidence.href = 'Source';
    if (rawText.length > MAX_TEXT) {
      comp.text_truncated = true;
      state.caps.text.hit = true;
      state.caps.text.count++;
      recordNotDetected(state, 'text-cap',
        'Text truncated at ' + MAX_TEXT + ' characters for some elements.',
        { id: id, tag: tag.toLowerCase() });
    }
    var background = backgroundOf(cs);
    if (background) {
      comp.background = background;
      comp.evidence.background = 'Measured';
    }

    if (tag === 'IMG' || tag === 'PICTURE') {
      var imgEl = tag === 'IMG' ? el : el.querySelector('img');
      var pictureEl = tag === 'PICTURE' ? el
        : (el.parentNode && el.parentNode.tagName === 'PICTURE' ? el.parentNode : null);
      var srcAttr = trackedUrl(imgEl ? (imgEl.getAttribute('src') || '') : '');
      var currentSrc = trackedUrl(imgEl ? (imgEl.currentSrc || '') : '');
      comp.src = currentSrc || srcAttr;
      comp.alt = imgEl ? (imgEl.getAttribute('alt') || '') : '';
      comp.evidence.src = currentSrc ? 'Measured' : 'Source';
      comp.evidence.alt = 'Source';
      var srcset = imgEl ? (imgEl.getAttribute('srcset') || '') : '';
      var candidates = parseSrcset(srcset);
      comp.media = {
        kind: 'image',
        src: srcAttr,
        current_src: currentSrc,
        srcset_candidates: candidates,
        sizes: imgEl ? (imgEl.getAttribute('sizes') || '') : '',
        picture_sources: pictureEl ? pictureSourcesOf(pictureEl) : [],
        loading: imgEl ? (imgEl.getAttribute('loading') || '') : '',
        intrinsic: {
          width: imgEl && typeof imgEl.naturalWidth === 'number' ? imgEl.naturalWidth : null,
          height: imgEl && typeof imgEl.naturalHeight === 'number' ? imgEl.naturalHeight : null
        },
        rendered: { width: comp.bbox.width, height: comp.bbox.height },
        clipping: clippingChainOf(el, comp.bbox)
      };
      comp.evidence.media = {
        label: 'Source',
        note: 'Candidates/sizes/loading from DOM attributes (Source); current_src, intrinsic, rendered dimensions and ancestor clipping chain are Measured.'
      };
      var altPresent = !!(imgEl &&
        imgEl.getAttribute('alt') !== null);
      if (comp.src) {
        addAssetRef(state, comp, {
          type: 'image', kind: 'image', url: comp.src,
          alt: comp.alt, alt_present: altPresent,
          usage: 'image source', evidence: comp.evidence.src,
          intrinsic: comp.media.intrinsic,
          rendered: comp.media.rendered, visibility: 'visible'
        });
      }
      candidates.forEach(function (cand) {
        if (cand.url) {
          addAssetRef(state, comp, {
            type: 'image', kind: 'image', url: cand.url,
            alt: comp.alt, alt_present: altPresent,
            context: 'srcset', usage: 'srcset candidate',
            descriptor: cand.descriptor || '',
            sizes: comp.media.sizes || '',
            current: cand.url === comp.src,
            evidence: 'Source', visibility: 'visible'
          });
        }
      });
      comp.media.picture_sources.forEach(function (source) {
        source.candidates.forEach(function (cand) {
          if (cand.url) {
            addAssetRef(state, comp, {
              type: 'image', kind: 'image', url: cand.url,
              alt: comp.alt, alt_present: altPresent,
              context: 'picture-source',
              usage: 'picture source candidate',
              descriptor: cand.descriptor || '',
              sizes: source.sizes || '',
              declared_type: source.type || '',
              media: source.media || '',
              current: cand.url === comp.src,
              evidence: 'Source', visibility: 'visible'
            });
          }
        });
      });
    }
    if (tag === 'VIDEO') {
      var vSrc = trackedUrl(el.currentSrc || el.getAttribute('src') || '');
      var videoSources = [];
      for (var vs = 0; vs < el.children.length; vs++) {
        if (el.children[vs].tagName === 'SOURCE') {
          videoSources.push({
            src: trackedUrl(el.children[vs].getAttribute('src') || ''),
            type: el.children[vs].getAttribute('type') || ''
          });
        }
      }
      if (!vSrc && videoSources.length) vSrc = videoSources[0].src;
      comp.src = vSrc;
      comp.poster = trackedUrl(el.getAttribute('poster') || '');
      comp.evidence.src = el.currentSrc ? 'Measured' : 'Source';
      comp.evidence.poster = 'Source';
      comp.media = {
        kind: 'video',
        src: trackedUrl(el.getAttribute('src') || ''),
        current_src: trackedUrl(el.currentSrc || ''),
        sources: videoSources,
        poster: comp.poster,
        preload: el.getAttribute('preload') || '',
        /* Playback attribute presence (N4), Source; no playback is
         * started, paused or otherwise touched. */
        controls: el.getAttribute('controls') !== null,
        autoplay: el.getAttribute('autoplay') !== null,
        loop: el.getAttribute('loop') !== null,
        muted: el.getAttribute('muted') !== null,
        plays_inline: el.getAttribute('playsinline') !== null,
        intrinsic: {
          width: typeof el.videoWidth === 'number' ? el.videoWidth : null,
          height: typeof el.videoHeight === 'number' ? el.videoHeight : null
        },
        rendered: { width: comp.bbox.width, height: comp.bbox.height }
      };
      comp.evidence.media = {
        label: 'Source',
        note: 'Poster/sources/preload from DOM attributes (Source); current_src, intrinsic and rendered dimensions are Measured.'
      };
      if (vSrc) {
        var matchingSource = videoSources.filter(function (src) {
          return src.src === vSrc;
        })[0];
        addAssetRef(state, comp, {
          type: 'video', kind: 'video', url: vSrc,
          usage: 'video source', evidence: comp.evidence.src,
          declared_type: matchingSource ? matchingSource.type : '',
          intrinsic: comp.media.intrinsic,
          rendered: comp.media.rendered, visibility: 'visible'
        });
      }
      videoSources.forEach(function (source) {
        if (!source.src || source.src === vSrc) return;
        addAssetRef(state, comp, {
          type: 'video', kind: 'video', url: source.src,
          context: 'video-source',
          usage: 'alternate video source',
          declared_type: source.type || '',
          rendered: comp.media.rendered, visibility: 'visible',
          evidence: 'Source'
        });
      });
      if (comp.poster) {
        addAssetRef(state, comp, {
          type: 'image', kind: 'poster', url: comp.poster,
          context: 'video-poster',
          usage: 'video poster', evidence: 'Source',
          rendered: comp.media.rendered, visibility: 'visible'
        });
      }
    }
    if (tag === 'CANVAS') {
      /* Canvas/WebGL presence (N4): size and identity only. The
       * drawing surface is not reconstructable from DOM evidence,
       * and getContext() is never called (it would create or claim
       * a context on the source page), so the context type is
       * honestly Not Detected unless class/id keywords suggest
       * WebGL, which stays Inferred. */
      var canvasHay = ((el.getAttribute('class') || '') + ' ' +
        (el.getAttribute('id') || '')).toLowerCase();
      var webglHint = /webgl|three|gl-canvas|shader/.test(canvasHay);
      comp.media = {
        kind: 'canvas',
        intrinsic: {
          width: typeof el.width === 'number' ? el.width
            : (parseInt(el.getAttribute('width'), 10) || null),
          height: typeof el.height === 'number' ? el.height
            : (parseInt(el.getAttribute('height'), 10) || null)
        },
        rendered: { width: comp.bbox.width, height: comp.bbox.height },
        context_type: webglHint ? 'possible-webgl' : null,
        context_evidence: webglHint ? 'Inferred' : 'Not Detected',
        reconstructable: false,
        note: 'Canvas/WebGL drawing is not reconstructable from DOM ' +
          'evidence; presence and size only. getContext() was not called.'
      };
      comp.evidence.media = {
        label: 'Measured',
        note: 'Intrinsic/rendered size Measured; context type ' +
          (webglHint ? 'Inferred from class/id keywords.'
            : 'Not Detected (getContext is never called).')
      };
      recordNotDetected(state, 'canvas-content',
        'Canvas/WebGL content is not reconstructable from DOM evidence; only presence and size were captured.',
        { id: id, tag: 'canvas' }, false);
    }
    if (tag === 'SVG') {
      /* Inline SVG (N4): size/viewBox/role always; markup only when
       * small and free of script/foreignObject/event handlers/
       * javascript: or suspicious URLs (Group Q/size rules),
       * otherwise an asset reference for Phase 5 instead of bloat. */
      var viewBox = el.getAttribute('viewBox') || '';
      var vbParts = viewBox.trim().split(/[\s,]+/).map(Number);
      var svgHay = ((el.getAttribute('class') || '') + ' ' +
        (el.getAttribute('id') || '') + ' ' +
        (accessibleName || '')).toLowerCase();
      var svgRole = 'image';
      var svgRoleBasis = 'inline svg with no icon/logo/decoration signal';
      if (/logo|brand/.test(svgHay)) {
        svgRole = 'logo'; svgRoleBasis = 'class/id or accessible name says logo/brand';
      } else if (el.getAttribute('aria-hidden') === 'true' ||
          (comp.bbox.width <= 48 && comp.bbox.height <= 48)) {
        svgRole = 'icon';
        svgRoleBasis = el.getAttribute('aria-hidden') === 'true'
          ? 'aria-hidden decorative-size svg' : 'icon-size rendered box';
      } else if (!accessibleName && !explicitRole) {
        svgRole = 'decoration';
        svgRoleBasis = 'no accessible name or explicit role';
      }
      var markup = '';
      try { markup = el.outerHTML || ''; } catch (e) { markup = ''; }
      var markupSafe = !!markup && markup.length <= MAX_SVG_MARKUP &&
        !/<script|<foreignObject|\son[a-z]+\s*=|javascript:|data:text\/html/i
          .test(markup) && !suspiciousDeclValue(markup);
      comp.media = {
        kind: 'svg',
        view_box: viewBox || null,
        intrinsic: {
          width: vbParts.length === 4 && isFinite(vbParts[2]) ? vbParts[2]
            : (parseInt(el.getAttribute('width'), 10) || null),
          height: vbParts.length === 4 && isFinite(vbParts[3]) ? vbParts[3]
            : (parseInt(el.getAttribute('height'), 10) || null)
        },
        rendered: { width: comp.bbox.width, height: comp.bbox.height },
        svg_role: svgRole,
        svg_role_basis: svgRoleBasis,
        markup_status: markupSafe ? 'recorded'
          : (markup ? 'asset-reference' : 'not-available'),
        markup_bytes: markup ? markup.length : 0
      };
      if (markupSafe) comp.media.markup = markup;
      else if (markup) {
        addAssetRef(state, comp, {
          type: 'svg-inline', kind: 'svg', url: '',
          context: 'inline-svg',
          intrinsic: comp.media.intrinsic,
          rendered: comp.media.rendered, visibility: 'visible',
          usage: 'inline SVG markup withheld (' +
            (markup.length > MAX_SVG_MARKUP ? 'over ' + MAX_SVG_MARKUP +
              ' chars' : 'script/handler/unsafe content') +
            '); referenced as an asset for Phase 5',
          component_id: id, evidence: 'Source'
        });
      }
      comp.evidence.media = {
        label: 'Source',
        note: 'viewBox/markup from DOM (Source); rendered size ' +
          'Measured; svg_role Inferred (' + svgRoleBasis + ').'
      };
    }
    if (tag === 'IFRAME') {
      /* Iframe handling (N3, owner decision D7): record-only for
       * same-origin and cross-origin alike. The interior is never
       * traversed and contentDocument is never read; origin class
       * is derived from the src URL against the page URL only, so
       * no bypass of origin restrictions is even attempted. The
       * srcdoc attribute value is never recorded (presence only). */
      var iframeSrc = trackedUrl(el.getAttribute('src') || '');
      var originClass = iframeOriginClass(iframeSrc,
        el.getAttribute('srcdoc') !== null);
      var sameOrigin = originClass === 'same-origin' ||
        originClass === 'srcdoc';
      recordNotDetected(state,
        sameOrigin ? 'same-origin-iframe-interior' : 'cross-origin-iframe-interior',
        sameOrigin
          ? 'Same-origin iframe interior was not traversed (record-only policy, D7); only the iframe element itself was captured.'
          : 'Iframe interior could not be read (cross-origin or unavailable); only the iframe element itself was captured and no origin bypass was attempted.',
        { id: id, tag: 'iframe', src: iframeSrc });
      comp.evidence.iframe_interior = {
        label: 'Not Detected',
        reason: sameOrigin
          ? 'Same-origin iframe interior not traversed (record-only policy, D7).'
          : 'Iframe interior unreadable (cross-origin or unavailable); no bypass attempted.'
      };
      comp.media = {
        kind: 'iframe',
        src: iframeSrc,
        title: el.getAttribute('title') || '',
        loading: el.getAttribute('loading') || '',
        rendered: { width: comp.bbox.width, height: comp.bbox.height },
        same_origin: sameOrigin,
        origin_class: originClass,
        interior: 'Not Detected',
        traversal: 'record-only',
        srcdoc_present: el.getAttribute('srcdoc') !== null
      };
      comp.evidence.media = {
        label: 'Source',
        note: 'src/title/loading from DOM attributes (Source); rendered size is Measured; origin class derived from the src URL; interior is Not Detected (D7 record-only).'
      };
      if (iframeSrc) {
        addAssetRef(state, comp, {
          type: 'embed', kind: 'embed', url: iframeSrc,
          context: 'iframe',
          usage: 'iframe embed source (record-only)',
          rendered: comp.media.rendered, visibility: 'visible',
          evidence: 'Source'
        });
      }
    }
    /* Shadow DOM (N1/N2). An open root is walked below with the
     * same caps and privacy rules as light DOM; the host is marked
     * and shadow children link under it. A closed root is
     * indistinguishable from no shadow root from outside: a custom
     * element (hyphenated tag) without a readable open root may
     * hold closed shadow content, and that ambiguity is recorded
     * instead of silently treating the host as empty. */
    var shadowRoot = null;
    try { shadowRoot = el.shadowRoot || null; } catch (e) { shadowRoot = null; }
    if (shadowRoot) {
      comp.shadow = {
        mode: 'open',
        host: true,
        child_count: shadowRoot.children ? shadowRoot.children.length : 0,
        traversal: 'walked with the same caps and privacy rules as light DOM; children linked under the host after light-DOM children'
      };
      comp.evidence.shadow_content = {
        label: 'Source',
        note: 'Open shadow root walked; shadow children are components under this host (selector evidence uses >> shadow >>).'
      };
    } else if (tag.indexOf('-') !== -1) {
      var emptyCustom = el.children.length === 0 && !text;
      comp.shadow = {
        mode: 'unknown-possible-closed',
        host: true,
        interior: 'Not Detected',
        note: 'No readable open shadow root. A closed shadow root, if ' +
          'any, cannot be distinguished from no shadow root from ' +
          'outside; ' + (emptyCustom
            ? 'this host has no light-DOM content, so it may render ' +
              'entirely from unreadable shadow content.'
            : 'light-DOM content was captured; any closed shadow ' +
              'content beside it is unreadable.')
      };
      comp.evidence.shadow_content = {
        label: 'Not Detected',
        reason: 'Possible closed shadow root; interior unreadable from outside (closed roots are indistinguishable from none).'
      };
      recordNotDetected(state,
        emptyCustom ? 'possible-closed-shadow-root'
          : 'custom-element-shadow-unknown',
        emptyCustom
          ? 'Custom element with no light-DOM content; closed shadow content, if any, cannot be read from outside and was not captured.'
          : 'Custom element with light-DOM content captured; a closed shadow root, if any, cannot be distinguished or read from outside.',
        { id: id, tag: tag.toLowerCase() }, emptyCustom);
    }
    var bgImg = cs.getPropertyValue('background-image');
    if (bgImg && bgImg !== 'none') {
      splitCssList(bgImg).forEach(function (layer) {
        var match = layer.match(/url\(["']?([^"')]+)["']?\)/);
        if (match) {
          var bgTracked = trackedUrlDetailed(match[1]);
          var bgEntry = {
            type: 'image', kind: 'background', url: bgTracked.url,
            context: 'background',
            usage: 'background image', evidence: 'Measured',
            rendered: { width: comp.bbox.width,
              height: comp.bbox.height },
            visibility: 'visible'
          };
          if (bgTracked.stripped_parameters.length) {
            bgEntry.stripped_parameters =
              bgTracked.stripped_parameters;
          }
          addAssetRef(state, comp, bgEntry);
        } else if (parseGradient(layer)) {
          /* CSS-generated background: recorded as generated, never
           * as a downloadable file (Group C2). */
          addAssetRef(state, comp, {
            type: 'image', kind: 'background', url: '',
            context: 'background-gradient',
            usage: 'CSS gradient background (generated, no file)',
            css_value: trackedCssUrls(layer.trim()),
            component_id: id, evidence: 'Measured',
            rendered: { width: comp.bbox.width,
              height: comp.bbox.height },
            visibility: 'visible'
          });
        }
      });
    }
    /* Phase 5 C2: mask, border, list-marker and cursor asset
     * references from computed styles. Attributes/computed styles
     * only; data URIs and gradients are classified generated by
     * the library, not recorded as downloadable files. */
    [['mask-image', 'icon', 'mask image', 'mask-image'],
     ['-webkit-mask-image', 'icon', 'mask image', 'mask-image'],
     ['border-image-source', 'background', 'border image',
      'border-image'],
     ['list-style-image', 'icon', 'list marker image',
      'list-style-image'],
     ['cursor', 'icon', 'custom cursor image', 'cursor']
    ].forEach(function (spec) {
      var value = cs.getPropertyValue(spec[0]);
      if (!value || value === 'none' || value === 'auto') return;
      var context = spec[3];
      var seen = {};
      splitCssList(value).forEach(function (layer) {
        var match = layer.match(/url\(\s*["']?([^"')]+)["']?\s*\)/i);
        if (match) {
          var tracked = trackedUrlDetailed(match[1]);
          if (!tracked.url || seen[tracked.url]) return;
          seen[tracked.url] = true;
          var entry = {
            type: 'image', kind: spec[1], url: tracked.url,
            context: context, usage: spec[2],
            component_id: id, evidence: 'Measured',
            rendered: { width: comp.bbox.width,
              height: comp.bbox.height },
            visibility: 'visible'
          };
          if (tracked.stripped_parameters.length) {
            entry.stripped_parameters = tracked.stripped_parameters;
          }
          addAssetRef(state, comp, entry);
        } else if (parseGradient(layer)) {
          addAssetRef(state, comp, {
            type: 'image', kind: spec[1], url: '',
            context: context,
            usage: spec[2] + ' (CSS gradient, generated, no file)',
            css_value: trackedCssUrls(layer.trim()),
            component_id: id, evidence: 'Measured',
            visibility: 'visible'
          });
        }
      });
    });
    /* Phase 5 C2: external SVG sprite <use> references. A
     * same-document fragment reference is inline content covered
     * by the inline SVG record, not a file asset. */
    if (tag === 'USE') {
      var useHref = el.getAttribute('href') ||
        el.getAttribute('xlink:href') || '';
      if (useHref && useHref.charAt(0) !== '#') {
        var useTracked = trackedUrlDetailed(useHref);
        if (useTracked.url) {
          var useEntry = {
            type: 'svg-sprite', kind: 'svg', url: useTracked.url,
            context: 'svg-use',
            usage: 'external SVG sprite reference (<use>)',
            component_id: id, evidence: 'Source',
            rendered: { width: comp.bbox.width,
              height: comp.bbox.height },
            visibility: 'visible'
          };
          if (useTracked.stripped_parameters.length) {
            useEntry.stripped_parameters =
              useTracked.stripped_parameters;
          }
          addAssetRef(state, comp, useEntry);
        }
      }
    }
    /* Phase 5 C2: image inputs and embed/object media. Only the
     * source attributes are read; an input value is never read. */
    if (tag === 'INPUT' &&
        (el.getAttribute('type') || '').toLowerCase() === 'image') {
      var inputSrc = trackedUrlDetailed(
        el.getAttribute('src') || '');
      if (inputSrc.url) {
        comp.src = inputSrc.url;
        comp.alt = el.getAttribute('alt') || '';
        comp.evidence.src = 'Source';
        var inputEntry = {
          type: 'image', kind: 'image', url: inputSrc.url,
          alt: comp.alt,
          alt_present: el.getAttribute('alt') !== null,
          context: 'image-input', usage: 'image input source',
          component_id: id, evidence: 'Source',
          rendered: { width: comp.bbox.width,
            height: comp.bbox.height },
          visibility: 'visible'
        };
        if (inputSrc.stripped_parameters.length) {
          inputEntry.stripped_parameters =
            inputSrc.stripped_parameters;
        }
        addAssetRef(state, comp, inputEntry);
      }
    }
    if (tag === 'EMBED' || tag === 'OBJECT') {
      var embedRaw = tag === 'EMBED'
        ? el.getAttribute('src') : el.getAttribute('data');
      var embedTracked = trackedUrlDetailed(embedRaw || '');
      if (embedTracked.url) {
        comp.src = embedTracked.url;
        comp.evidence.src = 'Source';
        var embedEntry = {
          type: 'embed', kind: 'embed', url: embedTracked.url,
          context: tag.toLowerCase(),
          usage: tag.toLowerCase() + ' media source',
          component_id: id, evidence: 'Source',
          declared_type: el.getAttribute('type') || '',
          rendered: { width: comp.bbox.width,
            height: comp.bbox.height },
          visibility: 'visible'
        };
        if (embedTracked.stripped_parameters.length) {
          embedEntry.stripped_parameters =
            embedTracked.stripped_parameters;
        }
        addAssetRef(state, comp, embedEntry);
      }
    }
    var family = (cs.getPropertyValue('font-family') || '').split(',')[0].replace(/["']/g, '').trim();
    if (family) {
      addAssetRef(state, null,
        { type: 'font', family: family, evidence: 'Measured' });
    }

    var pseudoResult = pseudoOf(el, state, id);
    comp.pseudo_status = pseudoResult.status;
    if (pseudoResult.pseudo) {
      comp.pseudo = pseudoResult.pseudo;
    }
    pseudoResult.asset_entries.forEach(function (entry) {
      addAssetRef(state, comp, entry);
    });
    /* K4 absence honesty: checked-absent is a Measured absence;
     * not-inspected/partial is Not Detected. */
    comp.evidence.pseudo = (pseudoResult.status === 'present' ||
        pseudoResult.status === 'checked-absent')
      ? 'Measured'
      : { label: 'Not Detected',
          reason: 'Pseudo-element styles could not be read for this element.' };

    /* PF7-013: measured animation on this component carries
     * its authored keyframes body where readable, so the
     * prompt can translate movement only when it exists. */
    var animName = comp.styles &&
      comp.styles['animation-name'];
    if (animName && animName !== 'none') {
      var kf = keyframesFor(animName.split(',')[0].trim());
      comp.animation = {
        name: animName,
        duration: comp.styles['animation-duration'] || null,
        timing_function:
          comp.styles['animation-timing-function'] || null,
        delay: comp.styles['animation-delay'] || null,
        iteration_count:
          comp.styles['animation-iteration-count'] || null,
        keyframes: kf,
        keyframes_status: kf ? 'captured' : 'Not Detected',
        evidence: 'Measured'
      };
    }

    if (tag === 'FORM') {
      comp.form = captureForm(el);
      comp.evidence.form = {
        label: 'Source',
        note: 'Field structure from DOM attributes; width_percent values are Measured. Field values are never read.'
      };
    }

    state.flat.push(comp);
    var selectors = childSelectors(el, comp.selector_evidence);
    for (var i = 0; i < el.children.length; i++) {
      var child = await captureComponent(
        el.children[i], id, depth + 1, state, opts, selectors[i]);
      if (child) {
        comp.children.push(child);
        comp.child_ids.push(child.id);
      }
    }
    /* Open shadow root (N1): same walk, same caps/privacy, children
     * linked under the host after light-DOM children (slot order is
     * not reconstructed). Selector evidence marks the boundary with
     * '>> shadow >>' so paths stay honest about crossing it. */
    if (shadowRoot && shadowRoot.children) {
      var shadowSelectors = childSelectors(
        { children: shadowRoot.children }, '').map(function (seg) {
          return comp.selector_evidence + ' >> shadow >> ' + seg;
        });
      for (var s = 0; s < shadowRoot.children.length; s++) {
        var shadowChild = await captureComponent(
          shadowRoot.children[s], id, depth + 1, state, opts,
          shadowSelectors[s]);
        if (shadowChild) {
          comp.children.push(shadowChild);
          comp.child_ids.push(shadowChild.id);
        }
      }
      if (comp.shadow) {
        comp.shadow.captured_child_count = comp.children.filter(
          function (c) {
            return c.selector_evidence.indexOf('>> shadow') !== -1;
          }).length;
      }
    }
    return comp;
  }

  /* Iframe origin class from the src URL only (N3/D7): the interior
   * document is never touched. Relative and srcdoc frames are
   * same-origin by construction; an unparseable or non-http(s) src
   * is 'unavailable', never guessed same-origin. */
  function iframeOriginClass(src, hasSrcdoc) {
    if (hasSrcdoc) return 'srcdoc';
    if (!src) return 'unavailable';
    try {
      var frameUrl = new URL(src, window.location.href);
      var pageUrl = new URL(window.location.href);
      if (frameUrl.protocol !== 'http:' && frameUrl.protocol !== 'https:') {
        return 'unavailable';
      }
      return frameUrl.origin === pageUrl.origin
        ? 'same-origin' : 'cross-origin';
    } catch (e) {
      return 'unavailable';
    }
  }

  /* ------------------------------------------------------------------ */
  /* Section roots                                                       */
  /* ------------------------------------------------------------------ */
  /* Section boundaries (J4, Q4). Semantic roots keep their existing
   * behaviour exactly. Div-soup improvements, in order:
   *  1. A generic wrapper div whose children are themselves section
   *     blocks (semantic sections, heading-led containers, or a
   *     repeated block pattern) is unwrapped one level, so the real
   *     blocks become the roots instead of one giant wrapper.
   *  2. Every boundary carries a confidence and basis. Generic
   *     divs with no heading or landmark are Low confidence and
   *     record the picker correction path; heading-led grouping is
   *     annotated (boundary.group) when following roots have no
   *     heading of their own. The picker override (D4) always
   *     remains the user's correction path. */
  function rootSignature(el) {
    return el.tagName + '|' +
      ((el.getAttribute('class') || '').split(/\s+/).filter(Boolean)
        .sort().join('.'));
  }

  function hasHeadingDescendant(el) {
    return !!(el.querySelector &&
      el.querySelector('h1,h2,h3,h4,h5,h6'));
  }

  function isSectionBlockChild(el) {
    if (SKIP_TAGS[el.tagName] || isPixelForgeUI(el)) return false;
    if (['SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'NAV', 'ASIDE']
        .indexOf(el.tagName) !== -1) return true;
    if (el.tagName === 'DIV' && hasHeadingDescendant(el)) return true;
    return false;
  }

  /* PF7-003 band splitting. A section is a full-width band where the
   * background, content type or pattern changes (owner definition).
   * Real marketing pages nest those bands inside generic wrappers
   * several levels deep, so expansion is recursive: descend
   * single-child wrappers, and split a container into its children
   * when the children are stacked full-width blocks and at least
   * half of the meaningful ones carry a band signal (semantic tag,
   * own heading, background change, or a pattern such as form,
   * accordion or carousel). Repeated same-signature children
   * (cards in a row or list) never count as bands on heading alone,
   * and side-by-side children fail the stacked full-width check,
   * so card grids stay components inside their band. Header,
   * footer and nav roots are never split. */
  function bandRect(el) {
    try {
      var rect = el.getBoundingClientRect();
      return { width: rect.width || 0, height: rect.height || 0,
        top: rect.top || 0, left: rect.left || 0 };
    } catch (e) { return { width: 0, height: 0, top: 0, left: 0 }; }
  }

  function bandBackground(el) {
    try {
      var cs = window.getComputedStyle(el);
      var color = cs.backgroundColor || '';
      var image = cs.backgroundImage || '';
      var parts = [];
      if (color && color !== 'transparent' &&
          !/rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)/.test(color)) {
        parts.push(color);
      }
      if (image && image !== 'none') parts.push('image');
      return parts.join('|');
    } catch (e) { return ''; }
  }

  function bandKids(el) {
    var kids = [];
    for (var i = 0; i < el.children.length; i++) {
      var kid = el.children[i];
      if (SKIP_TAGS[kid.tagName] || isPixelForgeUI(kid)) continue;
      if (overlayExclusion(kid)) continue;
      var rect = bandRect(kid);
      if (rect.height === 0 && rect.width === 0 &&
          !hasHeadingDescendant(kid)) continue;
      kids.push(kid);
    }
    return kids;
  }

  function patternSignal(el) {
    var hay = ((el.getAttribute('class') || '') + ' ' +
      (el.getAttribute('id') || '')).toLowerCase();
    if (/carousel|slider|accordion|faq|testimonial|pricing|steps|logos|cta|hero|banner|form|quote|gallery|features|services|map|location|blog|guide|reviews|areas|journey|trust|badge|stories|video/.test(hay)) {
      return true;
    }
    return !!(el.querySelector &&
      el.querySelector('form,details'));
  }

  function bandSignal(kid, parentBg, repeatedSig) {
    if (typeof isElementorTopLevel === 'function' &&
        isElementorTopLevel(kid)) {
      return 'Elementor top-level container/section boundary';
    }
    if (['SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'NAV', 'ASIDE']
        .indexOf(kid.tagName) !== -1) return 'semantic band element';
    var bg = bandBackground(kid);
    if (bg && bg !== parentBg) return 'background change';
    if (patternSignal(kid)) return 'content pattern change';
    if (!repeatedSig && hasHeadingDescendant(kid)) {
      return 'heading-led content group';
    }
    return null;
  }

  /* PF7-053 Elementor-built pages: top-level Elementor
   * containers/sections are section boundaries by
   * construction. Their signatures repeat (every e-con
   * looks alike), which suppressed heading signals and
   * left one giant section on globaltransport.info. */
  function classTokens(el) {
    return String((el && el.getAttribute &&
      el.getAttribute('class')) || '').toLowerCase()
      .split(/\s+/).filter(Boolean);
  }
  function isElementorWrapper(el) {
    var t = classTokens(el);
    return t.indexOf('elementor') !== -1 ||
      t.indexOf('elementor-inner') !== -1 ||
      (el.getAttribute &&
        el.getAttribute('data-elementor-type') ===
          'wp-page');
  }
  function isElementorTopLevel(el) {
    var t = classTokens(el);
    var top = t.indexOf('elementor-top-section') !== -1 ||
      t.indexOf('elementor-section') !== -1 ||
      (t.indexOf('e-con') !== -1 &&
        t.indexOf('e-parent') !== -1) ||
      t.indexOf('e-con-full') !== -1;
    if (!top) return false;
    var parent = el.parentNode;
    return !parent || isElementorWrapper(parent) ||
      ['MAIN', 'BODY', 'ARTICLE'].indexOf(
        parent.tagName) !== -1 ||
      classTokens(parent).indexOf('elementor') !== -1;
  }
  function splitDecision(el, kids) {
    if (['HEADER', 'FOOTER', 'NAV', 'ASIDE'].indexOf(el.tagName) !== -1) {
      return null;
    }
    var role = el.getAttribute('role');
    if (role === 'banner' || role === 'contentinfo' ||
        role === 'navigation') return null;
    if (['DIV', 'SECTION', 'ARTICLE', 'MAIN'].indexOf(el.tagName) === -1) {
      return null;
    }
    if (ownTextRaw(el)) return null;
    var parentRect = bandRect(el);
    var parentBg = bandBackground(el);
    if (kids.length === 1) {
      var only = kids[0];
      var onlyRect = bandRect(only);
      var covers = parentRect.height > 0 && onlyRect.height > 0
        ? onlyRect.height >= parentRect.height * 0.85 : true;
      if (!covers) return null;
      /* Descend only toward real bands: a landmark, or a child that
       * itself splits into bands. A boxed inner container (max-width
       * content column) is part of its band, never a root. */
      if (only.tagName === 'HEADER' || only.tagName === 'FOOTER') {
        return [{ el: only, signal: 'single-child wrapper descended' }];
      }
      var inner = splitDecision(only, bandKids(only));
      if (inner && inner.length >= 2) {
        return [{ el: only, signal: 'single-child wrapper descended' }];
      }
      return null;
    }
    if (kids.length < 2) return null;
    /* Elementor page wrapper: descend and split at
     * top-level Elementor containers/sections. */
    var elKids = kids.filter(isElementorTopLevel);
    if ((isElementorWrapper(el) || elKids.length >= 2) &&
        elKids.length >= 2 &&
        elKids.length >= Math.ceil(kids.length / 2)) {
      return kids.map(function (kid) {
        return { el: kid, signal:
          isElementorTopLevel(kid)
            ? 'Elementor top-level container/section ' +
              'boundary'
            : 'page wrapper child band' };
      });
    }
    var signatures = {};
    kids.forEach(function (kid) {
      var sig = rootSignature(kid);
      signatures[sig] = (signatures[sig] || 0) + 1;
    });
    var meaningful = 0;
    var signals = kids.map(function (kid) {
      var rect = bandRect(kid);
      if (rect.height >= 60 || rect.height === 0) meaningful++;
      return bandSignal(kid, parentBg,
        signatures[rootSignature(kid)] >= 3);
    });
    var signalled = signals.filter(Boolean).length;
    if (signalled < 2 || signalled < Math.ceil(meaningful / 2)) {
      return null;
    }
    if (parentRect.width > 0 && parentRect.height > 0) {
      var wide = 0;
      var kidHeight = 0;
      var lastTop = -Infinity;
      var stacked = true;
      kids.forEach(function (kid) {
        var rect = bandRect(kid);
        if (rect.width >= parentRect.width * 0.55) wide++;
        kidHeight += rect.height;
        if (rect.top < lastTop - 4) stacked = false;
        lastTop = Math.max(lastTop, rect.top);
      });
      if (!stacked || wide < Math.ceil(kids.length * 0.7)) return null;
      if (kidHeight < parentRect.height * 0.55) return null;
    }
    return kids.map(function (kid, i) {
      return { el: kid, signal: signals[i] };
    });
  }

  function expandBandRoots(entries, depth) {
    if (depth > 8) return entries;
    var out = [];
    var changed = false;
    entries.forEach(function (entry) {
      var split = splitDecision(entry.el, bandKids(entry.el));
      if (!split) { out.push(entry); return; }
      changed = true;
      split.forEach(function (part) {
        out.push({ el: part.el,
          splitBasis: part.signal
            ? 'band boundary: ' + part.signal : null });
      });
    });
    return changed ? expandBandRoots(out, depth + 1) : out;
  }


  /* PF7-009 merge + overlay rules. A real scan found 29 sections:
   * main bands named correctly, but 7 card-groups split out as
   * their own sections, 6 unnamed fragments, and a Notifications
   * toast counted as a section. Rules: a band that is only a
   * card-group/row of similar cards with no own h1/h2 heading and
   * the same effective background as the previous section merges
   * into it as components; an unnamed small fragment (no heading,
   * no pattern signal, small height, same background) merges into
   * its neighbour; heading-led or background-change bands stay
   * sections even when they contain cards. Overlay/toast/
   * notification elements are never sections. */
  function overlayExclusion(el) {
    if (!el || !el.getAttribute || !el.tagName) return null;
    if (['HEADER', 'FOOTER', 'NAV', 'MAIN', 'BODY', 'HTML']
        .indexOf(el.tagName) !== -1) return null;
    var role = (el.getAttribute('role') || '').toLowerCase();
    if (['banner', 'contentinfo', 'navigation', 'main']
        .indexOf(role) !== -1) return null;
    var hay = ((el.getAttribute('class') || '') + ' ' +
      (el.getAttribute('id') || '')).toLowerCase();
    /* PF7-053: WordPress admin bar, Angie AI panel and
     * Elementor editor chrome are overlays on a logged-in
     * page, never page sections (GT scan made 'Angie'
     * Section 1 and merged the homepage into it). */
    if (/(^|[\s_-])(wpadminbar|wp-toolbar|admin-bar|angie|elementor-editor|elementor-panel|elementor-navigator|elementor-mode-switcher)([\s_-]|$)/.test(hay) ||
        /angie-(ai|panel|chat|widget|launcher)/.test(hay)) {
      return 'admin/AI editor overlay (WordPress admin ' +
        'bar, Angie or Elementor editor chrome), not ' +
        'page content';
    }
    var pattern = /notification|toast|snackbar|notify/.test(hay);
    var exactContainer =
      /(^|[-_\s])notifications?($|[-_\s])/.test(hay);
    var ariaLive = el.getAttribute('aria-live');
    var toastRole = ['alert', 'status', 'log'].indexOf(role) !== -1;
    var position = '';
    try {
      position = window.getComputedStyle(el).position || '';
    } catch (e) { position = ''; }
    var fixed = position === 'fixed';
    if (exactContainer) {
      return 'notification container is an overlay, not page content';
    }
    if (pattern && (fixed || ariaLive || toastRole)) {
      return 'toast/notification overlay (' +
        (fixed ? 'fixed position' : ariaLive ? 'aria-live region'
          : 'role ' + role) + '), not page content';
    }
    if (toastRole && fixed) {
      return 'fixed role=' + role + ' overlay, not page content';
    }
    if (ariaLive && fixed) {
      return 'fixed aria-live overlay, not page content';
    }
    return null;
  }

  function excludedOverlayRoots() {
    var out = [];
    var body = document.body;
    if (!body) return out;
    function scan(parent) {
      for (var i = 0; i < parent.children.length; i++) {
        var child = parent.children[i];
        if (SKIP_TAGS[child.tagName] || isPixelForgeUI(child)) {
          continue;
        }
        if (child.tagName === 'MAIN' ||
            child.getAttribute('role') === 'main') {
          scan(child);
          continue;
        }
        var reason = overlayExclusion(child);
        if (reason) {
          out.push({ selector_evidence: selectorPath(child),
            reason: reason, evidence: 'Inferred' });
        }
      }
    }
    scan(body);
    return out;
  }

  function hasOwnHeading(el) {
    return !!(el.querySelector && el.querySelector('h1,h2'));
  }

  function effectiveBackground(el) {
    var node = el;
    while (node && node.tagName && node.tagName !== 'BODY') {
      var bg = bandBackground(node);
      if (bg) return bg;
      node = node.parentNode;
    }
    return '';
  }

  function isCardGroupOnly(el) {
    if (hasOwnHeading(el)) return false;
    var cardCount = 0;
    (function walk(node, depth) {
      if (depth > 3 || cardCount >= 3) return;
      for (var i = 0; i < node.children.length; i++) {
        var kid = node.children[i];
        var tokens = (kid.getAttribute('class') || '')
          .toLowerCase().split(/\s+/).filter(Boolean);
        if (tokens.some(function (t) {
              return t === 'card' || /-card$/.test(t);
            })) cardCount++;
        walk(kid, depth + 1);
      }
    })(el, 0);
    if (cardCount >= 3) return true;
    var repeated = false;
    [el].concat(bandKids(el)).forEach(function (node) {
      if (repeated) return;
      var counts = {};
      bandKids(node).forEach(function (kid) {
        if (bandRect(kid).height < 60) return;
        var sig = rootSignature(kid);
        counts[sig] = (counts[sig] || 0) + 1;
        if (counts[sig] >= 3) repeated = true;
      });
    });
    return repeated;
  }

  function mergeReasonFor(el, prevGroup) {
    if (!prevGroup) return null;
    if (['HEADER', 'FOOTER', 'NAV', 'ASIDE', 'MAIN']
        .indexOf(el.tagName) !== -1) return null;
    var prevEl = prevGroup.els[prevGroup.els.length - 1];
    if (['HEADER', 'FOOTER', 'NAV'].indexOf(prevEl.tagName) !== -1) {
      return null;
    }
    if (hasOwnHeading(el)) return null;
    if (effectiveBackground(el) !==
        effectiveBackground(prevGroup.el)) return null;
    var rect = bandRect(el);
    var prevRect = bandRect(prevEl);
    if (rect.height > 0 && prevRect.height > 0) {
      var gap = rect.top - (prevRect.top + prevRect.height);
      if (gap > 200 || gap < -50) return null;
    }
    if (isCardGroupOnly(el)) {
      return 'card-group with no own heading and the same ' +
        'background as the section above: merged into it as ' +
        'components, not a separate section';
    }
    var hay = ((el.getAttribute('class') || '') + ' ' +
      (el.getAttribute('id') || '')).toLowerCase();
    if (rect.height > 0 && rect.height <= 140 &&
        ['SECTION', 'ARTICLE'].indexOf(el.tagName) === -1 &&
        !/carousel|slider|accordion|faq|cta|hero|banner|map|form|quote/.test(hay) &&
        !(el.querySelector && el.querySelector('form,details'))) {
      return 'unnamed small fragment with no heading and the ' +
        'same background as its neighbour: merged into the ' +
        'section above';
    }
    return null;
  }

  function mergeSectionEntries(entries) {
    var groups = [];
    entries.forEach(function (entry) {
      var prev = groups.length ? groups[groups.length - 1] : null;
      var reason = mergeReasonFor(entry.el, prev);
      if (reason && prev) {
        prev.els.push(entry.el);
        prev.merged.push({ selector_evidence: selectorPath(entry.el),
          reason: reason });
        return;
      }
      groups.push({ el: entry.el, els: [entry.el],
        splitBasis: entry.splitBasis || null, merged: [] });
    });
    return groups;
  }

  function entryUnionRect(entry) {
    var els = (entry && entry.els) || [entry && entry.el];
    var left = Infinity, top = Infinity;
    var right = -Infinity, bottom = -Infinity;
    els.forEach(function (el) {
      if (!el) return;
      var r = el.getBoundingClientRect();
      left = Math.min(left, r.left || 0);
      top = Math.min(top, r.top || 0);
      right = Math.max(right, (r.left || 0) + (r.width || 0));
      bottom = Math.max(bottom, (r.top || 0) + (r.height || 0));
    });
    if (!isFinite(left)) {
      return { left: 0, top: 0, width: 0, height: 0 };
    }
    return { left: left, top: top, width: right - left,
      height: bottom - top };
  }

  function sectionRootEntries() {
    var roots = [];
    var body = document.body;
    if (!body) return [];
    for (var i = 0; i < body.children.length; i++) {
      var child = body.children[i];
      if (SKIP_TAGS[child.tagName]) continue;
      if (isPixelForgeUI(child)) continue;
      if (child.tagName === 'MAIN' || child.getAttribute('role') === 'main') {
        for (var j = 0; j < child.children.length; j++) {
          if (!SKIP_TAGS[child.children[j].tagName] &&
              !isPixelForgeUI(child.children[j]) &&
              !overlayExclusion(child.children[j])) {
            roots.push({ el: child.children[j], splitBasis: null });
          }
        }
      } else if (!overlayExclusion(child)) {
        roots.push({ el: child, splitBasis: null });
      }
    }
    roots = mergeSectionEntries(expandBandRoots(roots, 0));

    var signatureCounts = {};
    roots.forEach(function (entry) {
      var sig = rootSignature(entry.el);
      signatureCounts[sig] = (signatureCounts[sig] || 0) + 1;
    });
    var group = 0;
    var prevInfo = null;
    return roots.map(function (entry, index) {
      var root = entry.el;
      var tag = root.tagName.toLowerCase();
      var hay = ((root.getAttribute('class') || '') + ' ' +
        (root.getAttribute('id') || '')).toLowerCase();
      var rect = entryUnionRect(entry);
      var bg = effectiveBackground(root);
      var headingEl = root.querySelector
        ? root.querySelector('h1,h2') : null;
      var headingText = headingEl
        ? (headingEl.textContent || '').trim() : '';
      /* PF7-016 section confidence scoring (external evaluation
       * P0): evidence weights, hierarchical Level 1 vs Level 2.
       * Card/carousel/accordion/grid groups are Level 2 content
       * groups and never become Level 1 sections on their own
       * evidence alone. */
      var weights = [];
      function addWeight(signal, weight, detail) {
        weights.push({ signal: signal, weight: weight,
          detail: detail });
      }
      var semantic = ['header', 'footer', 'section', 'article',
        'nav', 'aside', 'main'].indexOf(tag) !== -1 ||
        !!root.getAttribute('role');
      if (semantic) {
        addWeight('semantic-boundary', 0.34,
          'semantic <' + tag + '> root' +
          (root.getAttribute('role')
            ? ' with role ' + root.getAttribute('role') : ''));
      }
      var bgTransition = !!(prevInfo && bg && prevInfo.bg &&
        bg !== prevInfo.bg);
      if (bgTransition) {
        addWeight('background-transition', 0.26,
          'full-width background changes from the section above');
      }
      var viewportW = (window.innerWidth || 0);
      var distinctBlock = rect.height >= 40 &&
        (entry.splitBasis || !viewportW ||
          rect.width >= viewportW * 0.85);
      if (distinctBlock) {
        addWeight('distinct-visual-block', 0.2,
          'distinct full-width visual block' +
          (entry.splitBasis ? ' (' + entry.splitBasis + ')' : ''));
      }
      var gapAbove = prevInfo
        ? rect.top - (prevInfo.rect.top + prevInfo.rect.height)
        : null;
      if (!prevInfo || (gapAbove !== null && gapAbove >= 16)) {
        addWeight('vertical-separation', 0.08,
          prevInfo ? 'vertical separation ' +
            Math.round(gapAbove) + 'px from the section above'
            : 'first block on the page');
      }
      if (headingText && (!prevInfo ||
          headingText !== prevInfo.headingText)) {
        addWeight('heading-change', 0.08,
          'led by its own heading');
      }
      if (/header|masthead|footer|hero|banner|section/.test(hay)) {
        addWeight('class-id-keyword', 0.04,
          'class/id keyword suggests a section boundary');
      }
      var score = weights.reduce(function (sum, w) {
        return sum + w.weight;
      }, 0);
      var level2Only = !hasOwnHeading(root) &&
        (isCardGroupOnly(root) ||
          /carousel|slider|accordion|faq|grid/.test(hay) ||
          !!(root.querySelector &&
            root.querySelector('details')));
      var strongEvidence = semantic && bgTransition;
      if (level2Only && !strongEvidence && score > 0.45) {
        score = 0.45;
        weights.push({ signal: 'level-2-cap', weight: 0,
          detail: 'card/carousel/accordion/grid group with no ' +
            'own heading is a Level 2 content group; capped ' +
            'below section confidence without strong evidence' });
      }
      score = Math.round(Math.min(0.97, score) * 100) / 100;
      var candidate = score < 0.6;
      var basis = weights.map(function (w) {
        return w.detail + ' (+' + w.weight.toFixed(2) + ')';
      });
      var repeated = signatureCounts[rootSignature(root)] >= 3;
      var kind = semantic ? 'semantic'
        : /header|masthead|footer|hero|banner/.test(hay)
          ? 'keyword'
        : headingText ? 'heading-led'
        : repeated ? 'repeated-block'
        : entry.splitBasis ? 'band' : 'generic';
      if (kind === 'repeated-block') {
        basis.unshift('one of ' +
          signatureCounts[rootSignature(root)] +
          ' repeated top-level blocks with the same signature');
      }
      (entry.merged || []).forEach(function (m) {
        basis.push('merged band ' + m.selector_evidence + ': ' +
          m.reason);
      });
      if (headingText || semantic) group++;
      var boundary = {
        kind: kind,
        confidence: score,
        score: score,
        candidate: candidate,
        review_status: candidate ? 'need-review'
          : 'high-confidence',
        hierarchy_level: level2Only && !strongEvidence
          ? 'level-2-content-group-candidate' : 'level-1-section',
        evidence_weights: weights,
        confidence_level: confidenceLevel('Inferred',
          { heuristic: score }),
        basis: basis,
        group: Math.max(1, group),
        evidence: 'Inferred'
      };
      if (candidate) {
        boundary.correction_path =
          'Candidate section (score ' + score + '): verify ' +
          'visually against the source; it may be a Level 2 ' +
          'content group inside the neighbouring section. ' +
          'Use Capture Section (picker, ArrowUp/ArrowDown) ' +
          'to override this root.';
      }
      prevInfo = { rect: rect, bg: bg,
        headingText: headingText };
      return { el: root, els: entry.els || [root],
        merged: entry.merged || [], index: index,
        boundary: boundary };
    });
  }

  function sectionRoots() {
    return sectionRootEntries().map(function (entry) { return entry.el; });
  }

  /* ------------------------------------------------------------------ */
  function buildTokens(flat, sections) {
    return buildDesignTokens(flat, sections);
  }

  /* ------------------------------------------------------------------ */
  /* Phase 2 Groups E/F/G page-side measurement.                         */
  /*                                                                     */
  /* Roots plus key components (owner decision D5, capped in             */
  /* responsive.js at 300 total) are re-measured per test width. Only    */
  /* geometry and computed style are read: never form values, never      */
  /* text content beyond a length class, never declaration values in     */
  /* authored-media extraction, and no network call is ever made (G5).   */
  /* Measurement clicks/submits/opens nothing; auto-menu toggle      */
  /* clicking lives in its own modes below, toggle only.              */
  /* ------------------------------------------------------------------ */
  var RESPONSIVE_CHILD_POSITIONS_CAP = 24;
  var RESPONSIVE_STICKY_SCAN_CAP = 2000;
  var RESPONSIVE_STICKY_CAP = 50;
  var AUTHORED_SHEET_CAP = 200;
  var AUTHORED_RULE_SCAN_CAP = 20000;
  var AUTHORED_MEDIA_RECORD_CAP = 500;

  function textLengthClass(length) {
    if (!length) return 'empty';
    if (length <= 20) return 'short';
    if (length <= 60) return 'medium';
    if (length <= 150) return 'long';
    return 'very-long';
  }

  /* Privacy-safe content fingerprint (E2): length class, child count
   * and a hash of those structural facts only. The text itself, and
   * any form value, never enters the fingerprint. */
  function fingerprintHash(parts) {
    var text = parts.join('|');
    var hash = 2166136261;
    for (var i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 'fnv1a-' + (hash >>> 0).toString(16);
  }

  function fingerprintOfElement(el) {
    var lengthClass = textLengthClass(ownTextRaw(el).length);
    var childCount = el.children ? el.children.length : 0;
    /* Descendant structure signature (tag + text length class +
     * child count, capped) distinguishes same-length siblings
     * like cards without hashing any text content. */
    var signature = [];
    (function walk(node, depth) {
      if (depth > 4 || signature.length >= 30) return;
      var kids = node.children || [];
      for (var i = 0; i < kids.length &&
          signature.length < 30; i++) {
        var kid = kids[i];
        signature.push(kid.tagName.toLowerCase() + ':' +
          textLengthClass(ownTextRaw(kid).length) + ':' +
          Math.min(kid.children ? kid.children.length : 0, 50));
        walk(kid, depth + 1);
      }
    })(el, 0);
    return {
      text_length_class: lengthClass,
      child_count: childCount,
      hash: fingerprintHash([el.tagName.toLowerCase(), lengthClass,
        String(Math.min(childCount, 50)),
        classNamesOf(el).slice().sort().join(','),
        signature.join(';')]),
      evidence: 'Inferred',
      basis: 'tag, own-text length class, child count, class ' +
        'names and descendant structure signature only; no text ' +
        'content or form value is hashed or stored'
    };
  }

  function classNamesOf(el) {
    var attr = el.getAttribute ? el.getAttribute('class') : null;
    if (!attr) return [];
    return attr.split(/\s+/).filter(Boolean).filter(function (name) {
      return !suspiciousAttrValue(name);
    }).slice(0, 12);
  }

  /* Visibility mechanism (E3): display none (self or ancestor),
   * visibility hidden, zero-size and removed-from-DOM are distinct
   * records, never collapsed into one "missing". */
  function visibilityOf(el, cs, rect) {
    if (cs.display === 'none') {
      return { state: 'display-none', hidden_by: 'self' };
    }
    var node = el.parentNode;
    var hops = 0;
    while (node && node.tagName && node.tagName !== 'HTML' &&
        hops < 30) {
      try {
        if (window.getComputedStyle(node).display === 'none') {
          return { state: 'display-none', hidden_by: 'ancestor' };
        }
      } catch (e) { break; }
      node = node.parentNode;
      hops++;
    }
    if (cs.visibility === 'hidden' || cs.visibility === 'collapse') {
      return { state: 'visibility-hidden', hidden_by: 'self' };
    }
    if (rect.width === 0 && rect.height === 0) {
      return { state: 'zero-size', hidden_by: null };
    }
    return { state: 'visible', hidden_by: null };
  }

  function anchorOfElement(el) {
    return {
      selector_evidence: selectorPath(el),
      structural_path: selectorPath(el).replace(/#[^\s>:]+/g, ''),
      tag: el.tagName.toLowerCase(),
      role: roleGuess(el),
      class_names: classNamesOf(el),
      fingerprint: fingerprintOfElement(el)
    };
  }

  /* F1: root/key-component measure. The original 17 properties keep
   * their names and meanings (legacy merge contract); the rest of
   * the v4 section 7.2 set is additive. Bounded: one fixed property
   * list, no open-ended style dump (F6). */
  function measureElement(el) {
    var cs = window.getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    function side(name) { return cs.getPropertyValue(name) || ''; }
    var visibility = visibilityOf(el, cs, rect);
    return {
      width: round(rect.width),
      height: round(rect.height),
      x: round(rect.left + (window.scrollX || 0)),
      y: round(rect.top + (window.scrollY || 0)),
      padding_top: side('padding-top'),
      padding_right: side('padding-right'),
      padding_bottom: side('padding-bottom'),
      padding_left: side('padding-left'),
      margin_top: side('margin-top'),
      margin_right: side('margin-right'),
      margin_bottom: side('margin-bottom'),
      margin_left: side('margin-left'),
      gap: side('gap'),
      row_gap: side('row-gap'),
      column_gap: side('column-gap'),
      flex_direction: side('flex-direction'),
      flex_wrap: side('flex-wrap'),
      flex_grow: side('flex-grow'),
      flex_shrink: side('flex-shrink'),
      flex_basis: side('flex-basis'),
      font_size: side('font-size'),
      line_height: side('line-height'),
      letter_spacing: side('letter-spacing'),
      text_align: side('text-align'),
      display: side('display'),
      visibility: side('visibility'),
      visibility_state: visibility.state,
      hidden_by: visibility.hidden_by,
      opacity: side('opacity'),
      position: side('position'),
      top: side('top'),
      right: side('right'),
      bottom: side('bottom'),
      left: side('left'),
      z_index: side('z-index'),
      order: side('order'),
      justify_content: side('justify-content'),
      align_items: side('align-items'),
      align_self: side('align-self'),
      justify_self: side('justify-self'),
      grid_template_columns: side('grid-template-columns'),
      grid_template_rows: side('grid-template-rows'),
      min_width: side('min-width'),
      max_width: side('max-width'),
      min_height: side('min-height'),
      max_height: side('max-height'),
      overflow_x: side('overflow-x'),
      overflow_y: side('overflow-y'),
      box_sizing: side('box-sizing'),
      border_radius: side('border-radius'),
      border_top_left_radius: side('border-top-left-radius'),
      border_top_right_radius: side('border-top-right-radius'),
      border_bottom_right_radius: side('border-bottom-right-radius'),
      border_bottom_left_radius: side('border-bottom-left-radius'),
      background_size: side('background-size'),
      background_position: side('background-position'),
      object_fit: side('object-fit'),
      object_position: side('object-position')
    };
  }

  /* F2 raw basis: direct-child positions (Measured). Column/row
   * counts are derived from these in responsive.js and labelled
   * Inferred there; the positions themselves stay Measured. */
  function childrenPositionsOf(el) {
    var kids = el.children || [];
    var out = [];
    var limit = Math.min(kids.length,
      RESPONSIVE_CHILD_POSITIONS_CAP);
    for (var i = 0; i < limit; i++) {
      var kid = kids[i];
      if (isPixelForgeUI(kid)) continue;
      var cs = window.getComputedStyle(kid);
      var rect = kid.getBoundingClientRect();
      out.push({
        index: i,
        tag: kid.tagName.toLowerCase(),
        x: round(rect.left + (window.scrollX || 0)),
        y: round(rect.top + (window.scrollY || 0)),
        width: round(rect.width),
        height: round(rect.height),
        order: cs.getPropertyValue('order') || '0',
        display: cs.getPropertyValue('display') || '',
        visibility_state: visibilityOf(kid, cs, rect).state,
        evidence: 'Measured'
      });
    }
    return {
      children: out,
      child_count: kids.length,
      truncated_count: Math.max(0, kids.length - out.length),
      cap: RESPONSIVE_CHILD_POSITIONS_CAP
    };
  }

  /* F3: typography behaviour. Line count is height divided by the
   * computed line height where that is a pixel value (Inferred);
   * truncation is observed from scroll/client geometry plus the
   * computed text-overflow/white-space pair. No text is read. */
  function textMetricsOf(el, cs, rect) {
    var lineHeightPx = parsePx(cs.getPropertyValue('line-height'));
    var lineCount = null;
    if (lineHeightPx && lineHeightPx > 0 && rect.height > 0) {
      lineCount = Math.max(1, Math.round(rect.height / lineHeightPx));
    }
    var scrollWidth = typeof el.scrollWidth === 'number'
      ? el.scrollWidth : null;
    var clientWidth = typeof el.clientWidth === 'number'
      ? el.clientWidth : null;
    var scrollHeight = typeof el.scrollHeight === 'number'
      ? el.scrollHeight : null;
    var clientHeight = typeof el.clientHeight === 'number'
      ? el.clientHeight : null;
    var textOverflow = cs.getPropertyValue('text-overflow') || '';
    var lineClamp = cs.getPropertyValue('-webkit-line-clamp') ||
      cs.getPropertyValue('line-clamp') || '';
    var whiteSpace = cs.getPropertyValue('white-space') || '';
    var overflowX = cs.getPropertyValue('overflow-x') || '';
    var truncated = false;
    var mechanism = null;
    if (textOverflow === 'ellipsis' && scrollWidth !== null &&
        clientWidth !== null && scrollWidth > clientWidth + 1) {
      truncated = true;
      mechanism = 'ellipsis';
    } else if ((overflowX === 'hidden' || overflowX === 'clip') &&
        scrollWidth !== null && clientWidth !== null &&
        scrollWidth > clientWidth + 1) {
      truncated = true;
      mechanism = 'clipped-overflow';
    }
    return {
      font_size: cs.getPropertyValue('font-size') || '',
      line_height: cs.getPropertyValue('line-height') || '',
      letter_spacing: cs.getPropertyValue('letter-spacing') || '',
      text_align: cs.getPropertyValue('text-align') || '',
      line_count: lineCount,
      line_count_evidence: lineCount === null
        ? 'Not Detected' : 'Inferred',
      line_count_basis: lineCount === null
        ? 'computed line height is not a pixel value or the box ' +
          'has no height at this width'
        : 'rendered height divided by computed line height',
      text_length_class: textLengthClass(ownTextRaw(el).length),
      truncation: {
        detected: truncated,
        mechanism: mechanism,
        text_overflow: textOverflow,
        line_clamp: lineClamp && lineClamp !== 'none'
          ? lineClamp : null,
        white_space: whiteSpace,
        evidence: 'Measured'
      },
      scroll_width: scrollWidth,
      client_width: clientWidth,
      scroll_height: scrollHeight,
      client_height: clientHeight,
      evidence: 'Measured'
    };
  }

  /* F4: image/media layout evidence only (asset records stay
   * Phase 5). currentSrc passes the D5 URL policy via trackedUrl. */
  function mediaMeasureOf(el, cs, rect) {
    var tag = el.tagName;
    var imgEl = tag === 'IMG' ? el
      : (tag === 'PICTURE' && el.querySelector
        ? el.querySelector('img') : null);
    var mediaEl = imgEl || (tag === 'VIDEO' ? el : null);
    if (!mediaEl && tag !== 'PICTURE') return null;
    var currentSrc = mediaEl
      ? trackedUrl(mediaEl.currentSrc || '') : '';
    var candidateClass = 'not-detected';
    if (currentSrc.indexOf('data:') === 0) candidateClass = 'data-uri';
    else if (currentSrc === 'blob:') candidateClass = 'blob';
    else if (currentSrc) {
      try {
        var parsed = new URL(currentSrc, window.location.href);
        candidateClass = parsed.origin ===
            new URL(window.location.href).origin
          ? 'same-origin' : 'cross-origin';
      } catch (e) { candidateClass = 'relative'; }
    }
    var descriptor = null;
    if (imgEl && imgEl.getAttribute) {
      var candidates = parseSrcset(imgEl.getAttribute('srcset') || '');
      for (var i = 0; i < candidates.length; i++) {
        if (candidates[i].url && currentSrc &&
            candidates[i].url === currentSrc) {
          descriptor = candidates[i].descriptor || null;
          break;
        }
      }
    }
    return {
      kind: tag === 'VIDEO' ? 'video' : 'image',
      rendered_width: round(rect.width),
      rendered_height: round(rect.height),
      aspect_ratio: rect.height > 0
        ? round(rect.width / rect.height) : null,
      intrinsic_width: mediaEl &&
          typeof mediaEl.naturalWidth === 'number'
        ? mediaEl.naturalWidth
        : (mediaEl && typeof mediaEl.videoWidth === 'number'
          ? mediaEl.videoWidth : null),
      intrinsic_height: mediaEl &&
          typeof mediaEl.naturalHeight === 'number'
        ? mediaEl.naturalHeight
        : (mediaEl && typeof mediaEl.videoHeight === 'number'
          ? mediaEl.videoHeight : null),
      object_fit: cs.getPropertyValue('object-fit') || '',
      object_position: cs.getPropertyValue('object-position') || '',
      current_src: currentSrc,
      current_src_class: candidateClass,
      candidate_descriptor: descriptor,
      evidence: 'Measured',
      note: 'Layout evidence only; asset records and downloads ' +
        'stay Phase 5. URL passed the D5 privacy policy.'
    };
  }

  function queryBySelectorEvidence(selector) {
    if (!selector || selector.indexOf('>> shadow') !== -1) {
      return { el: null, error: 'shadow-dom-selector' };
    }
    try {
      return { el: document.querySelector(selector), error: null };
    } catch (e) {
      return { el: null, error: 'invalid-selector: ' + e.message };
    }
  }

  /* E2 page side: re-find one selected component. The selector is
   * tried first; when the element found there carries a different
   * fingerprint (siblings reordered or duplicated), a bounded
   * fingerprint search inside the component's root looks for the
   * unique element that still matches. Ambiguity is reported, never
   * resolved by guessing. */
  function measureKeyComponent(descriptor) {
    descriptor = descriptor || {};
    var base = {
      key_id: descriptor.key_id || null,
      component_id: descriptor.component_id || null,
      section_id: descriptor.section_id || null,
      root_index: descriptor.root_index !== undefined
        ? descriptor.root_index : null,
      is_root: !!descriptor.is_root,
      type: descriptor.type || null,
      tag: descriptor.tag || null,
      role: descriptor.role || null,
      selection_reasons: descriptor.selection_reasons || [],
      expected_selector_evidence:
        descriptor.selector_evidence || null,
      evidence: 'Measured',
      confidence_level: 'Medium'
    };
    var found = queryBySelectorEvidence(descriptor.selector_evidence);
    if (found.error) {
      base.present = false;
      base.visibility_state = 'not-detected';
      base.evidence = 'Not Detected';
      base.confidence_level = 'Not Detected';
      base.reason = found.error === 'shadow-dom-selector'
        ? 'Selector evidence crosses a shadow boundary; the ' +
          'component cannot be re-found from the document at ' +
          'this width.'
        : 'Selector evidence could not be queried at this width (' +
          found.error + ').';
      return base;
    }
    var el = found.el;
    var matchedVia = 'selector';
    var expectedHash = descriptor.anchor &&
      descriptor.anchor.fingerprint &&
      descriptor.anchor.fingerprint.hash;
    function fingerprintMatches(candidate) {
      if (!expectedHash) return true;
      return fingerprintOfElement(candidate).hash === expectedHash;
    }
    if (el && descriptor.tag &&
        el.tagName.toLowerCase() !== descriptor.tag) {
      el = null;
      matchedVia = 'selector-tag-mismatch';
    }
    if (!el || !fingerprintMatches(el)) {
      /* Bounded fingerprint search inside the root (or body). */
      var scope = null;
      if (descriptor.root_selector_evidence) {
        scope = queryBySelectorEvidence(
          descriptor.root_selector_evidence).el;
      }
      if (!scope) scope = document.body;
      var matches = [];
      var scanned = 0;
      if (scope && descriptor.tag && expectedHash) {
        var pool = [];
        try {
          pool = scope.querySelectorAll(descriptor.tag) || [];
        } catch (e) { pool = []; }
        for (var i = 0; i < pool.length && scanned < 300; i++) {
          scanned++;
          if (pool[i] === el) continue;
          if (isPixelForgeUI(pool[i])) continue;
          if (fingerprintMatches(pool[i])) matches.push(pool[i]);
          if (matches.length > 1) break;
        }
      }
      if (matches.length === 1) {
        el = matches[0];
        matchedVia = 'fingerprint-search';
      } else if (matches.length > 1) {
        base.present = false;
        base.visibility_state = 'not-detected';
        base.identity_status = 'ambiguous';
        base.evidence = 'Not Detected';
        base.confidence_level = 'Not Detected';
        base.reason = 'More than one element inside the root ' +
          'matches this component fingerprint at this width; ' +
          'identity is ambiguous and no measurement was merged.';
        base.candidates_scanned = scanned;
        return base;
      } else if (!el) {
        base.present = false;
        base.visibility_state = 'removed-from-dom';
        base.hidden_by = null;
        base.reason = 'The selected component was not found in ' +
          'the document at this width; it is recorded as ' +
          'removed from the DOM (or never rendered at this ' +
          'width), not as an identity failure.';
        return base;
      }
      /* else: selector found an element whose fingerprint differs
       * and no unique match exists; return it with its real anchors
       * so the merge counts an identity mismatch and skips it. */
    }
    var cs = window.getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    var visibility = visibilityOf(el, cs, rect);
    base.present = true;
    base.matched_via = matchedVia;
    base.selector_evidence = selectorPath(el);
    base.anchor = anchorOfElement(el);
    base.tag = el.tagName.toLowerCase();
    base.role = roleGuess(el);
    base.visibility_state = visibility.state;
    base.hidden_by = visibility.hidden_by;
    base.measure = measureElement(el);
    base.children_positions = childrenPositionsOf(el);
    base.text_metrics = textMetricsOf(el, cs, rect);
    var media = mediaMeasureOf(el, cs, rect);
    if (media) base.media_measure = media;
    base.width_ratio = window.innerWidth > 0
      ? round(rect.width / window.innerWidth) : null;
    return base;
  }

  function measureKeyComponents(descriptors) {
    return (descriptors || []).map(measureKeyComponent);
  }

  /* F5: page-level geometry at one tested width. Overflow is
   * reported as observed behaviour with its amount; no element is
   * blamed without evidence. */
  function responsivePageGeometry(rootEntries) {
    var docEl = document.documentElement || {};
    var innerWidth = window.innerWidth || 0;
    var innerHeight = window.innerHeight || 0;
    var documentWidth = Math.max(innerWidth, docEl.scrollWidth || 0,
      (document.body && document.body.scrollWidth) || 0);
    var documentHeight = Math.max(innerHeight,
      docEl.scrollHeight || 0,
      (document.body && document.body.scrollHeight) || 0);
    var overflowAmount = Math.max(0, documentWidth - innerWidth);
    var roots = rootEntries || sectionRootEntries();
    var contentMaxWidth = null;
    var gutterLeft = null;
    var gutterRight = null;
    var headerHeight = null;
    roots.forEach(function (entry) {
      var rect = entryUnionRect(entry);
      if (contentMaxWidth === null || rect.width > contentMaxWidth) {
        contentMaxWidth = round(rect.width);
      }
      var left = round(rect.left);
      var right = round(innerWidth - (rect.left + rect.width));
      if (gutterLeft === null || left < gutterLeft) gutterLeft = left;
      if (gutterRight === null || right < gutterRight) {
        gutterRight = right;
      }
      if (entry.el.tagName === 'HEADER' && headerHeight === null) {
        headerHeight = round(rect.height);
      }
    });
    var stickyFixed = [];
    var scanned = 0;
    var stickyTruncated = 0;
    var scanStatus = 'measured';
    try {
      var all = document.body
        ? document.body.querySelectorAll('*') : [];
      for (var i = 0; i < all.length &&
          scanned < RESPONSIVE_STICKY_SCAN_CAP; i++) {
        scanned++;
        var el = all[i];
        if (isPixelForgeUI(el)) continue;
        var position = window.getComputedStyle(el)
          .getPropertyValue('position');
        if (position === 'sticky' || position === 'fixed') {
          if (stickyFixed.length < RESPONSIVE_STICKY_CAP) {
            var cs = window.getComputedStyle(el);
            stickyFixed.push({
              selector_evidence: selectorPath(el),
              tag: el.tagName.toLowerCase(),
              position: position,
              top: cs.getPropertyValue('top') || '',
              bottom: cs.getPropertyValue('bottom') || '',
              evidence: 'Measured'
            });
          } else stickyTruncated++;
        }
      }
      if (all.length > scanned) {
        stickyTruncated += all.length - scanned;
      }
    } catch (e) {
      scanStatus = 'not-detected';
    }
    return {
      inner_width: innerWidth,
      inner_height: innerHeight,
      document_width: documentWidth,
      document_height: documentHeight,
      horizontal_overflow: {
        present: overflowAmount > 1,
        amount_px: round(overflowAmount),
        evidence: 'Measured',
        confidence_level: 'Medium',
        note: overflowAmount > 1
          ? 'Horizontal overflow observed at this test width; ' +
            'no element is blamed without evidence.'
          : 'No horizontal overflow observed at this test width.'
      },
      content_max_width: contentMaxWidth,
      gutters: { left: gutterLeft, right: gutterRight },
      header_height: headerHeight,
      header_height_evidence: headerHeight === null
        ? 'Not Detected' : 'Measured',
      sticky_fixed: stickyFixed,
      sticky_fixed_scan: {
        status: scanStatus,
        scanned: scanned,
        scan_cap: RESPONSIVE_STICKY_SCAN_CAP,
        stored_cap: RESPONSIVE_STICKY_CAP,
        truncated_count: stickyTruncated,
        evidence: scanStatus === 'measured'
          ? 'Measured' : 'Not Detected',
        reason: scanStatus === 'measured' ? null
          : 'Sticky/fixed scan could not run at this width.'
      },
      scroll_state: 'top-of-page (scroll 0,0)',
      evidence: 'Measured',
      confidence_level: 'Medium'
    };
  }

  /* G5 selector privacy: attribute-selector values are redacted
   * (they can carry tokens), url() never survives, and suspicious
   * identifiers are dropped. Query text gets the same treatment. */
  function redactSelectorText(selector) {
    if (!selector) return '';
    var out = String(selector).replace(
      /\[([^\]=~|^$*]+)([~|^$*]?=)("[^"]*"|'[^']*'|[^\]]*)\]/g,
      '[$1$2"[redacted]"]');
    out = out.replace(/url\([^)]*\)/gi, 'url("[redacted]")');
    if (suspiciousDeclValue(out)) return '[redacted-selector]';
    return out.slice(0, 300);
  }

  function redactQueryText(query) {
    if (!query) return '';
    var out = String(query).replace(/url\([^)]*\)/gi,
      'url("[redacted]")');
    if (/token|secret|password|api[-_]?key|session/i.test(out)) {
      return '[redacted-query]';
    }
    return out.slice(0, 500);
  }

  function stylesheetOriginClass(sheet) {
    var href = sheet && sheet.href ? String(sheet.href) : '';
    if (!href) return 'inline-or-style-element';
    try {
      var parsed = new URL(href, window.location.href);
      var here = new URL(window.location.href);
      return parsed.origin === here.origin
        ? 'same-origin' : 'cross-origin';
    } catch (e) {
      return 'unknown-origin';
    }
  }

  /* G1/G5: authored media/conditional extraction. Reads query text,
   * rule counts and example selectors only. Declaration values are
   * never read (rule.style is never touched), stylesheet URLs are
   * never fetched, and cross-origin sheets that refuse cssRules
   * access are counted Not Detected for their contents. */
  function extractAuthoredMedia(opts) {
    opts = opts || {};
    var rootFontSize = null;
    var rootFontBasis = 'not-detected';
    try {
      var computed = window.getComputedStyle(
        document.documentElement);
      rootFontSize = parsePx(computed.getPropertyValue('font-size'));
      if (rootFontSize) {
        rootFontBasis = 'computed font-size of the document ' +
          'element at extraction time';
      }
    } catch (e) { /* recorded below */ }
    var result = {
      status: 'captured',
      evidence: 'Source',
      confidence_level: 'Medium',
      viewport_width: window.innerWidth || null,
      state: 'top-of-page',
      root_font_size_px: rootFontSize,
      root_font_size_basis: rootFontBasis,
      sheets_total: 0,
      sheets_accessible: 0,
      sheets_inaccessible: 0,
      inaccessible_sheets: [],
      media_rules: [],
      conditional_rules: [],
      import_rules: [],
      caps: {
        sheet_cap: AUTHORED_SHEET_CAP,
        rule_scan_cap: AUTHORED_RULE_SCAN_CAP,
        media_record_cap: AUTHORED_MEDIA_RECORD_CAP,
        rules_scanned: 0,
        truncated_count: 0
      },
      privacy: {
        declaration_values_read: false,
        stylesheet_urls_fetched: false,
        example_selectors_redacted: true,
        note: 'Query text, rule counts and redacted example ' +
          'selectors only; no declaration value that could carry ' +
          'a secret is read, and no stylesheet URL is fetched.'
      }
    };
    var sheets;
    try {
      sheets = document.styleSheets || [];
    } catch (e) {
      result.status = 'not-detected';
      result.evidence = 'Not Detected';
      result.confidence_level = 'Not Detected';
      result.reason = 'document.styleSheets could not be read (' +
        e.message + '); authored media queries are Not Detected.';
      return result;
    }
    result.sheets_total = sheets.length;
    function exampleSelectors(rules, into) {
      for (var i = 0; i < rules.length && into.length < 3; i++) {
        var rule = rules[i];
        if (rule.selectorText) {
          var safe = redactSelectorText(rule.selectorText);
          if (into.indexOf(safe) === -1) into.push(safe);
        }
      }
    }
    function walkRules(rules, context, depth) {
      if (!rules || depth > 6) return;
      for (var i = 0; i < rules.length; i++) {
        if (result.caps.rules_scanned >= AUTHORED_RULE_SCAN_CAP) {
          result.caps.truncated_count++;
          continue;
        }
        result.caps.rules_scanned++;
        var rule = rules[i];
        var type = rule.type;
        var conditionText = rule.conditionText ||
          (rule.media && rule.media.mediaText) || null;
        /* Kind is decided from type/condition properties only;
         * rule.cssText is never read, because it would carry the
         * declaration values G5 forbids reading. */
        var isContainer = 'containerName' in rule;
        var isMedia = !isContainer &&
          (type === 4 || (conditionText && rule.cssRules && rule.media));
        var isSupports = !isContainer && !isMedia &&
          (type === 12 ||
            (conditionText && rule.cssRules && !rule.media));
        if (type === 3 || rule.href && rule.styleSheet !== undefined &&
            !rule.selectorText && !rule.cssRules) {
          result.import_rules.push({
            href: trackedUrl(rule.href || ''),
            media_text: redactQueryText(
              (rule.media && rule.media.mediaText) || ''),
            stylesheet_origin_class: context.origin_class,
            evidence: 'Source',
            note: '@import recorded, never fetched by PixelForge; ' +
              'its rules are read only when the browser already ' +
              'exposes them same-origin.'
          });
          if (rule.styleSheet) {
            var importedRules = null;
            try { importedRules = rule.styleSheet.cssRules; }
            catch (e) { importedRules = null; }
            if (importedRules) {
              walkRules(importedRules, {
                origin_class: stylesheetOriginClass(rule.styleSheet),
                sheet_index: context.sheet_index,
                nested_in: context.nested_in.concat(['@import'])
              }, depth + 1);
            } else {
              result.sheets_inaccessible++;
              result.inaccessible_sheets.push({
                origin_class: stylesheetOriginClass(rule.styleSheet),
                href: trackedUrl(rule.href || ''),
                evidence: 'Not Detected',
                confidence_level: 'Not Detected',
                reason: 'Imported stylesheet contents are not ' +
                  'accessible (cross-origin); counted Not ' +
                  'Detected, never guessed and never fetched.'
              });
            }
          }
          continue;
        }
        if (isContainer || isSupports) {
          result.conditional_rules.push({
            kind: isContainer ? 'container' : 'supports',
            condition_text: redactQueryText(conditionText || ''),
            container_name: rule.containerName || null,
            rule_count: rule.cssRules ? rule.cssRules.length : 0,
            stylesheet_origin_class: context.origin_class,
            sheet_index: context.sheet_index,
            nested_in: context.nested_in.slice(),
            evidence: 'Source',
            confidence_level: 'Medium',
            note: isContainer
              ? 'Container query: conditional on a container, ' +
                'not a viewport media query.'
              : 'Supports rule: feature condition, not a ' +
                'viewport media query.'
          });
          if (rule.cssRules) {
            walkRules(rule.cssRules, {
              origin_class: context.origin_class,
              sheet_index: context.sheet_index,
              nested_in: context.nested_in.concat([
                isContainer ? '@container' : '@supports'])
            }, depth + 1);
          }
          continue;
        }
        if (isMedia) {
          var examples = [];
          if (rule.cssRules) exampleSelectors(rule.cssRules, examples);
          if (result.media_rules.length <
              AUTHORED_MEDIA_RECORD_CAP) {
            result.media_rules.push({
              query_text: redactQueryText(conditionText || ''),
              rule_count: rule.cssRules ? rule.cssRules.length : 0,
              example_selectors: examples,
              stylesheet_origin_class: context.origin_class,
              sheet_index: context.sheet_index,
              nested_in: context.nested_in.slice(),
              evidence: 'Source',
              confidence_level: 'Medium'
            });
          } else {
            result.caps.truncated_count++;
          }
          if (rule.cssRules) {
            walkRules(rule.cssRules, {
              origin_class: context.origin_class,
              sheet_index: context.sheet_index,
              nested_in: context.nested_in.concat(['@media'])
            }, depth + 1);
          }
        }
      }
    }
    var sheetLimit = Math.min(sheets.length, AUTHORED_SHEET_CAP);
    if (sheets.length > sheetLimit) {
      result.caps.truncated_count += sheets.length - sheetLimit;
    }
    for (var s = 0; s < sheetLimit; s++) {
      var sheet = sheets[s];
      var originClass = stylesheetOriginClass(sheet);
      var rules = null;
      try {
        rules = sheet.cssRules;
      } catch (e) {
        result.sheets_inaccessible++;
        result.inaccessible_sheets.push({
          origin_class: originClass,
          href: sheet.href ? trackedUrl(sheet.href) : '',
          sheet_media_text: redactQueryText(
            (sheet.media && sheet.media.mediaText) || ''),
          evidence: 'Not Detected',
          confidence_level: 'Not Detected',
          reason: 'Stylesheet contents are not accessible ' +
            '(cross-origin cssRules access refused); counted ' +
            'Not Detected, never guessed and never fetched.'
        });
        continue;
      }
      if (!rules) continue;
      result.sheets_accessible++;
      /* A sheet-level media attribute (link media="...") is authored
       * evidence too. */
      var sheetMedia = sheet.media && sheet.media.mediaText;
      if (sheetMedia && sheetMedia !== 'all') {
        var sheetExamples = [];
        exampleSelectors(rules, sheetExamples);
        result.media_rules.push({
          query_text: redactQueryText(sheetMedia),
          rule_count: rules.length,
          example_selectors: sheetExamples,
          stylesheet_origin_class: originClass,
          sheet_index: s,
          nested_in: ['stylesheet-media-attribute'],
          evidence: 'Source',
          confidence_level: 'Medium'
        });
      }
      walkRules(rules, {
        origin_class: originClass, sheet_index: s, nested_in: []
      }, 0);
    }
    if (result.sheets_inaccessible > 0) {
      result.status = 'partial';
      result.confidence_level = 'Low';
      result.reason = result.sheets_inaccessible +
        ' stylesheet(s) were inaccessible (cross-origin); their ' +
        'media queries are Not Detected and thresholds from them ' +
        'cannot be confirmed as authored.';
    }
    if (result.caps.truncated_count > 0 &&
        result.status === 'captured') {
      result.status = 'partial';
      result.confidence_level = 'Low';
    }
    return result;
  }

  function measureSections(opts) {
    /* Root order/identity is the responsive merge contract (J5):
     * index matches section.root_index, and selector_evidence is the
     * E1 cross-pass anchor the merge can verify identity against.
     * Phase 2 D1: with {responsive:true} the result also carries
     * the exact test conditions the page reported (actual inner
     * width/height, device pixel ratio, scrollbar, scroll state),
     * so every measured value can be tied to its conditions. Groups
     * E/F add key-component measurements (when descriptors are
     * supplied), page geometry and the root set at this width.
     * The plain array form stays for legacy callers. Geometry and
     * computed style only; form values are never read here. */
    var entries = sectionRootEntries();
    var roots = entries.map(function (entry) {
      var measure = measureElement(entry.el);
      if (entry.els && entry.els.length > 1) {
        var union = entryUnionRect(entry);
        measure.width = round(union.width);
        measure.height = round(union.height);
        measure.x = round(union.left + (window.scrollX || 0));
        measure.y = round(union.top + (window.scrollY || 0));
      }
      return {
        index: entry.index,
        tag: entry.el.tagName.toLowerCase(),
        selector_evidence: selectorPath(entry.el),
        visibility_state: measure.visibility_state,
        hidden_by: measure.hidden_by,
        anchor: anchorOfElement(entry.el),
        merged_selector_evidence: (entry.merged || []).map(
          function (m) { return m.selector_evidence; }),
        measure: measure,
        children_positions: childrenPositionsOf(entry.el)
      };
    });
    if (opts && opts.responsive) {
      var out = {
        roots: roots,
        conditions: responsiveConditions(opts.requested_width),
        root_set: {
          count: roots.length,
          root_indices: roots.map(function (r) { return r.index; }),
          selector_evidence: roots.map(function (r) {
            return r.selector_evidence;
          }),
          evidence: 'Measured',
          confidence_level: 'Medium'
        },
        page_geometry: responsivePageGeometry(entries)
      };
      if (Array.isArray(opts.key_components)) {
        out.components = measureKeyComponents(opts.key_components);
      }
      return out;
    }
    return roots;
  }

  /* Phase 2 D1/D4 page-side conditions + scroll hygiene + settle
   * probe. These modes are responsive.js's page-side hands, the
   * same pattern as the Group P screenshot modes. */
  function responsiveConditions(requestedWidth) {
    var docEl = document.documentElement || {};
    var clientWidth = docEl.clientWidth;
    var scrollbarWidth = (typeof clientWidth === 'number' &&
        typeof window.innerWidth === 'number')
      ? Math.max(0, window.innerWidth - clientWidth) : null;
    return {
      requested_width: requestedWidth !== undefined
        ? requestedWidth : null,
      inner_width: window.innerWidth,
      inner_height: window.innerHeight,
      device_pixel_ratio: window.devicePixelRatio || 1,
      scrollbar_present: scrollbarWidth === null
        ? null : scrollbarWidth > 0,
      scrollbar_width: scrollbarWidth,
      scroll_x: round(window.scrollX || 0),
      scroll_y: round(window.scrollY || 0),
      document_width: Math.max(window.innerWidth || 0,
        docEl.scrollWidth || 0,
        (document.body && document.body.scrollWidth) || 0),
      document_height: Math.max(window.innerHeight || 0,
        docEl.scrollHeight || 0,
        (document.body && document.body.scrollHeight) || 0),
      visual_viewport_scale: (window.visualViewport &&
          typeof window.visualViewport.scale === 'number')
        ? window.visualViewport.scale : null
    };
  }

  function responsiveScrollSnapshot() {
    return {
      scroll_x: round(window.scrollX || 0),
      scroll_y: round(window.scrollY || 0),
      inner_width: window.innerWidth,
      inner_height: window.innerHeight
    };
  }

  async function responsivePrepare() {
    /* Defined scroll state for every measured width: top of page,
     * so sticky elements are measured in that stated state. */
    window.scrollTo(0, 0);
    return responsiveScrollSnapshot();
  }

  async function responsiveRestore(opts) {
    var snapshot = (opts && opts.snapshot) || {};
    window.scrollTo(snapshot.scroll_x || 0, snapshot.scroll_y || 0);
    return responsiveScrollSnapshot();
  }

  /* D3 settle probe: wait for fonts where available (bounded by
   * the caller's remaining budget), then report a layout signature
   * (document height + root boxes). responsive.js polls until two
   * consecutive signatures agree or its cap is hit. */
  async function responsiveSettleProbe(opts) {
    opts = opts || {};
    var fontsStatus = 'not-detected';
    try {
      if (document.fonts && document.fonts.ready) {
        var timeoutMs = opts.fonts_timeout_ms !== undefined
          ? opts.fonts_timeout_ms : 1000;
        var done = await Promise.race([
          Promise.resolve(document.fonts.ready)
            .then(function () { return true; },
              function () { return false; }),
          sleep(Math.max(0, timeoutMs))
            .then(function () { return false; })
        ]);
        fontsStatus = done ? 'ready' : 'timeout';
      }
    } catch (err) {
      fontsStatus = 'failed';
    }
    var docEl = document.documentElement || {};
    var documentHeight = Math.max(window.innerHeight || 0,
      docEl.scrollHeight || 0,
      (document.body && document.body.scrollHeight) || 0);
    var rootBoxes = sectionRootEntries().map(function (entry) {
      var rect = entryUnionRect(entry);
      return [entry.index, round(rect.left), round(rect.top),
        round(rect.width), round(rect.height)].join(':');
    });
    return {
      signature: documentHeight + '|' + rootBoxes.join('|'),
      document_height: documentHeight,
      root_boxes: rootBoxes,
      fonts_status: fontsStatus,
      conditions: responsiveConditions(opts.requested_width)
    };
  }

  /* Phase 2 B4 not-run record, present in every base capture so
   * not-run is distinguishable from failed/partial/complete
   * without guessing from a missing key. Shape mirrors
   * responsive.js responsiveNotRunRecord; a Node test compares the
   * key sets so the copies cannot drift silently. */
  function responsiveNotRunRecord(environment) {
    function deferred(what, group) {
      return {
        status: 'not-detected', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        reason: what + ' has not run yet because the responsive ' +
          'pass has not run' +
          (group ? ' (it lands in Group ' + group + ')' : '') +
          '; the empty list means not analysed yet, never that ' +
          'nothing exists.',
        viewport_width: null, state: null
      };
    }
    var vp = (environment && environment.viewport) || {};
    return {
      status: 'not-run',
      evidence: 'Not Detected',
      confidence_level: 'Not Detected',
      reason: 'Responsive pass has not run yet; only the base ' +
        'capture viewport was measured.',
      user_message: null,
      widths: [], requested_widths: [], tested_widths: [],
      completed_widths: [], failed_widths: [],
      not_tested_widths: [],
      ladder: null,
      emulation_profile: {
        name: 'fixed', desktop_height: 900, small_height: 800,
        small_max_width: 767, device_scale_factor: 1,
        mobile_max_width: 767, touch_max_width: 767,
        description: 'Fixed heights (900px, or 800px at test ' +
          'widths up to 767px), device scale factor 1, mobile and ' +
          'touch emulation at test widths up to 767px.'
      },
      base_viewport: {
        width: typeof vp.width === 'number' ? vp.width : null,
        height: typeof vp.height === 'number' ? vp.height : null,
        tested: false,
        evidence: typeof vp.width === 'number'
          ? 'Measured' : 'Not Detected',
        confidence_level: typeof vp.width === 'number'
          ? 'Medium' : 'Not Detected',
        desktop_reference_width: null,
        desktop_reference_source: 'not-detected',
        note: 'Base capture viewport. Responsive diffs are ' +
          'referenced to this width only when it is above the ' +
          'tablet range; a narrow base capture is never assumed ' +
          'to hold desktop values.'
      },
      per_width: [],
      modes: {},
      modes_measured: [],
      modes_skipped: [
        ['laptop', 1366], ['tablet_extra', 1200], ['tablet', 1024],
        ['mobile_extra', 880], ['mobile', 375]
      ].map(function (mode) {
        return {
          key: mode[0], width: mode[1], status: 'skipped',
          reason: 'Responsive pass status is not-run.',
          evidence: 'Not Detected',
          confidence_level: 'Not Detected', actual_width: null
        };
      }),
      by_width: {},
      identity_mismatches: 0,
      root_presence: [],
      failures: [],
      scroll: null,
      cleanup: null,
      authored_breakpoints: [],
      authored_media: {
        status: 'not-detected', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        reason: 'Authored media-query extraction has not run yet.',
        evidence_scope: 'not-run',
        sheets_total: null, sheets_accessible: null,
        sheets_inaccessible: null, inaccessible_sheets: [],
        conditional_records: [], import_rules: [],
        media_rule_count: 0,
        root_font_size_px: null, root_font_size_basis: 'not-detected'
      },
      key_components: {
        status: 'not-detected', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        reason: 'Key-component selection and per-width ' +
          'measurement have not run yet.',
        cap: 300, candidate_count: 0, selected_count: 0,
        truncated_count: 0, selection: [], by_width: {},
        presence: [], identity_mismatches: 0
      },
      visibility_changes: [],
      observed_changes: [],
      thresholds: [],
      breakpoint_summary: {
        status: 'not-detected', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        authored_confirmed: [], authored_unverified: [],
        observed_ranges_without_authored_match: [],
        inferred_thresholds: [],
        not_detected_scope: {
          reason: 'Responsive pass has not run yet; authored ' +
            'breakpoints, observed change ranges and inferred ' +
            'thresholds are all Not Detected.',
          inaccessible_stylesheets: null,
          widths_not_tested: [], states_not_captured: [
            'open dropdown/menu/accordion/tab/modal states not ' +
            'auto-captured or user-opened yet']
        },
        counts: { authored_confirmed: 0, authored_unverified: 0,
          observed_ranges_without_authored_match: 0,
          inferred_thresholds: 0 }
      },
      refinement: {
        status: 'not-detected', evidence: 'Not Detected',
        confidence_level: 'Not Detected', cap: 12, probe_count: 0,
        probes: [],
        reason: 'Refinement probes have not run yet.'
      },
      elementor_mappings: [],
      elementor_baseline: {
        status: 'captured', evidence: 'Inferred',
        confidence_level: 'Low',
        baseline_status: 'unverified-for-target',
        source: 'knowledge-pack-baseline',
        assumption: 'Baseline Elementor device model from the ' +
          'Knowledge Pack source environment; which optional ' +
          'devices the target site has enabled is unverified ' +
          'for the target (Phase 3 detects it). Optional-device ' +
          'values are candidates, never confirmed target ' +
          'settings.',
        modes: [
          ['widescreen', 2400, 'min', '_widescreen', false],
          ['desktop', null, 'base', '', true],
          ['laptop', 1366, 'max', '_laptop', false],
          ['tablet_extra', 1200, 'max', '_tablet_extra', false],
          ['tablet', 1024, 'max', '_tablet', true],
          ['mobile_extra', 880, 'max', '_mobile_extra', false],
          ['mobile', 767, 'max', '_mobile', true]
        ].map(function (m) {
          return {
            key: m[0], value: m[1], direction: m[2],
            suffix: m[3], always_on: m[4],
            enabled_in_baseline: m[4],
            target_enabled: m[4] ? true : 'unverified',
            baseline_status: 'unverified-for-target',
            evidence: 'Inferred', confidence_level: 'Low'
          };
        }),
        viewport_width: null, state: null
      },
      widescreen: {
        status: 'not-detected', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        desktop_reference_width: null, wide_test_widths: [],
        candidates: [], baseline_status: 'unverified-for-target',
        reason: 'Responsive pass has not run yet; widescreen ' +
          'behaviour is Not Detected.',
        viewport_width: null, state: null
      },
      nav_modes: [],
      base_comparisons: [],
      classification_summary: null,
      screenshot_plan: {
        status: 'not-planned', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        key_widths: [1440, 1024, 768, 375],
        tested_widths: [], shots: [],
        priority_order: ['base-viewport', 'key-width-viewport',
          'key-width-header', 'user-opened-state'],
        reason: 'Responsive pass has not run yet, so no tested ' +
          'widths exist to intersect with the key widths ' +
          '(owner decision D4).',
        viewport_width: null, state: null
      },
      screenshot_refs: [],
      open_states: {
        status: 'not-detected', evidence: 'Not Detected',
        confidence_level: 'Not Detected',
        reason: 'No open state has been captured yet. ' +
          'Responsive Scan auto-opens the mobile/tablet menu ' +
          'by clicking only a confidently identified menu ' +
          'toggle at collapsed-nav widths; other states are ' +
          'captured when the user opens them by hand and runs ' +
          'Capture Open State.',
        captures: [], not_captured: [], auto_attempts: [],
        user_opened_only: true, extension_clicked: false,
        viewport_width: null, state: null
      },
      analysis_status: {
        authored_breakpoints: deferred(
          'Authored media-query extraction', null),
        observed_changes: deferred(
          'Observed layout-change detection and classification',
          null),
        thresholds: deferred('Breakpoint bound reporting', null),
        elementor_mappings: deferred(
          'Elementor breakpoint mapping', null),
        width_screenshots: deferred('Width screenshots', null),
        open_states: deferred(
          'Open-state capture (auto-menu during Responsive ' +
          'Scan plus manual user-opened Capture Open State)',
          null)
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Blueprint assembly                                                  */
  /* ------------------------------------------------------------------ */
  function newState() {
    resetPrivacyCounters();
    return {
      count: 0,
      flat: [],
      assets: new Set(),
      notDetected: [],
      /* Cap honesty (E6): hit/not-hit plus counts for every cap. */
      caps: {
        elements: { limit: MAX_ELEMENTS, hit: false, count: 0 },
        depth: { limit: MAX_DEPTH, hit: false, count: 0 },
        text: { limit: MAX_TEXT, hit: false, count: 0 },
        class_names: { limit: 12, hit: false, count: 0 },
        assets: { limit: MAX_ASSETS, hit: false, count: 0 }
      },
      hiddenInventory: [],
      hiddenTotal: 0,
      hiddenAssetScan: { roots: 0, subtree_roots: 0, found: 0, truncated: 0 },
      gridPlacement: {},
      excludedPixelForgeUi: 0
    };
  }

  function captureRecordOf(state, opts) {
    opts = opts || {};
    return {
      status: opts.captureStatus || 'complete',
      partial: !!(opts.captureStatus && opts.captureStatus !== 'complete'),
      cancelled_phase: opts.cancelledPhase || null,
      target: opts.target || null,
      scroll: opts.scroll || null,
      caps: state.caps,
      hidden_elements: state.hiddenInventory,
      hidden_elements_total: state.hiddenTotal,
      hidden_inventory_truncated: state.hiddenTotal > state.hiddenInventory.length,
      excluded_pixelforge_ui_count: state.excludedPixelForgeUi,
      privacy: privacyRecord()
    };
  }

  /* capture_environment (B2): reproducibility facts only. Browser
   * identification is limited to engine family + major version parsed
   * from the user agent; the full UA string and anything personal
   * (language, platform details, identifiers) are never stored. */
  function browserIdentification() {
    var ua = '';
    try {
      ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    } catch (e) { ua = ''; }
    var match = ua.match(/(?:Chrome|Chromium)\/(\d+)/);
    if (match) {
      return { name: 'Chrome/Chromium', major_version: parseInt(match[1], 10) };
    }
    return { name: 'unknown', major_version: null };
  }

  function extensionVersion() {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime &&
          chrome.runtime.getManifest) {
        var manifest = chrome.runtime.getManifest();
        if (manifest && manifest.version_name) return manifest.version_name;
        if (manifest && manifest.version) return manifest.version;
      }
    } catch (e) { /* fall through to the constant */ }
    return EXTENSION_VERSION;
  }

  function captureEnvironment(mode) {
    return {
      mode: mode,
      captured_at: new Date().toISOString(),
      viewport: { width: window.innerWidth, height: window.innerHeight },
      device_pixel_ratio: window.devicePixelRatio || 1,
      /* The base capture never runs the debugger passes itself; the
       * popup/hifi/responsive code updates these when a pass runs,
       * succeeds or fails, so the record matches reality (C6). */
      high_fidelity: 'not-run',
      responsive_pass: 'not-run',
      screenshots_pass: 'not-run',
      extension_version: extensionVersion(),
      browser: browserIdentification()
    };
  }

  /* Explicit empty containers (B3) and derived placeholders (B4,
   * owner decision D1: present-but-labelled, never silently absent
   * and never presented as captured evidence). Later groups/phases
   * fill them; until then each says so. */
  function notCapturedContainer(reason, extra) {
    var out = { status: 'not-captured', evidence: 'Not Detected', reason: reason };
    if (extra) {
      Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
    }
    return out;
  }

  function derivedPlaceholder(status, reason, extra) {
    var out = {
      status: status,
      kind: 'derived',
      evidence: 'Not Detected',
      reason: reason
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
    }
    return out;
  }

  function emptyLabelCounts() {
    return { 'Source': 0, 'Measured': 0, 'Inferred': 0, 'Not Detected': 0 };
  }
  function emptyLevelCounts() {
    return { 'High': 0, 'Medium': 0, 'Low': 0, 'Not Detected': 0 };
  }

  function countEvidence(evidence, byLabel) {
    if (!evidence) return;
    Object.keys(evidence).forEach(function (key) {
      var label = evidenceLabel(evidence[key]);
      if (label && byLabel[label] !== undefined) byLabel[label]++;
    });
  }

  /* confidence_summary (C5). Counting method, kept recomputable from
   * the Blueprint itself: by_label counts evidence entries on
   * sections and components; by_level counts component
   * confidence_level values. Token/asset evidence and the aggregate
   * Not Detected records are reported separately (not_detected list)
   * so nothing is double-counted. */
  function summarizeConfidence(allSections, notDetectedRecords) {
    var overallLabels = emptyLabelCounts();
    var overallLevels = emptyLevelCounts();
    var totalComponents = 0;
    var perSection = allSections.map(function (section) {
      var labels = emptyLabelCounts();
      var levels = emptyLevelCounts();
      var components = 0;
      countEvidence(section.evidence, labels);
      (function walk(comp) {
        components++;
        countEvidence(comp.evidence, labels);
        var level = comp.confidence_level || 'Not Detected';
        if (levels[level] !== undefined) levels[level]++;
        (comp.children || []).forEach(walk);
      })(section.root);
      EVIDENCE_LABELS.forEach(function (label) {
        overallLabels[label] += labels[label];
      });
      CONFIDENCE_LEVELS.forEach(function (level) {
        overallLevels[level] += levels[level];
      });
      totalComponents += components;
      return {
        section_id: section.id,
        type: section.type,
        component_count: components,
        by_label: labels,
        by_level: levels
      };
    });
    return {
      counting_method:
        'by_label counts evidence entries on sections and components; ' +
        'by_level counts component confidence_level values; aggregate ' +
        'Not Detected records are listed separately and not double-counted.',
      overall: {
        component_count: totalComponents,
        by_label: overallLabels,
        by_level: overallLevels
      },
      per_section: perSection,
      not_detected: (notDetectedRecords || []).filter(function (rec) {
        return rec.affects_reconstruction;
      })
    };
  }

  /* Limitations generated from what actually happened (C6), not a
   * fixed string list: caps hit, hidden/unreachable content, passes
   * that have not run, containers not yet captured, missing
   * header/footer, and the Inferred nature of classification. The
   * responsive/hifi merges remove their own entries by prefix when
   * those passes actually capture the data, so no stale text
   * survives a pass that ran. */
  function buildLimitations(context) {
    var limitations = [];
    var env = context.environment;
    if (env.responsive_pass === 'not-run') {
      limitations.push(
        'Single viewport base capture at ' + env.viewport.width + 'x' +
        env.viewport.height + '; responsive passes are added by the popup ' +
        'when the Chrome debugger can attach.');
    }
    if (env.high_fidelity === 'not-run') {
      limitations.push(
        'No hover or focus state capture yet in this base capture ' +
        '(active state likewise untested; interactions are inventoried ' +
        'only, nothing was opened or clicked); matched authored CSS ' +
        'rules are Not Detected until the optional high-fidelity pass ' +
        'runs. Inline style attributes were captured in the base ' +
        'capture where present.');
    }
    context.notDetected.forEach(function (rec) {
      if (rec.kind === 'authored-css' || rec.kind === 'interaction-states' ||
          rec.kind === 'responsive-variations') {
        return; /* covered by the pass entries above */
      }
      limitations.push(
        'Not Detected: ' + rec.kind + ' (' + rec.count + ') - ' + rec.reason);
    });
    if (context.fullPage && !context.header) {
      limitations.push('No header element was detected on this page, so the Blueprint has no header record.');
    }
    if (context.fullPage && !context.footer) {
      limitations.push('No footer element was detected on this page, so the Blueprint has no footer record.');
    }
    if (context.mode === 'header' && !context.header) {
      limitations.push('Scan Header: no header candidate was detected on this page (Not Detected, not guessed). Use Pick Header to select it manually.');
    }
    if (context.mode === 'footer' && !context.footer) {
      limitations.push('Scan Footer: no footer candidate was detected on this page (Not Detected, not guessed). Use Pick Footer to select it manually.');
    }
    var scroll = context.scroll;
    if (scroll && scroll.cap_hit) {
      limitations.push('Auto-scroll hit the ' + scroll.max_steps +
        '-step cap after ' + scroll.steps_taken + ' steps; content below ' +
        'that point may not have lazy-loaded before capture.');
    }
    if (scroll && scroll.possible_infinite_scroll) {
      limitations.push('Page height kept growing during auto-scroll (' +
        scroll.initial_page_height + 'px to ' + scroll.final_page_height +
        'px); possible infinite scroll, so later content may be missing.');
    } else if (scroll && scroll.height_grew) {
      limitations.push('Page height grew during auto-scroll (' +
        scroll.initial_page_height + 'px to ' + scroll.final_page_height +
        'px) as lazy content loaded.');
    }
    if (context.captureStatus && context.captureStatus !== 'complete') {
      limitations.push('This capture was ' + context.captureStatus +
        (context.cancelledPhase ? ' during the ' + context.cancelledPhase + ' phase' : '') +
        ' and is stored explicitly as partial; it is not a complete capture.');
    }
    var geometry = context.pageGeometry;
    if (geometry && geometry.consistency &&
        geometry.consistency.violation_count > 0) {
      limitations.push('Geometry consistency: ' +
        geometry.consistency.violation_count +
        ' components render outside their parent bounds without an ' +
        'overflow, positioning, transform or negative-margin ' +
        'explanation; see page_geometry.consistency (Group R QA).');
    }
    if (geometry && geometry.horizontal_overflow &&
        geometry.horizontal_overflow.detected) {
      limitations.push('Horizontal overflow detected: document width ' +
        geometry.horizontal_overflow.document_width + 'px against a ' +
        geometry.horizontal_overflow.viewport_width + 'px viewport, ' +
        geometry.horizontal_overflow.offender_count +
        ' offending components listed in page_geometry.horizontal_overflow.');
    }
    (context.excludedOverlays || []).forEach(function (overlay) {
      limitations.push(
        'Excluded overlay: ' + overlay.selector_evidence +
        ' was not counted as a section (' + overlay.reason +
        '). It is inventoried as an overlay, not rebuilt as ' +
        'page content.');
    });
    limitations.push(
      'Section and component types are Inferred by rule-based ' +
      'classification over ' + context.componentCount + ' components; ' +
      'see confidence_summary for label and level counts.');
    return limitations;
  }

  function sectionEvidence(hasRootIndex) {
    var evidence = {
      type: 'Inferred',
      bbox: 'Measured',
      component_count: 'Measured',
      elementor_mapping: derivedHintEvidence()
    };
    if (hasRootIndex) evidence.root_index = 'Measured';
    return evidence;
  }

  /* ------------------------------------------------------------------ */
  /* Geometry and layout reasoning (Groups H and I)                      */
  /*                                                                     */
  /* One enrichment pass over the captured tree at assembly time. It    */
  /* only uses measured bbox/computed-style evidence already on the     */
  /* components: geometry arithmetic is Measured, layout classification */
  /* and summaries are Inferred, and spacing that no padding/margin/    */
  /* gap value explains is labelled Inferred visual space. Nothing is   */
  /* estimated silently: indeterminable boxes stay null with a reason,  */
  /* and consistency violations are listed for Group R QA, not hidden.  */
  /* ------------------------------------------------------------------ */
  var GEOMETRY_TOLERANCE = 1.5;

  function approxPx(a, b) {
    return a !== null && a !== undefined && b !== null &&
      b !== undefined && Math.abs(a - b) <= GEOMETRY_TOLERANCE;
  }

  function gapPx(styles, axis) {
    var raw = axis === 'x' ? styles['column-gap'] : styles['row-gap'];
    if (!raw || raw === 'normal') {
      var shorthand = (styles.gap || '').trim();
      if (!shorthand || shorthand === 'normal') return 0;
      var parts = shorthand.split(/\s+/);
      raw = axis === 'x' ? (parts[1] || parts[0]) : parts[0];
    }
    var parsed = parsePx(raw);
    return parsed === null ? null : parsed;
  }

  function justifyPhrase(value) {
    var map = {
      'normal': 'packed at the start', 'flex-start': 'packed at the start',
      'start': 'packed at the start', 'left': 'packed at the start',
      'flex-end': 'packed at the end', 'end': 'packed at the end',
      'right': 'packed at the end', 'center': 'centred',
      'space-between': 'distributed with space-between',
      'space-around': 'distributed with space-around',
      'space-evenly': 'distributed with space-evenly',
      'stretch': 'stretched'
    };
    return map[value] || null;
  }

  function alignPhrase(value) {
    var map = {
      'normal': 'stretched (normal)', 'stretch': 'stretched',
      'flex-start': 'aligned to the start', 'start': 'aligned to the start',
      'self-start': 'aligned to the start',
      'flex-end': 'aligned to the end', 'end': 'aligned to the end',
      'self-end': 'aligned to the end', 'center': 'centred',
      'baseline': 'baseline-aligned'
    };
    return map[value] || null;
  }

  /* Container layout classification (I1), Inferred from display,
   * flex-direction, grid template and child count, with the evidence
   * values attached in `basis`. The flex/grid value blocks and the
   * basis are Measured copies; only kind and summary are Inferred.
   * Absence of `layout` means the component is not a container (no
   * captured children and no flex/grid display), so there is no child
   * layout to classify. */
  function layoutOf(comp) {
    var styles = comp.styles || {};
    var display = styles.display || '';
    var isFlex = display === 'flex' || display === 'inline-flex';
    var isGrid = display === 'grid' || display === 'inline-grid';
    if (!comp.children.length && !isFlex && !isGrid) return null;
    var kind;
    if (isGrid) kind = 'grid';
    else if (isFlex) {
      kind = /^column/.test(styles['flex-direction'] || 'row')
        ? 'column' : 'row';
    } else if (display === 'inline' || display === 'inline-block') {
      kind = 'inline';
    } else kind = 'block';
    var layout = {
      kind: kind,
      evidence: 'Inferred',
      basis: { display: display || null, child_count: comp.children.length }
    };
    if (isFlex) {
      layout.basis.flex_direction = styles['flex-direction'] || null;
      layout.flex = {
        direction: styles['flex-direction'] || null,
        wrap: styles['flex-wrap'] || null,
        justify_content: styles['justify-content'] || null,
        align_items: styles['align-items'] || null,
        align_content: styles['align-content'] || null,
        row_gap_px: gapPx(styles, 'y'),
        column_gap_px: gapPx(styles, 'x')
      };
    }
    if (isGrid) {
      layout.basis.grid_template_columns =
        styles['grid-template-columns'] || null;
      layout.basis.grid_template_rows = styles['grid-template-rows'] || null;
      var hasTemplate = (styles['grid-template-columns'] &&
        styles['grid-template-columns'] !== 'none') ||
        (styles['grid-template-rows'] &&
          styles['grid-template-rows'] !== 'none') ||
        (styles['grid-template-areas'] &&
          styles['grid-template-areas'] !== 'none');
      layout.grid = {
        template_columns: styles['grid-template-columns'] || null,
        template_rows: styles['grid-template-rows'] || null,
        template_areas: styles['grid-template-areas'] || null,
        auto_flow: styles['grid-auto-flow'] || null,
        row_gap_px: gapPx(styles, 'y'),
        column_gap_px: gapPx(styles, 'x'),
        justify_items: styles['justify-items'] || null,
        align_items: styles['align-items'] || null,
        justify_content: styles['justify-content'] || null,
        align_content: styles['align-content'] || null,
        placement: hasTemplate ? 'explicit-template' : 'auto-placement',
        placement_evidence: hasTemplate ? 'Measured' : 'Inferred'
      };
    }
    layout.summary = layoutSummary(layout, styles, comp.children.length);
    return layout;
  }

  /* Plain-language alignment/distribution summary (I4), generated
   * only from measured values that are present; a Not Detected value
   * is never claimed. */
  function layoutSummary(layout, styles, childCount) {
    if (!childCount) {
      return 'Container with no captured children (display: ' +
        (styles.display || 'not detected') + ').';
    }
    if (layout.kind === 'row' || layout.kind === 'column') {
      var axis = layout.kind === 'row' ? 'row' : 'column';
      var text = 'Children in a ' + axis;
      if (/reverse$/.test(styles['flex-direction'] || '')) {
        text += ' (reversed)';
      }
      var justify = styles['justify-content'];
      var justifyText = justify && justifyPhrase(justify);
      if (justifyText) {
        text += ', ' + justifyText + ' on the main axis ' +
          '(justify-content: ' + justify + ')';
      }
      var align = styles['align-items'];
      var alignText = align && alignPhrase(align);
      if (alignText) {
        text += ', ' + alignText + ' on the cross axis ' +
          '(align-items: ' + align + ')';
      }
      text += '.';
      if (styles['flex-wrap']) text += ' Wrap: ' + styles['flex-wrap'] + '.';
      var rowGap = gapPx(styles, 'y');
      var colGap = gapPx(styles, 'x');
      if (rowGap || colGap) {
        text += ' Gap: row ' + (rowGap === null ? 'not in pixels' : rowGap + 'px') +
          ', column ' + (colGap === null ? 'not in pixels' : colGap + 'px') + '.';
      }
      return text;
    }
    if (layout.kind === 'grid') {
      var gridText = 'Children in a grid';
      var cols = styles['grid-template-columns'];
      if (cols && cols !== 'none') {
        gridText += ' (grid-template-columns: ' + cols + ')';
      } else {
        gridText += ' with auto-placed columns (Inferred)';
      }
      var rows = styles['grid-template-rows'];
      if (rows && rows !== 'none') {
        gridText += ', grid-template-rows: ' + rows;
      }
      gridText += '.';
      var gRow = gapPx(styles, 'y');
      var gCol = gapPx(styles, 'x');
      if (gRow || gCol) {
        gridText += ' Gap: row ' + (gRow === null ? 'not in pixels' : gRow + 'px') +
          ', column ' + (gCol === null ? 'not in pixels' : gCol + 'px') + '.';
      }
      var justifyItems = styles['justify-items'];
      if (justifyItems && justifyPhrase(justifyItems)) {
        gridText += ' Items ' + justifyPhrase(justifyItems) +
          ' horizontally (justify-items: ' + justifyItems + ').';
      }
      var alignItems = styles['align-items'];
      if (alignItems && alignPhrase(alignItems)) {
        gridText += ' Items ' + alignPhrase(alignItems) +
          ' vertically (align-items: ' + alignItems + ').';
      }
      return gridText;
    }
    if (layout.kind === 'inline') {
      return 'Children in inline flow (display: ' +
        (styles.display || 'not detected') + ').';
    }
    return 'Children stacked in block flow (display: ' +
      (styles.display || 'not detected') + ').';
  }

  /* Repeated-pattern exceptions (I5): members of the largest repeated
   * sibling group (same tag, type and class names, 3 or more) are
   * compared property by property against the majority value.
   * Differences are recorded as exceptions; members are never assumed
   * identical. An empty exceptions list means the comparison ran and
   * found no differences in the compared properties. */
  var PATTERN_PROPERTIES = [
    ['width', function (c) { return c.bbox.width; }],
    ['height', function (c) { return c.bbox.height; }],
    ['padding', function (c) { return c.box_model.padding.join(','); }],
    ['margin', function (c) { return c.box_model.margin.join(','); }],
    ['border_radius', function (c) {
      return ['border-top-left-radius', 'border-top-right-radius',
        'border-bottom-right-radius', 'border-bottom-left-radius']
        .map(function (p) { return c.styles[p] || ''; }).join(',');
    }],
    ['box_shadow', function (c) { return c.styles['box-shadow'] || ''; }],
    ['background_color', function (c) {
      return c.styles['background-color'] || '';
    }],
    ['font_family', function (c) { return c.styles['font-family'] || ''; }],
    ['font_size', function (c) { return c.styles['font-size'] || ''; }],
    ['font_weight', function (c) { return c.styles['font-weight'] || ''; }],
    ['color', function (c) { return c.styles.color || ''; }],
    ['display', function (c) { return c.styles.display || ''; }]
  ];

  function repeatedPatternOf(comp) {
    if (comp.children.length < 3) return null;
    var groups = {};
    comp.children.forEach(function (child) {
      var signature = child.tag + '|' + child.type + '|' +
        child.class_names.join('.');
      groups[signature] = groups[signature] || [];
      groups[signature].push(child);
    });
    var best = null;
    Object.keys(groups).forEach(function (signature) {
      if (groups[signature].length >= 3 &&
          (!best || groups[signature].length > best.members.length)) {
        best = { signature: signature, members: groups[signature] };
      }
    });
    if (!best) return null;
    var exceptions = [];
    PATTERN_PROPERTIES.forEach(function (pair) {
      var property = pair[0];
      var values = best.members.map(function (member) {
        var value = pair[1](member);
        return typeof value === 'number' ? round(value) : value;
      });
      var counts = {};
      values.forEach(function (value) {
        var key = String(value);
        counts[key] = (counts[key] || 0) + 1;
      });
      var majorityKey = null;
      var majorityCount = 0;
      Object.keys(counts).forEach(function (key) {
        if (counts[key] > majorityCount) {
          majorityCount = counts[key];
          majorityKey = key;
        }
      });
      if (majorityCount === best.members.length) return;
      if (majorityCount > best.members.length / 2) {
        best.members.forEach(function (member, i) {
          if (String(values[i]) !== majorityKey) {
            exceptions.push({
              component_id: member.id,
              property: property,
              value: values[i],
              group_value: typeof values[0] === 'number'
                ? Number(majorityKey) : majorityKey,
              evidence: 'Measured'
            });
          }
        });
      } else {
        exceptions.push({
          property: property,
          group_value: null,
          differing_values: best.members.map(function (member, i) {
            return { component_id: member.id, value: values[i] };
          }),
          evidence: 'Measured',
          note: 'No majority value in the repeated group; members differ.'
        });
      }
    });
    return {
      member_ids: best.members.map(function (m) { return m.id; }),
      signature: {
        tag: best.members[0].tag,
        type: best.members[0].type,
        class_names: best.members[0].class_names.slice()
      },
      compared_properties: PATTERN_PROPERTIES.map(function (p) { return p[0]; }),
      exceptions: exceptions,
      evidence: 'Measured'
    };
  }

  function spacingEntry(px, by, evidence, explained) {
    var entry = { px: round(px), by: by, evidence: evidence };
    /* explained_px is kept only when it adds information: combined
     * attribution (padding+margin, margin+gap) or a partial
     * explanation of Inferred visual space. When one contributor
     * explains the whole space, `by` plus `px` already say it, and
     * repeating the breakdown on every component would grow the
     * Blueprint at the element cap for no new evidence. */
    if (explained && Object.keys(explained).length) {
      var explainedTotal = Object.keys(explained).reduce(function (sum, key) {
        return sum + explained[key];
      }, 0);
      if (Object.keys(explained).length > 1 ||
          Math.abs(explainedTotal - px) > GEOMETRY_TOLERANCE) {
        entry.explained_px = explained;
      }
    }
    return entry;
  }

  function enrichGeometry(allSections, state, environment, mode, captureStatus) {
    var viewport = environment.viewport;
    var comps = [];
    var parentOf = {};
    var ancestorsOf = {};
    allSections.forEach(function (section) {
      (function walk(comp, parent, ancestors) {
        comps.push(comp);
        parentOf[comp.id] = parent;
        ancestorsOf[comp.id] = ancestors;
        comp.children.forEach(function (child) {
          walk(child, comp, ancestors.concat([comp.id]));
        });
      })(section.root, null, []);
    });

    comps.forEach(function (comp) {
      var layout = layoutOf(comp);
      if (layout) {
        comp.layout = layout;
        comp.evidence.layout = 'Inferred';
        var pattern = repeatedPatternOf(comp);
        if (pattern) comp.layout.repeated_pattern = pattern;
      }
    });

    var violations = [];
    var violationCount = 0;
    var explainedCount = 0;
    var explainedExamples = [];
    var checkedChildren = 0;

    comps.forEach(function (comp) {
      var parent = parentOf[comp.id];
      var styles = comp.styles || {};
      var caveats = [];
      var transformed = styles.transform && styles.transform !== 'none';
      if (transformed) {
        caveats.push({
          kind: 'transform',
          note: 'Bbox is the transformed bounding box; offsets and ' +
            'spacing derived from it do not describe the untransformed layout.'
        });
      }
      var position = styles.position || 'static';
      if (position === 'absolute' || position === 'fixed') {
        caveats.push({
          kind: 'positioned-out-of-flow',
          note: 'Position ' + position + ' takes the element out of flow; ' +
            'spacing attribution does not describe flow spacing.'
        });
      }
      if (styles.float && styles.float !== 'none') {
        caveats.push({
          kind: 'float',
          note: 'Floated element (float: ' + styles.float + '); sibling ' +
            'spacing does not follow normal block flow.'
        });
      }
      var margins = comp.box_model.margin;
      if (margins.some(function (m) { return m !== null && m < 0; })) {
        caveats.push({
          kind: 'negative-margin',
          note: 'Negative margin present; the element may overlap its ' +
            'parent edge or siblings by design.'
        });
      }

      var geometry = {
        parent_inner_box: null,
        offset: [comp.bbox.x, comp.bbox.y],
        share_of_parent_inner_width: null,
        spacing_before: null,
        spacing_parent_edge: null
      };

      if (parent) {
        checkedChildren++;
        var parentInner = parent.box_model.content_box;
        var parentStyles = parent.styles || {};
        var parentKind = parent.layout ? parent.layout.kind : 'block';
        var index = parent.children.indexOf(comp);
        var prev = index > 0 ? parent.children[index - 1] : null;

        /* Margin-collapse caveats (H4): vertical margins between block
         * siblings, and a first child's top margin against a parent
         * with no top border/padding, collapse instead of adding. */
        var parentBlockFlow = parentKind === 'block' || parentKind === 'inline';
        if (parentBlockFlow && margins[0] !== null && margins[0] > 0) {
          var parentTopInset = (parent.box_model.border_width[0] || 0) +
            (parent.box_model.padding[0] || 0);
          if (index === 0 && parentTopInset === 0) {
            caveats.push({
              kind: 'margin-collapse-possible',
              note: 'First child top margin may collapse through the ' +
                'parent (no parent top border or padding), so the ' +
                'measured offset may not equal the margin.'
            });
          } else if (prev && prev.box_model.margin[2] !== null &&
              prev.box_model.margin[2] > 0) {
            caveats.push({
              kind: 'margin-collapse-possible',
              note: 'Vertical margins of block siblings collapse to the ' +
                'larger value instead of adding; spacing attribution ' +
                'uses the collapsed value.'
            });
          }
        }

        if (parentInner) {
          geometry.parent_inner_box = parentInner.slice();
          geometry.offset = [
            round(comp.bbox.x - parentInner[0]),
            round(comp.bbox.y - parentInner[1])
          ];
          if (parentInner[2] > 0) {
            geometry.share_of_parent_inner_width =
              Math.round((comp.bbox.width / parentInner[2]) * 10000) / 10000;
          }
        } else {
          geometry.offset = [
            round(comp.bbox.x - parent.bbox.x),
            round(comp.bbox.y - parent.bbox.y)
          ];
          caveats.push({
            kind: 'parent-content-box-not-detected',
            note: 'Parent content box could not be determined; offset ' +
              'is from the parent outer box and share of parent inner ' +
              'width is Not Detected.'
          });
        }

        /* Spacing attribution to the parent edges (H3). px is the
         * total space from the parent border edge; explained_px
         * breaks it into border+padding and the residual. */
        function edgeSpacing(axis) {
          var total = axis === 'x'
            ? comp.bbox.x - parent.bbox.x
            : comp.bbox.y - parent.bbox.y;
          var borderSide = axis === 'x'
            ? parent.box_model.border_width[3]
            : parent.box_model.border_width[0];
          var paddingSide = axis === 'x'
            ? parent.box_model.padding[3]
            : parent.box_model.padding[0];
          var marginSide = axis === 'x' ? margins[3] : margins[0];
          if (borderSide === null || paddingSide === null) {
            return spacingEntry(total, 'inferred-visual-space', 'Inferred');
          }
          var paddingContrib = borderSide + paddingSide;
          var residual = total - paddingContrib;
          var explained = {};
          if (paddingContrib) explained.padding = round(paddingContrib);
          if (position === 'absolute' || position === 'fixed') {
            return spacingEntry(total, 'inferred-visual-space', 'Inferred',
              explained);
          }
          if (Math.abs(residual) <= GEOMETRY_TOLERANCE) {
            return spacingEntry(total,
              paddingContrib > GEOMETRY_TOLERANCE ? 'padding' : 'none',
              'Measured', explained);
          }
          if (marginSide !== null && marginSide > GEOMETRY_TOLERANCE &&
              approxPx(residual, marginSide)) {
            explained.margin = round(marginSide);
            return spacingEntry(total,
              paddingContrib > GEOMETRY_TOLERANCE ? 'padding+margin' : 'margin',
              'Measured', explained);
          }
          return spacingEntry(total, 'inferred-visual-space', 'Inferred',
            explained);
        }
        geometry.spacing_parent_edge = {
          left: edgeSpacing('x'),
          top: edgeSpacing('y')
        };

        /* Spacing to the previous sibling (H3). Axis is chosen from
         * measured overlap; ambiguous or overlapping placement leaves
         * spacing_before null instead of guessing. */
        if (prev && position !== 'absolute' && position !== 'fixed') {
          var prevRight = prev.bbox.x + prev.bbox.width;
          var prevBottom = prev.bbox.y + prev.bbox.height;
          var verticalOverlap = Math.min(comp.bbox.y + comp.bbox.height,
            prevBottom) - Math.max(comp.bbox.y, prev.bbox.y);
          var horizontalOverlap = Math.min(comp.bbox.x + comp.bbox.width,
            prevRight) - Math.max(comp.bbox.x, prev.bbox.x);
          var axis = null;
          var gap = null;
          if (verticalOverlap > GEOMETRY_TOLERANCE &&
              comp.bbox.x >= prevRight - GEOMETRY_TOLERANCE) {
            axis = 'x';
            gap = comp.bbox.x - prevRight;
          } else if (horizontalOverlap > GEOMETRY_TOLERANCE &&
              comp.bbox.y >= prevBottom - GEOMETRY_TOLERANCE) {
            axis = 'y';
            gap = comp.bbox.y - prevBottom;
          }
          if (axis) {
            var marginSum = null;
            if (axis === 'x') {
              if (prev.box_model.margin[1] !== null && margins[3] !== null) {
                marginSum = prev.box_model.margin[1] + margins[3];
              }
            } else if (prev.box_model.margin[2] !== null &&
                margins[0] !== null) {
              /* Block-flow vertical margins collapse to the max. */
              marginSum = parentBlockFlow
                ? Math.max(prev.box_model.margin[2], margins[0])
                : prev.box_model.margin[2] + margins[0];
            }
            var flexGridGap = (parentKind === 'row' ||
              parentKind === 'column' || parentKind === 'grid')
              ? gapPx(parentStyles, axis) : 0;
            var by;
            var evidence;
            var explainedBefore = {};
            if (gap <= GEOMETRY_TOLERANCE) {
              by = 'none'; evidence = 'Measured';
            } else if (marginSum !== null &&
                marginSum > GEOMETRY_TOLERANCE &&
                approxPx(gap, marginSum)) {
              by = 'margin'; evidence = 'Measured';
              explainedBefore.margin = round(marginSum);
            } else if (flexGridGap !== null &&
                flexGridGap > GEOMETRY_TOLERANCE &&
                approxPx(gap, flexGridGap)) {
              by = 'gap'; evidence = 'Measured';
              explainedBefore.gap = round(flexGridGap);
            } else if (marginSum !== null && flexGridGap !== null &&
                marginSum > GEOMETRY_TOLERANCE &&
                flexGridGap > GEOMETRY_TOLERANCE &&
                approxPx(gap, marginSum + flexGridGap)) {
              by = 'margin+gap'; evidence = 'Measured';
              explainedBefore.margin = round(marginSum);
              explainedBefore.gap = round(flexGridGap);
            } else {
              by = 'inferred-visual-space'; evidence = 'Inferred';
              if (marginSum) explainedBefore.margin = round(marginSum);
              if (flexGridGap) explainedBefore.gap = round(flexGridGap);
            }
            var before = spacingEntry(gap, by, evidence, explainedBefore);
            before.axis = axis;
            before.previous_sibling_id = prev.id;
            geometry.spacing_before = before;
          }
        }

        /* Flex item rules (I2) and grid placement (I3). */
        if (parentKind === 'row' || parentKind === 'column') {
          var alignSelf = styles['align-self'] || 'auto';
          var item = {
            kind: 'flex-item',
            grow: parseFloat(styles['flex-grow']) || 0,
            shrink: styles['flex-shrink'] === undefined
              ? null : parseFloat(styles['flex-shrink']),
            basis: styles['flex-basis'] || null,
            align_self: alignSelf,
            effective_align: alignSelf !== 'auto'
              ? alignSelf : (parentStyles['align-items'] || null),
            parent_wrap: parentStyles['flex-wrap'] || null,
            evidence: 'Measured'
          };
          var order = parseInt(styles.order, 10);
          if (order) item.order = order;
          comp.layout_item = item;
          comp.evidence.layout_item = 'Measured';
        } else if (parentKind === 'grid') {
          var explicit = state.gridPlacement
            ? state.gridPlacement[comp.id] : null;
          var gridItem = { kind: 'grid-item' };
          if (explicit) {
            gridItem.placement = explicit;
            gridItem.placement_evidence = 'Measured';
          } else {
            /* Auto-placement: cell inferred from the child's measured
             * position among sibling x/y clusters. */
            var xs = [];
            var ys = [];
            parent.children.forEach(function (sibling) {
              if (!xs.some(function (x) { return approxPx(x, sibling.bbox.x); })) {
                xs.push(sibling.bbox.x);
              }
              if (!ys.some(function (y) { return approxPx(y, sibling.bbox.y); })) {
                ys.push(sibling.bbox.y);
              }
            });
            xs.sort(function (a, b) { return a - b; });
            ys.sort(function (a, b) { return a - b; });
            gridItem.cell = {
              column: xs.findIndex(function (x) {
                return approxPx(x, comp.bbox.x);
              }) + 1,
              row: ys.findIndex(function (y) {
                return approxPx(y, comp.bbox.y);
              }) + 1
            };
            gridItem.placement_evidence = 'Inferred';
          }
          gridItem.justify_self = styles['justify-self'] || null;
          gridItem.align_self = styles['align-self'] || null;
          gridItem.evidence = gridItem.placement_evidence;
          comp.layout_item = gridItem;
          comp.evidence.layout_item = gridItem.placement_evidence;
        }

        /* Geometry consistency (H7): child outside parent bounds is
         * either explained (overflow clipping/scrolling, positioning,
         * transform, negative margin) or listed as a violation. */
        var overflow = {
          left: round(parent.bbox.x - comp.bbox.x),
          top: round(parent.bbox.y - comp.bbox.y),
          right: round((comp.bbox.x + comp.bbox.width) -
            (parent.bbox.x + parent.bbox.width)),
          bottom: round((comp.bbox.y + comp.bbox.height) -
            (parent.bbox.y + parent.bbox.height))
        };
        var outside = Object.keys(overflow).some(function (side) {
          return overflow[side] > GEOMETRY_TOLERANCE;
        });
        if (outside) {
          var reasons = [];
          var parentOverflow = [parentStyles['overflow-x'],
            parentStyles['overflow-y'], parentStyles.overflow];
          if (parentOverflow.some(function (v) {
            return v === 'hidden' || v === 'auto' || v === 'scroll' ||
              v === 'clip';
          })) reasons.push('parent-overflow');
          if (position === 'absolute' || position === 'fixed') {
            reasons.push('positioning');
          }
          if (transformed || (parentStyles.transform &&
              parentStyles.transform !== 'none')) reasons.push('transform');
          if (margins.some(function (m) { return m !== null && m < 0; })) {
            reasons.push('negative-margin');
          }
          if (reasons.length) {
            explainedCount++;
            if (explainedExamples.length < 10) {
              explainedExamples.push({
                component_id: comp.id,
                parent_id: parent.id,
                selector_evidence: comp.selector_evidence,
                overflow_px: overflow,
                explained_by: reasons,
                evidence: 'Measured'
              });
            }
          } else {
            violationCount++;
            if (violations.length < 50) {
              violations.push({
                component_id: comp.id,
                parent_id: parent.id,
                selector_evidence: comp.selector_evidence,
                overflow_px: overflow,
                evidence: 'Measured'
              });
            }
          }
        }
      }

      if (caveats.length) geometry.caveats = caveats;
      comp.geometry = geometry;
      comp.evidence.geometry = 'Measured';
      /* J2 compact component detail record (see detailOf). */
      comp.detail = detailOf(comp, parent);
      /* detail itself is a derived summary (values Measured, sizing
       * rule/alignment Inferred; documented in the schema). The null
       * state/responsive slots carry explicit Not Detected labels. */
      comp.evidence.state = 'Not Detected';
      comp.evidence.responsive = 'Not Detected';
    });

    /* Page-level geometry (H5/H6). */
    var sectionEntries = allSections.map(function (section, i) {
      var root = section.root;
      var next = allSections[i + 1] || null;
      var width = root.bbox.width;
      var left = root.bbox.x;
      var rightGutter = viewport.width - (left + width);
      var classification;
      if (width >= viewport.width - GEOMETRY_TOLERANCE) {
        classification = 'full-width';
      } else if (Math.abs(left - rightGutter) <= GEOMETRY_TOLERANCE &&
          left > GEOMETRY_TOLERANCE) {
        classification = 'boxed';
      } else classification = 'partial-width';
      var nested = [];
      (function walkNested(comp, depth) {
        if (depth > 4 || nested.length >= 5) return;
        comp.children.forEach(function (child) {
          if (nested.length >= 5) return;
          var maxWidth = parsePx(child.styles['max-width']);
          var childRightGutter = (root.bbox.x + root.bbox.width) -
            (child.bbox.x + child.bbox.width);
          var childLeftGutter = child.bbox.x - root.bbox.x;
          var centeredNarrower = child.bbox.width <
              root.bbox.width - GEOMETRY_TOLERANCE &&
            Math.abs(childLeftGutter - childRightGutter) <=
              GEOMETRY_TOLERANCE && childLeftGutter > GEOMETRY_TOLERANCE;
          if ((maxWidth !== null && maxWidth > 0) || centeredNarrower) {
            nested.push({
              component_id: child.id,
              width: child.bbox.width,
              left: child.bbox.x,
              max_width_px: maxWidth,
              evidence: 'Measured'
            });
          }
          walkNested(child, depth + 1);
        });
      })(root, 0);
      return {
        section_id: section.id,
        type: section.type,
        root_id: root.id,
        order: i,
        top: root.bbox.y,
        height: root.bbox.height,
        width: width,
        left: left,
        classification: classification,
        content_boxed: classification === 'boxed' || nested.length > 0,
        nested_content_widths: nested,
        distance_to_next_px: next
          ? round(next.root.bbox.y - (root.bbox.y + root.bbox.height))
          : null,
        evidence: 'Measured',
        classification_evidence: 'Inferred'
      };
    });

    /* Main content max-width detection (H5): a repeated computed
     * max-width on components that render centred and narrower than
     * the viewport. Labelled Inferred with the evidence attached; no
     * candidate means Not Detected, never an invented constraint. */
    var candidates = {};
    comps.forEach(function (comp) {
      var maxWidth = parsePx(comp.styles['max-width']);
      if (maxWidth === null || maxWidth <= 0) return;
      if (comp.bbox.width > maxWidth + GEOMETRY_TOLERANCE) return;
      if (comp.bbox.width >= viewport.width - GEOMETRY_TOLERANCE) return;
      var parent = parentOf[comp.id];
      var frameLeft = parent ? parent.bbox.x : 0;
      var frameRight = parent
        ? parent.bbox.x + parent.bbox.width : viewport.width;
      var leftGutter = comp.bbox.x - frameLeft;
      var rightGutter = frameRight - (comp.bbox.x + comp.bbox.width);
      if (leftGutter <= GEOMETRY_TOLERANCE ||
          Math.abs(leftGutter - rightGutter) > GEOMETRY_TOLERANCE) return;
      var key = String(maxWidth);
      candidates[key] = candidates[key] || {
        max_width_px: maxWidth, count: 0, sample_ids: [],
        widths: [], lefts: []
      };
      candidates[key].count++;
      if (candidates[key].sample_ids.length < 5) {
        candidates[key].sample_ids.push(comp.id);
      }
      candidates[key].widths.push(comp.bbox.width);
      candidates[key].lefts.push(comp.bbox.x);
    });
    var bestCandidate = null;
    Object.keys(candidates).forEach(function (key) {
      var candidate = candidates[key];
      if (!bestCandidate || candidate.count > bestCandidate.count ||
          (candidate.count === bestCandidate.count &&
            candidate.max_width_px > bestCandidate.max_width_px)) {
        bestCandidate = candidate;
      }
    });
    var widestSection = sectionEntries.reduce(function (best, entry) {
      return !best || entry.width > best.width ? entry : best;
    }, null);
    var content;
    if (bestCandidate) {
      var actualWidth = Math.max.apply(null, bestCandidate.widths);
      var actualLeft = Math.min.apply(null, bestCandidate.lefts);
      content = {
        max_width_px: bestCandidate.max_width_px,
        max_width_evidence: 'Inferred',
        max_width_detail: {
          candidate_count: bestCandidate.count,
          sample_component_ids: bestCandidate.sample_ids,
          style_max_width: bestCandidate.max_width_px + 'px',
          note: 'Repeated computed max-width on centred components ' +
            'narrower than the viewport.'
        },
        actual_width_px: actualWidth,
        left_gutter_px: round(actualLeft),
        right_gutter_px: round(viewport.width - (actualLeft + actualWidth)),
        evidence: 'Measured'
      };
    } else {
      content = {
        max_width_px: null,
        max_width_evidence: 'Not Detected',
        max_width_detail: {
          candidate_count: 0,
          sample_component_ids: [],
          note: 'No centred max-width constraint was detected; the ' +
            'layout is treated as having no boxed content constraint ' +
            'rather than inventing one.'
        },
        actual_width_px: widestSection ? widestSection.width : null,
        left_gutter_px: widestSection ? round(widestSection.left) : null,
        right_gutter_px: widestSection
          ? round(viewport.width - (widestSection.left + widestSection.width))
          : null,
        evidence: 'Measured'
      };
    }

    /* Sticky/fixed inventory (H6). */
    var stickyFixedAll = comps.filter(function (comp) {
      return comp.styles.position === 'sticky' ||
        comp.styles.position === 'fixed';
    });
    var stickyFixed = stickyFixedAll.slice(0, 50).map(function (comp) {
      return {
        component_id: comp.id,
        selector_evidence: comp.selector_evidence,
        position: comp.styles.position,
        offsets: {
          top: comp.styles.top || null,
          right: comp.styles.right || null,
          bottom: comp.styles.bottom || null,
          left: comp.styles.left || null
        },
        bbox: comp.bbox,
        z_index: comp.styles['z-index'] || null,
        evidence: 'Measured'
      };
    });

    /* Overlap inventory (H6): positioned elements overlapping
     * non-ancestor components. Pair checking is capped and the cap
     * is reported, never silent. */
    var positioned = comps.filter(function (comp) {
      return comp.styles.position === 'absolute' ||
        comp.styles.position === 'fixed' ||
        comp.styles.position === 'sticky';
    });
    var positionedChecked = positioned.slice(0, 200);
    var overlaps = [];
    var overlapCount = 0;
    positionedChecked.forEach(function (comp) {
      comps.forEach(function (other) {
        if (other === comp) return;
        if (ancestorsOf[comp.id].indexOf(other.id) !== -1) return;
        if (ancestorsOf[other.id].indexOf(comp.id) !== -1) return;
        var overlapWidth = Math.min(comp.bbox.x + comp.bbox.width,
          other.bbox.x + other.bbox.width) -
          Math.max(comp.bbox.x, other.bbox.x);
        var overlapHeight = Math.min(comp.bbox.y + comp.bbox.height,
          other.bbox.y + other.bbox.height) -
          Math.max(comp.bbox.y, other.bbox.y);
        if (overlapWidth <= GEOMETRY_TOLERANCE ||
            overlapHeight <= GEOMETRY_TOLERANCE) return;
        overlapCount++;
        if (overlaps.length < 50) {
          overlaps.push({
            component_id: comp.id,
            selector_evidence: comp.selector_evidence,
            position: comp.styles.position,
            overlaps_component_id: other.id,
            overlap_area_px2: round(overlapWidth * overlapHeight),
            z_index: comp.styles['z-index'] || null,
            evidence: 'Measured'
          });
        }
      });
    });

    /* Horizontal overflow (H6). */
    var documentWidth = viewport.width;
    var documentHeight = 0;
    try {
      var docEl = document.documentElement;
      var body = document.body;
      documentWidth = Math.max(viewport.width,
        (docEl && docEl.scrollWidth) || 0, (body && body.scrollWidth) || 0);
      documentHeight = Math.max((docEl && docEl.scrollHeight) || 0,
        (body && body.scrollHeight) || 0);
    } catch (e) { /* fall back to section extents below */ }
    sectionEntries.forEach(function (entry) {
      documentWidth = Math.max(documentWidth, entry.left + entry.width);
      documentHeight = Math.max(documentHeight, entry.top + entry.height);
    });
    var offendersAll = comps.filter(function (comp) {
      return comp.bbox.x < -GEOMETRY_TOLERANCE ||
        comp.bbox.x + comp.bbox.width > viewport.width + GEOMETRY_TOLERANCE;
    });
    var offenders = offendersAll.slice(0, 50).map(function (comp) {
      return {
        component_id: comp.id,
        selector_evidence: comp.selector_evidence,
        bbox: comp.bbox,
        overflow_left_px: round(Math.max(0, -comp.bbox.x)),
        overflow_right_px: round(Math.max(0,
          comp.bbox.x + comp.bbox.width - viewport.width)),
        evidence: 'Measured'
      };
    });

    return {
      status: captureStatus && captureStatus !== 'complete'
        ? 'partial' : 'captured',
      evidence: 'Measured',
      scope: mode || 'full',
      viewport: { width: viewport.width, height: viewport.height },
      device_scale_factor: environment.device_pixel_ratio,
      document: { width: round(documentWidth), height: round(documentHeight) },
      content: content,
      sections: sectionEntries,
      sticky_fixed: stickyFixed,
      sticky_fixed_count: stickyFixedAll.length,
      sticky_fixed_truncated: stickyFixedAll.length > stickyFixed.length,
      overlaps: overlaps,
      overlap_count: overlapCount,
      overlaps_truncated: overlapCount > overlaps.length ||
        positioned.length > positionedChecked.length,
      horizontal_overflow: {
        detected: documentWidth > viewport.width + GEOMETRY_TOLERANCE ||
          offendersAll.length > 0,
        document_width: round(documentWidth),
        viewport_width: viewport.width,
        offenders: offenders,
        offender_count: offendersAll.length,
        truncated: offendersAll.length > offenders.length,
        evidence: 'Measured'
      },
      consistency: {
        checked_child_count: checkedChildren,
        violation_count: violationCount,
        violations: violations,
        violations_truncated: violationCount > violations.length,
        explained_count: explainedCount,
        explained_examples: explainedExamples,
        evidence: 'Measured',
        note: 'Children outside parent bounds, unexplained by overflow, ' +
          'positioning, transform or negative margin, are listed for ' +
          'Group R QA instead of being hidden.'
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Groups J/K/L: section/component records, pseudo-elements, tokens,  */
  /* backgrounds and fonts (v4 sections 5.5, 5.6, 10, 11, 12)           */
  /*                                                                     */
  /* Size discipline: section records are few, so they carry full       */
  /* descriptive fields. Component records are up to 5,000, so the J2   */
  /* detail record is compact: numbers, side/corner arrays and short   */
  /* enums that reference the already-captured styles/background/      */
  /* geometry bags instead of duplicating their strings. Null slots    */
  /* (state, responsive, screenshot) are explicit, with the Not         */
  /* Detected label in the evidence map and the full reason once in    */
  /* the aggregate record, never repeated per component.                */
  /* ------------------------------------------------------------------ */

  function parseColorAlpha(color) {
    if (!color) return null;
    var text = String(color).trim().toLowerCase();
    if (text === 'transparent') return 0;
    var match = text.match(/^(?:rgba|hsla)\(([^)]*)\)$/);
    if (match) {
      var parts = match[1].split(/[\s,/]+/).filter(Boolean);
      if (parts.length >= 4) {
        var alpha = parseFloat(parts[3]);
        if (!isNaN(alpha)) {
          return round(parts[3].indexOf('%') !== -1 ? alpha / 100 : alpha);
        }
      }
      return 1;
    }
    if (/^#[0-9a-f]{8}$/.test(text)) {
      return round(parseInt(text.slice(7, 9), 16) / 255);
    }
    if (/^#[0-9a-f]{4}$/.test(text)) {
      return round(parseInt(text[4] + text[4], 16) / 255);
    }
    return 1;
  }

  function isTransparentColor(color) {
    if (!color) return true;
    var alpha = parseColorAlpha(color);
    return alpha !== null && alpha === 0;
  }

  /* Parse a CSS gradient layer into type, prelude (angle/direction/
   * shape) and colour stops. Returns null for non-gradient layers.
   * Stops keep the computed colour and position verbatim; a stop
   * without an explicit position records position null rather than
   * an invented percentage. */
  function parseGradient(layer) {
    var text = String(layer || '').trim();
    var match = text.match(/^(repeating-)?(linear|radial|conic)-gradient\(([\s\S]*)\)$/i);
    if (!match) return null;
    var parts = splitCssList(match[3]);
    var prelude = null;
    if (parts.length > 1) {
      var first = parts[0].trim();
      if (/^(to\s|from\s|[-+\d.]+(deg|grad|rad|turn)\b|circle\b|ellipse\b|closest-|farthest-)/i.test(first) ||
          (/\bat\b/i.test(first) && !/^(rgb|hsl|#)/i.test(first))) {
        prelude = first;
        parts = parts.slice(1);
      }
    }
    var stops = parts.map(function (part) {
      var stop = part.trim();
      var colorMatch = stop.match(/^(rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-fA-F]+|[a-zA-Z]+)(?:\s+([\s\S]+))?$/);
      if (!colorMatch) return { color: stop, position: null };
      return {
        color: colorMatch[1],
        position: colorMatch[2] ? colorMatch[2].trim() : null
      };
    });
    return {
      type: (match[1] ? 'repeating-' : '') + match[2].toLowerCase(),
      repeating: !!match[1],
      prelude: prelude,
      stops: stops
    };
  }

  function backgroundUrlOf(layer) {
    var match = String(layer || '').match(/url\(\s*["']?([^"')]+)["']?\s*\)/i);
    return match ? match[1] : null;
  }

  function isSvgUrl(url) {
    return !!url && (/\.svg(\?|#|$)/i.test(url) ||
      /^data:image\/svg/i.test(url));
  }

  /* Compact background type enum for the J2 component detail record;
   * the full layer values stay in component.background / styles. */
  function backgroundTypeOf(styles) {
    var image = (styles && styles['background-image']) || '';
    var hasImage = image && image !== 'none';
    var hasColor = styles && !isTransparentColor(styles['background-color']);
    if (!hasImage) return hasColor ? 'solid' : 'none';
    var kinds = splitCssList(image).map(function (layer) {
      if (parseGradient(layer)) return 'gradient';
      var url = backgroundUrlOf(layer);
      if (url) return isSvgUrl(url) ? 'svg-pattern' : 'image';
      return 'other';
    });
    var unique = kinds.filter(function (k, i) { return kinds.indexOf(k) === i; });
    if (unique.length > 1) return 'mixed';
    return hasColor && unique[0] !== 'gradient' ? 'mixed' : unique[0];
  }

  var ICON_FONT_FAMILIES = [
    'font awesome', 'fontawesome', 'material icons', 'material symbols',
    'glyphicons', 'ionicons', 'themify', 'feather', 'remixicon',
    'bootstrap-icons', 'dashicons', 'eicons'
  ];

  function firstFontFamily(stack) {
    if (!stack) return '';
    return String(stack).split(',')[0].replace(/["']/g, '').trim();
  }

  function fontFamilyList(stack) {
    if (!stack) return [];
    return splitCssList(stack).map(function (part) {
      return part.replace(/["']/g, '').trim();
    }).filter(Boolean);
  }

  /* Pseudo-element classification (K2), Inferred with the evidence
   * used recorded in basis. Content text itself is the computed
   * content value (Measured, in styles.content); only the class is
   * inferred. */
  function classifyPseudo(styles) {
    var content = (styles.content || '').trim();
    var inner = content.replace(/^["']|["']$/g, '');
    var family = firstFontFamily(styles['font-family']).toLowerCase();
    var basis = [];
    var hasPrivateUse = false;
    for (var i = 0; i < inner.length; i++) {
      var code = inner.charCodeAt(i);
      if (code >= 0xE000 && code <= 0xF8FF) hasPrivateUse = true;
    }
    var bgImage = styles['background-image'] || '';
    var gradient = bgImage && bgImage !== 'none'
      ? splitCssList(bgImage).map(parseGradient).filter(Boolean)[0]
      : null;
    var repeat = styles['background-repeat'] || '';
    var isIconFont = ICON_FONT_FAMILIES.some(function (name) {
      return family === name || family.indexOf(name + ' ') === 0;
    });
    if (isIconFont || hasPrivateUse) {
      if (isIconFont) {
        basis.push('font-family is an icon font (' +
          firstFontFamily(styles['font-family']) + ')');
      }
      if (hasPrivateUse) basis.push('content is a private-use-area glyph');
      return { classification: 'icon-font-glyph', basis: basis };
    }
    if ((gradient && gradient.repeating) ||
        (bgImage && bgImage !== 'none' && repeat &&
         repeat !== 'no-repeat' && !inner)) {
      basis.push(gradient && gradient.repeating
        ? 'repeating gradient background'
        : 'repeating background image with empty content');
      return { classification: 'pattern-layer', basis: basis };
    }
    if (/^(url|counter|counters|attr)\(/i.test(content) ||
        /[a-zA-Z0-9]{2,}/.test(inner)) {
      basis.push(/^(url|counter|counters|attr)\(/i.test(content)
        ? 'content is generated from ' + content.split('(')[0] + '()'
        : 'content carries readable text');
      return { classification: 'content-bearing', basis: basis };
    }
    basis.push(inner
      ? 'content is a single decorative symbol'
      : 'empty content box used as decoration');
    if (!isTransparentColor(styles['background-color'])) {
      basis.push('solid background colour forms the decoration');
    }
    if (bgImage && bgImage !== 'none') {
      basis.push('background image/gradient forms the decoration');
    }
    return { classification: 'decorative', basis: basis };
  }

  var PSEUDO_PROPS = [
    'content', 'display', 'position', 'top', 'right', 'bottom', 'left',
    'width', 'height', 'background-color', 'background-image',
    'background-size', 'background-position', 'background-repeat',
    'color', 'font-family', 'font-size', 'font-weight', 'font-style',
    'line-height', 'letter-spacing', 'text-transform',
    'border-top-width', 'border-right-width', 'border-bottom-width',
    'border-left-width', 'border-top-style', 'border-right-style',
    'border-bottom-style', 'border-left-style', 'border-top-color',
    'border-right-color', 'border-bottom-color', 'border-left-color',
    'border-top-left-radius', 'border-top-right-radius',
    'border-bottom-right-radius', 'border-bottom-left-radius',
    'transform', 'opacity', 'z-index', 'overflow', 'clip-path',
    'mask-image', 'pointer-events', 'animation-name',
    'animation-duration', 'animation-timing-function',
    'animation-delay', 'animation-iteration-count',
    'background-blend-mode', 'box-shadow', 'text-shadow',
    'filter', 'backdrop-filter', 'mix-blend-mode',
    'outline-width', 'outline-style', 'outline-color',
    'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'vertical-align'
  ];

  /* Full pseudo-element capture (K1/K3/K4). A pseudo-element exists
   * only when content generates a box (not none/normal); empty-string
   * content is a real decorative box. Checked-and-absent is a
   * Measured absence; a read failure is Not Detected. The two are
   * never conflated. Legacy content/background_color/background_image/
   * color keys stay for existing consumers (mapper). */
  function pseudoOf(el, state, compId) {
    var result = {};
    var failures = 0;
    var assetEntries = [];
    ['::before', '::after'].forEach(function (pseudo) {
      var which = pseudo.replace('::', '');
      try {
        var cs = window.getComputedStyle(el, pseudo);
        var content = (cs.getPropertyValue('content') || '').trim();
        if (!content || content === 'none' || content === 'normal') return;
        var styles = {};
        PSEUDO_PROPS.forEach(function (prop) {
          var value = cs.getPropertyValue(prop);
          if (value) {
            value = value.trim();
            if (value.toLowerCase().indexOf('url(') !== -1) {
              value = trackedCssUrls(value);
            }
            styles[prop] = value;
          }
        });
        var classified = classifyPseudo(styles);
        var entry = {
          content: content,
          background_color: styles['background-color'] || '',
          background_image: styles['background-image'] || '',
          color: styles.color || '',
          styles: styles,
          classification: classified.classification,
          classification_evidence: 'Inferred',
          basis: classified.basis,
          evidence: 'Measured',
          asset_refs: []
        };
        var gradient = entry.background_image &&
          entry.background_image !== 'none'
          ? splitCssList(entry.background_image)
              .map(parseGradient).filter(Boolean)[0]
          : null;
        if (gradient) entry.gradient = gradient;
        if (entry.background_image && entry.background_image !== 'none') {
          splitCssList(entry.background_image).forEach(function (layer) {
            var url = backgroundUrlOf(layer);
            if (!url) return;
            if (suspiciousDeclValue('url("' + url + '")')) {
              entry.asset_redacted_count =
                (entry.asset_redacted_count || 0) + 1;
              return;
            }
            assetEntries.push({
              type: 'image', kind: 'background',
              url: url,
              context: 'pseudo-' + which + '-background',
              usage: '::' + which + ' background of ' + compId,
              component_id: compId,
              pseudo: which,
              evidence: 'Measured'
            });
          });
        }
        result[which] = entry;
      } catch (e) {
        failures++;
        recordNotDetected(state, 'pseudo-element-styles',
          'Pseudo-element computed styles could not be read for some ' +
          'elements; those pseudo-elements were not inspected.',
          { tag: el.tagName.toLowerCase(), pseudo: pseudo });
      }
    });
    var present = Object.keys(result).length > 0;
    return {
      pseudo: present ? result : null,
      status: present
        ? (failures ? 'partial' : 'present')
        : (failures ? 'not-inspected' : 'checked-absent'),
      failures: failures,
      asset_entries: assetEntries
    };
  }

  /* Asset bookkeeping with component references (K3). Assets stay a
   * deduplicated list; each component records pending references that
   * assembleBlueprint resolves to asset ids. No downloading happens
   * in this phase; references are ready for Phase 5. */
  function addAssetRef(state, comp, entry) {
    var key = JSON.stringify(entry);
    if (!state.assets.has(key) && state.assets.size >= MAX_ASSETS) {
      /* Phase 5 C5 cap: truncation is counted and reported in
       * capture_record.asset_discovery, never silent. The
       * component reference is not added, so no dangling ref is
       * created for a truncated sighting. */
      if (state.caps && state.caps.assets) {
        state.caps.assets.hit = true;
        state.caps.assets.count++;
      }
      return false;
    }
    state.assets.add(key);
    if (comp) {
      comp.asset_refs = comp.asset_refs || [];
      comp.asset_refs.push({
        type: entry.type,
        url: entry.url || '',
        context: entry.context || '',
        usage: entry.usage || entry.context || entry.type,
        pseudo: entry.pseudo || null
      });
    }
    return true;
  }

  function resolveAssetRefs(allSections, assets) {
    assets.forEach(function (asset, i) { asset.id = 'asset-' + (i + 1); });
    function keyOf(type, url, context, componentId) {
      return [type, url, context || '', componentId || ''].join('|');
    }
    var byKey = {};
    assets.forEach(function (asset) {
      byKey[keyOf(asset.type, asset.url, asset.context,
        asset.component_id)] = asset.id;
      var loose = keyOf(asset.type, asset.url, asset.context, '');
      if (!byKey[loose]) byKey[loose] = asset.id;
    });
    allSections.forEach(function (section) {
      (function walk(comp) {
        if (comp.asset_refs) {
          var ids = [];
          comp.asset_refs.forEach(function (ref) {
            var id = byKey[keyOf(ref.type, ref.url, ref.context, comp.id)] ||
              byKey[keyOf(ref.type, ref.url, ref.context, '')];
            if (id && ids.indexOf(id) === -1) ids.push(id);
            if (id && ref.pseudo && comp.pseudo && comp.pseudo[ref.pseudo] &&
                comp.pseudo[ref.pseudo].asset_refs.indexOf(id) === -1) {
              comp.pseudo[ref.pseudo].asset_refs.push(id);
            }
          });
          comp.asset_refs = ids;
          if (ids.length) comp.evidence.asset_refs = 'Measured';
          else delete comp.asset_refs;
        }
        comp.children.forEach(walk);
      })(section.root);
    });
  }


  /* ---------------------------------------------------------------- */
  /* Phase 5 Group C discovery completion. Attributes and computed    */
  /* styles only: no asset file is fetched, no media playback is      */
  /* started, and every URL goes through trackedUrlDetailed so       */
  /* token-bearing parameters are stripped with names recorded.       */
  /* ---------------------------------------------------------------- */

  function assetEntryWithStripped(entry, tracked) {
    if (tracked.stripped_parameters.length) {
      entry.stripped_parameters = tracked.stripped_parameters;
    }
    return entry;
  }

  /* C1: favicon/touch/mask icons, preload images and Open Graph /
   * Twitter card images from the document head. */
  function discoverHeadAssets(state) {
    var found = 0;
    var scope = null;
    try {
      scope = document.head || document;
    } catch (e) { scope = document; }
    if (!scope || !scope.querySelectorAll) return found;
    var ogAlt = '';
    var metas = [];
    var links = [];
    try {
      metas = Array.prototype.slice.call(
        scope.querySelectorAll('meta'));
      links = Array.prototype.slice.call(
        scope.querySelectorAll('link'));
    } catch (e) {
      recordNotDetected(state, 'head-asset-discovery',
        'Document head could not be inspected for favicon, ' +
        'preload and social metadata assets; they are ' +
        'Not Detected, not assumed absent.', {}, false);
      return found;
    }
    metas.forEach(function (meta) {
      var property = (meta.getAttribute('property') || '')
        .toLowerCase();
      if (property === 'og:image:alt') {
        ogAlt = meta.getAttribute('content') || '';
      }
    });
    links.forEach(function (link) {
      var rel = (link.getAttribute('rel') || '').toLowerCase()
        .split(/\s+/).filter(Boolean);
      var href = link.getAttribute('href') || '';
      if (!href) return;
      var context = null;
      var usage = null;
      var kind = 'icon';
      var type = 'icon';
      if (rel.indexOf('apple-touch-icon') !== -1 ||
          rel.indexOf('apple-touch-icon-precomposed') !== -1) {
        context = 'apple-touch-icon';
        usage = 'touch icon (link rel=apple-touch-icon)';
      } else if (rel.indexOf('mask-icon') !== -1) {
        context = 'mask-icon';
        usage = 'mask icon (link rel=mask-icon)';
      } else if (rel.indexOf('icon') !== -1) {
        context = rel.indexOf('shortcut') !== -1
          ? 'shortcut-icon' : 'favicon';
        usage = 'favicon (link rel=' +
          (context === 'shortcut-icon' ? 'shortcut icon' : 'icon') +
          ')';
      } else if (rel.indexOf('preload') !== -1 &&
          ((link.getAttribute('as') || '').toLowerCase() ===
            'image' ||
           /^image\//i.test(link.getAttribute('type') || '') ||
           link.getAttribute('imagesrcset'))) {
        context = 'preload-image';
        usage = 'preloaded image (link rel=preload as=image)';
        kind = 'image';
        type = 'image';
      } else {
        return;
      }
      var tracked = trackedUrlDetailed(href);
      if (tracked.url) {
        if (addAssetRef(state, null, assetEntryWithStripped({
          type: type, kind: kind, url: tracked.url,
          context: context, usage: usage,
          sizes: link.getAttribute('sizes') || '',
          declared_type: link.getAttribute('type') || '',
          evidence: 'Source'
        }, tracked))) found++;
      }
      var imageSrcset = link.getAttribute('imagesrcset');
      if (context === 'preload-image' && imageSrcset) {
        parseSrcset(imageSrcset).forEach(function (cand) {
          if (!cand.url) return;
          if (addAssetRef(state, null, {
            type: 'image', kind: 'image', url: cand.url,
            context: 'preload-image',
            usage: 'preloaded image candidate (imagesrcset)',
            descriptor: cand.descriptor || '',
            sizes: link.getAttribute('imagesizes') || '',
            declared_type: link.getAttribute('type') || '',
            evidence: 'Source'
          })) found++;
        });
      }
    });
    metas.forEach(function (meta) {
      var property = (meta.getAttribute('property') || '')
        .toLowerCase();
      var name = (meta.getAttribute('name') || '').toLowerCase();
      var context = null;
      var usage = null;
      if (property === 'og:image' || property === 'og:image:url' ||
          property === 'og:image:secure_url') {
        context = 'og-image';
        usage = 'Open Graph image (og:image)';
      } else if (name === 'twitter:image' ||
          name === 'twitter:image:src') {
        context = 'twitter-image';
        usage = 'Twitter card image (twitter:image)';
      } else {
        return;
      }
      var content = meta.getAttribute('content') || '';
      if (!content) return;
      var tracked = trackedUrlDetailed(content);
      if (!tracked.url) return;
      var entry = {
        type: 'image', kind: 'image', url: tracked.url,
        context: context, usage: usage, evidence: 'Source'
      };
      if (context === 'og-image' && ogAlt) {
        entry.alt = ogAlt;
        entry.alt_present = true;
      }
      if (addAssetRef(state, null,
          assetEntryWithStripped(entry, tracked))) found++;
    });
    return found;
  }

  function fontHostClass(url, family, embedded) {
    if (embedded || /^data:/i.test(url || '')) {
      return 'embedded-data';
    }
    var host = '';
    var sameOrigin = false;
    try {
      var parsed = new URL(url, window.location.href);
      host = parsed.hostname.toLowerCase();
      sameOrigin = parsed.origin ===
        new URL(window.location.href).origin;
    } catch (e) { host = ''; }
    if (host === 'fonts.gstatic.com' ||
        host === 'fonts.googleapis.com') {
      return 'google-fonts';
    }
    var lower = String(family || '').toLowerCase();
    for (var i = 0; i < ICON_FONT_FAMILIES.length; i++) {
      if (lower.indexOf(ICON_FONT_FAMILIES[i]) !== -1) {
        return 'icon-font';
      }
    }
    if (/\bicons?\b/.test(lower)) return 'icon-font';
    return sameOrigin ? 'self-hosted' : 'external';
  }

  /* C3: declared @font-face src_urls become font asset entries
   * linked to family/weight/style. Embedded data fonts are
   * recorded generated/inline with no download offer. No font
   * file is fetched. */
  function fontAssetEntries(state, fonts) {
    var found = 0;
    ((fonts && fonts.declared) || []).forEach(function (declared) {
      if (!declared || !declared.family) return;
      var urls = (declared.src_urls || []).filter(Boolean);
      if (!urls.length && declared.src_embedded) {
        if (addAssetRef(state, null, {
          type: 'font-file', kind: 'font', url: 'data:font/woff2',
          context: 'font-face-embedded',
          usage: 'embedded @font-face source for ' +
            declared.family,
          font_family: declared.family,
          font_weight: declared.weight || null,
          font_style: declared.style || null,
          host_class: 'embedded-data', embedded: true,
          evidence: 'Source'
        })) found++;
        return;
      }
      urls.forEach(function (url) {
        var tracked = trackedUrlDetailed(url);
        if (!tracked.url) return;
        if (addAssetRef(state, null, assetEntryWithStripped({
          type: 'font-file', kind: 'font', url: tracked.url,
          context: 'font-face',
          usage: '@font-face source for ' + declared.family,
          font_family: declared.family,
          font_weight: declared.weight || null,
          font_style: declared.style || null,
          host_class: fontHostClass(tracked.url,
            declared.family, false),
          embedded: false,
          evidence: 'Source'
        }, tracked))) found++;
      });
    });
    return found;
  }

  /* C4: media inside a hidden subtree. Source attributes and
   * intrinsic size only; hidden text and form values are never
   * read. The parent component id attributes the usage location. */
  function scanHiddenAssets(state, rootEl, visibility, parentId) {
    if (!state.hiddenAssetScan) {
      state.hiddenAssetScan = { roots: 0, subtree_roots: 0,
        found: 0, truncated: 0 };
    }
    state.hiddenAssetScan.roots++;
    if (rootEl.children && rootEl.children.length) {
      state.hiddenAssetScan.subtree_roots++;
    }
    var candidates = [];
    function consider(el) {
      if (!el || !el.tagName) return;
      if (['IMG', 'VIDEO', 'INPUT', 'EMBED', 'OBJECT']
          .indexOf(el.tagName) !== -1) {
        candidates.push(el);
      }
    }
    consider(rootEl);
    try {
      if (rootEl.querySelectorAll) {
        Array.prototype.slice.call(rootEl.querySelectorAll(
          'img, video, input, embed, object')).forEach(consider);
      }
    } catch (e) { /* descendants stay Not Detected via summary */ }
    candidates.forEach(function (el, i) {
      if (i >= MAX_HIDDEN_ASSET_SCAN) {
        state.hiddenAssetScan.truncated++;
        return;
      }
      var tag = el.tagName;
      function record(rawUrl, entry) {
        var tracked = trackedUrlDetailed(rawUrl || '');
        if (!tracked.url) return;
        entry.url = tracked.url;
        entry.visibility = visibility;
        entry.evidence = 'Source';
        if (parentId) entry.component_id = parentId;
        if (addAssetRef(state, null,
            assetEntryWithStripped(entry, tracked))) {
          state.hiddenAssetScan.found++;
        }
      }
      if (tag === 'IMG') {
        record(el.currentSrc || el.getAttribute('src'), {
          type: 'image', kind: 'image',
          alt: el.getAttribute('alt') || '',
          alt_present: el.getAttribute('alt') !== null,
          context: 'hidden-image', usage: 'hidden image source',
          intrinsic: {
            width: typeof el.naturalWidth === 'number'
              ? el.naturalWidth : null,
            height: typeof el.naturalHeight === 'number'
              ? el.naturalHeight : null
          },
          rendered: { width: 0, height: 0 }
        });
      } else if (tag === 'VIDEO') {
        record(el.currentSrc || el.getAttribute('src'), {
          type: 'video', kind: 'video',
          context: 'hidden-video', usage: 'hidden video source',
          intrinsic: {
            width: typeof el.videoWidth === 'number'
              ? el.videoWidth : null,
            height: typeof el.videoHeight === 'number'
              ? el.videoHeight : null
          },
          rendered: { width: 0, height: 0 }
        });
        record(el.getAttribute('poster'), {
          type: 'image', kind: 'poster',
          context: 'video-poster', usage: 'hidden video poster',
          rendered: { width: 0, height: 0 }
        });
      } else if (tag === 'INPUT') {
        if ((el.getAttribute('type') || '').toLowerCase() !==
            'image') return;
        record(el.getAttribute('src'), {
          type: 'image', kind: 'image',
          alt: el.getAttribute('alt') || '',
          alt_present: el.getAttribute('alt') !== null,
          context: 'image-input',
          usage: 'hidden image input source',
          rendered: { width: 0, height: 0 }
        });
      } else if (tag === 'EMBED' || tag === 'OBJECT') {
        record(tag === 'EMBED'
          ? el.getAttribute('src') : el.getAttribute('data'), {
          type: 'embed', kind: 'embed',
          context: tag.toLowerCase(),
          usage: 'hidden ' + tag.toLowerCase() + ' media source',
          declared_type: el.getAttribute('type') || '',
          rendered: { width: 0, height: 0 }
        });
      }
    });
  }

  /* C5: discovery summary with per-kind counts, cap truncation
   * and Not Detected records where discovery could not inspect. */
  function assetDiscoveryRecord(state, assets, fonts) {
    var counts = {};
    (assets || []).forEach(function (asset) {
      var kind = asset.kind || asset.type || 'unknown';
      counts[kind] = (counts[kind] || 0) + 1;
    });
    var notDetected = [];
    var inaccessible = fonts &&
        typeof fonts.inaccessible_stylesheets === 'number'
      ? fonts.inaccessible_stylesheets : 0;
    if (inaccessible > 0) {
      notDetected.push({
        kind: 'cross-origin-stylesheet-assets',
        evidence: 'Not Detected', count: inaccessible,
        reason: inaccessible + ' stylesheet(s) refused cssRules ' +
          'access (cross-origin); background and font assets ' +
          'declared only there could not be inspected and were ' +
          'not fetched.'
      });
    }
    var shadowCount = 0;
    var pseudoCount = 0;
    (state.notDetected || []).forEach(function (entry) {
      if (entry.kind === 'possible-closed-shadow-root' ||
          entry.kind === 'custom-element-shadow-unknown') {
        shadowCount += entry.count || 1;
      }
      if (entry.kind === 'pseudo-element-styles') {
        pseudoCount += entry.count || 1;
      }
    });
    if (shadowCount > 0) {
      notDetected.push({
        kind: 'possible-closed-shadow-assets',
        evidence: 'Not Detected', count: shadowCount,
        reason: 'Custom element(s) may hold closed shadow ' +
          'content; assets inside it, if any, are unreadable ' +
          'from outside and were not captured.'
      });
    }
    if (pseudoCount > 0) {
      notDetected.push({
        kind: 'pseudo-element-assets',
        evidence: 'Not Detected', count: pseudoCount,
        reason: 'Pseudo-element computed styles could not be ' +
          'read for some elements; their background assets are ' +
          'Not Detected.'
      });
    }
    var scan = state.hiddenAssetScan ||
      { roots: 0, subtree_roots: 0, found: 0, truncated: 0 };
    if (scan.subtree_roots > 0) {
      notDetected.push({
        kind: 'hidden-subtree-backgrounds',
        evidence: 'Not Detected', count: scan.subtree_roots,
        reason: 'Hidden subtree media sources were scanned, ' +
          'but computed backgrounds inside hidden subtrees ' +
          'were not inspected.'
      });
    }
    if (scan.truncated > 0) {
      notDetected.push({
        kind: 'hidden-asset-scan-cap',
        evidence: 'Not Detected', count: scan.truncated,
        reason: 'Hidden asset scan truncated at ' +
          MAX_HIDDEN_ASSET_SCAN + ' media elements per hidden ' +
          'root; the remainder was not inspected.'
      });
    }
    var truncated = state.caps && state.caps.assets
      ? state.caps.assets.count : 0;
    return {
      status: truncated > 0 || notDetected.length
        ? 'partial' : 'captured',
      evidence: 'Measured',
      total_discovered: (assets || []).length,
      truncated_count: truncated,
      cap: { limit: MAX_ASSETS, hit: truncated > 0 },
      counts_by_kind: counts,
      hidden_scan: {
        roots: scan.roots, subtree_roots: scan.subtree_roots || 0,
        found: scan.found, truncated: scan.truncated
      },
      not_detected: notDetected,
      note: 'Discovery reads attributes and computed styles ' +
        'only; no asset file was fetched or downloaded, and ' +
        'media playback was never started.'
    };
  }

  /* Descriptive section naming (J3), Inferred. Landmark first, then
   * an explicit aria-label, then the first heading, then the
   * classified type, then an honest generic fallback. */
  function sectionNameFor(rootEl, root, type, id) {
    var tag = rootEl && rootEl.tagName
      ? rootEl.tagName.toLowerCase() : root.tag;
    if (type === 'header' || tag === 'header') {
      return { name: 'Header', basis: { kind: 'landmark', tag: tag } };
    }
    if (type === 'footer' || tag === 'footer') {
      return { name: 'Footer', basis: { kind: 'landmark', tag: tag } };
    }
    var aria = rootEl && rootEl.getAttribute
      ? rootEl.getAttribute('aria-label') : null;
    if (aria && aria.trim()) {
      return {
        name: cleanText(aria).slice(0, 80),
        basis: { kind: 'aria-label' }
      };
    }
    var heading = null;
    (function walk(comp) {
      if (heading) return;
      if (comp.type === 'heading' && comp.text) { heading = comp; return; }
      comp.children.forEach(walk);
    })(root);
    if (heading) {
      /* PF7-055 full heading: join descendant span
       * text so the name is never truncated mid-phrase. */
      var nameParts = [];
      (function collectText(comp) {
        if (comp.text) nameParts.push(comp.text);
        (comp.children || []).forEach(collectText);
      })(heading);
      return {
        name: nameParts.join(' ').replace(/\s+/g, ' ')
          .trim().slice(0, 200),
        basis: {
          kind: 'first-heading',
          component_id: heading.id,
          tag: heading.tag
        }
      };
    }
    var typeNames = {
      hero: 'Hero section', form: 'Form section', faq: 'FAQ section',
      'card-group': 'Card group section', nav: 'Navigation section'
    };
    if (typeNames[type]) {
      return { name: typeNames[type], basis: { kind: 'classified-type', type: type } };
    }
    var numberMatch = String(id || '').match(/(\d+)$/);
    var number = numberMatch ? numberMatch[1] : '?';
    return {
      name: 'Section ' + number + ' (unnamed)',
      basis: { kind: 'generic-fallback' }
    };
  }

  function cornerRadiusOf(styles) {
    return [
      styles['border-top-left-radius'] || null,
      styles['border-top-right-radius'] || null,
      styles['border-bottom-right-radius'] || null,
      styles['border-bottom-left-radius'] || null
    ];
  }

  function borderRecordOf(comp) {
    var styles = comp.styles || {};
    return {
      width: comp.box_model.border_width.slice(),
      style: [
        styles['border-top-style'] || null,
        styles['border-right-style'] || null,
        styles['border-bottom-style'] || null,
        styles['border-left-style'] || null
      ],
      color: [
        styles['border-top-color'] || null,
        styles['border-right-color'] || null,
        styles['border-bottom-color'] || null,
        styles['border-left-color'] || null
      ],
      radius: cornerRadiusOf(styles)
    };
  }

  /* Per-section background and decorative analysis (L6). Layer values
   * are Measured copies; type, overlay and pattern classification
   * are Inferred with basis. Overlay absence is reported as
   * none-detected from the captured evidence, never as proof that
   * no overlay exists in any state. */
  function analyzeBackground(section) {
    var root = section.root;
    var styles = root.styles || {};
    var basis = [];
    var image = styles['background-image'] || '';
    var layerImages = image && image !== 'none' ? splitCssList(image) : [];
    var rawLayers = (root.background && root.background.layers) || [];
    var layers = layerImages.map(function (layerImage, i) {
      var raw = rawLayers[i] || {};
      var gradient = parseGradient(layerImage);
      var url = backgroundUrlOf(layerImage);
      var layer = {
        kind: gradient ? 'gradient'
          : (url ? (isSvgUrl(url) ? 'svg-pattern' : 'image') : 'other'),
        image: layerImage,
        size: raw.size || styles['background-size'] || '',
        position: raw.position || styles['background-position'] || '',
        repeat: raw.repeat || styles['background-repeat'] || '',
        attachment: raw.attachment || styles['background-attachment'] || '',
        blend_mode: raw.blend_mode || styles['background-blend-mode'] || ''
      };
      if (gradient) layer.gradient = gradient;
          if (url && !suspiciousDeclValue('url("' + url + '")')) layer.url = trackedUrl(url);
      return layer;
    });
    var color = styles['background-color'] || '';
    var hasColor = !isTransparentColor(color);

    var descendants = [];
    (function walk(comp) {
      comp.children.forEach(function (child) {
        descendants.push(child);
        walk(child);
      });
    })(root);
    var sectionArea = Math.max(1, root.bbox.width * root.bbox.height);
    function coversSection(comp) {
      return comp.bbox.width * comp.bbox.height >= sectionArea * 0.8;
    }
    var decorativeMedia = descendants.filter(function (comp) {
      var positioned = comp.styles.position === 'absolute' ||
        comp.styles.position === 'fixed';
      return (comp.tag === 'video' || comp.tag === 'svg' ||
        comp.tag === 'img') && (positioned || coversSection(comp));
    }).slice(0, 5).map(function (comp) {
      return {
        component_id: comp.id,
        tag: comp.tag,
        position: comp.styles.position || null,
        bbox: comp.bbox,
        covers_section: coversSection(comp),
        evidence: 'Measured'
      };
    });
    var hasVideo = decorativeMedia.some(function (m) {
      return m.tag === 'video';
    });
    var inlineSvg = decorativeMedia.some(function (m) {
      return m.tag === 'svg';
    });

    var pseudoLayers = [];
    if (root.pseudo) {
      ['before', 'after'].forEach(function (which) {
        var entry = root.pseudo[which];
        if (!entry) return;
        pseudoLayers.push({
          pseudo: which,
          classification: entry.classification,
          background_color: entry.background_color,
          background_image: entry.background_image,
          background_size: entry.styles['background-size'] ||
            null,
          background_position:
            entry.styles['background-position'] || null,
          background_repeat:
            entry.styles['background-repeat'] || null,
          animation_name: entry.styles['animation-name'] &&
            entry.styles['animation-name'] !== 'none'
            ? entry.styles['animation-name'] : null,
          animation_duration:
            entry.styles['animation-duration'] || null,
          animation_timing_function:
            entry.styles['animation-timing-function'] || null,
          animation_iteration_count:
            entry.styles['animation-iteration-count'] || null,
          position: entry.styles.position || null,
          asset_refs: entry.asset_refs.slice(),
          evidence: 'Measured'
        });
      });
    }

    /* Overlay: translucent gradient above an image layer, a covering
     * pseudo-element, or a covering positioned child with a
     * translucent background. */
    var overlay = null;
    if (layers.length >= 2 && layers[0].gradient &&
        layers.slice(1).some(function (l) { return l.kind === 'image' || l.kind === 'svg-pattern'; })) {
      var alphas = layers[0].gradient.stops.map(function (stop) {
        return parseColorAlpha(stop.color);
      }).filter(function (a) { return a !== null && a < 1; });
      if (alphas.length) {
        overlay = {
          color: layers[0].gradient.stops[0].color,
          opacity: alphas[0],
          evidence: 'Inferred',
          basis: 'Translucent gradient layer above a background image layer'
        };
      }
    }
    if (!overlay && root.pseudo) {
      ['before', 'after'].forEach(function (which) {
        if (overlay) return;
        var entry = root.pseudo[which];
        if (!entry) return;
        var alpha = parseColorAlpha(entry.background_color);
        var covering = entry.styles.position === 'absolute' &&
          (entry.styles.width === '100%' || entry.styles.right === '0px') &&
          (entry.styles.height === '100%' || entry.styles.bottom === '0px');
        if (covering && alpha !== null && alpha > 0 && alpha < 1) {
          overlay = {
            color: entry.background_color,
            opacity: alpha,
            evidence: 'Inferred',
            basis: 'Covering ::' + which +
              ' pseudo-element with translucent background'
          };
        }
      });
    }
    if (!overlay) {
      var overlayChild = descendants.filter(function (comp) {
        var alpha = parseColorAlpha(comp.styles['background-color']);
        return (comp.styles.position === 'absolute' ||
          comp.styles.position === 'fixed') && coversSection(comp) &&
          alpha !== null && alpha > 0 && alpha < 1;
      })[0];
      if (overlayChild) {
        overlay = {
          color: overlayChild.styles['background-color'],
          opacity: parseColorAlpha(overlayChild.styles['background-color']),
          component_id: overlayChild.id,
          evidence: 'Inferred',
          basis: 'Positioned child covering the section with a ' +
            'translucent background'
        };
      }
    }

    var patternClassification = 'not-detected';
    if (pseudoLayers.some(function (l) {
      return l.classification === 'pattern-layer';
    })) {
      patternClassification = 'pseudo-generated';
      basis.push('Root pseudo-element classified as a pattern layer');
    } else if (layers.some(function (l) {
      return l.gradient && l.gradient.repeating;
    })) {
      patternClassification = 'css-generated';
      basis.push('Repeating gradient layer generates the pattern');
    } else if (layers.some(function (l) { return l.url; })) {
      patternClassification = 'downloadable-asset';
      basis.push('Background image URL is a downloadable asset reference');
    } else if (inlineSvg) {
      patternClassification = 'inline-svg';
      basis.push('Decorative inline SVG inside the section');
    } else if (layers.some(function (l) { return l.gradient; })) {
      patternClassification = 'css-generated';
      basis.push('Gradient layer is CSS-generated');
    }

    var kinds = layers.map(function (l) { return l.kind; });
    var type;
    if (hasVideo && !layers.length && !hasColor) type = 'video';
    else if (!layers.length) type = hasColor ? 'solid' : 'none';
    else if (kinds.every(function (k) { return k === kinds[0]; }) &&
             !hasColor && !hasVideo) type = kinds[0];
    else type = 'mixed';
    if (hasVideo && type !== 'video') {
      basis.push('Decorative video media inside the section');
    }

    var border = borderRecordOf(root);
    /* PF7-013: background animation evidence. A gradient
     * with no measured animation is STATIC; movement is
     * never invented. Owner correction 2026-12-12. */
    var rootAnim = animationOf(root);
    var backgroundAnimation = rootAnim ? {
      name: rootAnim.name,
      duration: rootAnim.duration,
      timing_function: rootAnim.timing_function,
      delay: rootAnim.delay,
      iteration_count: rootAnim.iteration_count,
      keyframes: (root.animation && root.animation.keyframes) ||
        keyframesFor(String(rootAnim.name).split(',')[0].trim()),
      evidence: 'Measured'
    } : null;
    return {
      animation: backgroundAnimation,
      animation_status: backgroundAnimation
        ? 'measured' : 'none-detected-static',
      type: type,
      color: color,
      layers: layers,
      overlay: overlay,
      overlay_status: overlay ? 'detected' : 'none-detected',
      blend_modes: layers.map(function (l) { return l.blend_mode; })
        .filter(Boolean),
      clip_path: styles['clip-path'] && styles['clip-path'] !== 'none'
        ? styles['clip-path'] : null,
      mask_image: styles['mask-image'] && styles['mask-image'] !== 'none'
        ? styles['mask-image'] : null,
      separators: {
        top: { width: border.width[0], style: border.style[0], color: border.color[0] },
        bottom: { width: border.width[2], style: border.style[2], color: border.color[2] }
      },
      pseudo_layers: pseudoLayers,
      decorative_media: decorativeMedia,
      pattern_classification: patternClassification,
      evidence: 'Inferred',
      basis: basis
    };
  }

  /* Section record completion (J1): every 5.5 field present on the
   * section, or an explicit null slot labelled Not Detected in the
   * evidence map. Runs after geometry/layout enrichment and asset
   * resolution so layout direction and pseudo asset refs are real. */
  function finalizeSection(section) {
    var root = section.root;
    var styles = root.styles || {};
    var layout = root.layout || null;
    section.width = root.bbox.width;
    section.height = root.bbox.height;
    section.dom_root = {
      component_id: root.id,
      tag: root.tag,
      selector_evidence: root.selector_evidence
    };
    section.margin = root.box_model.margin.slice();
    section.padding = root.box_model.padding.slice();
    section.gap = layout && (layout.flex || layout.grid)
      ? {
          row_px: (layout.flex || layout.grid).row_gap_px,
          column_px: (layout.flex || layout.grid).column_gap_px
        }
      : { row_px: gapPx(styles, 'y'), column_px: gapPx(styles, 'x') };
    section.layout_direction = layout
      ? (layout.flex ? layout.flex.direction : layout.kind)
      : null;
    section.alignment = {
      justify_content: styles['justify-content'] || null,
      align_items: styles['align-items'] || null,
      align_content: styles['align-content'] || null
    };
    section.content_width = {
      width_px: root.box_model.content_box
        ? root.box_model.content_box[2] : null,
      max_width: styles['max-width'] || null,
      max_width_px: parsePx(styles['max-width']),
      min_width: styles['min-width'] || null
    };
    section.background_analysis = analyzeBackground(section);
    section.background = {
      type: section.background_analysis.type,
      color: section.background_analysis.color,
      layers: section.background_analysis.layers,
      pattern_classification:
        section.background_analysis.pattern_classification
    };
    section.border = borderRecordOf(root);
    section.shadow = styles['box-shadow'] && styles['box-shadow'] !== 'none'
      ? styles['box-shadow'] : null;
    section.position_overflow = {
      position: styles.position || null,
      overflow: styles.overflow || null,
      overflow_x: styles['overflow-x'] || null,
      overflow_y: styles['overflow-y'] || null,
      z_index: styles['z-index'] || null
    };
    section.child_ids = root.child_ids.slice();
    if (!('screenshot_ref' in section)) section.screenshot_ref = null;
    if (!('responsive_variations' in section)) {
      section.responsive_variations = null;
    }
    if (!('interactions_animations' in section)) {
      section.interactions_animations = null;
    }
    section.mapping_recommendation = section.elementor_mapping;
    var ev = section.evidence;
    ev.suggested_name = 'Inferred';
    ev.dom_root = 'Source';
    ev.width = 'Measured';
    ev.height = 'Measured';
    ev.margin = 'Measured';
    ev.padding = 'Measured';
    ev.gap = 'Measured';
    ev.layout_direction = layout ? 'Inferred' : 'Not Detected';
    ev.alignment = 'Measured';
    ev.content_width = 'Measured';
    ev.background = 'Inferred';
    ev.background_analysis = 'Inferred';
    ev.border = 'Measured';
    ev.shadow = 'Measured';
    ev.position_overflow = 'Measured';
    ev.child_ids = 'Source';
    ev.boundary = 'Inferred';
    if (section.screenshot_ref === null) {
      ev.screenshot_ref = {
        label: 'Not Detected',
        reason: 'Screenshot pass had not run when this base ' +
          'capture was taken; no screenshot reference exists yet.'
      };
    }
    if (section.responsive_variations === null) {
      ev.responsive_variations = 'Not Detected';
    }
    if (section.interactions_animations === null) {
      ev.interactions_animations = 'Not Detected';
    }
    ev.mapping_recommendation = derivedHintEvidence();
    return section;
  }

  /* Compact J2 component detail record. Values reference the styles,
   * background and geometry bags instead of duplicating them. */
  function detailOf(comp, parent) {
    var styles = comp.styles || {};
    var geometry = comp.geometry || {};
    var share = geometry.share_of_parent_inner_width;
    var sizingRule = 'measured-only';
    if (comp.layout_item && comp.layout_item.kind === 'flex-item' &&
        comp.layout_item.basis && comp.layout_item.basis !== 'auto') {
      sizingRule = 'flex-basis';
    } else if (parsePx(styles['max-width']) !== null &&
        parsePx(styles['max-width']) > 0) {
      sizingRule = 'max-width';
    } else if (share !== null && share !== undefined && share >= 0.99) {
      sizingRule = 'fills-parent-inner-width';
    } else if (parent && parent.layout && parent.layout.kind === 'grid') {
      sizingRule = 'grid-cell';
    }
    var horizontal = null;
    if (parent && geometry.parent_inner_box) {
      var leftGap = geometry.offset ? geometry.offset[0] : null;
      var rightGap = geometry.parent_inner_box[2] -
        (leftGap + comp.bbox.width);
      if (leftGap !== null) {
        horizontal = Math.abs(leftGap - rightGap) <= GEOMETRY_TOLERANCE
          ? 'centred'
          : (leftGap <= GEOMETRY_TOLERANCE ? 'start'
            : (rightGap <= GEOMETRY_TOLERANCE ? 'end' : 'offset'));
      }
    }
    var textBearing = !!(comp.text || comp.type === 'heading' ||
      comp.type === 'text' || comp.type === 'button' ||
      comp.type === 'link' || FORM_CONTROL_TAGS[comp.tag.toUpperCase()]);
    var radius = cornerRadiusOf(styles);
    var hasRadius = radius.some(function (r) {
      return r && r !== '0px' && r !== '0';
    });
    var borderStyles = borderRecordOf(comp).style;
    var hasBorder = comp.box_model.border_width.some(function (w) {
      return w !== null && w > 0;
    }) && borderStyles.some(function (s) { return s && s !== 'none'; });
    var isIconLike = comp.tag === 'svg' ||
      comp.class_names.some(function (name) {
        return /(^|[-_])(fa|fas|far|fab|material-icons|icon)([-_]|$)/i
          .test(name);
      }) || !!(comp.attributes && comp.attributes['data-icon']);
    /* Array forms (documented in schemas/README.md) keep this record
     * affordable at the 5,000-element cap:
     *   sizing:     [width, height, rule, share_of_parent_inner_width]
     *   alignment:  [horizontal, align_self/effective, text_align]
     *   typography: [size, weight, line_height, letter_spacing]
     *   media_box:  [width, height, object_fit] */
    return {
      location: geometry.offset ? geometry.offset.slice() : null,
      sizing: [
        comp.bbox.width, comp.bbox.height, sizingRule,
        share === undefined ? null : share
      ],
      alignment: [
        horizontal,
        comp.layout_item
          ? (comp.layout_item.effective_align ||
             comp.layout_item.align_self || null)
          : (styles['align-self'] || null),
        styles['text-align'] || null
      ],
      inner_padding: comp.box_model.padding.slice(),
      child_spacing: comp.layout && (comp.layout.flex || comp.layout.grid)
        ? [
            (comp.layout.flex || comp.layout.grid).row_gap_px,
            (comp.layout.flex || comp.layout.grid).column_gap_px
          ]
        : null,
      typography: textBearing ? [
        styles['font-size'] || null,
        styles['font-weight'] || null,
        styles['line-height'] || null,
        styles['letter-spacing'] || null
      ] : null,
      background_type: backgroundTypeOf(styles),
      border: hasBorder ? {
        width: comp.box_model.border_width.slice(),
        style: borderStyles
      } : null,
      radius: hasRadius ? radius : null,
      shadow: (styles['box-shadow'] && styles['box-shadow'] !== 'none'
          ? 'box' : '') +
        (styles['text-shadow'] && styles['text-shadow'] !== 'none'
          ? (styles['box-shadow'] && styles['box-shadow'] !== 'none'
              ? '+text' : 'text') : '') || null,
      media_box: (comp.media || isIconLike) ? [
        comp.bbox.width, comp.bbox.height, styles['object-fit'] || null
      ] : null,
      state: null,
      responsive: null
    };
  }

  /* ------------------------------------------------------------------ */
  /* Design tokens, color roles, type scale (L1-L4) and fonts (L5)      */
  /*                                                                     */
  /* Every token carries an occurrence count and capped sample         */
  /* locations ({component_id, section_id}); counts are full, samples  */
  /* are capped so token lists stay small at the element cap. Values   */
  /* are Measured copies; grouping, roles and scale membership are     */
  /* Inferred. One-off spacing values are exceptions, never forced     */
  /* into an invented tidy scale (v4 section 10).                      */
  /* ------------------------------------------------------------------ */
  var MAX_TOKEN_SAMPLES = 3;
  var MAX_TOKENS = 20;

  function tokenBucket(map, key, seed) {
    if (!map[key]) {
      map[key] = seed;
      map[key].count = 0;
      map[key].occurrences = [];
      map[key].evidence = 'Inferred';
    }
    return map[key];
  }

  function tokenHit(bucket, comp, sectionIdOf) {
    bucket.count++;
    if (comp && bucket.occurrences.length < MAX_TOKEN_SAMPLES) {
      bucket.occurrences.push({
        component_id: comp.id,
        section_id: sectionIdOf ? (sectionIdOf[comp.id] || null) : null
      });
    }
  }

  function rankedTokens(map, limit) {
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return b.count - a.count; })
      .slice(0, limit || MAX_TOKENS);
  }

  function buildDesignTokens(flat, sections) {
    var sectionIdOf = {};
    var rootIds = {};
    (sections || []).forEach(function (section) {
      rootIds[section.root.id] = section.id;
      (function walk(comp) {
        sectionIdOf[comp.id] = section.id;
        comp.children.forEach(walk);
      })(section.root);
    });

    var colors = {}, borderColors = {}, buttonColors = {}, linkColors = {};
    var typography = {}, radius = {}, shadows = {};
    var spacing = {}, widths = {}, sectionPaddings = {};
    var buttons = {}, iconSizes = {}, typeScale = {};
    var iconFamilies = {};
    var iconCount = 0;

    function spacingHit(valuePx, usage, comp) {
      if (valuePx === null || valuePx === undefined || valuePx <= 0) return;
      var bucket = tokenBucket(spacing, String(valuePx), {
        value_px: valuePx, usages: {}
      });
      bucket.usages[usage] = (bucket.usages[usage] || 0) + 1;
      tokenHit(bucket, comp, sectionIdOf);
    }

    flat.forEach(function (comp) {
      var s = comp.styles || {};
      [['background-color', 'background'], ['color', 'text']]
        .forEach(function (pair) {
          var v = s[pair[0]];
          if (v && !isTransparentColor(v)) {
            tokenHit(tokenBucket(colors, v + '|' + pair[1], {
              value: v, usage: pair[1]
            }), comp, sectionIdOf);
          }
        });
      ['border-top-color', 'border-right-color',
       'border-bottom-color', 'border-left-color'].forEach(function (prop) {
        var v = s[prop];
        var widthProp = prop.replace('color', 'width');
        var styleProp = prop.replace('color', 'style');
        if (v && !isTransparentColor(v) &&
            parsePx(s[widthProp]) > 0 && s[styleProp] &&
            s[styleProp] !== 'none') {
          tokenHit(tokenBucket(borderColors, v, { value: v }),
            comp, sectionIdOf);
        }
      });
      if (comp.type === 'button' && s['background-color'] &&
          !isTransparentColor(s['background-color'])) {
        tokenHit(tokenBucket(buttonColors, s['background-color'], {
          value: s['background-color']
        }), comp, sectionIdOf);
      }
      if (comp.type === 'link' && s.color && !isTransparentColor(s.color)) {
        tokenHit(tokenBucket(linkColors, s.color, { value: s.color }),
          comp, sectionIdOf);
      }
      if (s['font-family']) {
        var role = /^h[1-6]$/.test(comp.tag) || comp.type === 'heading'
          ? 'heading'
          : (comp.tag === 'p' || comp.type === 'text' ? 'body' : 'other');
        var fkey = [s['font-family'], s['font-size'] || '',
          s['font-weight'] || '', s['line-height'] || '',
          s['letter-spacing'] || ''].join('|');
        tokenHit(tokenBucket(typography, fkey, {
          font_family: s['font-family'],
          font_size: s['font-size'] || '',
          font_weight: s['font-weight'] || '',
          line_height: s['line-height'] || '',
          letter_spacing: s['letter-spacing'] || ''
        }), comp, sectionIdOf);
        if (role !== 'other' && (comp.text || role === 'heading')) {
          var tkey = [role, comp.tag, s['font-family'],
            s['font-size'] || '', s['font-weight'] || '',
            s['line-height'] || '', s['letter-spacing'] || ''].join('|');
          tokenHit(tokenBucket(typeScale, tkey, {
            scale: role,
            level: role === 'heading' ? comp.tag : null,
            font_family: s['font-family'],
            font_size: s['font-size'] || '',
            font_weight: s['font-weight'] || '',
            line_height: s['line-height'] || '',
            letter_spacing: s['letter-spacing'] || ''
          }), comp, sectionIdOf);
        }
      }
      var corners = cornerRadiusOf(s);
      if (corners.some(function (r) { return r && r !== '0px' && r !== '0'; })) {
        var radiusKey = corners.join(' ');
        tokenHit(tokenBucket(radius, radiusKey, {
          value: s['border-radius'] || radiusKey,
          corners: corners,
          asymmetric: corners.some(function (r) { return r !== corners[0]; })
        }), comp, sectionIdOf);
      }
      if (s['box-shadow'] && s['box-shadow'] !== 'none') {
        tokenHit(tokenBucket(shadows, s['box-shadow'], {
          value: s['box-shadow']
        }), comp, sectionIdOf);
      }
      if (comp.box_model) {
        comp.box_model.padding.forEach(function (v) {
          spacingHit(v, 'padding', comp);
        });
        comp.box_model.margin.forEach(function (v) {
          spacingHit(v, 'margin', comp);
        });
      }
      spacingHit(gapPx(s, 'y'), 'row-gap', comp);
      spacingHit(gapPx(s, 'x'), 'column-gap', comp);

      var maxWidthPx = parsePx(s['max-width']);
      if (maxWidthPx !== null && maxWidthPx > 0) {
        tokenHit(tokenBucket(widths, 'max-width|' + maxWidthPx, {
          value_px: maxWidthPx, kind: 'max-width'
        }), comp, sectionIdOf);
      }
      if (rootIds[comp.id]) {
        tokenHit(tokenBucket(widths, 'section-width|' + comp.bbox.width, {
          value_px: comp.bbox.width, kind: 'section-width'
        }), comp, sectionIdOf);
        if (comp.box_model && comp.box_model.content_box) {
          tokenHit(tokenBucket(widths,
            'content-width|' + comp.box_model.content_box[2], {
              value_px: comp.box_model.content_box[2],
              kind: 'content-width'
            }), comp, sectionIdOf);
        }
        var pad = comp.box_model ? comp.box_model.padding : [];
        var padKey = pad.join(',');
        var padBucket = tokenBucket(sectionPaddings, padKey, {
          value: pad.slice(),
          vertical_px: pad[0],
          horizontal_px: pad[1]
        });
        tokenHit(padBucket, comp, sectionIdOf);
      }

      if (comp.type === 'button') {
        var bkey = [
          comp.box_model ? comp.box_model.padding.join(',') : '',
          corners.join(' '), s['background-color'] || '', s.color || '',
          s['font-size'] || '', s['font-weight'] || ''
        ].join('|');
        var buttonBucket = tokenBucket(buttons, bkey, {
          padding: comp.box_model ? comp.box_model.padding.slice() : [],
          radius: corners,
          background_color: s['background-color'] || '',
          color: s.color || '',
          typography: {
            font_family: s['font-family'] || '',
            font_size: s['font-size'] || '',
            font_weight: s['font-weight'] || '',
            line_height: s['line-height'] || '',
            letter_spacing: s['letter-spacing'] || ''
          },
          sample_dimensions: {
            width: comp.bbox ? comp.bbox.width : null,
            height: comp.bbox ? comp.bbox.height : null
          },
          states: null,
          states_evidence: 'Not Detected'
        });
        tokenHit(buttonBucket, comp, sectionIdOf);
      }

      var iconFamily = null;
      var iconBasis = null;
      var classHay = (comp.class_names || []).join(' ');
      if (/(^|\s)(fa|fas|far|fab|fa-solid|fa-regular|fa-brands)(\s|$)|fa-[a-z]/i.test(classHay)) {
        iconFamily = 'Font Awesome';
        iconBasis = 'fa-* class names';
      } else if (/material-icons|material-symbols/i.test(classHay)) {
        iconFamily = 'Material Icons';
        iconBasis = 'material-icons class name';
      } else if (/glyphicon/i.test(classHay)) {
        iconFamily = 'Glyphicons';
        iconBasis = 'glyphicon class names';
      } else if (comp.attributes && comp.attributes['data-icon']) {
        iconFamily = null;
        iconBasis = 'data-icon attribute present, family not named';
      }
      var isIcon = !!iconFamily || comp.tag === 'svg' ||
        /(^|[-_])icon([-_]|$)/i.test(classHay) ||
        !!(comp.attributes && comp.attributes['data-icon']);
      if (isIcon) {
        iconCount++;
        if (iconFamily) {
          var famBucket = tokenBucket(iconFamilies, iconFamily, {
            family: iconFamily, basis: iconBasis
          });
          tokenHit(famBucket, comp, sectionIdOf);
        }
        var iconCorners = cornerRadiusOf(s);
        var iconType = comp.tag === 'svg' ? 'svg'
          : (comp.tag === 'img' || comp.type === 'image')
            ? 'image' : 'icon-font';
        var iconBg = s['background-color'] &&
          !isTransparentColor(s['background-color'])
          ? s['background-color'] : null;
        var iconKey = [
          (comp.bbox ? comp.bbox.width : 0) + 'x' +
            (comp.bbox ? comp.bbox.height : 0),
          iconType, iconBg || '', iconCorners.join(' '),
          s.fill || '', s.stroke || '',
          s['stroke-width'] || '', s.color || ''
        ].join('|');
        tokenHit(tokenBucket(iconSizes, iconKey, {
          width: comp.bbox ? comp.bbox.width : null,
          height: comp.bbox ? comp.bbox.height : null,
          type: iconType,
          background_color: iconBg,
          radius: iconCorners,
          fill: s.fill || null,
          stroke: s.stroke || null,
          stroke_width: s['stroke-width'] || null,
          color: s.color || null
        }), comp, sectionIdOf);
      }
    });

    /* Color roles (L3), Inferred from usage with basis. Missing
     * roles are explicit Not Detected entries, never invented. */
    function topBucket(map, excludeValues) {
      var best = null;
      Object.keys(map).forEach(function (k) {
        var bucket = map[k];
        if (excludeValues && excludeValues.indexOf(bucket.value) !== -1) {
          return;
        }
        if (!best || bucket.count > best.count) best = bucket;
      });
      return best;
    }
    function colorsByUsage(usage) {
      var map = {};
      Object.keys(colors).forEach(function (k) {
        if (colors[k].usage === usage) map[k] = colors[k];
      });
      return map;
    }
    function roleEntry(role, bucket, basis) {
      if (!bucket) {
        return {
          role: role, value: null, count: 0, occurrences: [],
          evidence: 'Not Detected',
          reason: 'No captured usage supports a ' + role +
            ' colour role on this page.'
        };
      }
      return {
        role: role,
        value: bucket.value,
        count: bucket.count,
        occurrences: bucket.occurrences.slice(),
        evidence: 'Inferred',
        basis: basis
      };
    }
    var primary = topBucket(buttonColors) || topBucket(linkColors);
    var secondary = topBucket(buttonColors,
      primary ? [primary.value] : []) ||
      topBucket(linkColors, primary ? [primary.value] : []);
    var backgroundRole = topBucket(colorsByUsage('background'));
    var surfaceRole = topBucket(colorsByUsage('background'),
      backgroundRole ? [backgroundRole.value] : []);
    var textRole = topBucket(colorsByUsage('text'));
    var mutedCandidates = {};
    Object.keys(colors).forEach(function (k) {
      var bucket = colors[k];
      if (bucket.usage !== 'text') return;
      if (textRole && bucket.value === textRole.value) return;
      var rgb = bucket.value.match(
        /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
      if (!rgb) return;
      var channels = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
      var spread = Math.max.apply(null, channels) -
        Math.min.apply(null, channels);
      var lightness = channels.reduce(function (a, b) { return a + b; }, 0) / 3;
      if (spread <= 24 && lightness >= 70 && lightness <= 200) {
        mutedCandidates[k] = bucket;
      }
    });
    var colorRoles = [
      roleEntry('primary', primary,
        'Most frequent button background (or link colour) usage'),
      roleEntry('secondary', secondary,
        'Next most frequent button/link colour distinct from primary'),
      roleEntry('accent', secondary,
        'Secondary interactive colour used as the accent; same ' +
        'evidence as secondary where only two interactive colours exist'),
      roleEntry('background', backgroundRole,
        'Most frequent background colour usage'),
      roleEntry('surface', surfaceRole,
        'Next most frequent background colour, used on surfaces/cards'),
      roleEntry('text', textRole, 'Most frequent text colour usage'),
      roleEntry('muted', topBucket(mutedCandidates),
        'Low-saturation mid-lightness text colour distinct from text'),
      roleEntry('border', topBucket(borderColors),
        'Most frequent visible border colour'),
      {
        role: 'state', value: null, count: 0, occurrences: [],
        evidence: 'Not Detected',
        reason: 'Hover/focus state colours are not captured in the ' +
          'base capture; the high-fidelity pass may fill them.'
      }
    ];
    /* Accent must not silently duplicate primary; when no secondary
     * exists the accent entry above is already Not Detected. */

    var spacingAll = Object.keys(spacing).map(function (k) {
      return spacing[k];
    });
    var spacingScale = spacingAll.filter(function (t) { return t.count >= 3; })
      .sort(function (a, b) { return a.value_px - b.value_px; })
      .slice(0, MAX_TOKENS);
    var spacingExceptions = spacingAll
      .filter(function (t) { return t.count < 3; })
      .sort(function (a, b) { return b.count - a.count; })
      .slice(0, MAX_TOKENS);

    var topIconFamily = topBucket(iconFamilies);
    return {
      colors: rankedTokens(colors),
      color_roles: colorRoles,
      typography: rankedTokens(typography),
      type_scale: Object.keys(typeScale).map(function (k) {
        return typeScale[k];
      }).sort(function (a, b) {
        if (a.scale !== b.scale) return a.scale === 'heading' ? -1 : 1;
        return (parsePx(b.font_size) || 0) - (parsePx(a.font_size) || 0);
      }).slice(0, MAX_TOKENS),
      spacing: spacingScale,
      spacing_exceptions: spacingExceptions,
      widths: rankedTokens(widths),
      section_paddings: rankedTokens(sectionPaddings),
      buttons: rankedTokens(buttons),
      icons: rankedTokens(iconSizes),
      icon_family: topIconFamily ? {
        family: topIconFamily.family,
        count: topIconFamily.count,
        occurrences: topIconFamily.occurrences.slice(),
        evidence: 'Inferred',
        basis: topIconFamily.basis
      } : {
        family: null,
        count: iconCount,
        occurrences: [],
        evidence: 'Not Detected',
        reason: iconCount
          ? 'Icon-like elements were captured but no icon family ' +
            'evidence (fa-*, material-icons, glyphicon classes) was found.'
          : 'No icon elements or icon family evidence were detected.'
      },
      shadows: rankedTokens(shadows),
      radius: rankedTokens(radius)
    };
  }

  var SYSTEM_FONT_FAMILIES = [
    'arial', 'helvetica', 'helvetica neue', 'times new roman', 'times',
    'georgia', 'courier new', 'courier', 'verdana', 'tahoma',
    'trebuchet ms', 'segoe ui', 'system-ui', '-apple-system',
    'blinkmacsystemfont', 'sans-serif', 'serif', 'monospace',
    'cursive', 'fantasy', 'ui-sans-serif', 'ui-serif', 'ui-monospace',
    'ui-rounded', 'inherit', 'initial'
  ];

  function fontSourceClassification(family, declared, links, pageOrigin) {
    var lower = family.toLowerCase();
    var declaredMatch = declared.filter(function (entry) {
      return entry.family.toLowerCase() === lower;
    })[0];
    var googleLink = links.filter(function (link) {
      return /fonts\.googleapis\.com/i.test(link.href) &&
        link.families.some(function (f) {
          return f.toLowerCase() === lower;
        });
    })[0];
    if (googleLink) {
      return {
        classification: 'google', evidence: 'Source',
        basis: 'Google Fonts stylesheet link declares this family'
      };
    }
    if (declaredMatch) {
      var src = declaredMatch.src_urls[0] || '';
      if (/fonts\.gstatic\.com/i.test(src)) {
        return {
          classification: 'google', evidence: 'Source',
          basis: '@font-face source is hosted on fonts.gstatic.com'
        };
      }
      if (/^data:/i.test(src) || declaredMatch.src_embedded) {
        return {
          classification: 'self-hosted', evidence: 'Source',
          basis: '@font-face source is embedded in the stylesheet'
        };
      }
      if (src) {
        var sameOrigin = false;
        try {
          sameOrigin = new URL(src, pageOrigin).origin ===
            new URL(pageOrigin).origin;
        } catch (e) { sameOrigin = false; }
        return {
          classification: sameOrigin ? 'self-hosted' : 'external',
          evidence: 'Source',
          basis: sameOrigin
            ? '@font-face source is same-origin with the page'
            : '@font-face source is cross-origin (' +
              'host recorded in declared src_urls)'
        };
      }
      return {
        classification: 'unknown', evidence: 'Not Detected',
        basis: '@font-face declares the family but no readable ' +
          'source URL was captured'
      };
    }
    if (SYSTEM_FONT_FAMILIES.indexOf(lower) !== -1) {
      return {
        classification: 'system', evidence: 'Inferred',
        basis: 'Family name is a known system/generic font and no ' +
          '@font-face declaration was found'
      };
    }
    return {
      classification: 'unknown', evidence: 'Not Detected',
      basis: 'No @font-face declaration, font stylesheet link or ' +
        'system-font match was found; source not guessed'
    };
  }

  /* Font inventory (L5): families/weights actually used (Measured),
   * declared @font-face rules and font stylesheet links (Source),
   * document.fonts where accessible, fallback stacks, and a source
   * classification per family. No font files are downloaded.
   * Cross-origin stylesheets that refuse cssRules access are counted
   * as inaccessible, never silently skipped. */
  function fontInventory(flat) {
    var used = {};
    flat.forEach(function (comp) {
      var stack = comp.styles && comp.styles['font-family'];
      if (!stack) return;
      var family = firstFontFamily(stack);
      if (!family) return;
      var entry = used[family] || {
        family: family, weights: {}, styles: {}, count: 0,
        occurrences: [], fallback_stacks: []
      };
      used[family] = entry;
      entry.count++;
      var weight = comp.styles['font-weight'];
      if (weight) entry.weights[weight] = true;
      var style = comp.styles['font-style'];
      if (style) entry.styles[style] = true;
      if (entry.occurrences.length < MAX_TOKEN_SAMPLES) {
        entry.occurrences.push(comp.id);
      }
      if (entry.fallback_stacks.indexOf(stack) === -1 &&
          entry.fallback_stacks.length < 3) {
        entry.fallback_stacks.push(stack);
      }
    });

    var declared = [];
    var inaccessibleSheets = 0;
    var redactedSrcs = 0;
    try {
      var sheets = document.styleSheets || [];
      for (var i = 0; i < sheets.length; i++) {
        var rules = null;
        try {
          rules = sheets[i].cssRules;
        } catch (e) {
          inaccessibleSheets++;
          continue;
        }
        if (!rules) continue;
        for (var j = 0; j < rules.length; j++) {
          var rule = rules[j];
          var isFontFace = rule.type === 5 ||
            (rule.cssText && /^@font-face/i.test(rule.cssText.trim()));
          if (!isFontFace) continue;
          var styleObj = rule.style || {};
          function decl(name) {
            if (styleObj.getPropertyValue) {
              return styleObj.getPropertyValue(name) || '';
            }
            return styleObj[name] || '';
          }
          var family = firstFontFamily(decl('font-family'));
          if (!family && rule.cssText) {
            var famMatch = rule.cssText.match(
              /font-family\s*:\s*["']?([^;"']+)/i);
            if (famMatch) family = famMatch[1].trim();
          }
          if (!family) continue;
          var srcText = decl('src') || rule.cssText || '';
          var srcUrls = [];
          var embedded = /url\(\s*["']?data:/i.test(srcText);
          var urlMatches = srcText.match(/url\(\s*["']?([^"')]+)["']?\s*\)/gi) || [];
          urlMatches.forEach(function (raw) {
            var url = backgroundUrlOf(raw);
            if (!url || /^data:/i.test(url)) return;
            url = trackedUrl(url);
            if (!url || suspiciousDeclValue('url("' + url + '")')) {
              redactedSrcs++;
              return;
            }
            if (srcUrls.indexOf(url) === -1) srcUrls.push(url);
          });
          declared.push({
            family: family,
            weight: decl('font-weight') || null,
            style: decl('font-style') || null,
            src_urls: srcUrls.slice(0, 4),
            src_embedded: embedded,
            evidence: 'Source'
          });
          if (declared.length >= 100) break;
        }
        if (declared.length >= 100) break;
      }
    } catch (e) {
      inaccessibleSheets++;
    }

    var links = [];
    try {
      var linkEls = document.querySelectorAll
        ? document.querySelectorAll('link') : [];
      for (var k = 0; k < linkEls.length; k++) {
        var href = linkEls[k].getAttribute('href') || '';
        var rel = (linkEls[k].getAttribute('rel') || '').toLowerCase();
        var isFontLink = /fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit\.net|fontawesome/i
          .test(href);
        if (!isFontLink && rel.indexOf('stylesheet') === -1) continue;
        if (!isFontLink) continue;
        href = trackedUrl(href);
        if (!href || suspiciousDeclValue('url("' + href + '")')) {
          redactedSrcs++;
          continue;
        }
        var families = [];
        var familyParams = href.match(/[?&]family=([^&]+)/gi) || [];
        familyParams.forEach(function (param) {
          decodeURIComponent(param.replace(/^[?&]family=/i, ''))
            .split('|').forEach(function (part) {
              var name = part.split(':')[0].replace(/\+/g, ' ').trim();
              if (name) families.push(name);
            });
        });
        links.push({
          href: href, rel: rel, families: families, evidence: 'Source'
        });
      }
    } catch (e) { /* links stay empty; classification says unknown */ }

    var documentFonts = { available: false, loaded: [] };
    try {
      if (document.fonts && document.fonts.forEach) {
        documentFonts.available = true;
        document.fonts.forEach(function (face) {
          if (documentFonts.loaded.length >= 100) return;
          documentFonts.loaded.push({
            family: firstFontFamily(face.family || ''),
            weight: face.weight || null,
            style: face.style || null,
            status: face.status || null
          });
        });
      }
    } catch (e) {
      documentFonts = { available: false, loaded: [] };
    }

    var pageOrigin = '';
    try { pageOrigin = window.location.href; } catch (e) { pageOrigin = ''; }
    var families = Object.keys(used).map(function (name) {
      var entry = used[name];
      return {
        family: entry.family,
        weights: Object.keys(entry.weights).sort(),
        styles: Object.keys(entry.styles).sort(),
        count: entry.count,
        occurrences: entry.occurrences,
        fallback_stacks: entry.fallback_stacks,
        source: fontSourceClassification(
          entry.family, declared, links, pageOrigin),
        evidence: 'Measured'
      };
    }).sort(function (a, b) { return b.count - a.count; });

    return {
      status: inaccessibleSheets ? 'partial' : 'captured',
      evidence: 'Measured',
      families: families,
      declared: declared,
      stylesheet_links: links,
      document_fonts: documentFonts,
      inaccessible_stylesheets: inaccessibleSheets,
      redacted_src_count: redactedSrcs,
      note: 'Families and weights actually used are Measured from ' +
        'computed styles; @font-face declarations and font stylesheet ' +
        'links are Source; source classification basis is recorded ' +
        'per family. No font files were downloaded.'
    };
  }

  /* ------------------------------------------------------------------ */
  /* Header/footer structure, overlays, interactions (Groups M/N/O)     */
  /*                                                                     */
  /* Derived at assembly time from captured components, the hidden     */
  /* inventory (E4) and page geometry (H6) only. Identification is     */
  /* Inferred with basis; underlying text/href/attributes are Source   */
  /* and geometry/styles Measured on the components themselves.        */
  /* Menus, accordions, tabs, carousels and modals are inventoried    */
  /* in their current state and are NEVER opened, clicked or          */
  /* advanced by capture; untested behaviour is Not Detected (O2).     */
  /* ------------------------------------------------------------------ */
  function walkComps(root, fn, parent) {
    fn(root, parent || null);
    (root.children || []).forEach(function (child) {
      walkComps(child, fn, root);
    });
  }
  function compHay(comp) {
    return ((comp.class_names || []).join(' ') + ' ' +
      ((comp.attributes && comp.attributes.id) || '') + ' ' +
      (comp.accessible_name || '')).toLowerCase();
  }
  function compAttr(comp, name) {
    return comp.attributes && comp.attributes[name] !== undefined
      ? comp.attributes[name] : null;
  }
  function deepText(comp, cap) {
    var parts = [];
    walkComps(comp, function (c) { if (c.text) parts.push(c.text); });
    return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, cap || 200);
  }
  function transitionOf(comp) {
    var s = comp.styles || {};
    var duration = s['transition-duration'] || null;
    if (!duration || duration === '0s') return null;
    return {
      property: s['transition-property'] || null,
      duration: duration,
      timing_function: s['transition-timing-function'] || null,
      delay: s['transition-delay'] || null,
      evidence: 'Measured'
    };
  }
  function animationOf(comp) {
    var s = comp.styles || {};
    var name = s['animation-name'] || null;
    if (!name || name === 'none') return null;
    return {
      name: name,
      duration: s['animation-duration'] || null,
      timing_function: s['animation-timing-function'] || null,
      delay: s['animation-delay'] || null,
      iteration_count: s['animation-iteration-count'] || null,
      evidence: 'Measured'
    };
  }
  function relativePosition(comp, section) {
    if (!section || !section.bbox || !section.bbox.width) return null;
    var centre = comp.bbox.x + comp.bbox.width / 2;
    var share = (centre - section.bbox.x) / section.bbox.width;
    return share < 0.34 ? 'left' : (share > 0.66 ? 'right' : 'center');
  }

  /* ---- M2: logo ---- */
  function logoOf(section) {
    var comps = [];
    walkComps(section.root, function (c, parent) {
      comps.push({ comp: c, parent: parent });
    });
    var best = null;
    comps.forEach(function (entry, index) {
      var comp = entry.comp;
      var hay = compHay(comp);
      var parentHay = entry.parent ? compHay(entry.parent) : '';
      var score = 0;
      var basis = [];
      if (/logo|brand/.test(hay)) { score += 3; basis.push('logo/brand class, id or name'); }
      if (/logo|brand/.test(parentHay)) { score += 2; basis.push('inside logo/brand container'); }
      var isMedia = comp.tag === 'img' || comp.tag === 'svg';
      var linkComp = comp.tag === 'a' ? comp
        : (entry.parent && entry.parent.tag === 'a' ? entry.parent : null);
      var href = linkComp ? (linkComp.href || '') : '';
      if (href === '/' || href === '#' || href === '' && comp.tag === 'a' ||
          /^\/(index\.html?)?$/.test(href)) {
        if (isMedia || /logo|brand/.test(hay)) {
          score += 1; basis.push('links home');
        }
      }
      if (index <= 6 && score > 0) { score += 1; basis.push('early in header'); }
      if (!isMedia && !comp.text && !deepText(comp, 60)) score = 0;
      if (score >= 3 && (!best || score > best.score)) {
        best = { comp: comp, parent: entry.parent, score: score,
          basis: basis, index: index, linkComp: linkComp };
      }
    });
    if (!best) return null;
    var comp = best.comp;
    var kind = comp.tag === 'img' ? 'image'
      : comp.tag === 'svg' ? 'svg' : 'text';
    var logo = {
      kind: kind,
      component_id: comp.id,
      selector_evidence: comp.selector_evidence,
      alt: comp.alt !== undefined ? comp.alt : null,
      accessible_name: comp.accessible_name ||
        (best.linkComp && best.linkComp.accessible_name) || null,
      link_href: best.linkComp ? (best.linkComp.href || '') : null,
      position: {
        bbox: comp.bbox,
        relative: relativePosition(comp, section),
        order_index: best.index
      },
      basis: best.basis,
      evidence: 'Inferred',
      note: 'Logo identification is Inferred; alt/accessible name/href ' +
        'are Source and dimensions Measured on the component.'
    };
    if (comp.media) {
      logo.intrinsic = comp.media.intrinsic || null;
      logo.rendered = comp.media.rendered || {
        width: comp.bbox.width, height: comp.bbox.height
      };
      if (comp.media.view_box !== undefined) {
        logo.view_box = comp.media.view_box;
      }
    } else {
      logo.rendered = { width: comp.bbox.width, height: comp.bbox.height };
    }
    if (kind === 'text') {
      logo.text = deepText(comp, 120) || comp.text || '';
      logo.typography = {
        font_family: comp.styles['font-family'] || null,
        font_size: comp.styles['font-size'] || null,
        font_weight: comp.styles['font-weight'] || null,
        letter_spacing: comp.styles['letter-spacing'] || null,
        color: comp.styles.color || null,
        evidence: 'Measured'
      };
    }
    return logo;
  }

  /* ---- M3: navigation structure ---- */
  function navItemsOf(navComp, hiddenByParent, budget) {
    var items = [];
    function firstLink(comp) {
      var found = null;
      (comp.children || []).forEach(function (child) {
        if (found) return;
        if (child.tag === 'a' || child.tag === 'button') found = child;
      });
      if (found) return found;
      walkComps(comp, function (c) {
        if (!found && c !== comp && (c.tag === 'a' || c.tag === 'button') &&
            c.depth <= comp.depth + 2) found = c;
      });
      return found;
    }
    function nestedList(comp) {
      var found = null;
      (comp.children || []).forEach(function (child) {
        if (!found && (child.tag === 'ul' || child.tag === 'ol')) {
          found = child;
        }
      });
      return found;
    }
    function megaContainer(comp) {
      var found = null;
      (comp.children || []).forEach(function (child) {
        if (found || child.tag === 'a' || child.tag === 'button' ||
            child.tag === 'ul' || child.tag === 'ol') return;
        var headings = 0;
        var links = 0;
        walkComps(child, function (c) {
          if (/^h[1-6]$/.test(c.tag)) headings++;
          if (c.tag === 'a') links++;
        });
        if (headings >= 2 || links >= 8 || child.bbox.width > 480) {
          found = child;
        }
      });
      return found;
    }
    function itemFromLi(li, level) {
      if (budget.count >= budget.max) { budget.truncated = true; return null; }
      budget.count++;
      var link = firstLink(li);
      var list = nestedList(li);
      var mega = megaContainer(li);
      var haspopup = link ? compAttr(link, 'aria-haspopup') : null;
      var hiddenKids = hiddenByParent[li.id] || [];
      var hiddenDropdown = hiddenKids.some(function (entry) {
        return entry.likely_role === 'dropdown' ||
          entry.likely_role === 'menu';
      });
      var item = {
        label: link ? (deepText(link, 120) || link.accessible_name || '')
          : deepText(li, 120),
        href: link && link.tag === 'a' ? (link.href || '') : null,
        component_id: link ? link.id : li.id,
        level: level,
        has_dropdown: !!(list || mega || haspopup || hiddenDropdown),
        has_mega_menu: !!mega,
        dropdown_state: list || mega ? 'captured-visible'
          : hiddenDropdown ? 'hidden-not-detected'
          : haspopup ? 'not-detected' : 'none',
        children: []
      };
      if (list && level < 4) {
        (list.children || []).forEach(function (childLi) {
          if (childLi.tag !== 'li') return;
          var childItem = itemFromLi(childLi, level + 1);
          if (childItem) item.children.push(childItem);
        });
      }
      return item;
    }
    var topList = null;
    walkComps(navComp, function (c) {
      if (!topList && (c.tag === 'ul' || c.tag === 'ol')) topList = c;
    });
    if (topList) {
      (topList.children || []).forEach(function (li) {
        if (li.tag !== 'li') return;
        var item = itemFromLi(li, 1);
        if (item) items.push(item);
      });
    } else {
      walkComps(navComp, function (c) {
        if (c.tag !== 'a' || budget.count >= budget.max) return;
        budget.count++;
        items.push({
          label: deepText(c, 120) || c.accessible_name || '',
          href: c.href || '', component_id: c.id, level: 1,
          has_dropdown: !!compAttr(c, 'aria-haspopup'),
          has_mega_menu: false,
          dropdown_state: compAttr(c, 'aria-haspopup')
            ? 'not-detected' : 'none',
          children: []
        });
      });
    }
    return items;
  }
  function maxNavLevel(items) {
    var max = 0;
    (items || []).forEach(function (item) {
      max = Math.max(max, item.level, maxNavLevel(item.children));
    });
    return max;
  }
  function isMobileToggle(comp) {
    if (comp.tag !== 'button' && comp.tag !== 'a') return false;
    var hay = compHay(comp);
    return /menu-toggle|nav-toggle|hamburger|burger|mobile-menu|menu-button|toggle-menu/.test(hay) ||
      ((comp.accessible_name || '').toLowerCase() === 'menu' &&
        !!compAttr(comp, 'aria-expanded'));
  }
  function headerStructureOf(section, hiddenByParent) {
    var navs = [];
    var budget = { count: 0, max: 80, truncated: false };
    walkComps(section.root, function (comp) {
      if (comp.tag === 'nav' || compAttr(comp, 'role') === 'navigation' ||
          comp.role === 'navigation') {
        if (navs.some(function (n) {
          return comp.selector_evidence.indexOf(n.selector_evidence) === 0 &&
            comp.id !== n.component_id;
        })) return;
        var items = navItemsOf(comp, hiddenByParent, budget);
        navs.push({
          component_id: comp.id,
          selector_evidence: comp.selector_evidence,
          accessible_name: comp.accessible_name || null,
          items: items,
          item_count: items.length,
          max_level: maxNavLevel(items),
          has_dropdown: items.some(function (i) { return i.has_dropdown; }),
          has_mega_menu: items.some(function (i) { return i.has_mega_menu; })
        });
      }
    });
    var logo = logoOf(section);
    var toggle = null;
    var ctas = [];
    var navIds = {};
    navs.forEach(function (nav) {
      walkComps(section.root, function (comp) {
        if (comp.selector_evidence.indexOf(nav.selector_evidence) === 0) {
          navIds[comp.id] = true;
        }
      });
    });
    walkComps(section.root, function (comp) {
      if (!toggle && isMobileToggle(comp)) {
        toggle = {
          component_id: comp.id,
          selector_evidence: comp.selector_evidence,
          label: deepText(comp, 80) || comp.accessible_name || '',
          aria_expanded: compAttr(comp, 'aria-expanded'),
          aria_controls: compAttr(comp, 'aria-controls'),
          current_state: compAttr(comp, 'aria-expanded') === 'true'
            ? 'expanded' : compAttr(comp, 'aria-expanded') === 'false'
              ? 'collapsed' : 'unknown',
          evidence: 'Inferred'
        };
        return;
      }
      if (comp.type === 'button' && !navIds[comp.id] &&
          (!logo || comp.id !== logo.component_id) &&
          ctas.length < 6) {
        ctas.push({
          component_id: comp.id,
          label: deepText(comp, 80) || comp.accessible_name || '',
          href: comp.tag === 'a' ? (comp.href || '') : null,
          bbox: comp.bbox
        });
      }
    });
    return {
      kind: 'header',
      logo: logo,
      logo_evidence: logo ? 'Inferred' : {
        label: 'Not Detected',
        reason: 'No logo image, SVG or text logo was identified in the header.'
      },
      navigation: {
        present: navs.length > 0,
        nav_count: navs.length,
        navs: navs,
        items_truncated: budget.truncated,
        note: 'Levels and dropdown/mega flags from captured structure; ' +
          'hidden dropdown contents are Not Detected, never forced open.'
      },
      mobile_toggle: toggle,
      ctas: ctas,
      evidence: 'Inferred'
    };
  }

  /* ---- M4: footer structure ---- */
  var SOCIAL_NETWORKS = [
    ['facebook', /facebook\.com|facebook/], ['instagram', /instagram\.com|instagram/],
    ['x-twitter', /(twitter\.com|x\.com|twitter)/], ['linkedin', /linkedin\.com|linkedin/],
    ['youtube', /youtube\.com|youtu\.be|youtube/], ['tiktok', /tiktok\.com|tiktok/],
    ['github', /github\.com|github/], ['pinterest', /pinterest\.com|pinterest/],
    ['whatsapp', /wa\.me|whatsapp/], ['telegram', /t\.me|telegram/]
  ];
  function footerStructureOf(section) {
    var root = section.root;
    /* Columns: grid/flex container whose children hold headings or
     * link groups; the footer root itself qualifies. */
    var columnContainer = null;
    walkComps(root, function (comp) {
      if (columnContainer) return;
      var layout = comp.layout;
      var isGridFlex = layout && (layout.kind === 'grid' ||
        layout.kind === 'row');
      if (!isGridFlex || comp.children.length < 2) return;
      var useful = comp.children.filter(function (child) {
        var links = 0;
        var headings = 0;
        walkComps(child, function (c) {
          if (c.tag === 'a') links++;
          if (/^h[1-6]$/.test(c.tag)) headings++;
        });
        return links >= 1 || headings >= 1;
      });
      if (useful.length >= 2) columnContainer = comp;
    });
    var columns = [];
    if (columnContainer) {
      columnContainer.children.forEach(function (child) {
        var heading = null;
        var links = 0;
        walkComps(child, function (c) {
          if (!heading && /^h[1-6]$/.test(c.tag)) heading = deepText(c, 80);
          if (c.tag === 'a') links++;
        });
        columns.push({
          component_id: child.id,
          bbox: child.bbox,
          heading: heading,
          link_count: links
        });
      });
    }
    /* Link groups with headings. */
    var groups = [];
    var seenLists = {};
    walkComps(root, function (comp, parent) {
      if (groups.length >= 12) return;
      var isNav = comp.tag === 'nav' || comp.role === 'navigation';
      var isList = comp.tag === 'ul' || comp.tag === 'ol';
      if (!isNav && !isList) return;
      if (isList && parent && (parent.tag === 'li')) return;
      var links = [];
      walkComps(comp, function (c) {
        if (c.tag === 'a' && links.length < 30) {
          links.push({
            label: deepText(c, 80) || c.accessible_name || '',
            href: c.href || '', component_id: c.id
          });
        }
      });
      if (links.length < 2) return;
      var key = links.map(function (l) { return l.component_id; }).join(',');
      if (seenLists[key]) return;
      seenLists[key] = true;
      var heading = null;
      walkComps(comp, function (c) {
        if (!heading && /^h[1-6]$/.test(c.tag)) heading = deepText(c, 80);
      });
      if (!heading && parent) {
        (parent.children || []).forEach(function (sibling) {
          if (!heading && /^h[1-6]$/.test(sibling.tag)) {
            heading = deepText(sibling, 80);
          }
        });
      }
      groups.push({
        component_id: comp.id,
        heading: heading || comp.accessible_name || null,
        links: links,
        link_count: links.length
      });
    });
    var copyright = null;
    var social = [];
    var newsletter = null;
    walkComps(root, function (comp, parent) {
      if (!copyright && comp.text &&
          /copyright|©|all rights reserved/i.test(comp.text)) {
        copyright = { text: comp.text.slice(0, 200),
          component_id: comp.id };
      }
      if (comp.tag === 'a') {
        var hay = ((comp.href || '') + ' ' + compHay(comp)).toLowerCase();
        SOCIAL_NETWORKS.forEach(function (pair) {
          if (pair[1].test(hay) &&
              !social.some(function (s) {
                return s.network === pair[0] &&
                  s.component_id === comp.id;
              })) {
            social.push({
              network: pair[0], href: comp.href || '',
              component_id: comp.id,
              accessible_name: comp.accessible_name || null
            });
          }
        });
      }
      if (!newsletter && comp.tag === 'form' && comp.form) {
        var hasEmail = (comp.form.fields || []).some(function (f) {
          return f.type === 'email';
        });
        if (hasEmail || /newsletter|subscribe/.test(compHay(comp))) {
          var heading = null;
          if (parent) {
            walkComps(parent, function (c) {
              if (!heading && /^h[1-6]$/.test(c.tag)) {
                heading = deepText(c, 80);
              }
            });
          }
          newsletter = {
            component_id: comp.id,
            heading: heading,
            form: comp.form,
            evidence: 'Source',
            note: 'Form structure only (labels/placeholders/types); field values are never read.'
          };
        }
      }
    });
    return {
      kind: 'footer',
      columns: {
        count: columns.length,
        container_component_id: columnContainer ? columnContainer.id : null,
        items: columns,
        basis: columnContainer
          ? 'grid/flex container children holding headings or links'
          : 'no multi-column grid/flex container detected',
        evidence: 'Inferred'
      },
      link_groups: groups,
      copyright: copyright,
      social: { present: social.length > 0, links: social },
      newsletter: newsletter,
      evidence: 'Inferred',
      note: 'Absent elements are null/false, never placeholder-invented.'
    };
  }

  /* ---- N5: third-party overlay inventory ---- */
  function overlayKindOf(comp) {
    var hay = compHay(comp);
    var role = compAttr(comp, 'role') || comp.role;
    if (/cookie|consent|gdpr|privacy-banner/.test(hay)) return 'cookie-banner';
    if (/chat|intercom|crisp|drift|tawk|livechat|messenger|whatsapp/.test(hay)) {
      return 'chat-widget';
    }
    if (role === 'dialog' || role === 'alertdialog' ||
        compAttr(comp, 'aria-modal') === 'true' ||
        /(^|[-_\s])(modal|dialog|lightbox|popup)([-_\s]|$)/.test(hay)) {
      return 'modal';
    }
    if (/drawer|offcanvas|off-canvas|side-menu|slide-in/.test(hay)) {
      return 'drawer';
    }
    if (/toast|snackbar|notification-bar/.test(hay)) return 'toast';
    if (/(^|[-_\s])(overlay|backdrop)([-_\s]|$)/.test(hay)) return 'overlay';
    return null;
  }
  function overlaysOf(allSections, hiddenInventory) {
    var items = [];
    allSections.forEach(function (section) {
      var matched = [];
      walkComps(section.root, function (comp) {
        var kind = overlayKindOf(comp);
        if (!kind) return;
        var position = comp.styles.position;
        var isDialog = kind === 'modal';
        if (!isDialog && position !== 'fixed' && position !== 'absolute' &&
            position !== 'sticky') return;
        if (matched.some(function (m) {
          return comp.selector_evidence.indexOf(m.selector) === 0;
        })) return;
        matched.push({ selector: comp.selector_evidence });
        if (items.length >= 30) return;
        items.push({
          id: 'overlay-' + (items.length + 1),
          kind: kind,
          component_id: comp.id,
          section_id: section.id,
          selector_evidence: comp.selector_evidence,
          bbox: comp.bbox,
          position: position || null,
          z_index: comp.styles['z-index'] || null,
          accessible_name: comp.accessible_name || null,
          current_state: 'visible',
          identity_basis: 'class/id/role keywords' +
            (position ? ' with position ' + position : ''),
          in_section_tree: true,
          evidence: 'Inferred'
        });
      });
    });
    (hiddenInventory || []).forEach(function (entry) {
      if (entry.likely_role !== 'modal' && entry.likely_role !== 'menu') {
        return;
      }
      var hay = ((entry.class_names || []).join(' ')).toLowerCase();
      var kind = /drawer|offcanvas|off-canvas/.test(hay) ? 'drawer'
        : entry.likely_role === 'modal' ? 'modal' : null;
      if (!kind || items.length >= 30) return;
      items.push({
        id: 'overlay-' + (items.length + 1),
        kind: kind,
        component_id: null,
        section_id: null,
        selector_evidence: entry.selector_evidence,
        bbox: null,
        position: null,
        z_index: null,
        accessible_name: null,
        current_state: 'hidden',
        identity_basis: 'hidden inventory likely role ' +
          entry.likely_role + ' (' + entry.reason + ')',
        in_section_tree: false,
        evidence: 'Inferred'
      });
    });
    return {
      status: 'captured',
      evidence: 'Inferred',
      count: items.length,
      items: items,
      note: 'Overlays are inventoried separately from page sections ' +
        'as evidence for reconstruction and screenshot normalization; ' +
        'they are never hidden, removed or interacted with on the ' +
        'source page, and visible overlay components remain in the ' +
        'captured tree where they were found.'
    };
  }

  /* ---- O: interaction and motion inventory ---- */
  var MAX_INTERACTION_ITEMS = 120;
  function libraryPresence() {
    var libraries = [];
    var scriptSrcs = [];
    try {
      var scripts = document.querySelectorAll('script[src]');
      for (var i = 0; i < scripts.length && i < 200; i++) {
        var src = scripts[i].getAttribute('src') || '';
        /* Path only: query strings can carry tokens and are never
         * recorded (Group Q). Inline script content is never read. */
        scriptSrcs.push(src.split('?')[0].split('#')[0].slice(0, 200));
      }
    } catch (e) { scriptSrcs = []; }
    var defs = [
      ['GSAP', /gsap/i, 'gsap'], ['GSAP ScrollTrigger', /scrolltrigger/i, 'ScrollTrigger'],
      ['AOS', /(^|\/)aos(\.|@|\/)/i, 'AOS'], ['WOW.js', /wow(\.min)?\.js/i, 'WOW'],
      ['Lottie', /lottie|bodymovin/i, 'lottie'],
      ['Swiper', /swiper/i, 'Swiper'], ['Splide', /splide/i, 'Splide'],
      ['Three.js', /three(\.min)?\.js/i, null]
    ];
    defs.forEach(function (def) {
      var srcHit = scriptSrcs.filter(function (src) {
        return def[1].test(src);
      })[0];
      var globalHit = false;
      if (def[2]) {
        try { globalHit = typeof window[def[2]] !== 'undefined'; }
        catch (e) { globalHit = false; }
      }
      if (srcHit || globalHit) {
        libraries.push({
          name: def[0],
          basis: srcHit ? 'script src ' + srcHit : 'window global present',
          evidence: srcHit ? 'Source' : 'Measured',
          note: 'Presence evidence only; no claim that JS choreography ' +
            'equals a native Elementor entrance animation.'
        });
      }
    });
    return libraries;
  }

  /* Carousel behaviour (owner order 2026-12-12): everything
   * visible on the page, behaviour included, must be captured.
   * Read from DOM/computed styles only; nothing is clicked,
   * dragged or advanced. Unknown fields stay null and the
   * prompt states Not Detected, never a guess. */
  function carouselBehaviour(comp, slides) {
    var nodes = [];
    walkComps(comp, function (c) { nodes.push(c); });
    function styleOf(c, prop) {
      return (c.styles || {})[prop] || null;
    }
    var scrollNode = null;
    var snapType = null;
    var transformTrack = null;
    nodes.forEach(function (c) {
      var ox = styleOf(c, 'overflow-x');
      if (!scrollNode && (ox === 'auto' || ox === 'scroll')) {
        scrollNode = c;
      }
      var snap = styleOf(c, 'scroll-snap-type');
      if (!snapType && snap && snap !== 'none') snapType = snap;
      var tr = styleOf(c, 'transform');
      if (!transformTrack && tr && tr !== 'none' &&
          /track|wrapper|inner/.test(compHay(c))) {
        transformTrack = c;
      }
    });
    var snapAlign = null;
    slides.forEach(function (slide) {
      var a = styleOf(slide, 'scroll-snap-align');
      if (!snapAlign && a && a !== 'none') snapAlign = a;
    });
    var arrows = [];
    var dots = [];
    var autoplay = null;
    var dragHints = [];
    var loopHint = null;
    nodes.forEach(function (c) {
      var hay = compHay(c);
      var label = (deepText(c, 40) || c.accessible_name || '');
      if ((c.tag === 'button' || compAttr(c, 'role') === 'button') &&
          /prev|next|arrow|chevron|previous/.test(
            (hay + ' ' + label).toLowerCase())) {
        arrows.push({ component_id: c.id, label: label,
          direction: /prev|previous/.test(
            (hay + ' ' + label).toLowerCase())
            ? 'previous' : 'next' });
      }
      if (/(^|[-_\s])(dot|bullet|pagination-item|indicator)([-_\s]|$)/
          .test(hay)) {
        dots.push({ component_id: c.id,
          active: /(^|[-_\s])(active|current)([-_\s]|$)/.test(hay) ||
            !!compAttr(c, 'aria-current') });
      }
      ['data-autoplay', 'autoplay', 'data-interval',
       'data-autoplay-delay', 'data-autoplay-timeout']
        .forEach(function (attr) {
          var v = compAttr(c, attr);
          if (!autoplay && v !== null && v !== 'false') {
            autoplay = { hint: attr + '=' + v,
              evidence: 'Source' };
          }
        });
      if (!autoplay && /(^|[-_\s])autoplay([-_\s]|$)/.test(hay)) {
        autoplay = { hint: 'autoplay class present',
          evidence: 'Inferred' };
      }
      var touch = styleOf(c, 'touch-action');
      if (touch && /pan-x/.test(touch) &&
          dragHints.indexOf('touch-action: ' + touch) === -1) {
        dragHints.push('touch-action: ' + touch);
      }
      if (styleOf(c, 'cursor') === 'grab' &&
          dragHints.indexOf('cursor: grab') === -1) {
        dragHints.push('cursor: grab');
      }
      if (compAttr(c, 'data-draggable') !== null &&
          dragHints.indexOf('data-draggable attribute') === -1) {
        dragHints.push('data-draggable attribute');
      }
      if (/(^|[-_\s])(clone|cloned|duplicate)([-_\s]|$)/
          .test(hay) && !loopHint) {
        loopHint = 'cloned slides present in the DOM';
      }
      var loopAttr = compAttr(c, 'data-loop');
      if (!loopHint && loopAttr !== null && loopAttr !== 'false') {
        loopHint = 'data-loop=' + loopAttr;
      }
    });
    var sorted = slides.slice().sort(function (a, b) {
      return (a.bbox.x || 0) - (b.bbox.x || 0);
    });
    var gap = null;
    if (sorted.length > 1) {
      var g = sorted[1].bbox.x -
        (sorted[0].bbox.x + sorted[0].bbox.width);
      if (isFinite(g) && g >= 0 && g < 200) gap = round(g);
    }
    var viewLeft = comp.bbox.x || 0;
    var viewRight = viewLeft + (comp.bbox.width || 0);
    var fullyVisible = 0;
    var peek = 0;
    sorted.forEach(function (slide) {
      var left = slide.bbox.x || 0;
      var right = left + (slide.bbox.width || 0);
      if (left >= viewLeft - 2 && right <= viewRight + 2) {
        fullyVisible++;
      } else if (right > viewLeft && left < viewRight) {
        peek = Math.max(peek,
          Math.min(right, viewRight) - Math.max(left, viewLeft));
      }
    });
    return {
      mechanism: scrollNode
        ? (snapType ? 'horizontal scroll with scroll-snap'
          : 'horizontal scroll')
        : transformTrack ? 'transform track'
        : 'Not Detected',
      horizontal_scroll: !!scrollNode,
      overflow_x: scrollNode
        ? styleOf(scrollNode, 'overflow-x') : null,
      scroll_snap_type: snapType,
      scroll_snap_align: snapAlign,
      scroll_behavior: scrollNode
        ? styleOf(scrollNode, 'scroll-behavior') : null,
      arrows: arrows,
      arrow_count: arrows.length,
      dots: dots,
      dot_count: dots.length,
      active_dot_index: dots.findIndex(function (d) {
        return d.active;
      }),
      autoplay: autoplay,
      drag_swipe_hints: dragHints,
      drag_swipe: dragHints.length > 0 || !!scrollNode,
      cards_visible_fully: fullyVisible || null,
      peek_px: peek > 0 ? round(peek) : null,
      gap_px: gap,
      loop: loopHint,
      evidence: 'Measured',
      hints_evidence: 'Inferred'
    };
  }

  function interactionsOf(allSections, hiddenInventory, pageGeometry,
      overlays) {
    var items = [];
    var seen = {};
    var counts = {};
    function add(kind, triggerComp, section, extra) {
      var key = kind + '|' + (triggerComp ? triggerComp.id : (extra && extra.key) || '');
      if (seen[key]) return null;
      seen[key] = true;
      counts[kind] = (counts[kind] || 0) + 1;
      if (items.length >= MAX_INTERACTION_ITEMS) return null;
      var item = {
        id: 'int-' + (items.length + 1),
        kind: kind,
        section_id: section ? section.id : null,
        trigger: triggerComp ? {
          component_id: triggerComp.id,
          selector_evidence: triggerComp.selector_evidence,
          label: deepText(triggerComp, 80) ||
            triggerComp.accessible_name || ''
        } : null,
        target_component_id: null,
        trigger_type: 'click',
        current_state: 'unknown',
        tested: false,
        open_state_evidence: {
          label: 'Not Detected',
          reason: 'Open/activated state was not tested in the ' +
            'base capture; the menu open state is auto-captured ' +
            'during Responsive Scan, other states by manual ' +
            'Capture Open State.'
        },
        transition: triggerComp ? transitionOf(triggerComp) : null,
        duration: null,
        evidence: 'Inferred'
      };
      if (item.transition) item.duration = item.transition.duration;
      if (extra) {
        Object.keys(extra).forEach(function (k) {
          if (k !== 'key') item[k] = extra[k];
        });
      }
      items.push(item);
      return item;
    }
    var compById = {};
    var carouselRoots = [];
    allSections.forEach(function (section) {
      walkComps(section.root, function (comp) { compById[comp.id] = comp; });
    });
    allSections.forEach(function (section) {
      walkComps(section.root, function (comp, parent) {
        var hay = compHay(comp);
        /* Dropdowns / mega menus (visible structure or aria). */
        if ((comp.tag === 'a' || comp.tag === 'button') &&
            compAttr(comp, 'aria-haspopup')) {
          add('dropdown', comp, section, {
            current_state: compAttr(comp, 'aria-expanded') === 'true'
              ? 'expanded' : 'collapsed-or-unknown'
          });
        }
        if (comp.tag === 'li') {
          var nested = (comp.children || []).filter(function (c) {
            return c.tag === 'ul' || c.tag === 'ol';
          })[0];
          var megaDiv = (comp.children || []).filter(function (c) {
            return c.tag === 'div' && c.bbox.width > 480;
          })[0];
          if (nested || megaDiv) {
            var link = (comp.children || []).filter(function (c) {
              return c.tag === 'a' || c.tag === 'button';
            })[0] || comp;
            add(megaDiv ? 'mega-menu' : 'dropdown', link, section, {
              target_component_id: (megaDiv || nested).id,
              current_state: 'captured-visible',
              trigger_type: 'hover-or-focus-or-click-unknown'
            });
          }
        }
        /* Accordions: details/summary and aria-expanded buttons. */
        if (comp.tag === 'details') {
          var summary = (comp.children || []).filter(function (c) {
            return c.tag === 'summary';
          })[0];
          add('accordion', summary || comp, section, {
            target_component_id: comp.id,
            current_state: compAttr(comp, 'open') ? 'open' : 'closed'
          });
        }
        if (comp.tag === 'button' && compAttr(comp, 'aria-expanded') &&
            /accordion|collapse|faq/.test(hay + ' ' +
              (parent ? compHay(parent) : ''))) {
          add('accordion', comp, section, {
            current_state: compAttr(comp, 'aria-expanded') === 'true'
              ? 'open' : 'closed'
          });
        }
        /* Tabs: one item per tablist. */
        if (compAttr(comp, 'role') === 'tablist' || comp.role === 'tablist') {
          var tabs = [];
          var selected = null;
          walkComps(comp, function (c) {
            if (compAttr(c, 'role') === 'tab' || c.role === 'tab') {
              tabs.push({
                component_id: c.id,
                label: deepText(c, 60) || c.accessible_name || '',
                selected: compAttr(c, 'aria-selected') === 'true',
                controls: compAttr(c, 'aria-controls')
              });
              if (compAttr(c, 'aria-selected') === 'true') selected = c.id;
            }
          });
          add('tabs', comp, section, {
            tabs: tabs,
            current_state: selected ? 'tab-selected' : 'unknown',
            selected_tab_component_id: selected
          });
        }
        /* Carousels, including card carousels identified only by
         * a horizontal scroll container with repeated cards. */
        var compOverflowX = (comp.styles || {})['overflow-x'];
        var wideKids = (comp.children || []).filter(
          function (c) {
            return c.bbox && c.bbox.width >= 120 &&
              c.bbox.height >= 60;
          });
        var scrollCardRow = (compOverflowX === 'auto' ||
          compOverflowX === 'scroll') &&
          wideKids.length >= 3 &&
          !/carousel|slideshow/.test(
            parent ? compHay(parent) : '');
        /* PF7-021: transform tracks and overflow-hidden
         * viewports with repeated slides + arrows/dots. */
        var repeatedWide = {};
        wideKids.forEach(function (c) {
          var k = Math.round(c.bbox.width) + 'x' +
            Math.round(c.bbox.height);
          repeatedWide[k] = (repeatedWide[k] || 0) + 1;
        });
        var maxRepeatWide = Math.max.apply(null,
          Object.keys(repeatedWide).map(function (k) {
            return repeatedWide[k];
          }).concat([0]));
        var trackWide = false;
        var controlCount = 0;
        walkComps(comp, function (c) {
          if (c === comp) return;
          var cst = c.styles || {};
          var tr = cst.transform || '';
          if (c.bbox && comp.bbox &&
              c.bbox.width > comp.bbox.width * 1.2 &&
              ((tr && tr !== 'none') ||
               /track|wrapper|inner/.test(compHay(c)))) {
            trackWide = true;
          }
          if (/prev|next|arrow|chevron|dot|bullet|pagination/.test(
              compHay(c) + ' ' +
              (c.accessible_name || '').toLowerCase())) {
            controlCount++;
          }
        });
        var transformCarousel = maxRepeatWide >= 3 &&
          (trackWide || controlCount >= 2);
        if ((/carousel|slideshow/.test(hay) ||
            compAttr(comp, 'aria-roledescription') === 'carousel' ||
            scrollCardRow || transformCarousel) &&
            !carouselRoots.some(function (r) {
              var inside = false;
              walkComps(r, function (n) {
                if (n === comp) inside = true;
              });
              return inside;
            })) {
          carouselRoots.push(comp);
          var slides = [];
          walkComps(comp, function (c) {
            if (c !== comp && /(^|[-_\s])(slide|carousel-item)([-_\s]|$)/
                .test((c.class_names || []).join(' '))) slides.push(c);
          });
          if (!slides.length) {
            var cardKids = [];
            walkComps(comp, function (c) {
              if (c !== comp &&
                  /(^|[-_\s])(card|review-card|testimonial)([-_\s]|$)/
                    .test((c.class_names || []).join(' '))) {
                cardKids.push(c);
              }
            });
            slides = cardKids.length >= 2 ? cardKids
              : (comp.children || []).filter(function (c) {
                  return c.bbox && c.bbox.width >= 120 &&
                    c.bbox.height >= 60;
                });
          }
          var activeIndex = -1;
          slides.forEach(function (slide, i) {
            if (/(^|[-_\s])(active|current|is-active)([-_\s]|$)/
                .test((slide.class_names || []).join(' ')) ||
                compAttr(slide, 'aria-current')) activeIndex = i;
          });
          var controls = [];
          walkComps(comp, function (c) {
            if (c.tag === 'button' && controls.length < 6) {
              controls.push({
                component_id: c.id,
                label: deepText(c, 40) || c.accessible_name || ''
              });
            }
          });
          var trackTransition = null;
          walkComps(comp, function (c) {
            if (!trackTransition) trackTransition = transitionOf(c);
          });
          add('carousel', comp, section, {
            trigger_type: 'click-or-auto-unknown',
            current_state: activeIndex >= 0
              ? 'active-slide-' + (activeIndex + 1) : 'unknown',
            slide_count: slides.length,
            unique_slide_count: (function () {
              var sigs = {};
              slides.forEach(function (slide) {
                var sig = Math.round(slide.bbox.width) +
                  'x' + Math.round(slide.bbox.height) +
                  '|' + deepText(slide, 120);
                sigs[sig] = true;
              });
              return Object.keys(sigs).length;
            })(),
            active_slide_index: activeIndex >= 0 ? activeIndex : null,
            active_slide_component_id: activeIndex >= 0
              ? slides[activeIndex].id : null,
            controls: controls,
            behaviour: carouselBehaviour(comp, slides),
            transition: trackTransition,
            duration: trackTransition ? trackTransition.duration : null,
            note: 'Active slide recorded at capture time; the carousel ' +
              'was never advanced.'
          });
        }
        /* Mobile navigation toggle. */
        if (isMobileToggle(comp)) {
          add('mobile-nav', comp, section, {
            current_state: compAttr(comp, 'aria-expanded') === 'true'
              ? 'expanded' : compAttr(comp, 'aria-expanded') === 'false'
                ? 'collapsed' : 'unknown'
          });
        }
        /* Scroll-triggered presence (attributes/classes only). */
        var aos = compAttr(comp, 'data-aos');
        if (aos || compAttr(comp, 'data-reveal') ||
            compAttr(comp, 'data-scroll') ||
            /(^|[-_\s])(wow|reveal|scroll-reveal)([-_\s]|$)/.test(hay)) {
          add('scroll-triggered', comp, section, {
            trigger_type: 'scroll',
            current_state: 'at-capture-position',
            animation_name: aos || compAttr(comp, 'data-animation') || null,
            duration: compAttr(comp, 'data-aos-duration') ||
              compAttr(comp, 'data-wow-duration') || null,
            evidence: aos ? 'Source' : 'Inferred'
          });
        }
        /* CSS animation / transition evidence (O4). */
        var anim = animationOf(comp);
        if (anim) {
          add('animation', comp, section, {
            trigger_type: 'auto-or-scroll-unknown',
            current_state: 'declared',
            animation: anim,
            duration: anim.duration,
            evidence: 'Measured'
          });
        }
      });
    });
    /* Modals/drawers from the overlay inventory + hidden inventory. */
    (overlays.items || []).forEach(function (overlay) {
      if (overlay.kind !== 'modal' && overlay.kind !== 'drawer') return;
      var comp = overlay.component_id ? compById[overlay.component_id] : null;
      var section = allSections.filter(function (s) {
        return s.id === overlay.section_id;
      })[0] || null;
      add(overlay.kind, comp, section, {
        key: overlay.id,
        target_component_id: overlay.component_id,
        current_state: overlay.current_state,
        selector_evidence: overlay.selector_evidence
      });
    });
    /* Sticky/fixed state at capture time (O3, from H6 inventory). */
    var sticky = (pageGeometry && pageGeometry.sticky_fixed) || [];
    sticky.forEach(function (entry) {
      var comp = compById[entry.component_id];
      var section = null;
      allSections.forEach(function (s) {
        walkComps(s.root, function (c) {
          if (c.id === entry.component_id) section = s;
        });
      });
      add('sticky', comp || null, section, {
        key: entry.component_id,
        trigger_type: 'scroll',
        current_state: entry.position + '-at-capture',
        offsets: entry.offsets,
        z_index: entry.z_index,
        evidence: 'Measured',
        note: 'Sticky/fixed position and offsets measured at capture; ' +
          'stuck behaviour while scrolling was not tested.'
      });
    });
    var keyframeNames = [];
    items.forEach(function (item) {
      if (item.animation && item.animation.name &&
          keyframeNames.indexOf(item.animation.name) === -1) {
        keyframeNames.push(item.animation.name);
      }
    });
    return {
      status: 'captured',
      evidence: 'Inferred',
      items: items,
      item_count: items.length,
      counts_by_kind: counts,
      items_truncated: Object.keys(counts).reduce(function (sum, k) {
        return sum + counts[k];
      }, 0) > items.length,
      libraries: libraryPresence(),
      keyframe_names: keyframeNames,
      authored_keyframes: {
        label: 'Not Detected',
        reason: 'Keyframe names from matched authored rules are added ' +
          'by the high-fidelity pass; computed animation names above ' +
          'are Measured.'
      },
      state_capture: {
        hover: { tested: false, evidence: 'Not Detected',
          reason: 'Base capture cannot force pseudo-states; the high-fidelity pass tests hover.' },
        focus: { tested: false, evidence: 'Not Detected',
          reason: 'Base capture cannot force pseudo-states; the high-fidelity pass tests focus.' },
        active: { tested: false, evidence: 'Not Detected',
          reason: 'Base capture cannot force pseudo-states; the high-fidelity pass tests active.' }
      },
      note: 'Inventory only: presence, trigger and current state. ' +
        'Nothing was clicked, opened or advanced; untested behaviour ' +
        'is Not Detected per item. Library presence is evidence only, ' +
        'never an equivalence claim.'
    };
  }

  /* Capture/measurement QA self-checks (Group R, v4 24.1/24.2):
   * identical copy of the marked block in extension/capture-qa.js
   * (page context has no shared module); a Node test asserts the
   * copies stay byte-identical. Run at the end of assembleBlueprint
   * and refreshed after screenshot/responsive/hifi merges. */
  /* PF-QA-COPY-START: identical block in content/capture.js. */
  function qaAllSections(blueprint) {
    var sections = [];
    if (blueprint.header) sections.push(blueprint.header);
    var pages = blueprint.pages || [];
    if (pages[0] && Array.isArray(pages[0].sections)) {
      pages[0].sections.forEach(function (s) { sections.push(s); });
    }
    if (blueprint.footer) sections.push(blueprint.footer);
    return sections;
  }

  function qaWalkComponents(blueprint, fn) {
    var count = 0;
    qaAllSections(blueprint).forEach(function (section) {
      (function walk(comp, parent) {
        if (!comp) return;
        count++;
        fn(comp, parent, section);
        (comp.children || []).forEach(function (child) {
          walk(child, comp);
        });
      })(section.root, null);
    });
    return count;
  }

  function qaCheck(id, group, status, detail) {
    return { id: id, group: group, status: status, detail: detail };
  }

  function qaNormalization(blueprint) {
    var shots = blueprint.screenshots;
    return shots && shots.normalization ? shots.normalization : null;
  }

  /* R1: capture QA (v4 section 24.1). */
  function qaCaptureChecks(blueprint) {
    var checks = [];
    var env = blueprint.capture_environment || {};
    var mode = env.mode || 'full';
    var sections = (blueprint.pages && blueprint.pages[0] &&
      blueprint.pages[0].sections) || [];
    var record = blueprint.capture_record || {};

    /* Requested area actually captured. */
    if (blueprint.capture_status &&
        blueprint.capture_status !== 'complete') {
      checks.push(qaCheck('requested-area-captured', 'capture', 'fail',
        'Capture status is ' + blueprint.capture_status +
        ', not complete; the requested ' + mode +
        ' area is stored explicitly as partial.'));
    } else if (mode === 'header' && !blueprint.header) {
      checks.push(qaCheck('requested-area-captured', 'capture', 'fail',
        'Scan Header found no header candidate; header is Not ' +
        'Detected, not guessed. Use Pick Header to select it.'));
    } else if (mode === 'footer' && !blueprint.footer) {
      checks.push(qaCheck('requested-area-captured', 'capture', 'fail',
        'Scan Footer found no footer candidate; footer is Not ' +
        'Detected, not guessed. Use Pick Footer to select it.'));
    } else if (mode === 'section' && sections.length !== 1) {
      checks.push(qaCheck('requested-area-captured', 'capture', 'fail',
        'Section capture holds ' + sections.length +
        ' sections, expected exactly the one picked section.'));
    } else if (mode === 'full' && !sections.length &&
        !blueprint.header && !blueprint.footer) {
      checks.push(qaCheck('requested-area-captured', 'capture', 'fail',
        'Full-page capture holds no header, section or footer ' +
        'record; nothing was captured.'));
    } else {
      checks.push(qaCheck('requested-area-captured', 'capture', 'pass',
        'Requested ' + mode + ' area captured: ' + sections.length +
        ' section(s)' + (blueprint.header ? ' + header' : '') +
        (blueprint.footer ? ' + footer' : '') + '.'));
    }

    /* Viewport recorded, and consistent between the two records. */
    var viewport = env.viewport || {};
    var baseViewport = (blueprint.viewports || [])[0] || {};
    if (!(viewport.width > 0) || !(viewport.height > 0)) {
      checks.push(qaCheck('viewport-recorded', 'capture', 'fail',
        'capture_environment.viewport is missing or not positive; ' +
        'Measured values have no recorded viewport.'));
    } else if (baseViewport.width !== viewport.width ||
        baseViewport.height !== viewport.height) {
      checks.push(qaCheck('viewport-recorded', 'capture', 'fail',
        'viewports[0] (' + baseViewport.width + 'x' +
        baseViewport.height + ') disagrees with ' +
        'capture_environment.viewport (' + viewport.width + 'x' +
        viewport.height + ').'));
    } else {
      checks.push(qaCheck('viewport-recorded', 'capture', 'pass',
        'Base viewport recorded as ' + viewport.width + 'x' +
        viewport.height + ' at device pixel ratio ' +
        (env.device_pixel_ratio || 1) + '.'));
    }

    /* Fonts load status known (normalization wait when the
     * screenshot pass ran; font inventory before that). */
    var normalization = qaNormalization(blueprint);
    var normFonts = normalization && normalization.fonts;
    if (normFonts) {
      if (normFonts.evidence === 'Not Detected') {
        checks.push(qaCheck('fonts-load-status', 'capture', 'fail',
          'Font load check could not run: ' +
          (normFonts.reason || 'reason not recorded') + '.'));
      } else if ((normFonts.failed || 0) + (normFonts.timed_out || 0) > 0) {
        checks.push(qaCheck('fonts-load-status', 'capture', 'fail',
          normFonts.failed + ' font(s) failed and ' +
          normFonts.timed_out + ' timed out during the ' +
          'normalization wait; screenshots may show fallback fonts.'));
      } else {
        checks.push(qaCheck('fonts-load-status', 'capture', 'pass',
          'Fonts loaded within the normalization wait (' +
          (normFonts.loaded || 0) + ' of ' + (normFonts.total || 0) +
          ' checked).'));
      }
    } else if (!blueprint.fonts ||
        blueprint.fonts.status === 'not-captured') {
      checks.push(qaCheck('fonts-load-status', 'capture', 'fail',
        'No font inventory was captured; font load status is ' +
        'unknown.'));
    } else if ((blueprint.fonts.inaccessible_stylesheets || 0) > 0) {
      checks.push(qaCheck('fonts-load-status', 'capture', 'fail',
        blueprint.fonts.inaccessible_stylesheets +
        ' stylesheet(s) refused access, so their @font-face ' +
        'declarations and load status are Not Detected.'));
    } else {
      checks.push(qaCheck('fonts-load-status', 'capture', 'pass',
        'Font inventory captured (' +
        ((blueprint.fonts.families || []).length) +
        ' families); the load wait runs with the screenshot pass.'));
    }

    /* Images load status known. Only the screenshot normalization
     * wait measures this; before that pass it is honestly
     * not-applicable rather than assumed loaded. */
    var normImages = normalization && normalization.images;
    if (!normImages) {
      checks.push(qaCheck('images-load-status', 'capture',
        'not-applicable',
        'Screenshot normalization has not run, so image load ' +
        'status was not waited on or measured for this capture.'));
    } else if (normImages.evidence === 'Not Detected') {
      checks.push(qaCheck('images-load-status', 'capture', 'fail',
        'Image load check could not run: ' +
        (normImages.reason || 'reason not recorded') + '.'));
    } else if ((normImages.failed || 0) +
        (normImages.timed_out || 0) > 0) {
      checks.push(qaCheck('images-load-status', 'capture', 'fail',
        normImages.failed + ' image(s) failed and ' +
        normImages.timed_out + ' timed out during the ' +
        'normalization wait; see screenshots.normalization.images.'));
    } else {
      checks.push(qaCheck('images-load-status', 'capture', 'pass',
        'Images loaded within the normalization wait (' +
        (normImages.loaded || 0) + ' of ' + (normImages.total || 0) +
        ' checked).'));
    }

    /* Lazy sections reached, or the scroll cap noted. */
    var scroll = record.scroll || null;
    if (!scroll) {
      checks.push(qaCheck('lazy-sections-reached', 'capture',
        'not-applicable',
        'No auto-scroll record on this capture, so lazy-load ' +
        'reach was not measured.'));
    } else if (scroll.cap_hit || scroll.time_cap_hit ||
        scroll.possible_infinite_scroll || !scroll.reached_bottom) {
      checks.push(qaCheck('lazy-sections-reached', 'capture', 'fail',
        'Auto-scroll did not confirm the page bottom (' +
        scroll.steps_taken + ' steps' +
        (scroll.cap_hit ? ', step cap hit' : '') +
        (scroll.time_cap_hit ? ', time cap hit' : '') +
        (scroll.possible_infinite_scroll
          ? ', page kept growing (possible infinite scroll)' : '') +
        '); content below may not have lazy-loaded.'));
    } else {
      checks.push(qaCheck('lazy-sections-reached', 'capture', 'pass',
        'Auto-scroll reached the page bottom in ' +
        scroll.steps_taken + ' step(s) and restored the scroll ' +
        'position.'));
    }

    /* Screenshot seams and missing areas listed. Seams that are
     * recorded on the entry satisfy the listing requirement; a
     * missing, not-stored or sticky-obscured shot fails. The
     * standard-path full-page Not Detected entry (high-fidelity
     * off, owner decision D2) is the documented fallback, not a
     * failure. */
    var shots = blueprint.screenshots || {};
    var entries = Array.isArray(shots.entries) ? shots.entries : [];
    if (!entries.length) {
      checks.push(qaCheck('screenshot-seams-missing', 'capture',
        'not-applicable',
        'Screenshot pass has not run for this capture yet; no ' +
        'shots to check for seams or missing areas.'));
    } else {
      var missing = [];
      var seamCount = 0;
      var stickyCount = 0;
      entries.forEach(function (entry) {
        seamCount += (entry.seams || []).length;
        stickyCount += (entry.sticky_interference || []).length;
        if (entry.status === 'captured-not-stored') {
          missing.push(entry.type + ' ' + entry.id +
            ' captured but bytes not stored');
        } else if (entry.status === 'not-detected' &&
            !(entry.type === 'full-page' &&
              /high-fidelity/i.test(entry.reason || ''))) {
          missing.push(entry.type + ' ' + entry.id + ' Not Detected');
        }
      });
      if (missing.length || stickyCount > 0) {
        checks.push(qaCheck('screenshot-seams-missing', 'capture',
          'fail',
          (missing.length
            ? 'Missing screenshot area(s): ' + missing.join('; ') +
              '. '
            : '') +
          (stickyCount
            ? stickyCount + ' sticky-interference record(s) obscure ' +
              'crop(s); see screenshots.entries. '
            : '') +
          seamCount + ' stitch seam(s) recorded.'));
      } else {
        checks.push(qaCheck('screenshot-seams-missing', 'capture',
          'pass',
          entries.length + ' requested shot(s) accounted for; ' +
          seamCount + ' stitch seam(s) recorded on their entries, ' +
          'no missing areas' +
          (entries.some(function (e) {
            return e.type === 'full-page' &&
              e.status === 'not-detected';
          })
            ? ' (full-page Not Detected is the documented ' +
              'standard-path fallback; section shots are the record)'
            : '') + '.'));
      }
    }

    /* Overlays recorded (never hidden or interacted with). */
    var overlays = blueprint.overlays;
    if (!overlays || !Array.isArray(overlays.items)) {
      checks.push(qaCheck('overlays-recorded', 'capture', 'fail',
        'No overlay inventory on this capture; visible overlays ' +
        '(cookie banner, chat, modal) would be unrecorded.'));
    } else {
      var visible = normalization &&
        Array.isArray(normalization.visible_overlays)
        ? normalization.visible_overlays.length : null;
      checks.push(qaCheck('overlays-recorded', 'capture', 'pass',
        overlays.items.length + ' overlay(s) inventoried' +
        (visible === null
          ? '.'
          : '; ' + visible + ' visible during screenshots and ' +
            'named in the normalization record.')));
    }

    /* Privacy exclusions confirmed: the privacy record exists and
     * says form values were never read, and no recorded URL still
     * carries a token-bearing parameter or userinfo. This scans
     * only URL-shaped fields, never visible text (D5 keeps visible
     * email/phone as design content). */
    var privacy = record.privacy || null;
    var tokenPattern =
      /[?&#](access[_-]?token|auth[_-]?token|token|secret|password|passwd|pwd|api[_-]?key|session[_-]?id|sid|signature|sig|jwt|csrf|nonce|otp)=/i;
    var userinfoPattern = /^[a-z][a-z0-9+.-]*:\/\/[^/@\s]+@/i;
    var badUrls = [];
    function scanUrl(url, where) {
      if (typeof url !== 'string' || !url) return;
      if (tokenPattern.test(url) || userinfoPattern.test(url)) {
        badUrls.push(where);
      }
    }
    scanUrl(blueprint.source && blueprint.source.url, 'source.url');
    (blueprint.assets || []).forEach(function (asset, i) {
      scanUrl(asset && asset.url, 'assets[' + i + '].url');
    });
    qaWalkComponents(blueprint, function (comp) {
      scanUrl(comp.href, comp.id + '.href');
      if (comp.media) scanUrl(comp.media.src, comp.id + '.media.src');
    });
    if (!privacy || privacy.form_values !== 'never-read') {
      checks.push(qaCheck('privacy-exclusions-confirmed', 'capture',
        'fail',
        'capture_record.privacy is missing or does not confirm ' +
        'form values were never read.'));
    } else if (badUrls.length) {
      checks.push(qaCheck('privacy-exclusions-confirmed', 'capture',
        'fail',
        badUrls.length + ' recorded URL(s) still carry a ' +
        'token-bearing parameter or userinfo (' +
        badUrls.slice(0, 5).join(', ') + '); the D5 strip did ' +
        'not cover them.'));
    } else {
      checks.push(qaCheck('privacy-exclusions-confirmed', 'capture',
        'pass',
        'Form values never read; ' +
        (privacy.url_params_stripped_count || 0) +
        ' token-bearing URL parameter(s) stripped and no recorded ' +
        'URL still carries one.'));
    }

    return checks;
  }

  /* R2: measurement QA (v4 section 24.2). */
  function qaMeasurementChecks(blueprint) {
    var checks = [];
    var geometry = blueprint.page_geometry || {};
    var consistency = geometry.consistency || null;

    if (!consistency) {
      checks.push(qaCheck('geometry-bbox-consistency', 'measurement',
        'not-applicable',
        'No geometry consistency record on this capture.'));
    } else if ((consistency.violation_count || 0) > 0) {
      checks.push(qaCheck('geometry-bbox-consistency', 'measurement',
        'fail',
        consistency.violation_count + ' component(s) render ' +
        'outside their parent bounds without an overflow, ' +
        'positioning, transform or negative-margin explanation; ' +
        'see page_geometry.consistency.violations.'));
    } else {
      checks.push(qaCheck('geometry-bbox-consistency', 'measurement',
        'pass',
        (consistency.checked_child_count || 0) +
        ' child bounding boxes checked against parent bounds; no ' +
        'unexplained violations.'));
    }

    /* Padding / margin / gap distinction present wherever sibling
     * or parent-edge spacing was measured, with inferred visual
     * space labelled Inferred, never presented as measured. */
    var spacingChecked = 0;
    var spacingMissing = 0;
    var spacingUnlabelled = 0;
    qaWalkComponents(blueprint, function (comp, parent) {
      if (!parent) return;
      var geo = comp.geometry;
      if (!geo) { spacingMissing++; return; }
      var entries = [];
      if (geo.spacing_before) entries.push(geo.spacing_before);
      if (geo.spacing_parent_edge) {
        if (geo.spacing_parent_edge.left) {
          entries.push(geo.spacing_parent_edge.left);
        }
        if (geo.spacing_parent_edge.top) {
          entries.push(geo.spacing_parent_edge.top);
        }
      }
      if (!entries.length) return;
      spacingChecked++;
      entries.forEach(function (entry) {
        if (['padding', 'margin', 'gap', 'margin+gap', 'none',
            'inferred-visual-space']
            .indexOf(entry.by) === -1) {
          spacingUnlabelled++;
        } else if (entry.by === 'inferred-visual-space' &&
            entry.evidence !== 'Inferred') {
          spacingUnlabelled++;
        }
      });
    });
    if (!spacingChecked && !spacingMissing) {
      checks.push(qaCheck('spacing-distinction', 'measurement',
        'not-applicable',
        'No sibling or parent-edge spacing was measured on this ' +
        'capture.'));
    } else if (spacingMissing || spacingUnlabelled) {
      checks.push(qaCheck('spacing-distinction', 'measurement',
        'fail',
        spacingMissing + ' component(s) have no geometry record ' +
        'and ' + spacingUnlabelled + ' spacing entr(ies) lack a ' +
        'padding/margin/gap attribution or present inferred ' +
        'visual space as measured.'));
    } else {
      checks.push(qaCheck('spacing-distinction', 'measurement',
        'pass',
        spacingChecked + ' component(s) carry spacing attributed ' +
        'to padding, margin, gap or labelled inferred visual ' +
        'space.'));
    }

    /* Per-corner radii preserved, never collapsed when asymmetric. */
    var corners = ['border-top-left-radius',
      'border-top-right-radius', 'border-bottom-right-radius',
      'border-bottom-left-radius'];
    var radiusChecked = 0;
    var radiusMissing = 0;
    var asymmetric = 0;
    qaWalkComponents(blueprint, function (comp) {
      radiusChecked++;
      var styles = comp.styles || {};
      var values = corners.map(function (corner) {
        return styles[corner];
      });
      if (values.some(function (v) {
        return v === undefined || v === null || v === '';
      })) {
        radiusMissing++;
      } else if (values.some(function (v) { return v !== values[0]; })) {
        asymmetric++;
      }
    });
    if (!radiusChecked) {
      checks.push(qaCheck('per-corner-radii', 'measurement',
        'not-applicable', 'No components captured.'));
    } else if (radiusMissing) {
      checks.push(qaCheck('per-corner-radii', 'measurement', 'fail',
        radiusMissing + ' of ' + radiusChecked + ' component(s) ' +
        'lack one or more per-corner border-radius values.'));
    } else {
      checks.push(qaCheck('per-corner-radii', 'measurement', 'pass',
        'All ' + radiusChecked + ' component(s) carry four ' +
        'per-corner radius values; ' + asymmetric +
        ' asymmetric corner set(s) preserved as measured.'));
    }

    /* Unknowns labelled Not Detected: every component carries an
     * evidence map with an authored_styles entry (Source after the
     * high-fidelity pass, Not Detected with a reason before it),
     * and the confidence summary lists its Not Detected records. */
    var unknownChecked = 0;
    var unknownUnlabelled = 0;
    qaWalkComponents(blueprint, function (comp) {
      unknownChecked++;
      var evidence = comp.evidence || {};
      var authored = evidence.authored_styles;
      var label = typeof authored === 'string'
        ? authored : authored && authored.label;
      if (!label) unknownUnlabelled++;
      else if (label === 'Not Detected' &&
          !(authored && authored.reason)) unknownUnlabelled++;
    });
    var summary = blueprint.confidence_summary;
    if (!unknownChecked) {
      checks.push(qaCheck('unknowns-not-detected', 'measurement',
        'not-applicable', 'No components captured.'));
    } else if (unknownUnlabelled || !summary ||
        !Array.isArray(summary.not_detected)) {
      checks.push(qaCheck('unknowns-not-detected', 'measurement',
        'fail',
        unknownUnlabelled + ' of ' + unknownChecked +
        ' component(s) lack a labelled authored_styles evidence ' +
        'entry' +
        (!summary || !Array.isArray(summary.not_detected)
          ? '; confidence_summary.not_detected is missing' : '') +
        '.'));
    } else {
      checks.push(qaCheck('unknowns-not-detected', 'measurement',
        'pass',
        'All ' + unknownChecked + ' component(s) label authored ' +
        'styles Source or Not Detected with a reason; ' +
        summary.not_detected.length +
        ' aggregate Not Detected record(s) in the confidence ' +
        'summary.'));
    }

    return checks;
  }


  /* Phase 2 Group N: responsive-difference, ladder/conditions,
   * partial-honesty, open-state and privacy checks (G11 remainder).
   * Pure Blueprint checks: a check that cannot apply yet (pass not
   * run) is not-applicable, never a soft pass; a corrupted record
   * fails and mirrors into limitations/confidence via R3. */
  function qaResponsiveChecks(blueprint) {
    var checks = [];
    var rc = blueprint.responsive_capture || null;
    function add(id, status, detail) {
      checks.push(qaCheck(id, 'responsive', status, detail));
    }
    if (!rc || typeof rc !== 'object' || Array.isArray(rc)) {
      ['responsive-differences-recorded',
       'responsive-threshold-classes',
       'responsive-no-exact-from-bounded',
       'responsive-identity-mismatches',
       'responsive-width-screenshots',
       'responsive-ladder-conditions',
       'responsive-partial-honesty',
       'responsive-open-states',
       'responsive-privacy'].forEach(function (id) {
        add(id, 'fail', 'responsive_capture is missing or not an ' +
          'object; responsive state (including not-run) must be ' +
          'recorded explicitly, never silently absent.');
      });
      return checks;
    }
    var status = rc.status || 'not-run';
    var tested = Array.isArray(rc.tested_widths)
      ? rc.tested_widths : (Array.isArray(rc.widths) ? rc.widths : []);
    var requested = Array.isArray(rc.requested_widths)
      ? rc.requested_widths : [];
    var perWidth = Array.isArray(rc.per_width) ? rc.per_width : [];
    var changes = Array.isArray(rc.observed_changes)
      ? rc.observed_changes : null;
    var thresholds = Array.isArray(rc.thresholds)
      ? rc.thresholds : null;
    var ran = tested.length > 0;

    /* N1: differences recorded when the pass ran. */
    if (!ran) {
      if (changes && changes.length) {
        add('responsive-differences-recorded', 'fail',
          changes.length + ' observed change(s) are recorded but ' +
          'no test width was measured; changes cannot exist ' +
          'without measured widths.');
      } else {
        add('responsive-differences-recorded', 'not-applicable',
          'Responsive pass status is ' + status + ' with no tested ' +
          'widths, so no layout difference could be observed; ' +
          'responsive differences are Not Detected, not absent.');
      }
    } else if (!changes || !rc.classification_summary ||
        typeof rc.classification_summary.change_count !== 'number' ||
        rc.classification_summary.change_count !== changes.length) {
      add('responsive-differences-recorded', 'fail',
        'Test widths were measured but observed_changes / ' +
        'classification_summary are missing or disagree (' +
        (changes ? changes.length : 'no list') + ' change(s) vs ' +
        'summary count ' +
        (rc.classification_summary
          ? rc.classification_summary.change_count : 'missing') +
        ').');
    } else {
      var sectionRefsMissing = qaAllSections(blueprint).filter(
        function (section) {
          return !section.responsive_changes ||
            !Array.isArray(section.responsive_changes.change_refs);
        }).length;
      if (sectionRefsMissing) {
        add('responsive-differences-recorded', 'fail',
          sectionRefsMissing + ' section record(s) lack ' +
          'responsive_changes.change_refs after a measured pass.');
      } else {
        add('responsive-differences-recorded', 'pass',
          changes.length + ' classified observed change(s) ' +
          'recorded across tested widths ' + tested.join(', ') +
          'px (test samples, not breakpoints), with per-section ' +
          'change references.');
      }
    }

    /* N1: every threshold correctly classed. */
    if (!thresholds) {
      add('responsive-threshold-classes', ran ? 'fail'
        : 'not-applicable',
        ran ? 'Threshold list is missing after a measured pass.'
          : 'No threshold analysis has run yet (status ' + status +
            '); thresholds are Not Detected.');
    } else {
      var classProblems = [];
      thresholds.forEach(function (t, i) {
        var where = 'thresholds[' + i + '] (' + (t.id || '?') + ')';
        if (['confirmed', 'bounded', 'inferred']
            .indexOf(t.status) === -1) {
          classProblems.push(where + ' status "' + t.status +
            '" is not confirmed/bounded/inferred');
          return;
        }
        if (t.status === 'confirmed') {
          if (typeof t.exact_value !== 'number' ||
              t.evidence !== 'Source' || !t.authored_ref) {
            classProblems.push(where + ' confirmed without a ' +
              'numeric Source exact_value and authored_ref');
          }
        } else if (t.exact_value !== null &&
            t.exact_value !== undefined) {
          classProblems.push(where + ' ' + t.status +
            ' carries exact_value ' + t.exact_value);
        }
        if (t.status === 'inferred' &&
            (t.evidence !== 'Inferred' || !t.derivation)) {
          classProblems.push(where +
            ' inferred without Inferred evidence/derivation');
        }
        if (t.status === 'bounded' && t.evidence !== 'Measured') {
          classProblems.push(where +
            ' bounded without Measured evidence');
        }
        if (!t.range ||
            typeof t.range.last_width_before !== 'number' ||
            typeof t.range.first_width_after !== 'number') {
          classProblems.push(where + ' lacks its bounded range');
        }
      });
      var summary = rc.breakpoint_summary || {};
      var counts = summary.counts || {};
      if (ran && (counts.authored_confirmed !== thresholds.filter(
            function (t) { return t.status === 'confirmed'; }).length ||
          counts.inferred_thresholds !== thresholds.filter(
            function (t) { return t.status === 'inferred'; }).length)) {
        classProblems.push('breakpoint_summary counts disagree ' +
          'with the threshold list');
      }
      if (classProblems.length) {
        add('responsive-threshold-classes', 'fail',
          classProblems.slice(0, 5).join('; ') + '.');
      } else if (!thresholds.length && !ran) {
        add('responsive-threshold-classes', 'not-applicable',
          'No widths measured and no authored threshold confirmed; ' +
          'threshold classes are Not Detected for this capture.');
      } else {
        add('responsive-threshold-classes', 'pass',
          thresholds.filter(function (t) {
            return t.status === 'confirmed'; }).length +
          ' confirmed, ' + thresholds.filter(function (t) {
            return t.status === 'bounded'; }).length + ' bounded, ' +
          thresholds.filter(function (t) {
            return t.status === 'inferred'; }).length +
          ' inferred threshold(s), each classed with matching ' +
          'evidence; authored-unverified records stay separate.');
      }
    }

    /* N1: no exact threshold claimed from bounded evidence,
     * anywhere in changes, mappings or summary ranges. */
    var exactProblems = [];
    (changes || []).forEach(function (change, i) {
      if ('exact_value' in change &&
          change.exact_value !== null &&
          change.exact_value !== undefined) {
        exactProblems.push('observed_changes[' + i + '] carries ' +
          'exact_value ' + change.exact_value);
      }
      if (change.threshold_status === 'confirmed' &&
          !change.threshold_ref) {
        exactProblems.push('observed_changes[' + i + '] claims a ' +
          'confirmed threshold with no threshold reference');
      }
    });
    (Array.isArray(rc.elementor_mappings)
      ? rc.elementor_mappings : []).forEach(function (m, i) {
      var ev = m.threshold_evidence;
      if (ev && ev.status !== 'confirmed' &&
          ev.exact_value !== null && ev.exact_value !== undefined) {
        exactProblems.push('elementor_mappings[' + i + '] ' +
          ev.status + ' evidence carries exact_value ' +
          ev.exact_value);
      }
      if (m.recommendation === 'scoped-css-media-query' &&
          !(ev && ev.status === 'confirmed' &&
            typeof ev.exact_value === 'number')) {
        exactProblems.push('elementor_mappings[' + i + '] ' +
          'recommends a scoped media query without a confirmed ' +
          'authored threshold');
      }
      if (m.css_generated && !m.css_translation_id) {
        exactProblems.push('elementor_mappings[' + i + '] claims ' +
          'CSS was generated but names no Phase 4 translation ' +
          'record for it');
      }
    });
    if (exactProblems.length) {
      add('responsive-no-exact-from-bounded', 'fail',
        exactProblems.slice(0, 5).join('; ') + '.');
    } else if (!ran && !(thresholds && thresholds.length)) {
      add('responsive-no-exact-from-bounded', 'not-applicable',
        'No measured widths or thresholds yet; nothing claims an ' +
        'exact breakpoint.');
    } else {
      add('responsive-no-exact-from-bounded', 'pass',
        'Exact values exist only on confirmed authored thresholds ' +
        '(Source); bounded/inferred ranges and observed changes ' +
        'claim no exact breakpoint.');
    }

    /* N1: identity mismatches counted and excluded. */
    var mismatchTotal = typeof rc.identity_mismatches === 'number'
      ? rc.identity_mismatches : null;
    var perWidthMismatch = perWidth.reduce(function (sum, rec) {
      return sum + (rec.identity_mismatches || 0);
    }, 0);
    var keyMismatch = rc.key_components &&
      typeof rc.key_components.identity_mismatches === 'number'
      ? rc.key_components.identity_mismatches : null;
    if (!ran) {
      add('responsive-identity-mismatches', 'not-applicable',
        'No widths measured, so cross-width identity was not ' +
        'exercised.');
    } else if (mismatchTotal === null ||
        mismatchTotal < perWidthMismatch ||
        (keyMismatch !== null && mismatchTotal < keyMismatch)) {
      add('responsive-identity-mismatches', 'fail',
        'identity_mismatches total (' + mismatchTotal +
        ') is missing or below the per-width/key-component counts ' +
        '(' + perWidthMismatch + '/' + keyMismatch +
        '); mismatches must be counted, never merged away.');
    } else {
      add('responsive-identity-mismatches', 'pass',
        mismatchTotal + ' identity mismatch(es) counted across ' +
        'widths and excluded from merging (per-width sum ' +
        perWidthMismatch + ').');
    }

    /* N1: width screenshots referenced or explicitly absent. */
    var plan = rc.screenshot_plan || null;
    var refs = Array.isArray(rc.screenshot_refs)
      ? rc.screenshot_refs : null;
    var entries = (blueprint.screenshots &&
      Array.isArray(blueprint.screenshots.entries))
      ? blueprint.screenshots.entries : [];
    var entryIds = {};
    entries.forEach(function (e) { entryIds[e.id] = e; });
    if (!ran) {
      add('responsive-width-screenshots', 'not-applicable',
        'No widths measured, so no width screenshot could be ' +
        'taken; width shots are Not Detected.');
    } else if (!plan || !Array.isArray(plan.shots) || !refs) {
      add('responsive-width-screenshots', 'fail',
        'Measured pass lacks screenshot_plan.shots or ' +
        'screenshot_refs; width shots must be referenced or ' +
        'explicitly absent.');
    } else {
      var shotProblems = [];
      plan.shots.forEach(function (shot) {
        if (tested.indexOf(shot.test_width) === -1) {
          shotProblems.push('planned shot ' + shot.id +
            ' at untested width ' + shot.test_width + 'px');
        }
        if (!entryIds[shot.id]) {
          shotProblems.push('planned shot ' + shot.id +
            ' has no screenshot entry (captured or Not Detected)');
        }
      });
      refs.forEach(function (ref) {
        if (!entryIds[ref.screenshot_id]) {
          shotProblems.push('screenshot_ref ' + ref.screenshot_id +
            ' does not resolve to an entry');
        }
      });
      (changes || []).forEach(function (change, i) {
        if (!change.screenshot_evidence ||
            !change.screenshot_evidence.status) {
          shotProblems.push('observed_changes[' + i + '] lacks ' +
            'explicit screenshot_evidence');
        }
      });
      if (shotProblems.length) {
        add('responsive-width-screenshots', 'fail',
          shotProblems.slice(0, 5).join('; ') + '.');
      } else {
        var capturedRefs = refs.filter(function (r) {
          return r.status === 'captured' ||
            r.status === 'captured-not-stored';
        }).length;
        add('responsive-width-screenshots', 'pass',
          plan.shots.length + ' key-width shot(s) planned at ' +
          'tested widths only; ' + capturedRefs +
          ' captured reference(s), the rest explicit Not ' +
          'Detected/absent records with reasons.');
      }
    }

    /* N2: ladder, per-width conditions, mismatch labelling. */
    var ladderWidths = rc.ladder && Array.isArray(rc.ladder.widths)
      ? rc.ladder.widths : null;
    if (!requested.length && !ladderWidths) {
      add('responsive-ladder-conditions',
        status === 'not-run' ? 'not-applicable' : 'fail',
        status === 'not-run'
          ? 'Responsive Scan has not run; no ladder or per-width ' +
            'conditions exist yet.'
          : 'Pass status is ' + status + ' but no ladder/requested ' +
            'widths are recorded.');
    } else {
      var ladderProblems = [];
      if (ladderWidths && requested.length &&
          JSON.stringify(ladderWidths) !== JSON.stringify(requested)) {
        ladderProblems.push('requested_widths ' +
          requested.join(',') + ' disagree with ladder widths ' +
          ladderWidths.join(','));
      }
      var ladderSet = {};
      (ladderWidths || requested).forEach(function (w) {
        ladderSet[w] = true;
      });
      perWidth.filter(function (rec) {
        return rec.kind !== 'refinement-probe';
      }).forEach(function (rec) {
        if (!ladderSet[rec.requested_width]) {
          ladderProblems.push('per-width record at ' +
            rec.requested_width + 'px is not on the ladder');
        }
      });
      tested.forEach(function (w) {
        var rec = perWidth.filter(function (r) {
          return r.requested_width === w &&
            r.status === 'measured';
        })[0];
        if (!rec) {
          ladderProblems.push('tested width ' + w +
            'px has no measured per-width record');
        }
      });
      perWidth.filter(function (rec) {
        return rec.status === 'measured';
      }).forEach(function (rec) {
        if (typeof rec.actual_width !== 'number' ||
            typeof rec.profile_height !== 'number' ||
            typeof rec.device_scale_factor !== 'number' ||
            !rec.scroll_state || !rec.settle) {
          ladderProblems.push('measured width ' +
            rec.requested_width + 'px lacks recorded conditions ' +
            '(actual width, profile height, scale, scroll, settle)');
        }
        if (typeof rec.actual_width === 'number' &&
            rec.actual_width !== rec.requested_width &&
            !rec.width_mismatch) {
          ladderProblems.push('width ' + rec.requested_width +
            'px actual ' + rec.actual_width +
            'px mismatch is not labelled width_mismatch');
        }
      });
      if (ladderProblems.length) {
        add('responsive-ladder-conditions', 'fail',
          ladderProblems.slice(0, 5).join('; ') + '.');
      } else {
        add('responsive-ladder-conditions', 'pass',
          'Tested widths match the recorded ladder (' +
          (ladderWidths || requested).join(', ') +
          'px test samples); every measured width carries its ' +
          'conditions and any requested/actual mismatch is ' +
          'labelled.');
      }
    }

    /* N2: cancelled/partial/failed never represented complete. */
    var notTested = Array.isArray(rc.not_tested_widths)
      ? rc.not_tested_widths : [];
    var failedWidths = Array.isArray(rc.failed_widths)
      ? rc.failed_widths : [];
    var partialProblems = [];
    if (status === 'complete' &&
        (notTested.length || failedWidths.length ||
         (requested.length && tested.length < requested.length))) {
      partialProblems.push('status complete but not-tested ' +
        notTested.join(',') + ' / failed ' + failedWidths.join(',') +
        ' / tested ' + tested.length + ' of requested ' +
        requested.length);
    }
    if ((status === 'cancelled' || status === 'partial') &&
        !rc.reason && !(blueprint.limitations || []).some(
          function (line) {
            return /Responsive pass (cancelled|partial)/.test(line);
          })) {
      partialProblems.push(status + ' pass carries no reason or ' +
        'limitation naming it partial');
    }
    if (status === 'failed' && tested.length) {
      partialProblems.push('status failed but widths are listed ' +
        'as tested');
    }
    if (status === 'not-run' && tested.length) {
      partialProblems.push('status not-run but widths are listed ' +
        'as tested');
    }
    if (partialProblems.length) {
      add('responsive-partial-honesty', 'fail',
        partialProblems.join('; ') + '.');
    } else {
      add('responsive-partial-honesty', 'pass',
        'Pass status "' + status + '" matches the recorded ' +
        'widths (tested ' + (tested.join(', ') || 'none') +
        '; not tested ' + (notTested.join(', ') || 'none') +
        '; failed ' + (failedWidths.join(', ') || 'none') +
        '); partial data is never presented as complete.');
    }

    /* Open-state honesty: manual captures are user-opened with
     * no clicks; auto-menu captures may claim a click only with
     * method auto-toggle, confident detection evidence, and
     * close verified (or an explicit close-unverified status).
     * Not-captured inventory stays explicit. */
    var openStates = rc.open_states || null;
    if (!openStates || !Array.isArray(openStates.captures)) {
      add('responsive-open-states', 'fail',
        'open_states record is missing; uncaptured open states ' +
        'must be explicit, not absent.');
    } else if (openStates.extension_clicked &&
        !openStates.captures.some(function (c) {
          return c.method === 'auto-toggle' &&
            c.extension_clicked;
        })) {
      add('responsive-open-states', 'fail',
        'open_states claims the extension clicked without an ' +
        'auto-toggle capture with detection evidence.');
    } else if (!openStates.captures.length &&
        !(openStates.not_captured || []).length &&
        !(openStates.auto_attempts || []).length) {
      add('responsive-open-states', 'not-applicable',
        'No open state captured and no inventoried ' +
        'interaction awaiting one; open states are Not Detected ' +
        'until Responsive Scan auto-opens the menu or the user ' +
        'opens a state by hand.');
    } else {
      var stateProblems = [];
      var autoCount = 0;
      var manualCount = 0;
      openStates.captures.forEach(function (capture, i) {
        if (capture.method === 'auto-toggle') {
          autoCount++;
          var detection = capture.detection || {};
          if (!capture.extension_clicked ||
              detection.status !== 'confident' ||
              !detection.selected) {
            stateProblems.push('auto-menu capture ' + i +
              ' lacks confident toggle detection evidence');
          }
          if (capture.status === 'captured' &&
              capture.close_verified !== true) {
            stateProblems.push('auto-menu capture ' + i +
              ' claims captured but close was not verified');
          }
        } else {
          manualCount++;
          if (capture.extension_clicked ||
              capture.synthetic_events_dispatched ||
              (capture.opened_by &&
                capture.opened_by !== 'user-by-hand')) {
            stateProblems.push('manual open-state capture ' + i +
              ' is not recorded as user-opened with no clicks');
          }
        }
        if ((capture.status === 'captured' ||
            capture.status === 'captured-close-unverified') &&
            !(capture.states && capture.states.length)) {
          stateProblems.push('open-state capture ' + i +
            ' claims captured with no states');
        }
      });
      if (openStates.extension_clicked && !autoCount) {
        stateProblems.push('open_states claims the extension ' +
          'clicked without an auto-toggle capture');
      }
      if (stateProblems.length) {
        add('responsive-open-states', 'fail',
          stateProblems.join('; ') + '.');
      } else {
        add('responsive-open-states', 'pass',
          autoCount + ' auto-opened menu capture(s) (only the ' +
          'identified toggle clicked, close verified where ' +
          'captured) and ' + manualCount + ' user-opened state ' +
          'capture(s) recorded; ' +
          (openStates.auto_attempts || []).length +
          ' auto-menu attempt(s) with detection evidence; ' +
          (openStates.not_captured || []).length +
          ' inventoried interaction(s) explicitly not captured.');
      }
    }

    /* N3: privacy across responsive data and screenshot metadata.
     * Scans keys and URL-shaped strings only; visible design text
     * is not scanned (D5). */
    var privacyProblems = [];
    var tokenPattern =
      /[?&#](access[_-]?token|auth[_-]?token|token|secret|password|passwd|pwd|api[_-]?key|session[_-]?id|sid|signature|sig|jwt|csrf|nonce|otp)=/i;
    var userinfoPattern = /^[a-z][a-z0-9+.-]*:\/\/[^/@\s]+@/i;
    var secretKey = /(^|_)(form_value|input_value|password_value|hidden_value|secret|session_id|auth_token|access_token)($|_)/i;
    function scanValue(value, where, depth) {
      if (depth > 14 || value === null || value === undefined) return;
      if (typeof value === 'string') {
        if (/^https?:\/\//i.test(value) &&
            (tokenPattern.test(value) ||
             userinfoPattern.test(value))) {
          privacyProblems.push(where +
            ' carries a token-bearing URL');
        }
        return;
      }
      if (Array.isArray(value)) {
        value.forEach(function (item, i) {
          scanValue(item, where + '[' + i + ']', depth + 1);
        });
        return;
      }
      if (typeof value === 'object') {
        Object.keys(value).forEach(function (key) {
          if (secretKey.test(key) && value[key]) {
            privacyProblems.push(where + '.' + key +
              ' holds a secret-bearing value');
          }
          scanValue(value[key], where + '.' + key, depth + 1);
        });
      }
    }
    scanValue(rc, 'responsive_capture', 0);
    entries.filter(function (e) {
      return e.type === 'width-viewport' ||
        e.type === 'width-header' || e.type === 'state';
    }).forEach(function (entry, i) {
      scanValue(entry, 'screenshots.width/state[' + i + ']', 0);
    });
    if (rc.authored_media && rc.authored_media.privacy &&
        (rc.authored_media.privacy.declaration_values_read ||
         rc.authored_media.privacy.stylesheet_urls_fetched)) {
      privacyProblems.push('authored_media privacy record claims ' +
        'declaration values were read or stylesheet URLs fetched');
    }
    if (privacyProblems.length) {
      add('responsive-privacy', 'fail',
        privacyProblems.slice(0, 5).join('; ') + '.');
    } else {
      add('responsive-privacy', 'pass',
        'Per-width, change, threshold, mapping, state and ' +
        'width/state screenshot metadata carry no form values, ' +
        'hidden/password markers or token-bearing URLs.');
    }
    return checks;
  }

  function buildCaptureQa(blueprint) {
    /* Phase 3 Group L: existing mapping QA checks (group
     * mapping, computed by the mapper at mapping time) are
     * preserved across a capture refresh, because a capture
     * refresh does not change mapping decisions. Re-mapping
     * replaces them. */
    var mappingChecks = blueprint.capture_qa &&
      Array.isArray(blueprint.capture_qa.checks)
      ? blueprint.capture_qa.checks.filter(function (check) {
          return check.group === 'mapping' ||
            check.group === 'css' ||
            check.group === 'assets';
        }) : [];
    var checks = qaCaptureChecks(blueprint)
      .concat(qaMeasurementChecks(blueprint))
      .concat(qaResponsiveChecks(blueprint))
      .concat(mappingChecks);
    var counts = { pass: 0, fail: 0, 'not-applicable': 0 };
    checks.forEach(function (check) { counts[check.status]++; });
    var mappingCounts = { pass: 0, fail: 0,
      'not-applicable': 0 };
    var cssCounts = { pass: 0, fail: 0,
      'not-applicable': 0 };
    var assetCounts = { pass: 0, fail: 0,
      'not-applicable': 0 };
    mappingChecks.forEach(function (check) {
      if (check.group === 'css') cssCounts[check.status]++;
      else if (check.group === 'assets') {
        assetCounts[check.status]++;
      } else mappingCounts[check.status]++;
    });
    return {
      status: counts.fail ? 'fail' : 'pass',
      evidence: 'Measured',
      note: 'Capture and measurement QA self-checks (v4 sections ' +
        '24.1 and 24.2) computed from this Blueprint at the end of ' +
        'capture and refreshed after the screenshot, responsive ' +
        'and high-fidelity merges. Responsive checks (Phase 2 ' +
        'Group N) cover differences, threshold classes, ladder ' +
        'conditions, partial honesty, open states and privacy. ' +
        'Mapping checks (v4 section 24.3, Phase 3 Group L) are ' +
        'computed by the mapper at mapping time and preserved ' +
        'here across capture refreshes. CSS checks (v4 24.3 ' +
        'and 24.4 CSS parts, Phase 4 Group J) are computed ' +
        'the same way and preserved the same way. Asset ' +
        'checks (Phase 5 Group K1, v4 24.4 asset parts) are ' +
        'computed from the asset library records at mapping ' +
        'time and preserved across capture refreshes the ' +
        'same way.',
      counts: counts,
      mapping_counts: mappingCounts,
      css_counts: cssCounts,
      asset_counts: assetCounts,
      checks: checks
    };
  }

  /* R3: store the result and mirror every failure into limitations
   * and confidence_summary.not_detected, replacing any earlier QA
   * mirror so a refresh never leaves stale failures behind. */
  function applyCaptureQa(blueprint) {
    var qa = buildCaptureQa(blueprint);
    blueprint.capture_qa = qa;
    var failures = qa.checks.filter(function (check) {
      return check.status === 'fail';
    });
    blueprint.limitations = (blueprint.limitations || []).filter(
      function (line) {
        return line.indexOf('Capture QA:') !== 0 &&
          line.indexOf('Mapping QA:') !== 0 &&
          line.indexOf('CSS QA:') !== 0 &&
          line.indexOf('Asset QA:') !== 0;
      });
    failures.forEach(function (check) {
      blueprint.limitations.push(
        (check.group === 'mapping' ? 'Mapping QA: '
          : check.group === 'css' ? 'CSS QA: '
          : check.group === 'assets' ? 'Asset QA: '
          : 'Capture QA: ') + check.id +
        ' failed - ' + check.detail);
    });
    var summary = blueprint.confidence_summary;
    if (summary && Array.isArray(summary.not_detected)) {
      summary.not_detected = summary.not_detected.filter(
        function (rec) {
          return rec.kind !== 'capture-qa' &&
            rec.kind !== 'mapping-qa' &&
            rec.kind !== 'css-qa' &&
            rec.kind !== 'asset-qa';
        });
      failures.forEach(function (check) {
        summary.not_detected.push({
          kind: check.group === 'mapping' ? 'mapping-qa'
            : check.group === 'css' ? 'css-qa'
            : check.group === 'assets' ? 'asset-qa'
            : 'capture-qa',
          label: 'Not Detected',
          reason: (check.group === 'mapping' ? 'Mapping QA check '
            : check.group === 'css' ? 'CSS QA check '
            : check.group === 'assets' ? 'Asset QA check '
            : 'QA check ') + check.id + ' failed: ' + check.detail,
          count: 1,
          affects_reconstruction: true,
          examples: [{ check_id: check.id, group: check.group }]
        });
      });
    }
    return qa;
  }
  /* PF-QA-COPY-END */

  function assembleBlueprint(sections, state, header, footer, fullPage, opts) {
    opts = opts || {};
    var mode = opts.mode || (fullPage ? 'full' : 'section');
    var environment = captureEnvironment(mode);
    /* Phase 5 Group C: head/metadata assets and declared font
     * files join the flat discovery list before ids are stamped.
     * Discovery only; nothing is fetched. */
    var fonts = fontInventory(state.flat);
    discoverHeadAssets(state);
    fontAssetEntries(state, fonts);
    var assets = [];
    state.assets.forEach(function (item) {
      try { assets.push(JSON.parse(item)); } catch (e) { /* ignore */ }
    });
    var path = '/';
    try { path = new URL(window.location.href).pathname || '/'; } catch (e) { /* ignore */ }

    /* Aggregate Not Detected records for the passes/containers that
     * have not run, alongside the capture-time records in state
     * (hidden elements, caps, iframes, shadow content). Authored CSS
     * is counted per component here and also labelled per component;
     * the summary counting method avoids double-counting it. */
    var notDetected = state.notDetected.slice();
    function aggregate(kind, reason, count, affects) {
      notDetected.push({
        kind: kind,
        label: 'Not Detected',
        reason: reason,
        count: count,
        affects_reconstruction: affects !== false,
        examples: []
      });
    }
    aggregate('authored-css', AUTHORED_NOT_DETECTED_REASON, state.count);
    aggregate('interaction-states',
      'Hover, focus and active states and open/activated behaviour were not tested in the base capture (inventory only, Group O); the optional high-fidelity pass forces hover/focus/active for key elements, and open-state capture is Phase 2.',
      state.count);
    aggregate('responsive-variations',
      'Responsive variations were not measured in the base capture; only the ' +
      environment.viewport.width + 'x' + environment.viewport.height +
      ' viewport was captured.',
      1);
    aggregate('screenshots',
      'No screenshots were captured with this base capture; the ' +
      'screenshot pass (Group P) runs after it and replaces this ' +
      'record with the real entries.',
      1);
    /* Group L: fonts and spacing tokens are captured now; only the
     * genuinely unreadable parts stay Not Detected. */
    if (fonts.inaccessible_stylesheets > 0) {
      aggregate('font-stylesheets',
        fonts.inaccessible_stylesheets + ' stylesheet(s) refused ' +
        'cssRules access (cross-origin), so their @font-face ' +
        'declarations could not be read.',
        fonts.inaccessible_stylesheets, false);
    }
    if (state.caps.assets && state.caps.assets.count > 0) {
      aggregate('asset-cap',
        'Asset discovery cap (' + MAX_ASSETS + ') reached; ' +
        state.caps.assets.count + ' asset sighting(s) were ' +
        'truncated and are recorded in ' +
        'capture_record.asset_discovery, not silently dropped.',
        state.caps.assets.count, false);
    }
    var unknownFonts = fonts.families.filter(function (f) {
      return f.source.classification === 'unknown';
    });
    if (unknownFonts.length) {
      aggregate('font-source',
        'Font source could not be classified for: ' +
        unknownFonts.map(function (f) { return f.family; }).join(', ') +
        ' (unknown, not guessed).',
        unknownFonts.length, false);
    }

    var excludedOverlays = excludedOverlayRoots();
    if (excludedOverlays.length) {
      aggregate('excluded-overlay',
        'Overlay/toast/notification element(s) excluded from ' +
        'sections: ' + excludedOverlays.map(function (o) {
          return o.selector_evidence + ' (' + o.reason + ')';
        }).join('; ') + '.',
        excludedOverlays.length, false);
    }
    var allSections = [];
    if (header) allSections.push(header);
    sections.forEach(function (s) { allSections.push(s); });
    if (footer) allSections.push(footer);

    /* Groups H/I: box-model geometry, layout reasoning and the filled
     * page_geometry container (H5), from measured evidence only. */
    var pageGeometry = enrichGeometry(allSections, state, environment,
      mode, opts.captureStatus || 'complete');
    /* Groups J/K/L: resolve asset ids/references, then complete the
     * 5.5 section records (layout and pseudo asset refs are real
     * only after enrichment and resolution). */
    resolveAssetRefs(allSections, assets);
    allSections.forEach(finalizeSection);
    /* Groups M/N/O: header/footer structure, overlay inventory and
     * interaction/motion inventory from the captured tree, hidden
     * inventory and page geometry. */
    var hiddenByParent = {};
    state.hiddenInventory.forEach(function (entry) {
      if (!entry.parent_id) return;
      hiddenByParent[entry.parent_id] =
        hiddenByParent[entry.parent_id] || [];
      hiddenByParent[entry.parent_id].push(entry);
    });
    if (header) {
      header.structure = headerStructureOf(header, hiddenByParent);
      header.evidence.structure = 'Inferred';
    }
    if (footer) {
      footer.structure = footerStructureOf(footer);
      footer.evidence.structure = 'Inferred';
    }
    var overlays = overlaysOf(allSections, state.hiddenInventory);
    overlays.items.forEach(function (overlay) {
      if (!overlay.section_id) return;
      var owner = allSections.filter(function (sec) {
        return sec.id === overlay.section_id;
      })[0];
      if (owner) {
        owner.overlays = owner.overlays || [];
        owner.overlays.push(overlay.id);
      }
    });
    var interactions = interactionsOf(allSections,
      state.hiddenInventory, pageGeometry, overlays);
    allSections.forEach(function (section) {
      var mine = interactions.items.filter(function (item) {
        return item.section_id === section.id;
      });
      if (mine.length) {
        var kinds = {};
        mine.forEach(function (item) {
          kinds[item.kind] = (kinds[item.kind] || 0) + 1;
        });
        section.interactions_animations = {
          item_ids: mine.map(function (item) { return item.id; }),
          kinds: kinds,
          evidence: 'Inferred'
        };
        section.evidence.interactions_animations = 'Inferred';
      }
    });
    var landmarkDetection = opts.detection || null;
    if (!landmarkDetection && (mode === 'full' || mode === 'header' ||
        mode === 'footer')) {
      landmarkDetection = {};
      if (mode !== 'footer') {
        landmarkDetection.header = landmarkDetectionRecord('header',
          landmarkCandidates('header'));
      }
      if (mode !== 'header') {
        landmarkDetection.footer = landmarkDetectionRecord('footer',
          landmarkCandidates('footer'));
      }
    }

    var blueprint = {
      schema_version: SCHEMA_VERSION,
      capture_id: 'pf-' + Date.now() + '-' + Math.floor(Math.random() * 100000),
      /* D3: complete only when the capture actually finished. */
      capture_status: opts.captureStatus || 'complete',
      capture_record: captureRecordOf(state, opts),
      source: { url: trackedUrl(window.location.href), title: document.title || '' },
      capture_environment: environment,
      viewports: [{
        name: 'desktop', width: window.innerWidth, height: window.innerHeight,
        device_pixel_ratio: window.devicePixelRatio || 1,
        note: 'Base capture viewport. Measured evidence values were measured at this viewport unless an entry says otherwise.'
      }],
      design_tokens: buildTokens(state.flat, allSections),
      page_geometry: pageGeometry,
      fonts: fonts,
      interactions: interactions,
      overlays: overlays,
      landmark_detection: landmarkDetection,
      screenshots: notCapturedContainer(
        'Screenshot pass had not run when this base capture was ' +
        'taken; entries land here when it runs (Group P).',
        { entries: [] }),
      responsive_capture: responsiveNotRunRecord(environment),
      assets: assets,
      header: header || null,
      footer: footer || null,
      pages: [{ source_path: path, sections: sections }],
      /* Derived placeholders (B4/D1): present-but-labelled. Raw
       * capture evidence above stays separate from these derived
       * decisions, which later phases produce. */
      elementor_environment: derivedPlaceholder('unverified',
        'Target Elementor environment has not been detected or verified yet (Phase 3).',
        { value: null }),
      elementor_knowledge_version: derivedPlaceholder('unverified',
        'Elementor knowledge pack version has not been recorded against this capture yet (Phase 3).',
        { value: null }),
      mapping_decisions: derivedPlaceholder('not-yet-produced',
        'Mapping decisions are derived in Phase 3/4; per-component elementor_mapping values are hints only.',
        { items: [] }),
      css_translations: derivedPlaceholder('not-yet-produced',
        'CSS translations are derived in Phase 4; no translation has been produced or validated yet.',
        { items: [] }),
      exports: derivedPlaceholder('not-yet-produced',
        'Exports are produced in Phase 6; nothing has been exported from this capture yet.',
        { items: [] }),
      confidence_summary: summarizeConfidence(allSections, notDetected),
      limitations: buildLimitations({
        environment: environment,
        notDetected: notDetected,
        fullPage: !!fullPage,
        mode: mode,
        header: header,
        footer: footer,
        componentCount: state.count,
        excludedOverlays: excludedOverlays,
        scroll: opts.scroll || null,
        captureStatus: opts.captureStatus || 'complete',
        cancelledPhase: opts.cancelledPhase || null,
        pageGeometry: pageGeometry
      })
    };
    blueprint.capture_record.asset_discovery =
      assetDiscoveryRecord(state, assets, fonts);
    /* Q1/Q3 defense in depth, then refresh the privacy counts so
     * the record includes anything the sweep stripped. */
    privacySweep(blueprint);
    blueprint.capture_record.privacy = privacyRecord();
    /* Group R QA at the end of capture: capture_qa plus failure
     * mirrors in limitations and confidence_summary (R3). */
    applyCaptureQa(blueprint);
    return blueprint;
  }

  function makeSection(id, rootEl, root, sectionFlat, rootIndex, selection,
      boundary) {
    var cls = classifySection(rootEl, sectionFlat);
    var naming = sectionNameFor(rootEl, root, cls.type, id);
    var section = {
      id: id,
      suggested_name: naming.name,
      name_basis: naming.basis,
      boundary: boundary || {
        kind: selection && selection.method === 'user-selected'
          ? 'user-selected' : 'single-root',
        confidence: selection && selection.confidence
          ? selection.confidence : cls.confidence,
        confidence_level: confidenceLevel('Inferred',
          { heuristic: cls.confidence }),
        basis: [selection && selection.method === 'user-selected'
          ? 'root chosen by the user in the picker'
          : 'single captured root'],
        evidence: selection && selection.method === 'user-selected'
          ? 'Source' : 'Inferred'
      },
      type: cls.type,
      confidence: cls.confidence,
      confidence_level: confidenceLevel('Inferred', { heuristic: cls.confidence }),
      elementor_mapping: mappingFor(cls.type),
      evidence: sectionEvidence(rootIndex !== null && rootIndex !== undefined),
      bbox: root.bbox,
      component_count: sectionFlat.length,
      root: root
    };
    if (rootIndex !== null && rootIndex !== undefined) {
      section.root_index = rootIndex;
    }
    if (selection) {
      section.selection = selection;
      section.evidence.selection = selection.evidence;
    }
    return section;
  }

  /* Shared capture driver (D2/D3/D6): scroll, walk roots, assemble.
   * Cancellation at any point assembles what exists so far as an
   * explicitly partial/cancelled Blueprint instead of faking a
   * complete one or losing the work silently. */
  async function runCapture(job) {
    var token = { cancelled: false, phase: 'scroll' };
    var opts = Object.assign({}, job.opts || {}, {
      token: token,
      target: job.target
    });
    if (job.opts && job.opts.token) {
      /* Caller-supplied token (Node harness / pill) drives the same flag. */
      token = job.opts.token;
      opts.token = token;
    }
    activeCapture = token;
    var state = newState();
    var sections = [];
    var header = null;
    var footer = null;
    var scrollRecord = null;
    try {
      emitProgress(opts, 'scroll', { target: job.target, steps_taken: 0 });
      scrollRecord = await autoScroll(opts);
      token.phase = 'walk';
      var roots = job.roots();
      emitProgress(opts, 'walk', {
        target: job.target, elements_captured: 0, roots_total: roots.length
      });
      for (var i = 0; i < roots.length; i++) {
        if (isCancelled(opts)) throw cancelledError('walk');
        var item = roots[i];
        var before = state.flat.length;
        var itemEls = item.els && item.els.length
          ? item.els : [item.el];
        var root = await captureComponent(
          itemEls[0], null, 0, state, opts,
          selectorPath(itemEls[0]));
        if (!root) continue;
        /* PF7-009 merged bands: card-group/fragment roots merged
         * into the section above are captured as components of
         * this section, under its root, with a union bbox. */
        for (var e = 1; e < itemEls.length; e++) {
          var extra = await captureComponent(
            itemEls[e], root.id, 1, state, opts,
            selectorPath(itemEls[e]));
          if (extra) {
            extra.parent_id = root.id;
            root.children.push(extra);
            root.child_ids.push(extra.id);
          }
        }
        if (itemEls.length > 1) {
          var union = entryUnionRect({ els: itemEls });
          root.bbox = {
            x: round(union.left + (window.scrollX || 0)),
            y: round(union.top + (window.scrollY || 0)),
            width: round(union.width),
            height: round(union.height)
          };
        }
        if (item.measure) {
          root.measure = measureElement(item.el);
          if (itemEls.length > 1) {
            var mUnion = entryUnionRect({ els: itemEls });
            root.measure.width = round(mUnion.width);
            root.measure.height = round(mUnion.height);
            root.measure.x = round(
              mUnion.left + (window.scrollX || 0));
            root.measure.y = round(
              mUnion.top + (window.scrollY || 0));
          }
          root.evidence.measure = 'Measured';
        }
        var sectionFlat = state.flat.slice(before);
        var section = makeSection(
          item.id, item.el, root, sectionFlat, item.rootIndex,
          item.selection, item.boundary);
        if (item.forceType) {
          section.type = item.forceType;
          section.elementor_mapping = mappingFor(item.forceType);
          var renamed = sectionNameFor(item.el, root, item.forceType,
            item.id);
          section.suggested_name = renamed.name;
          section.name_basis = renamed.basis;
        }
        if (item.slot === 'header' && !header) header = section;
        else if (item.slot === 'footer' && !footer) footer = section;
        else if (item.slot === 'section') sections.push(section);
        else if (job.landmarkSlotsDecided) {
          /* M1: ranked detection already decided; a non-chosen
           * header/footer-typed root (mid-page footer-like block,
           * article header) stays a section. */
          sections.push(section);
        }
        else if (section.type === 'footer' && !footer) footer = section;
        else if (section.type === 'header' && !header && sections.length === 0) header = section;
        else sections.push(section);
        emitProgress(opts, 'walk', {
          target: job.target,
          elements_captured: state.count,
          roots_done: i + 1,
          roots_total: roots.length
        });
      }
      if (job.onEmpty) job.onEmpty(state, header, footer);
      token.phase = 'assemble';
      emitProgress(opts, 'assemble', {
        target: job.target, elements_captured: state.count
      });
      var blueprint = assembleBlueprint(sections, state, header, footer,
        job.fullPage, {
          mode: job.mode, scroll: scrollRecord, target: job.target,
          captureStatus: 'complete',
          detection: job.detection ? job.detection() : null
        });
      emitProgress(opts, 'complete', {
        target: job.target, elements_captured: state.count
      });
      return blueprint;
    } catch (err) {
      if (err && err.code === 'PF_CANCELLED') {
        if (err.scrollRecord) scrollRecord = err.scrollRecord;
        emitProgress(opts, 'cancelled', {
          target: job.target, phase_cancelled: err.phase || token.phase,
          elements_captured: state.count
        });
        return assembleBlueprint(sections, state, header, footer,
          job.fullPage, {
            mode: job.mode, scroll: scrollRecord, target: job.target,
            captureStatus: 'cancelled',
            cancelledPhase: err.phase || token.phase,
            detection: job.detection ? job.detection() : null
          });
      }
      throw err;
    } finally {
      if (activeCapture === token) activeCapture = null;
    }
  }

  async function capturePage(opts) {
    /* M1: ranked detection decides which roots are the header and
     * footer, so a sticky/wrapped header that is not the first root
     * is still the header, and a mid-page footer-like block stays a
     * section when the real footer outranks it. A chosen candidate
     * inside a wrapper root claims that root only when it covers
     * most of the root (wrapper) or is the root itself; otherwise
     * the root stays a section and Scan Header/Footer can capture
     * the exact element. */
    var headerDetection = null;
    var footerDetection = null;
    function detections() {
      if (!headerDetection) {
        headerDetection = landmarkCandidates('header');
        footerDetection = landmarkCandidates('footer');
      }
      return { header: headerDetection, footer: footerDetection };
    }
    function claimsRoot(detection, rootEl) {
      var chosen = detection.chosen;
      if (!chosen || chosen.rootEl !== rootEl) return false;
      if (chosen.el === rootEl) return true;
      var rootRect = rootEl.getBoundingClientRect();
      var candRect = chosen.el.getBoundingClientRect();
      return rootRect.height > 0 &&
        candRect.height >= rootRect.height * 0.8;
    }
    return runCapture({
      mode: 'full',
      target: 'full page',
      fullPage: true,
      opts: opts,
      landmarkSlotsDecided: true,
      detection: function () {
        var d = detections();
        return {
          header: landmarkDetectionRecord('header', d.header),
          footer: landmarkDetectionRecord('footer', d.footer)
        };
      },
      roots: function () {
        detections();
        return sectionRootEntries().map(function (entry, i) {
          var item = {
            el: entry.el, els: entry.els || [entry.el],
            id: 'sec-' + (i + 1), rootIndex: entry.index,
            measure: true, boundary: entry.boundary
          };
          ['header', 'footer'].forEach(function (kind) {
            var detection = kind === 'header'
              ? headerDetection : footerDetection;
            if (claimsRoot(detection, entry.el)) {
              item.slot = kind;
              item.forceType = kind;
              item.selection = {
                method: 'auto-detected',
                evidence: 'Inferred',
                confidence: detection.chosen.confidence,
                confidence_level: detection.chosen.confidence_level,
                selector_evidence: detection.chosen.selector_evidence,
                detection: landmarkDetectionRecord(kind, detection)
              };
            }
          });
          return item;
        });
      }
    });
  }

  /* Header/footer detection (D5 modes, Group M1 ranking).
   * Candidate pool: every section root plus descendants up to two
   * levels below a root, so a wrapped or sticky header that is not
   * the first root is still found. Each candidate is scored on
   * landmark tag/role, class/id keywords, nav or link-group
   * presence, logo/copyright/social signals, position (top for
   * header, document bottom for footer) and sticky/fixed
   * behaviour, with a mid-page penalty so a footer-like block in
   * the middle of the page is not mischosen over the real footer
   * (and reports Low confidence with candidates listed when it is
   * the only possibility). The full ranked candidate list and the
   * chosen one are recorded with confidence (M1); the user-pick
   * override records disagreement against this detection (M5). */
  function landmarkScore(kind, el, rootIndex, rootCount, depthInRoot) {
    var tagName = kind === 'header' ? 'HEADER' : 'FOOTER';
    var roleName = kind === 'header' ? 'banner' : 'contentinfo';
    var keyword = kind === 'header'
      ? /header|masthead|site-head|topbar|navbar/
      : /footer|site-foot|colophon/;
    var hay = ((el.getAttribute('class') || '') + ' ' +
      (el.getAttribute('id') || '')).toLowerCase();
    var score = 0;
    var identity = 0;
    var strongIdentity = 0;
    var basis = [];
    if (el.tagName === tagName) { score += 3; identity += 3; strongIdentity += 3; basis.push('landmark <' + tagName.toLowerCase() + '> tag'); }
    if (el.getAttribute('role') === roleName) { score += 3; identity += 3; strongIdentity += 3; basis.push('role ' + roleName); }
    if (keyword.test(hay)) { score += 2; identity += 2; strongIdentity += 2; basis.push('class/id keyword'); }
    var cs = window.getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    var docHeight = Math.max(
      document.documentElement ? document.documentElement.scrollHeight || 0 : 0,
      document.body ? document.body.scrollHeight || 0 : 0);
    var pageY = rect.top + (window.scrollY || 0);
    if (kind === 'header') {
      if (el.querySelector && el.querySelector('nav')) {
        score += 2; identity += 2; basis.push('contains nav');
      }
      if (/(^|[-_\s])(logo|brand)([-_\s]|$)/.test(hay) ||
          (el.querySelector && el.querySelector('img, svg'))) {
        /* Logo signal only counts with a landmark/keyword/nav, so a
         * hero image alone never makes a header. */
        if (identity > 0) { score += 1; identity += 1; basis.push('logo/media present'); }
      }
      if (pageY <= window.innerHeight * 0.5) {
        score += 2; basis.push('at page top');
      } else if (pageY > window.innerHeight) {
        score -= 3; basis.push('mid-page position (penalty)');
      }
      if (rootIndex === 0 && depthInRoot === 0) { score += 1; basis.push('first section root'); }
      if ((cs.position === 'sticky' || cs.position === 'fixed') &&
          parsePx(cs.top) !== null && parsePx(cs.top) <= 8) {
        score += 2; basis.push(cs.position + ' at top');
      }
    } else {
      var linkCount = el.querySelectorAll
        ? el.querySelectorAll('a[href]').length : 0;
      if (linkCount >= 3) { score += 1; identity += 1; basis.push(linkCount + ' links'); }
      var text = '';
      try { text = (el.textContent || '').slice(0, 4000); } catch (e) { text = ''; }
      if (/copyright|©|all rights reserved/i.test(text)) {
        score += 2; identity += 2; basis.push('copyright line');
      }
      var socialHit = /social/.test(hay);
      if (!socialHit && el.querySelectorAll) {
        var anchors = el.querySelectorAll('a[href]');
        for (var a = 0; a < anchors.length && a < 60; a++) {
          if (/(facebook|instagram|twitter|linkedin|youtube|tiktok|github)\.com/i
              .test(anchors[a].getAttribute('href') || '')) {
            socialHit = true; break;
          }
        }
      }
      if (socialHit) {
        score += 1; identity += 1; basis.push('social presence');
      }
      var bottom = pageY + rect.height;
      if (docHeight > 0 && bottom >= docHeight - window.innerHeight * 0.5) {
        score += 2; basis.push('at document bottom');
      } else if (docHeight > 0 && bottom < docHeight - window.innerHeight) {
        score -= 3; basis.push('mid-page position (penalty)');
      }
      if (rootIndex === rootCount - 1 && depthInRoot === 0) { score += 1; basis.push('last section root'); }
      if (cs.position === 'fixed' &&
          parsePx(cs.bottom) !== null && parsePx(cs.bottom) <= 8) {
        score += 1; basis.push('fixed at bottom');
      }
    }
    if (depthInRoot > 0) basis.push('wrapped ' + depthInRoot + ' level(s) inside a section root');
    return { score: score, identity: identity, strongIdentity: strongIdentity, basis: basis, position: cs.position || null };
  }

  function landmarkCandidates(kind) {
    var roots = sectionRoots();
    var seen = [];
    var candidates = [];
    function consider(el, rootEl, rootIndex, depthInRoot) {
      if (!el || seen.indexOf(el) !== -1) return;
      seen.push(el);
      if (SKIP_TAGS[el.tagName] || isPixelForgeUI(el)) return;
      var cs = window.getComputedStyle(el);
      if (hiddenReason(el, cs)) return;
      var scored = landmarkScore(kind, el, rootIndex, roots.length,
        depthInRoot);
      /* Position alone never makes a candidate: an identity signal
       * (landmark, keyword, nav, copyright) is required, so hero
       * sections and inner navs do not pollute the candidate list. */
      if (scored.identity < 2 || scored.score <= 0) return;
      /* A content landmark (section/article/main/aside) never
       * becomes header/footer from descendant signals alone: a big
       * section containing a copyright line or a nav is content,
       * not a footer/header, without its own tag/role/keyword. */
      if (['SECTION', 'ARTICLE', 'MAIN', 'ASIDE'].indexOf(el.tagName) !== -1 &&
          scored.strongIdentity < 2) return;
      candidates.push({
        el: el,
        rootEl: rootEl,
        rootIndex: rootIndex,
        depthInRoot: depthInRoot,
        score: scored.score,
        basis: scored.basis,
        position: scored.position,
        bbox: bboxOf(el),
        selector_evidence: selectorPath(el)
      });
    }
    roots.forEach(function (root, rootIndex) {
      consider(root, root, rootIndex, 0);
      for (var i = 0; i < root.children.length; i++) {
        consider(root.children[i], root, rootIndex, 1);
        var grandKids = root.children[i].children || [];
        for (var j = 0; j < grandKids.length; j++) {
          consider(grandKids[j], root, rootIndex, 2);
        }
      }
    });
    candidates.sort(function (a, b) {
      return b.score - a.score || a.rootIndex - b.rootIndex ||
        a.depthInRoot - b.depthInRoot;
    });
    /* Drop descendants of a stronger candidate (the copyright <p>
     * inside the footer is not a separate footer candidate); a
     * stronger wrapped landmark still outranks its wrapper. */
    candidates = candidates.filter(function (cand, i) {
      return !candidates.slice(0, i).some(function (stronger) {
        return cand.selector_evidence.indexOf(
          stronger.selector_evidence + ' >') === 0;
      });
    });
    /* Confidence from score and margin over the runner-up: a lone
     * weak candidate is Low, never dressed up as certain. */
    candidates.forEach(function (cand, i) {
      var margin = i === 0 && candidates[1]
        ? cand.score - candidates[1].score : cand.score;
      cand.confidence = cand.score >= 8 ? 0.95
        : cand.score >= 6 ? 0.9
        : cand.score >= 4 ? (margin >= 2 ? 0.8 : 0.7)
        : cand.score >= 3 ? 0.6 : 0.45;
      cand.confidence_level = confidenceLevel('Inferred',
        { heuristic: cand.confidence });
      cand.chosen = false;
    });
    /* Chosen only at score >= 3 (a landmark tag, or keyword plus
     * position/nav evidence). Below that: candidates listed, Low
     * confidence, nothing chosen and nothing guessed. */
    var chosen = candidates.length && candidates[0].score >= 3
      ? candidates[0] : null;
    if (chosen) chosen.chosen = true;
    return { candidates: candidates.slice(0, 5), chosen: chosen,
      candidate_count: candidates.length };
  }

  function landmarkDetectionRecord(kind, detection) {
    return {
      kind: kind,
      evidence: detection.chosen ? 'Inferred' : 'Not Detected',
      chosen_selector_evidence: detection.chosen
        ? detection.chosen.selector_evidence : null,
      confidence: detection.chosen ? detection.chosen.confidence : null,
      confidence_level: detection.chosen
        ? detection.chosen.confidence_level
        : (detection.candidates.length ? 'Low' : 'Not Detected'),
      candidate_count: detection.candidate_count,
      candidates: detection.candidates.map(function (cand) {
        return {
          tag: cand.el.tagName.toLowerCase(),
          selector_evidence: cand.selector_evidence,
          root_index: cand.rootIndex,
          depth_in_root: cand.depthInRoot,
          score: cand.score,
          confidence: cand.confidence,
          confidence_level: cand.confidence_level,
          basis: cand.basis,
          position: cand.position,
          bbox: cand.bbox,
          chosen: !!cand.chosen
        };
      }),
      note: detection.chosen
        ? 'Ranked by landmark tag/role, keywords, nav/link presence, position and sticky/fixed behaviour (M1).'
        : (detection.candidates.length
          ? 'Candidates found but none scored high enough to choose; Low confidence, nothing guessed. Use Pick ' +
            (kind === 'header' ? 'Header' : 'Footer') + ' to override.'
          : 'No ' + kind + ' candidate was detected on this page.')
    };
  }

  function landmarkCandidate(kind) {
    var detection = landmarkCandidates(kind);
    if (!detection.chosen) return null;
    var best = detection.chosen;
    return {
      el: best.el, rootEl: best.rootEl, rootIndex: best.rootIndex,
      score: best.score, confidence: best.confidence,
      confidence_level: best.confidence_level, detection: detection
    };
  }

  function detectLandmark(kind) {
    var detection = landmarkCandidates(kind);
    var record = landmarkDetectionRecord(kind, detection);
    if (!detection.chosen) {
      return {
        kind: kind, found: false, evidence: 'Not Detected',
        reason: record.note,
        candidates: record.candidates,
        confidence_level: record.confidence_level
      };
    }
    return {
      kind: kind,
      found: true,
      tag: detection.chosen.el.tagName.toLowerCase(),
      selector_evidence: detection.chosen.selector_evidence,
      bbox: detection.chosen.bbox,
      confidence: detection.chosen.confidence,
      confidence_level: detection.chosen.confidence_level,
      evidence: 'Inferred',
      candidates: record.candidates
    };
  }

  async function captureLandmark(kind, opts) {
    var detection = landmarkCandidates(kind);
    var found = detection.chosen;
    return runCapture({
      mode: kind,
      target: kind,
      fullPage: false,
      opts: opts,
      detection: function () {
        var out = {};
        out[kind] = landmarkDetectionRecord(kind, detection);
        return out;
      },
      roots: function () {
        if (!found) return [];
        return [{
          el: found.el,
          id: 'sec-1',
          rootIndex: found.rootIndex,
          measure: true,
          slot: kind,
          forceType: kind,
          selection: {
            method: 'auto-detected',
            evidence: 'Inferred',
            confidence: found.confidence,
            confidence_level: found.confidence_level,
            selector_evidence: found.selector_evidence,
            detection: landmarkDetectionRecord(kind, detection)
          }
        }];
      },
      onEmpty: function (state, header, footer) {
        if ((kind === 'header' && !header) || (kind === 'footer' && !footer)) {
          recordNotDetected(state, kind + '-not-detected',
            'No ' + kind + ' candidate was chosen on this page ' +
            '(candidates, if any, are listed in landmark_detection ' +
            'at Low confidence); nothing was guessed. Use Pick ' +
            (kind === 'header' ? 'Header' : 'Footer') +
            ' to select the element manually.',
            { kind: kind });
        }
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Screenshot support modes (Group P5 normalization, P3 scroll-crop)   */
  /*                                                                     */
  /* The screenshot engine (extension/screenshots.js) runs in the       */
  /* popup/service worker; these modes are its page-side hands.          */
  /* Normalization waits for fonts/images within a timeout and records  */
  /* failures honestly; animations are recorded, not frozen; nothing    */
  /* on the source page is hidden except PixelForge own UI, and that    */
  /* mask is returned so the engine records it (section 6.3).            */
  /* ------------------------------------------------------------------ */
  var hiddenOwnUi = [];

  function screenshotState() {
    var docEl = document.documentElement || {};
    var body = document.body || {};
    return {
      scroll_x: round(window.scrollX || 0),
      scroll_y: round(window.scrollY || 0),
      viewport: { width: window.innerWidth, height: window.innerHeight },
      device_pixel_ratio: window.devicePixelRatio || 1,
      document: {
        width: Math.max(window.innerWidth || 0,
          docEl.scrollWidth || 0, body.scrollWidth || 0),
        height: Math.max(window.innerHeight || 0,
          docEl.scrollHeight || 0, body.scrollHeight || 0)
      }
    };
  }

  function nextFrame() {
    return new Promise(function (resolve) {
      if (typeof requestAnimationFrame !== 'undefined') {
        requestAnimationFrame(function () {
          requestAnimationFrame(resolve);
        });
        setTimeout(resolve, 120);
      } else {
        setTimeout(resolve, 30);
      }
    });
  }

  async function screenshotScroll(opts) {
    opts = opts || {};
    window.scrollTo(opts.x || 0, opts.y || 0);
    await nextFrame();
    return screenshotState();
  }

  function screenshotHideUi() {
    hiddenOwnUi = [];
    var elements = [];
    try {
      var found = document.querySelectorAll('[data-pixelforge-ui]');
      for (var i = 0; i < found.length; i++) elements.push(found[i]);
    } catch (e) { /* no own UI present */ }
    try {
      var pill = document.getElementById &&
        document.getElementById('pf-pill-host');
      if (pill && elements.indexOf(pill) === -1) elements.push(pill);
    } catch (e) { /* ignore */ }
    elements.forEach(function (el) {
      if (!el.style) return;
      hiddenOwnUi.push({
        el: el,
        visibility: el.style.visibility || ''
      });
      el.style.visibility = 'hidden';
    });
    return { hidden_count: hiddenOwnUi.length };
  }

  function screenshotRestoreUi() {
    var restored = hiddenOwnUi.length;
    hiddenOwnUi.forEach(function (entry) {
      if (entry.el.style) {
        entry.el.style.visibility = entry.visibility;
      }
    });
    hiddenOwnUi = [];
    return { restored_count: restored };
  }

  async function screenshotNormalize(opts) {
    opts = opts || {};
    var timeoutMs = opts.timeout_ms || 3000;
    var started = Date.now();
    function remaining() {
      return Math.max(0, timeoutMs - (Date.now() - started));
    }
    function withTimeout(promise, ms) {
      return Promise.race([
        promise.then(function () { return true; },
          function () { return false; }),
        sleep(ms).then(function () { return false; })
      ]);
    }

    /* Fonts: wait for document.fonts.ready within the budget and
     * count loaded/error faces. A timeout is recorded, not hidden. */
    var fonts = {
      available: false, loaded: 0, error: 0, loading: 0,
      timed_out: false, evidence: 'Not Detected',
      reason: 'document.fonts is not available in this page context.'
    };
    try {
      if (document.fonts && document.fonts.ready) {
        fonts.available = true;
        fonts.evidence = 'Measured';
        fonts.reason = null;
        var fontsDone = await withTimeout(
          Promise.resolve(document.fonts.ready), remaining());
        fonts.timed_out = !fontsDone;
        if (document.fonts.forEach) {
          document.fonts.forEach(function (face) {
            if (face.status === 'loaded') fonts.loaded++;
            else if (face.status === 'error') fonts.error++;
            else if (face.status === 'loading') fonts.loading++;
          });
        }
      }
    } catch (err) {
      fonts.reason = 'Font load check failed: ' +
        (err && err.message ? err.message : err);
      fonts.evidence = 'Not Detected';
    }

    /* Images: wait for incomplete images within the same budget.
     * complete + naturalWidth 0 is a load failure; still incomplete
     * after the timeout is a recorded timeout with the (sanitized)
     * source named, capped at 10 examples. */
    var images = {
      total: 0, loaded: 0, failed: 0, timed_out: 0,
      failed_examples: [], timed_out_examples: [],
      evidence: 'Measured'
    };
    try {
      var imgList = [];
      var docImages = document.images || [];
      for (var i = 0; i < docImages.length; i++) imgList.push(docImages[i]);
      images.total = imgList.length;
      var pending = imgList.filter(function (img) {
        return img && img.complete === false;
      });
      if (pending.length && remaining() > 0) {
        var waits = pending.map(function (img) {
          return new Promise(function (resolve) {
            var done = false;
            function finish() {
              if (!done) { done = true; resolve(); }
            }
            if (img.addEventListener) {
              img.addEventListener('load', finish);
              img.addEventListener('error', finish);
            }
            if (img.complete) finish();
          });
        });
        await withTimeout(Promise.all(waits), remaining());
      }
      imgList.forEach(function (img) {
        if (!img) return;
        var src = sanitizeRecordedUrl(
          img.currentSrc || (img.getAttribute
            ? img.getAttribute('src') || '' : img.src || ''));
        if (img.complete === false) {
          images.timed_out++;
          if (images.timed_out_examples.length < 10) {
            images.timed_out_examples.push(src);
          }
        } else if (typeof img.naturalWidth === 'number' &&
            img.naturalWidth === 0 && src) {
          images.failed++;
          if (images.failed_examples.length < 10) {
            images.failed_examples.push(src);
          }
        } else {
          images.loaded++;
        }
      });
    } catch (err) {
      images.evidence = 'Not Detected';
      images.reason = 'Image load check failed: ' +
        (err && err.message ? err.message : err);
    }

    /* Animations are recorded, not frozen (P5 decision): the shot
     * shows the page as the user left it, and the record says how
     * many animations were running. */
    var animations = {
      state: 'recorded-not-frozen',
      running: null, paused: null, total: null,
      evidence: 'Not Detected',
      reason: 'document.getAnimations is not available.'
    };
    try {
      if (document.getAnimations) {
        var all = document.getAnimations();
        animations.total = all.length;
        animations.running = all.filter(function (a) {
          return a.playState === 'running';
        }).length;
        animations.paused = all.filter(function (a) {
          return a.playState === 'paused';
        }).length;
        animations.evidence = 'Measured';
        animations.reason = null;
      }
    } catch (err) {
      animations.reason = 'Animation check failed: ' +
        (err && err.message ? err.message : err);
    }

    return {
      timeout_ms: timeoutMs,
      waited_ms: Date.now() - started,
      fonts: fonts,
      images: images,
      animations: animations,
      masks: [],
      policy: 'Fonts/images waited within ' + timeoutMs +
        ' ms; failures and timeouts recorded. Animations recorded, ' +
        'not frozen. Nothing on the source page is hidden except ' +
        'PixelForge own UI (recorded as a mask by the engine).'
    };
  }

  function scanPage() {
    var counts = { headings: 0, images: 0, forms: 0, links: 0, buttons: 0, videos: 0 };
    counts.headings = document.querySelectorAll('h1,h2,h3,h4,h5,h6').length;
    counts.images = document.querySelectorAll('img').length;
    counts.forms = document.querySelectorAll('form').length;
    counts.links = document.querySelectorAll('a[href]').length;
    counts.buttons = document.querySelectorAll('button, [role="button"], input[type="submit"]').length;
    counts.videos = document.querySelectorAll('video').length;
    return {
      kind: 'scan',
      url: trackedUrl(window.location.href),
      title: document.title || '',
      sections_detected: sectionRoots().length,
      counts: counts,
      viewport: { width: window.innerWidth, height: window.innerHeight }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Capture Section: click-to-pick overlay                              */
  /* ------------------------------------------------------------------ */
  var pickerActive = false;
  var pickerCancelFn = null;

  /* Click-to-pick with ancestor control (D4): hover chooses the
   * candidate, ArrowUp / '+' expands to the parent, ArrowDown / '-'
   * shrinks back to the child it came from, the label always shows
   * the current candidate's tag/id/class and size, Enter or click
   * captures exactly that candidate, Esc cancels. target is
   * 'section' | 'header' | 'footer' (D5 user-pick override). The
   * picker is user-driven only: it never clicks through the site. */
  function armPicker(opts) {
    opts = opts || {};
    var targetKind = opts.target || 'section';
    if (pickerActive) return { armed: true, already: true };
    pickerActive = true;

    var highlight = document.createElement('div');
    highlight.setAttribute('data-pixelforge-ui', 'picker-highlight');
    highlight.style.cssText = 'position:fixed;pointer-events:none;border:2px solid #fca311;' +
      'background:rgba(252,163,17,0.12);z-index:2147483646;display:none;';
    var label = document.createElement('div');
    label.setAttribute('data-pixelforge-ui', 'picker-label');
    label.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);' +
      'pointer-events:none;background:#14213d;color:#fff;font:600 13px sans-serif;' +
      'padding:7px 14px;border-radius:999px;z-index:2147483647;';
    document.documentElement.appendChild(highlight);
    document.documentElement.appendChild(label);

    var candidate = null;
    var shrinkStack = [];
    var locked = false;

    function showCandidate() {
      if (!candidate) {
        label.textContent = 'PixelForge: click an element to capture it as a ' +
          targetKind + '. ArrowUp expands to parent, ArrowDown shrinks. Esc cancels.';
        highlight.style.display = 'none';
        return;
      }
      var r = candidate.getBoundingClientRect();
      highlight.style.display = 'block';
      highlight.style.left = r.left + 'px';
      highlight.style.top = r.top + 'px';
      highlight.style.width = r.width + 'px';
      highlight.style.height = r.height + 'px';
      label.textContent = 'PixelForge ' + targetKind + ': ' +
        pickerCandidateLabel(candidate) +
        ' - click/Enter captures, ArrowUp parent, ArrowDown child, Esc cancels.';
    }
    showCandidate();

    var pickerTimer = null;
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      pickerTimer = setTimeout(function () {
        cancelPicker('Section picker timed out after 90 seconds. Press Scan Section to try again.');
      }, 90000);
    }
    function cancelPicker(reason) {
      cleanup();
      sendToWorker({ type: 'PF_CAPTURE_ERROR', error: reason });
      if (opts && typeof opts.onCancel === 'function') opts.onCancel(reason);
      return { cancelled: true };
    }
    pickerCancelFn = cancelPicker;
    function cleanup() {
      pickerActive = false;
      pickerCancelFn = null;
      if (typeof clearTimeout !== 'undefined') clearTimeout(pickerTimer);
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
      highlight.remove();
      label.remove();
    }
    function isInside(el, ancestor) {
      var node = el;
      while (node) {
        if (node === ancestor) return true;
        node = node.parentNode;
      }
      return false;
    }
    function onMove(ev) {
      var el = ev.target;
      if (!el || isPixelForgeUI(el) || !el.getBoundingClientRect) return;
      if (locked && candidate && isInside(el, candidate)) return;
      candidate = el;
      shrinkStack = [];
      locked = false;
      showCandidate();
    }
    async function captureCandidate() {
      var target = candidate;
      cleanup();
      if (!target || isPixelForgeUI(target)) return;
      var mode = targetKind === 'section' ? 'section' : targetKind;
      /* M5: user override is Source evidence, and detection
       * disagreement (if any) is recorded, not hidden. */
      var overrideDetection = null;
      var overrideSelection = {
        method: 'user-selected',
        evidence: 'Source',
        selector_evidence: selectorPath(target)
      };
      if (targetKind === 'header' || targetKind === 'footer') {
        overrideDetection = landmarkCandidates(targetKind);
        var detRecord = landmarkDetectionRecord(targetKind,
          overrideDetection);
        var agrees = !!(overrideDetection.chosen &&
          overrideDetection.chosen.el === target);
        overrideSelection.detection = detRecord;
        overrideSelection.detection_agrees = agrees;
        overrideSelection.disagreement = agrees ? null
          : (overrideDetection.chosen
            ? 'User selected ' + overrideSelection.selector_evidence +
              ' but detection chose ' +
              overrideDetection.chosen.selector_evidence +
              ' (confidence ' + overrideDetection.chosen.confidence +
              '); the user selection wins and both are recorded.'
            : 'User selected ' + overrideSelection.selector_evidence +
              ' but detection chose no ' + targetKind +
              ' candidate; the user selection is the only evidence.');
      }
      var blueprint = await runCapture({
        mode: mode,
        target: targetKind,
        fullPage: false,
        opts: opts,
        detection: overrideDetection ? function () {
          var out = {};
          out[targetKind] = landmarkDetectionRecord(targetKind,
            overrideDetection);
          return out;
        } : null,
        roots: function () {
          return [{
            el: target,
            id: 'sec-1',
            rootIndex: null,
            slot: targetKind === 'section' ? 'section' : targetKind,
            forceType: targetKind === 'section' ? null : targetKind,
            selection: overrideSelection
          }];
        }
      });
      var record = targetKind === 'header' ? blueprint.header
        : targetKind === 'footer' ? blueprint.footer
        : blueprint.pages[0].sections[0];
      if (!record && blueprint.capture_status === 'complete') {
        sendToWorker({ type: 'PF_CAPTURE_ERROR', error: 'The picked element could not be captured.' });
        if (opts && typeof opts.onCancel === 'function') {
          opts.onCancel('The picked element could not be captured.');
        }
        return;
      }
      if (record) record.picked = true;
      if (opts && typeof opts.onResult === 'function') opts.onResult(blueprint);
      sendToWorker({ type: 'PF_CAPTURE_RESULT', blueprint: blueprint });
    }
    function onClick(ev) {
      /* PF7-036: never swallow clicks on PixelForge's own bar
       * (Cancel / other scan modes must always work). */
      var path = ev.composedPath ? ev.composedPath() : [ev.target];
      for (var i = 0; i < path.length; i++) {
        if (path[i] && path[i].getAttribute &&
            path[i].getAttribute('data-pixelforge-ui') !== null) return;
      }
      if (isPixelForgeUI(ev.target)) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (!candidate && ev.target && !isPixelForgeUI(ev.target)) {
        candidate = ev.target;
      }
      captureCandidate();
    }
    function onKey(ev) {
      if (ev.key === 'Escape') {
        cancelPicker('Section capture cancelled.');
      } else if ((ev.key === 'ArrowUp' || ev.key === '+') && candidate) {
        ev.preventDefault();
        var parent = expandCandidate(candidate);
        if (parent) {
          shrinkStack.push(candidate);
          candidate = parent;
          locked = true;
          showCandidate();
        }
      } else if ((ev.key === 'ArrowDown' || ev.key === '-') && shrinkStack.length) {
        ev.preventDefault();
        candidate = shrinkStack.pop();
        locked = shrinkStack.length > 0;
        showCandidate();
      } else if (ev.key === 'Enter' && candidate) {
        ev.preventDefault();
        captureCandidate();
      }
    }
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
    return { armed: true, target: targetKind };
  }

  function sendToWorker(message) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage(message);
      }
    } catch (e) {
      /* Extension context may be gone; nothing more we can do. */
    }
  }

  /* ------------------------------------------------------------------ */
  /* High-fidelity tagging                                               */
  /*                                                                     */
  /* The high-fidelity pass (extension/hifi.js, popup context) drives    */
  /* the Chrome DevTools Protocol against real DOM nodes, but Blueprint  */
  /* components are plain data. tagHifi() bridges the two: it repeats    */
  /* the exact traversal captureComponent() used (same section roots,    */
  /* same skip and visibility rules, same order), so the running count   */
  /* reproduces the component ids of the last full capture, and stamps   */
  /* each visited element with data-pf-hifi="<component id>". The CDP    */
  /* side then finds nodes with DOM.querySelector on that attribute.     */
  /* untagHifi() removes the attributes again. Tagging never reads form  */
  /* values or any user data; it only sets and removes one attribute.    */
  /* ------------------------------------------------------------------ */
  function tagHifi() {
    untagHifi();
    var entries = [];
    var count = 0;
    function visit(el, depth, inShadow) {
      if (count >= MAX_ELEMENTS || depth > MAX_DEPTH) return;
      var tag = el.tagName;
      if (isPixelForgeUI(el)) return;
      if (SKIP_TAGS[tag]) return;
      var cs = window.getComputedStyle(el);
      if (!isVisible(el, cs)) return;
      count++;
      var id = 'cmp-' + count;
      try { el.setAttribute('data-pf-hifi', id); } catch (e) { return; }
      /* Shadow entries reproduce capture ids (N1) but are flagged:
       * CDP DOM.querySelector from the document root cannot reach
       * inside a shadow root, so the hifi pass skips them honestly
       * instead of failing per node. */
      entries.push({ id: id, tag: tag.toLowerCase(), depth: depth,
        shadow: !!inShadow });
      for (var i = 0; i < el.children.length; i++) {
        visit(el.children[i], depth + 1, inShadow);
      }
      var root = null;
      try { root = el.shadowRoot || null; } catch (e) { root = null; }
      if (root && root.children) {
        for (var j = 0; j < root.children.length; j++) {
          visit(root.children[j], depth + 1, true);
        }
      }
    }
    var roots = sectionRoots();
    for (var i = 0; i < roots.length; i++) {
      visit(roots[i], 0);
    }
    return entries;
  }

  function untagHifi() {
    var removed = 0;
    var tagged = document.querySelectorAll('[data-pf-hifi]');
    for (var i = 0; i < tagged.length; i++) {
      tagged[i].removeAttribute('data-pf-hifi');
      removed++;
    }
    /* Shadow-tagged elements (N1) are unreachable by document
     * querySelector; walk open shadow roots to remove their tags. */
    function sweep(el) {
      var root = null;
      try { root = el.shadowRoot || null; } catch (e) { root = null; }
      if (root && root.children) {
        for (var j = 0; j < root.children.length; j++) {
          var child = root.children[j];
          if (child.getAttribute &&
              child.getAttribute('data-pf-hifi') !== null) {
            child.removeAttribute('data-pf-hifi');
            removed++;
          }
          sweep(child);
        }
      }
      var kids = el.children || [];
      for (var k = 0; k < kids.length; k++) sweep(kids[k]);
    }
    if (document.body) sweep(document.body);
    return { removed: removed };
  }

  /* ------------------------------------------------------------------ */
  /* Group J: open-state capture (manual user-opened + auto-menu)       */
  /*                                                                     */
  /* Manual flow: the user opens states BY HAND and this code only      */
  /* reads them. Auto-menu (below) is the sole exception: it clicks     */
  /* only the identified menu toggle. No keys, no form submission.      */
  /* state the user left open: geometry, structure, labels, positioning.*/
  /* Form field values are never read; labels/placeholders only.        */
  /* ------------------------------------------------------------------ */

  function openStateContains(ancestor, node) {
    if (ancestor.contains) return ancestor.contains(node);
    var current = node;
    while (current) {
      if (current === ancestor) return true;
      current = current.parentNode || current.parentElement;
    }
    return false;
  }

  function openStateClassText(el) {
    var cls = '';
    try {
      cls = typeof el.className === 'string' ? el.className
        : (el.getAttribute && el.getAttribute('class')) || '';
    } catch (e) { cls = ''; }
    return String(cls).toLowerCase();
  }

  function openStateKindOf(el, trigger) {
    var cls = openStateClassText(el);
    var role = (el.getAttribute && el.getAttribute('role')) || '';
    var tag = el.tagName.toLowerCase();
    if (tag === 'dialog' || role === 'dialog' ||
        role === 'alertdialog' ||
        (el.getAttribute && el.getAttribute('aria-modal') === 'true') ||
        /(^|[-_\s])(modal|popup|lightbox)([-_\s]|$)/.test(cls)) {
      return 'modal';
    }
    if (/(mega[-_]?menu|megamenu)/.test(cls)) return 'mega-menu';
    if (/(mobile[-_]?nav|offcanvas|off-canvas|drawer|sidenav|side[-_]?nav|hamburger[-_]?menu)/.test(cls)) {
      return /(drawer|offcanvas|off-canvas)/.test(cls) &&
          !/nav|menu/.test(cls) ? 'drawer' : 'mobile-nav';
    }
    if (role === 'tabpanel' ||
        /(tab[-_]?panel|tabpanel|tab[-_]?content)/.test(cls)) {
      return 'tabs';
    }
    if (tag === 'details' ||
        /(accordion|collapse|expandable)/.test(cls)) {
      return 'accordion';
    }
    if (role === 'menu' || role === 'listbox' ||
        /(dropdown|submenu|sub-menu|menu[-_]?panel|nav[-_]?panel)/.test(cls)) {
      return 'dropdown';
    }
    if (trigger) {
      var tcls = openStateClassText(trigger);
      if (/(mega)/.test(tcls)) return 'mega-menu';
      if (/(tab)/.test(tcls) ||
          (trigger.getAttribute &&
            trigger.getAttribute('role') === 'tab')) return 'tabs';
      if (/(accordion|collapse)/.test(tcls)) return 'accordion';
      if (/(mobile|hamburger|burger|menu[-_]?toggle|nav[-_]?toggle)/.test(tcls)) {
        return 'mobile-nav';
      }
      if (/(modal|popup)/.test(tcls)) return 'modal';
    }
    return 'unknown-open-state';
  }

  function openStateCandidates() {
    var found = [];
    var seen = [];
    function add(el, trigger, basis) {
      if (!el || seen.indexOf(el) !== -1) return;
      if (isPixelForgeUI(el)) return;
      var cs;
      try { cs = window.getComputedStyle(el); } catch (e) { return; }
      if (!isVisible(el, cs)) return;
      seen.push(el);
      found.push({ el: el, trigger: trigger || null, basis: basis });
    }
    function qsa(selector) {
      try {
        return Array.prototype.slice.call(
          document.querySelectorAll(selector));
      } catch (e) { return []; }
    }
    /* Explicitly open semantics first. */
    qsa('details[open]').forEach(function (el) {
      add(el, null, 'details[open] attribute present');
    });
    qsa('dialog[open], [role="dialog"], [role="alertdialog"], ' +
      '[aria-modal="true"]').forEach(function (el) {
        add(el, null, 'dialog/modal semantics and visible');
      });
    /* aria-expanded triggers and their controlled panels. */
    qsa('[aria-expanded="true"]').forEach(function (trigger) {
      var controls = trigger.getAttribute('aria-controls');
      var panel = null;
      if (controls) {
        try { panel = document.getElementById(controls); }
        catch (e) { panel = null; }
      }
      if (!panel) {
        var parent = trigger.parentElement || trigger.parentNode;
        if (parent) {
          var siblings = parent.querySelectorAll(
            '[role="menu"], [role="listbox"], ul, div');
          for (var i = 0; i < siblings.length; i++) {
            var sib = siblings[i];
            if (sib !== trigger && !openStateContains(trigger, sib)) {
              var scs = window.getComputedStyle(sib);
              if (isVisible(sib, scs)) { panel = sib; break; }
            }
          }
        }
      }
      if (panel) {
        add(panel, trigger,
          'trigger aria-expanded="true" and panel visible');
      }
    });
    /* Selected tab panels. */
    qsa('[role="tabpanel"]').forEach(function (el) {
      var labelledBy = el.getAttribute('aria-labelledby');
      var trigger = labelledBy
        ? document.getElementById(labelledBy) : null;
      var selected = trigger &&
        trigger.getAttribute('aria-selected') === 'true';
      add(el, trigger, selected
        ? 'tabpanel visible with selected tab'
        : 'tabpanel visible');
    });
    /* Class/role-signalled visible panels. A closed menu is
     * display:none or zero-size and isVisible rejects it, so a
     * closed state is never reported open. */
    qsa('[role="menu"], [role="listbox"], ' +
      '[class*="dropdown"], [class*="mega-menu"], ' +
      '[class*="megamenu"], [class*="submenu"], ' +
      '[class*="sub-menu"], [class*="mobile-nav"], ' +
      '[class*="offcanvas"], [class*="off-canvas"], ' +
      '[class*="drawer"], [class*="accordion"], ' +
      '[class*="modal"], [class*="popup"]').forEach(function (el) {
        var cls = openStateClassText(el);
        /* Trigger buttons carry dropdown/modal classes too; a
         * panel must contain links/items or be sizeable. */
        var tag = el.tagName.toLowerCase();
        if (tag === 'button' || tag === 'a' || tag === 'input') {
          return;
        }
        var hasItems = el.querySelector &&
          el.querySelector('a, li, button');
        var rect = el.getBoundingClientRect();
        if (!hasItems && rect.height < 40) return;
        if (/(toggle|button|trigger|icon)/.test(cls) &&
            !/(menu|panel|content|body|list)/.test(cls)) return;
        add(el, null, 'visible panel with menu/state class or role');
      });
    /* Drop ancestors that merely wrap a more specific panel. */
    return found.filter(function (candidate, index) {
      return !found.some(function (other, otherIndex) {
        return otherIndex !== index &&
          openStateContains(candidate.el, other.el) &&
          candidate.el !== other.el &&
          (other.basis.indexOf('aria-expanded') !== -1 ||
            other.el.tagName.toLowerCase() === 'details' ||
            openStateKindOf(other.el, other.trigger) !==
              'unknown-open-state');
      });
    }).slice(0, 12);
  }

  function openStateSignature(candidates) {
    return candidates.map(function (candidate) {
      var rect = candidate.el.getBoundingClientRect();
      return [
        selectorPath(candidate.el),
        candidate.trigger
          ? candidate.trigger.getAttribute('aria-expanded') : '',
        Math.round(rect.left), Math.round(rect.top),
        Math.round(rect.width), Math.round(rect.height)
      ].join('|');
    }).join(';;');
  }

  function openStateStructure(el) {
    var links = [];
    var headings = [];
    var images = [];
    var groups = [];
    var iconCount = 0;
    var formFieldCount = 0;
    function label(node) {
      var text = ownText(node);
      if (!text && node.getAttribute) {
        text = node.getAttribute('aria-label') || '';
      }
      return cleanText(text).slice(0, 120);
    }
    var descendants = el.querySelectorAll
      ? el.querySelectorAll('*') : [];
    for (var i = 0; i < descendants.length && i < 600; i++) {
      var node = descendants[i];
      var tag = node.tagName.toLowerCase();
      if (tag === 'a' && links.length < 60) {
        var cs = window.getComputedStyle(node);
        if (isVisible(node, cs)) {
          links.push({
            label: label(node),
            selector_evidence: selectorPath(node)
          });
        }
      } else if (/^h[1-6]$/.test(tag) && headings.length < 30) {
        headings.push({ level: tag, label: label(node) });
      } else if (tag === 'img') {
        if (images.length < 12) {
          var src = node.getAttribute('src') || '';
          images.push({
            alt: cleanText(node.getAttribute('alt') || '')
              .slice(0, 120),
            src: src ? sanitizeRecordedUrl(src) : null,
            bbox: bboxOf(node)
          });
        }
      } else if (tag === 'svg' || tag === 'i') {
        iconCount++;
      } else if (tag === 'input' || tag === 'textarea' ||
          tag === 'select') {
        /* Structure only: type/placeholder/label, never value. */
        formFieldCount++;
      }
    }
    /* Column groups: direct children with links/headings. */
    var children = el.children || [];
    var columnXs = [];
    for (var c = 0; c < children.length && c < 24; c++) {
      var child = children[c];
      var childCs = window.getComputedStyle(child);
      if (!isVisible(child, childCs)) continue;
      var rect = child.getBoundingClientRect();
      columnXs.push(Math.round(rect.left));
      var childLinks = child.querySelectorAll
        ? child.querySelectorAll('a').length : 0;
      var childHeadings = child.querySelectorAll
        ? child.querySelectorAll('h1,h2,h3,h4,h5,h6') : [];
      var headingLabel = childHeadings.length
        ? label(childHeadings[0]) : null;
      if (childLinks || headingLabel) {
        groups.push({
          heading: headingLabel,
          link_count: childLinks,
          bbox: bboxOf(child),
          selector_evidence: selectorPath(child)
        });
      }
    }
    var uniqueXs = columnXs.filter(function (x, idx) {
      return columnXs.indexOf(x) === idx;
    });
    return {
      direct_child_count: children.length,
      column_count: uniqueXs.length,
      groups: groups.slice(0, 16),
      link_count: links.length,
      links: links,
      headings: headings,
      image_count: images.length,
      images: images,
      icon_count: iconCount,
      form_field_count: formFieldCount,
      featured_content_present: images.length > 0 &&
        headings.length > 0,
      note: 'Labels, headings, geometry and counts only; form ' +
        'field values are never read.'
    };
  }

  function openStateRecord(candidate, viewport) {
    var el = candidate.el;
    var cs = window.getComputedStyle(el);
    var bbox = bboxOf(el);
    var kind = openStateKindOf(el, candidate.trigger);
    var header = null;
    try {
      header = document.querySelector('header, [role="banner"]');
    } catch (e) { header = null; }
    var headerBbox = header ? bboxOf(header) : null;
    var position = cs.position;
    var overlay = position === 'fixed' || position === 'absolute';
    var closeControl = null;
    if (el.querySelector) {
      var closeEl = null;
      try {
        closeEl = el.querySelector(
          '[aria-label*="close" i], [class*="close"], ' +
          '[class*="dismiss"]');
      } catch (e) { closeEl = null; }
      if (closeEl) {
        closeControl = {
          present: true,
          selector_evidence: selectorPath(closeEl),
          label: cleanText(ownText(closeEl) ||
            closeEl.getAttribute('aria-label') || '').slice(0, 80)
        };
      }
    }
    var expandedSubmenus = 0;
    var collapsedSubmenus = 0;
    if (el.querySelectorAll) {
      expandedSubmenus = el.querySelectorAll(
        '[aria-expanded="true"]').length;
      collapsedSubmenus = el.querySelectorAll(
        '[aria-expanded="false"]').length;
    }
    var activeInside = false;
    var activeSelector = null;
    try {
      if (document.activeElement &&
          openStateContains(el, document.activeElement) &&
          document.activeElement !== document.body) {
        activeInside = true;
        activeSelector = selectorPath(document.activeElement);
      }
    } catch (e) { /* focus evidence stays Not Detected */ }
    return {
      kind: kind,
      status: 'captured',
      evidence: 'Measured',
      confidence_level: 'Medium',
      basis: candidate.basis,
      selector_evidence: selectorPath(el),
      trigger: candidate.trigger ? {
        selector_evidence: selectorPath(candidate.trigger),
        aria_expanded: candidate.trigger
          .getAttribute('aria-expanded'),
        aria_controls: candidate.trigger
          .getAttribute('aria-controls'),
        label: cleanText(ownText(candidate.trigger) ||
          candidate.trigger.getAttribute('aria-label') || '')
          .slice(0, 120),
        bbox: bboxOf(candidate.trigger)
      } : null,
      bbox: bbox,
      position: position,
      z_index: cs.zIndex,
      display: cs.display,
      flex_direction: cs.flexDirection,
      flex_wrap: cs.flexWrap,
      grid_template_columns: cs.gridTemplateColumns,
      overflow_x: cs.overflowX,
      overflow_y: cs.overflowY,
      background_color: cs.backgroundColor,
      relative_to_header: headerBbox ? {
        header_bbox: headerBbox,
        top_offset_from_header_bottom:
          round(bbox.y - (headerBbox.y + headerBbox.height)),
        overlaps_header: bbox.y < headerBbox.y + headerBbox.height &&
          bbox.y + bbox.height > headerBbox.y,
        evidence: 'Measured'
      } : {
        header_bbox: null, evidence: 'Not Detected',
        reason: 'No header/banner element found to relate the ' +
          'open state to.'
      },
      presentation: {
        mode: overlay ? 'overlay' : 'pushes-content',
        evidence: 'Inferred',
        confidence_level: 'Low',
        basis: overlay
          ? 'Computed position is ' + position +
            ', so the panel overlays page content.'
          : 'Computed position is ' + position +
            ' (in flow), so the panel pushes page content.'
      },
      structure: openStateStructure(el),
      submenu_state: {
        expanded_count: expandedSubmenus,
        collapsed_count: collapsedSubmenus,
        note: 'Expansion state exactly as the user left it; ' +
          'PixelForge expanded nothing.'
      },
      close_control: closeControl || {
        present: false, evidence: 'Measured',
        note: 'No close/dismiss control detected inside the ' +
          'open panel.'
      },
      keyboard: {
        esc_handling: 'Not Detected',
        focus_order: 'Not Detected',
        focus_inside_panel_observed: activeInside,
        active_element_selector: activeSelector,
        evidence: activeInside ? 'Measured' : 'Not Detected',
        reason: 'PixelForge never presses keys or moves focus ' +
          '(owner decision D3), so Esc handling and focus order ' +
          'are Not Detected unless focus was already observed ' +
          'inside the panel.'
      },
      viewport_width: viewport.width,
      state: 'user-opened'
    };
  }

  function openStateProbe() {
    var candidates = openStateCandidates();
    return {
      signature: openStateSignature(candidates),
      candidate_count: candidates.length,
      kinds: candidates.map(function (c) {
        return openStateKindOf(c.el, c.trigger);
      }),
      viewport: {
        width: window.innerWidth || null,
        height: window.innerHeight || null
      },
      scroll: { x: window.scrollX || 0, y: window.scrollY || 0 },
      evidence: 'Measured',
      note: 'Read-only probe; nothing was clicked or dispatched.'
    };
  }

  function captureOpenStatePage(opts) {
    opts = opts || {};
    var viewport = {
      width: window.innerWidth || null,
      height: window.innerHeight || null
    };
    var before = openStateCandidates();
    var signatureBefore = openStateSignature(before);
    var states = before.map(function (candidate) {
      return openStateRecord(candidate, viewport);
    });
    var after = openStateCandidates();
    var signatureAfter = openStateSignature(after);
    return {
      status: states.length ? 'captured' : 'no-open-state-detected',
      evidence: states.length ? 'Measured' : 'Not Detected',
      confidence_level: states.length ? 'Medium' : 'Not Detected',
      reason: states.length ? null
        : 'No open dropdown/menu/accordion/tab/modal/drawer ' +
          'state was detected on the page. Open the state by ' +
          'hand, then capture again; this manual capture itself ' +
          'never clicks.',
      user_opened: true,
      opened_by: 'user-by-hand',
      extension_clicked: false,
      synthetic_events_dispatched: false,
      state_name: opts.state_name || null,
      viewport: viewport,
      scroll: { x: window.scrollX || 0, y: window.scrollY || 0 },
      signature_before: signatureBefore,
      signature_after: signatureAfter,
      changed_mid_capture: signatureBefore !== signatureAfter,
      states: states,
      privacy: {
        form_values_read: false,
        note: 'Labels, headings, geometry and structure only; ' +
          'no form values, passwords, cookies or tokens read.'
      }
    };
  }


  /* ------------------------------------------------------------------ */
  /* Auto-menu (owner order 2026-12-10, D3 reversed for menu toggles    */
  /* only): page-side candidate collection and the single permitted     */
  /* click. Scoring/selection lives in extension/auto-menu.js; this     */
  /* code only describes candidates, clicks the ONE candidate index     */
  /* the orchestrator selected after re-validating refusals here,       */
  /* reads state, and removes its marker attributes. Links, submit/     */
  /* form controls, consent/login/purchase patterns are refused here     */
  /* too (defense in depth). Form values are never read; an href is     */
  /* recorded as a kind only, never in full.                            */
  /* ------------------------------------------------------------------ */

  var MENU_TOGGLE_REFUSAL = /(cookie|consent|accept all|log ?in|sign ?in|sign ?up|checkout|buy now|add to cart|purchase|subscribe|search|submit)/;

  function menuToggleAncestor(el, predicate) {
    var node = el;
    while (node && node.tagName) {
      if (predicate(node)) return node;
      node = node.parentNode;
    }
    return null;
  }
  function menuToggleInHeader(el) {
    return !!menuToggleAncestor(el, function (node) {
      return node.tagName === 'HEADER' ||
        (node.getAttribute &&
          node.getAttribute('role') === 'banner');
    });
  }
  function menuToggleInNav(el) {
    return !!menuToggleAncestor(el, function (node) {
      return node.tagName === 'NAV' ||
        (node.getAttribute &&
          node.getAttribute('role') === 'navigation');
    });
  }
  function menuToggleInForm(el) {
    return !!menuToggleAncestor(el, function (node) {
      return node.tagName === 'FORM';
    });
  }
  function menuToggleHrefKind(el) {
    if (!el.getAttribute) return 'none';
    var href = el.getAttribute('href');
    if (href === null || href === '') return 'none';
    if (href === '#') return 'hash-only';
    if (href.charAt(0) === '#') return 'fragment';
    if (/^(javascript|data|blob|file):/i.test(href)) return 'unsafe-scheme';
    if (/^(mailto|tel|sms):/i.test(href)) return 'contact';
    if (/^https?:\/\//i.test(href) || href.indexOf('//') === 0) {
      return 'absolute';
    }
    return 'path';
  }
  function menuTogglePanel(el) {
    var controls = el.getAttribute &&
      el.getAttribute('aria-controls');
    if (!controls) return null;
    try { return document.getElementById(controls); }
    catch (e) { return null; }
  }
  function menuTogglePanelVisible(el) {
    var panel = menuTogglePanel(el);
    if (!panel) return null;
    try { return isVisible(panel, window.getComputedStyle(panel)); }
    catch (e) { return null; }
  }
  function menuToggleUrl() {
    var href = '';
    try { href = String(window.location.href || ''); }
    catch (e) { href = ''; }
    var noHash = href.split('#')[0];
    return {
      url: sanitizeRecordedUrl(noHash),
      hash_present: href.indexOf('#') !== -1
    };
  }
  function menuToggleDescriptor(el, index) {
    var cs = null;
    try { cs = window.getComputedStyle(el); } catch (e) { cs = null; }
    var panel = menuTogglePanel(el);
    var expanded = el.getAttribute &&
      el.getAttribute('aria-expanded');
    return {
      candidate_index: index,
      selector_evidence: selectorPath(el),
      tag: el.tagName.toLowerCase(),
      type: (el.getAttribute && el.getAttribute('type')) || null,
      role: (el.getAttribute && el.getAttribute('role')) || null,
      classes: openStateClassText(el).split(/\s+/)
        .filter(Boolean).slice(0, 12),
      id_attr: el.getAttribute && el.getAttribute('id') &&
          !suspiciousAttrValue(el.getAttribute('id'))
        ? el.getAttribute('id') : null,
      aria_expanded: expanded === 'true' ? true
        : (expanded === 'false' ? false : null),
      aria_controls: (el.getAttribute &&
        el.getAttribute('aria-controls')) || null,
      aria_haspopup: (el.getAttribute &&
        el.getAttribute('aria-haspopup')) || null,
      aria_label: cleanText((el.getAttribute &&
        el.getAttribute('aria-label')) || '').slice(0, 120) || null,
      text: cleanText(ownText(el)).slice(0, 120) || null,
      title: cleanText((el.getAttribute &&
        el.getAttribute('title')) || '').slice(0, 120) || null,
      href_kind: menuToggleHrefKind(el),
      in_form: menuToggleInForm(el),
      in_header: menuToggleInHeader(el),
      in_nav: menuToggleInNav(el),
      visible: cs ? isVisible(el, cs) : false,
      disabled: !!(el.disabled ||
        (el.getAttribute &&
          el.getAttribute('disabled') !== null)),
      bbox: bboxOf(el),
      panel_exists: !!panel,
      panel_visible: panel ? menuTogglePanelVisible(el) : null,
      panel_selector_evidence: panel ? selectorPath(panel) : null
    };
  }
  function menuToggleCandidates() {
    var found = [];
    var seen = [];
    var nodes = [];
    try {
      nodes = Array.prototype.slice.call(document.querySelectorAll(
        'button, a, input, [role="button"], [aria-expanded]'));
    } catch (e) { nodes = []; }
    nodes.forEach(function (el) {
      if (seen.indexOf(el) !== -1 || isPixelForgeUI(el)) return;
      var cls = openStateClassText(el);
      var keep = menuToggleInHeader(el) || menuToggleInNav(el) ||
        (el.getAttribute &&
          el.getAttribute('aria-expanded') !== null) ||
        /(menu[-_]?toggle|nav[-_]?toggle|hamburger|burger|navbar[-_]?toggler)/.test(cls);
      if (!keep) return;
      seen.push(el);
      found.push(el);
    });
    found = found.slice(0, 40);
    var candidates = found.map(function (el, index) {
      try {
        el.setAttribute('data-pixelforge-toggle-candidate',
          String(index));
      } catch (e) { /* click lookup then fails honestly */ }
      return menuToggleDescriptor(el, index);
    });
    var url = menuToggleUrl();
    return {
      candidates: candidates,
      candidate_count: candidates.length,
      viewport: {
        width: window.innerWidth || null,
        height: window.innerHeight || null
      },
      url: url.url,
      evidence: 'Measured',
      note: 'Candidate descriptors only (labels, classes, ARIA, ' +
        'geometry, href kind); no form values, passwords, ' +
        'cookies or tokens read, and nothing was clicked yet.'
    };
  }
  function menuToggleFind(index) {
    try {
      return document.querySelector(
        '[data-pixelforge-toggle-candidate="' + index + '"]');
    } catch (e) { return null; }
  }
  function menuToggleStateOf(el) {
    var expanded = el && el.getAttribute &&
      el.getAttribute('aria-expanded');
    return {
      aria_expanded: expanded === 'true' ? true
        : (expanded === 'false' ? false : null),
      panel_visible: el ? menuTogglePanelVisible(el) : null,
      url: menuToggleUrl().url
    };
  }
  function menuToggleClick(opts) {
    opts = opts || {};
    var index = opts.candidate_index;
    var el = menuToggleFind(index);
    if (!el) {
      return {
        clicked: false, candidate_index: index,
        reason: 'Selected toggle candidate ' + index +
          ' was not found in the page; nothing was clicked.'
      };
    }
    var descriptor = menuToggleDescriptor(el, index);
    var tag = descriptor.tag;
    var label = ((descriptor.aria_label || '') + ' ' +
      (descriptor.text || '') + ' ' +
      descriptor.classes.join(' ')).toLowerCase();
    var refusal = null;
    if (tag === 'a' || tag === 'input' || tag === 'select' ||
        tag === 'textarea' || tag === 'label') {
      refusal = tag + ' elements are never auto-clicked';
    } else if (descriptor.type === 'submit' ||
        descriptor.type === 'reset' ||
        descriptor.type === 'image') {
      refusal = 'submit/reset controls are never auto-clicked';
    } else if (descriptor.in_form) {
      refusal = 'controls inside a form are never auto-clicked';
    } else if (!descriptor.visible || descriptor.disabled) {
      refusal = 'toggle is not visible or is disabled';
    } else if (MENU_TOGGLE_REFUSAL.test(label)) {
      refusal = 'label/class matches a never-click pattern';
    } else if (typeof el.click !== 'function') {
      refusal = 'toggle has no click method';
    }
    var before = menuToggleStateOf(el);
    if (refusal) {
      return {
        clicked: false, candidate_index: index,
        selector_evidence: descriptor.selector_evidence,
        refusal_reason: refusal, before: before,
        reason: 'Page-side refusal: ' + refusal +
          '; nothing was clicked.'
      };
    }
    if (opts.expect === 'open' && before.aria_expanded === true) {
      return {
        clicked: false, candidate_index: index,
        selector_evidence: descriptor.selector_evidence,
        already_open: true, before: before,
        reason: 'Toggle already reports aria-expanded="true"; ' +
          'it was not clicked again to open.'
      };
    }
    if (opts.expect === 'close' &&
        before.aria_expanded === false &&
        before.panel_visible === false) {
      return {
        clicked: false, candidate_index: index,
        selector_evidence: descriptor.selector_evidence,
        already_closed: true, before: before,
        reason: 'Toggle already reports closed; no close ' +
          'click was needed.'
      };
    }
    el.click();
    var after = menuToggleStateOf(el);
    return {
      clicked: true,
      candidate_index: index,
      selector_evidence: descriptor.selector_evidence,
      expect: opts.expect || null,
      before: before,
      after: after,
      navigated: before.url !== after.url,
      evidence: 'Measured',
      note: 'Only the selected menu toggle was clicked.'
    };
  }
  function menuToggleState(opts) {
    opts = opts || {};
    var el = menuToggleFind(opts.candidate_index);
    var probe = openStateProbe();
    if (!el) {
      return {
        found: false, candidate_index: opts.candidate_index,
        url: menuToggleUrl().url,
        open_state_signature: probe.signature,
        open_state_kinds: probe.kinds,
        reason: 'Toggle candidate not found (the page may ' +
          'have navigated or re-rendered).'
      };
    }
    var state = menuToggleStateOf(el);
    return {
      found: true,
      candidate_index: opts.candidate_index,
      selector_evidence: selectorPath(el),
      aria_expanded: state.aria_expanded,
      panel_visible: state.panel_visible,
      url: state.url,
      open_state_signature: probe.signature,
      open_state_kinds: probe.kinds,
      evidence: 'Measured'
    };
  }
  function menuToggleCleanup() {
    var removed = 0;
    try {
      Array.prototype.slice.call(document.querySelectorAll(
        '[data-pixelforge-toggle-candidate]'))
        .forEach(function (el) {
          el.removeAttribute('data-pixelforge-toggle-candidate');
          removed++;
        });
    } catch (e) { /* best effort; markers are inert */ }
    return { removed: removed };
  }

  /* ------------------------------------------------------------------ */
  /* Public API                                                          */
  /* ------------------------------------------------------------------ */
  if (typeof window !== 'undefined') {
    window.__pixelForgeCapture = {
      run: async function (mode, opts) {
        if (mode === 'scan') return scanPage();
        if (mode === 'capture') return capturePage(opts);
        if (mode === 'header') return captureLandmark('header', opts);
        if (mode === 'footer') return captureLandmark('footer', opts);
        if (mode === 'detect-header') return detectLandmark('header');
        if (mode === 'detect-footer') return detectLandmark('footer');
        if (mode === 'controls') return captureControls(opts);
        if (mode === 'cancel') return cancelActiveCapture();
        if (mode === 'measure') return measureSections(opts);
        if (mode === 'responsive-scroll-snapshot') {
          return responsiveScrollSnapshot();
        }
        if (mode === 'responsive-prepare') return responsivePrepare();
        if (mode === 'responsive-restore') {
          return responsiveRestore(opts);
        }
        if (mode === 'responsive-settle') {
          return responsiveSettleProbe(opts);
        }
        if (mode === 'responsive-authored-media') {
          return extractAuthoredMedia(opts);
        }
        if (mode === 'open-state-probe') return openStateProbe();
        if (mode === 'open-state') return captureOpenStatePage(opts);
        if (mode === 'menu-toggle-candidates') {
          return menuToggleCandidates();
        }
        if (mode === 'menu-toggle-click') {
          return menuToggleClick(opts);
        }
        if (mode === 'menu-toggle-state') {
          return menuToggleState(opts);
        }
        if (mode === 'menu-toggle-cleanup') {
          return menuToggleCleanup();
        }
        if (mode === 'pick') return armPicker(opts);
        if (mode === 'pick-header') {
          return armPicker(Object.assign({}, opts, { target: 'header' }));
        }
        if (mode === 'pick-footer') {
          return armPicker(Object.assign({}, opts, { target: 'footer' }));
        }
        if (mode === 'screenshot-normalize') return screenshotNormalize(opts);
        if (mode === 'screenshot-scroll') return screenshotScroll(opts);
        if (mode === 'screenshot-state') return screenshotState();
        if (mode === 'screenshot-hide-ui') return screenshotHideUi();
        if (mode === 'screenshot-restore-ui') return screenshotRestoreUi();
        if (mode === 'hifi-tag') return tagHifi();
        if (mode === 'hifi-untag') return untagHifi();
        throw new Error('Unknown PixelForge capture mode: ' + mode);
      },
      armPicker: armPicker,
      cancel: cancelActiveCapture,
      cancelPicker: function () { return pickerCancelFn ? pickerCancelFn('Section capture cancelled.') : { cancelled: false }; }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Node test export (Phase 1, A3)                                      */
  /*                                                                     */
  /* Inert in page context: a real page has no Node `process.versions`  */
  /* and no CommonJS `module.exports`, so nothing here runs and no new  */
  /* page global is created beyond window.__pixelForgeCapture above.    */
  /* Under Node (direct require, or vm loading with a module object     */
  /* supplied by the test harness) the pure helpers are exposed so      */
  /* tests/capture can exercise them without a browser.                 */
  /* ------------------------------------------------------------------ */
  if (typeof module !== 'undefined' && module && module.exports &&
      typeof process !== 'undefined' && process.versions && process.versions.node) {
    module.exports = {
      MAX_ELEMENTS: MAX_ELEMENTS,
      MAX_DEPTH: MAX_DEPTH,
      MAX_TEXT: MAX_TEXT,
      STYLE_PROPS: STYLE_PROPS,
      SKIP_TAGS: SKIP_TAGS,
      round: round,
      cleanText: cleanText,
      ownText: ownText,
      stylesOf: stylesOf,
      roleGuess: roleGuess,
      mappingFor: mappingFor,
      captureForm: captureForm,
      siblingGroups: siblingGroups,
      classify: classify,
      classifySection: classifySection,
      buildTokens: buildTokens,
      measureElement: measureElement,
      measureSections: measureSections,
      responsiveConditions: responsiveConditions,
      responsiveScrollSnapshot: responsiveScrollSnapshot,
      responsiveNotRunRecord: responsiveNotRunRecord,
      measureKeyComponents: measureKeyComponents,
      responsivePageGeometry: responsivePageGeometry,
      extractAuthoredMedia: extractAuthoredMedia,
      fingerprintOfElement: fingerprintOfElement,
      newState: newState,
      assembleBlueprint: assembleBlueprint,
      SCHEMA_VERSION: SCHEMA_VERSION,
      EXTENSION_VERSION: EXTENSION_VERSION,
      EVIDENCE_LABELS: EVIDENCE_LABELS,
      CONFIDENCE_LEVELS: CONFIDENCE_LEVELS,
      evidenceLabel: evidenceLabel,
      confidenceLevel: confidenceLevel,
      acceptsSchemaVersion: acceptsSchemaVersion,
      recordNotDetected: recordNotDetected,
      captureEnvironment: captureEnvironment,
      summarizeConfidence: summarizeConfidence,
      buildLimitations: buildLimitations,
      DATA_CATEGORIES: DATA_CATEGORIES,
      NEVER_COLLECTED: NEVER_COLLECTED,
      DATA_ATTR_ALLOWLIST: DATA_ATTR_ALLOWLIST,
      captureControls: captureControls,
      isPixelForgeUI: isPixelForgeUI,
      selectorPath: selectorPath,
      attributesOf: attributesOf,
      accessibleNameOf: accessibleNameOf,
      parseSrcset: parseSrcset,
      MAX_ASSETS: MAX_ASSETS,
      addAssetRef: addAssetRef,
      resolveAssetRefs: resolveAssetRefs,
      discoverHeadAssets: discoverHeadAssets,
      fontAssetEntries: fontAssetEntries,
      scanHiddenAssets: scanHiddenAssets,
      assetDiscoveryRecord: assetDiscoveryRecord,
      trackedUrlDetailed: trackedUrlDetailed,
      splitCssList: splitCssList,
      backgroundOf: backgroundOf,
      inlineStyleOf: inlineStyleOf,
      boxModelOf: boxModelOf,
      parsePx: parsePx,
      suspiciousDeclValue: suspiciousDeclValue,
      layoutOf: layoutOf,
      parseGradient: parseGradient,
      classifyPseudo: classifyPseudo,
      pseudoOf: pseudoOf,
      sectionNameFor: sectionNameFor,
      sectionRootEntries: function () {
        return sectionRootEntries().map(function (entry) {
          return {
            tag: entry.el.tagName.toLowerCase(),
            index: entry.index,
            boundary: entry.boundary,
            selector_evidence: selectorPath(entry.el),
            els: (entry.els || [entry.el]).map(function (el) {
              return selectorPath(el);
            }),
            merged: entry.merged || []
          };
        });
      },
      analyzeBackground: analyzeBackground,
      detailOf: detailOf,
      buildDesignTokens: buildDesignTokens,
      fontInventory: fontInventory,
      fontSourceClassification: fontSourceClassification,
      repeatedPatternOf: repeatedPatternOf,
      enrichGeometry: enrichGeometry,
      hiddenLikelyRole: hiddenLikelyRole,
      pickerCandidateLabel: pickerCandidateLabel,
      expandCandidate: expandCandidate,
      ownTextRaw: ownTextRaw,
      autoScroll: autoScroll,
      detectLandmark: detectLandmark,
      landmarkCandidates: function (kind) {
        var detection = landmarkCandidates(kind);
        return landmarkDetectionRecord(kind, detection);
      },
      headerStructureOf: headerStructureOf,
      footerStructureOf: footerStructureOf,
      overlaysOf: overlaysOf,
      interactionsOf: interactionsOf,
      iframeOriginClass: iframeOriginClass,
      landmarkCandidate: function (kind) {
        var found = landmarkCandidate(kind);
        return found ? {
          tag: found.el.tagName.toLowerCase(),
          score: found.score, confidence: found.confidence,
          rootIndex: found.rootIndex
        } : null;
      },
      emitProgress: emitProgress,
      cancelActiveCapture: cancelActiveCapture,
      sanitizeRecordedUrl: sanitizeRecordedUrl,
      sanitizeRecordedUrlDetailed: sanitizeRecordedUrlDetailed,
      sanitizeCssUrls: sanitizeCssUrls,
      isTokenParamName: isTokenParamName,
      privacyRecord: privacyRecord,
      resetPrivacyCounters: resetPrivacyCounters,
      screenshotNormalize: screenshotNormalize,
      screenshotState: screenshotState,
      screenshotScroll: screenshotScroll,
      openStateProbe: openStateProbe,
      captureOpenStatePage: captureOpenStatePage,
      screenshotHideUi: screenshotHideUi,
      screenshotRestoreUi: screenshotRestoreUi,
      buildCaptureQa: buildCaptureQa,
      applyCaptureQa: applyCaptureQa
    };
  }
})();

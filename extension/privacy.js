/*
 * PixelForge privacy URL policy (Phase 1 Group Q3, owner decision D5).
 *
 * Recorded URLs keep their design evidence (scheme, host, path and
 * ordinary query parameters such as utm_*, family, width) but
 * token-bearing query/fragment parameters are stripped everywhere a
 * URL is recorded: source URL, link hrefs, asset/media URLs,
 * background and pseudo-element url() values, font sources, form
 * actions and screenshot-compare marks. URL userinfo (user:password@)
 * is always removed. data: URIs keep only their media type, never the
 * payload; blob: URLs keep only the scheme; javascript:/vbscript:
 * URLs are dropped entirely. Visible email/phone text is NOT touched
 * here: D5 keeps it as design content (Q4).
 *
 * This file is loaded by popup.html and imported by the service
 * worker. content/capture.js carries an identical copy of the
 * sanitizer functions because it runs in page context with no shared
 * module; a Node test checks the copies against the same table.
 * Keep the copies in sync.
 */
(function (root) {
  'use strict';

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

  var PixelForgePrivacy = {
    isTokenParamName: isTokenParamName,
    sanitizeRecordedUrl: sanitizeRecordedUrl,
    sanitizeRecordedUrlDetailed: sanitizeRecordedUrlDetailed,
    sanitizeCssUrls: sanitizeCssUrls,
    sanitizeCssUrlsDetailed: sanitizeCssUrlsDetailed,
    sanitizeUrlsInTextDetailed: sanitizeUrlsInTextDetailed,
    POLICY: 'Token-bearing URL query/fragment parameters and URL ' +
      'userinfo are stripped from every recorded URL (owner ' +
      'decision D5); ordinary parameters are kept. Visible ' +
      'email/phone text is kept as design content (D5).'
  };

  if (root) root.PixelForgePrivacy = PixelForgePrivacy;
  if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = PixelForgePrivacy;
  }
})(typeof self !== 'undefined' ? self
  : typeof window !== 'undefined' ? window : null);

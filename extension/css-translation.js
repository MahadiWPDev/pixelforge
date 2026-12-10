/*
 * PixelForge CSS Translation Engine core (Phase 4 Groups D and E).
 *
 * Pure module: declaration parsing, unsafe-rule filtering (v4 9.1
 * step 11), URL labelling, selector construction from the widget
 * flavour base plus a known inner target, render-structure selector
 * validation, CSS syntax validation, and translation-record safety
 * validation for the store and service worker.
 *
 * Safety contract (hard rules, owner decisions D1, D2 and D5):
 * dangerous declarations are dropped and recorded, never silently
 * vanished, and the safe remainder of the block is kept.
 * Unknown-origin url() values are kept only with an explicit
 * unknown-origin label and an asset reference for the Phase 5 Asset
 * Library; token-bearing query parameters are stripped through the
 * existing privacy rules (privacy.js) before emission.
 * !important is stripped unless the pairing record justifies it.
 * Rules that hide page content are dropped on the element itself;
 * hiding a pseudo-element decoration layer is distinguished and
 * kept. Every selector must start from the selector keyword; source
 * selectors, global selectors and resets are rejected.
 *
 * Loaded before mapper.js in popup.html and in the prompt-stack
 * injection lists. In Node it is required directly, and mapper.js
 * falls back to requiring it when the global is absent. Locally
 * verified only (LV); nothing here is Chrome-verified.
 */
(function (root) {
  'use strict';

  var privacy = null;
  if (root && root.PixelForgePrivacy) {
    privacy = root.PixelForgePrivacy;
  } else if (typeof require === 'function' &&
      typeof module !== 'undefined' && module && module.exports) {
    try { privacy = require('./privacy.js'); } catch (e) { privacy = null; }
  }

  /* Standard property allowlist (E3): captured property universe
   * plus standard CSS properties a translated gap may legitimately
   * carry. Anything else is dropped with a reason. Vendor-prefixed
   * forms of a listed property are allowed; custom properties
   * (--name) are allowed because the rule is selector-scoped. */
  var KNOWN_PROPERTIES = {};
  ('align-content align-items align-self animation ' +
   'animation-delay animation-direction animation-duration ' +
   'animation-fill-mode animation-iteration-count animation-name ' +
   'animation-timing-function appearance aspect-ratio ' +
   'backdrop-filter background background-attachment ' +
   'background-blend-mode background-clip background-color ' +
   'background-image background-origin background-position ' +
   'background-position-x background-position-y background-repeat ' +
   'background-size border border-bottom border-bottom-color ' +
   'border-bottom-left-radius border-bottom-right-radius ' +
   'border-bottom-style border-bottom-width border-collapse ' +
   'border-color border-image border-image-outset ' +
   'border-image-repeat border-image-slice border-image-source ' +
   'border-image-width border-left border-left-color ' +
   'border-left-style border-left-width border-radius ' +
   'border-right border-right-color border-right-style ' +
   'border-right-width border-spacing border-style border-top ' +
   'border-top-color border-top-left-radius ' +
   'border-top-right-radius border-top-style border-top-width ' +
   'border-width bottom box-shadow box-sizing caption-side clear ' +
   'clip clip-path color column-count column-gap column-rule ' +
   'column-width columns content cursor direction display filter ' +
   'flex flex-basis flex-direction flex-flow flex-grow flex-shrink ' +
   'flex-wrap float font font-family font-feature-settings ' +
   'font-kerning font-size font-stretch font-style font-variant ' +
   'font-weight gap grid grid-area grid-auto-columns ' +
   'grid-auto-flow grid-auto-rows grid-column grid-column-end ' +
   'grid-column-gap grid-column-start grid-gap grid-row ' +
   'grid-row-end grid-row-gap grid-row-start grid-template ' +
   'grid-template-areas grid-template-columns grid-template-rows ' +
   'height hyphens inset isolation justify-content justify-items ' +
   'justify-self left letter-spacing line-height list-style ' +
   'list-style-image list-style-position list-style-type margin ' +
   'margin-bottom margin-left margin-right margin-top mask ' +
   'mask-clip mask-composite mask-image mask-mode mask-origin ' +
   'mask-position mask-repeat mask-size mask-type max-height ' +
   'max-width min-height min-width mix-blend-mode object-fit ' +
   'object-position opacity order outline outline-color ' +
   'outline-offset outline-style outline-width overflow ' +
   'overflow-wrap overflow-x overflow-y padding padding-bottom ' +
   'padding-left padding-right padding-top perspective ' +
   'perspective-origin place-content place-items place-self ' +
   'pointer-events position quotes resize right rotate row-gap ' +
   'scale scroll-behavior table-layout text-align ' +
   'text-decoration text-decoration-color text-decoration-line ' +
   'text-decoration-style text-decoration-thickness text-indent ' +
   'text-overflow text-shadow text-transform text-underline-offset ' +
   'top touch-action transform transform-origin transform-style ' +
   'transition transition-delay transition-duration ' +
   'transition-property transition-timing-function translate ' +
   'unicode-bidi user-select vertical-align visibility ' +
   'white-space width will-change word-break word-spacing ' +
   'word-wrap writing-mode z-index zoom -webkit-background-clip ' +
   '-webkit-text-fill-color -webkit-text-stroke ' +
   '-webkit-text-stroke-color -webkit-text-stroke-width ' +
   '-webkit-line-clamp -webkit-box-orient').split(' ')
    .forEach(function (p) { KNOWN_PROPERTIES[p] = 1; });

  function str(v) { return v === undefined || v === null ? '' : String(v); }
  function trim(v) { return str(v).replace(/^\s+|\s+$/g, ''); }

  function isKnownProperty(prop) {
    var p = trim(prop).toLowerCase();
    if (/^--[a-z0-9_-]+$/.test(p)) return true;
    if (KNOWN_PROPERTIES[p]) return true;
    var m = p.match(/^-(webkit|moz|ms|o)-(.+)$/);
    return !!(m && KNOWN_PROPERTIES[m[2]]);
  }

  /* Remove CSS comments outside strings. A comment is never emitted;
   * hiding a dangerous construct inside one cannot smuggle it past
   * the scanner because the comment itself is gone. */
  function stripComments(css) {
    var out = '';
    var quote = null;
    var s = str(css);
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (quote) {
        out += ch;
        if (ch === '\\' && i + 1 < s.length) { out += s[++i]; }
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; out += ch; continue; }
      if (ch === '/' && s[i + 1] === '*') {
        var end = s.indexOf('*/', i + 2);
        i = end === -1 ? s.length : end + 1;
        out += ' ';
        continue;
      }
      out += ch;
    }
    return out;
  }

  /* Split on a separator at paren/bracket depth zero, outside
   * strings. Keeps data URIs and functions intact. */
  function splitTopLevel(text, sep) {
    var out = [];
    var depth = 0;
    var quote = null;
    var cur = '';
    var s = str(text);
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (quote) {
        cur += ch;
        if (ch === '\\' && i + 1 < s.length) cur += s[++i];
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
      if (ch === '(' || ch === '[') depth++;
      if (ch === ')' || ch === ']') depth--;
      if (ch === sep && depth === 0) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }

  function parseDeclaration(text) {
    var raw = trim(text);
    if (!raw) return null;
    var depth = 0;
    var quote = null;
    var colon = -1;
    for (var i = 0; i < raw.length; i++) {
      var ch = raw[i];
      if (quote) {
        if (ch === '\\') i++;
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; continue; }
      if (ch === '(' || ch === '[') depth++;
      if (ch === ')' || ch === ']') depth--;
      if (ch === ':' && depth === 0) { colon = i; break; }
    }
    if (colon === -1) {
      return { property: null, value: raw, important: false,
        malformed: 'no colon separating property and value' };
    }
    var property = trim(raw.slice(0, colon)).toLowerCase();
    var value = trim(raw.slice(colon + 1));
    var important = false;
    var m = value.match(/!\s*important\s*$/i);
    if (m) {
      important = true;
      value = trim(value.slice(0, value.length - m[0].length));
    }
    if (!/^(--)?-?[a-z][a-z0-9-]*$/.test(property)) {
      return { property: property || null, value: value,
        important: important,
        malformed: 'property name is not a CSS identifier' };
    }
    if (!value) {
      return { property: property, value: value,
        important: important, malformed: 'empty value' };
    }
    return { property: property, value: value, important: important };
  }

  function parseDeclarations(input) {
    if (!input) return [];
    if (Array.isArray(input)) {
      var out = [];
      input.forEach(function (item) {
        if (typeof item === 'string') {
          splitTopLevel(stripComments(item), ';').forEach(
            function (part) {
              var d = parseDeclaration(part);
              if (d) out.push(d);
            });
        } else if (item && item.property) {
          out.push({ property: trim(item.property).toLowerCase(),
            value: trim(item.value),
            important: !!item.important,
            malformed: item.malformed || undefined });
        }
      });
      return out;
    }
    return splitTopLevel(stripComments(input), ';')
      .map(parseDeclaration).filter(Boolean);
  }

  /*
   * Parse a CSS block into rules. @media wrappers are kept with
   * their query text; every other at-rule is reported separately so
   * the sanitizer can drop it with a reason. Unbalanced braces are
   * parse errors, never silently repaired into a pasteable block.
   */
  function parseCss(css) {
    var rules = [];
    var atRules = [];
    var errors = [];
    function parseInto(text, media) {
      var s = stripComments(text);
      var i = 0;
      while (i < s.length) {
        while (i < s.length && /\s/.test(s[i])) i++;
        if (i >= s.length) break;
        var start = i;
        var depth = 0;
        var quote = null;
        var terminator = null;
        while (i < s.length) {
          var ch = s[i];
          if (quote) {
            if (ch === '\\') i++;
            else if (ch === quote) quote = null;
          } else if (ch === '"' || ch === "'") quote = ch;
          else if (ch === '(' || ch === '[') depth++;
          else if (ch === ')' || ch === ']') depth--;
          else if (depth === 0 && (ch === '{' || ch === ';' ||
              ch === '}')) { terminator = ch; break; }
          i++;
        }
        var prelude = trim(s.slice(start, i));
        if (terminator === ';' || terminator === null) {
          if (prelude) {
            if (prelude.charAt(0) === '@') {
              atRules.push({ name: prelude.split(/[\s(]/)[0]
                .toLowerCase(), prelude: prelude, media: media });
            } else {
              errors.push('stray text outside a rule: "' +
                prelude.slice(0, 60) + '"');
            }
          }
          i++;
          continue;
        }
        if (terminator === '}') {
          errors.push('unbalanced closing brace');
          i++;
          continue;
        }
        /* terminator is an opening brace: find its match. */
        var bodyStart = i + 1;
        var braceDepth = 1;
        i++;
        quote = null;
        while (i < s.length && braceDepth > 0) {
          var c = s[i];
          if (quote) {
            if (c === '\\') i++;
            else if (c === quote) quote = null;
          } else if (c === '"' || c === "'") quote = c;
          else if (c === '{') braceDepth++;
          else if (c === '}') braceDepth--;
          i++;
        }
        if (braceDepth > 0) {
          errors.push('unbalanced opening brace for "' +
            prelude.slice(0, 60) + '"');
          break;
        }
        var body = s.slice(bodyStart, i - 1);
        if (/^@media\b/i.test(prelude)) {
          var query = trim(prelude.replace(/^@media\b/i, ''));
          parseInto(body, media ? media + ' and ' + query : query);
        } else if (prelude.charAt(0) === '@') {
          atRules.push({ name: prelude.split(/[\s(]/)[0]
            .toLowerCase(), prelude: prelude, media: media });
        } else if (!prelude) {
          errors.push('rule with an empty selector');
        } else {
          rules.push({ selector: prelude.replace(/\s+/g, ' '),
            media: media || null,
            declarations: parseDeclarations(body) });
        }
      }
    }
    parseInto(str(css), null);
    return { rules: rules, at_rules: atRules, errors: errors };
  }

  function formatRule(selector, declarations, indent) {
    indent = indent || '';
    return indent + selector + ' {\n' + declarations.map(
      function (d) {
        return indent + '  ' + d.property + ': ' + d.value +
          (d.important ? ' !important' : '') + ';';
      }).join('\n') + '\n' + indent + '}';
  }

  function formatRules(rules) {
    return rules.map(function (rule) {
      if (rule.media) {
        return '@media ' + rule.media + ' {\n' +
          formatRule(rule.selector, rule.declarations, '  ') + '\n}';
      }
      return formatRule(rule.selector, rule.declarations, '');
    }).join('\n');
  }

  /* ---------------------------------------------------------------- */
  /* Selector construction and validation (Group E)                    */
  /* ---------------------------------------------------------------- */

  function flavourBase(flavour) {
    if (flavour === 'widget-container') {
      return 'selector > .elementor-widget-container';
    }
    return 'selector';
  }

  var PSEUDO_SUFFIXES = { before: 1, after: 1 };
  var STATE_SUFFIXES = { hover: 1, focus: 1, active: 1,
    'focus-visible': 1, 'focus-within': 1 };

  /* Grammar for one generated selector: the selector keyword, an
   * optional known inner target (classes and element names joined
   * by combinators), an optional state suffix, an optional pseudo
   * suffix last. No IDs, no universal selector, no selector lists,
   * no attribute selectors, no source classes by construction. */
  function selectorGrammarProblems(selector) {
    var problems = [];
    var s = trim(selector);
    if (!s) return ['empty selector'];
    if (!/^selector(?=$|[\s>+~.:])/.test(s)) {
      problems.push('selector does not start from the selector ' +
        'keyword: "' + s.slice(0, 60) + '"');
      return problems;
    }
    if (s.indexOf(',') !== -1) {
      problems.push('selector lists are not generated');
    }
    if (s.indexOf('#') !== -1) {
      problems.push('ID selectors are brittle and not generated');
    }
    if (s.indexOf('*') !== -1) {
      problems.push('universal selector is a global reset pattern');
    }
    if (s.indexOf('[') !== -1) {
      problems.push('attribute selectors are not generated');
    }
    var rest = s.slice('selector'.length);
    var pseudo = rest.match(/::([a-z-]+)$/);
    if (pseudo) {
      if (!PSEUDO_SUFFIXES[pseudo[1]]) {
        problems.push('pseudo-element ::' + pseudo[1] +
          ' is not a generated decoration suffix');
      }
      rest = rest.slice(0, rest.length - pseudo[0].length);
    } else if (rest.indexOf('::') !== -1) {
      problems.push('pseudo-element suffix is not at the end');
    }
    var state = rest.match(/:([a-z-]+)$/);
    if (state) {
      if (!STATE_SUFFIXES[state[1]]) {
        problems.push('state suffix :' + state[1] +
          ' is not a generated state');
      }
      rest = rest.slice(0, rest.length - state[0].length);
    } else if (rest.indexOf(':') !== -1) {
      problems.push('state suffix is not at the end');
    }
    if (rest && !/^(\s*[>+~]\s*|\s+)(\.[a-zA-Z][\w-]*|[a-z][a-z0-9]*)(\s*[>+~]\s*|\s+)?(\.[a-zA-Z][\w-]*|[a-z][a-z0-9]*)?$/.test(rest) &&
        !/^\.[a-zA-Z][\w-]*$/.test(rest)) {
      problems.push('inner target does not match the generated ' +
        'selector grammar: "' + s.slice(0, 60) + '"');
    }
    return problems;
  }

  function selectorBase(selector) {
    return trim(selector)
      .replace(/::(before|after)$/, '')
      .replace(/:(hover|focus|active|focus-visible|focus-within)$/, '');
  }

  function innerClassesOf(selector) {
    var classes = [];
    var re = /\.([a-zA-Z][\w-]*)/g;
    var m;
    while ((m = re.exec(str(selector))) !== null) {
      if (classes.indexOf(m[1]) === -1) classes.push(m[1]);
    }
    return classes;
  }

  /*
   * The single selector-construction function (E1). Callers pass
   * the flavour and either a known inner target string from the
   * widget record or one inner class name; per-gap string
   * concatenation of selectors is replaced by this. An invalid or
   * missing target falls back to the flavour base and records the
   * fidelity loss instead of inventing an inner class (E2).
   */
  function buildSelector(options) {
    options = options || {};
    var flavour = options.flavour || 'wrapper';
    var base = flavourBase(flavour);
    var fallback = false;
    var fidelityLoss = null;
    if (options.inner_class) {
      if (/^[a-zA-Z][\w-]*$/.test(options.inner_class)) {
        base = base + ' .' + options.inner_class;
      } else {
        fallback = true;
        fidelityLoss = 'inner class "' + options.inner_class +
          '" is not a valid class name; flavour base used';
      }
    } else if (options.target) {
      var target = trim(options.target).replace(/\s+/g, ' ');
      var problems = selectorGrammarProblems(target);
      if (!problems.length) {
        base = target;
      } else {
        fallback = true;
        fidelityLoss = 'target "' + target + '" rejected (' +
          problems.join('; ') + '); flavour base "' + base +
          '" used, inner-element fidelity may be lost';
      }
    }
    var suffix = '';
    if (options.state) {
      if (STATE_SUFFIXES[options.state]) {
        suffix += ':' + options.state;
      } else {
        fallback = true;
        fidelityLoss = (fidelityLoss ? fidelityLoss + '; ' : '') +
          'state suffix :' + options.state + ' is not generated';
      }
    }
    if (options.pseudo) {
      if (PSEUDO_SUFFIXES[options.pseudo]) {
        suffix += '::' + options.pseudo;
      } else {
        fallback = true;
        fidelityLoss = (fidelityLoss ? fidelityLoss + '; ' : '') +
          'pseudo suffix ::' + options.pseudo + ' is not generated';
      }
    }
    return { selector: base + suffix, base: base, suffix: suffix,
      flavour: flavour, fallback: fallback,
      fidelity_loss: fidelityLoss };
  }

  /*
   * Render-structure validation (E2) against the widget record:
   * flavour match, inner class existence in the known targets with
   * verification status, pseudo/state suffix legality. Without a
   * widget record the inner classes are unverified, never passed
   * silently.
   */
  function validateSelector(selector, options) {
    options = options || {};
    var problems = selectorGrammarProblems(selector);
    var base = selectorBase(selector);
    var classes = innerClassesOf(base);
    var known = options.known_targets || [];
    var knownClasses = {};
    var exact = null;
    known.forEach(function (t) {
      if (!t || !t.target) return;
      innerClassesOf(t.target).forEach(function (c) {
        knownClasses[c] = 1;
      });
      if (selectorBase(t.target) === base) exact = t;
    });
    var flavour = options.flavour || null;
    if (flavour && !exact) {
      var expected = flavourBase(flavour);
      var flavourOk = base === expected ||
        base.indexOf(expected + ' ') === 0 ||
        base.indexOf(expected + ' >') === 0;
      if (!flavourOk) {
        problems.push('selector base "' + base + '" does not match ' +
          'the "' + flavour + '" flavour base "' + expected + '"');
      }
    }
    var invented = classes.filter(function (c) {
      return c !== 'elementor-widget-container' && !knownClasses[c];
    });
    var verificationStatus;
    if (exact && exact.verification) {
      verificationStatus = exact.verification.status ||
        'Not Detected';
    } else if (!classes.length ||
        (classes.length === 1 &&
          classes[0] === 'elementor-widget-container')) {
      verificationStatus = flavour === 'wrapper' ||
          flavour === 'container' || !flavour
        ? 'selector-keyword-only' : 'pack-note-supported';
    } else if (known.length && !invented.length) {
      verificationStatus = 'pack-note-supported';
    } else {
      verificationStatus = 'Not Detected';
    }
    if (known.length && invented.length) {
      problems.push('inner class(es) ' + invented.join(', ') +
        ' do not exist in the widget record targets; no inner ' +
        'class is invented');
    }
    var status = problems.length ? 'fail'
      : (!known.length && invented.length) ? 'unverified' : 'pass';
    return { status: status, problems: problems, base: base,
      inner_classes: classes,
      verification_status: verificationStatus,
      unverified: verificationStatus === 'hand-written-unverified' ||
        verificationStatus === 'Not Detected',
      flavour: flavour };
  }

  /* ---------------------------------------------------------------- */
  /* Declaration sanitizer (Group D)                                   */
  /* ---------------------------------------------------------------- */

  var DANGEROUS_PROPERTIES = { behavior: 1, '-moz-binding': 1 };
  var HIDING_VALUES = {
    display: /^none$/i,
    visibility: /^(hidden|collapse)$/i,
    opacity: /^0(\.0+)?%?$/,
    'font-size': /^0(px|em|rem|%)?$/i,
    width: /^0(px|em|rem|%)?$/i,
    height: /^0(px|em|rem|%)?$/i,
    'max-width': /^0(px|em|rem|%)?$/i,
    'max-height': /^0(px|em|rem|%)?$/i
  };

  function classifyUrl(rawUrl, sourceOrigin) {
    var url = trim(rawUrl);
    if (/^(javascript|vbscript):/i.test(url)) {
      return { origin_class: 'unsafe-scheme', drop: true,
        reason: 'script URL scheme is never emitted' };
    }
    if (/^data:/i.test(url)) {
      var mediaType = url.slice(5).split(/[;,]/)[0].trim()
        .toLowerCase();
      if (/^image\/(png|jpeg|gif|webp|avif|x-icon|svg\+xml)$/
          .test(mediaType)) {
        if (mediaType === 'image/svg+xml' &&
            /<script|javascript:|on\w+\s*=/i.test(
              decodeURIComponentSafe(url))) {
          return { origin_class: 'unsafe-data-svg', drop: true,
            reason: 'data SVG carrying script is never emitted' };
        }
        return { origin_class: 'data-image',
          label: 'data-image URL kept as captured; Phase 5 Asset ' +
            'Library decides whether it becomes a Media Library file' };
      }
      return { origin_class: 'unsafe-data', drop: true,
        reason: 'data: URL of type "' + (mediaType || 'unknown') +
          '" is not an image and is never emitted' };
    }
    if (/^(file|blob|about):/i.test(url)) {
      return { origin_class: 'unusable-scheme', drop: true,
        reason: url.split(':')[0] + ': URLs cannot resolve on the ' +
          'target site and are not emitted' };
    }
    var absolute = /^(https?:)?\/\//i.test(url);
    if (!absolute) {
      return { origin_class: 'relative',
        label: 'relative URL kept with an asset reference; the ' +
          'file must exist on the target or be added through the ' +
          'Phase 5 Asset Library' };
    }
    var origin = null;
    try {
      origin = new URL(url.indexOf('//') === 0
        ? 'https:' + url : url).origin;
    } catch (e) { origin = null; }
    if (sourceOrigin && origin && origin === sourceOrigin) {
      return { origin_class: 'same-origin', origin: origin,
        label: 'same-origin URL kept with an asset reference for ' +
          'the Phase 5 Asset Library' };
    }
    return { origin_class: 'unknown-origin', origin: origin,
      label: 'unknown-origin URL kept only with this explicit ' +
        'label (owner decision D2); it is an asset reference for ' +
        'the Phase 5 Asset Library, not a verified target asset' };
  }

  function decodeURIComponentSafe(text) {
    try { return decodeURIComponent(text); } catch (e) { return text; }
  }

  function sanitizeUrlsInValue(value, options, verdict) {
    var dropped = null;
    var rewritten = false;
    var out = str(value).replace(
      /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)/gi,
      function (match, dq, sq, bare) {
        var inner = dq !== undefined ? dq
          : sq !== undefined ? sq : trim(bare || '');
        var info = classifyUrl(inner, options.source_origin);
        if (info.drop) {
          dropped = info;
          return match;
        }
        var cleaned = inner;
        var stripped = [];
        if (info.origin_class !== 'data-image' && privacy) {
          var result = privacy.sanitizeRecordedUrlDetailed(inner);
          cleaned = result.url;
          stripped = result.stripped || [];
          if (!cleaned) {
            dropped = { origin_class: 'unsafe-scheme',
              reason: 'URL did not survive the privacy rules' };
            return match;
          }
        }
        verdict.labels.push(info.origin_class + '-url');
        verdict.url_labels.push({
          url: cleaned,
          origin_class: info.origin_class,
          origin: info.origin || null,
          label: info.label,
          asset_reference: 'phase-5-asset-library',
          stripped_parameters: stripped
        });
        if (cleaned !== inner) {
          rewritten = true;
          verdict.reasons.push('token-bearing URL parameter(s) ' +
            'stripped by the privacy rules: ' +
            (stripped.join(', ') || 'userinfo'));
          return 'url("' + cleaned + '")';
        }
        return match;
      });
    return { value: out, dropped: dropped, rewritten: rewritten };
  }

  function valueProblems(decl) {
    var problems = [];
    var value = decl.value;
    if (/expression\s*\(/i.test(value)) {
      problems.push('expression() is never emitted');
    }
    if (/javascript\s*:|vbscript\s*:/i.test(value) &&
        !/url\(/i.test(value)) {
      problems.push('script scheme in value is never emitted');
    }
    if (/[{}]/.test(value.replace(/"[^"]*"|'[^']*'/g, ''))) {
      problems.push('stray brace in value');
    }
    if (/<\/?[a-z]/i.test(value)) {
      problems.push('markup in value is never emitted');
    }
    var depth = 0;
    var quote = null;
    for (var i = 0; i < value.length; i++) {
      var ch = value[i];
      if (quote) {
        if (ch === '\\') i++;
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if (depth < 0) break;
    }
    if (depth !== 0 || quote) {
      problems.push('unbalanced parentheses or quotes in value');
    }
    return problems;
  }

  /* Privacy redaction for recorded values (Phase 4 L1): a
   * dropped or paired declaration must never carry a marker
   * string into the record. Token-bearing URL parameters are
   * stripped, script URLs and text-bearing content values are
   * withheld entirely; the verdict reason still names the drop. */
  function contentTextOf(value) {
    var texts = [];
    var re = /"([^"]*)"|'([^']*)'/g;
    var m;
    while ((m = re.exec(str(value))) !== null) {
      texts.push(m[1] !== undefined ? m[1] : m[2]);
    }
    return texts.join(' ');
  }
  function redactValueForRecord(property, value) {
    if (value === null || value === undefined) return value;
    var text = str(value);
    if (property === 'content' &&
        /[A-Za-z0-9]/.test(contentTextOf(text))) {
      return '[redacted: text-bearing content value withheld; ' +
        'content stays in native editable fields]';
    }
    if (/javascript\s*:|vbscript\s*:/i.test(text)) {
      return '[redacted: script URL withheld]';
    }
    if (/url\(/i.test(text) && privacy) {
      return text.replace(
        /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)/gi,
        function (match, dq, sq, bare) {
          var inner = dq !== undefined ? dq
            : sq !== undefined ? sq : trim(bare || '');
          if (/^data:/i.test(inner)) return match;
          var cleaned = privacy
            .sanitizeRecordedUrlDetailed(inner).url;
          return cleaned ? 'url("' + cleaned + '")'
            : '[redacted: URL withheld by privacy rules]';
        });
    }
    return text;
  }

  /*
   * Sanitize parsed declarations. Options: context ('element' or
   * 'pseudo'), justified_important (property names whose importance
   * the pairing record justifies), source_origin (for same-origin
   * URL labelling). Returns kept declarations plus one verdict per
   * input declaration so counts always reconcile (D5).
   */
  function sanitizeDeclarations(input, options) {
    options = options || {};
    var context = options.context === 'pseudo' ? 'pseudo' : 'element';
    var justified = {};
    (options.justified_important || []).forEach(function (p) {
      justified[trim(p).toLowerCase()] = 1;
    });
    var decls = parseDeclarations(input);
    var kept = [];
    var verdicts = [];
    decls.forEach(function (decl) {
      var verdict = { property: decl.property,
        value: redactValueForRecord(decl.property, decl.value),
        important: !!decl.important, verdict: 'kept',
        reasons: [], labels: [], url_labels: [] };
      function drop(reason) {
        verdict.verdict = 'dropped';
        verdict.reasons.push(reason);
        verdicts.push(verdict);
      }
      if (decl.malformed || !decl.property) {
        drop('malformed declaration dropped: ' +
          (decl.malformed || 'no property'));
        return;
      }
      if (DANGEROUS_PROPERTIES[decl.property]) {
        drop(decl.property + ' is a legacy script-binding ' +
          'property and is never emitted');
        return;
      }
      if (!isKnownProperty(decl.property)) {
        drop('unknown property "' + decl.property +
          '" is not in the standard allowlist');
        return;
      }
      var problems = valueProblems(decl);
      if (problems.length) { drop(problems.join('; ')); return; }
      if (decl.property === 'all') {
        drop('the all shorthand is a reset pattern and is not ' +
          'emitted');
        return;
      }
      if (decl.property === 'content' && context !== 'pseudo') {
        drop('content on the element itself would lock page copy ' +
          'into CSS; content stays in native editable fields');
        return;
      }
      if (decl.property === 'content' && context === 'pseudo' &&
          /[A-Za-z0-9]/.test(contentTextOf(decl.value))) {
        /* L1: pseudo content is decoration only. Text-bearing
         * content is page copy (and could carry a form or token
         * marker through authored copying), so it is dropped and
         * recorded; empty, symbol, counter and attr decoration
         * content is kept and labelled below. */
        drop('pseudo-element content carrying text is page copy, ' +
          'not decoration; dropped so content stays in native ' +
          'editable fields and no marker text is copied');
        return;
      }
      if (context === 'element' && HIDING_VALUES[decl.property] &&
          HIDING_VALUES[decl.property].test(trim(decl.value))) {
        drop(decl.property + ': ' + decl.value + ' would hide ' +
          'page content on the target element; converted to a ' +
          'labelled limitation instead of emitted CSS');
        return;
      }
      if (context === 'element' &&
          decl.property === 'pointer-events' &&
          /^none$/i.test(trim(decl.value))) {
        drop('pointer-events: none on the element would block ' +
          'editing interaction and is not emitted');
        return;
      }
      var value = decl.value;
      var rewritten = false;
      if (/url\(/i.test(value)) {
        var urlResult = sanitizeUrlsInValue(value, options, verdict);
        if (urlResult.dropped) {
          drop(urlResult.dropped.reason);
          return;
        }
        value = urlResult.value;
        if (urlResult.rewritten) rewritten = true;
      }
      var important = !!decl.important;
      if (important && !justified[decl.property]) {
        important = false;
        rewritten = true;
        verdict.reasons.push('!important stripped (owner decision ' +
          'D5): scoped selector rules rarely need it and keeping ' +
          'it breaks builder editability');
      } else if (important && justified[decl.property]) {
        verdict.labels.push('justified-important');
        verdict.reasons.push('!important kept because the pairing ' +
          'record justifies it (source conflict winner)');
      }
      if (decl.property === 'content' && context === 'pseudo') {
        verdict.labels.push('pseudo-decoration-content');
        verdict.reasons.push('pseudo-element content is recorded ' +
          'as decoration only, never as page copy');
      }
      if (context === 'pseudo' && HIDING_VALUES[decl.property] &&
          HIDING_VALUES[decl.property].test(trim(decl.value))) {
        verdict.labels.push('pseudo-layer-hiding');
        verdict.reasons.push('hiding applies to the decoration ' +
          'layer itself, not to page content');
      }
      verdict.value = value;
      verdict.important = important;
      verdict.verdict = rewritten ? 'rewritten'
        : verdict.labels.length ? 'labelled' : 'kept';
      kept.push({ property: decl.property, value: value,
        important: important });
      verdicts.push(verdict);
    });
    var counts = { input: decls.length, kept: 0, rewritten: 0,
      dropped: 0, labelled: 0 };
    verdicts.forEach(function (v) { counts[v.verdict]++; });
    var urlLabels = [];
    verdicts.forEach(function (v) {
      (v.url_labels || []).forEach(function (u) { urlLabels.push(u); });
    });
    return { kept: kept, verdicts: verdicts, counts: counts,
      url_labels: urlLabels };
  }

  /*
   * Sanitize a whole CSS block: at-rules other than generated
   * @media are dropped, selectors not starting from the selector
   * keyword are rejected (global and leakage filtering, D4), and
   * every declaration passes the declaration sanitizer. A block
   * left empty is reported as emptied so the caller records an
   * honest unfillable gap instead of an empty paste block (D5).
   */
  function sanitizeCss(css, options) {
    options = options || {};
    if (!css || !trim(css)) {
      return { css: null, rules: [], verdicts: [],
        counts: { input: 0, kept: 0, rewritten: 0, dropped: 0,
          labelled: 0 },
        url_labels: [], emptied: true, errors: [] };
    }
    var parsed = parseCss(css);
    var verdicts = [];
    parsed.at_rules.forEach(function (at) {
      verdicts.push({ property: null,
        value: redactValueForRecord(null, at.prelude),
        verdict: 'dropped',
        reasons: [at.name + ' at-rules are never emitted in ' +
          'translated CSS; only generated @media wrappers are ' +
          'allowed'],
        labels: [], url_labels: [] });
    });
    parsed.errors.forEach(function (error) {
      verdicts.push({ property: null, value: null,
        verdict: 'dropped',
        reasons: ['malformed CSS dropped: ' + error],
        labels: [], url_labels: [] });
    });
    var keptRules = [];
    var inputCount = verdicts.length;
    parsed.rules.forEach(function (rule) {
      var grammar = selectorGrammarProblems(rule.selector);
      if (grammar.length) {
        rule.declarations.forEach(function (decl) {
          inputCount++;
          verdicts.push({ property: decl.property,
            value: redactValueForRecord(decl.property,
              decl.value),
            important: !!decl.important,
            verdict: 'dropped',
            reasons: ['rule rejected before emission: ' +
              grammar.join('; ')],
            labels: [], url_labels: [] });
        });
        if (!rule.declarations.length) {
          inputCount++;
          verdicts.push({ property: null, value: rule.selector,
            verdict: 'dropped',
            reasons: ['rule rejected before emission: ' +
              grammar.join('; ')],
            labels: [], url_labels: [] });
        }
        return;
      }
      if (rule.media && /expression|javascript:|url\(/i
          .test(rule.media)) {
        rule.declarations.forEach(function (decl) {
          inputCount++;
          verdicts.push({ property: decl.property,
            value: redactValueForRecord(decl.property,
              decl.value),
            verdict: 'dropped',
            reasons: ['media query "' + rule.media + '" carries ' +
              'an unsafe construct and is not emitted'],
            labels: [], url_labels: [] });
        });
        return;
      }
      var context = options.context ||
        (/::(before|after)$/.test(rule.selector)
          ? 'pseudo' : 'element');
      var result = sanitizeDeclarations(rule.declarations, {
        context: context,
        justified_important: options.justified_important,
        source_origin: options.source_origin
      });
      inputCount += result.counts.input;
      result.verdicts.forEach(function (v) {
        v.selector = rule.selector;
        v.media = rule.media || null;
        verdicts.push(v);
      });
      if (result.kept.length) {
        keptRules.push({ selector: rule.selector,
          media: rule.media || null, declarations: result.kept });
      }
    });
    var counts = { input: inputCount, kept: 0, rewritten: 0,
      dropped: 0, labelled: 0 };
    verdicts.forEach(function (v) { counts[v.verdict]++; });
    var urlLabels = [];
    verdicts.forEach(function (v) {
      (v.url_labels || []).forEach(function (u) { urlLabels.push(u); });
    });
    return { css: keptRules.length ? formatRules(keptRules) : null,
      rules: keptRules, verdicts: verdicts, counts: counts,
      url_labels: urlLabels, emptied: !keptRules.length,
      errors: parsed.errors };
  }

  /* Syntax validation (E3) over a generated block. */
  function validateCssSyntax(css) {
    if (!css || !trim(css)) {
      return { valid: false, problems: ['empty CSS block'] };
    }
    var parsed = parseCss(css);
    var problems = parsed.errors.slice();
    parsed.at_rules.forEach(function (at) {
      problems.push(at.name + ' at-rule is not allowed in ' +
        'generated CSS');
    });
    if (!parsed.rules.length) problems.push('no rules in block');
    parsed.rules.forEach(function (rule) {
      selectorGrammarProblems(rule.selector).forEach(function (p) {
        problems.push(p);
      });
      if (!rule.declarations.length) {
        problems.push('rule "' + rule.selector +
          '" has no declarations');
      }
      rule.declarations.forEach(function (decl) {
        if (decl.malformed || !decl.property) {
          problems.push('malformed declaration in "' +
            rule.selector + '"');
          return;
        }
        if (!isKnownProperty(decl.property)) {
          problems.push('unknown property "' + decl.property + '"');
        }
        valueProblems(decl).forEach(function (p) {
          problems.push(decl.property + ': ' + p);
        });
      });
    });
    return { valid: !problems.length, problems: problems };
  }

  /*
   * Stored CSS must be a fixed point of the sanitizer: if filtering
   * would drop or rewrite anything, the record carries unfiltered
   * unsafe CSS and storage rejects it (B4). Labelled declarations
   * are accepted only when the record carries the matching label.
   */
  function findUnsafeCss(css, record) {
    if (!css) return [];
    var justified = record && record.sanitization &&
      record.sanitization.justified_important;
    var result = sanitizeCss(css, {
      justified_important: justified || [],
      source_origin: record && record.source_origin
    });
    var problems = [];
    result.verdicts.forEach(function (v) {
      if (v.verdict === 'dropped' || v.verdict === 'rewritten') {
        problems.push('unfiltered ' + v.verdict + ' declaration' +
          (v.property ? ' "' + v.property + '"' : '') + ': ' +
          (v.reasons || []).join('; '));
      }
    });
    var recordedLabels = (record && record.sanitization &&
      record.sanitization.url_labels) || [];
    result.url_labels.forEach(function (label) {
      var covered = recordedLabels.some(function (r) {
        return r.url === label.url &&
          r.origin_class === label.origin_class;
      });
      if (!covered) {
        problems.push('url() without a recorded ' +
          label.origin_class + ' label: ' + label.url);
      }
    });
    return problems;
  }

  /* Translation record shape validation (B1). A record missing its
   * placement or limitation is rejected, as is any record whose
   * CSS fails the safety contract. */
  function validateTranslationRecord(record) {
    var errors = [];
    if (!record || typeof record !== 'object' ||
        Array.isArray(record)) {
      return ['translation record is not an object'];
    }
    ['id', 'decision_ref', 'component_ref', 'gap_kind',
     'limitation', 'status', 'confidence'].forEach(function (key) {
      if (!record[key] || typeof record[key] !== 'string') {
        errors.push('translation record missing string field "' +
          key + '"');
      }
    });
    if (!Array.isArray(record.properties)) {
      errors.push('translation record properties is not an array');
    }
    if (!record.selector || typeof record.selector !== 'object' ||
        !record.selector.text) {
      errors.push('translation record missing selector text');
    }
    if (!record.placement || typeof record.placement !== 'object' ||
        !record.placement.paste_location ||
        !record.placement.target_name) {
      errors.push('translation record missing placement ' +
        '(target_name and paste_location are required)');
    }
    if (!record.sanitization ||
        !Array.isArray(record.sanitization.verdicts)) {
      errors.push('translation record missing sanitization ' +
        'verdicts');
    }
    if (!record.validation ||
        typeof record.validation !== 'object') {
      errors.push('translation record missing validation verdicts');
    }
    if (!record.custom_css_gate ||
        !record.custom_css_gate.state) {
      errors.push('translation record missing Custom CSS gate ' +
        'state');
    }
    if (record.status === 'emitted' && !record.css) {
      errors.push('emitted translation record carries no CSS');
    }
    if (record.css) {
      findUnsafeCss(record.css, record).forEach(function (p) {
        errors.push('translation record ' + (record.id || '?') +
          ' carries unsafe CSS: ' + p);
      });
      var syntax = validateCssSyntax(record.css);
      if (!syntax.valid) {
        errors.push('translation record ' + (record.id || '?') +
          ' CSS is not syntactically valid: ' +
          syntax.problems.join('; '));
      }
    }
    return errors;
  }

  /* css_translations field contract (B2): the derived placeholder
   * on a fresh capture, or recorded translation records after a
   * mapping run. Old Blueprints validate unchanged. */
  function validateCssTranslationsField(field) {
    if (!field || typeof field !== 'object' ||
        Array.isArray(field)) {
      return ['css_translations is not an object'];
    }
    if (field.status === 'not-yet-produced' ||
        field.status === 'unverified') {
      return field.kind === 'derived' ? []
        : ['css_translations placeholder kind is not derived'];
    }
    if (field.status !== 'recorded') {
      return ['css_translations status is neither the placeholder ' +
        'nor recorded'];
    }
    var errors = [];
    if (field.kind !== 'derived') {
      errors.push('css_translations recorded kind is not derived');
    }
    if (!Array.isArray(field.translations)) {
      errors.push('css_translations.translations is not an array');
      return errors;
    }
    if (field.translation_count !== field.translations.length) {
      errors.push('css_translations.translation_count does not ' +
        'match translations length');
    }
    var seen = {};
    field.translations.forEach(function (record, i) {
      validateTranslationRecord(record).forEach(function (e) {
        errors.push('css_translations.translations[' + i + ']: ' + e);
      });
      if (record && record.id) {
        if (seen[record.id]) {
          errors.push('duplicate translation id "' + record.id + '"');
        }
        seen[record.id] = 1;
      }
    });
    return errors;
  }

  /* ---------------------------------------------------------------- */
  /* Phase 4 Groups F/G pure helpers                                   */
  /*                                                                   */
  /* Layer splitting, pattern-gradient detection, media-query          */
  /* construction under owner decision D3, and the inheritance         */
  /* decision shared by responsive generation. These helpers decide     */
  /* shapes only; pack control existence stays in mapper.js.           */
  /* ---------------------------------------------------------------- */

  function splitLayers(value) {
    if (!value || trim(value) === 'none') return [];
    return splitTopLevel(value, ',').map(trim).filter(Boolean);
  }

  /* A gradient the native two-stop gradient controls cannot tile as
   * a pattern: repeating gradients, conic gradients, and radial
   * gradients with a hard stop (two consecutive stops at the same
   * position, the v4 9.5 radial-dot shape). A smooth linear or
   * radial gradient is not a pattern and stays native where the
   * pack carries gradient controls. */
  function isPatternGradient(value) {
    var v = trim(value).toLowerCase();
    if (/^repeating-(linear|radial|conic)-gradient\(/.test(v)) {
      return true;
    }
    if (/^conic-gradient\(/.test(v)) return true;
    var m = v.match(/^radial-gradient\(([\s\S]*)\)$/);
    if (!m) return false;
    var stops = splitTopLevel(m[1], ',').map(trim);
    var positions = stops.map(function (stop) {
      var tokens = stop.split(/\s+/);
      var last = tokens[tokens.length - 1];
      return /^-?[\d.]+(px|em|rem|%|vw|vh)$/.test(last) ? last : null;
    });
    for (var i = 1; i < positions.length; i++) {
      if (positions[i] && positions[i] === positions[i - 1]) {
        return true;
      }
    }
    return false;
  }

  /*
   * Owner decision D3 media wrapping. A confirmed authored
   * threshold (Source evidence, exact numeric value, behaviour
   * measured on both sides in Phase 2) becomes a scoped media
   * query at exactly that threshold. Bounded or inferred
   * thresholds never become exact media queries: this returns
   * null for them and the caller falls back to the baseline
   * device query with unverified labelling, or records the gap
   * unfillable when no device mode exists either.
   */
  function mediaQueryForThreshold(evidence) {
    if (!evidence) return null;
    var confirmed = evidence.status === 'confirmed' ||
      (evidence.status === undefined &&
        evidence.evidence === 'Source' &&
        evidence.recommendation === 'scoped-css-media-query');
    if (!confirmed) return null;
    var value = evidence.exact_value;
    if (typeof value !== 'number' || !isFinite(value) || value <= 0) {
      return null;
    }
    var direction = evidence.direction === 'min-width'
      ? 'min-width' : 'max-width';
    return {
      query: '(' + direction + ': ' + value + 'px)',
      value: value,
      direction: direction,
      basis: 'confirmed-authored-threshold',
      evidence: 'Source',
      label: 'confirmed authored threshold ' + value + 'px (' +
        direction + ', Source)'
    };
  }

  /*
   * Baseline Elementor device media query for one device mode.
   * The value comes from the pack breakpoint model and is
   * unverified for the target unless the target declared that
   * mode with a value, in which case the declared value is used
   * and labelled user-declared. No value is invented: a mode
   * with no baseline value returns null.
   */
  function mediaQueryForDeviceMode(mode, modes, declared) {
    var declaredMode = declared && declared[mode];
    if (declaredMode && declaredMode.enabled &&
        typeof declaredMode.value === 'number' &&
        declaredMode.value > 0) {
      var declaredDirection = mode === 'widescreen'
        ? 'min-width' : 'max-width';
      return {
        query: '(' + declaredDirection + ': ' +
          declaredMode.value + 'px)',
        value: declaredMode.value,
        direction: declaredDirection,
        basis: 'target-declared-device',
        evidence: 'Source',
        label: 'target-declared ' + mode + ' device value ' +
          declaredMode.value + 'px (user-declared, not detected)'
      };
    }
    var baseline = modes && modes[mode];
    if (!baseline || typeof baseline.value !== 'number' ||
        baseline.value <= 0) {
      return null;
    }
    var direction = baseline.direction === 'min'
      ? 'min-width' : 'max-width';
    return {
      query: '(' + direction + ': ' + baseline.value + 'px)',
      value: baseline.value,
      direction: direction,
      basis: 'baseline-device',
      evidence: 'Inferred',
      label: 'baseline ' + mode + ' device media query ' +
        baseline.value + 'px, unverified for the target ' +
        '(Knowledge Pack baseline value, not a target setting)'
    };
  }

  /*
   * Inheritance decision for one responsive value (G3). Elementor
   * inherits wider-device values downward, and generated max-width
   * media queries stack the same way, so: a value equal to the
   * effective wider value emits nothing (skip recorded by the
   * caller); a value returning to the desktop base after a wider
   * override emits explicitly, or the wider override would keep
   * applying at narrower widths.
   */
  function inheritanceDecision(base, effective, value) {
    if (String(value) === String(effective)) {
      return { emit: false, returns_to_base: false,
        reason: 'value equals the effective wider-device value; ' +
          'inheritance already applies it, so nothing is emitted' };
    }
    var returns = base !== undefined && base !== null &&
      String(value) === String(base) &&
      String(effective) !== String(base);
    return { emit: true, returns_to_base: returns,
      reason: returns
        ? 'value returns to the desktop base after a wider ' +
          'override; emitted explicitly or the wider override ' +
          'would keep applying at this width'
        : 'value differs from the effective wider-device value' };
  }

  var PixelForgeCssTranslation = {
    parseCss: parseCss,
    parseDeclarations: parseDeclarations,
    sanitizeDeclarations: sanitizeDeclarations,
    sanitizeCss: sanitizeCss,
    buildSelector: buildSelector,
    flavourBase: flavourBase,
    validateSelector: validateSelector,
    selectorGrammarProblems: selectorGrammarProblems,
    selectorBase: selectorBase,
    innerClassesOf: innerClassesOf,
    validateCssSyntax: validateCssSyntax,
    findUnsafeCss: findUnsafeCss,
    validateTranslationRecord: validateTranslationRecord,
    validateCssTranslationsField: validateCssTranslationsField,
    isKnownProperty: isKnownProperty,
    classifyUrl: classifyUrl,
    redactValueForRecord: redactValueForRecord,
    formatRules: formatRules,
    splitLayers: splitLayers,
    isPatternGradient: isPatternGradient,
    mediaQueryForThreshold: mediaQueryForThreshold,
    mediaQueryForDeviceMode: mediaQueryForDeviceMode,
    inheritanceDecision: inheritanceDecision
  };

  if (root) root.PixelForgeCssTranslation = PixelForgeCssTranslation;
  if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = PixelForgeCssTranslation;
  }
})(typeof self !== 'undefined' ? self
  : typeof window !== 'undefined' ? window : null);

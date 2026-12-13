/*
 * PixelForge: high-fidelity capture (optional, popup context).
 *
 * When the popup's High-fidelity toggle is on (owner decision D3: the
 * pass stays opt-in), Capture Page runs this pass after the normal
 * capture and the responsive passes. It attaches the Chrome debugger
 * again and uses the CDP DOM and CSS domains against the section roots
 * and their key children (headings, buttons, images, links, form
 * fields):
 *
 *   - CSS.getMatchedStylesForNode records the matched rules in cascade
 *     order (Group G1/G4): selector text, declarations with exact
 *     authored units (%, vw, clamp(), calc()), media-query context
 *     (empty list means no media query), origin (author / user-agent /
 *     inline / inspector / injected / unknown, as CDP reports it),
 *     !important flags, and conflicting declarations with the winner
 *     marked where determinable, otherwise labelled Inferred with both
 *     values preserved. ::before and ::after matched styles are read
 *     from the same call. The CDP inline style is recorded too; the
 *     base capture already records the inline style attribute (G2).
 *   - CSS.forcePseudoState captures :hover, :focus (where relevant)
 *     and :active (Group O1) computed values for interactive
 *     elements, recording tested/no-difference honestly; every
 *     forced state is
 *     released per node in a finally block, and again in the pass
 *     finally block, on success, error and cancel alike (G6). This
 *     pass sets no viewport emulation; the responsive pass clears its
 *     own emulation in its finally block.
 *   - Animation evidence: computed animation and transition properties,
 *     data-aos attributes, and whether window.gsap exists.
 *
 * Coverage policy (G3): targets are section roots (depth 0) plus key
 * types (heading, button, link, image, form, video) and form fields,
 * at depth at most 5, per-section budget 40 nodes (PF7-017,
global ceiling scales to 600), 12 rules per node and 24
 * design declarations per rule. Every cap that truncates is flagged
 * per component (component.hifi.coverage) and counted in
 * blueprint.hifi_capture.coverage. Declarations are filtered to
 * design properties; secret-looking values are dropped and counted,
 * never stored (v4 section 27).
 *
 * Findings land on each component as component.hifi = { matched_rules,
 * inline_style, conflicts, pseudo, hover, focus, animation, coverage }.
 * Any CDP failure keeps the normal capture, records what was actually
 * captured before the failure, and adds a limitation note; this pass
 * never fails a capture and never presents a computed pixel value as
 * an authored declaration (G5). Form values, passwords and tokens are
 * never read (the pass only reads styles and two data-aos attributes).
 *
 * Loaded by popup.html. Uses chrome.debugger directly so it stays
 * independent of responsive.js.
 */
(function (root) {
  'use strict';

  var MAX_NODES = 120;
  /* PF7-017 per-section budget: a global 120 cap starved
   * later sections on long pages (deep card icons, badges
   * and background layers dropped). Each section (header
   * and footer count as sections) gets its own budget of
   * 40 targeted nodes, round-robin so every section is
   * served before any section takes extra; the global
   * ceiling scales with section count, capped at 600,
   * and every truncation stays recorded. */
  var MAX_NODES_PER_SECTION = 40;
  var MAX_NODES_GLOBAL_CEILING = 600;
  var MAX_DEPTH = 5;
  var MAX_RULES_PER_NODE = 12;
  var MAX_DECLS_PER_RULE = 24;

  var MAIN_PROP_PREFIXES = ['font', 'line-height', 'letter-spacing',
    'word-spacing', 'text-', 'color', 'background', 'padding', 'margin',
    'border', 'outline', 'box-shadow', 'box-sizing', 'width', 'height',
    'max-', 'min-', 'display', 'position', 'top', 'right', 'bottom',
    'left', 'inset', 'flex', 'order', 'gap', 'row-gap', 'column-gap',
    'justify-', 'align-', 'grid', 'opacity', 'transform', 'object-',
    'aspect-ratio', 'backdrop-filter', 'filter', 'clip-path', 'mask',
    'overflow', 'z-index', 'cursor', 'visibility', 'float', 'clear',
    'white-space', 'vertical-align', 'transition', 'animation'];
  var HOVER_PROPS = ['color', 'background-color', 'background-image', 'border-top-color',
    'border-bottom-color', 'box-shadow', 'text-shadow', 'transform', 'opacity',
    'text-decoration-line', 'font-weight', 'transition-property',
    'transition-duration', 'transition-timing-function'];
  var ANIM_PROPS = ['animation-name', 'animation-duration', 'animation-timing-function',
    'animation-delay', 'animation-iteration-count', 'transition-property',
    'transition-duration', 'transition-timing-function', 'transition-delay'];
  var INTERACTIVE_TYPES = { button: 1, link: 1, form: 1, icon: 1 };
  var KEY_TYPES = { heading: 1, button: 1, link: 1, image: 1, form: 1, video: 1, icon: 1 };
  var FIELD_TAGS = { input: 1, select: 1, textarea: 1 };

  var COVERAGE_POLICY = {
    target_rule: 'Section roots (depth 0) plus key types (heading, ' +
      'button, link, image, form, video) and form fields (input, ' +
      'select, textarea), in capture order.',
    max_depth: MAX_DEPTH,
    max_nodes: MAX_NODES,
    max_nodes_per_section: MAX_NODES_PER_SECTION,
    max_nodes_global_ceiling: MAX_NODES_GLOBAL_CEILING,
    node_budget_rule: 'Per-section budget of ' +
      MAX_NODES_PER_SECTION + ' targeted nodes, round-' +
      'robin across sections; global ceiling scales with ' +
      'section count up to ' + MAX_NODES_GLOBAL_CEILING +
      '; truncations flagged per component.',
    max_rules_per_node: MAX_RULES_PER_NODE,
    max_declarations_per_rule: MAX_DECLS_PER_RULE,
    declaration_filter: 'Design properties only; disabled, implicit ' +
      '(shorthand-expanded) and secret-looking declarations are ' +
      'dropped and counted, never stored.'
  };

  function isMainProp(name) {
    for (var i = 0; i < MAIN_PROP_PREFIXES.length; i++) {
      if (name.indexOf(MAIN_PROP_PREFIXES[i]) === 0) return true;
    }
    return false;
  }

  /* Secret-looking declaration values are dropped, never stored
   * (section 27). Same rule as capture.js suspiciousDeclValue; the
   * two files run in separate contexts, so keep the copies in sync. */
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
      if (/[A-Za-z0-9+/=_-]{64,}/.test(url)) return true;
    }
    if (/^[A-Za-z0-9+/=_-]{64,}$/.test(value.trim())) return true;
    return false;
  }

  function dbg(tabId, method, params) {
    return new Promise(function (resolve, reject) {
      chrome.debugger.sendCommand({ tabId: tabId }, method, params || {}, function (result) {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve(result);
      });
    });
  }
  function dbgAttach(tabId) {
    return new Promise(function (resolve, reject) {
      chrome.debugger.attach({ tabId: tabId }, '1.3', function () {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve();
      });
    });
  }
  function dbgDetach(tabId) {
    return new Promise(function (resolve) {
      chrome.debugger.detach({ tabId: tabId }, function () { resolve(); });
    });
  }

  function walkComp(comp, fn) {
    if (!comp) return;
    fn(comp);
    (comp.children || []).forEach(function (c) { walkComp(c, fn); });
  }

  function componentIndex(blueprint) {
    var index = {};
    function add(record, zone, sectionKey) {
      if (record && record.root) {
        walkComp(record.root, function (c) {
          index[c.id] = c;
          if (zone) zoneOf[c.id] = zone;
          sectionOf[c.id] = sectionKey;
        });
      }
    }
    var zoneOf = {};
    var sectionOf = {};
    add(blueprint.header, 'header', 'header');
    var sections = (blueprint.pages && blueprint.pages[0] && blueprint.pages[0].sections) || [];
    sections.forEach(function (s, i) {
      add(s, null, s.id || ('section-' + (i + 1)));
    });
    add(blueprint.footer, 'footer', 'footer');
    index.__zoneOf = zoneOf;
    index.__sectionOf = sectionOf;
    return index;
  }

  function originOf(rule) {
    var origin = rule && rule.origin;
    if (origin === 'regular') return 'author';
    if (origin === 'user-agent') return 'user-agent';
    if (origin === 'inspector') return 'inspector';
    if (origin === 'injected') return 'injected';
    return 'unknown';
  }

  function conditionalContext(rule) {
    var context = {};
    function texts(list) {
      return (list || []).map(function (item) {
        var entry = { text: (item && item.text) || '' };
        if (item && item.active !== undefined) entry.active = !!item.active;
        if (item && item.name) entry.name = item.name;
        return entry;
      }).filter(function (entry) { return entry.text || entry.name; });
    }
    var supports = texts(rule.supports);
    if (supports.length) context.supports = supports;
    var containers = texts(rule.containerQueries);
    if (containers.length) context.container_queries = containers;
    var layers = texts(rule.layers);
    if (layers.length) context.layers = layers;
    var scopes = texts(rule.scopes);
    if (scopes.length) context.scopes = scopes;
    return Object.keys(context).length ? context : null;
  }

  /* Filter one CDP style's declarations to design properties.
   * Returns { declarations, important, meta } where meta counts every
   * dropped declaration by reason, so truncation is never silent. */
  function filterDeclarations(style) {
    var declarations = {};
    var important = [];
    var meta = {
      kept: 0, filtered: 0, redacted: 0, disabled: 0,
      implicit: 0, truncated: 0
    };
    var props = (style && style.cssProperties) || [];
    props.forEach(function (p) {
      if (!p.name || p.value === undefined || p.value === '') {
        meta.filtered++;
        return;
      }
      var name = String(p.name).toLowerCase();
      if (name.indexOf('--') === 0 || !isMainProp(name)) {
        meta.filtered++;
        return;
      }
      if (p.disabled) { meta.disabled++; return; }
      /* Implicit entries are shorthand expansions generated by the
       * browser, not declarations as authored; the shorthand itself
       * is kept, so exact authored units survive without duplicates. */
      if (p.implicit) { meta.implicit++; return; }
      if (suspiciousDeclValue(String(p.value))) { meta.redacted++; return; }
      var already = Object.prototype.hasOwnProperty.call(declarations, name);
      if (!already && meta.kept >= MAX_DECLS_PER_RULE) {
        meta.truncated++;
        return;
      }
      if (already && important.indexOf(name) !== -1 && !p.important) return;
      if (!already) meta.kept++;
      declarations[name] = p.value;
      var at = important.indexOf(name);
      if (p.important && at === -1) important.push(name);
      if (!p.important && at !== -1) important.splice(at, 1);
    });
    return { declarations: declarations, important: important, meta: meta };
  }

  /* One matched rule as stored (G1): selector text, declarations in
   * cascade order position, media-query context (empty list means no
   * media query), origin as CDP reports it, and conditional context
   * (supports/container/layer/scope) when present. Returns
   * { record, meta }; record is null when no design declaration
   * survived the filter, with meta still counting the drops. */
  function filterRule(ruleMatch, cascadeIndex) {
    if (!ruleMatch || !ruleMatch.rule) {
      return { record: null, meta: null };
    }
    var rule = ruleMatch.rule;
    var filtered = filterDeclarations(rule.style || {});
    if (!Object.keys(filtered.declarations).length) {
      return { record: null, meta: filtered.meta };
    }
    var record = {
      selector: (rule.selectorList && rule.selectorList.text) || '',
      origin: originOf(rule),
      media_queries: (rule.media || []).map(function (media) {
        return (media && media.text) || '';
      }).filter(Boolean),
      declarations: filtered.declarations,
      cascade_index: cascadeIndex
    };
    var selectors = rule.selectorList && rule.selectorList.selectors;
    if (Array.isArray(selectors) && Array.isArray(ruleMatch.matchingSelectors)) {
      var matched = ruleMatch.matchingSelectors.map(function (index) {
        return selectors[index] && selectors[index].text;
      }).filter(Boolean);
      if (matched.length) record.matched_selectors = matched;
    }
    if (filtered.important.length) record.important = filtered.important;
    var context = conditionalContext(rule);
    if (context) record.conditional_context = context;
    return { record: record, meta: filtered.meta };
  }

  function inlineStyleRecord(style, origin) {
    if (!style) return null;
    var filtered = filterDeclarations(style);
    if (!Object.keys(filtered.declarations).length) {
      return { record: null, meta: filtered.meta };
    }
    var record = {
      origin: origin,
      media_queries: [],
      declarations: filtered.declarations
    };
    if (filtered.important.length) record.important = filtered.important;
    return { record: record, meta: filtered.meta };
  }

  /* Simple selector specificity [ids, classes, elements], or null
   * when the selector uses constructs whose specificity this counter
   * cannot honestly compute (functional pseudo-classes, selector
   * lists, namespaces). Null specificity makes a conflict winner
   * indeterminable instead of guessed (G4). */
  function specificityOf(selector) {
    if (!selector) return null;
    var text = String(selector).trim();
    if (!text || /:(is|not|has|where|matches|nth-child|nth-last-child)\s*\(/i.test(text)) {
      return null;
    }
    if (text.indexOf('|') !== -1) return null;
    /* Top-level comma means a selector list; matched_selectors should
     * have narrowed it, and an un-narrowed list is indeterminable. */
    var depth = 0;
    for (var i = 0; i < text.length; i++) {
      if (text[i] === '(' || text[i] === '[') depth++;
      else if (text[i] === ')' || text[i] === ']') depth--;
      else if (text[i] === ',' && depth === 0) return null;
    }
    var ids = 0;
    var classes = 0;
    var elements = 0;
    var rest = text.replace(/"[^"]*"|'[^']*'/g, '""');
    rest = rest.replace(/\[[^\]]*\]/g, function () { classes++; return ' '; });
    rest = rest.replace(/::[a-z-]+(\([^)]*\))?/gi, function () {
      elements++;
      return ' ';
    });
    rest = rest.replace(/#[a-zA-Z_][\w-]*/g, function () { ids++; return ' '; });
    rest = rest.replace(/\.[a-zA-Z_][\w-]*/g, function () { classes++; return ' '; });
    rest = rest.replace(/:[a-z-]+(\([^)]*\))?/gi, function () {
      classes++;
      return ' ';
    });
    rest.split(/[\s>+~]+/).forEach(function (part) {
      if (/^[a-zA-Z][\w-]*$/.test(part)) elements++;
    });
    return [ids, classes, elements];
  }

  function compareSpecificity(a, b) {
    for (var i = 0; i < 3; i++) {
      if (a[i] !== b[i]) return a[i] - b[i];
    }
    return 0;
  }

  var SHORTHAND_LONGHANDS = {
    padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'],
    margin: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'],
    background: ['background-color', 'background-image', 'background-size',
      'background-position', 'background-repeat'],
    border: ['border-width', 'border-style', 'border-color',
      'border-top-width', 'border-right-width', 'border-bottom-width',
      'border-left-width'],
    font: ['font-family', 'font-size', 'font-weight', 'font-style',
      'line-height'],
    flex: ['flex-grow', 'flex-shrink', 'flex-basis'],
    gap: ['row-gap', 'column-gap'],
    inset: ['top', 'right', 'bottom', 'left'],
    overflow: ['overflow-x', 'overflow-y']
  };

  /* Conflicting declarations (G4). Rules stay in cascade order; for
   * each property declared with differing values the winner is marked
   * only where determinable from origin, !important, specificity and
   * cascade order. Otherwise winner is null, the entry is labelled
   * Inferred, and every value is preserved. No silent winner-picking. */
  function conflictsOf(rules, inlineRecord) {
    var entries = [];
    (rules || []).forEach(function (rule) {
      Object.keys(rule.declarations).forEach(function (property) {
        entries.push({
          property: property,
          value: rule.declarations[property],
          selector: (rule.matched_selectors &&
            rule.matched_selectors.length === 1)
            ? rule.matched_selectors[0] : rule.selector,
          origin: rule.origin,
          important: !!(rule.important &&
            rule.important.indexOf(property) !== -1),
          media_queries: rule.media_queries || [],
          cascade_index: rule.cascade_index,
          layered: !!(rule.conditional_context &&
            rule.conditional_context.layers)
        });
      });
    });
    if (inlineRecord) {
      Object.keys(inlineRecord.declarations).forEach(function (property) {
        entries.push({
          property: property,
          value: inlineRecord.declarations[property],
          selector: 'inline style',
          origin: inlineRecord.origin || 'inline',
          important: !!(inlineRecord.important &&
            inlineRecord.important.indexOf(property) !== -1),
          media_queries: [],
          cascade_index: null,
          layered: false
        });
      });
    }

    function originRank(entry) {
      if (entry.important) {
        if (entry.origin === 'user-agent') return 40;
        if (entry.origin === 'inline') return 30;
        if (entry.origin === 'author') return 20;
        return null;
      }
      if (entry.origin === 'inline') return 10;
      if (entry.origin === 'author') return 5;
      if (entry.origin === 'user-agent') return 0;
      return null;
    }

    var byProperty = {};
    entries.forEach(function (entry) {
      byProperty[entry.property] = byProperty[entry.property] || [];
      byProperty[entry.property].push(entry);
    });

    var conflicts = [];
    Object.keys(byProperty).forEach(function (property) {
      var group = byProperty[property];
      var distinct = {};
      group.forEach(function (entry) { distinct[entry.value] = true; });
      if (group.length < 2 || Object.keys(distinct).length < 2) return;
      var winner = null;
      var reason = null;
      var ranks = group.map(originRank);
      if (ranks.indexOf(null) !== -1) {
        reason = 'A declaration has an origin (inspector, injected or ' +
          'unknown) whose cascade position cannot be determined here.';
      } else if (group.some(function (entry) { return entry.layered; })) {
        reason = 'A declaration sits in a cascade layer; layer order ' +
          'was not resolved, so no winner is claimed.';
      } else {
        var topRank = Math.max.apply(null, ranks);
        var top = group.filter(function (entry, i) {
          return ranks[i] === topRank;
        });
        if (top.length === 1) {
          winner = top[0];
          reason = 'Winner by origin and !important precedence.';
        } else {
          var specs = top.map(function (entry) {
            return entry.origin === 'inline'
              ? [Infinity, 0, 0] : specificityOf(entry.selector);
          });
          if (specs.indexOf(null) !== -1) {
            reason = 'Specificity of a competing selector could not ' +
              'be computed honestly (functional pseudo-class or ' +
              'selector list), so no winner is claimed.';
          } else {
            var best = top[0];
            var bestSpec = specs[0];
            var tied = false;
            for (var i = 1; i < top.length; i++) {
              var cmp = compareSpecificity(specs[i], bestSpec);
              if (cmp > 0) {
                best = top[i]; bestSpec = specs[i]; tied = false;
              } else if (cmp === 0) tied = true;
            }
            if (!tied) {
              winner = best;
              reason = 'Winner by selector specificity within the ' +
                'same origin and importance.';
            } else {
              var tiedTop = top.filter(function (entry, i) {
                return compareSpecificity(specs[i], bestSpec) === 0;
              });
              winner = tiedTop.reduce(function (later, entry) {
                var laterIndex = later.cascade_index === null
                  ? Infinity : later.cascade_index;
                var entryIndex = entry.cascade_index === null
                  ? Infinity : entry.cascade_index;
                return entryIndex > laterIndex ? entry : later;
              }, tiedTop[0]);
              reason = 'Equal origin, importance and specificity; ' +
                'winner by cascade order as reported by CDP.';
            }
          }
        }
      }
      var declarations = group.map(function (entry) {
        var out = {
          selector: entry.selector,
          origin: entry.origin,
          value: entry.value,
          media_queries: entry.media_queries,
          cascade_index: entry.cascade_index
        };
        if (entry.important) out.important = true;
        if (winner === entry) out.winner = true;
        return out;
      });
      conflicts.push({
        property: property,
        declarations: declarations,
        winner_index: winner ? group.indexOf(winner) : null,
        determinable: !!winner,
        evidence: 'Inferred',
        reason: reason
      });
    });

    /* Shorthand against longhand: the effective value depends on
     * declaration order inside each rule, which the stored records do
     * not fully preserve, so these are always Inferred conflicts with
     * both values kept. */
    Object.keys(SHORTHAND_LONGHANDS).forEach(function (shorthand) {
      if (!byProperty[shorthand]) return;
      var related = SHORTHAND_LONGHANDS[shorthand].filter(function (prop) {
        return byProperty[prop];
      });
      if (!related.length) return;
      var group = byProperty[shorthand].slice();
      related.forEach(function (prop) {
        byProperty[prop].forEach(function (entry) { group.push(entry); });
      });
      conflicts.push({
        property: shorthand,
        related_properties: related,
        declarations: group.map(function (entry) {
          var out = {
            property: entry.property,
            selector: entry.selector,
            origin: entry.origin,
            value: entry.value,
            media_queries: entry.media_queries,
            cascade_index: entry.cascade_index
          };
          if (entry.important) out.important = true;
          return out;
        }),
        winner_index: null,
        determinable: false,
        evidence: 'Inferred',
        reason: 'Shorthand and longhand declarations overlap; the ' +
          'effective value depends on in-rule declaration order, so ' +
          'no winner is claimed.'
      });
    });
    return conflicts;
  }

  function pickComputed(computedStyle, names) {
    var out = {};
    var byName = {};
    (computedStyle || []).forEach(function (p) { byName[p.name] = p.value; });
    names.forEach(function (n) {
      /* Computed state values follow section 27 too: a background
       * url() carrying a token is dropped, never stored (Q1/Q3). */
      if (byName[n] !== undefined && byName[n] !== '' &&
          !suspiciousDeclValue(String(byName[n]))) out[n] = byName[n];
    });
    return out;
  }

  function diffAgainst(base, values) {
    var out = {};
    Object.keys(values).forEach(function (k) {
      var baseVal = base ? (base[k] !== undefined ? base[k] : base[toCssName(k)]) : undefined;
      if (baseVal === undefined || String(baseVal) !== String(values[k])) out[k] = values[k];
    });
    return out;
  }
  function toCssName(snake) {
    return String(snake).replace(/_/g, '-');
  }

  /*
   * capture(tabId, blueprint, runInPage, opts)
   *   -> { nodes, authored, checked, failures, ... }
   * Mutates the blueprint: component.hifi entries, blueprint.hifi_capture,
   * evidence labels, confidence summary and limitations. Throws only
   * when the debugger cannot attach, tagging fails, or the user
   * cancels; in every case whatever was captured before the failure is
   * recorded honestly first (G5), forced pseudo-states are released,
   * tags are removed and the debugger is detached (G6).
   * opts: onProgress({type, phase:'debugger-hifi', nodes_done,
   * nodes_total}), isCancelled() checked per node.
   */
  async function capture(tabId, blueprint, runInPage, opts) {
    opts = opts || {};
    var entries = await runInPage(tabId, 'hifi-tag');
    if (!entries || !entries.length) {
      throw new Error('No elements could be tagged for the high-fidelity pass.');
    }
    var index = componentIndex(blueprint);
    var eligible = [];
    var coverageInfo = {
      tagged_entries: entries.length,
      entries_not_in_blueprint: 0,
      eligible_nodes: 0,
      targeted_nodes: 0,
      excluded_by_depth: 0,
      excluded_by_type: 0,
      excluded_shadow: 0,
      truncated_by_node_cap: 0,
      components_with_truncated_rules: 0,
      components_with_truncated_declarations: 0
    };
    entries.forEach(function (e) {
      var comp = index[e.id];
      if (!comp) { coverageInfo.entries_not_in_blueprint++; return; }
      if (e.shadow) {
        /* N1: shadow children are captured components, but CDP
         * DOM.querySelector from the document root cannot reach
         * inside a shadow root; authored rules for them stay
         * Not Detected instead of failing per node. */
        coverageInfo.excluded_shadow++;
        return;
      }
      if (e.depth > MAX_DEPTH) { coverageInfo.excluded_by_depth++; return; }
      var isRoot = e.depth === 0;
      if (isRoot || KEY_TYPES[comp.type] || FIELD_TAGS[e.tag]) {
        eligible.push({ entry: e, comp: comp });
      } else {
        coverageInfo.excluded_by_type++;
      }
    });
    coverageInfo.eligible_nodes = eligible.length;
    /* Owner order 2026-12-12: header/footer hover must be captured
     * even on long pages, so landmark interactive elements go
     * first under the node cap, then roots, then the rest in
     * capture order. Forced pseudo-state only, as before. */
    var zoneOf = index.__zoneOf || {};
    function targetRank(t) {
      var zone = zoneOf[t.comp.id];
      var interactive = INTERACTIVE_TYPES[t.comp.type] ||
        t.comp.type === 'icon' || FIELD_TAGS[t.entry.tag] ||
        t.entry.tag === 'a' || t.entry.tag === 'button';
      if (zone && interactive) return 0;
      if (zone) return 1;
      if (t.entry.depth === 0) return 2;
      return 3;
    }
    eligible = eligible.map(function (t, i) {
      return { t: t, i: i, rank: targetRank(t) };
    }).sort(function (a, b) {
      return a.rank - b.rank || a.i - b.i;
    }).map(function (x) { return x.t; });
    var sectionOf = index.__sectionOf || {};
    var sectionKeys = [];
    eligible.forEach(function (t) {
      var key = sectionOf[t.comp.id] || 'unknown';
      if (sectionKeys.indexOf(key) === -1) {
        sectionKeys.push(key);
      }
    });
    var globalCap = Math.min(MAX_NODES_GLOBAL_CEILING,
      Math.max(MAX_NODES,
        sectionKeys.length * MAX_NODES_PER_SECTION));
    coverageInfo.per_section_budget = MAX_NODES_PER_SECTION;
    coverageInfo.global_node_cap = globalCap;
    coverageInfo.sections_with_eligible_nodes =
      sectionKeys.length;
    /* Round-robin across sections: each section spends its
     * own budget before any section takes nodes beyond it,
     * so a long page cannot starve its last sections. */
    var buckets = {};
    sectionKeys.forEach(function (key) { buckets[key] = []; });
    eligible.forEach(function (t) {
      buckets[sectionOf[t.comp.id] || 'unknown'].push(t);
    });
    var targets = [];
    var targetedBySection = {};
    var round = 0;
    while (targets.length < globalCap) {
      var took = false;
      for (var bi = 0; bi < sectionKeys.length &&
          targets.length < globalCap; bi++) {
        var key2 = sectionKeys[bi];
        var bucket = buckets[key2];
        var taken = targetedBySection[key2] || 0;
        if (round < MAX_NODES_PER_SECTION &&
            taken < bucket.length) {
          targets.push(bucket[taken]);
          targetedBySection[key2] = taken + 1;
          took = true;
        }
      }
      round++;
      if (round >= MAX_NODES_PER_SECTION || !took) break;
    }
    /* Any remaining global room goes to leftover eligible
     * nodes in ranked order. */
    if (targets.length < globalCap) {
      eligible.forEach(function (t) {
        if (targets.length >= globalCap) return;
        if (targets.indexOf(t) === -1) targets.push(t);
      });
    }
    coverageInfo.targeted_by_section = targetedBySection;
    var truncatedTargets = eligible.filter(function (t) {
      return targets.indexOf(t) === -1;
    });
    coverageInfo.targeted_nodes = targets.length;
    coverageInfo.truncated_by_node_cap = truncatedTargets.length;
    /* Per-component truncation flag where the node cap cut an
     * otherwise eligible component (G3). */
    truncatedTargets.forEach(function (t) {
      t.comp.hifi = t.comp.hifi || {};
      t.comp.hifi.coverage = {
        targeted: false,
        truncated: true,
        reason: 'node-cap',
        note: 'Eligible for authored capture but cut by the ' +
          'per-section node budget (' +
          MAX_NODES_PER_SECTION + ' per section, global ' +
          'ceiling ' + globalCap +
          '); matched rules remain Not Detected.'
      };
    });

    var stats = {
      nodes: 0, failures: 0, authored: 0, checked: 0,
      checked_no_rules: 0, conflicts: 0
    };
    var forcedNodes = [];
    var attached = false;
    var cleanup = {
      pseudo_state_release_failures: 0,
      untagged: false,
      debugger_detached: false,
      emulation: 'not-used by this pass'
    };

    function saveHifi(comp, hifi) {
      var hasData = hifi.matched_rules || hifi.inline_style ||
        hifi.pseudo || hifi.hover || hifi.focus || hifi.active ||
        hifi.states || hifi.animation;
      comp.hifi = hifi;
      stats.checked++;
      if (hasData) stats.nodes++;
      if (hifi.conflicts) stats.conflicts += hifi.conflicts.length;
      if (hifi.coverage && hifi.coverage.rules_truncated) {
        coverageInfo.components_with_truncated_rules++;
      }
      if (hifi.coverage && hifi.coverage.declarations_truncated) {
        coverageInfo.components_with_truncated_declarations++;
      }
      /* Authored rules are Source evidence (Phase 1 C2/G5): replace
       * the base capture's Not Detected label on exactly the
       * components this pass filled. A checked component with no
       * matched design rules stays Not Detected with the checked
       * reason, because caps and the design-property filter mean
       * absence here is not proof no rule exists. */
      /* J2/K1 slots: hover/focus fill the component state slot;
       * authored pseudo rules are linked from the computed pseudo
       * record (full rules stay in hifi.pseudo, Source). */
      if (comp.detail && hifi.states) {
        /* O1: every state record says whether it was actually
         * tested; tested with no difference is an honest
         * no-difference record, not silence. */
        comp.detail.state = {
          hover: !!hifi.hover, focus: !!hifi.focus,
          active: !!hifi.active,
          tested: {
            hover: !!hifi.states.hover.tested,
            focus: !!hifi.states.focus.tested,
            active: !!hifi.states.active.tested
          },
          difference: {
            hover: !!hifi.hover, focus: !!hifi.focus,
            active: !!hifi.active
          },
          source: 'hifi'
        };
        if (comp.evidence) comp.evidence.state = 'Measured';
      }
      if (hifi.pseudo) {
        if (comp.evidence) comp.evidence.pseudo_authored = 'Source';
        ['before', 'after'].forEach(function (which) {
          if (comp.pseudo && comp.pseudo[which] && hifi.pseudo[which]) {
            comp.pseudo[which].authored_evidence = 'Source';
            comp.pseudo[which].authored_rules_count =
              hifi.pseudo[which].length;
          }
        });
      }
      if (comp.evidence) {
        if (hifi.matched_rules && hifi.matched_rules.length) {
          comp.evidence.authored_styles = 'Source';
          stats.authored++;
        } else {
          comp.evidence.authored_styles = {
            label: 'Not Detected',
            reason: 'High-fidelity pass checked this element; no ' +
              'matched author design rules were returned within the ' +
              'coverage caps and design-property filter.'
          };
          stats.checked_no_rules++;
        }
      }
    }

    var passError = null;
    try {
      await dbgAttach(tabId);
      attached = true;
      await dbg(tabId, 'DOM.enable', {});
      await dbg(tabId, 'CSS.enable', {});
      var doc = await dbg(tabId, 'DOM.getDocument', { depth: 1 });
      var rootNodeId = doc && doc.root && doc.root.nodeId;
      if (!rootNodeId) throw new Error('CDP returned no document root.');

      // Page level animation evidence, read once.
      var pageEvidence = {};
      try {
        var evalRes = await dbg(tabId, 'Runtime.evaluate', {
          expression: 'JSON.stringify({ gsap: (typeof window.gsap !== "undefined"), aos: (typeof window.AOS !== "undefined") })',
          returnByValue: true
        });
        if (evalRes && evalRes.result && evalRes.result.value) {
          pageEvidence = JSON.parse(evalRes.result.value);
        }
      } catch (e) { /* best effort */ }

      // data-aos attributes for all tagged elements, read once.
      var aosById = {};
      try {
        var aosRes = await dbg(tabId, 'Runtime.evaluate', {
          expression: '(function(){var out={};document.querySelectorAll("[data-pf-hifi]").forEach(function(el){var a=el.getAttribute("data-aos");if(a)out[el.getAttribute("data-pf-hifi")]={animation:a,duration:el.getAttribute("data-aos-duration")||"",delay:el.getAttribute("data-aos-delay")||"",easing:el.getAttribute("data-aos-easing")||""};});return JSON.stringify(out);})()',
          returnByValue: true
        });
        if (aosRes && aosRes.result && aosRes.result.value) {
          aosById = JSON.parse(aosRes.result.value);
        }
      } catch (e) { /* best effort */ }

      for (var i = 0; i < targets.length; i++) {
        if (opts.isCancelled && opts.isCancelled()) {
          var cancelErr = new Error('High-fidelity capture cancelled.');
          cancelErr.code = 'PF_CANCELLED';
          cancelErr.phase = 'debugger-hifi';
          throw cancelErr;
        }
        if (opts.onProgress && (i % 10 === 0 || i === targets.length - 1)) {
          opts.onProgress({
            type: 'PF_CAPTURE_PROGRESS', phase: 'debugger-hifi',
            nodes_done: i, nodes_total: targets.length
          });
        }
        var t = targets[i];
        var hifi = {};
        try {
          var found = await dbg(tabId, 'DOM.querySelector', {
            nodeId: rootNodeId,
            selector: '[data-pf-hifi="' + t.entry.id + '"]'
          });
          var nodeId = found && found.nodeId;
          if (!nodeId) { stats.failures++; continue; }

          var matched = await dbg(tabId, 'CSS.getMatchedStylesForNode', { nodeId: nodeId });
          var matchedRules = (matched && matched.matchedCSSRules) || [];
          var rules = [];
          var declMeta = {
            filtered: 0, redacted: 0, disabled: 0, implicit: 0, truncated: 0
          };
          var recordCount = 0;
          matchedRules.forEach(function (r, ruleIndex) {
            var f = filterRule(r, ruleIndex);
            if (f.meta) {
              Object.keys(declMeta).forEach(function (key) {
                declMeta[key] += f.meta[key] || 0;
              });
            }
            if (f.record) {
              recordCount++;
              if (rules.length < MAX_RULES_PER_NODE) rules.push(f.record);
            }
          });
          var rulesTruncated = recordCount > MAX_RULES_PER_NODE;
          if (rules.length) hifi.matched_rules = rules;

          var inline = inlineStyleRecord(matched && matched.inlineStyle,
            'inline');
          if (inline && inline.record) hifi.inline_style = inline.record;
          if (inline && inline.meta) {
            Object.keys(declMeta).forEach(function (key) {
              declMeta[key] += inline.meta[key] || 0;
            });
          }
          var attributesStyle = inlineStyleRecord(
            matched && matched.attributesStyle, 'attributes');
          if (attributesStyle && attributesStyle.record) {
            hifi.attributes_style = attributesStyle.record;
          }

          var conflicts = conflictsOf(rules, hifi.inline_style || null);
          if (conflicts.length) hifi.conflicts = conflicts;

          var pseudo = {};
          var pseudoTruncated = false;
          ((matched && matched.pseudoElements) || []).forEach(function (pe) {
            var prules = [];
            (pe.matches || []).forEach(function (r, ruleIndex) {
              var f = filterRule(r, ruleIndex);
              if (f.record && prules.length < MAX_RULES_PER_NODE) {
                prules.push(f.record);
              } else if (f.record) pseudoTruncated = true;
            });
            if (prules.length && (pe.pseudoType === 'before' || pe.pseudoType === 'after')) {
              pseudo[pe.pseudoType] = prules;
            }
          });
          if (Object.keys(pseudo).length) hifi.pseudo = pseudo;

          hifi.coverage = {
            targeted: true,
            matched_rules_returned: matchedRules.length,
            matched_rules_kept: rules.length
          };
          if (rulesTruncated) hifi.coverage.rules_truncated = true;
          if (pseudoTruncated) hifi.coverage.pseudo_rules_truncated = true;
          if (declMeta.truncated) {
            hifi.coverage.declarations_truncated = true;
            hifi.coverage.declarations_truncated_count = declMeta.truncated;
          }
          if (declMeta.filtered) {
            hifi.coverage.filtered_declarations = declMeta.filtered;
          }
          if (declMeta.redacted) {
            hifi.coverage.redacted_declarations = declMeta.redacted;
          }
          if (declMeta.disabled) {
            hifi.coverage.disabled_declarations = declMeta.disabled;
          }
          if (declMeta.implicit) {
            hifi.coverage.implicit_declarations = declMeta.implicit;
          }

          var computedRes = await dbg(tabId, 'CSS.getComputedStyleForNode', { nodeId: nodeId });
          var anim = pickComputed(computedRes && computedRes.computedStyle, ANIM_PROPS);
          var hasAnim = (anim['animation-name'] && anim['animation-name'] !== 'none') ||
            (anim['transition-property'] && anim['transition-property'] !== 'all' && anim['transition-duration'] && anim['transition-duration'] !== '0s');
          var aos = aosById[t.entry.id];
          if (hasAnim || aos || pageEvidence.gsap) {
            hifi.animation = anim;
            if (aos) hifi.animation.aos = aos;
            if (pageEvidence.gsap) hifi.animation.gsap_present_on_page = true;
            if (pageEvidence.aos) hifi.animation.aos_library_present = true;
          }

          var interactive = INTERACTIVE_TYPES[t.comp.type] || FIELD_TAGS[t.entry.tag] ||
            t.entry.tag === 'a' || t.entry.tag === 'button';
          if (interactive) {
            /* O1: hover, focus (focusable tags) and active forced
             * via CDP only; no click is ever dispatched. Each
             * forced state is released in its own finally block
             * (G6); a failed release keeps the node in forcedNodes
             * for the pass-level retry. Tested/no-difference is
             * recorded per state. */
            hifi.states = {
              hover: { tested: false, difference: null },
              focus: { tested: false, difference: null },
              active: { tested: false, difference: null }
            };
            var forceState = async function (name, props) {
              await dbg(tabId, 'CSS.forcePseudoState',
                { nodeId: nodeId, forcedPseudoClasses: [name] });
              forcedNodes.push(nodeId);
              try {
                var res = await dbg(tabId, 'CSS.getComputedStyleForNode',
                  { nodeId: nodeId });
                var vals = pickComputed(res && res.computedStyle, props);
                var diff = diffAgainst(t.comp.styles || {}, vals);
                hifi.states[name] = {
                  tested: true,
                  difference: Object.keys(diff).length ? diff : null,
                  note: Object.keys(diff).length
                    ? 'Forced :' + name + ' differs from base computed styles.'
                    : 'Forced :' + name + ' tested; no difference in the compared properties.'
                };
                if (Object.keys(diff).length) hifi[name] = diff;
              } finally {
                try {
                  await dbg(tabId, 'CSS.forcePseudoState',
                    { nodeId: nodeId, forcedPseudoClasses: [] });
                  forcedNodes.splice(forcedNodes.indexOf(nodeId), 1);
                } catch (releaseErr) { /* retried in the pass finally */ }
              }
            };
            await forceState('hover', HOVER_PROPS);
            if (t.entry.tag === 'a' || t.entry.tag === 'button' || FIELD_TAGS[t.entry.tag]) {
              await forceState('focus', HOVER_PROPS.concat(
                ['outline-color', 'outline-width', 'outline-style',
                 'border-top-color']));
            }
            await forceState('active', HOVER_PROPS);
          }
          /* O4: keyframe names from matched authored rules (Source),
           * widening the computed animation evidence. */
          var keyframeNames = [];
          rules.forEach(function (rule) {
            var decls = rule.declarations || {};
            ['animation-name', 'animation'].forEach(function (prop) {
              if (!decls[prop]) return;
              String(decls[prop]).split(',').forEach(function (part) {
                var name = prop === 'animation-name'
                  ? part.trim() : part.trim().split(/\s+/)[0];
                if (name && name !== 'none' &&
                    keyframeNames.indexOf(name) === -1) {
                  keyframeNames.push(name);
                }
              });
            });
          });
          if (keyframeNames.length) {
            hifi.animation = hifi.animation || {};
            hifi.animation.keyframe_names = keyframeNames;
            hifi.animation.keyframe_names_evidence = 'Source';
          }
          saveHifi(t.comp, hifi);
        } catch (nodeErr) {
          stats.failures++;
          /* Keep whatever this node yielded before the failure
           * (matched rules, coverage) instead of discarding it. */
          if (hifi.matched_rules || hifi.coverage) saveHifi(t.comp, hifi);
        }
      }
    } catch (err) {
      passError = err;
    } finally {
      // Always release forced pseudo states, untag and detach (G6).
      if (attached) {
        for (var j = 0; j < forcedNodes.length; j++) {
          try {
            await dbg(tabId, 'CSS.forcePseudoState', { nodeId: forcedNodes[j], forcedPseudoClasses: [] });
          } catch (e) { cleanup.pseudo_state_release_failures++; }
        }
      }
      try {
        await runInPage(tabId, 'hifi-untag');
        cleanup.untagged = true;
      } catch (e) { /* best effort, recorded in cleanup.untagged */ }
      if (attached) {
        await dbgDetach(tabId);
        cleanup.debugger_detached = true;
      }
    }

    /* Keep capture_environment, the confidence summary and the Not
     * Detected records matching reality after this pass (Phase 1
     * C5/C6, G5), including a partial or failed pass: authored-css
     * count drops by exactly the components filled with matched
     * rules, and by_label is recomputed from the evidence entries. */
    var status = !passError ? 'captured'
      : (passError.code === 'PF_CANCELLED' ? 'cancelled' : 'failed');
    if (blueprint.capture_environment) {
      blueprint.capture_environment.high_fidelity =
        status === 'captured' ? 'captured' : 'failed';
    }
    var summary = blueprint.confidence_summary;
    if (summary && summary.overall && summary.overall.by_label &&
        stats.authored) {
      var records = [];
      if (blueprint.header) records.push(blueprint.header);
      ((blueprint.pages && blueprint.pages[0] &&
        blueprint.pages[0].sections) || []).forEach(function (section) {
        records.push(section);
      });
      if (blueprint.footer) records.push(blueprint.footer);
      var overall = { 'Source': 0, 'Measured': 0, 'Inferred': 0, 'Not Detected': 0 };
      function countInto(evidence, counts) {
        if (!evidence) return;
        Object.keys(evidence).forEach(function (key) {
          var entry = evidence[key];
          var label = typeof entry === 'string' ? entry : entry && entry.label;
          if (label && counts[label] !== undefined) counts[label]++;
        });
      }
      var perSectionById = {};
      (summary.per_section || []).forEach(function (entry) {
        perSectionById[entry.section_id] = entry;
      });
      records.forEach(function (record) {
        var counts = { 'Source': 0, 'Measured': 0, 'Inferred': 0, 'Not Detected': 0 };
        countInto(record.evidence, counts);
        (function walk(comp) {
          countInto(comp.evidence, counts);
          (comp.children || []).forEach(walk);
        })(record.root);
        Object.keys(overall).forEach(function (label) {
          overall[label] += counts[label];
        });
        if (perSectionById[record.id]) {
          perSectionById[record.id].by_label = counts;
        }
      });
      summary.overall.by_label = overall;
    }
    if (summary && Array.isArray(summary.not_detected)) {
      summary.not_detected = summary.not_detected.filter(function (rec) {
        if (rec.kind === 'authored-css' && stats.authored) {
          rec.count = Math.max(0, (rec.count || 0) - stats.authored);
          if (rec.count === 0) return false;
          rec.partially_resolved = true;
        }
        if (rec.kind === 'interaction-states' && stats.nodes) {
          rec.partially_resolved = true;
          rec.reason = 'Hover, focus and active states were forced and ' +
            'tested for key elements by the high-fidelity pass; open/' +
            'activated behaviour and other elements remain Not Detected.';
        }
        return true;
      });
    }
    /* O1/O4: reflect tested states and authored keyframe names in
     * the interactions inventory so it matches reality after this
     * pass. Counts are recomputed from component hifi.states. */
    if (blueprint.interactions &&
        blueprint.interactions.status === 'captured') {
      var stateCounts = { hover: 0, focus: 0, active: 0 };
      var authoredKeyframes = [];
      var allRecords = [];
      if (blueprint.header) allRecords.push(blueprint.header);
      ((blueprint.pages && blueprint.pages[0] &&
        blueprint.pages[0].sections) || []).forEach(function (section) {
        allRecords.push(section);
      });
      if (blueprint.footer) allRecords.push(blueprint.footer);
      allRecords.forEach(function (record) {
        (function walk(comp) {
          if (comp.hifi && comp.hifi.states) {
            ['hover', 'focus', 'active'].forEach(function (name) {
              if (comp.hifi.states[name] &&
                  comp.hifi.states[name].tested) stateCounts[name]++;
            });
          }
          if (comp.hifi && comp.hifi.animation &&
              comp.hifi.animation.keyframe_names) {
            comp.hifi.animation.keyframe_names.forEach(function (name) {
              if (authoredKeyframes.indexOf(name) === -1) {
                authoredKeyframes.push(name);
              }
            });
          }
          (comp.children || []).forEach(walk);
        })(record.root);
      });
      if (blueprint.interactions.state_capture) {
        ['hover', 'focus', 'active'].forEach(function (name) {
          if (stateCounts[name] > 0) {
            blueprint.interactions.state_capture[name] = {
              tested: true,
              tested_count: stateCounts[name],
              evidence: 'Measured',
              reason: 'Forced :' + name + ' via CDP for ' +
                stateCounts[name] + ' key elements; per-component ' +
                'tested/no-difference records are in component.hifi.states.'
            };
          }
        });
      }
      if (authoredKeyframes.length) {
        blueprint.interactions.authored_keyframes = {
          label: 'Source',
          names: authoredKeyframes,
          reason: 'Keyframe names from matched authored rules (high-fidelity pass).'
        };
        authoredKeyframes.forEach(function (name) {
          if (blueprint.interactions.keyframe_names.indexOf(name) === -1) {
            blueprint.interactions.keyframe_names.push(name);
          }
        });
      }
    }
    blueprint.hifi_capture = {
      status: status,
      nodes_with_hifi: stats.nodes,
      nodes_checked: stats.checked,
      nodes_with_authored_rules: stats.authored,
      nodes_checked_no_rules: stats.checked_no_rules,
      conflicts_recorded: stats.conflicts,
      failures: stats.failures,
      targets: targets.length,
      coverage: Object.assign({ policy: COVERAGE_POLICY }, coverageInfo),
      cleanup: cleanup,
      note: 'Matched rules in cascade order with selector, origin and ' +
        'media-query context, inline style, conflicts, pseudo-element ' +
        'styles, hover, focus and active values and animation evidence ' +
        'captured through CDP (DOM and CSS domains). Authored values ' +
        'are Source; computed styles remain Measured and are never ' +
        'presented as authored declarations.'
    };
    if (passError) {
      blueprint.hifi_capture.error = passError.message;
    }
    blueprint.limitations = (blueprint.limitations || []).filter(function (l) {
      return stats.nodes === 0 ||
        l.indexOf('No hover or focus state capture yet') !== 0;
    });
    if (stats.nodes) {
      blueprint.limitations.push('High-fidelity capture: matched author rules, pseudo-element styles, hover, focus and active values were captured for ' +
        stats.nodes + ' key elements; exact authored units (%, vw, clamp()) are preserved in those rules.');
    }
    if (coverageInfo.truncated_by_node_cap) {
      blueprint.limitations.push('High-fidelity capture: ' +
        coverageInfo.truncated_by_node_cap +
        ' eligible elements were cut by the per-section ' +
        'node budget (' + MAX_NODES_PER_SECTION +
        ' per section) and keep computed styles plus ' +
        'inline style only; ' +
        'each is flagged in component.hifi.coverage.');
    }
    if (stats.failures) {
      blueprint.limitations.push('High-fidelity capture: ' + stats.failures +
        ' elements could not be read through CDP and keep computed styles only.');
    }
    if (passError && status !== 'cancelled') {
      blueprint.limitations.push('High-fidelity capture ' + status + ': ' +
        passError.message + ' The Blueprint keeps the base capture ' +
        '(computed styles, inline style attributes, geometry and ' +
        'layout) plus any authored rules captured before the failure; ' +
        'remaining matched authored rules stay Not Detected.');
    }
    /* Group R QA refresh: unknowns check now sees authored
     * evidence filled (or still Not Detected) after this pass. */
    if (root && root.PixelForgeCaptureQa) {
      root.PixelForgeCaptureQa.applyCaptureQa(blueprint);
    }
    if (passError) throw passError;
    return stats;
  }

  var PixelForgeHiFi = {
    capture: capture,
    MAX_NODES: MAX_NODES,
    MAX_NODES_PER_SECTION: MAX_NODES_PER_SECTION,
    MAX_NODES_GLOBAL_CEILING: MAX_NODES_GLOBAL_CEILING,
    MAX_DEPTH: MAX_DEPTH,
    MAX_RULES_PER_NODE: MAX_RULES_PER_NODE,
    MAX_DECLS_PER_RULE: MAX_DECLS_PER_RULE,
    COVERAGE_POLICY: COVERAGE_POLICY,
    filterRule: filterRule,
    conflictsOf: conflictsOf,
    specificityOf: specificityOf,
    suspiciousDeclValue: suspiciousDeclValue
  };
  root.PixelForgeHiFi = PixelForgeHiFi;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeHiFi;
  }
})(typeof window !== 'undefined' ? window : globalThis);

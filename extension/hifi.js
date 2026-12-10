/*
 * PixelForge: high-fidelity capture (optional, popup context).
 *
 * When the popup's High-fidelity toggle is on, Capture Page runs this pass
 * after the normal capture and the responsive passes. It attaches the
 * Chrome debugger again and uses the CDP DOM and CSS domains against the
 * section roots and their key children (headings, buttons, images, links,
 * form fields):
 *
 *   - CSS.getMatchedStylesForNode records the matched author rules
 *     (selector text plus declared values), so exact authored units
 *     (%, vw, clamp(), calc()) survive instead of only computed pixels.
 *     ::before and ::after matched styles are read from the same call.
 *   - CSS.forcePseudoState captures :hover (and :focus where relevant)
 *     computed values for interactive elements; every forced state is
 *     cleared again, always, in a finally block.
 *   - Animation evidence: computed animation and transition properties,
 *     data-aos attributes, and whether window.gsap exists.
 *
 * Findings land on each component as component.hifi = { matched_rules,
 * pseudo, hover, focus, animation }. Node count and depth are capped.
 * Any CDP failure keeps the normal capture and adds a limitation note;
 * this pass never fails a capture. Form values, passwords and tokens are
 * never read (the pass only reads styles and two data-aos attributes).
 *
 * Loaded by popup.html. Uses chrome.debugger directly so it stays
 * independent of responsive.js.
 */
(function (root) {
  'use strict';

  var MAX_NODES = 120;
  var MAX_DEPTH = 5;
  var MAX_RULES_PER_NODE = 12;
  var MAX_DECLS_PER_RULE = 24;

  var MAIN_PROP_PREFIXES = ['font-', 'line-height', 'letter-spacing', 'word-spacing',
    'text-', 'color', 'background', 'padding', 'margin', 'border', 'box-shadow',
    'width', 'height', 'max-', 'min-', 'display', 'position', 'flex', 'gap',
    'row-gap', 'column-gap', 'justify-content', 'align-', 'opacity', 'transform',
    'object-', 'backdrop-filter', 'clip-path', 'overflow', 'z-index', 'cursor'];
  var HOVER_PROPS = ['color', 'background-color', 'background-image', 'border-top-color',
    'border-bottom-color', 'box-shadow', 'text-shadow', 'transform', 'opacity',
    'text-decoration-line', 'font-weight'];
  var ANIM_PROPS = ['animation-name', 'animation-duration', 'animation-timing-function',
    'animation-delay', 'animation-iteration-count', 'transition-property',
    'transition-duration', 'transition-timing-function', 'transition-delay'];
  var INTERACTIVE_TYPES = { button: 1, link: 1, form: 1 };
  var KEY_TYPES = { heading: 1, button: 1, link: 1, image: 1, form: 1, video: 1 };
  var FIELD_TAGS = { input: 1, select: 1, textarea: 1 };

  function isMainProp(name) {
    for (var i = 0; i < MAIN_PROP_PREFIXES.length; i++) {
      if (name.indexOf(MAIN_PROP_PREFIXES[i]) === 0) return true;
    }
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
    function add(record) {
      if (record && record.root) walkComp(record.root, function (c) { index[c.id] = c; });
    }
    add(blueprint.header);
    var sections = (blueprint.pages && blueprint.pages[0] && blueprint.pages[0].sections) || [];
    sections.forEach(add);
    add(blueprint.footer);
    return index;
  }

  function filterRule(rule) {
    if (!rule || !rule.rule) return null;
    var style = rule.rule.style || {};
    var decls = {};
    var props = style.cssProperties || [];
    var kept = 0;
    for (var i = 0; i < props.length && kept < MAX_DECLS_PER_RULE; i++) {
      var p = props[i];
      if (!p.name || p.value === undefined || p.value === '') continue;
      if (!isMainProp(p.name)) continue;
      if (p.disabled) continue;
      decls[p.name] = p.value;
      kept++;
    }
    if (!Object.keys(decls).length) return null;
    return {
      selector: (rule.rule.selectorList && rule.rule.selectorList.text) || '',
      declarations: decls
    };
  }

  function pickComputed(computedStyle, names) {
    var out = {};
    var byName = {};
    (computedStyle || []).forEach(function (p) { byName[p.name] = p.value; });
    names.forEach(function (n) {
      if (byName[n] !== undefined && byName[n] !== '') out[n] = byName[n];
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
   * capture(tabId, blueprint, runInPage) -> { nodes, failures }
   * Mutates the blueprint: component.hifi entries, blueprint.hifi_capture,
   * and a limitation note when anything failed. Throws only when the
   * debugger cannot attach at all (the caller then notes the limitation).
   */
  async function capture(tabId, blueprint, runInPage) {
    var entries = await runInPage(tabId, 'hifi-tag');
    if (!entries || !entries.length) {
      throw new Error('No elements could be tagged for the high-fidelity pass.');
    }
    var index = componentIndex(blueprint);
    var targets = [];
    entries.forEach(function (e) {
      var comp = index[e.id];
      if (!comp) return;
      if (e.depth > MAX_DEPTH) return;
      var isRoot = e.depth === 0;
      if (isRoot || KEY_TYPES[comp.type] || FIELD_TAGS[e.tag]) {
        targets.push({ entry: e, comp: comp });
      }
    });
    targets = targets.slice(0, MAX_NODES);

    var stats = { nodes: 0, failures: 0 };
    var forcedNodes = [];
    var attached = false;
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
        var t = targets[i];
        try {
          var found = await dbg(tabId, 'DOM.querySelector', {
            nodeId: rootNodeId,
            selector: '[data-pf-hifi="' + t.entry.id + '"]'
          });
          var nodeId = found && found.nodeId;
          if (!nodeId) { stats.failures++; continue; }
          var hifi = {};

          var matched = await dbg(tabId, 'CSS.getMatchedStylesForNode', { nodeId: nodeId });
          var rules = [];
          ((matched && matched.matchedCSSRules) || []).forEach(function (r) {
            var f = filterRule(r);
            if (f && rules.length < MAX_RULES_PER_NODE) rules.push(f);
          });
          if (rules.length) hifi.matched_rules = rules;

          var pseudo = {};
          ((matched && matched.pseudoElements) || []).forEach(function (pe) {
            var prules = [];
            (pe.matches || []).forEach(function (r) {
              var f = filterRule(r);
              if (f && prules.length < MAX_RULES_PER_NODE) prules.push(f);
            });
            if (prules.length && (pe.pseudoType === 'before' || pe.pseudoType === 'after')) {
              pseudo[pe.pseudoType] = prules;
            }
          });
          if (Object.keys(pseudo).length) hifi.pseudo = pseudo;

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
            await dbg(tabId, 'CSS.forcePseudoState', { nodeId: nodeId, forcedPseudoClasses: ['hover'] });
            forcedNodes.push(nodeId);
            var hoverRes = await dbg(tabId, 'CSS.getComputedStyleForNode', { nodeId: nodeId });
            var hoverVals = pickComputed(hoverRes && hoverRes.computedStyle, HOVER_PROPS);
            var hoverDiff = diffAgainst(t.comp.styles || {}, hoverVals);
            if (Object.keys(hoverDiff).length) hifi.hover = hoverDiff;
            await dbg(tabId, 'CSS.forcePseudoState', { nodeId: nodeId, forcedPseudoClasses: [] });
            forcedNodes.pop();

            if (t.entry.tag === 'a' || t.entry.tag === 'button' || FIELD_TAGS[t.entry.tag]) {
              await dbg(tabId, 'CSS.forcePseudoState', { nodeId: nodeId, forcedPseudoClasses: ['focus'] });
              forcedNodes.push(nodeId);
              var focusRes = await dbg(tabId, 'CSS.getComputedStyleForNode', { nodeId: nodeId });
              var focusVals = pickComputed(focusRes && focusRes.computedStyle, HOVER_PROPS.concat(['outline-color', 'outline-width', 'outline-style', 'border-top-color']));
              var focusDiff = diffAgainst(t.comp.styles || {}, focusVals);
              if (Object.keys(focusDiff).length) hifi.focus = focusDiff;
              await dbg(tabId, 'CSS.forcePseudoState', { nodeId: nodeId, forcedPseudoClasses: [] });
              forcedNodes.pop();
            }
          }

          if (Object.keys(hifi).length) {
            t.comp.hifi = hifi;
            stats.nodes++;
          }
        } catch (nodeErr) {
          stats.failures++;
        }
      }
    } finally {
      // Always release forced pseudo states, untag and detach.
      if (attached) {
        for (var j = 0; j < forcedNodes.length; j++) {
          try {
            await dbg(tabId, 'CSS.forcePseudoState', { nodeId: forcedNodes[j], forcedPseudoClasses: [] });
          } catch (e) { /* best effort */ }
        }
      }
      try { await runInPage(tabId, 'hifi-untag'); } catch (e) { /* best effort */ }
      if (attached) await dbgDetach(tabId);
    }

    blueprint.hifi_capture = {
      nodes_with_hifi: stats.nodes,
      failures: stats.failures,
      targets: targets.length,
      note: 'Matched author rules, pseudo-element styles, hover and focus values and animation evidence captured through CDP (DOM and CSS domains).'
    };
    blueprint.limitations = (blueprint.limitations || []).filter(function (l) {
      return l.indexOf('No hover or focus state capture yet') !== 0;
    });
    if (stats.nodes) {
      blueprint.limitations.push('High-fidelity capture: matched author rules, pseudo-element styles, hover and focus values were captured for ' +
        stats.nodes + ' key elements; exact authored units (%, vw, clamp()) are preserved in those rules.');
    }
    if (stats.failures) {
      blueprint.limitations.push('High-fidelity capture: ' + stats.failures +
        ' elements could not be read through CDP and keep computed styles only.');
    }
    return stats;
  }

  var PixelForgeHiFi = { capture: capture, MAX_NODES: MAX_NODES, MAX_DEPTH: MAX_DEPTH };
  root.PixelForgeHiFi = PixelForgeHiFi;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeHiFi;
  }
})(typeof window !== 'undefined' ? window : globalThis);

'use strict';
/*
 * Hand-rolled minimal DOM stub for PixelForge capture tests (Phase 1, A1/A3).
 *
 * Owner decision D4: lightweight hand-rolled test approach, no heavy
 * installs, no new runtime dependency. This stub implements ONLY the DOM
 * surface extension/content/capture.js actually touches:
 *   tagName, children, childNodes (text nodes), textContent,
 *   get/set/removeAttribute, querySelector(All) for the selector shapes
 *   capture.js uses, closest('label'), getBoundingClientRect, required,
 *   currentSrc, and a getComputedStyle stand-in fed from per-element
 *   fabricated style maps.
 *
 * It is NOT a browser: no layout, no CSS cascade, no rendering. Geometry
 * and computed styles are whatever the test fabricates. Anything that
 * depends on real Chrome behaviour stays LV until the Group T protocol.
 */

var DEFAULT_STYLES = {
  display: 'block',
  position: 'static',
  visibility: 'visible',
  width: '100px',
  height: '20px',
  margin: '0px',
  padding: '0px',
  'margin-top': '0px', 'margin-right': '0px',
  'margin-bottom': '0px', 'margin-left': '0px',
  'padding-top': '0px', 'padding-right': '0px',
  'padding-bottom': '0px', 'padding-left': '0px',
  gap: 'normal', 'row-gap': 'normal', 'column-gap': 'normal',
  'flex-direction': 'row',
  'justify-content': 'normal',
  'align-items': 'normal',
  'background-color': 'rgba(0, 0, 0, 0)',
  'background-image': 'none',
  color: 'rgb(0, 0, 0)',
  'font-family': 'Arial, sans-serif',
  'font-size': '16px',
  'font-weight': '400',
  'line-height': 'normal',
  'letter-spacing': 'normal',
  'text-align': 'start',
  'border-top-width': '0px', 'border-right-width': '0px',
  'border-bottom-width': '0px', 'border-left-width': '0px',
  'border-top-style': 'none', 'border-right-style': 'none',
  'border-bottom-style': 'none', 'border-left-style': 'none',
  'border-top-color': 'rgb(0, 0, 0)', 'border-right-color': 'rgb(0, 0, 0)',
  'border-bottom-color': 'rgb(0, 0, 0)', 'border-left-color': 'rgb(0, 0, 0)',
  'border-radius': '0px',
  'box-shadow': 'none',
  'object-fit': 'fill', 'aspect-ratio': 'auto',
  '-webkit-line-clamp': 'none', 'line-clamp': 'none',
  'text-overflow': 'clip',
  'object-position': '50% 50%',
  opacity: '1',
  'z-index': 'auto',
  overflow: 'visible',
  transform: 'none',
  content: 'none',
  /* Group F expanded computed set: fabricated browser-like defaults so
   * stylesOf returns every STYLE_PROP, as a real browser would. */
  'min-width': '0px', 'max-width': 'none',
  'min-height': '0px', 'max-height': 'none',
  top: 'auto', right: 'auto', bottom: 'auto', left: 'auto',
  float: 'none', clear: 'none',
  'flex-wrap': 'nowrap', 'flex-grow': '0', 'flex-shrink': '1',
  'flex-basis': 'auto', order: '0',
  'align-self': 'auto', 'justify-self': 'auto', 'justify-items': 'normal',
  'align-content': 'normal',
  'grid-template-columns': 'none', 'grid-template-rows': 'none',
  'grid-template-areas': 'none', 'grid-auto-flow': 'row',
  'background-size': 'auto', 'background-position': '0% 0%',
  'background-repeat': 'repeat', 'background-attachment': 'scroll',
  'background-blend-mode': 'normal', 'background-clip': 'border-box',
  'background-origin': 'padding-box',
  'font-style': 'normal', 'word-spacing': 'normal',
  'text-transform': 'none', 'text-decoration-line': 'none',
  'text-indent': '0px', 'text-shadow': 'none',
  'white-space': 'normal', 'vertical-align': 'baseline',
  'border-top-left-radius': '0px', 'border-top-right-radius': '0px',
  'border-bottom-right-radius': '0px', 'border-bottom-left-radius': '0px',
  'box-sizing': 'content-box',
  'overflow-x': 'visible', 'overflow-y': 'visible',
  filter: 'none', 'clip-path': 'none', 'mask-image': 'none',
  'border-image-source': 'none', 'list-style-image': 'none',
  cursor: 'auto',
  'transition-property': 'all', 'transition-duration': '0s',
  'transition-timing-function': 'ease', 'transition-delay': '0s',
  'animation-name': 'none', 'animation-duration': '0s',
  'animation-timing-function': 'ease', 'animation-delay': '0s',
  'animation-iteration-count': '1',
  'scroll-snap-type': 'none', 'scroll-snap-align': 'none',
  'scroll-behavior': 'auto', 'touch-action': 'auto',
  'overscroll-behavior-x': 'auto',
  /* PF7-047 measurement hardening computed props. */
  'grid-auto-columns': 'auto', 'grid-auto-rows': 'auto',
  flex: '0 1 auto', inset: 'auto', 'transform-origin': '50% 50%',
  'backdrop-filter': 'none', 'mix-blend-mode': 'normal',
  'outline-width': '0px', 'outline-style': 'none',
  'outline-color': 'rgb(0, 0, 0)', 'outline-offset': '0px',
  'border-image-slice': '100%', 'font-feature-settings': 'normal',
  'text-wrap': 'wrap',
  /* PF7-050 icon paint defaults. */
  fill: 'rgb(0, 0, 0)', stroke: 'none',
  'stroke-width': '1px', 'stroke-linecap': 'butt',
  'stroke-linejoin': 'miter', 'fill-opacity': '1',
  'stroke-opacity': '1'
};

function camel(prop) {
  return prop.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); });
}

function computedStyleFor(el, pseudo) {
  var map = {};
  var source = pseudo
    ? Object.assign({}, DEFAULT_STYLES, (el._pseudo && el._pseudo[pseudo]) || {})
    : Object.assign({}, DEFAULT_STYLES, el._styles || {});
  Object.keys(source).forEach(function (prop) {
    map[prop] = source[prop];
    map[camel(prop)] = source[prop];
  });
  map.getPropertyValue = function (prop) {
    return Object.prototype.hasOwnProperty.call(source, prop) ? source[prop] : '';
  };
  return map;
}

/* Selector support: comma lists of simple selectors made of an optional
 * tag name plus [attr], [attr="value"] and :not([attr]) parts, plus
 * (Phase 2 Groups E/F) selector-evidence paths: "body > section#id >
 * div:nth-of-type(2)" segments with #id, .class and :nth-of-type(n),
 * and the universal selector for the sticky/fixed scan. Anything
 * richer throws so a new capture selector fails loudly here instead
 * of silently matching nothing. */
function parseSimpleSelector(text) {
  var rest = text.trim();
  var parsed = { tag: null, attrs: [], notAttrs: [], id: null,
    classes: [], nthOfType: null };
  var tagMatch = rest.match(/^(\*|[a-zA-Z][a-zA-Z0-9-]*)/);
  if (tagMatch) {
    parsed.tag = tagMatch[1] === '*' ? '*' : tagMatch[1].toUpperCase();
    rest = rest.slice(tagMatch[0].length);
  }
  while (rest.length) {
    var m;
    if ((m = rest.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/))) {
      parsed.attrs.push({ name: m[1], value: m[2] });
      rest = rest.slice(m[0].length);
    } else if ((m = rest.match(/^:not\(\[([a-zA-Z0-9_-]+)\]\)/))) {
      parsed.notAttrs.push(m[1]);
      rest = rest.slice(m[0].length);
    } else if ((m = rest.match(/^#([a-zA-Z0-9_-]+)/))) {
      parsed.id = m[1];
      rest = rest.slice(m[0].length);
    } else if ((m = rest.match(/^\.([a-zA-Z0-9_-]+)/))) {
      parsed.classes.push(m[1]);
      rest = rest.slice(m[0].length);
    } else if ((m = rest.match(/^:nth-of-type\((\d+)\)/))) {
      parsed.nthOfType = Number(m[1]);
      rest = rest.slice(m[0].length);
    } else {
      throw new Error('dom-stub: unsupported selector part "' + rest + '" in "' + text + '"');
    }
  }
  return parsed;
}

function matchesSimple(el, parsed) {
  if (!el || !el.tagName) return false;
  if (parsed.tag && parsed.tag !== '*' && el.tagName !== parsed.tag) return false;
  if (parsed.id && el.getAttribute('id') !== parsed.id) return false;
  var classAttr = el.getAttribute('class') || '';
  var classes = classAttr.split(/\s+/).filter(Boolean);
  for (var c = 0; c < parsed.classes.length; c++) {
    if (classes.indexOf(parsed.classes[c]) === -1) return false;
  }
  for (var i = 0; i < parsed.attrs.length; i++) {
    var actual = el.getAttribute(parsed.attrs[i].name);
    if (actual === null) return false;
    if (parsed.attrs[i].value !== undefined && actual !== parsed.attrs[i].value) return false;
  }
  for (var j = 0; j < parsed.notAttrs.length; j++) {
    if (el.getAttribute(parsed.notAttrs[j]) !== null) return false;
  }
  if (parsed.nthOfType !== null) {
    var parent = el.parentNode;
    if (!parent || !parent.children) return false;
    var same = parent.children.filter(function (kid) {
      return kid.tagName === el.tagName;
    });
    if (same.indexOf(el) + 1 !== parsed.nthOfType) return false;
  }
  return true;
}

function matchesSelector(el, selector) {
  return selector.split(',').some(function (part) {
    var segments = part.split('>').map(function (s) {
      return parseSimpleSelector(s);
    });
    if (!matchesSimple(el, segments[segments.length - 1])) return false;
    var node = el.parentNode;
    for (var i = segments.length - 2; i >= 0; i--) {
      while (node && node.tagName && !matchesSimple(node, segments[i])) {
        node = node.parentNode;
      }
      if (!node || !node.tagName) return false;
      node = node.parentNode;
    }
    return true;
  });
}

function descendants(el, out) {
  out = out || [];
  el.children.forEach(function (child) {
    out.push(child);
    descendants(child, out);
  });
  return out;
}

function StubElement(tag, opts, children) {
  opts = opts || {};
  this.tagName = String(tag).toUpperCase();
  this._attrs = Object.assign({}, opts.attrs || {});
  this._styles = opts.styles || {};
  this._pseudo = opts.pseudo || null;
  this._pseudoError = opts.pseudoError || null;
  this._rect = Object.assign(
    { left: 0, top: 0, width: 100, height: 20 }, opts.rect || {});
  this.required = !!opts.required;
  this.currentSrc = opts.currentSrc || '';
  /* Fabricated element properties (naturalWidth, videoWidth, ...). */
  Object.assign(this, opts.props || {});
  this.parentNode = null;
  this.style = {};
  this.childNodes = [];
  var self = this;
  (children || []).forEach(function (child) { self.appendChild(child); });
  /* Open shadow root (Group N): opts.shadowChildren are shadow-tree
   * elements whose parentNode is the shadow root object, mirroring
   * the real DOM shape capture walks. A closed root is simulated
   * honestly by simply having no shadowRoot property, exactly as a
   * page script would observe it. */
  if (opts.shadowChildren) {
    var shadowRoot = { mode: 'open', host: this, children: [] };
    opts.shadowChildren.forEach(function (child) {
      child.parentNode = shadowRoot;
      shadowRoot.children.push(child);
    });
    this.shadowRoot = shadowRoot;
  }
  if (opts.text !== undefined) {
    this.childNodes.unshift({ nodeType: 3, textContent: String(opts.text) });
  }
}

Object.defineProperty(StubElement.prototype, 'id', {
  get: function () { return this._attrs.id || ''; },
  set: function (value) { this._attrs.id = String(value); }
});

Object.defineProperty(StubElement.prototype, 'children', {
  get: function () {
    return this.childNodes.filter(function (n) { return n.nodeType === 1; });
  }
});

Object.defineProperty(StubElement.prototype, 'textContent', {
  get: function () {
    return this.childNodes.map(function (n) { return n.textContent; }).join('');
  },
  set: function (value) {
    this.childNodes = [{ nodeType: 3, textContent: String(value) }];
  }
});

StubElement.prototype.nodeType = 1;

StubElement.prototype.appendChild = function (child) {
  if (typeof child === 'string') {
    this.childNodes.push({ nodeType: 3, textContent: child });
    return child;
  }
  child.parentNode = this;
  this.childNodes.push(child);
  return child;
};

StubElement.prototype.remove = function () {
  if (!this.parentNode) return;
  var siblings = this.parentNode.childNodes;
  var index = siblings.indexOf(this);
  if (index >= 0) siblings.splice(index, 1);
  this.parentNode = null;
};

StubElement.prototype.getAttribute = function (name) {
  return Object.prototype.hasOwnProperty.call(this._attrs, name)
    ? String(this._attrs[name]) : null;
};
StubElement.prototype.setAttribute = function (name, value) {
  this._attrs[name] = String(value);
};
StubElement.prototype.removeAttribute = function (name) {
  delete this._attrs[name];
};
StubElement.prototype.getBoundingClientRect = function () {
  return Object.assign({}, this._rect);
};
StubElement.prototype.querySelectorAll = function (selector) {
  return descendants(this).filter(function (el) {
    return matchesSelector(el, selector);
  });
};
StubElement.prototype.querySelector = function (selector) {
  var found = this.querySelectorAll(selector);
  return found.length ? found[0] : null;
};
StubElement.prototype.closest = function (selector) {
  var node = this.parentNode;
  while (node) {
    if (node.tagName && matchesSelector(node, selector)) return node;
    node = node.parentNode;
  }
  return null;
};

/* h('div', { attrs: {...}, styles: {...}, rect: {...}, text: '...' }, [kids])
 * Children may be StubElements or strings (text nodes). */
function h(tag, opts, children) {
  if (Array.isArray(opts)) { children = opts; opts = {}; }
  return new StubElement(tag, opts || {}, children || []);
}

function makeDocument(bodyChildren, opts) {
  opts = opts || {};
  var body = h('body', { rect: { width: 1280, height: 2000 } }, bodyChildren || []);
  /* Phase 5 C1: optional fabricated head children (link/meta) so
   * head asset discovery can be exercised without a browser. */
  var head = opts.headChildren
    ? h('head', {}, opts.headChildren) : null;
  var documentElement = h('html', { rect: { width: 1280, height: 2000 } },
    head ? [head, body] : [body]);
  documentElement.scrollHeight = opts.scrollHeight || 2000;
  body.scrollHeight = opts.scrollHeight || 2000;
  var listeners = {};
  var doc = {
    title: opts.title || 'Fabricated Fixture Page',
    /* Group L font inventory inputs, fabricated per test. */
    styleSheets: opts.styleSheets || [],
    fonts: opts.fonts || null,
    images: opts.images || [],
    activeElement: opts.activeElement || null,
    getAnimations: opts.getAnimations || undefined,
    body: body,
    head: head,
    documentElement: documentElement,
    createElement: function (tag) { return h(tag); },
    querySelectorAll: function (selector) {
      return descendants(documentElement).filter(function (el) {
        return matchesSelector(el, selector);
      });
    },
    querySelector: function (selector) {
      var found = doc.querySelectorAll(selector);
      return found.length ? found[0] : null;
    },
    getElementById: function (id) {
      return doc.querySelector('[id="' + id + '"]');
    },
    addEventListener: function (type, fn) {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    removeEventListener: function (type, fn) {
      var list = listeners[type] || [];
      var index = list.indexOf(fn);
      if (index >= 0) list.splice(index, 1);
    },
    _listeners: listeners
  };
  return doc;
}

function makeWindow(doc, opts) {
  opts = opts || {};
  var win = {
    document: doc,
    innerWidth: opts.innerWidth || 1280,
    innerHeight: opts.innerHeight || 800,
    devicePixelRatio: opts.devicePixelRatio || 1,
    scrollX: 0,
    scrollY: 0,
    location: { href: opts.url || 'http://localhost:8931/fixture.html' },
    getComputedStyle: function (el, pseudo) {
      if (pseudo && el._pseudoError &&
          (el._pseudoError === true || el._pseudoError === pseudo)) {
        throw new Error('fabricated pseudo read failure');
      }
      return computedStyleFor(el, pseudo);
    },
    scrollTo: function (x, y) { win.scrollX = x; win.scrollY = y; }
  };
  return win;
}

module.exports = {
  h: h,
  StubElement: StubElement,
  makeDocument: makeDocument,
  makeWindow: makeWindow,
  computedStyleFor: computedStyleFor,
  matchesSelector: matchesSelector,
  DEFAULT_STYLES: DEFAULT_STYLES
};

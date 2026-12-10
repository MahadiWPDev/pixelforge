/*
 * PixelForge content capture engine (Phase 0).
 *
 * Injected into the active tab by popup.js via chrome.scripting.executeScript.
 * Exposes window.__pixelForgeCapture with:
 *   run('scan')     -> lightweight page summary (no styles, no auto-scroll)
 *   run('capture')  -> full Design Blueprint (schema_version "1.0")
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

  if (window.__pixelForgeCapture) {
    return; // Already injected in this page.
  }

  var MAX_ELEMENTS = 5000;
  var MAX_DEPTH = 14;
  var MAX_TEXT = 500;
  var SCROLL_MAX_STEPS = 40;
  var SCROLL_MAX_MS = 30000;
  var SCROLL_DWELL_MS = 350;

  var STYLE_PROPS = [
    'display', 'position', 'width', 'height',
    'margin', 'padding', 'gap', 'row-gap', 'column-gap',
    'flex-direction', 'justify-content', 'align-items',
    'background-color', 'background-image',
    'color', 'font-family', 'font-size', 'font-weight',
    'line-height', 'letter-spacing',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
    'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
    'border-radius', 'box-shadow',
    'object-fit', 'object-position',
    'opacity', 'z-index', 'overflow', 'transform'
  ];

  var SKIP_TAGS = {
    SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, LINK: 1, META: 1,
    TITLE: 1, HEAD: 1, BR: 1, WBR: 1, SOURCE: 1, TRACK: 1, PARAM: 1
  };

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
  /* Auto-scroll: triggers lazy loading and scroll reveal (spec 3.8).    */
  /* ------------------------------------------------------------------ */
  async function autoScroll() {
    var startY = window.scrollY || 0;
    var startTime = Date.now();
    var step = Math.max(200, Math.floor(window.innerHeight * 0.9));
    var steps = 0;
    try {
      while (steps < SCROLL_MAX_STEPS && (Date.now() - startTime) < SCROLL_MAX_MS) {
        var maxScroll = Math.max(
          document.documentElement ? document.documentElement.scrollHeight : 0,
          document.body ? document.body.scrollHeight : 0
        ) - window.innerHeight;
        var y = Math.min((steps + 1) * step, Math.max(maxScroll, 0));
        window.scrollTo(0, y);
        await sleep(SCROLL_DWELL_MS);
        steps++;
        if (y >= maxScroll) break;
      }
    } catch (e) {
      /* Scrolling is best effort; capture continues regardless. */
    }
    window.scrollTo(0, startY);
    await sleep(300);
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

  function bboxOf(el) {
    var rect = el.getBoundingClientRect();
    return {
      x: round(rect.left + (window.scrollX || 0)),
      y: round(rect.top + (window.scrollY || 0)),
      width: round(rect.width),
      height: round(rect.height)
    };
  }

  function ownText(el) {
    var parts = [];
    for (var i = 0; i < el.childNodes.length; i++) {
      var node = el.childNodes[i];
      if (node.nodeType === 3) parts.push(node.textContent);
    }
    var text = cleanText(parts.join(' '));
    if (!text && el.children.length === 0) {
      text = cleanText(el.textContent || '');
    }
    return text;
  }

  function stylesOf(cs) {
    var out = {};
    for (var i = 0; i < STYLE_PROPS.length; i++) {
      var prop = STYLE_PROPS[i];
      var value = cs.getPropertyValue(prop);
      if (value) out[prop] = value.trim();
    }
    return out;
  }

  function pseudoOf(el) {
    var result = {};
    ['::before', '::after'].forEach(function (pseudo) {
      try {
        var cs = window.getComputedStyle(el, pseudo);
        var content = cs.getPropertyValue('content');
        var bg = cs.getPropertyValue('background-color');
        var bgImg = cs.getPropertyValue('background-image');
        var color = cs.getPropertyValue('color');
        var hasContent = content && content !== 'none' && content !== 'normal' && content !== '""' && content !== "''";
        var hasBg = (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') ||
                    (bgImg && bgImg !== 'none');
        if (hasContent || hasBg) {
          result[pseudo.replace('::', '')] = {
            content: hasContent ? content : '',
            background_color: bg || '',
            background_image: bgImg || '',
            color: color || ''
          };
        }
      } catch (e) {
        /* Pseudo styles are best effort. */
      }
    });
    return Object.keys(result).length ? result : null;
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
        width_percent: formRect.width > 0 ? round((rect.width / formRect.width) * 100) : 0
      });
    }
    var submitText = '';
    var submitBtn = formEl.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');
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
    return {
      action: formEl.getAttribute('action') || '',
      method: (formEl.getAttribute('method') || 'get').toLowerCase(),
      fields: fields,
      submit_text: submitText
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
    if (tag === 'img' || tag === 'picture' || tag === 'svg') return { type: 'image', confidence: 0.95 };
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
  function captureComponent(el, parentId, depth, state) {
    if (state.count >= MAX_ELEMENTS || depth > MAX_DEPTH) return null;
    var tag = el.tagName;
    if (SKIP_TAGS[tag]) return null;
    var cs = window.getComputedStyle(el);
    if (!isVisible(el, cs)) return null;

    state.count++;
    var id = 'cmp-' + state.count;
    var cls = classify(el, depth);
    var comp = {
      id: id,
      type: cls.type,
      tag: tag.toLowerCase(),
      role: roleGuess(el),
      parent_id: parentId,
      class_names: el.getAttribute('class') ? el.getAttribute('class').split(/\s+/).filter(Boolean).slice(0, 12) : [],
      text: ownText(el),
      href: tag === 'A' ? (el.getAttribute('href') || '') : '',
      bbox: bboxOf(el),
      styles: stylesOf(cs),
      confidence: cls.confidence,
      elementor_mapping: mappingFor(cls.type),
      children: []
    };

    if (tag === 'IMG') {
      comp.src = el.currentSrc || el.getAttribute('src') || '';
      comp.alt = el.getAttribute('alt') || '';
      state.assets.add(JSON.stringify({ type: 'image', url: comp.src, alt: comp.alt }));
    }
    if (tag === 'VIDEO') {
      var vSrc = el.currentSrc || el.getAttribute('src') || '';
      var srcNode = el.querySelector('source');
      if (!vSrc && srcNode) vSrc = srcNode.getAttribute('src') || '';
      comp.src = vSrc;
      comp.poster = el.getAttribute('poster') || '';
      if (vSrc) state.assets.add(JSON.stringify({ type: 'video', url: vSrc }));
    }
    var bgImg = cs.getPropertyValue('background-image');
    if (bgImg && bgImg !== 'none') {
      var match = bgImg.match(/url\(["']?([^"')]+)["']?\)/);
      if (match) state.assets.add(JSON.stringify({ type: 'image', url: match[1], context: 'background' }));
    }
    var family = (cs.getPropertyValue('font-family') || '').split(',')[0].replace(/["']/g, '').trim();
    if (family) state.assets.add(JSON.stringify({ type: 'font', family: family }));

    var pseudo = pseudoOf(el);
    if (pseudo) comp.pseudo = pseudo;

    if (tag === 'FORM') {
      comp.form = captureForm(el);
    }

    state.flat.push(comp);
    for (var i = 0; i < el.children.length; i++) {
      var child = captureComponent(el.children[i], id, depth + 1, state);
      if (child) comp.children.push(child);
    }
    return comp;
  }

  /* ------------------------------------------------------------------ */
  /* Section roots                                                       */
  /* ------------------------------------------------------------------ */
  function sectionRoots() {
    var roots = [];
    var body = document.body;
    if (!body) return roots;
    for (var i = 0; i < body.children.length; i++) {
      var child = body.children[i];
      if (SKIP_TAGS[child.tagName]) continue;
      if (child.tagName === 'MAIN' || child.getAttribute('role') === 'main') {
        for (var j = 0; j < child.children.length; j++) {
          if (!SKIP_TAGS[child.children[j].tagName]) roots.push(child.children[j]);
        }
      } else {
        roots.push(child);
      }
    }
    return roots;
  }

  /* ------------------------------------------------------------------ */
  /* Design tokens                                                       */
  /* ------------------------------------------------------------------ */
  function buildTokens(flat) {
    var colors = {}, fonts = {}, radius = {}, shadows = {};
    flat.forEach(function (c) {
      var s = c.styles || {};
      [['background-color', 'background'], ['color', 'text']].forEach(function (pair) {
        var v = s[pair[0]];
        if (v && v !== 'rgba(0, 0, 0, 0)' && v !== 'transparent') {
          var key = v + '|' + pair[1];
          colors[key] = colors[key] || { value: v, usage: pair[1], count: 0 };
          colors[key].count++;
        }
      });
      if (s['font-family']) {
        var fkey = s['font-family'] + '|' + (s['font-size'] || '') + '|' + (s['font-weight'] || '');
        fonts[fkey] = fonts[fkey] || {
          font_family: s['font-family'], font_size: s['font-size'] || '',
          font_weight: s['font-weight'] || '', line_height: s['line-height'] || '', count: 0
        };
        fonts[fkey].count++;
      }
      if (s['border-radius'] && s['border-radius'] !== '0px') {
        radius[s['border-radius']] = radius[s['border-radius']] || { value: s['border-radius'], count: 0 };
        radius[s['border-radius']].count++;
      }
      if (s['box-shadow'] && s['box-shadow'] !== 'none') {
        shadows[s['box-shadow']] = shadows[s['box-shadow']] || { value: s['box-shadow'], count: 0 };
        shadows[s['box-shadow']].count++;
      }
    });
    function ranked(obj) {
      return Object.keys(obj).map(function (k) { return obj[k]; })
        .sort(function (a, b) { return b.count - a.count; }).slice(0, 20);
    }
    return {
      colors: ranked(colors),
      typography: ranked(fonts),
      spacing: [],
      shadows: ranked(shadows),
      radius: ranked(radius)
    };
  }

  /* ------------------------------------------------------------------ */
  /* Responsive measurement                                              */
  /*                                                                     */
  /* measureElement returns one flat, comparable snapshot of the style   */
  /* and geometry properties the responsive merge diffs across widths.   */
  /* The popup re-runs mode 'measure' under Chrome debugger viewport     */
  /* emulation at a ladder of widths; section roots are matched by       */
  /* index, so this list must stay in sectionRoots() order.              */
  /* ------------------------------------------------------------------ */
  function measureElement(el) {
    var cs = window.getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    function side(name) { return cs.getPropertyValue(name) || ''; }
    return {
      width: round(rect.width),
      height: round(rect.height),
      padding_top: side('padding-top'),
      padding_right: side('padding-right'),
      padding_bottom: side('padding-bottom'),
      padding_left: side('padding-left'),
      margin_top: side('margin-top'),
      margin_right: side('margin-right'),
      margin_bottom: side('margin-bottom'),
      margin_left: side('margin-left'),
      gap: cs.getPropertyValue('gap') || '',
      flex_direction: cs.getPropertyValue('flex-direction') || '',
      font_size: cs.getPropertyValue('font-size') || '',
      line_height: cs.getPropertyValue('line-height') || '',
      text_align: cs.getPropertyValue('text-align') || '',
      display: cs.getPropertyValue('display') || '',
      border_radius: cs.getPropertyValue('border-radius') || ''
    };
  }

  function measureSections() {
    var out = [];
    var roots = sectionRoots();
    for (var i = 0; i < roots.length; i++) {
      out.push({ index: i, measure: measureElement(roots[i]) });
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Blueprint assembly                                                  */
  /* ------------------------------------------------------------------ */
  function newState() {
    return { count: 0, flat: [], assets: new Set() };
  }

  function assembleBlueprint(sections, state, header, footer, fullPage) {
    var assets = [];
    state.assets.forEach(function (item) {
      try { assets.push(JSON.parse(item)); } catch (e) { /* ignore */ }
    });
    var path = '/';
    try { path = new URL(window.location.href).pathname || '/'; } catch (e) { /* ignore */ }
    var limitations = [
      'Single viewport base capture (current window size); responsive passes are added by the popup when the Chrome debugger can attach.',
      'No hover or focus state capture yet.',
      'Basic rule-based section classification.'
    ];
    if (fullPage && !header) {
      limitations.push('No header element was detected on this page, so the Blueprint has no header record.');
    }
    if (fullPage && !footer) {
      limitations.push('No footer element was detected on this page, so the Blueprint has no footer record.');
    }
    return {
      schema_version: '1.0',
      capture_id: 'pf-' + Date.now() + '-' + Math.floor(Math.random() * 100000),
      source: { url: window.location.href, title: document.title || '' },
      viewports: [{
        name: 'desktop', width: window.innerWidth, height: window.innerHeight,
        device_pixel_ratio: window.devicePixelRatio || 1,
        note: 'Base capture viewport.'
      }],
      design_tokens: buildTokens(state.flat),
      assets: assets,
      header: header || null,
      footer: footer || null,
      pages: [{ source_path: path, sections: sections }],
      limitations: limitations
    };
  }

  async function capturePage() {
    await autoScroll();
    var state = newState();
    var sections = [];
    var header = null;
    var footer = null;
    var roots = sectionRoots();
    for (var i = 0; i < roots.length; i++) {
      var before = state.flat.length;
      var root = captureComponent(roots[i], null, 0, state);
      if (!root) continue;
      root.measure = measureElement(roots[i]);
      var sectionFlat = state.flat.slice(before);
      var cls = classifySection(roots[i], sectionFlat);
      var section = {
        id: 'sec-' + (sections.length + 1),
        type: cls.type,
        confidence: cls.confidence,
        elementor_mapping: mappingFor(cls.type),
        bbox: root.bbox,
        component_count: sectionFlat.length,
        root_index: i,
        root: root
      };
      // Header and footer leave the normal section flow: they become
      // dedicated Blueprint records (Theme Builder templates in Elementor),
      // so the Build Prompt can treat them as separate build parts.
      if (cls.type === 'footer' && !footer) {
        footer = section;
      } else if (cls.type === 'header' && !header && sections.length === 0) {
        header = section;
      } else {
        sections.push(section);
      }
    }
    return assembleBlueprint(sections, state, header, footer, true);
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
      url: window.location.href,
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

  function armPicker() {
    if (pickerActive) return { armed: true, already: true };
    pickerActive = true;

    var highlight = document.createElement('div');
    highlight.style.cssText = 'position:fixed;pointer-events:none;border:2px solid #fca311;' +
      'background:rgba(252,163,17,0.12);z-index:2147483646;display:none;';
    var label = document.createElement('div');
    label.textContent = 'PixelForge: click an element to capture it as a section. Esc cancels.';
    label.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);' +
      'pointer-events:none;background:#14213d;color:#fff;font:600 13px sans-serif;' +
      'padding:7px 14px;border-radius:999px;z-index:2147483647;';
    document.documentElement.appendChild(highlight);
    document.documentElement.appendChild(label);

    function cleanup() {
      pickerActive = false;
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
      highlight.remove();
      label.remove();
    }
    function onMove(ev) {
      var el = ev.target;
      if (!el || el === highlight || el === label || !el.getBoundingClientRect) return;
      var r = el.getBoundingClientRect();
      highlight.style.display = 'block';
      highlight.style.left = r.left + 'px';
      highlight.style.top = r.top + 'px';
      highlight.style.width = r.width + 'px';
      highlight.style.height = r.height + 'px';
    }
    async function onClick(ev) {
      ev.preventDefault();
      ev.stopPropagation();
      var target = ev.target;
      cleanup();
      if (!target || target === highlight || target === label) return;
      await autoScroll();
      var state = newState();
      var root = captureComponent(target, null, 0, state);
      if (!root) {
        sendToWorker({ type: 'PF_CAPTURE_ERROR', error: 'The picked element could not be captured.' });
        return;
      }
      var cls = classifySection(target, state.flat);
      var section = {
        id: 'sec-1',
        type: cls.type,
        confidence: cls.confidence,
        elementor_mapping: mappingFor(cls.type),
        bbox: root.bbox,
        component_count: state.flat.length,
        root: root,
        picked: true
      };
      var blueprint = assembleBlueprint([section], state);
      sendToWorker({ type: 'PF_CAPTURE_RESULT', blueprint: blueprint });
    }
    function onKey(ev) {
      if (ev.key === 'Escape') {
        cleanup();
        sendToWorker({ type: 'PF_CAPTURE_ERROR', error: 'Section capture cancelled.' });
      }
    }
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
    return { armed: true };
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
    function visit(el, depth) {
      if (count >= MAX_ELEMENTS || depth > MAX_DEPTH) return;
      var tag = el.tagName;
      if (SKIP_TAGS[tag]) return;
      var cs = window.getComputedStyle(el);
      if (!isVisible(el, cs)) return;
      count++;
      var id = 'cmp-' + count;
      try { el.setAttribute('data-pf-hifi', id); } catch (e) { return; }
      entries.push({ id: id, tag: tag.toLowerCase(), depth: depth });
      for (var i = 0; i < el.children.length; i++) {
        visit(el.children[i], depth + 1);
      }
    }
    var roots = sectionRoots();
    for (var i = 0; i < roots.length; i++) {
      visit(roots[i], 0);
    }
    return entries;
  }

  function untagHifi() {
    var tagged = document.querySelectorAll('[data-pf-hifi]');
    for (var i = 0; i < tagged.length; i++) {
      tagged[i].removeAttribute('data-pf-hifi');
    }
    return { removed: tagged.length };
  }

  /* ------------------------------------------------------------------ */
  /* Public API                                                          */
  /* ------------------------------------------------------------------ */
  window.__pixelForgeCapture = {
    run: async function (mode) {
      if (mode === 'scan') return scanPage();
      if (mode === 'capture') return capturePage();
      if (mode === 'measure') return measureSections();
      if (mode === 'pick') return armPicker();
      if (mode === 'hifi-tag') return tagHifi();
      if (mode === 'hifi-untag') return untagHifi();
      throw new Error('Unknown PixelForge capture mode: ' + mode);
    },
    armPicker: armPicker
  };
})();

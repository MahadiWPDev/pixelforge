/*
 * PixelForge inspect highlight (PF7-034, owner order
 * 2026-12-12): hovering a section in the Section Map /
 * section list highlights that exact region on the page
 * with an overlay box and label, like the DevTools inspect
 * blue box, so the owner can see which region was taken as
 * a section and which as an unnamed fragment before
 * merging. Unnamed fragments and candidates use a
 * different colour and are labelled fragment. Mouse leave
 * clears the overlay.
 *
 * Spec shaping is pure and Node-testable. show/clear run
 * in the page (pill directly, popup through the service
 * worker PF_HIGHLIGHT_SECTION message). The overlay is
 * pointer-events none, excluded from capture by its
 * data-pixelforge attribute, and never clicks anything.
 * No em dashes emitted.
 */
(function (root) {
  'use strict';

  var OVERLAY_ID = 'pixelforge-inspect-highlight';
  var SECTION_COLOUR = '#2f7cf6';
  var FRAGMENT_COLOUR = '#f79009';

  function isUnnamedName(name) {
    var n = String(name || '').trim();
    return /\(unnamed\)/i.test(n) ||
      /^section \d+$/i.test(n) || !n;
  }

  /* entry: a Section Map entry (section-map.js) carrying
   * name, type, score, candidate, bbox. Returns null when
   * no measured box exists; never invents geometry. */
  function highlightSpec(entry) {
    if (!entry) return null;
    var bbox = entry.bbox ||
      (entry.width && entry.height
        ? { x: entry.x || 0, y: entry.y || 0,
            width: entry.width, height: entry.height }
        : null);
    if (!bbox || !(bbox.width > 0) ||
        !(bbox.height > 0)) return null;
    var unnamed = entry.unnamed !== undefined
      ? !!entry.unnamed : isUnnamedName(entry.name);
    var fragment = entry.fragment !== undefined
      ? !!entry.fragment
      : (unnamed || !!entry.candidate);
    var score = typeof entry.score === 'number'
      ? Math.round(entry.score * 100) + '%'
      : 'Not Detected';
    var kind = fragment
      ? (unnamed ? 'unnamed fragment' : 'candidate fragment')
      : 'section';
    var label = (entry.index !== undefined
        ? (entry.index + 1) + '. ' : '') +
      (entry.name || 'Section (unnamed)') +
      ' | ' + kind +
      ' | type ' + (entry.type || 'section') +
      ' | confidence ' + score +
      ' | ' + Math.round(bbox.width) + ' x ' +
      Math.round(bbox.height) + 'px';
    return {
      x: bbox.x || 0,
      y: bbox.y || 0,
      width: bbox.width,
      height: bbox.height,
      name: entry.name || null,
      type: entry.type || 'section',
      score: typeof entry.score === 'number'
        ? entry.score : null,
      unnamed: unnamed,
      fragment: fragment,
      kind: kind,
      colour: fragment ? FRAGMENT_COLOUR
        : SECTION_COLOUR,
      label: label
    };
  }

  function clearHighlight(doc) {
    doc = doc || (typeof document !== 'undefined'
      ? document : null);
    if (!doc) return false;
    var old = doc.getElementById(OVERLAY_ID);
    if (old && old.parentNode) {
      old.parentNode.removeChild(old);
      return true;
    }
    return false;
  }

  /* Page-side overlay. bbox is page coordinates (capture
   * stores y including scroll), so absolute positioning
   * lands on the exact region at any scroll position.
   * Scrolls the region into view only when it is fully
   * outside the viewport, so hovering the list does not
   * yank the page around while inspecting. */
  function showHighlight(spec, doc, win) {
    doc = doc || (typeof document !== 'undefined'
      ? document : null);
    win = win || (typeof window !== 'undefined'
      ? window : null);
    if (!doc || !spec) return false;
    clearHighlight(doc);
    var box = doc.createElement('div');
    box.id = OVERLAY_ID;
    box.setAttribute('data-pixelforge-ui',
      'inspect-highlight');
    box.setAttribute('aria-hidden', 'true');
    var colour = spec.colour || SECTION_COLOUR;
    box.style.cssText =
      'position:absolute;z-index:2147483646;' +
      'pointer-events:none;box-sizing:border-box;' +
      'left:' + spec.x + 'px;top:' + spec.y + 'px;' +
      'width:' + spec.width + 'px;height:' +
      spec.height + 'px;' +
      'border:2px solid ' + colour + ';' +
      'background:' + colour + '26;' +
      'outline:1px solid rgba(255,255,255,.65);';
    var tag = doc.createElement('div');
    tag.setAttribute('data-pixelforge-ui',
      'inspect-highlight-label');
    tag.textContent = spec.label || spec.name || '';
    tag.style.cssText =
      'position:absolute;left:-2px;top:-26px;' +
      'max-width:92vw;white-space:nowrap;' +
      'overflow:hidden;text-overflow:ellipsis;' +
      'background:' + colour + ';color:#fff;' +
      'font:600 12px/1.5 -apple-system,Segoe UI,' +
      'Roboto,sans-serif;padding:2px 8px;' +
      'border-radius:4px 4px 0 0;pointer-events:none;';
    /* Near the page top the label would clip; flip it
     * inside the box instead. */
    if (spec.y < 30) {
      tag.style.top = '0';
      tag.style.borderRadius = '0 0 4px 0';
    }
    box.appendChild(tag);
    (doc.body || doc.documentElement).appendChild(box);
    if (win && typeof win.scrollTo === 'function') {
      var viewTop = win.scrollY || 0;
      var viewBottom = viewTop +
        (win.innerHeight || 0);
      if (spec.y + spec.height < viewTop ||
          spec.y > viewBottom) {
        win.scrollTo({ top: Math.max(0, spec.y - 40),
          behavior: 'smooth' });
      }
    }
    return true;
  }

  var api = {
    OVERLAY_ID: OVERLAY_ID,
    SECTION_COLOUR: SECTION_COLOUR,
    FRAGMENT_COLOUR: FRAGMENT_COLOUR,
    isUnnamedName: isUnnamedName,
    highlightSpec: highlightSpec,
    showHighlight: showHighlight,
    clearHighlight: clearHighlight
  };
  root.PixelForgeInspect = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);

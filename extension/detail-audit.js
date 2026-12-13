/*
 * PixelForge detail audit (PF7-033, owner order
 * 2026-12-12): one H1 per page, two-line/two-colour
 * heading as ONE heading widget with a span, and full
 * per-element detail (button/pill, heading, text,
 * paragraph, displayed image size, row/column space).
 * Pure shaping over captured records: no DOM, no
 * network, no clicks. Loaded before prompt-generator.js
 * and scan-report.js. Also loadable in Node for tests.
 * A value not captured is Not Detected, never invented.
 * No em dashes emitted.
 */
(function (root) {
  'use strict';

  function arr(v) { return Array.isArray(v) ? v : []; }

  /* Collect heading records in page order from section
   * roots (header/footer excluded: they are separate
   * scans and must not add an H1 to the page body). */
  function collectHeadings(blueprint) {
    var out = [];
    var page = (blueprint && blueprint.pages &&
      blueprint.pages[0]) || {};
    arr(page.sections).forEach(function (sec) {
      var secName = (sec && (sec.suggested_name ||
        sec.name || sec.id)) || 'unnamed section';
      function walk(node, depth) {
        if (!node || depth > 40) return;
        var tag = String(node.tag || '').toLowerCase();
        var level = null;
        if (/^h[1-6]$/.test(tag)) level = Number(tag[1]);
        else if (node.type === 'heading' &&
            node.heading_level) {
          level = Number(node.heading_level) || null;
        }
        if (level) {
          out.push({
            level: level,
            text: String(node.text || '').replace(
              /\s+/g, ' ').trim().slice(0, 120),
            section: secName
          });
        }
        arr(node.children).forEach(function (c) {
          walk(c, depth + 1);
        });
      }
      if (sec && sec.root) walk(sec.root, 0);
      arr(sec && sec.components).forEach(function (c) {
        walk(c, 0);
      });
    });
    return out;
  }

  /* Heading hierarchy audit: exactly one H1 in the
   * rebuild. First captured H1 stays H1; every extra
   * visual H1 is demoted to H2 (or styled text where it
   * is not a real heading) keeping the measured look.
   * No captured H1: the first heading is promoted to
   * H1 so the page still has exactly one. */
  function headingAudit(blueprint) {
    var headings = collectHeadings(blueprint);
    var h1s = headings.filter(function (h) {
      return h.level === 1;
    });
    var actions = [];
    headings.forEach(function (h, i) {
      var target = h.level;
      if (h.level === 1 && h1s.indexOf(h) > 0) target = 2;
      if (h1s.length === 0 && i === 0) target = 1;
      actions.push({
        text: h.text, section: h.section,
        captured_level: h.level, build_level: target,
        changed: target !== h.level
      });
    });
    return {
      headings: headings,
      h1_count: h1s.length,
      total: headings.length,
      verdict: h1s.length === 1 ? 'ok'
        : h1s.length === 0 ? 'no-h1' : 'multiple-h1',
      actions: actions
    };
  }

  function headingAuditLines(blueprint) {
    var a = headingAudit(blueprint);
    var lines = [
      '**Heading hierarchy audit (PF7-033, mandatory):** ' +
      'exactly ONE H1 on the rebuilt page, for SEO ' +
      'structure. Captured headings: ' + a.total +
      ', captured H1 count: ' + a.h1_count + '.'
    ];
    if (a.verdict === 'ok') {
      lines.push('- One H1 captured: keep it as the only ' +
        'H1. Every other heading builds at its captured ' +
        'level (H2/H3 below it).');
    } else if (a.verdict === 'multiple-h1') {
      lines.push('- Multiple H1 captured: the FIRST H1 ' +
        'stays H1; every extra visual H1 below is ' +
        'demoted to H2 (or styled text where it is not ' +
        'a real heading) keeping the exact measured ' +
        'size, weight, colour and spacing, so the look ' +
        'is unchanged and the page still has one H1.');
    } else {
      lines.push('- No H1 captured (Not Detected): ' +
        'promote the first main heading to the single ' +
        'H1 keeping its measured look; never build a ' +
        'page with zero or two H1.');
    }
    a.actions.forEach(function (act) {
      lines.push('- Heading "' + (act.text || '(no text)') +
        '" in section "' + act.section + '": captured ' +
        'H' + act.captured_level + ', build as H' +
        act.build_level +
        (act.changed ? ' (level changed for one-H1 rule, ' +
          'look unchanged)' : '') + '.');
    });
    lines.push('- Two-line or two-colour heading is ONE ' +
      'heading widget, never two heading widgets: put ' +
      'the second line or coloured part in a span ' +
      'inside the same heading (line break where ' +
      'measured) and colour/size that span with scoped ' +
      'Custom CSS on that heading widget (Advanced > ' +
      'Custom CSS, selector span). Splitting one visual ' +
      'heading into two heading widgets creates two H1 ' +
      'and harms ranking; it is a defect.');
    return lines;
  }

  /* Standing full-detail rules (owner order): what is
   * taken from every section, nothing missed. */
  function detailRuleLines() {
    return [
      '**Full detail per element (PF7-033, owner order, ' +
      'no detail missed, pixel perfect):**',
      '- Button and pill: background (colour, gradient, ' +
      'image), exact text, size, padding, radius, ' +
      'border, shadow, hover effect (colour/size/shadow ' +
      'change with transition timing), focus/active ' +
      'effect, behaviour (link, submit, toggle), ' +
      'entrance animation and normal/idle animation ' +
      'where measured; Not Detected where not captured, ' +
      'never invented.',
      '- Heading: box width px, font size, text width ' +
      'px, alignment (left, center or right as ' +
      'measured), whether the width is spread wide or ' +
      'kept short so the text wraps, and the exact ' +
      'line count. Set the measured width so the same ' +
      'line count happens; a different line count ' +
      'means width or font size is wrong.',
      '- Paragraph / text-editor: measured width px, ' +
      'alignment, exact content (rewritten for the ' +
      'target brand per Content Replacement), line ' +
      'count at the capture viewport. The narrow ' +
      'measured column stays narrow; never stretch it ' +
      'full width.',
      '- Image displayed size: the image file ' +
      'resolution may be high while it is displayed ' +
      'small. Build the DISPLAYED box (measured width, ' +
      'height, aspect ratio), never the natural file ' +
      'size. Where a colour card or shade sits behind ' +
      'or under the image, its colour, size, offset ' +
      'peek on each side, radius and build order ' +
      '(shade first, image on top) are stated in the ' +
      'image record; reproduce exactly how it was ' +
      'built in the source visual.',
      '- Row space and column space: the measured px ' +
      'gap between side-by-side columns and between ' +
      'stacked rows is stated per section; set exactly ' +
      'those gaps on the Elementor containers. Side ' +
      'sections keep their measured distance, never ' +
      'closer, never farther.',
      '- Every pixel counts: spacing, alignment, colour, ' +
      'size and behaviour are reproduced from measured ' +
      'values; where native Elementor settings hit a ' +
      'limitation, scoped Custom CSS on that widget or ' +
      'container closes the gap so the look stays the ' +
      'same.'
    ];
  }

  function detailLines(blueprint) {
    return headingAuditLines(blueprint || {})
      .concat([''], detailRuleLines());
  }

  var PixelForgeDetailAudit = {
    collectHeadings: collectHeadings,
    headingAudit: headingAudit,
    headingAuditLines: headingAuditLines,
    detailRuleLines: detailRuleLines,
    detailLines: detailLines
  };
  root.PixelForgeDetailAudit = PixelForgeDetailAudit;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeDetailAudit;
  }
})(typeof window !== 'undefined' ? window : globalThis);

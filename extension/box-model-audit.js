/*
 * PixelForge box-model hardening (PF7-034, owner order
 * 2026-12-12): margin/padding/CSS reading must be exact
 * so the rebuild form is built from real spacing, not
 * eyeballed gaps.
 *
 * Per element: margin and padding on all four sides
 * (computed, Measured), authored declarations where
 * captured (inline style and high-fidelity matched rules,
 * Source, shorthand expanded), authored vs computed
 * comparison, content-box arithmetic check, and parent
 * geometry verification (child box plus margins against
 * the parent content box). Mismatches are flagged, never
 * silently corrected. A fluid authored value (percent,
 * clamp, var) is noted as fluid, not a mismatch: the
 * computed px is its rendered result at capture width.
 * Pure shaping, Node-testable, no em dashes emitted.
 */
(function (root) {
  'use strict';

  var SIDES = ['top', 'right', 'bottom', 'left'];
  var TOLERANCE_PX = 1;

  function arr(v) { return Array.isArray(v) ? v : []; }
  function round(v) {
    return Math.round(v * 100) / 100;
  }
  function parsePx(value) {
    if (typeof value === 'number') return value;
    var text = String(value === null ||
      value === undefined ? '' : value).trim();
    if (text === '0') return 0;
    var m = text.match(/^(-?\d+(?:\.\d+)?)px$/);
    return m ? parseFloat(m[1]) : null;
  }
  function isFluid(value) {
    return /%|clamp\(|min\(|max\(|var\(|vw|vh|em|rem|fr/
      .test(String(value || ''));
  }

  /* Expand a margin/padding shorthand (1 to 4 values)
   * into per-side values, CSS order top/right/bottom/
   * left. Returns null when the value cannot be split
   * honestly (for example a var() with fallbacks). */
  function expandShorthand(value) {
    var text = String(value || '').trim()
      .replace(/!important\s*$/, '').trim();
    if (!text || /\(/.test(text)) return null;
    var parts = text.split(/\s+/);
    if (parts.length < 1 || parts.length > 4) return null;
    if (parts.length === 1) {
      return [parts[0], parts[0], parts[0], parts[0]];
    }
    if (parts.length === 2) {
      return [parts[0], parts[1], parts[0], parts[1]];
    }
    if (parts.length === 3) {
      return [parts[0], parts[1], parts[2], parts[1]];
    }
    return parts;
  }

  function computedSides(comp, base) {
    var st = (comp && comp.styles) || {};
    var bm = (comp && comp.box_model) || {};
    var fromBox = base === 'padding' ? bm.padding
      : bm.margin;
    return SIDES.map(function (side, i) {
      var raw = st[base + '-' + side];
      if (raw !== undefined && raw !== null &&
          raw !== '') return String(raw);
      if (Array.isArray(fromBox) &&
          typeof fromBox[i] === 'number') {
        return fromBox[i] + 'px';
      }
      return null;
    });
  }

  /* Authored margin/padding per side from captured
   * declarations: high-fidelity matched rules in cascade
   * order first, inline style last (it wins). Later
   * declarations override earlier ones per side. */
  function authoredSides(comp, base) {
    var out = [null, null, null, null];
    var found = false;
    function apply(decls) {
      if (!decls) return;
      if (decls[base] !== undefined) {
        var expanded = expandShorthand(decls[base]);
        if (expanded) {
          expanded.forEach(function (v, i) {
            out[i] = v;
          });
          found = true;
        } else {
          /* Unexpandable shorthand (fluid): record the
           * raw value on every side as fluid evidence. */
          SIDES.forEach(function (side, i) {
            out[i] = String(decls[base]);
          });
          found = true;
        }
      }
      SIDES.forEach(function (side, i) {
        var v = decls[base + '-' + side];
        if (v !== undefined && v !== null && v !== '') {
          out[i] = String(v);
          found = true;
        }
      });
    }
    var rules = comp && comp.hifi &&
      comp.hifi.matched_rules;
    arr(rules).forEach(function (rule) {
      apply(rule && rule.declarations);
    });
    var inline = comp && (comp.inline_style ||
      (comp.hifi && comp.hifi.inline_style));
    if (inline) {
      apply(inline.declarations || inline);
    }
    return found ? out : null;
  }

  function compareSides(base, computed, authored) {
    var flags = [];
    if (!authored) return flags;
    SIDES.forEach(function (side, i) {
      var a = authored[i], c = computed[i];
      if (a === null || c === null) return;
      var aPx = parsePx(a), cPx = parsePx(c);
      if (aPx !== null && cPx !== null) {
        if (Math.abs(aPx - cPx) > TOLERANCE_PX) {
          flags.push({
            kind: 'authored-computed-mismatch',
            property: base + '-' + side,
            authored: a, computed: c,
            delta_px: round(cPx - aPx)
          });
        }
      } else if (isFluid(a)) {
        flags.push({
          kind: 'authored-fluid',
          property: base + '-' + side,
          authored: a, computed: c
        });
      }
    });
    return flags;
  }

  function contentBoxOf(comp) {
    var bm = comp && comp.box_model;
    if (bm && Array.isArray(bm.content_box)) {
      return { x: bm.content_box[0],
        y: bm.content_box[1],
        width: bm.content_box[2],
        height: bm.content_box[3] };
    }
    var b = comp && comp.bbox;
    if (!b) return null;
    var pad = computedSides(comp, 'padding')
      .map(parsePx);
    var st = comp.styles || {};
    var border = SIDES.map(function (side) {
      return parsePx(st['border-' + side + '-width']);
    });
    if (pad.indexOf(null) !== -1 ||
        border.indexOf(null) !== -1) return null;
    return {
      x: b.x + border[3] + pad[3],
      y: b.y + border[0] + pad[0],
      width: b.width - pad[1] - pad[3] -
        border[1] - border[3],
      height: b.height - pad[0] - pad[2] -
        border[0] - border[2]
    };
  }

  /* Verify one element: side sums against its own box
   * (content box arithmetic) and against parent
   * geometry (margin box inside parent content box;
   * overflow is flagged with the exact px, since
   * deliberate bleed exists but must be stated). */
  function auditComponent(comp, parent) {
    var flags = [];
    if (!comp || !comp.bbox) {
      return { checked: false, flags: flags };
    }
    var padC = computedSides(comp, 'padding');
    var marC = computedSides(comp, 'margin');
    var padA = authoredSides(comp, 'padding');
    var marA = authoredSides(comp, 'margin');
    flags = flags
      .concat(compareSides('padding', padC, padA))
      .concat(compareSides('margin', marC, marA));
    var b = comp.bbox;
    var content = contentBoxOf(comp);
    if (content) {
      var padPx = padC.map(parsePx);
      var st = comp.styles || {};
      var borderPx = SIDES.map(function (side) {
        return parsePx(st['border-' + side + '-width']);
      });
      if (padPx.indexOf(null) === -1 &&
          borderPx.indexOf(null) === -1) {
        var expectW = b.width - padPx[1] - padPx[3] -
          borderPx[1] - borderPx[3];
        var expectH = b.height - padPx[0] - padPx[2] -
          borderPx[0] - borderPx[2];
        if (Math.abs(expectW - content.width) >
              TOLERANCE_PX ||
            Math.abs(expectH - content.height) >
              TOLERANCE_PX) {
          flags.push({
            kind: 'content-box-sum-mismatch',
            property: 'content-box',
            expected: round(expectW) + ' x ' +
              round(expectH),
            recorded: round(content.width) + ' x ' +
              round(content.height)
          });
        }
      }
    }
    var parentContent = parent ? contentBoxOf(parent)
      : null;
    if (parentContent) {
      var marPx = marC.map(parsePx);
      var m = marPx.map(function (v) {
        return v === null ? 0 : v;
      });
      var over = {
        left: round(parentContent.x - (b.x - m[3])),
        right: round((b.x + b.width + m[1]) -
          (parentContent.x + parentContent.width)),
        top: round(parentContent.y - (b.y - m[0])),
        bottom: round((b.y + b.height + m[2]) -
          (parentContent.y + parentContent.height))
      };
      SIDES.forEach(function (side) {
        if (over[side] > TOLERANCE_PX) {
          flags.push({
            kind: 'parent-overflow',
            property: 'margin-box-' + side,
            overflow_px: over[side]
          });
        }
      });
    }
    return {
      checked: true,
      padding_computed: padC,
      margin_computed: marC,
      padding_authored: padA,
      margin_authored: marA,
      content_box: content,
      flags: flags
    };
  }

  function labelOf(comp) {
    if (!comp) return 'element';
    var text = String(comp.text || '')
      .replace(/\s+/g, ' ').trim().slice(0, 40);
    return (comp.type || comp.tag || 'element') +
      (text ? ' "' + text + '"' : '');
  }

  /* Walk every section tree once, parent-aware. */
  function auditBlueprint(blueprint) {
    var out = { checked: 0, flagged: 0,
      mismatch_count: 0, overflow_count: 0,
      fluid_count: 0, entries: [] };
    var page = (blueprint && blueprint.pages &&
      blueprint.pages[0]) || {};
    function walk(node, parent, sectionName, depth) {
      if (!node || depth > 60) return;
      var audit = auditComponent(node, parent);
      if (audit.checked) {
        out.checked++;
        var hard = audit.flags.filter(function (f) {
          return f.kind !== 'authored-fluid';
        });
        out.fluid_count += audit.flags.length -
          hard.length;
        out.mismatch_count += hard.filter(function (f) {
          return f.kind !== 'parent-overflow';
        }).length;
        out.overflow_count += hard.filter(function (f) {
          return f.kind === 'parent-overflow';
        }).length;
        if (hard.length) {
          out.flagged++;
          out.entries.push({
            section: sectionName,
            element: labelOf(node),
            flags: hard
          });
        }
      }
      arr(node.children).forEach(function (c) {
        walk(c, node, sectionName, depth + 1);
      });
    }
    arr(page.sections).forEach(function (sec) {
      var name = (sec && (sec.suggested_name ||
        sec.name || sec.id)) || 'unnamed section';
      if (sec && sec.root) walk(sec.root, null, name, 0);
      arr(sec && sec.components).forEach(function (c) {
        walk(c, null, name, 0);
      });
    });
    return out;
  }

  function sidesText(sides) {
    if (!sides) return 'Not Detected';
    return sides.map(function (v) {
      return v === null ? 'Not Detected' : v;
    }).join(' / ');
  }

  /* One per-element prompt line: all four sides,
   * computed and authored, content box, flags. */
  function boxModelLine(comp, parent) {
    if (!comp || !comp.bbox) return null;
    var audit = auditComponent(comp, parent || null);
    var parts = [
      'Box model (top / right / bottom / left): ' +
      'padding computed ' +
      sidesText(audit.padding_computed) +
      '; margin computed ' +
      sidesText(audit.margin_computed) + ' (Measured)'
    ];
    if (audit.padding_authored ||
        audit.margin_authored) {
      parts.push('authored padding ' +
        sidesText(audit.padding_authored) +
        '; authored margin ' +
        sidesText(audit.margin_authored) + ' (Source)');
    } else {
      parts.push('authored margin/padding Not Detected ' +
        '(no inline or matched-rule declaration ' +
        'captured); build from the computed values');
    }
    if (audit.content_box) {
      parts.push('content box ' +
        round(audit.content_box.width) + ' x ' +
        round(audit.content_box.height) + 'px inside ' +
        'the ' + round(comp.bbox.width) + ' x ' +
        round(comp.bbox.height) + 'px outer box');
    }
    var hard = audit.flags.filter(function (f) {
      return f.kind !== 'authored-fluid';
    });
    if (hard.length) {
      parts.push('BOX MODEL FLAG: ' + hard.map(
        function (f) {
          if (f.kind === 'parent-overflow') {
            return f.property + ' overflows the parent ' +
              'content box by ' + f.overflow_px +
              'px (reproduce only if the screenshot ' +
              'shows deliberate bleed, otherwise the ' +
              'parent padding or width is wrong)';
          }
          if (f.kind ===
              'authored-computed-mismatch') {
            return f.property + ' authored ' +
              f.authored + ' but computed ' +
              f.computed + ' (delta ' + f.delta_px +
              'px; a later rule, inheritance or ' +
              'responsive condition changed it, build ' +
              'the computed value at this width)';
          }
          return f.kind + ' on ' + f.property +
            ' (expected ' + (f.expected || '?') +
            ', recorded ' + (f.recorded || '?') + ')';
        }).join('; '));
    }
    return '  - ' + parts.join('; ') + '.';
  }

  /* Summary lines for prompt build rules and report. */
  function auditLines(blueprint) {
    var audit = auditBlueprint(blueprint || {});
    var lines = [
      '**Box model hardening (PF7-034):** every element ' +
      'states margin and padding on all four sides ' +
      '(computed Measured, authored Source where ' +
      'captured) with its content box. Set Elementor ' +
      'container/widget padding and margin to those ' +
      'exact sides; never replace a measured side with ' +
      'a default. Where authored and computed differ, ' +
      'the flag says so and the computed value is what ' +
      'rendered at capture width. A parent-overflow ' +
      'flag means the margin box exceeds the parent ' +
      'content box by the stated px: reproduce only ' +
      'deliberate bleed the screenshot confirms.',
      '- Box model audit: ' + audit.checked +
      ' element(s) checked, ' + audit.flagged +
      ' flagged (' + audit.mismatch_count +
      ' authored/computed or sum mismatch(es), ' +
      audit.overflow_count + ' parent overflow(s), ' +
      audit.fluid_count + ' fluid authored value(s) ' +
      'noted, not mismatches).'
    ];
    audit.entries.forEach(function (entry) {
      lines.push('  - Flag in "' + entry.section +
        '", ' + entry.element + ': ' +
        entry.flags.map(function (f) {
          return f.kind + ' ' + f.property +
            (f.overflow_px !== undefined
              ? ' ' + f.overflow_px + 'px' : '') +
            (f.authored !== undefined
              ? ' authored ' + f.authored +
                ' vs computed ' + f.computed : '');
        }).join('; ') + '.');
    });
    return lines;
  }

  var api = {
    SIDES: SIDES,
    parsePx: parsePx,
    expandShorthand: expandShorthand,
    computedSides: computedSides,
    authoredSides: authoredSides,
    contentBoxOf: contentBoxOf,
    auditComponent: auditComponent,
    auditBlueprint: auditBlueprint,
    boxModelLine: boxModelLine,
    auditLines: auditLines
  };
  root.PixelForgeBoxModel = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);

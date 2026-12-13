/*
 * PixelForge Section Map confirm (owner order 2026-12-12,
 * PF7-017, following the three external evaluations: Claude
 * step 3, Section Map confirm, is the most certain fix for
 * section over-splitting).
 *
 * After a Full Page scan the owner sees the detected section
 * list with confidence scores and candidate marks, merges a
 * section into the previous one (toggle, undo by toggling
 * back), locks the count, and the prompt regenerates from the
 * locked map. This module is pure: it shapes the list from a
 * Blueprint and applies owner merges to a clone. The original
 * Blueprint is never mutated, so undo is exact.
 */
(function (root) {
  'use strict';

  function bodySections(blueprint) {
    var page = blueprint && blueprint.pages &&
      blueprint.pages[0];
    return ((page && page.sections) || []).filter(
      function (sec) {
        return sec && sec.type !== 'header' &&
          sec.type !== 'footer';
      });
  }

  function sectionName(section, index) {
    return (section && (section.suggested_name ||
      section.name)) ||
      ('Section ' + (index + 1) + ' (unnamed)');
  }

  function scoreOf(section) {
    var b = section && section.boundary;
    if (b && typeof b.score === 'number') return b.score;
    if (b && typeof b.confidence === 'number') {
      return b.confidence;
    }
    if (section && typeof section.confidence === 'number') {
      return section.confidence;
    }
    return null;
  }

  /* Detected list for the confirm UI. Candidate means the
   * boundary evidence was weak (PF7-016 scoring): likely a
   * Level 2 content group that belongs inside the section
   * above. The owner decides; nothing is merged silently. */
  function buildSectionMap(blueprint) {
    var sections = bodySections(blueprint);
    var entries = sections.map(function (section, i) {
      var b = section.boundary || {};
      var score = scoreOf(section);
      var candidate = !!b.candidate ||
        (score !== null && score < 0.6);
      return {
        index: i,
        id: section.id || ('section-' + (i + 1)),
        name: sectionName(section, i),
        type: section.type || 'section',
        score: score,
        candidate: candidate,
        review_status: b.review_status ||
          (candidate ? 'need-review' : 'high-confidence'),
        height: section.bbox && section.bbox.height
          ? Math.round(section.bbox.height) : null,
        /* PF7-034 inspect highlight: exact region box
         * (page coordinates) plus fragment marking so
         * hovering the list shows the region on the page,
         * unnamed fragments in a different colour. */
        bbox: section.bbox ||
          (section.root && section.root.bbox) || null,
        width: section.bbox && section.bbox.width
          ? Math.round(section.bbox.width) : null,
        unnamed: isUnnamed(sectionName(section, i)),
        fragment: isUnnamed(sectionName(section, i)) ||
          candidate,
        component_count: section.component_count || 0,
        can_merge: i > 0
      };
    });
    return {
      detected_count: entries.length,
      high_confidence: entries.filter(function (e) {
        return !e.candidate;
      }).length,
      need_review: entries.filter(function (e) {
        return e.candidate;
      }).length,
      entries: entries
    };
  }

  function unionBbox(a, b) {
    if (!a) return b || null;
    if (!b) return a;
    var x = Math.min(a.x || 0, b.x || 0);
    var y = Math.min(a.y || 0, b.y || 0);
    var right = Math.max((a.x || 0) + (a.width || 0),
      (b.x || 0) + (b.width || 0));
    var bottom = Math.max((a.y || 0) + (a.height || 0),
      (b.y || 0) + (b.height || 0));
    return { x: x, y: y, width: right - x,
      height: bottom - y };
  }

  /* Apply owner merges. mergeIndexes holds original detected
   * indexes (from buildSectionMap) that merge into the
   * previous surviving section. Consecutive merges chain
   * into the same survivor. Returns a cloned Blueprint with
   * section_map locked record; input untouched. */
  function applySectionMap(blueprint, mergeIndexes, options) {
    var clone = JSON.parse(JSON.stringify(blueprint || {}));
    var page = clone.pages && clone.pages[0];
    if (!page || !Array.isArray(page.sections)) return clone;
    var mergeSet = {};
    (mergeIndexes || []).forEach(function (i) {
      if (typeof i === 'number' && i > 0) mergeSet[i] = true;
    });
    var detected = bodySections(clone);
    var others = page.sections.filter(function (sec) {
      return sec && (sec.type === 'header' ||
        sec.type === 'footer');
    });
    var survivors = [];
    var merges = [];
    detected.forEach(function (section, i) {
      if (mergeSet[i] && survivors.length) {
        var target = survivors[survivors.length - 1];
        if (target.root && section.root) {
          section.root.parent_id = target.root.id;
          target.root.children = target.root.children || [];
          target.root.children.push(section.root);
          target.root.child_ids = target.root.child_ids || [];
          if (section.root.id) {
            target.root.child_ids.push(section.root.id);
          }
          target.root.bbox = unionBbox(target.root.bbox,
            section.root.bbox);
        }
        target.bbox = unionBbox(target.bbox, section.bbox);
        target.component_count =
          (target.component_count || 0) +
          (section.component_count || 0);
        target.merged_from = target.merged_from || [];
        target.merged_from.push({
          id: section.id || null,
          name: sectionName(section, i),
          type: section.type || 'section'
        });
        target.boundary = target.boundary || {};
        target.boundary.basis = target.boundary.basis || [];
        target.boundary.basis.push(
          'owner Section Map merge: "' +
          sectionName(section, i) +
          '" merged into this section as a content group');
        merges.push({
          merged_index: i,
          merged_id: section.id || null,
          merged_name: sectionName(section, i),
          into_id: target.id || null,
          into_name: sectionName(target,
            detected.indexOf(target))
        });
      } else {
        survivors.push(section);
      }
    });
    page.sections = survivors.concat(others);
    var autoReasons = (options && options.auto_reasons) ||
      {};
    merges.forEach(function (m) {
      var idx = m.merged_index;
      if (idx > 0 && autoReasons[idx]) {
        m.auto = true;
        m.reason = autoReasons[idx];
      }
    });
    clone.section_map = {
      locked: true,
      source: 'owner-confirmed',
      auto_merged_count: merges.filter(function (m) {
        return m.auto;
      }).length,
      detected_count: detected.length,
      locked_count: survivors.length,
      merges: merges,
      note: 'Section count locked by the owner in the ' +
        'Section Map confirm step; merged sections are ' +
        'Level 2 content groups inside the section above, ' +
        'not separate page sections.'
    };
    return clone;
  }

  /* Locked count after applying a merge selection, for the
   * UI counter before locking. */
  function lockedCount(map, mergeIndexes) {
    if (!map) return 0;
    var valid = (mergeIndexes || []).filter(function (i) {
      return typeof i === 'number' && i > 0 &&
        i < map.detected_count;
    });
    return map.detected_count - valid.length;
  }


  /* PF7-019 auto-merge (owner order: permanent solution for
   * over-segmentation, manual merge every time is not
   * acceptable). Candidate fragments auto-merge into the
   * previous section by default before the Section Map is
   * shown; the owner only undoes exceptions. Rules:
   * - heading-content binding: a heading band binds the
   *   following content group(s) when the background is
   *   continuous across the boundary;
   * - candidate (score below 0.60), card-group and unnamed
   *   fragments with background continuity (no measured
   *   background transition, i.e. no visual separator)
   *   merge into the previous section;
   * - a heading band sharing the previous background with
   *   no visual separator and binding nothing following
   *   merges into the previous section;
   * - notification/toast bands are not page sections.
   * A measured background transition is a visual separator
   * and protects a band from auto-merge. Stored owner
   * corrections per site origin override the rules. */
  function bgOf(section) {
    var st = (section && section.root &&
      section.root.styles) || {};
    var bg = st['background-color'] ||
      (section && section.root && section.root.background &&
        section.root.background.color) || null;
    if (!bg || bg === 'rgba(0, 0, 0, 0)' ||
        bg === 'transparent') return null;
    return bg;
  }
  function hasSignal(section, signal) {
    var w = section && section.boundary &&
      section.boundary.evidence_weights;
    return Array.isArray(w) && w.some(function (x) {
      return x && x.signal === signal;
    });
  }
  function bgContinuous(prev, section) {
    if (hasSignal(section, 'background-transition')) {
      return false;
    }
    var a = bgOf(prev), b = bgOf(section);
    if (a && b) return a === b;
    return true;
  }
  function isUnnamed(name) {
    return /\(unnamed\)/.test(name) ||
      /^section \d+$/i.test(name.trim());
  }
  function isCardGroup(section, name) {
    var b = section.boundary || {};
    /* A heading-led band with its own heading name is a
     * section heading, not a card group, even when the
     * section type was classified card-group. */
    if (b.kind === 'heading-led' &&
        !/card group/i.test(name)) return false;
    return /card group/i.test(name) ||
      b.hierarchy_level ===
        'level-2-content-group-candidate' ||
      /^(card|carousel|grid|accordion)/i.test(
        section.type || '');
  }
  function isHeadingBand(section, name) {
    var b = section.boundary || {};
    if (isUnnamed(name) || isCardGroup(section, name)) {
      return false;
    }
    if (/notification|toast/i.test(name)) return false;
    return b.kind === 'heading-led' ||
      hasSignal(section, 'heading-change');
  }
  function normName(name) {
    return String(name || '').toLowerCase()
      .replace(/\s+/g, ' ').trim();
  }
  function originOf(blueprint) {
    var url = blueprint && blueprint.source &&
      blueprint.source.url;
    try {
      return url ? new URL(url).origin : null;
    } catch (e) { return null; }
  }
  function patternKey(origin) {
    return 'pf_section_map_' + origin;
  }
  /* Owner correction pattern stored per origin: final merge
   * names plus kept names (auto-merges the owner undid), so
   * a rescan of the same site reapplies the same map. */
  function patternFromSelection(blueprint, mergeIndexes,
      autoIndexes) {
    var sections = bodySections(blueprint);
    var mergeSet = {};
    (mergeIndexes || []).forEach(function (i) {
      mergeSet[i] = true;
    });
    var merges = [], kept = [];
    sections.forEach(function (section, i) {
      if (i === 0) return;
      var name = sectionName(section, i);
      if (mergeSet[i]) {
        var into = i - 1;
        while (into > 0 && mergeSet[into]) into--;
        merges.push({ merged_name: name,
          into_name: sectionName(sections[into], into) });
      } else if ((autoIndexes || []).indexOf(i) !== -1) {
        kept.push(name);
      }
    });
    return { origin: originOf(blueprint), merges: merges,
      kept: kept, saved_at: new Date().toISOString() };
  }
  function autoMergePlan(blueprint, storedPattern) {
    var sections = bodySections(blueprint);
    var names = sections.map(function (sec, i) {
      return sectionName(sec, i);
    });
    var reasons = {};
    function mark(i, reason) {
      if (i > 0 && !reasons[i]) reasons[i] = reason;
    }
    /* Pass 1: heading-content binding. */
    var boundHeads = {};
    sections.forEach(function (section, i) {
      if (!isHeadingBand(section, names[i])) return;
      for (var j = i + 1; j < sections.length; j++) {
        var next = sections[j];
        if (isHeadingBand(next, names[j])) break;
        var score = scoreOf(next);
        var contentGroup = isUnnamed(names[j]) ||
          /notification|toast/i.test(names[j]) ||
          (score !== null && score < 0.6) ||
          (score !== null && score < 0.85 &&
           bgContinuous(sections[j - 1], next) &&
           !isHeadingBand(next, names[j]));
        if (!contentGroup) break;
        /* PF7-021: a measured background transition inside
         * one visual section (heading band, then card band)
         * must not break heading-content binding; only a
         * strong section (score >= 0.85, handled above)
         * stops the bind. */
        mark(j, 'heading-content binding: content group ' +
          'under heading "' + names[i] + '" with ' +
          'continuous background, no visual separator');
        boundHeads[i] = true;
      }
    });
    /* Pass 2: candidate / fragment auto-merge. */
    sections.forEach(function (section, i) {
      if (i === 0 || reasons[i]) return;
      var score = scoreOf(section);
      var candidate = !!(section.boundary &&
        section.boundary.candidate) ||
        (score !== null && score < 0.6);
      var continuous = bgContinuous(sections[i - 1],
        section);
      if (/notification|toast/i.test(names[i])) {
        mark(i, 'notification/toast band is not a page ' +
          'section');
        return;
      }
      if (isHeadingBand(section, names[i])) {
        if (!boundHeads[i] && candidate && continuous) {
          mark(i, 'heading band sharing the previous ' +
            'background with no visual separator ' +
            '(background continuity across the boundary)');
        }
        return;
      }
      if (candidate || isUnnamed(names[i]) ||
          (isCardGroup(section, names[i]) &&
           (score === null || score < 0.6))) {
        mark(i, (isCardGroup(section, names[i])
          ? 'card-group content group'
          : isUnnamed(names[i])
            ? 'unnamed fragment'
            : 'candidate section (confidence ' +
              (score === null ? 'Not Detected'
                : Math.round(score * 100) + '%') + ')') +
          ' (PF7-021: candidate Level 2 group auto-merges ' +
          'even when an inner band background differs; ' +
          'only strong evidence keeps it a section); ' +
          'Level 2 content group inside the previous ' +
          'section');
      }
    });
    /* Stored owner corrections override the rules. */
    var storedApplied = 0;
    if (storedPattern) {
      (storedPattern.merges || []).forEach(function (m) {
        var idx = names.findIndex(function (n) {
          return normName(n) ===
            normName(m.merged_name);
        });
        if (idx > 0 && !reasons[idx]) {
          reasons[idx] = 'stored owner correction for ' +
            'this site origin (same merge pattern ' +
            'reapplied on rescan)';
          storedApplied++;
        }
      });
      (storedPattern.kept || []).forEach(function (name) {
        var idx = names.findIndex(function (n) {
          return normName(n) === normName(name);
        });
        if (idx > 0 && reasons[idx]) {
          delete reasons[idx];
          storedApplied++;
        }
      });
    }
    var mergeIndexes = Object.keys(reasons).map(Number)
      .sort(function (a, b) { return a - b; });
    return {
      merge_indexes: mergeIndexes,
      reasons: reasons,
      auto_count: mergeIndexes.length,
      stored_applied: storedApplied,
      detected_count: sections.length,
      result_count: sections.length - mergeIndexes.length
    };
  }


  /* PF7-021 dedupe nested duplicate bands: same/near-same
   * box (height within 2px, overlapping area at least 90
   * percent of the smaller box) counted more than once,
   * e.g. three hero wrappers at 601.6px. Keep the
   * content-rich band; drop empty duplicates. Zero-height
   * unnamed bands are not sections. */
  function boxOf(section) {
    return (section && (section.bbox ||
      (section.root && section.root.bbox))) || {};
  }
  function richness(section) {
    var n = section.component_count || 0;
    (function walk(c) {
      if (!c) return;
      n++;
      (c.children || []).forEach(walk);
    })(section.root);
    return n;
  }
  function overlapRatio(a, b) {
    var ax = a.x || 0, ay = a.y || 0;
    var bx = b.x || 0, by = b.y || 0;
    var w = Math.min(ax + (a.width || 0),
      bx + (b.width || 0)) - Math.max(ax, bx);
    var h = Math.min(ay + (a.height || 0),
      by + (b.height || 0)) - Math.max(ay, by);
    if (w <= 0 || h <= 0) return 0;
    var smaller = Math.min((a.width || 0) * (a.height || 0),
      (b.width || 0) * (b.height || 0));
    return smaller > 0 ? (w * h) / smaller : 0;
  }
  function dedupeSections(blueprint) {
    var clone = JSON.parse(JSON.stringify(blueprint || {}));
    var page = clone.pages && clone.pages[0];
    if (!page || !Array.isArray(page.sections)) {
      return { blueprint: clone, dropped: [] };
    }
    var detected = bodySections(clone);
    var others = page.sections.filter(function (sec) {
      return sec && (sec.type === 'header' ||
        sec.type === 'footer');
    });
    var dropped = [];
    var dropSet = {};
    detected.forEach(function (section, i) {
      var box = boxOf(section);
      var name = sectionName(section, i);
      if ((!box.height || box.height <= 0) &&
          isUnnamed(name)) {
        dropSet[i] = true;
        dropped.push({ index: i, name: name,
          reason: 'zero-height unnamed band is not a ' +
            'page section' });
      }
    });
    for (var i = 0; i < detected.length; i++) {
      if (dropSet[i]) continue;
      for (var j = i + 1; j < detected.length; j++) {
        if (dropSet[j]) continue;
        var a = boxOf(detected[i]), b = boxOf(detected[j]);
        if (Math.abs((a.height || 0) - (b.height || 0)) > 2) {
          continue;
        }
        if (overlapRatio(a, b) < 0.9) continue;
        var richI = richness(detected[i]);
        var richJ = richness(detected[j]);
        var drop = richJ > richI ? i : j;
        var keep = drop === i ? j : i;
        dropSet[drop] = true;
        dropped.push({ index: drop,
          name: sectionName(detected[drop], drop),
          kept_name: sectionName(detected[keep], keep),
          reason: 'duplicate nested band: same box ' +
            '(height within 2px, overlapping); kept the ' +
            'content-rich band "' +
            sectionName(detected[keep], keep) + '"' });
        if (drop === i) break;
      }
    }
    page.sections = detected.filter(function (sec, i) {
      return !dropSet[i];
    }).concat(others);
    return { blueprint: clone, dropped: dropped,
      detected_count: detected.length };
  }

  /* PF7-021: auto-merge applies BEFORE report and prompt
   * generation, not only in the Section Map UI. Dedupe,
   * then auto-merge plan, then apply. Owner-locked maps
   * are respected unchanged. */
  function applyAutoMerge(blueprint, storedPattern) {
    if (!blueprint || (blueprint.section_map &&
        blueprint.section_map.locked)) return blueprint;
    var deduped = dedupeSections(blueprint);
    var plan = autoMergePlan(deduped.blueprint,
      storedPattern);
    if (!deduped.dropped.length && !plan.merge_indexes.length) {
      return blueprint;
    }
    var merged = applySectionMap(deduped.blueprint,
      plan.merge_indexes, { auto_reasons: plan.reasons });
    var after = bodySections(merged).length;
    merged.section_map = {
      locked: false,
      source: 'auto-merge',
      detected_count: deduped.detected_count,
      deduped_count: deduped.dropped.length,
      deduped: deduped.dropped,
      auto_merged_count: plan.auto_count,
      after_auto_merge_count: after,
      locked_count: after,
      merges: (merged.section_map &&
        merged.section_map.merges) || [],
      note: 'Auto-merge applied before report and prompt ' +
        'generation (PF7-021): ' + deduped.detected_count +
        ' detected, ' + deduped.dropped.length +
        ' duplicate/zero-height band(s) dropped, ' +
        plan.auto_count + ' auto-merged, ' + after +
        ' section(s) after auto-merge. Owner can undo ' +
        'exceptions in the Section Map and lock.'
    };
    return merged;
  }

  var api = {
    buildSectionMap: buildSectionMap,
    applySectionMap: applySectionMap,
    lockedCount: lockedCount,
    bodySections: bodySections,
    autoMergePlan: autoMergePlan,
    dedupeSections: dedupeSections,
    applyAutoMerge: applyAutoMerge,
    patternFromSelection: patternFromSelection,
    originOf: originOf,
    patternKey: patternKey
  };
  root.PixelForgeSectionMap = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);

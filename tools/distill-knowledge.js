#!/usr/bin/env node
/*
 * PixelForge: Knowledge Pack distiller.
 *
 * Reads the Elementor Knowledge Pack in ../knowledge-pack (live runtime dump
 * from a real Elementor + Elementor Pro install) and generates the compact
 * runtime knowledge files the extension maps with:
 *
 *   extension/knowledge/pack-knowledge.js   loader: window.PF_PACK core data
 *   extension/knowledge/pack-widgets-1.js   chunk: full widget records
 *   extension/knowledge/pack-widgets-2.js   chunk: full widget records
 *   ...                                     (as many chunks as needed)
 *
 * Why the split: the generated knowledge used to be one 1.38 MB file, which
 * cannot be synced to GitHub through the file API (single-argument limit of
 * about 128 KB), so it was missing from the repo. The loader now carries
 * only the core data (provenance, blacklist, counts, container stack,
 * shared Advanced stack, breakpoint model, style-system essentials) plus a
 * widget index WITHOUT controls or behaviour text. Each chunk file appends
 * full widget records (controls and behaviour included) into
 * PF_PACK.widgets, in whitelist order, and is kept under 110 KB. Every
 * consumer must load the loader first, then all chunks in numeric order.
 * The loader records the exact file list in PF_PACK.knowledge_files.
 *
 * What is kept per widget (whitelist.json, classic widgets only):
 *   name, title, pro flag, categories, advanced_selector_target,
 *   behaviour coverage, a condensed capability summary and the limitations
 *   list from the widget's behaviour notes, its render structure, and the
 *   native control list reduced to what mapping decisions need:
 *   control id, tab, type, whether the control carries CSS selectors, and
 *   whether it is responsive. Defaults, options, ranges and conditions are
 *   dropped on purpose to keep the runtime files small.
 *
 * Owner rules baked in:
 *   - The HTML widget is never used or recommended. Its whitelist entry is
 *     kept only as a flagged blacklist record with no controls, so the
 *     mapper can explicitly refuse it.
 *   - Atomic (v4) widgets are not in the whitelist and never appear here.
 *
 * Usage: node tools/distill-knowledge.js
 * Prints the widget/control counts and every generated file with its size.
 * Stale chunk files from a previous run are removed before writing.
 */
'use strict';

var crypto = require('crypto');
var profiles = require('./knowledge-profiles');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var PACK = path.join(ROOT, 'knowledge-pack');
var KNOWLEDGE_DIR = path.join(ROOT, 'extension', 'knowledge');
var LOADER_OUT = path.join(KNOWLEDGE_DIR, 'pack-knowledge.js');
var CHUNK_PREFIX = 'pack-widgets-';
var MAX_CHUNK_BYTES = 105000; // Hard cap per chunk file, wrapper included.

var BLACKLIST = ['html'];

/* Phase 3 B1/B2 (owner decision D1): the Knowledge Pack has its own
 * identity, derived from baseline versions + dump date + content
 * fingerprint, separate from the extension version (0.0.02, never
 * stamped on pack data again) and from the Blueprint schema_version.
 * PACK_SCHEMA_VERSION is the PixelForge-declared shape version of
 * the pack data this distiller consumes; it changes only when pack
 * field meaning/shape changes, not on a new dump in the same shape.
 * Design: schemas/README.md, Phase 3 Groups A-B. */
var PACK_SCHEMA_VERSION = '1.0';

function collectPackFiles(packDir, prefix) {
  prefix = prefix || '';
  var out = [];
  fs.readdirSync(path.join(packDir, prefix), { withFileTypes: true })
    .sort(function (a, b) { return a.name < b.name ? -1 : 1; })
    .forEach(function (entry) {
      var rel = prefix ? prefix + '/' + entry.name : entry.name;
      if (entry.isDirectory()) {
        out = out.concat(collectPackFiles(packDir, rel));
      } else if (entry.isFile()) {
        out.push(rel);
      }
    });
  return out;
}

/* B3: deterministic fingerprint over every file under the pack
 * directory (sorted relative path + per-file SHA-256, hashed again).
 * An integrity record for drift detection, not a security claim. */
function computePackFingerprint(packDir) {
  var files = collectPackFiles(packDir);
  var overall = crypto.createHash('sha256');
  var entries = files.map(function (rel) {
    var bytes = fs.readFileSync(path.join(packDir, rel));
    var hash = crypto.createHash('sha256').update(bytes).digest('hex');
    overall.update(rel + '\0' + hash + '\n', 'utf8');
    return { path: rel, sha256: hash, bytes: bytes.length };
  });
  return {
    algorithm: 'sha256',
    value: overall.digest('hex'),
    file_count: files.length,
    scope: 'every file under knowledge-pack/ (sorted relative path ' +
      'plus per-file SHA-256, hashed again)',
    kind: 'integrity-record-not-a-security-claim',
    files: entries
  };
}

function buildPackIdentity(meta, whitelist, fingerprint) {
  var dumpDate = String(meta.generated_at || '').slice(0, 10);
  var atomic = meta.atomic_editor || {};
  var enrichment = meta.enrichment || {};
  var notDetected = [];
  var parentThemeVersion = meta.parent_theme_version || null;
  if (!parentThemeVersion) {
    notDetected.push('baseline_environment.parent_theme_version');
  }
  return {
    pack_version: 'kp-e' + (meta.elementor || 'unknown') +
      '-pro' + (meta.elementor_pro || 'unknown') + '-' +
      dumpDate.replace(/-/g, '') + '-' +
      fingerprint.value.slice(0, 12),
    pack_schema_version: PACK_SCHEMA_VERSION,
    baseline_environment: {
      wordpress: meta.wordpress || null,
      php: meta.php || null,
      theme: meta.theme || null,
      theme_version: meta.theme_version || null,
      parent_theme: meta.parent_theme || null,
      parent_theme_version: parentThemeVersion,
      elementor: meta.elementor || null,
      elementor_pro: meta.elementor_pro || null,
      kit_id: meta.kit_id === undefined ? null : meta.kit_id,
      atomic_experiment: {
        e_atomic_elements_active:
          !!atomic.experiment_e_atomic_elements_active,
        experiments: atomic.experiments || {}
      }
    },
    dump: {
      generated_at: meta.generated_at || null,
      date: dumpDate || null,
      route: meta.dump_route || null
    },
    enrichment: {
      date: enrichment.date || null,
      method: enrichment.method || null,
      files_changed: enrichment.files_changed === undefined
        ? null : enrichment.files_changed
    },
    counts: Object.assign({}, meta.counts || {}, {
      whitelist_widgets: (whitelist.widgets || []).length,
      excluded_atomic_widgets:
        (whitelist.excluded_atomic || []).length
    }),
    fingerprint: {
      algorithm: fingerprint.algorithm,
      value: fingerprint.value,
      file_count: fingerprint.file_count,
      scope: fingerprint.scope,
      kind: fingerprint.kind
    },
    evidence: 'Source',
    confidence: 'High',
    baseline_status: 'unverified-for-target',
    not_detected: notDetected
  };
}

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(PACK, rel), 'utf8'));
}

function condense(text, max) {
  if (!text) return '';
  var clean = String(text).replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  // Prefer cutting at a sentence boundary near the limit.
  var slice = clean.slice(0, max);
  var lastStop = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  if (lastStop > max * 0.5) return slice.slice(0, lastStop + 1);
  var lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > 0 ? slice.slice(0, lastSpace) : slice) + '...';
}

function minimalControls(controls) {
  return (controls || []).map(function (c) {
    /* c = C4 role code (see profile_schema.role_codes in loader). */
    var out = { i: c.id, t: c.tab || '', y: c.type || '',
      c: profiles.roleCode(c) };
    if (c.selectors) out.s = 1;
    if (c.responsive) out.r = 1;
    if (c.group_field_of) out.g = c.group_field_of;
    return out;
  });
}

function chunkHeader(index, total) {
  return [
    '/*',
    ' * PixelForge: distilled Knowledge Pack, widget chunk ' + index + ' of ' + total + '.',
    ' *',
    ' * GENERATED FILE. Do not edit by hand. Regenerate with:',
    ' *   node tools/distill-knowledge.js',
    ' * Source: knowledge-pack/ (live Elementor + Elementor Pro runtime dump).',
    ' *',
    ' * Load order: knowledge/pack-knowledge.js (loader) first, then the',
    ' * pack-widgets-N.js chunks in numeric order. This chunk appends its',
    ' * full widget records (controls and behaviour) into PF_PACK.widgets,',
    ' * replacing the loader index entries for those widgets.',
    ' */'
  ].join('\n');
}

function chunkBody(records, index, total) {
  return chunkHeader(index, total) + '\n(function (root) {\n  \'use strict\';\n' +
    '  var P = root.PF_PACK;\n' +
    '  if (!P) { P = root.PF_PACK = { widgets: {} }; }\n' +
    '  if (!P.widgets) P.widgets = {};\n' +
    '  var W = ' + JSON.stringify(records) + ';\n' +
    '  Object.keys(W).forEach(function (k) { P.widgets[k] = W[k]; });\n' +
    '})(typeof window !== \'undefined\' ? window : globalThis);\n';
}

function main() {
  var meta = readJson('meta.json');
  var whitelist = readJson('whitelist.json');
  var breakpointsRaw = readJson('breakpoints.json');
  var containerRaw = readJson('container.json');
  var advancedRaw = readJson('advanced-shared.json');
  var styleRaw = readJson('style-system.json');
  var verificationRaw = readJson('behaviour-verification.json');
  var renderVerified = {};
  Object.keys(verificationRaw.widgets || {}).forEach(function (n) {
    if (verificationRaw.widgets[n].verified_by_render) {
      renderVerified[n] = true;
    }
  });
  var groupTypes = profiles.groupControlTypes(PACK);
  var kb = profiles.loadHandWritten(KNOWLEDGE_DIR);
  var reconciliation = profiles.reconcileHandWritten(
    { packDir: PACK, kb: kb });
  var profileCtx = {
    packDir: PACK,
    renderVerified: renderVerified,
    groupTypeNames: groupTypes.map(function (g) { return g.name; }),
    validationDate: String(meta.generated_at || '').slice(0, 10),
    elementor: meta.elementor || null,
    elementorPro: meta.elementor_pro || null
  };

  var fullRecords = {};   // name -> full widget record (goes into chunks)
  var indexRecords = {};  // name -> light index entry (goes into the loader)
  var order = [];
  var counts = { total: 0, free: 0, pro: 0, blacklisted: 0, controls: 0 };

  whitelist.widgets.forEach(function (entry) {
    var name = entry.name;
    counts.total++;
    order.push(name);
    var file = readJson(path.join('widgets', name + '.json'));
    var behaviour = file.behaviour || {};
    var handFound = profiles.handWrittenEntryFor(name, kb);
    var sampleText = '';
    try {
      sampleText = fs.readFileSync(path.join(PACK, 'samples', 'html',
        name + '.html'), 'utf8');
    } catch (e) { sampleText = ''; }
    var overlay = profiles.handWrittenOverlay(name, kb, {
      sampleText: sampleText,
      behaviourText: JSON.stringify(behaviour)
    });
    var profile = profiles.buildProfile(name, entry, file,
      Object.assign({}, profileCtx,
        { handWritten: !!handFound }));
    /* D2: conflicts touching this widget ride on its record as
     * limitations with both claims named. */
    var conflicts = reconciliation.conflicts.filter(function (c) {
      return c.entry === name ||
        (handFound && c.entry === 'pattern:' + handFound.key);
    });
    var fallbacks = [];
    if (overlay) {
      overlay.limits.forEach(function (l) {
        if (l.css_fallback) {
          fallbacks.push({ id: l.id, pattern: l.css_fallback,
            source: 'hand-written knowledge base' });
        }
      });
    }
    if (profile.status.recommendable) {
      fallbacks.push({
        id: 'custom-css-gap',
        pattern: 'For a genuine native gap only: paste scoped rules ' +
          'starting with the selector keyword into Advanced > ' +
          'Custom CSS (Pro), appending verified inner classes ' +
          'where needed. Content stays in native fields.',
        source: 'style-system.json (custom_css_pro)'
      });
    }
    if (BLACKLIST.indexOf(name) !== -1) {
      fullRecords[name] = {
        name: name,
        title: entry.title || name,
        pro: !!entry.pro,
        categories: file.categories || [],
        blacklisted: true,
        blacklisted_reason: 'The HTML widget is never used or recommended: its content can only be edited by editing code. PixelForge always rebuilds with native widgets instead.',
        advanced_selector_target: 'none',
        behaviour_coverage: behaviour.coverage || 'full',
        capability: '',
        render_structure: '',
        limitations: [{
          text: 'Blacklisted: never used or recommended; rebuild ' +
            'with native widgets instead.',
          source: 'PixelForge policy'
        }],
        css_fallbacks: [],
        profile: profile,
        controls: []
      };
      counts.blacklisted++;
    } else {
      var controls = minimalControls(file.controls);
      counts.controls += controls.length;
      if (entry.pro) counts.pro++; else counts.free++;
      fullRecords[name] = {
        name: name,
        title: file.title || entry.title || name,
        pro: !!entry.pro,
        categories: file.categories || [],
        advanced_selector_target: file.advanced_selector_target || 'wrapper',
        behaviour_coverage: behaviour.coverage || (file.behaviour ? 'partial' : 'none'),
        capability: condense(behaviour.how_it_works, 320),
        render_structure: condense(behaviour.render_structure, 300),
        limitations: (behaviour.limitations || []).map(function (l) {
          return { text: condense(l, 220),
            source: 'pack behaviour limitations' };
        }),
        css_fallbacks: fallbacks,
        profile: profile,
        controls: controls
      };
      if (overlay) fullRecords[name].hand_written_overlay = overlay;
      if (conflicts.length) {
        fullRecords[name].knowledge_conflicts = conflicts;
      }
    }
    var full = fullRecords[name];
    /* Loader index stays lean (full record replaces it from the
     * chunks); name is the map key, categories live in the chunk. */
    indexRecords[name] = {
      title: full.title,
      pro: full.pro,
      advanced_selector_target: full.advanced_selector_target,
      behaviour_coverage: full.behaviour_coverage || 'none',
      placeable: profile.status.placeable,
      recommendable: profile.status.recommendable
    };
    if (full.blacklisted) {
      indexRecords[name].blacklisted = true;
      indexRecords[name].blacklisted_reason = full.blacklisted_reason;
    }
  });

  /* ---- Split the full records into size-capped chunks, in order. ---- */
  var chunkRecordSets = [];
  var current = {};
  var currentNames = [];
  order.forEach(function (name) {
    var trial = {};
    currentNames.concat([name]).forEach(function (n) { trial[n] = fullRecords[n]; });
    var trialBytes = Buffer.byteLength(chunkBody(trial, 1, 1), 'utf8');
    if (currentNames.length && trialBytes > MAX_CHUNK_BYTES) {
      chunkRecordSets.push(current);
      current = {};
      currentNames = [];
    }
    current[name] = fullRecords[name];
    currentNames.push(name);
  });
  if (currentNames.length) chunkRecordSets.push(current);

  var chunkNames = chunkRecordSets.map(function (_, i) {
    return CHUNK_PREFIX + (i + 1) + '.js';
  });
  var knowledgeFiles = ['pack-knowledge.js'].concat(chunkNames);

  /* ---- Core data for the loader. ---- */
  var suffixes = {
    desktop: '',
    laptop: '_laptop',
    tablet_extra: '_tablet_extra',
    tablet: '_tablet',
    mobile_extra: '_mobile_extra',
    mobile: '_mobile',
    widescreen: '_widescreen'
  };
  var bpModes = {};
  Object.keys(breakpointsRaw.breakpoints || {}).forEach(function (key) {
    var b = breakpointsRaw.breakpoints[key];
    bpModes[key] = {
      label: b.label,
      value: b.value,
      direction: b.direction,
      is_enabled: !!b.is_enabled,
      suffix: suffixes[key] || ''
    };
  });
  bpModes.desktop = {
    label: 'Desktop', value: null, direction: 'base', is_enabled: true, suffix: ''
  };

  var identity = buildPackIdentity(meta, whitelist,
    computePackFingerprint(PACK));
  var pack = {
    identity: identity,
    generated_from: {
      pack_generated_at: meta.generated_at || '',
      site: meta.site || '',
      wordpress: meta.wordpress || '',
      php: meta.php || '',
      elementor: meta.elementor || '',
      elementor_pro: meta.elementor_pro || '',
      theme: meta.theme || '',
      theme_version: meta.theme_version || '',
      parent_theme: meta.parent_theme || '',
      kit_id: meta.kit_id === undefined ? null : meta.kit_id,
      atomic_experiment_active:
        !!(meta.atomic_editor &&
          meta.atomic_editor.experiment_e_atomic_elements_active)
    },
    blacklist: BLACKLIST.slice(),
    counts: counts,
    knowledge_files: knowledgeFiles,
    /* Phase 3 Groups C-D profile layer (v4 section 8.2). */
    profile_schema: {
      fields: profiles.PROFILE_FIELDS,
      classification_rule: 'Role code c per control, derived only ' +
        'from pack tab/type/id/group-parent/responsive evidence: ' +
        'advanced tab, then typography, then layout, then ' +
        'content/style tab; structural/unplaceable = n (Not ' +
        'Detected), never guessed; r added when responsive.',
      role_codes: { c: 'content', l: 'layout', s: 'style',
        t: 'typography', r: 'responsive', a: 'advanced',
        n: 'not-detected' },
      selector_flavours: profiles.SELECTOR_FLAVOURS,
      group_control_types: groupTypes,
      condition_cap: profiles.CONDITION_CAP,
      condition_policy: 'Owner decision D3: recommendable widgets ' +
        'keep at most condition_cap conditional controls with ' +
        'conditions and short scalar defaults; dropped counts are ' +
        'recorded per widget in profile.conditional.dropped.',
      partial_policy: 'Owner decision D4: partial-coverage ' +
        'widgets are labelled, lower-confidence, and routed ' +
        'around where a full-coverage alternative exists; shared ' +
        'stacks are never recommended as placeable widgets.',
      overlay_policy: 'Owner decision D6: hand-written knowledge ' +
        'is merged into generated records as hand_written_overlay ' +
        'with provenance and per-target verification status; pack ' +
        'control existence wins for availability (D2).',
      purpose_policy: 'Purpose/use cases are Inferred from the ' +
        'pack behaviour first sentence plus categories, in ' +
        'original words; partial coverage lowers confidence.',
      known_bugs_policy: 'known_bugs.status none-verified means ' +
        'no verified bug/compatibility note is recorded; it is ' +
        'not a claim that none exist.'
    },
    absence_records: profiles.ABSENCE_INVENTORY,
    pattern_profiles: profiles.patternProfiles(kb, profileCtx),
    hand_written_reconciliation: {
      inventory: reconciliation.inventory,
      discrepancy_count: reconciliation.discrepancy_count,
      conflicts: reconciliation.conflicts.map(function (c) {
        return { entry: c.entry, kind: c.kind, key: c.key || null };
      }),
      conflicts_detail: 'Full report: tools/knowledge-profiles.js ' +
        'reconcile -> tests/capture/hand-written-reconciliation.json',
      rule: 'Pack control existence wins for availability; ' +
        'hand-written inner classes stand only with verification ' +
        'status; conflicts recorded with both claims named (D2).'
    },
    widgets: indexRecords,
    container: {
      note: 'Container control stack from container.json. Control keys: i=id, t=tab, y=type, c=role code, s=selectors, r=responsive, g=group parent.',
      control_count: (containerRaw.container && containerRaw.container.count) || (containerRaw.container ? containerRaw.container.controls.length : 0),
      controls: minimalControls(containerRaw.container ? containerRaw.container.controls : []),
      profile: profiles.containerProfile(kb, containerRaw, profileCtx)
    },
    advanced_shared: {
      note: condense(advancedRaw.note, 220),
      control_count: advancedRaw.control_count || (advancedRaw.controls || []).length,
      identical_on_all_classic_widgets: advancedRaw.identical_on_all_classic_widgets || 0,
      selector_variable_controls: advancedRaw.selector_variable_controls || 0,
      controls: minimalControls(advancedRaw.controls)
    },
    breakpoints: {
      feature_name: 'Additional Custom Breakpoints',
      order_wide_to_narrow: ['widescreen', 'desktop', 'laptop', 'tablet_extra', 'tablet', 'mobile_extra', 'mobile'],
      modes: bpModes,
      kit_viewport: breakpointsRaw.kit_viewport_settings || {}
    },
    style_system: {
      selector_rule: 'In Elementor Custom CSS (a Pro control in the Advanced tab), the word selector stands for the element own outermost wrapper. The replacement is a plain word substitution, so every rule starts with the selector keyword. Reaching an inner part means appending that widget real output classes, for example selector .elementor-heading-title. For widgets whose Advanced stack flavour is widget-container, the shared Advanced controls (margin, padding, background, border, shadow, transform) land on selector > .elementor-widget-container instead; each widget entry records its flavour in advanced_selector_target.',
      custom_css_control: (styleRaw.custom_css_pro && styleRaw.custom_css_pro.control) || 'Pro adds a custom_css code control to the Advanced tab of every classic element.',
      responsive_suffixes: suffixes,
      responsive_rule: 'A responsive setting stores its desktop value under the plain control key and each device value under the key plus the device suffix (for example font_size, font_size_tablet, font_size_mobile). Values inherit downward: a device with no stored value uses the next wider device value. Widescreen is a min-width layer on top of desktop. Non-desktop rules are emitted inside media queries built from the active breakpoint values.',
      where_css_lands: condense(styleRaw.where_css_lands, 120),
      overview: condense(styleRaw.overview, 120)
    }
  };

  var header = [
    '/*',
    ' * PixelForge: distilled Knowledge Pack (runtime knowledge), LOADER.',
    ' *',
    ' * GENERATED FILE. Do not edit by hand. Regenerate with:',
    ' *   node tools/distill-knowledge.js',
    ' * Source: knowledge-pack/ (live Elementor + Elementor Pro runtime dump).',
    ' *',
    ' * This loader defines window.PF_PACK with the core data and a widget',
    ' * index WITHOUT controls or behaviour text. The full widget records',
    ' * live in the pack-widgets-N.js chunk files listed in',
    ' * PF_PACK.knowledge_files; load them after this file, in order, or',
    ' * PF_PACK.widgets will only contain index entries.',
    ' *',
    ' * Control entries are minimal on purpose: { i: id, t: tab, y: type,',
    ' * c: role code (profile_schema.role_codes), s: carries CSS',
    ' * selectors, r: responsive, g: group parent id }. Conditions and',
    ' * short defaults are kept capped per recommendable widget in',
    ' * profile.conditional (owner decision D3); the rest of the pack',
    ' * defaults/options/ranges stay in the Knowledge Pack, with dropped',
    ' * counts recorded per widget.',
    ' *',
    ' * PF_PACK.identity is the Knowledge Pack own version identity',
    ' * (pack_version, pack_schema_version, baseline environment, dump',
    ' * and enrichment provenance, content fingerprint), derived from',
    ' * the baseline versions, dump date and pack bytes. It is not the',
    ' * extension version and the baseline is unverified for any target.',
    ' *',
    ' * The HTML widget appears only as a flagged blacklist record with no',
    ' * controls: it is never mapped and never recommended. Atomic (v4)',
    ' * widgets are not present at all (classic whitelist only).',
    ' */'
  ].join('\n');

  var loaderBody = header + '\n(function (root) {\n  \'use strict\';\n  var PF_PACK = ' +
    JSON.stringify(pack) + ';\n' +
    '  root.PF_PACK = PF_PACK;\n' +
    '  if (typeof module !== \'undefined\' && module.exports) { module.exports = PF_PACK; }\n' +
    '})(typeof window !== \'undefined\' ? window : globalThis);\n';

  /* ---- Remove stale chunks, then write loader + chunks. ---- */
  fs.readdirSync(KNOWLEDGE_DIR).forEach(function (f) {
    if (f.indexOf(CHUNK_PREFIX) === 0 && f.slice(-3) === '.js') {
      fs.unlinkSync(path.join(KNOWLEDGE_DIR, f));
    }
  });

  var written = [];
  fs.writeFileSync(LOADER_OUT, loaderBody, 'utf8');
  written.push(['pack-knowledge.js', fs.statSync(LOADER_OUT).size]);

  chunkRecordSets.forEach(function (records, i) {
    var fileName = chunkNames[i];
    var body = chunkBody(records, i + 1, chunkRecordSets.length);
    var out = path.join(KNOWLEDGE_DIR, fileName);
    fs.writeFileSync(out, body, 'utf8');
    written.push([fileName, fs.statSync(out).size]);
  });

  console.log('Pack identity: ' + identity.pack_version +
    ' (pack schema ' + identity.pack_schema_version +
    ', fingerprint ' + identity.fingerprint.value.slice(0, 12) +
    '... over ' + identity.fingerprint.file_count + ' pack files)');
  console.log('Widgets: ' + counts.total + ' whitelist entries (' + counts.free + ' free, ' +
    counts.pro + ' pro, ' + counts.blacklisted + ' blacklisted)');
  console.log('Widget controls kept: ' + counts.controls +
    ', container controls: ' + pack.container.controls.length +
    ', advanced shared controls: ' + pack.advanced_shared.controls.length);
  written.forEach(function (w) {
    console.log('Wrote extension/knowledge/' + w[0] + ': ' + w[1] + ' bytes (' +
      (w[1] / 1024).toFixed(1) + ' KB)');
  });
}

if (require.main === module) main();

module.exports = {
  PACK_SCHEMA_VERSION: PACK_SCHEMA_VERSION,
  MAX_CHUNK_BYTES: MAX_CHUNK_BYTES,
  collectPackFiles: collectPackFiles,
  computePackFingerprint: computePackFingerprint,
  buildPackIdentity: buildPackIdentity
};

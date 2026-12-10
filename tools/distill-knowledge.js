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

var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var PACK = path.join(ROOT, 'knowledge-pack');
var KNOWLEDGE_DIR = path.join(ROOT, 'extension', 'knowledge');
var LOADER_OUT = path.join(KNOWLEDGE_DIR, 'pack-knowledge.js');
var CHUNK_PREFIX = 'pack-widgets-';
var MAX_CHUNK_BYTES = 105000; // Hard cap per chunk file, wrapper included.

var BLACKLIST = ['html'];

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
    var out = { i: c.id, t: c.tab || '', y: c.type || '' };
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

  var fullRecords = {};   // name -> full widget record (goes into chunks)
  var indexRecords = {};  // name -> light index entry (goes into the loader)
  var order = [];
  var counts = { total: 0, free: 0, pro: 0, blacklisted: 0, controls: 0 };

  whitelist.widgets.forEach(function (entry) {
    var name = entry.name;
    counts.total++;
    order.push(name);
    if (BLACKLIST.indexOf(name) !== -1) {
      fullRecords[name] = {
        name: name,
        title: entry.title || name,
        pro: !!entry.pro,
        categories: [],
        blacklisted: true,
        blacklisted_reason: 'The HTML widget is never used or recommended: its content can only be edited by editing code. PixelForge always rebuilds with native widgets instead.',
        advanced_selector_target: 'none',
        capability: '',
        render_structure: '',
        limitations: [],
        controls: []
      };
      counts.blacklisted++;
    } else {
      var file = readJson(path.join('widgets', name + '.json'));
      var behaviour = file.behaviour || {};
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
        limitations: (behaviour.limitations || []).map(function (l) { return condense(l, 220); }),
        controls: controls
      };
    }
    var full = fullRecords[name];
    indexRecords[name] = {
      name: full.name,
      title: full.title,
      pro: full.pro,
      categories: full.categories,
      advanced_selector_target: full.advanced_selector_target,
      behaviour_coverage: full.behaviour_coverage || 'none'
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

  var pack = {
    version: '0.0.02',
    generated_from: {
      pack_generated_at: meta.generated_at || '',
      site: meta.site || '',
      wordpress: meta.wordpress || '',
      elementor: meta.elementor || '',
      elementor_pro: meta.elementor_pro || '',
      theme: meta.theme || ''
    },
    blacklist: BLACKLIST.slice(),
    counts: counts,
    knowledge_files: knowledgeFiles,
    widgets: indexRecords,
    container: {
      note: 'Flexbox Container (and legacy section/column) control stack from container.json, reduced to id, tab, type, selector and responsive flags. Control entry keys: i = id, t = tab, y = type, s = carries CSS selectors, r = responsive, g = group parent control id.',
      control_count: (containerRaw.container && containerRaw.container.count) || (containerRaw.container ? containerRaw.container.controls.length : 0),
      controls: minimalControls(containerRaw.container ? containerRaw.container.controls : [])
    },
    advanced_shared: {
      note: advancedRaw.note || '',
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
      where_css_lands: condense(styleRaw.where_css_lands, 300),
      overview: condense(styleRaw.overview, 300)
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
    ' * s: carries CSS selectors, r: responsive, g: group parent id }.',
    ' * Defaults, options, ranges and conditions from the pack are dropped',
    ' * to keep these files small; mapping decisions only need id, tab, type,',
    ' * selector and responsive flags.',
    ' *',
    ' * The HTML widget appears only as a flagged blacklist record with no',
    ' * controls: it is never mapped and never recommended. Atomic (v4)',
    ' * widgets are not present at all (classic whitelist only).',
    ' */'
  ].join('\n');

  var loaderBody = header + '\n(function (root) {\n  \'use strict\';\n  var PF_PACK = ' +
    JSON.stringify(pack, null, 1) + ';\n' +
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

main();

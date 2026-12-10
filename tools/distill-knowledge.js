#!/usr/bin/env node
/*
 * PixelForge: Knowledge Pack distiller.
 *
 * Reads the Elementor Knowledge Pack in ../knowledge-pack (live runtime dump
 * from a real Elementor + Elementor Pro install) and generates the compact
 * runtime knowledge file the extension maps with:
 *
 *   extension/knowledge/pack-knowledge.js   (window.PF_PACK)
 *
 * What is kept per widget (whitelist.json, classic widgets only):
 *   name, title, pro flag, categories, advanced_selector_target,
 *   behaviour coverage, a condensed capability summary and the limitations
 *   list from the widget's behaviour notes, its render structure, and the
 *   native control list reduced to what mapping decisions need:
 *   control id, tab, type, whether the control carries CSS selectors, and
 *   whether it is responsive. Defaults, options, ranges and conditions are
 *   dropped on purpose to keep the runtime file small.
 *
 * Owner rules baked in:
 *   - The HTML widget is never used or recommended. Its whitelist entry is
 *     kept only as a flagged blacklist record with no controls, so the
 *     mapper can explicitly refuse it.
 *   - Atomic (v4) widgets are not in the whitelist and never appear here.
 *
 * Usage: node tools/distill-knowledge.js
 * Prints the widget count and the generated file size.
 */
'use strict';

var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var PACK = path.join(ROOT, 'knowledge-pack');
var OUT = path.join(ROOT, 'extension', 'knowledge', 'pack-knowledge.js');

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

function main() {
  var meta = readJson('meta.json');
  var whitelist = readJson('whitelist.json');
  var breakpointsRaw = readJson('breakpoints.json');
  var containerRaw = readJson('container.json');
  var advancedRaw = readJson('advanced-shared.json');
  var styleRaw = readJson('style-system.json');

  var widgets = {};
  var counts = { total: 0, free: 0, pro: 0, blacklisted: 0, controls: 0 };

  whitelist.widgets.forEach(function (entry) {
    var name = entry.name;
    counts.total++;
    if (BLACKLIST.indexOf(name) !== -1) {
      widgets[name] = {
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
      return;
    }
    var file = readJson(path.join('widgets', name + '.json'));
    var behaviour = file.behaviour || {};
    var controls = minimalControls(file.controls);
    counts.controls += controls.length;
    if (entry.pro) counts.pro++; else counts.free++;
    widgets[name] = {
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
  });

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
    widgets: widgets,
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
    ' * PixelForge: distilled Knowledge Pack (runtime knowledge).',
    ' *',
    ' * GENERATED FILE. Do not edit by hand. Regenerate with:',
    ' *   node tools/distill-knowledge.js',
    ' * Source: knowledge-pack/ (live Elementor + Elementor Pro runtime dump).',
    ' *',
    ' * Exposes window.PF_PACK (also module.exports for Node tests).',
    ' * Control entries are minimal on purpose: { i: id, t: tab, y: type,',
    ' * s: carries CSS selectors, r: responsive, g: group parent id }.',
    ' * Defaults, options, ranges and conditions from the pack are dropped',
    ' * to keep this file small; mapping decisions only need id, tab, type,',
    ' * selector and responsive flags.',
    ' *',
    ' * The HTML widget appears only as a flagged blacklist record with no',
    ' * controls: it is never mapped and never recommended. Atomic (v4)',
    ' * widgets are not present at all (classic whitelist only).',
    ' */'
  ].join('\n');

  var body = header + '\n(function (root) {\n  \'use strict\';\n  var PF_PACK = ' +
    JSON.stringify(pack, null, 1) + ';\n' +
    '  root.PF_PACK = PF_PACK;\n' +
    '  if (typeof module !== \'undefined\' && module.exports) { module.exports = PF_PACK; }\n' +
    '})(typeof window !== \'undefined\' ? window : globalThis);\n';

  fs.writeFileSync(OUT, body, 'utf8');
  var bytes = fs.statSync(OUT).size;
  console.log('Wrote ' + OUT);
  console.log('Widgets: ' + counts.total + ' whitelist entries (' + counts.free + ' free, ' +
    counts.pro + ' pro, ' + counts.blacklisted + ' blacklisted), ' +
    Object.keys(widgets).length + ' entries in PF_PACK.widgets');
  console.log('Widget controls kept: ' + counts.controls +
    ', container controls: ' + pack.container.controls.length +
    ', advanced shared controls: ' + pack.advanced_shared.controls.length);
  console.log('File size: ' + bytes + ' bytes (' + (bytes / 1024).toFixed(1) + ' KB)');
}

main();

#!/usr/bin/env node
/*
 * PixelForge Phase 3 Groups C-D: widget profile completion and
 * hand-written knowledge reconciliation (build-time helpers).
 *
 * Everything here is derived from files already in the repo:
 * knowledge-pack/ (read-only baseline evidence), the generated
 * runtime knowledge under extension/knowledge/, and the hand-written
 * knowledge base (PF_KNOWLEDGE). No Elementor or Elementor Pro source
 * code is copied; behaviour text reused here is the pack's own
 * original-words notes, condensed. Identifiers (widget names, setting
 * keys, CSS class names, selector strings) are recorded as facts.
 *
 * Owner decisions applied: D3 (conditions/defaults kept for
 * recommendable widgets, capped, dropped data recorded), D4 (partial
 * and absent widgets labelled and routed around, not enriched), D6
 * (hand-written base merged as a labelled overlay).
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..');
var PACK_DIR = path.join(ROOT, 'knowledge-pack');
var KNOWLEDGE_DIR = path.join(ROOT, 'extension', 'knowledge');

/* v4 section 8.2 profile fields, in plan order. */
var PROFILE_FIELDS = [
  'name_slug', 'category', 'classification', 'plugin_dependency',
  'version_observed', 'availability', 'list_status',
  'purpose_use_cases', 'content_controls', 'layout_controls',
  'style_controls', 'typography_controls', 'responsive_controls',
  'advanced_controls', 'group_controls', 'conditional_controls',
  'render_structure', 'output_classes', 'selector_target',
  'render_sample', 'limitations', 'known_bugs', 'css_fallbacks',
  'evidence_validation'
];

/* Shared stacks are registered types, never placeable widgets (C9). */
var SHARED_STACKS = ['common-base', 'common', 'common-optimized'];
var NO_CONTROL_REASONS = {
  'common-base': 'Shared control-stack registration for the common widget family; it owns no controls of its own and is not placed on pages.',
  'common': 'Shared Advanced/common control stack registration; its controls surface inside other widgets, so the stack itself owns none and is not placed on pages.',
  'common-optimized': 'Optimized-markup variant of the shared common control stack; it owns no controls of its own and is not placed on pages.',
  'inner-section': 'Legacy pre-Flexbox layout element kept for backward compatibility; the baseline dump records no own control stack for it. New builds use Flexbox Containers.',
  'global': 'Proxy element for a saved Global Widget: it delegates its control stack, settings and rendering to the original widget type, so a bare dump shows zero controls of its own.',
  'html': 'Blacklisted by PixelForge policy: the HTML widget is never used or recommended, so its record deliberately carries no controls.'
};

/* C10/D4 absence inventory. The source study recorded that 30
 * WooCommerce widgets and `breadcrumbs` exist in Elementor Pro but
 * were not registered in the baseline environment (no WooCommerce
 * active, no breadcrumbs registration), so they are absent from the
 * pack. Only the name `breadcrumbs` and the WooCommerce family count
 * are traceable facts in this repo; the 30 individual slugs are Not
 * Detected here and must not be invented (D4: label and route
 * around, do not enrich from study notes first). */
var ABSENCE_INVENTORY = {
  source: 'Phase 3 to-do evidence note from the Pro source study: ' +
    '30 WooCommerce widgets and breadcrumbs seen in study, not ' +
    'registered in the baseline environment, absent from the pack.',
  evidence: 'Source',
  confidence: 'Medium',
  baseline_status: 'not-in-baseline',
  records: [
    {
      name: 'breadcrumbs',
      title: 'Breadcrumbs',
      status: 'not-in-baseline',
      classification: 'pro',
      plugin_dependency: 'elementor-pro (inferred from source study; unverified for target)',
      capability: 'Not Detected',
      controls: [],
      limitations: [],
      evidence: 'Not Detected',
      confidence: 'Not Detected',
      fallback: 'Rebuild as a container pattern (a row of native link/text widgets) or discuss a dedicated breadcrumbs addon category; never fabricate a Breadcrumbs profile.',
      route_around: 'container-pattern-or-addon-discussion'
    },
    {
      name: 'woocommerce-widgets-not-in-baseline',
      title: 'WooCommerce widgets (30, individual slugs Not Detected)',
      status: 'not-in-baseline',
      classification: 'pro-with-woocommerce',
      plugin_dependency: 'elementor-pro + woocommerce (inferred from source study; unverified for target)',
      known_count: 30,
      individual_slugs: 'Not Detected',
      capability: 'Not Detected',
      controls: [],
      limitations: [],
      evidence: 'Not Detected',
      confidence: 'Not Detected',
      fallback: 'Rebuild product/shop blocks as static container patterns with native Heading/Text/Image/Button widgets, or discuss a WooCommerce-capable addon category with the owner; never name invented WooCommerce controls.',
      route_around: 'container-pattern-or-addon-discussion'
    }
  ]
};

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function condense(text, max) {
  if (!text) return '';
  var clean = String(text).replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  var slice = clean.slice(0, max);
  var lastStop = Math.max(slice.lastIndexOf('. '),
    slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  if (lastStop > max * 0.5) return slice.slice(0, lastStop + 1);
  var lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > 0 ? slice.slice(0, lastSpace) : slice) + '...';
}

function firstSentence(text, max) {
  var clean = String(text || '').replace(/\s+/g, ' ').trim();
  var m = clean.match(/^.*?[.!?](\s|$)/);
  return condense(m ? m[0] : clean, max || 200);
}

/* ---------------------------------------------------------------- */
/* C4: control classification by role                                */
/* ---------------------------------------------------------------- */
/*
 * Documented rule (also stamped into the loader as
 * profile_schema.classification_rule). Roles are derived only from
 * evidence the pack records per control: tab, type, id, group parent
 * and the responsive flag. A control may carry several roles (a
 * responsive typography field is typography + responsive). Structural
 * editor controls (section/tab/heading/divider/alert/raw_html/
 * popover toggles) and anything the rule cannot place are labelled
 * not-detected rather than guessed.
 *
 * Order: advanced tab wins; then typography evidence (group parent or
 * id naming typography/font metrics); then layout evidence (id naming
 * size/position/flex/grid/alignment); then content tab; then style
 * tab; otherwise not-detected. Responsive is added whenever the pack
 * responsive flag is set, whatever the primary role.
 */
var STRUCTURAL_TYPES = {
  section: 1, tab: 1, tabs: 1, heading: 1, divider: 1, alert: 1,
  raw_html: 1, popover_toggle: 1, notice: 1, hidden: 1
};
var TYPOGRAPHY_ID = /(^|_)typography(_|$)|(^|_)font(_|$)|letter_spacing|line_height|word_spacing|text_transform|text_decoration|text_stroke/;
var LAYOUT_ID = /(^|_)(width|height|min_height|max_width|align|alignment|direction|justify|gap|wrap|position|order|columns|column|rows|row|display|flex|grid|size|space|indent|offset|stretch|grow|shrink)(_|$)|align_items|justify_content/;

function classifyControl(control) {
  var c = control || {};
  var id = String(c.id || c.i || '');
  var tab = String(c.tab || c.t || '');
  var type = String(c.type || c.y || '');
  var group = String(c.group_field_of || c.g || '');
  var responsive = !!(c.responsive || c.r);
  var roles = [];
  if (STRUCTURAL_TYPES[type]) {
    roles = ['not-detected'];
  } else if (tab.indexOf('advanced') === 0) {
    roles = ['advanced'];
  } else if (TYPOGRAPHY_ID.test(id) || /typography/.test(group) ||
      type === 'font') {
    roles = ['typography'];
  } else if (LAYOUT_ID.test(id) ||
      /flex-container|grid-container|flex-item/.test(group)) {
    roles = ['layout'];
  } else if (tab === 'content' || tab === 'layout') {
    roles = [tab === 'layout' ? 'layout' : 'content'];
  } else if (tab === 'style') {
    roles = ['style'];
  } else {
    roles = ['not-detected'];
  }
  if (responsive && roles[0] !== 'not-detected') roles.push('responsive');
  if (responsive && roles[0] === 'not-detected') roles.push('responsive');
  return roles;
}

var ROLE_CODES = {
  content: 'c', layout: 'l', style: 's', typography: 't',
  responsive: 'r', advanced: 'a', 'not-detected': 'n'
};
function roleCode(control) {
  return classifyControl(control).map(function (r) {
    return ROLE_CODES[r];
  }).join('');
}

function classificationCounts(controls) {
  var counts = {
    content: 0, layout: 0, style: 0, typography: 0,
    responsive: 0, advanced: 0, 'not-detected': 0
  };
  (controls || []).forEach(function (c) {
    classifyControl(c).forEach(function (r) { counts[r]++; });
  });
  return counts;
}

/* Group types named from group-controls.json (16 types, C4). */
function groupControlTypes(packDir) {
  var raw = readJson(path.join(packDir || PACK_DIR,
    'group-controls.json'));
  var types = raw.types || {};
  return Object.keys(types).sort().map(function (name) {
    var entry = types[name] || {};
    var fields = entry.fields || entry.controls || [];
    return {
      name: name,
      field_count: Array.isArray(fields) ? fields.length :
        Object.keys(fields).length
    };
  });
}

/* Which of the 16 group types a widget's controls belong to, by
 * group parent naming (parent ids end with the group type, e.g.
 * typography_typography, background_background). Honest derivation:
 * a parent that matches no known type is listed as unmatched. */
function widgetGroupTypes(controls, knownTypes) {
  var parents = {};
  (controls || []).forEach(function (c) {
    if (c.group_field_of) parents[c.group_field_of] = 1;
  });
  var matched = {};
  var unmatched = [];
  Object.keys(parents).sort().forEach(function (parent) {
    var hit = null;
    (knownTypes || []).forEach(function (t) {
      var suffix = '_' + t.replace(/-/g, '_');
      if (parent === t.replace(/-/g, '_') ||
          parent.slice(-suffix.length) === suffix) hit = t;
    });
    if (hit) matched[hit] = (matched[hit] || 0) + 1;
    else unmatched.push(parent);
  });
  return {
    types: Object.keys(matched).sort(),
    parents: Object.keys(parents).sort(),
    unmatched_parents: unmatched
  };
}

/* ---------------------------------------------------------------- */
/* C2/C3/C6/C7/C8: profile record builder                            */
/* ---------------------------------------------------------------- */

function dependencyFor(name, entry, file) {
  if (name.indexOf('wp-widget-') === 0) {
    return 'wordpress-core-widget (wrapped by Elementor)';
  }
  if (SHARED_STACKS.indexOf(name) !== -1) {
    return 'elementor-core (shared stack registration)';
  }
  if (entry && entry.pro) return 'elementor-pro';
  return 'elementor-core';
}

var CATEGORY_USE = {
  basic: 'basic page content blocks',
  general: 'general page content sections',
  'pro-elements': 'advanced content and marketing sections (Pro)',
  'theme-elements': 'Theme Builder template parts (header/footer/single/archive)',
  'theme-elements-single': 'single-post Theme Builder templates',
  'theme-elements-archive': 'archive Theme Builder templates',
  wordpress: 'WordPress core widget output placed inside Elementor',
  'link-in-bio': 'link-in-bio / profile landing blocks'
};

function purposeFor(name, entry, file) {
  var behaviour = (file && file.behaviour) || {};
  var partial = behaviour.coverage === 'partial';
  var title = (file && file.title) || (entry && entry.title) || name;
  var cats = (file && file.categories) || [];
  var purpose;
  if (SHARED_STACKS.indexOf(name) !== -1) {
    purpose = 'Internal shared control stack, not a placeable widget. ' +
      firstSentence(behaviour.how_it_works, 160);
  } else if (name === 'html') {
    purpose = 'Raw HTML block. PixelForge never recommends it: ' +
      'content inside it can only be edited by editing code.';
  } else {
    purpose = firstSentence(behaviour.how_it_works, 200) ||
      ('Placeable classic widget: ' + title + '.');
  }
  var useCases = [];
  if (SHARED_STACKS.indexOf(name) !== -1) {
    useCases.push('Never place directly; its controls appear inside other widgets.');
  } else if (name === 'html') {
    useCases.push('Never use; rebuild the block with native widgets instead.');
  } else {
    useCases.push('Source blocks whose structure matches the ' +
      title + ' widget, with content kept in native editable fields.');
    cats.forEach(function (cat) {
      if (CATEGORY_USE[cat]) {
        useCases.push('Used for ' + CATEGORY_USE[cat] + '.');
      }
    });
  }
  if (partial) {
    purpose += ' Behaviour coverage is partial in the baseline pack, ' +
      'so this purpose is lower-confidence and must be verified ' +
      'against the target before relying on it.';
  }
  return {
    purpose: purpose,
    ideal_use_cases: useCases.slice(0, 3),
    evidence: 'Inferred',
    derivation: 'inferred-from-behaviour-first-sentence+categories ' +
      '(see profile_schema.purpose_policy)',
    confidence: partial ? 'Low' : 'Medium',
    behaviour_coverage: behaviour.coverage || 'none'
  };
}

function outputClassesFor(file) {
  var text = ((file && file.behaviour) || {}).render_structure || '';
  var seen = {};
  var classes = [];
  var re = /\.([a-zA-Z][a-zA-Z0-9_-]*)/g;
  var m;
  while ((m = re.exec(text)) !== null) {
    if (!seen[m[1]]) { seen[m[1]] = 1; classes.push(m[1]); }
  }
  classes = classes.slice(0, 14);
  return {
    classes: classes,
    status: classes.length ? 'recorded' : 'Not Detected',
    evidence: classes.length ? 'Source' : 'Not Detected',
    source: classes.length ?
      'pack behaviour.render_structure class names' :
      'no class evidence in pack render structure; none invented'
  };
}

var SELECTOR_FLAVOURS = {
  wrapper: 'Shared Advanced controls target the widget wrapper itself (selector). The widget renders no inner .elementor-widget-container under the baseline optimized-markup experiment.',
  'widget-container': 'Shared Advanced controls target selector > .elementor-widget-container; the widget renders that inner container div.',
  'subset-239': 'Only a 239-control subset of the shared Advanced stack applies to this widget; selector targeting follows that subset record in the pack.',
  none: 'No shared Advanced selector target applies (proxy, legacy, blacklisted or absent record); do not assume Advanced/Custom CSS targeting.'
};

/* C5/D3: capped conditional evidence. Recommendable = placeable,
 * whitelisted, not blacklisted, not a shared stack. Keep the first
 * CAP conditional controls in pack order with their condition object
 * and scalar default where short; record exactly what was dropped. */
var CONDITION_CAP = 6;
function conditionalEvidence(name, file, recommendable) {
  var controls = (file && file.controls) || [];
  var conditional = controls.filter(function (c) { return !!c.condition; });
  var withDefault = controls.filter(function (c) {
    return c.default !== null && c.default !== undefined &&
      c.default !== '';
  }).length;
  var withOptions = controls.filter(function (c) {
    return !!c.options;
  }).length;
  var withRange = controls.filter(function (c) {
    return !!c.range;
  }).length;
  var kept = [];
  if (recommendable) {
    kept = conditional.slice(0, CONDITION_CAP).map(function (c) {
      var rec = { control: c.id, condition: c.condition };
      var d = c.default;
      if (d === null || typeof d === 'string' ||
          typeof d === 'number' || typeof d === 'boolean') {
        if (String(d).length <= 40) rec.default = d;
      }
      return rec;
    });
  }
  return {
    cap: CONDITION_CAP,
    recommendable: !!recommendable,
    conditional_controls_total: conditional.length,
    kept: kept,
    dropped: {
      conditions: conditional.length - kept.length,
      defaults_not_kept: withDefault - kept.filter(function (k) {
        return 'default' in k;
      }).length,
      options: withOptions,
      ranges: withRange
    },
    limitation: 'Capped under D3; see profile_schema.condition_policy.'
  };
}

function buildProfile(name, entry, file, ctx) {
  ctx = ctx || {};
  var behaviour = (file && file.behaviour) || {};
  var controls = (file && file.controls) || [];
  var blacklisted = name === 'html';
  var shared = SHARED_STACKS.indexOf(name) !== -1;
  var placeable = !blacklisted && !shared && name !== 'global';
  var recommendable = placeable;
  var verified = !!(ctx.renderVerified && ctx.renderVerified[name]);
  var samplePath = path.join(ctx.packDir || PACK_DIR, 'samples',
    'html', name + '.html');
  var sampleBytes = null;
  try { sampleBytes = fs.statSync(samplePath).size; } catch (e) { /* absent */ }
  var groups = widgetGroupTypes(controls, ctx.groupTypeNames || []);
  var purpose = purposeFor(name, entry, file);
  var sources = ['baseline-dump'];
  if (entry && entry.pro) sources.push('enrichment-study');
  if (verified) sources.push('render-verification');
  if (ctx.handWritten) sources.push('hand-written-overlay');
  return {
    status: {
      list: blacklisted ? 'blacklist' : 'whitelist',
      list_reason: blacklisted ?
        'HTML widget banned by PixelForge policy; never recommended.' :
        'Classic widget in the baseline whitelist.',
      editor: 'classic',
      atomic: 'not-atomic (Atomic widgets are excluded)',
      tier: blacklisted ? 'free-but-blacklisted' :
        (entry && entry.pro ? 'pro' : 'free'),
      plugin_dependency: dependencyFor(name, entry, file),
      third_party: 'none recorded in baseline environment',
      baseline_availability: 'present-in-baseline',
      target_availability: 'unverified-for-target',
      placeable: placeable,
      recommendable: recommendable,
      no_controls_reason: (controls.length === 0 || blacklisted) ?
        (NO_CONTROL_REASONS[name] ||
          'No controls recorded in the baseline dump.') : null
    },
    purpose: purpose.purpose,
    ideal_use_cases: purpose.ideal_use_cases,
    purpose_evidence: purpose.evidence,
    purpose_derivation: purpose.derivation,
    purpose_confidence: purpose.confidence,
    behaviour_coverage: behaviour.coverage ||
      (blacklisted ? 'full (pack) / refused (runtime)' : 'none'),
    control_classification: classificationCounts(controls),
    group_controls: {
      types: groups.types,
      parents: groups.parents,
      unmatched_parents: groups.unmatched_parents
    },
    conditional: conditionalEvidence(name, file, recommendable),
    render_structure_summary: condense(behaviour.render_structure, 300),
    output_classes: outputClassesFor(file),
    /* Meaning of each flavour is stated once in the loader
     * (profile_schema.selector_flavours), per C6. */
    selector_target: {
      /* Blacklisted html: runtime flavour is none by policy even
       * though the pack file records its baseline flavour. */
      flavour: blacklisted ? 'none' :
        ((file && file.advanced_selector_target) || 'none')
    },
    render_sample: sampleBytes === null ? {
      status: 'Not Detected', path: null, bytes: null,
      evidence: 'Not Detected'
    } : {
      status: 'recorded-in-pack',
      path: 'knowledge-pack/samples/html/' + name + '.html',
      bytes: sampleBytes,
      evidence: 'Source'
    },
    known_bugs: { status: 'none-verified' },
    evidence_source: sources,
    last_validation_date: ctx.validationDate || '2026-12-10',
    render_verified: verified,
    validation_kind: verified ? 'render-verified' : 'note-only',
    baseline_versions: {
      elementor: ctx.elementor || null,
      elementor_pro: ctx.elementorPro || null,
      baseline_status: 'unverified-for-target'
    }
  };
}

/* ---------------------------------------------------------------- */
/* Runtime + hand-written loading (for audit/reconciliation)         */
/* ---------------------------------------------------------------- */

function loadRuntimePack(knowledgeDir) {
  knowledgeDir = knowledgeDir || KNOWLEDGE_DIR;
  var sandbox = { console: console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(knowledgeDir,
    'pack-knowledge.js'), 'utf8'), sandbox,
    { filename: 'pack-knowledge.js' });
  var pack = sandbox.PF_PACK;
  (pack.knowledge_files || []).slice(1).forEach(function (file) {
    vm.runInContext(fs.readFileSync(path.join(knowledgeDir, file),
      'utf8'), sandbox, { filename: file });
  });
  return JSON.parse(JSON.stringify(pack));
}

function loadHandWritten(knowledgeDir) {
  knowledgeDir = knowledgeDir || KNOWLEDGE_DIR;
  var sandbox = { console: console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(knowledgeDir,
    'elementor-knowledge.js'), 'utf8'), sandbox,
    { filename: 'elementor-knowledge.js' });
  return sandbox.PF_KNOWLEDGE;
}

/* Hand-written keys that do not equal pack widget names (D3). */
var HAND_WRITTEN_ALIASES = {
  'nav-menu': 'nav', accordion: 'faq', toggle: 'faq'
};
function handWrittenEntryFor(name, kb) {
  if (!kb) return null;
  if (kb.WIDGETS && kb.WIDGETS[name]) {
    return { key: name, kind: 'widget', entry: kb.WIDGETS[name] };
  }
  var alias = HAND_WRITTEN_ALIASES[name];
  if (alias && kb.PATTERNS && kb.PATTERNS[alias]) {
    return { key: alias, kind: 'pattern', entry: kb.PATTERNS[alias] };
  }
  return null;
}

/* ---------------------------------------------------------------- */
/* C1: profile field audit matrix                                    */
/* ---------------------------------------------------------------- */

function packFieldPresence(name, file, meta) {
  var b = (file && file.behaviour) || {};
  var controls = (file && file.controls) || [];
  var has = function (v) { return v !== undefined && v !== null && v !== ''; };
  return {
    name_slug: !!file && has(file.name),
    category: !!file && (file.categories || []).length > 0,
    classification: !!file && typeof file.pro === 'boolean',
    plugin_dependency: false, /* only free/Pro flag in pack files */
    version_observed: !!(meta && meta.elementor),
    availability: false, /* implied by whitelist membership only */
    list_status: false,
    purpose_use_cases: false, /* how_it_works exists, no purpose field */
    content_controls: controls.some(function (c) {
      return c.tab === 'content';
    }),
    layout_controls: controls.some(function (c) {
      return classifyControl(c).indexOf('layout') !== -1;
    }),
    style_controls: controls.some(function (c) {
      return c.tab === 'style';
    }),
    typography_controls: controls.some(function (c) {
      return classifyControl(c).indexOf('typography') !== -1;
    }),
    responsive_controls: controls.some(function (c) {
      return !!c.responsive;
    }),
    advanced_controls: !!(file && file.advanced_controls_ref),
    group_controls: controls.some(function (c) {
      return !!c.group_field_of;
    }),
    conditional_controls: controls.some(function (c) {
      return !!c.condition;
    }),
    render_structure: has(b.render_structure),
    output_classes: outputClassesFor(file).classes.length > 0,
    selector_target: has(file && file.advanced_selector_target),
    render_sample: fs.existsSync(path.join(PACK_DIR, 'samples',
      'html', name + '.html')),
    limitations: (b.limitations || []).length > 0,
    known_bugs: false,
    css_fallbacks: false,
    evidence_validation: !!b.coverage
  };
}

function runtimeFieldPresence(record) {
  if (!record) {
    var empty = {};
    PROFILE_FIELDS.forEach(function (f) { empty[f] = false; });
    return empty;
  }
  var p = record.profile || {};
  var controls = record.controls || [];
  var counts = p.control_classification || {};
  var has = function (v) {
    return v !== undefined && v !== null && v !== '' &&
      !(Array.isArray(v) && v.length === 0);
  };
  return {
    name_slug: has(record.name),
    category: (record.categories || []).length > 0,
    classification: !!(p.status && p.status.tier) ||
      typeof record.pro === 'boolean',
    plugin_dependency: !!(p.status && p.status.plugin_dependency),
    version_observed: !!(p.baseline_versions &&
      p.baseline_versions.elementor),
    availability: !!(p.status && p.status.baseline_availability),
    list_status: !!(p.status && p.status.list),
    purpose_use_cases: has(p.purpose) &&
      (p.ideal_use_cases || []).length > 0,
    content_controls: (counts.content || 0) > 0,
    layout_controls: (counts.layout || 0) > 0,
    style_controls: (counts.style || 0) > 0,
    typography_controls: (counts.typography || 0) > 0,
    responsive_controls: (counts.responsive || 0) > 0,
    advanced_controls: (counts.advanced || 0) > 0 ||
      has(record.advanced_selector_target),
    group_controls: !!(p.group_controls &&
      (p.group_controls.parents || []).length > 0),
    conditional_controls: !!p.conditional,
    render_structure: has(record.render_structure) ||
      has(p.render_structure_summary),
    output_classes: !!(p.output_classes &&
      (p.output_classes.classes || []).length > 0),
    selector_target: has(record.advanced_selector_target),
    render_sample: !!(p.render_sample &&
      p.render_sample.status === 'recorded-in-pack'),
    limitations: (record.limitations || []).length > 0,
    known_bugs: !!(p.known_bugs && p.known_bugs.status),
    css_fallbacks: (record.css_fallbacks || []).length > 0,
    evidence_validation: !!(p.evidence_source &&
      p.last_validation_date)
  };
}

function handFieldPresence(found) {
  var empty = {};
  PROFILE_FIELDS.forEach(function (f) { empty[f] = false; });
  if (!found) return empty;
  var e = found.entry || {};
  var settings = e.settings || {};
  var keys = [];
  Object.keys(settings).forEach(function (sec) {
    if (Array.isArray(settings[sec])) {
      settings[sec].forEach(function (s) { keys.push(s.key); });
    }
  });
  empty.name_slug = !!e.type;
  empty.classification = typeof e.pro === 'boolean';
  empty.content_controls = (settings.content || []).length > 0;
  empty.style_controls = (settings.style || []).length > 0;
  empty.typography_controls = keys.some(function (k) {
    return /typography/.test(k);
  });
  empty.advanced_controls = settings.advanced === 'common';
  empty.render_structure = !!(e.output && e.output.description) ||
    !!e.structure;
  empty.output_classes = !!(e.output &&
    ((e.output.inner_classes &&
      Object.keys(e.output.inner_classes).length > 0) ||
     (e.output.wrapper_classes || []).length > 0));
  empty.selector_target = !!e.css_targets;
  empty.limitations = (e.limits || []).length > 0;
  empty.css_fallbacks = (e.limits || []).some(function (l) {
    return !!l.css_fallback;
  });
  return empty;
}

function auditProfiles(options) {
  options = options || {};
  var packDir = options.packDir || PACK_DIR;
  var knowledgeDir = options.knowledgeDir || KNOWLEDGE_DIR;
  var meta = readJson(path.join(packDir, 'meta.json'));
  var whitelist = readJson(path.join(packDir, 'whitelist.json'));
  var runtime = options.runtime || loadRuntimePack(knowledgeDir);
  var kb = options.kb || loadHandWritten(knowledgeDir);
  var rows = {};
  var fieldCounts = {};
  PROFILE_FIELDS.forEach(function (f) {
    fieldCounts[f] = { pack: 0, runtime: 0, hand_written: 0, none: 0 };
  });
  whitelist.widgets.forEach(function (entry) {
    var name = entry.name;
    var file = null;
    try {
      file = readJson(path.join(packDir, 'widgets', name + '.json'));
    } catch (e) { file = null; }
    var packP = packFieldPresence(name, file, meta);
    var runtimeP = runtimeFieldPresence(
      runtime.widgets && runtime.widgets[name]);
    var handP = handFieldPresence(handWrittenEntryFor(name, kb));
    var codes = PROFILE_FIELDS.map(function (f) {
      var code = (packP[f] ? 'P' : '') + (runtimeP[f] ? 'R' : '') +
        (handP[f] ? 'H' : '');
      if (!code) code = '-';
      if (packP[f]) fieldCounts[f].pack++;
      if (runtimeP[f]) fieldCounts[f].runtime++;
      if (handP[f]) fieldCounts[f].hand_written++;
      if (code === '-') fieldCounts[f].none++;
      return code;
    });
    rows[name] = codes;
  });
  /* Container row: pack container.json + runtime container stack +
   * hand-written CONTAINER entry. */
  var containerRaw = readJson(path.join(packDir, 'container.json'));
  var containerControls = (containerRaw.container || {}).controls || [];
  var containerProfile = runtime.container &&
    runtime.container.profile;
  var containerRow = {
    pack_controls: containerControls.length,
    runtime_controls: ((runtime.container || {}).controls || []).length,
    hand_written: !!(kb && kb.CONTAINER),
    profile_present: !!containerProfile,
    render_sample: fs.existsSync(path.join(packDir, 'samples',
      'container-sample.html'))
  };
  return {
    generated_from: 'tools/knowledge-profiles.js auditProfiles() ' +
      'over knowledge-pack/, extension/knowledge/ runtime files ' +
      'and PF_KNOWLEDGE; codes P=pack file, R=runtime record, ' +
      'H=hand-written base, -=none',
    pack_identity: runtime.identity ?
      runtime.identity.pack_version : null,
    fields: PROFILE_FIELDS.slice(),
    widget_count: whitelist.widgets.length,
    excluded_atomic: (whitelist.excluded_atomic || []).length,
    behaviour_coverage: {
      full: ((meta.behaviour_coverage || {}).full || []).length,
      partial: ((meta.behaviour_coverage || {}).partial || []).length
    },
    runtime_counts: runtime.counts || null,
    field_counts: fieldCounts,
    container: containerRow,
    rows: rows
  };
}

/* ---------------------------------------------------------------- */
/* D1/D2: hand-written inventory + reconciliation                    */
/* ---------------------------------------------------------------- */

function handWrittenSettingKeys(entry) {
  var keys = [];
  var settings = (entry && entry.settings) || {};
  Object.keys(settings).forEach(function (sec) {
    if (Array.isArray(settings[sec])) {
      settings[sec].forEach(function (s) {
        keys.push({ key: s.key, section: sec });
      });
    }
  });
  return keys;
}

/* A hand-written key matches the pack when the exact control id
 * exists, or when it names a group control whose expanded fields
 * exist (typography -> typography_font_family etc.), or an advanced
 * shared-stack control. Anything else is a discrepancy, reported,
 * never silently resolved (D1/D2). */
function reconcileHandWritten(options) {
  options = options || {};
  var packDir = options.packDir || PACK_DIR;
  var kb = options.kb || loadHandWritten(options.knowledgeDir);
  var advanced = readJson(path.join(packDir, 'advanced-shared.json'));
  var advancedIds = {};
  (advanced.controls || []).forEach(function (c) {
    advancedIds[c.id] = 1;
  });
  var containerRaw = readJson(path.join(packDir, 'container.json'));
  var report = {
    inventory: {
      platform_rules: Object.keys(kb.PLATFORM || {}),
      breakpoints: !!(kb.BREAKPOINTS && kb.BREAKPOINTS.modes),
      container: !!kb.CONTAINER,
      widgets: Object.keys(kb.WIDGETS || {}),
      patterns: Object.keys(kb.PATTERNS || {})
    },
    entries: {},
    conflicts: [],
    discrepancy_count: 0
  };
  function checkEntry(label, entry, packControls, packPro) {
    var ids = {};
    (packControls || []).forEach(function (c) { ids[c.id || c.i] = 1; });
    var handKeys = handWrittenSettingKeys(entry);
    var handOnly = [];
    var matched = [];
    handKeys.forEach(function (item) {
      var key = item.key;
      var groupHit = Object.keys(ids).some(function (id) {
        return id.indexOf(key + '_') === 0;
      });
      if (ids[key] || advancedIds[key]) matched.push(key);
      else if (groupHit) matched.push(key + ' (group, expanded fields in pack)');
      else handOnly.push(key);
    });
    var handKeySet = {};
    handKeys.forEach(function (i) { handKeySet[i.key] = 1; });
    var packOnlyCount = Object.keys(ids).filter(function (id) {
      return !handKeySet[id];
    }).length;
    var entryReport = {
      hand_written_keys: handKeys.map(function (i) { return i.key; }),
      matched_keys: matched,
      hand_written_only_keys: handOnly,
      pack_only_control_count: packOnlyCount,
      pack_control_count: Object.keys(ids).length,
      css_targets: Object.keys(entry.css_targets || {}),
      menu_path: entry.menu_path || null,
      limits: (entry.limits || []).map(function (l) { return l.id; }),
      pro_hand_written: typeof entry.pro === 'boolean' ? entry.pro : null,
      pro_pack: typeof packPro === 'boolean' ? packPro : null
    };
    report.entries[label] = entryReport;
    handOnly.forEach(function (key) {
      report.conflicts.push({
        entry: label, kind: 'hand-written-key-not-in-pack',
        key: key,
        hand_written_claim: 'setting key "' + key + '" exists',
        pack_claim: 'no control id "' + key + '" (or expanded group ' +
          'fields) in the baseline pack record',
        resolution_rule: 'Pack control existence wins for ' +
          'availability (D2); the hand-written key is kept in the ' +
          'overlay labelled unverified, never instructed as a ' +
          'confirmed native control.'
      });
    });
    if (typeof entry.pro === 'boolean' &&
        typeof packPro === 'boolean' && entry.pro !== packPro) {
      report.conflicts.push({
        entry: label, kind: 'pro-flag-mismatch',
        hand_written_claim: 'pro=' + entry.pro,
        pack_claim: 'pro=' + packPro,
        resolution_rule: 'Pack baseline flag wins; conflict recorded.'
      });
    }
    return entryReport;
  }
  Object.keys(kb.WIDGETS || {}).forEach(function (name) {
    var file = null;
    try {
      file = readJson(path.join(packDir, 'widgets', name + '.json'));
    } catch (e) { file = null; }
    checkEntry(name, kb.WIDGETS[name],
      file ? file.controls : [], file ? file.pro : null);
  });
  /* Patterns checked against the widget they primarily describe. */
  var patternPack = { faq: 'accordion', nav: 'nav-menu' };
  Object.keys(kb.PATTERNS || {}).forEach(function (name) {
    var packName = patternPack[name];
    var file = null;
    if (packName) {
      try {
        file = readJson(path.join(packDir, 'widgets',
          packName + '.json'));
      } catch (e) { file = null; }
    }
    checkEntry('pattern:' + name, kb.PATTERNS[name],
      file ? file.controls : containerControlsOf(containerRaw),
      file ? file.pro : null);
  });
  if (kb.CONTAINER) {
    checkEntry('container', kb.CONTAINER,
      containerControlsOf(containerRaw), false);
  }
  report.discrepancy_count = report.conflicts.length;
  return report;
}
function containerControlsOf(containerRaw) {
  return (containerRaw.container || {}).controls || [];
}

/* D4: verification status for a hand-written css target / menu path.
 * Render-sample verified only when the class literally appears in
 * the pack render sample or the widget is render-verified and the
 * class is named in its render structure; pack-note supported when
 * named in behaviour notes; otherwise hand-written unverified. */
function targetVerification(name, target, ctx) {
  ctx = ctx || {};
  var classes = String(target || '').match(
    /\.([a-zA-Z][a-zA-Z0-9_-]*)/g) || [];
  if (!classes.length) {
    return {
      status: 'selector-keyword-only',
      evidence: 'Source',
      note: 'Target is the selector keyword itself; no inner class claim.'
    };
  }
  var sample = ctx.sampleText || '';
  var notes = ctx.behaviourText || '';
  var allInSample = classes.every(function (c) {
    return sample.indexOf(c.slice(1)) !== -1;
  });
  if (allInSample && sample) {
    return {
      status: 'render-sample-verified', evidence: 'Source',
      note: 'Every inner class appears in the pack render sample for ' + name + '.'
    };
  }
  var allInNotes = classes.every(function (c) {
    return notes.indexOf(c.slice(1)) !== -1;
  });
  if (allInNotes && notes) {
    return {
      status: 'pack-note-supported', evidence: 'Source',
      note: 'Every inner class is named in pack behaviour notes for ' + name + '.'
    };
  }
  return {
    status: 'hand-written-unverified', evidence: 'Inferred',
    note: 'Inner class claim comes only from the hand-written base; ' +
      'flag wherever a gap decision depends on it (D4).'
  };
}

/* D6 overlay for one widget: labelled hand-written claims merged
 * into the generated record. Condensed; provenance on every part. */
function handWrittenOverlay(name, kb, ctx) {
  var found = handWrittenEntryFor(name, kb);
  if (!found) return null;
  var e = found.entry;
  ctx = ctx || {};
  var targets = {};
  Object.keys(e.css_targets || {}).forEach(function (slot) {
    targets[slot] = {
      target: e.css_targets[slot],
      verification: targetVerification(name, e.css_targets[slot], ctx)
    };
  });
  return {
    source: 'hand-written knowledge base (PF_KNOWLEDGE) via ' +
      found.kind + ' key "' + found.key + '"',
    evidence: 'Inferred',
    overlay_rule: 'Pack control existence wins for availability; ' +
      'hand-written inner classes and menu paths stand only with ' +
      'their verification status (D2/D4).',
    menu_path: e.menu_path ? {
      value: e.menu_path,
      verification: {
        status: 'hand-written-unverified', evidence: 'Inferred',
        note: 'Menu path is a hand-written claim; panel layout can ' +
          'differ by version/target.'
      }
    } : null,
    css_targets: targets,
    inner_classes: (e.output && e.output.inner_classes) || {},
    wrapper_classes: (e.output && e.output.wrapper_classes) || [],
    limits: (e.limits || []).map(function (l) {
      return {
        id: l.id, name: l.name,
        description: condense(l.description, 200),
        css_fallback: condense(l.css_fallback, 220),
        target: l.target || null,
        source: 'hand-written knowledge base'
      };
    })
  };
}

/* D5: pattern + container profile records to the same standard. */
function patternProfiles(kb, ctx) {
  ctx = ctx || {};
  var out = {};
  Object.keys((kb && kb.PATTERNS) || {}).forEach(function (name) {
    var e = kb.PATTERNS[name];
    out[name] = {
      name: name,
      kind: 'pattern',
      title: e.display_name || name,
      status: {
        list: 'pattern (not a widget)',
        editor: 'classic',
        tier: e.pro ? 'pro' : 'free',
        plugin_dependency: e.pro ? 'elementor-pro' : 'elementor-core',
        baseline_availability: 'pattern from hand-written base; ' +
          'component widgets checked against the pack separately',
        target_availability: 'unverified-for-target',
        placeable: false,
        recommendable: true
      },
      purpose: condense(e.structure ||
        (e.output && e.output.description) || '', 300),
      ideal_use_cases: [
        'Source blocks matching the ' + name + ' pattern with ' +
        'content kept in native editable fields.'
      ],
      purpose_evidence: 'Inferred',
      purpose_confidence: 'Medium',
      structure: condense(e.structure ||
        (e.output && e.output.description) || '', 260),
      menu_path: e.menu_path || null,
      css_targets: e.css_targets || {},
      limitations: (e.limits || []).map(function (l) {
        return {
          text: l.name + ': ' + condense(l.description, 160),
          source: 'hand-written knowledge base'
        };
      }),
      css_fallbacks: (e.limits || []).filter(function (l) {
        return !!l.css_fallback;
      }).map(function (l) {
        return {
          id: l.id, pattern: condense(l.css_fallback, 180),
          source: 'hand-written knowledge base'
        };
      }),
      known_bugs: { status: 'none-verified' },
      evidence_source: ['hand-written-overlay'],
      last_validation_date: ctx.validationDate || '2026-12-10',
      render_verified: false,
      validation_kind: 'note-only'
    };
  });
  return out;
}

function containerProfile(kb, containerRaw, ctx) {
  ctx = ctx || {};
  var controls = containerControlsOf(containerRaw || {});
  var e = (kb && kb.CONTAINER) || {};
  return {
    name: 'container',
    kind: 'container',
    title: e.display_name || 'Flexbox Container',
    status: {
      list: 'container (not a widget)',
      editor: 'classic',
      tier: 'free',
      plugin_dependency: 'elementor-core',
      baseline_availability: 'present-in-baseline',
      target_availability: 'unverified-for-target',
      placeable: true,
      recommendable: true
    },
    purpose: 'Layout element that arranges child widgets and ' +
      'nested containers (direction, justify, align, gap, wrap) ' +
      'and owns width, background, border, shadow and spacing. ' +
      'It holds no text or media content of its own.',
    ideal_use_cases: [
      'Sections, rows, columns, cards and any layout wrapper whose ' +
      'children carry the editable content.'
    ],
    purpose_evidence: 'Inferred',
    purpose_confidence: 'Medium',
    control_classification: classificationCounts(controls),
    conditional: conditionalEvidence('container',
      { controls: controls }, true),
    render_structure_summary: condense(
      e.output && e.output.description, 300),
    output_classes: {
      classes: (e.output && e.output.wrapper_classes) || [],
      status: 'recorded',
      evidence: 'Source',
      source: 'hand-written base, container render sample in pack'
    },
    selector_target: {
      flavour: 'wrapper',
      meaning: SELECTOR_FLAVOURS.wrapper
    },
    render_sample: {
      status: 'recorded-in-pack',
      path: 'knowledge-pack/samples/container-sample.html',
      evidence: 'Source'
    },
    limitations: (e.limits || []).map(function (l) {
      return {
        text: l.name + ': ' + condense(l.description, 160),
        source: 'hand-written knowledge base'
      };
    }),
    css_fallbacks: (e.limits || []).filter(function (l) {
      return !!l.css_fallback;
    }).map(function (l) {
      return {
        id: l.id, pattern: condense(l.css_fallback, 220),
        source: 'hand-written knowledge base'
      };
    }),
    known_bugs: { status: 'none-verified' },
    evidence_source: ['baseline-dump', 'render-verification',
      'hand-written-overlay'],
    last_validation_date: ctx.validationDate || '2026-12-10',
    render_verified: true,
    validation_kind: 'render-verified',
    menu_path: e.menu_path || 'Layout > Container',
    css_targets: e.css_targets || {}
  };
}

if (require.main === module) {
  var cmd = process.argv[2] || 'audit';
  if (cmd === 'audit') {
    var out = process.argv[3];
    var matrix = auditProfiles();
    if (out) {
      fs.writeFileSync(out, JSON.stringify(matrix, null, 1) + '\n');
      console.log('Wrote ' + out + ' (' + matrix.widget_count +
        ' widgets, ' + matrix.fields.length + ' fields)');
    } else {
      console.log(JSON.stringify(matrix.field_counts, null, 1));
    }
  } else if (cmd === 'reconcile') {
    var rec = reconcileHandWritten();
    var out2 = process.argv[3];
    if (out2) {
      fs.writeFileSync(out2, JSON.stringify(rec, null, 1) + '\n');
      console.log('Wrote ' + out2 + ' (discrepancies: ' +
        rec.discrepancy_count + ')');
    } else {
      console.log(JSON.stringify(rec, null, 1));
    }
  } else {
    console.error('Usage: knowledge-profiles.js [audit|reconcile] [out.json]');
    process.exit(1);
  }
}

module.exports = {
  PROFILE_FIELDS: PROFILE_FIELDS,
  SHARED_STACKS: SHARED_STACKS,
  NO_CONTROL_REASONS: NO_CONTROL_REASONS,
  ABSENCE_INVENTORY: ABSENCE_INVENTORY,
  SELECTOR_FLAVOURS: SELECTOR_FLAVOURS,
  CONDITION_CAP: CONDITION_CAP,
  HAND_WRITTEN_ALIASES: HAND_WRITTEN_ALIASES,
  classifyControl: classifyControl,
  roleCode: roleCode,
  classificationCounts: classificationCounts,
  groupControlTypes: groupControlTypes,
  widgetGroupTypes: widgetGroupTypes,
  purposeFor: purposeFor,
  outputClassesFor: outputClassesFor,
  conditionalEvidence: conditionalEvidence,
  buildProfile: buildProfile,
  loadRuntimePack: loadRuntimePack,
  loadHandWritten: loadHandWritten,
  handWrittenEntryFor: handWrittenEntryFor,
  auditProfiles: auditProfiles,
  reconcileHandWritten: reconcileHandWritten,
  targetVerification: targetVerification,
  handWrittenOverlay: handWrittenOverlay,
  patternProfiles: patternProfiles,
  containerProfile: containerProfile,
  condense: condense
};

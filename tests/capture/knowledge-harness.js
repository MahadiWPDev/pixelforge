'use strict';
/*
 * Phase 3 Group A1: fabricated component / target-environment harness
 * for knowledge work.
 *
 * Lets a test feed one fabricated component (capture type, tag, text,
 * styles, children, interaction and responsive records) through the
 * mapper's chooseWidget / mapElement without building a full Blueprint,
 * and inject a fabricated target environment (versions, Pro present /
 * absent / unknown, enabled breakpoints, Custom CSS availability).
 *
 * The target environment is a plain record only: today's mapper does
 * not consume it (target handling is Phase 3 Groups H-J), so A1 tests
 * record that honestly as the baseline instead of pretending gating
 * exists. Later groups wire the same record shape into decisions.
 *
 * Pack simulations (missing widget, blacklisted widget, partial
 * coverage) clone the widgets map shallowly and replace or delete
 * entries; the loaded runtime pack itself is never mutated, and
 * knowledge-pack/ is never touched.
 */
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..', '..');
var KNOWLEDGE_DIR = path.join(ROOT, 'extension', 'knowledge');
var PACK_DIR = path.join(ROOT, 'knowledge-pack');
/* Existing distiller chunk cap (tools/distill-knowledge.js
 * MAX_CHUNK_BYTES); the loader is not a chunk and is not capped. */
var MAX_CHUNK_BYTES = 105000;

var componentSeq = 0;
function fabricatedComponent(overrides) {
  overrides = overrides || {};
  componentSeq++;
  var comp = {
    id: 'cmp-fab-' + componentSeq,
    type: 'heading',
    tag: 'h2',
    role: 'heading',
    text: 'Fabricated heading',
    href: '',
    src: '',
    alt: '',
    bbox: { x: 0, y: 0, width: 600, height: 60 },
    styles: {
      color: 'rgb(17, 24, 39)',
      'font-family': 'Inter, sans-serif',
      'font-size': '32px',
      'font-weight': '700',
      'line-height': '40px'
    },
    children: [],
    interaction: { kind: 'none', evidence: 'Not Detected' },
    responsive: {},
    evidence: { type: 'Inferred', text: 'Measured' },
    confidence_level: 'Medium'
  };
  Object.keys(overrides).forEach(function (k) { comp[k] = overrides[k]; });
  return comp;
}

/*
 * Fabricated target environment. Every field is explicit so a test
 * states exactly what it assumes; 'unknown' is a first-class value,
 * never silently upgraded to a baseline fact (v4 section 8.3).
 */
function fabricatedTargetEnvironment(overrides) {
  overrides = overrides || {};
  var target = {
    elementor_version: 'unknown',
    elementor_pro: 'unknown', /* 'present' | 'absent' | 'unknown' */
    elementor_pro_version: 'unknown',
    enabled_breakpoints: 'unknown', /* or {mobile: 767, tablet: 1024} */
    custom_css: 'unknown', /* 'available' | 'unavailable' | 'unknown' */
    theme_builder: 'unknown',
    source: 'fabricated-test-record',
    evidence: 'Not Detected'
  };
  Object.keys(overrides).forEach(function (k) { target[k] = overrides[k]; });
  return target;
}

/*
 * Load the runtime knowledge (loader + chunks, in the loader's own
 * knowledge_files order) into a fresh vm sandbox, so each call is
 * independent of require cache and of other tests' globals.
 * Throws on a corrupt file; callers that want an error list catch.
 */
function loadRuntimePack(knowledgeDir) {
  knowledgeDir = knowledgeDir || KNOWLEDGE_DIR;
  var sandbox = { console: console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  var loader = fs.readFileSync(
    path.join(knowledgeDir, 'pack-knowledge.js'), 'utf8');
  vm.runInContext(loader, sandbox, { filename: 'pack-knowledge.js' });
  var pack = sandbox.PF_PACK;
  if (!pack || !Array.isArray(pack.knowledge_files)) {
    throw new Error('loader did not define PF_PACK.knowledge_files');
  }
  pack.knowledge_files.slice(1).forEach(function (file) {
    var code = fs.readFileSync(path.join(knowledgeDir, file), 'utf8');
    vm.runInContext(code, sandbox, { filename: file });
  });
  /* Clone through JSON: vm-realm objects fail assert/strict deepEqual
   * against test-realm literals, and the pack must be plain data. */
  return JSON.parse(JSON.stringify(pack));
}

function loadKnowledgeBase() {
  var sandbox = { console: console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(
    KNOWLEDGE_DIR, 'elementor-knowledge.js'), 'utf8'), sandbox,
    { filename: 'elementor-knowledge.js' });
  return sandbox.PF_KNOWLEDGE;
}

/* Shallow-cloned pack with widget entries replaced/deleted. */
function packWithWidgetChanges(pack, changes) {
  var widgets = {};
  Object.keys(pack.widgets).forEach(function (k) {
    widgets[k] = pack.widgets[k];
  });
  Object.keys(changes || {}).forEach(function (name) {
    if (changes[name] === null) delete widgets[name];
    else widgets[name] = changes[name];
  });
  var clone = {};
  Object.keys(pack).forEach(function (k) { clone[k] = pack[k]; });
  clone.widgets = widgets;
  return clone;
}

function packWithoutWidget(pack, name) {
  var changes = {};
  changes[name] = null;
  return packWithWidgetChanges(pack, changes);
}

function packWithBlacklistedWidget(pack, name) {
  var entry = Object.assign({}, pack.widgets[name], {
    blacklisted: true,
    blacklisted_reason: 'Fabricated blacklist entry for harness tests.',
    controls: []
  });
  var changes = {};
  changes[name] = entry;
  return packWithWidgetChanges(pack, changes);
}

function packWithPartialWidget(pack, name) {
  var entry = Object.assign({}, pack.widgets[name], {
    behaviour_coverage: 'partial'
  });
  var changes = {};
  changes[name] = entry;
  return packWithWidgetChanges(pack, changes);
}

/*
 * A3 integrity report over knowledge-pack/ (read-only) and the
 * generated runtime files. Every number is re-read from the files;
 * nothing is copied from prose. Returns counts plus an errors list
 * (empty when intact) so a deliberately corrupted temp copy can be
 * shown to fail instead of throwing past the assertion.
 */
function packIntegrityReport(packDir, knowledgeDir) {
  packDir = packDir || PACK_DIR;
  knowledgeDir = knowledgeDir || KNOWLEDGE_DIR;
  var errors = [];
  var report = { errors: errors };
  function readJson(rel) {
    return JSON.parse(fs.readFileSync(path.join(packDir, rel), 'utf8'));
  }
  try {
    var widgetFiles = fs.readdirSync(path.join(packDir, 'widgets'))
      .filter(function (f) { return f.slice(-5) === '.json'; });
    report.widget_files = widgetFiles.length;
    var whitelist = readJson('whitelist.json');
    report.whitelist = (whitelist.widgets || []).length;
    report.excluded_atomic = (whitelist.excluded_atomic || []).length;
    report.whitelist_names = (whitelist.widgets || [])
      .map(function (w) { return w.name; });
    var meta = readJson('meta.json');
    var coverage = meta.behaviour_coverage || {};
    report.behaviour_full = (coverage.full || []).length;
    report.behaviour_partial = (coverage.partial || []).slice();
    /* Coverage lists must name real widget files, exactly once. */
    var covered = (coverage.full || []).concat(coverage.partial || []);
    var fileNames = widgetFiles.map(function (f) {
      return f.slice(0, -5);
    });
    covered.forEach(function (name) {
      if (fileNames.indexOf(name) === -1) {
        errors.push('coverage names missing widget file: ' + name);
      }
    });
    if (covered.length !== fileNames.length) {
      errors.push('coverage lists ' + covered.length +
        ' widgets but ' + fileNames.length + ' widget files exist');
    }
    report.container_controls_pack =
      ((readJson('container.json').container || {}).controls || []).length;
    report.advanced_controls_pack =
      (readJson('advanced-shared.json').controls || []).length;
  } catch (err) {
    errors.push('knowledge-pack read failed: ' + err.message);
  }
  try {
    var pack = loadRuntimePack(knowledgeDir);
    report.runtime = pack;
    var names = Object.keys(pack.widgets || {});
    report.runtime_entries = names.length;
    report.runtime_free = names.filter(function (n) {
      return !pack.widgets[n].pro && !pack.widgets[n].blacklisted;
    }).length;
    report.runtime_pro = names.filter(function (n) {
      return pack.widgets[n].pro && !pack.widgets[n].blacklisted;
    }).length;
    report.runtime_blacklisted = names.filter(function (n) {
      return pack.widgets[n].blacklisted;
    }).length;
    report.runtime_widget_controls = names.reduce(function (sum, n) {
      return sum + ((pack.widgets[n].controls || []).length);
    }, 0);
    report.runtime_container_controls =
      ((pack.container || {}).controls || []).length;
    report.runtime_advanced_controls =
      ((pack.advanced_shared || {}).controls || []).length;
    /* Loader + chunks must assemble every whitelist record with a
     * controls array (the blacklisted record carries none). */
    (report.whitelist_names || []).forEach(function (name) {
      var entry = pack.widgets[name];
      if (!entry) {
        errors.push('runtime pack missing whitelist widget: ' + name);
      } else if (!Array.isArray(entry.controls)) {
        errors.push('runtime widget has no controls array: ' + name);
      }
    });
    report.chunk_sizes = {};
    (pack.knowledge_files || []).slice(1).forEach(function (file) {
      var size = fs.statSync(path.join(knowledgeDir, file)).size;
      report.chunk_sizes[file] = size;
      if (size > MAX_CHUNK_BYTES) {
        errors.push(file + ' is ' + size + ' bytes, over the ' +
          MAX_CHUNK_BYTES + ' chunk cap');
      }
    });
    if (pack.counts) {
      if (pack.counts.total !== report.runtime_entries) {
        errors.push('loader counts.total ' + pack.counts.total +
          ' != assembled entries ' + report.runtime_entries);
      }
      if (pack.counts.controls !== report.runtime_widget_controls) {
        errors.push('loader counts.controls ' + pack.counts.controls +
          ' != assembled widget controls ' +
          report.runtime_widget_controls);
      }
    }
  } catch (err) {
    errors.push('runtime knowledge load failed: ' + err.message);
  }
  return report;
}

/*
 * A2 fabricated Blueprints: hero, card-grid, form, nav, faq. Minimal
 * shape the mapper and prompt generator actually read; fabricated
 * data only, no client content.
 */
function section(type, root) {
  return {
    id: 'sec-' + type, type: type, root: root,
    confidence: 0.9, confidence_level: 'Medium'
  };
}
function blueprintWith(sections, extra) {
  var bp = {
    schema_version: '1.0',
    capture_id: 'pf-fabricated-knowledge-baseline',
    source: { url: 'https://example.invalid/fabricated', title: 'Fabricated' },
    header: null,
    footer: null,
    pages: [{ source_path: '/', sections: sections }],
    design_tokens: { colors: [], typography: [], spacing: [] },
    fonts: { families: [] },
    elementor_environment: {
      status: 'unverified', kind: 'derived',
      evidence: 'Not Detected', value: null,
      reason: 'Fabricated baseline: target not detected.'
    },
    elementor_knowledge_version: {
      status: 'unverified', kind: 'derived',
      evidence: 'Not Detected', value: null,
      reason: 'Fabricated baseline: knowledge version not recorded yet.'
    },
    limitations: []
  };
  Object.keys(extra || {}).forEach(function (k) { bp[k] = extra[k]; });
  return bp;
}

function fabricatedBlueprints() {
  var hero = blueprintWith([section('hero', fabricatedComponent({
    id: 'cmp-hero-root', type: 'hero', tag: 'section',
    text: '', styles: {
      display: 'flex', 'flex-direction': 'column', gap: '24px',
      padding: '80px 24px', 'background-color': 'rgb(15, 23, 42)'
    },
    bbox: { x: 0, y: 0, width: 1440, height: 520 },
    children: [
      fabricatedComponent({
        id: 'cmp-hero-h', type: 'heading', tag: 'h1',
        text: 'Build something clear',
        styles: {
          color: 'rgb(255, 255, 255)', 'font-size': '56px',
          'font-weight': '800', 'line-height': '64px',
          'text-shadow': '0 2px 12px rgba(0, 0, 0, 0.35)'
        }
      }),
      fabricatedComponent({
        id: 'cmp-hero-p', type: 'text', tag: 'p',
        text: 'A short supporting paragraph.',
        styles: { color: 'rgb(226, 232, 240)', 'font-size': '18px' }
      }),
      fabricatedComponent({
        id: 'cmp-hero-cta', type: 'button', tag: 'a',
        text: 'Get started', href: 'https://example.invalid/start',
        styles: {
          color: 'rgb(255, 255, 255)',
          'background-color': 'rgb(37, 99, 235)',
          'font-size': '16px', padding: '14px 28px',
          'border-radius': '999px'
        }
      })
    ]
  }))]);

  function card(id, title) {
    return fabricatedComponent({
      id: id, type: 'card', tag: 'article', text: '',
      styles: {
        display: 'flex', 'flex-direction': 'column', gap: '12px',
        padding: '24px', 'background-color': 'rgb(255, 255, 255)',
        'border-radius': '16px',
        'box-shadow': '0 8px 24px rgba(15, 23, 42, 0.08)'
      },
      children: [
        fabricatedComponent({
          id: id + '-h', type: 'heading', tag: 'h3', text: title,
          styles: { 'font-size': '20px', 'font-weight': '700' }
        }),
        fabricatedComponent({
          id: id + '-p', type: 'text', tag: 'p',
          text: 'Card body text.', styles: { 'font-size': '15px' }
        })
      ]
    });
  }
  var cardGrid = blueprintWith([section('card-group',
    fabricatedComponent({
      id: 'cmp-cards-root', type: 'card-group', tag: 'section',
      text: '', styles: {
        display: 'flex', 'flex-direction': 'row', gap: '24px',
        padding: '64px 24px'
      },
      bbox: { x: 0, y: 0, width: 1440, height: 420 },
      children: [card('cmp-card-1', 'First card'),
        card('cmp-card-2', 'Second card'),
        card('cmp-card-3', 'Third card')]
    }))]);

  var form = blueprintWith([section('form', fabricatedComponent({
    id: 'cmp-form-root', type: 'section', tag: 'section', text: '',
    styles: { padding: '64px 24px' },
    children: [fabricatedComponent({
      id: 'cmp-form', type: 'form', tag: 'form', text: '',
      styles: { color: 'rgb(17, 24, 39)', 'font-size': '16px' },
      form: {
        fields: [
          { type: 'text', name: 'name', label: 'Your name',
            placeholder: 'Name', required: true },
          { type: 'email', name: 'email', label: 'Email',
            placeholder: 'you@example.invalid', required: true },
          { type: 'textarea', name: 'message', label: 'Message',
            placeholder: '', required: false }
        ],
        submit_text: 'Send message'
      },
      children: []
    })]
  }))]);

  var navRoot = fabricatedComponent({
    id: 'cmp-header-root', type: 'header', tag: 'header', text: '',
    styles: {
      display: 'flex', 'flex-direction': 'row', gap: '32px',
      padding: '16px 24px', 'background-color': 'rgb(255, 255, 255)'
    },
    children: [fabricatedComponent({
      id: 'cmp-nav', type: 'nav', tag: 'nav', text: 'Home About Contact',
      styles: { color: 'rgb(17, 24, 39)', 'font-size': '15px' },
      interaction: { kind: 'dropdown', evidence: 'Inferred' },
      children: []
    })]
  });
  var nav = blueprintWith([], {
    header: section('header', navRoot)
  });

  var faq = blueprintWith([section('faq', fabricatedComponent({
    id: 'cmp-faq-root', type: 'section', tag: 'section', text: '',
    styles: { padding: '64px 24px' },
    children: [fabricatedComponent({
      id: 'cmp-faq', type: 'faq', tag: 'div', text: '',
      styles: { color: 'rgb(17, 24, 39)', 'font-size': '17px' },
      interaction: { kind: 'accordion', evidence: 'Inferred' },
      children: [
        fabricatedComponent({
          id: 'cmp-faq-q1', type: 'generic', tag: 'div',
          text: 'How long does a build take?', styles: {}, children: []
        }),
        fabricatedComponent({
          id: 'cmp-faq-q2', type: 'generic', tag: 'div',
          text: 'What do you need from us?', styles: {}, children: []
        })
      ]
    })]
  }))]);

  return { hero: hero, 'card-grid': cardGrid, form: form, nav: nav,
    faq: faq };
}

/* Summarise one mapped element for the A2 baseline snapshot: the
 * output shape (keys) plus every decision-bearing field, without the
 * captured component echoed back. */
function summariseMapped(el) {
  /* JSON round-trip drops undefined-valued keys, matching how the
   * A2 snapshot fixture stores the summary. */
  return JSON.parse(JSON.stringify({
    keys: Object.keys(el).sort(),
    widgetKey: el.widgetKey,
    kind: el.kind,
    title: el.title,
    menuHint: el.menuHint,
    reason: el.reason,
    capability: el.capability,
    limitations: el.limitations,
    native: el.native,
    gaps: el.gaps,
    notes: el.notes,
    /* Phase 3 E/F: decision summary so baseline diffs show choice,
     * six-step outcomes and confidence, not just prompt text. */
    decision: el.decision ? {
      id: el.decision.id,
      source_pattern: el.decision.source_pattern,
      chosen: el.decision.chosen,
      checks: el.decision.checks.map(function (c) {
        return c.name + ':' + c.outcome;
      }),
      confidence: el.decision.confidence,
      pack_version: el.decision.pack_version,
      target_status: el.decision.target_availability.status,
      rejected: el.decision.rejected_alternatives.map(function (r) {
        return r.candidate;
      }),
      traceability: el.decision.traceability.status
    } : null
  }));
}

module.exports = {
  ROOT: ROOT,
  KNOWLEDGE_DIR: KNOWLEDGE_DIR,
  PACK_DIR: PACK_DIR,
  MAX_CHUNK_BYTES: MAX_CHUNK_BYTES,
  fabricatedComponent: fabricatedComponent,
  fabricatedTargetEnvironment: fabricatedTargetEnvironment,
  loadRuntimePack: loadRuntimePack,
  loadKnowledgeBase: loadKnowledgeBase,
  packWithWidgetChanges: packWithWidgetChanges,
  packWithoutWidget: packWithoutWidget,
  packWithBlacklistedWidget: packWithBlacklistedWidget,
  packWithPartialWidget: packWithPartialWidget,
  packIntegrityReport: packIntegrityReport,
  fabricatedBlueprints: fabricatedBlueprints,
  summariseMapped: summariseMapped
};

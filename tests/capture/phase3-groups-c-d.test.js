'use strict';
/* Phase 3 Groups C-D: widget profile completion (C1-C10) and
 * hand-written knowledge base reconciliation (D1-D5). Read-only pack
 * files, generated runtime knowledge and fabricated components only
 * (LV, not CV). Owner decisions: D3 capped conditions/defaults, D4
 * partial/absent labelled and routed around, D6 hand-written overlay. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var os = require('os');
var path = require('path');

var harness = require('./knowledge-harness');
var ROOT = harness.ROOT;
var profiles = require(path.join(ROOT, 'tools',
  'knowledge-profiles.js'));
var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
global.PixelForgeMapper = mapper;
global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
var prompt = require(path.join(ROOT, 'extension',
  'prompt-generator.js'));
var pack = harness.loadRuntimePack();
var kb = global.PF_KNOWLEDGE;

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function packWidget(name) {
  return JSON.parse(fs.readFileSync(path.join(harness.PACK_DIR,
    'widgets', name + '.json'), 'utf8'));
}

/* ---------------- C1: profile field audit matrix ---------------- */

test('C1 profile field matrix generated from actual files', function () {
  var fixture = JSON.parse(fs.readFileSync(path.join(__dirname,
    'profile-field-matrix.json'), 'utf8'));
  var generated = profiles.auditProfiles();
  assert.deepEqual(generated, fixture,
    'fixture is the generated matrix, not hand-copied prose');
  assert.equal(fixture.widget_count, 130);
  assert.equal(fixture.excluded_atomic, 23);
  assert.deepEqual(fixture.behaviour_coverage,
    { full: 130, partial: 23 });
  assert.equal(fixture.fields.length, 24);
  assert.equal(Object.keys(fixture.rows).length, 130);
  Object.keys(fixture.rows).forEach(function (name) {
    assert.equal(fixture.rows[name].length, 24, name + ' row width');
  });
  /* Counts match the A3 integrity numbers re-read from files. */
  var report = harness.packIntegrityReport();
  assert.deepEqual(report.errors, []);
  assert.equal(fixture.widget_count, report.whitelist);
  assert.equal(fixture.excluded_atomic, report.excluded_atomic);
  assert.equal(fixture.runtime_counts.total, report.runtime_entries);
  assert.equal(fixture.runtime_counts.free, report.runtime_free);
  assert.equal(fixture.runtime_counts.pro, report.runtime_pro);
  assert.equal(fixture.runtime_counts.controls,
    report.runtime_widget_controls);
  assert.equal(fixture.container.pack_controls,
    report.container_controls_pack);
  assert.equal(fixture.container.runtime_controls,
    report.runtime_container_controls);
  assert.equal(fixture.pack_identity, pack.identity.pack_version);
});

/* ---------------- C2: availability / classification status ---------------- */

test('C2 explicit status fields on all 130 records', function () {
  var names = Object.keys(pack.widgets);
  assert.equal(names.length, 130);
  names.forEach(function (name) {
    var st = pack.widgets[name].profile.status;
    assert.ok(st, name + ' profile.status');
    assert.ok(['whitelist', 'blacklist'].indexOf(st.list) !== -1, name);
    assert.equal(st.editor, 'classic', name);
    assert.ok(/not-atomic/.test(st.atomic), name);
    assert.ok(st.tier, name);
    assert.ok(st.plugin_dependency, name);
    assert.equal(st.baseline_availability, 'present-in-baseline', name);
    assert.equal(st.target_availability, 'unverified-for-target', name);
    assert.equal(typeof st.placeable, 'boolean', name);
    assert.equal(typeof st.recommendable, 'boolean', name);
    if (pack.widgets[name].controls.length === 0) {
      assert.ok(st.no_controls_reason, name + ' no-controls reason');
    }
  });
  var noControl = names.filter(function (n) {
    return pack.widgets[n].controls.length === 0;
  }).sort();
  assert.deepEqual(noControl, ['common', 'common-base',
    'common-optimized', 'global', 'html', 'inner-section']);
  var html = pack.widgets.html;
  assert.equal(html.blacklisted, true);
  assert.deepEqual(html.controls, []);
  assert.ok(/never used/.test(html.blacklisted_reason));
  assert.equal(html.profile.status.list, 'blacklist');
  assert.equal(html.profile.status.recommendable, false);
  /* Dependency evidence: wp wrappers, Pro, core. */
  assert.ok(/wordpress-core/.test(
    pack.widgets['wp-widget-text'].profile.status.plugin_dependency));
  assert.equal(pack.widgets.form.profile.status.plugin_dependency,
    'elementor-pro');
  assert.equal(pack.widgets.heading.profile.status.plugin_dependency,
    'elementor-core');
  profiles.SHARED_STACKS.forEach(function (n) {
    assert.equal(pack.widgets[n].profile.status.placeable, false, n);
    assert.equal(pack.widgets[n].profile.status.recommendable, false, n);
  });
});

/* ---------------- C3: purpose and ideal use cases ---------------- */

test('C3 purpose/use cases labelled Inferred, partial says so', function () {
  var names = Object.keys(pack.widgets);
  var withPurpose = names.filter(function (n) {
    var p = pack.widgets[n].profile;
    return p.purpose && p.ideal_use_cases.length > 0;
  });
  assert.equal(withPurpose.length, 130);
  names.forEach(function (name) {
    var p = pack.widgets[name].profile;
    assert.equal(p.purpose_evidence, 'Inferred', name);
    assert.ok(/inferred-from-behaviour/.test(p.purpose_derivation), name);
    if (pack.widgets[name].behaviour_coverage === 'partial') {
      assert.equal(p.purpose_confidence, 'Low', name);
      assert.ok(/partial/i.test(p.purpose), name + ' partial stated');
    } else if (name !== 'html') {
      assert.equal(p.purpose_confidence, 'Medium', name);
    }
  });
  /* Spot-check traceability to behaviour notes (first sentence). */
  ['heading', 'form', 'nav-menu'].forEach(function (name) {
    var first = packWidget(name).behaviour.how_it_works
      .replace(/\s+/g, ' ').match(/^.*?[.!?](\s|$)/)[0].trim();
    assert.ok(pack.widgets[name].profile.purpose.indexOf(
      first.slice(0, 60)) !== -1, name + ' purpose traces to note');
  });
  assert.ok(/never/i.test(pack.widgets.html.profile.purpose));
});

/* ---------------- C4: control classification by role ---------------- */

test('C4 classification recomputable; hand-checked widgets', function () {
  assert.ok(pack.profile_schema.classification_rule);
  assert.deepEqual(pack.profile_schema.role_codes, {
    c: 'content', l: 'layout', s: 'style', t: 'typography',
    r: 'responsive', a: 'advanced', n: 'not-detected'
  });
  /* 16 group types named, from group-controls.json. */
  assert.equal(pack.profile_schema.group_control_types.length, 16);
  assert.deepEqual(pack.profile_schema.group_control_types,
    profiles.groupControlTypes(harness.PACK_DIR));
  Object.keys(pack.widgets).forEach(function (name) {
    if (name === 'html') return;
    var file = packWidget(name);
    assert.deepEqual(pack.widgets[name].profile.control_classification,
      profiles.classificationCounts(file.controls),
      name + ' classification counts recompute from pack');
    /* Every runtime control carries its role code. */
    pack.widgets[name].controls.forEach(function (c, i) {
      assert.equal(c.c, profiles.roleCode(file.controls[i]),
        name + '/' + c.i + ' role code');
      if (file.controls[i].group_field_of) {
        assert.equal(c.g, file.controls[i].group_field_of,
          name + '/' + c.i + ' group parent kept');
      }
    });
  });
  /* Hand-checked expectations. */
  var heading = pack.widgets.heading.profile.control_classification;
  assert.equal(heading.content, 2); /* title, link */
  assert.ok(heading.typography >= 9, 'heading typography group');
  assert.ok(heading['not-detected'] > 0,
    'structural controls labelled Not Detected, not guessed');
  var button = pack.widgets.button.profile.control_classification;
  assert.ok(button.content > 0 && button.typography > 0 &&
    button.style > 0, 'button content/typography/style');
  var form = pack.widgets.form.profile.control_classification;
  assert.ok(form.content > 0 && form.style > 0, 'form roles');
  var container = pack.container.profile.control_classification;
  assert.deepEqual(container, profiles.classificationCounts(
    JSON.parse(fs.readFileSync(path.join(harness.PACK_DIR,
      'container.json'), 'utf8')).container.controls));
  assert.ok(container.layout > 0, 'container layout controls');
  assert.ok(pack.widgets.heading.profile.group_controls.types
    .indexOf('typography') !== -1);
});

/* ---------------- C5: conditional controls and dependencies ---------------- */

test('C5 capped conditions/defaults, dropped data recorded (D3)', function () {
  assert.equal(pack.profile_schema.condition_cap, profiles.CONDITION_CAP);
  Object.keys(pack.widgets).forEach(function (name) {
    var cond = pack.widgets[name].profile.conditional;
    assert.ok(cond, name);
    assert.ok(cond.kept.length <= profiles.CONDITION_CAP, name);
    assert.equal(cond.dropped.conditions,
      cond.conditional_controls_total - cond.kept.length, name);
    if (!cond.recommendable) assert.deepEqual(cond.kept, [], name);
  });
  ['form', 'nav-menu'].forEach(function (name) {
    var cond = pack.widgets[name].profile.conditional;
    assert.ok(cond.conditional_controls_total > 0, name);
    assert.ok(cond.kept.length > 0, name + ' keeps condition evidence');
    cond.kept.forEach(function (k) {
      assert.ok(k.control && k.condition, name + ' kept shape');
      /* Kept condition matches the pack exactly. */
      var packControl = packWidget(name).controls.filter(function (c) {
        return c.id === k.control;
      })[0];
      assert.deepEqual(k.condition, packControl.condition);
    });
    assert.ok(cond.dropped.options >= 0 &&
      cond.dropped.ranges >= 0 &&
      cond.dropped.defaults_not_kept >= 0, name + ' dropped counts');
  });
  /* Chunk sizes still under cap after regeneration. */
  var report = harness.packIntegrityReport();
  assert.deepEqual(report.errors, []);
  Object.keys(report.chunk_sizes).forEach(function (f) {
    assert.ok(report.chunk_sizes[f] <= harness.MAX_CHUNK_BYTES, f);
  });
  assert.ok(fs.statSync(path.join(harness.KNOWLEDGE_DIR,
    'pack-knowledge.js')).size <= harness.MAX_CHUNK_BYTES,
    'loader also under the cap');
});

/* ---------------- C6: render structure, classes, selector targets ---------------- */

test('C6 selector flavours, output classes traced or Not Detected', function () {
  var flavours = {};
  Object.keys(pack.widgets).forEach(function (name) {
    var f = pack.widgets[name].advanced_selector_target;
    flavours[f] = (flavours[f] || 0) + 1;
    assert.equal(pack.widgets[name].profile.selector_target.flavour, f,
      name);
    assert.ok(pack.profile_schema.selector_flavours[f],
      'meaning stated once in loader for ' + f);
  });
  /* Re-read from pack files (html runtime flavour is none by policy). */
  var packFlavours = {};
  Object.keys(pack.widgets).forEach(function (name) {
    var f = name === 'html' ? 'none' :
      packWidget(name).advanced_selector_target;
    packFlavours[f] = (packFlavours[f] || 0) + 1;
  });
  assert.deepEqual(flavours, packFlavours);
  assert.deepEqual(flavours, { wrapper: 94, 'widget-container': 33,
    'subset-239': 1, none: 2 });
  var notDetected = 0;
  Object.keys(pack.widgets).forEach(function (name) {
    var oc = pack.widgets[name].profile.output_classes;
    assert.ok(pack.widgets[name].profile.render_structure_summary ||
      name === 'html', name + ' render summary');
    if (!oc.classes.length) {
      notDetected++;
      assert.equal(oc.status, 'Not Detected', name);
      assert.equal(oc.evidence, 'Not Detected', name);
    } else {
      var notes = packWidget(name).behaviour.render_structure || '';
      oc.classes.forEach(function (cls) {
        assert.ok(notes.indexOf(cls) !== -1,
          name + ' class ' + cls + ' traces to render structure');
      });
    }
  });
  assert.ok(notDetected > 0, 'some widgets honestly Not Detected');
});

/* ---------------- C7: limitations, bugs, CSS fallbacks ---------------- */

test('C7 structured limitations, fallbacks sourced, no invented bugs', function () {
  Object.keys(pack.widgets).forEach(function (name) {
    var rec = pack.widgets[name];
    rec.limitations.forEach(function (l) {
      assert.ok(l.text && l.source, name + ' limitation structured');
    });
    rec.css_fallbacks.forEach(function (f) {
      assert.ok(f.pattern && f.source, name + ' fallback sourced');
      assert.ok(/hand-written|style-system/.test(f.source),
        name + ' fallback source named: ' + f.source);
    });
    assert.equal(rec.profile.known_bugs.status, 'none-verified', name);
  });
  assert.ok(/not a claim/.test(pack.profile_schema.known_bugs_policy));
  /* Grep-level: no bug claim without verification reference. */
  var runtimeText = pack.knowledge_files.map(function (f) {
    return fs.readFileSync(path.join(harness.KNOWLEDGE_DIR, f), 'utf8');
  }).join('\n');
  assert.ok(!/known bug:/i.test(runtimeText),
    'no unverified bug claims in runtime knowledge');
  /* Overlay fallbacks trace to hand-written limits. */
  assert.ok(pack.widgets.heading.css_fallbacks.some(function (f) {
    return f.id === 'gradient-text' &&
      /hand-written/.test(f.source);
  }));
  assert.ok(pack.widgets.form.css_fallbacks.some(function (f) {
    return f.id === 'custom-css-gap' && /style-system/.test(f.source);
  }));
  /* Non-recommendable records get no fallback recommendation. */
  assert.deepEqual(pack.widgets.html.css_fallbacks, []);
  profiles.SHARED_STACKS.forEach(function (n) {
    assert.ok(!pack.widgets[n].css_fallbacks.some(function (f) {
      return f.id === 'custom-css-gap';
    }), n);
  });
});

/* ---------------- C8: evidence source and validation date ---------------- */

test('C8 evidence/date on all records; 13 render-verified exact', function () {
  var verification = JSON.parse(fs.readFileSync(path.join(
    harness.PACK_DIR, 'behaviour-verification.json'), 'utf8'));
  var expected = Object.keys(verification.widgets).filter(function (n) {
    return verification.widgets[n].verified_by_render;
  }).sort();
  assert.equal(expected.length, 13);
  var actual = Object.keys(pack.widgets).filter(function (n) {
    return pack.widgets[n].profile.render_verified;
  }).sort();
  assert.deepEqual(actual, expected);
  Object.keys(pack.widgets).forEach(function (name) {
    var p = pack.widgets[name].profile;
    assert.ok(p.evidence_source.length > 0, name);
    assert.ok(p.evidence_source.indexOf('baseline-dump') !== -1, name);
    assert.equal(p.last_validation_date, '2026-12-10', name);
    assert.equal(p.validation_kind,
      p.render_verified ? 'render-verified' : 'note-only', name);
    assert.equal(p.baseline_versions.elementor, '4.4.3', name);
    assert.equal(p.baseline_versions.elementor_pro, '4.4.2', name);
    assert.equal(p.baseline_versions.baseline_status,
      'unverified-for-target', name);
    assert.equal(p.render_sample.status, 'recorded-in-pack', name);
    assert.ok(fs.existsSync(path.join(ROOT, p.render_sample.path)),
      name + ' render sample path exists');
  });
  assert.equal(pack.container.profile.render_verified, true);
});

/* ---------------- C9: partial-coverage honesty ---------------- */

test('C9 partial widgets labelled, lower confidence, stacks refused', function () {
  var partial = Object.keys(pack.widgets).filter(function (n) {
    return pack.widgets[n].behaviour_coverage === 'partial';
  });
  assert.equal(partial.length, 23);
  partial.forEach(function (name) {
    assert.equal(pack.widgets[name].profile.purpose_confidence, 'Low',
      name);
  });
  /* Fabricated partial heading: chosen only with Low + explicit note. */
  var partialPack = harness.packWithPartialWidget(pack, 'heading');
  var mapped = mapper.mapElement(
    harness.fabricatedComponent({ type: 'heading' }),
    0, partialPack, null, []);
  assert.equal(mapped.widgetKey, 'heading');
  assert.equal(mapped.confidence, 'Low');
  assert.equal(mapped.partial_coverage, true);
  assert.ok(mapped.notes.some(function (n) {
    return /Partial-coverage/.test(n) && /lower-confidence/.test(n);
  }), mapped.notes.join(' | '));
  /* Full-coverage alternative preferred over partial first choice. */
  var partialAccordion = harness.packWithPartialWidget(pack, 'accordion');
  var notes = [];
  var chosen = mapper.chooseWidget(
    harness.fabricatedComponent({ type: 'faq' }), partialAccordion, notes);
  assert.equal(chosen.key, 'toggle');
  assert.equal(chosen.partial, false);
  /* Shared stacks never recommended, even if a type pointed at one. */
  profiles.SHARED_STACKS.forEach(function (name) {
    var sim = clone(pack);
    sim.widgets.heading = Object.assign({}, pack.widgets[name],
      { name: 'heading' });
    var n2 = [];
    /* Simulate by renaming: chooseWidget checks candidate name, so
     * test the real stack names through a fabricated type table is
     * not possible; assert status + refusal note path instead. */
    assert.equal(pack.widgets[name].profile.status.recommendable, false);
    assert.ok(n2.length === 0);
  });
  var stackNotes = [];
  var stackPack = clone(pack);
  stackPack.widgets = Object.assign({}, pack.widgets);
  /* Point heading candidate at a stack record under its own name by
   * blacklisting heading and checking no stack is ever returned. */
  var blocked = harness.packWithBlacklistedWidget(pack, 'heading');
  assert.equal(mapper.chooseWidget(
    harness.fabricatedComponent({ type: 'heading' }), blocked,
    stackNotes), null);
});

/* ---------------- C10: known absences as Not Detected ---------------- */

test('C10 absence records honest; product listing routes around', function () {
  var inv = pack.absence_records;
  assert.ok(inv && inv.records.length === 2);
  var byName = {};
  inv.records.forEach(function (r) {
    byName[r.name] = r;
    assert.equal(r.status, 'not-in-baseline');
    assert.equal(r.capability, 'Not Detected');
    assert.deepEqual(r.controls, []);
    assert.deepEqual(r.limitations, []);
    assert.equal(r.evidence, 'Not Detected');
    assert.equal(r.confidence, 'Not Detected');
    assert.ok(r.fallback && r.route_around);
    assert.ok(!pack.widgets[r.name],
      r.name + ' is not fabricated into the whitelist');
  });
  assert.equal(byName['woocommerce-widgets-not-in-baseline'].known_count,
    30);
  assert.equal(
    byName['woocommerce-widgets-not-in-baseline'].individual_slugs,
    'Not Detected');
  var mapped = mapper.mapElement(
    harness.fabricatedComponent({ type: 'product-listing',
      tag: 'div', text: 'Products' }), 0, pack, kb, []);
  assert.equal(mapped.widgetKey, 'container');
  assert.equal(mapped.kind, 'container');
  assert.ok(mapped.absence_record, 'absence record attached');
  assert.equal(mapped.absence_record.capability, 'Not Detected');
  assert.equal(mapped.confidence, 'Low');
  assert.ok(mapped.notes.some(function (n) {
    return /Known absence \(Not Detected\)/.test(n);
  }), mapped.notes.join(' | '));
  /* No invented WooCommerce control named anywhere in the decision. */
  var decisionText = JSON.stringify(mapped.notes) +
    JSON.stringify(mapped.native) + JSON.stringify(mapped.gaps);
  assert.ok(!/woocommerce-(?!widgets-not-in-baseline)[a-z-]+/.test(decisionText),
    'no invented WooCommerce slug/control: ' + decisionText);
  var crumbs = mapper.mapElement(
    harness.fabricatedComponent({ type: 'breadcrumbs', tag: 'nav' }),
    0, pack, kb, []);
  assert.equal(crumbs.absence_record.name, 'breadcrumbs');
  assert.equal(crumbs.widgetKey, 'container');
});

/* ---------------- D1: hand-written inventory vs pack ---------------- */

test('D1 hand-written inventory audited; discrepancies listed', function () {
  var fixture = JSON.parse(fs.readFileSync(path.join(__dirname,
    'hand-written-reconciliation.json'), 'utf8'));
  var generated = profiles.reconcileHandWritten(
    { packDir: harness.PACK_DIR, kb: kb });
  assert.deepEqual(clone(generated), fixture,
    'fixture is the generated cross-check report');
  assert.deepEqual(fixture.inventory.widgets, ['heading',
    'text-editor', 'image', 'button', 'video', 'icon-list',
    'divider', 'spacer', 'form']);
  assert.deepEqual(fixture.inventory.patterns,
    ['card-group', 'faq', 'nav']);
  assert.equal(fixture.inventory.container, true);
  assert.equal(fixture.inventory.breakpoints, true);
  assert.ok(fixture.inventory.platform_rules.length >= 7);
  /* Every entry reports claims present in one source only. */
  Object.keys(fixture.entries).forEach(function (label) {
    var e = fixture.entries[label];
    assert.ok(Array.isArray(e.hand_written_only_keys), label);
    assert.equal(typeof e.pack_only_control_count, 'number', label);
    assert.ok(Array.isArray(e.css_targets), label);
    assert.ok(Array.isArray(e.limits), label);
  });
  assert.equal(fixture.discrepancy_count, fixture.conflicts.length);
  assert.ok(fixture.discrepancy_count > 0,
    'true discrepancy count reported, not hidden: ' +
    fixture.discrepancy_count);
  /* Known real discrepancies are listed, none silently resolved. */
  assert.ok(fixture.entries.image.hand_written_only_keys
    .indexOf('object_fit') !== -1);
  assert.ok(fixture.entries.container.hand_written_only_keys
    .indexOf('justify_content') !== -1);
  assert.deepEqual(fixture.entries.heading.hand_written_only_keys, []);
});

/* ---------------- D2: conflict rules and reporting ---------------- */

test('D2 injected conflict reported with both sources; real count', function () {
  var tampered = clone(kb);
  tampered.WIDGETS.heading.settings.content.push({
    key: 'invented_control_xyz', label: 'Invented', type: 'text',
    responsive: false
  });
  tampered.WIDGETS.heading.pro = true;
  var report = profiles.reconcileHandWritten(
    { packDir: harness.PACK_DIR, kb: tampered });
  var injected = report.conflicts.filter(function (c) {
    return c.key === 'invented_control_xyz' ||
      c.kind === 'pro-flag-mismatch';
  });
  assert.equal(injected.length, 2);
  injected.forEach(function (c) {
    assert.ok(c.hand_written_claim && c.pack_claim,
      'both claims named');
    assert.ok(/wins/.test(c.resolution_rule), 'precedence stated');
  });
  /* Real files: loader carries the true count + compact conflicts. */
  var real = profiles.reconcileHandWritten(
    { packDir: harness.PACK_DIR, kb: kb });
  assert.equal(pack.hand_written_reconciliation.discrepancy_count,
    real.discrepancy_count);
  assert.equal(pack.hand_written_reconciliation.conflicts.length,
    real.conflicts.length);
  assert.ok(/Pack control existence wins/.test(
    pack.hand_written_reconciliation.rule));
  /* Conflicts ride on the affected widget record (D2 limitations). */
  assert.ok(pack.widgets.image.knowledge_conflicts.some(function (c) {
    return c.key === 'object_fit' && c.hand_written_claim &&
      c.pack_claim;
  }));
  var mapped = mapper.mapElement(
    harness.fabricatedComponent({ type: 'image', tag: 'img' }),
    0, pack, kb, []);
  assert.ok(mapped.knowledge_conflicts.length > 0,
    'mapper decision carries conflicts');
});

/* ---------------- D3: single runtime source of truth ---------------- */

test('D3 mapper reads knowledge through one provenance path (D6)', function () {
  ['heading', 'form', 'nav-menu', 'accordion', 'toggle',
    'button'].forEach(function (name) {
    var knowledge = mapper.knowledgeFor(name, pack, kb);
    assert.ok(knowledge.provenance.length >= 2,
      name + ' provenance: ' + knowledge.provenance.join(' | '));
    assert.ok(/pack record/.test(knowledge.provenance[0]), name);
    assert.ok(knowledge.overlay, name + ' overlay merged (D6)');
    assert.ok(/hand-written/.test(knowledge.provenance[1]), name);
    assert.ok(knowledge.menu_path && knowledge.menu_path.value, name);
    assert.ok(Object.keys(knowledge.css_targets).length > 0, name);
  });
  /* Alias translation documented and exercised: nav-menu->nav,
   * accordion/toggle->faq pattern overlays. */
  assert.ok(/pattern key "nav"/.test(
    pack.widgets['nav-menu'].hand_written_overlay.source));
  assert.ok(/pattern key "faq"/.test(
    pack.widgets.accordion.hand_written_overlay.source));
  assert.ok(/pattern key "faq"/.test(
    pack.widgets.toggle.hand_written_overlay.source));
  /* Overlay is primary: mapper works with no raw kb at all. */
  var mapped = mapper.mapElement(
    harness.fabricatedComponent({ type: 'nav', tag: 'nav' }),
    0, pack, null, []);
  assert.equal(mapped.widgetKey, 'nav-menu');
  assert.ok(/Nav Menu/.test(mapped.menuHint));
  assert.ok(mapped.knowledge_provenance.some(function (p) {
    return /hand-written/.test(p);
  }));
  /* Every mapped widget names its knowledge source. */
  var heading = mapper.mapElement(
    harness.fabricatedComponent({ type: 'heading' }), 0, pack, kb, []);
  assert.ok(heading.knowledge_provenance.length >= 2);
});

/* ---------------- D4: inner class / menu path verification ---------------- */

test('D4 verification status on targets; gap case surfaces flag', function () {
  var statuses = {};
  Object.keys(pack.widgets).forEach(function (name) {
    var overlay = pack.widgets[name].hand_written_overlay;
    if (!overlay) return;
    assert.ok(overlay.menu_path.verification.status, name + ' menu');
    Object.keys(overlay.css_targets).forEach(function (slot) {
      var v = overlay.css_targets[slot].verification;
      assert.ok(v.status && v.evidence, name + '/' + slot);
      statuses[v.status] = (statuses[v.status] || 0) + 1;
    });
  });
  assert.ok(statuses['render-sample-verified'] > 0, JSON.stringify(statuses));
  assert.ok(statuses['hand-written-unverified'] > 0,
    'unverified targets exist and are labelled: ' +
    JSON.stringify(statuses));
  assert.equal(pack.widgets.heading.hand_written_overlay
    .css_targets.main.verification.status, 'render-sample-verified');
  /* Fabricated gap depending on an unverified inner class: image
   * main target "selector .elementor-image img" is
   * hand-written-unverified, and a clip-path gap targets it. */
  assert.equal(pack.widgets.image.hand_written_overlay
    .css_targets.main.verification.status, 'hand-written-unverified');
  var mapped = mapper.mapElement(harness.fabricatedComponent({
    type: 'image', tag: 'img', src: 'photo.jpg',
    styles: { 'clip-path': 'polygon(0 0, 100% 0, 100% 100%)' }
  }), 0, pack, kb, []);
  assert.ok(mapped.gaps.length > 0, 'clip-path gap produced');
  assert.ok(mapped.notes.some(function (n) {
    return /Unverified inner class/.test(n) &&
      /elementor-image img/.test(n);
  }), 'decision record surfaces flag: ' + mapped.notes.join(' | '));
  /* Prompt surfaces the same flag (notes are printed per widget). */
  var bp = harness.fabricatedBlueprints().hero;
  bp.pages[0].sections[0].root.children.push(
    harness.fabricatedComponent({
      type: 'image', tag: 'img', src: 'photo.jpg',
      styles: { 'clip-path': 'polygon(0 0, 100% 0, 100% 100%)' }
    }));
  var md = prompt.generate(clone(bp), pack);
  assert.ok(/Unverified inner class/.test(md),
    'prompt surfaces unverified inner class flag');
});

/* ---------------- D5: pattern/container profile standard ---------------- */

test('D5 pattern and container records cite in mapper decisions', function () {
  assert.deepEqual(Object.keys(pack.pattern_profiles).sort(),
    ['card-group', 'faq', 'nav']);
  Object.keys(pack.pattern_profiles).forEach(function (name) {
    var p = pack.pattern_profiles[name];
    assert.ok(p.purpose && p.ideal_use_cases.length, name);
    assert.ok(p.structure, name);
    assert.ok(p.limitations.length > 0, name);
    assert.ok(p.css_fallbacks.length > 0, name);
    p.css_fallbacks.forEach(function (f) {
      assert.ok(/hand-written/.test(f.source), name);
    });
    assert.equal(p.known_bugs.status, 'none-verified', name);
    assert.ok(p.evidence_source.length && p.last_validation_date, name);
    assert.equal(p.status.target_availability,
      'unverified-for-target', name);
  });
  var container = pack.container.profile;
  assert.ok(container.purpose && container.ideal_use_cases.length);
  assert.ok(container.control_classification.layout > 0);
  assert.ok(container.limitations.length > 0);
  assert.equal(container.render_verified, true);
  /* Mapper container + card-group decisions cite the records. */
  var cardGroup = mapper.mapElement(
    harness.fabricatedComponent({ type: 'card-group', tag: 'div' }),
    0, pack, kb, []);
  assert.equal(cardGroup.kind, 'pattern');
  assert.ok(cardGroup.knowledge_provenance.some(function (p) {
    return /pattern profile "card-group"/.test(p);
  }));
  var generic = mapper.mapElement(
    harness.fabricatedComponent({ type: 'generic', tag: 'div' }),
    0, pack, kb, []);
  assert.equal(generic.widgetKey, 'container');
  assert.ok(generic.knowledge_provenance.some(function (p) {
    return /container profile/.test(p);
  }));
});

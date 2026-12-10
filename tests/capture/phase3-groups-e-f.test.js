'use strict';
/* Phase 3 Groups E-F: Widget Capability Decision Matrix data model
 * (E1-E5) and native-first mapping engine (F1-F8). Fabricated
 * components and read-only pack files only (LV, not CV). */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var harness = require('./knowledge-harness');
var ROOT = harness.ROOT;
var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
global.PixelForgeMapper = mapper;
global.PF_KNOWLEDGE = harness.loadKnowledgeBase();
var validate = require('./schema-validator').validate;
var pack = harness.loadRuntimePack();
var kb = global.PF_KNOWLEDGE;

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function comp(overrides) { return harness.fabricatedComponent(overrides); }
function mapOne(c, options) {
  return mapper.mapElement(c, 0, pack, kb, [], options);
}
function child(type, tag, text, extra) {
  return comp(Object.assign({ type: type, tag: tag, text: text || '',
    styles: {}, children: [] }, extra || {}));
}

/* ---------------- E1: decision record shape ---------------- */

test('E1 decision record shape designed and produced as designed', function () {
  var design = fs.readFileSync(path.join(ROOT, 'schemas',
    'README.md'), 'utf8');
  ['Mapping decision record (E1)', 'component_ref', 'source_pattern',
   'source_evidence', 'rejected_alternatives', 'capability_claims',
   'native_controls_used', 'unsupported_properties',
   'addon_justification', 'target_availability', 'pack_version',
   'evidence_needed', 'content_dynamism'].forEach(function (field) {
    assert.ok(design.indexOf(field) !== -1, 'design names ' + field);
  });
  var mapped = mapOne(comp({ type: 'heading', tag: 'h2',
    text: 'Shape check' }));
  var d = mapped.decision;
  ['id', 'component_ref', 'source_pattern', 'source_evidence',
   'checks', 'chosen', 'rejected_alternatives', 'capability_claims',
   'native_controls_used', 'unsupported_properties',
   'addon_justification', 'target_availability',
   'container_reconstruction', 'content_dynamism', 'user_tasks',
   'evidence', 'confidence', 'confidence_inputs', 'evidence_needed',
   'pack_version', 'reason', 'traceability'].forEach(function (f) {
    assert.ok(f in d, 'decision carries ' + f);
  });
  assert.deepEqual(d.checks.map(function (c) { return c.name; }),
    ['native-control', 'control-combination',
     'container-reconstruction', 'third-party-dependency',
     'custom-css-gap', 'final-decision']);
  assert.equal(d.pack_version, pack.identity.pack_version);
  assert.equal(mapped.mapping_ref, d.id);
  /* Raw capture stays separate: mapping did not annotate the
   * captured component object. */
  assert.equal(mapped.comp.decision, undefined);
  assert.equal(mapped.comp.mapping_ref, undefined);
});

/* ---------------- E2: claim traceability ---------------- */

test('E2 untraceable capability claim downgraded; real claims traced', function () {
  var fabricated = {
    id: 'dec-fab', confidence: 'High',
    confidence_inputs: { traceability: 'traced' },
    evidence_needed: [],
    capability_claims: [
      { claim: 'Heading has a magic sparkle control.',
        reference: { kind: 'control', widget: 'heading',
          control_id: 'magic_sparkle' }, evidence: 'Source' },
      { claim: 'No reference at all.', reference: null,
        evidence: 'Source' }
    ]
  };
  var check = mapper.validateCapabilityClaims(
    fabricated.capability_claims, pack);
  assert.equal(check.ok, false);
  assert.equal(check.errors.length, 2);
  var sanitized = mapper.sanitizeDecision(fabricated, pack);
  assert.equal(sanitized.confidence, 'Low');
  assert.equal(sanitized.traceability.status,
    'untraceable-claim-downgraded');
  sanitized.capability_claims.forEach(function (c) {
    assert.equal(c.evidence, 'Not Detected');
  });
  /* Every real decision from the A2 fixtures carries references
   * that resolve against the pack. */
  var blueprints = harness.fabricatedBlueprints();
  Object.keys(blueprints).forEach(function (name) {
    var plan = mapper.map(clone(blueprints[name]), pack, kb);
    assert.ok(plan.decisions.length > 0, name);
    plan.decisions.forEach(function (d) {
      assert.equal(d.traceability.status, 'traced',
        name + ' ' + d.id + ': ' + d.traceability.errors.join('; '));
      assert.ok(d.capability_claims.length > 0, d.id);
      assert.equal(mapper.validateCapabilityClaims(
        d.capability_claims, pack).ok, true, d.id);
    });
  });
});

/* ---------------- E3: coverage index ---------------- */

test('E3 coverage index deterministic, hand-checked, honest', function () {
  var a = mapper.buildCoverageIndex(pack);
  var b = mapper.buildCoverageIndex(pack);
  assert.deepEqual(a, b, 'regeneration is deterministic');
  assert.deepEqual(a.families,
    ['width-height', 'padding-margin', 'gap', 'alignment',
     'typography', 'color', 'background', 'border-radius', 'shadow',
     'position', 'responsive-visibility', 'hover-focus',
     'motion-transition']);
  assert.equal(a.pack_version, pack.identity.pack_version);
  assert.equal(Object.keys(a.widgets).length, 130);
  function fam(widget, family) { return a.widgets[widget][family]; }
  /* Hand-checked against the pack control lists. */
  assert.equal(fam('heading', 'typography').status, 'covered');
  assert.ok(fam('heading', 'typography').controls
    .indexOf('typography_font_size') !== -1);
  assert.equal(fam('heading', 'color').status, 'covered');
  assert.equal(fam('heading', 'background').status, 'not-detected',
    'heading metadata shows no background control: Not Detected, ' +
    'not an invented capability');
  assert.equal(fam('button', 'background').status, 'covered');
  assert.equal(fam('button', 'hover-focus').status, 'covered');
  assert.equal(fam('button', 'padding-margin').status, 'covered');
  assert.equal(fam('image', 'width-height').status, 'covered');
  assert.equal(fam('image', 'border-radius').status, 'covered');
  assert.equal(fam('form', 'color').status, 'covered');
  assert.equal(fam('form', 'background').status, 'covered');
  assert.equal(a.container.gap.status, 'covered');
  assert.equal(a.container.alignment.status, 'covered');
  assert.equal(a.container.background.status, 'covered');
  assert.equal(a.advanced_shared['padding-margin'].status, 'covered');
  assert.equal(a.advanced_shared['responsive-visibility'].status,
    'covered');
  assert.ok(a.advanced_shared['responsive-visibility'].controls
    .indexOf('hide_mobile') !== -1);
  assert.equal(a.advanced_shared['motion-transition'].status,
    'covered');
  /* Every covered id really exists in its record; responsive ids
   * are a subset. */
  Object.keys(a.widgets).forEach(function (name) {
    var ids = {};
    pack.widgets[name].controls.forEach(function (c) { ids[c.i] = 1; });
    a.families.forEach(function (family) {
      var entry = a.widgets[name][family];
      assert.ok(/control-id-patterns/.test(entry.derivation));
      entry.controls.forEach(function (id) {
        assert.ok(ids[id], name + ' ' + family + ' ' + id);
      });
      entry.responsive_controls.forEach(function (id) {
        assert.ok(entry.controls.indexOf(id) !== -1);
      });
      if (entry.status === 'not-detected') {
        assert.deepEqual(entry.controls, []);
      }
    });
  });
});

/* ---------------- E4: pattern catalogue ---------------- */

test('E4 pattern catalogue valid, editable, no HTML, Loop rule stated', function () {
  var names = mapper.PATTERN_CATALOGUE.map(function (p) {
    return p.name;
  });
  ['card-grid', 'hero-overlay', 'pill-badge', 'pricing-composition',
   'icon-text-rows', 'image-caption', 'button-group',
   'footer-columns', 'nested-menu-approximation',
   'generic-content-stack'].forEach(function (name) {
    assert.ok(names.indexOf(name) !== -1, 'catalogue has ' + name);
  });
  mapper.PATTERN_CATALOGUE.forEach(function (p) {
    assert.ok(p.structure && p.editable_content, p.name);
    assert.ok(Array.isArray(p.limits) && p.limits.length, p.name);
    assert.ok(p.evidence_source, p.name);
    assert.ok(['static', 'dynamic-query', 'either']
      .indexOf(p.content_dynamism) !== -1, p.name);
    assert.ok(p.widgets.indexOf('html') === -1, p.name);
    assert.ok(p.widgets.indexOf('loop-grid') === -1 &&
      p.widgets.indexOf('loop-carousel') === -1,
      p.name + ' static pattern never names Loop');
    p.widgets.forEach(function (w) {
      assert.ok(pack.widgets[w] && !pack.widgets[w].blacklisted,
        p.name + ' widget ' + w + ' in whitelist');
    });
    assert.ok(!/content:\s*["']/.test(p.structure),
      p.name + ' does not lock content into CSS');
  });
  /* D5 pattern profiles still present beside the catalogue. */
  ['card-group', 'faq', 'nav'].forEach(function (name) {
    assert.ok(pack.pattern_profiles[name], 'D5 profile ' + name);
  });
});

/* ---------------- E5: confidence rules ---------------- */

test('E5 confidence derived per rule table with consequences', function () {
  var base = { profile_coverage: 'full', traceability: 'traced',
    target_availability: 'unverified', classification: 'Medium',
    conflict: false };
  var medium = mapper.deriveConfidence(base);
  assert.equal(medium.level, 'Medium',
    'target-unverified caps at Medium, never forces Low');
  var high = mapper.deriveConfidence(Object.assign({}, base,
    { target_availability: 'declared' }));
  assert.equal(high.level, 'High');
  ['partial', 'absence'].forEach(function (coverage) {
    var low = mapper.deriveConfidence(Object.assign({}, base,
      { profile_coverage: coverage }));
    assert.equal(low.level, 'Low', coverage);
    assert.ok(/generic Container/.test(low.consequence), coverage);
  });
  assert.equal(mapper.deriveConfidence(Object.assign({}, base,
    { traceability: 'untraceable-claim' })).level, 'Low');
  assert.equal(mapper.deriveConfidence(Object.assign({}, base,
    { classification: 'Low' })).level, 'Low');
  assert.equal(mapper.deriveConfidence(Object.assign({}, base,
    { conflict: true })).level, 'Low');
  assert.equal(mapper.deriveConfidence({
    profile_coverage: 'none', classification: 'Not Detected'
  }).level, 'Not Detected');
  /* A real no-target decision records its inputs. */
  var d = mapOne(comp({ type: 'heading', tag: 'h2' })).decision;
  assert.equal(d.confidence, 'Medium');
  assert.equal(d.confidence_inputs.profile_coverage, 'full');
  assert.equal(d.confidence_inputs.target_availability, 'unverified');
});

/* ---------------- F1: six-step process ---------------- */

test('F1 six-step records for hero, card, form and nav', function () {
  var blueprints = harness.fabricatedBlueprints();
  ['hero', 'card-grid', 'form', 'nav'].forEach(function (name) {
    var plan = mapper.map(clone(blueprints[name]), pack, kb);
    assert.ok(plan.decisions.length >= 2, name);
    plan.decisions.forEach(function (d) {
      assert.equal(d.checks.length, 6, name + ' ' + d.id);
      d.checks.forEach(function (check, i) {
        assert.equal(check.step, i + 1);
        assert.ok(['pass', 'fail', 'not-applicable', 'gap']
          .indexOf(check.outcome) !== -1, check.name);
        assert.ok(check.detail && check.detail.length > 10,
          check.name + ' explains itself, never silently skipped');
      });
      assert.equal(d.checks[5].outcome, 'pass');
    });
    /* Existing native lines and gap records keep working. */
    var elements = plan.sections.concat(plan.header ? [plan.header] : [])
      .reduce(function (acc, s) { return acc.concat(s.elements); }, []);
    assert.ok(elements.some(function (el) {
      return el.native.content.length > 0;
    }), name + ' native lines present');
    elements.forEach(function (el) {
      assert.ok(Array.isArray(el.gaps), name + ' gaps array');
    });
  });
});

/* ---------------- F2: candidate generation / 8.6 rows ---------------- */

test('F2 every 8.6 row and specialized widget is a testable decision', function () {
  var rows = [
    ['section wrapper', comp({ type: 'section', tag: 'section',
      text: '', children: [child('heading', 'h2', 'Title')] }),
      'container', null],
    ['hero overlay', comp({ type: 'hero', tag: 'section', text: '',
      styles: { 'background-image': 'url(hero.jpg)',
        padding: '80px 24px' },
      children: [child('heading', 'h1', 'Hero'),
        child('button', 'a', 'Go')] }), 'container', 'hero-overlay'],
    ['heading', comp({ type: 'heading', tag: 'h2', text: 'Head' }),
      'heading', null],
    ['paragraph', comp({ type: 'text', tag: 'p', text: 'Body.' }),
      'text-editor', null],
    ['cta button', comp({ type: 'button', tag: 'a', text: 'Buy',
      href: 'https://example.invalid' }), 'button', null],
    ['responsive image', comp({ type: 'image', tag: 'img', text: '',
      src: 'https://example.invalid/a.jpg', alt: 'A' }),
      'image', null],
    ['pill badge', comp({ type: 'badge', tag: 'span', text: 'New',
      children: [] }), 'container', 'pill-badge'],
    ['contact form', comp({ type: 'form', tag: 'form', text: '',
      form: { fields: [{ type: 'text', name: 'n', label: 'Name' }],
        submit_text: 'Send' } }), 'form', null],
    ['faq accordion', comp({ type: 'faq', tag: 'div', text: '',
      interaction: { kind: 'accordion', evidence: 'Inferred' },
      children: [child('generic', 'div', 'Q1?'),
        child('generic', 'div', 'Q2?')] }), 'accordion', null],
    ['toggle multi-open', comp({ type: 'toggle', tag: 'div',
      text: '', interaction: { kind: 'accordion',
        multiple_open: true, evidence: 'Inferred' },
      children: [child('generic', 'div', 'Q1?'),
        child('generic', 'div', 'Q2?')] }), 'toggle', null],
    ['tabs', comp({ type: 'tabs', tag: 'div', text: '',
      interaction: { kind: 'tabs', evidence: 'Inferred' },
      children: [child('generic', 'div', 'One'),
        child('generic', 'div', 'Two')] }), 'tabs', null],
    ['navigation', comp({ type: 'nav', tag: 'nav',
      text: 'Home About', children: [] }), 'nav-menu', null],
    ['slider', comp({ type: 'slider', tag: 'div', text: '',
      interaction: { kind: 'carousel', evidence: 'Inferred' },
      children: [child('generic', 'div', '', { children: [
          child('heading', 'h3', 'Slide 1')] }),
        child('generic', 'div', '', { children: [
          child('heading', 'h3', 'Slide 2')] })] }), 'slides', null],
    ['image carousel', comp({ type: 'generic', tag: 'div', text: '',
      interaction: { kind: 'carousel', evidence: 'Inferred' },
      children: [child('image', 'img', '', { src: 'a.jpg' }),
        child('image', 'img', '', { src: 'b.jpg' })] }),
      'image-carousel', null],
    ['pricing table', comp({ type: 'pricing-table', tag: 'div',
      text: 'Pro $29/month', children: [
        child('heading', 'h3', 'Pro'),
        child('list', 'ul', 'Feature A'),
        child('button', 'a', 'Choose')] }), 'price-table', null],
    ['footer', comp({ type: 'footer', tag: 'footer', text: '',
      children: [child('generic', 'div', 'Col 1'),
        child('generic', 'div', 'Col 2')] }),
      'container', 'footer-columns'],
    ['icon box', comp({ type: 'generic', tag: 'div', text: '',
      children: [child('icon', 'svg', ''),
        child('heading', 'h3', 'Fast'),
        child('text', 'p', 'Very fast.')] }), 'icon-box', null],
    ['image box', comp({ type: 'generic', tag: 'div', text: '',
      children: [child('image', 'img', '', { src: 'a.jpg' }),
        child('heading', 'h3', 'Title'),
        child('text', 'p', 'Body.')] }), 'image-box', null],
    ['counter', comp({ type: 'counter', tag: 'div', text: '',
      children: [child('heading', 'h3', '250+'),
        child('text', 'p', 'Projects done')] }), 'counter', null],
    ['gallery', comp({ type: 'generic', tag: 'div', text: '',
      children: [child('image', 'img', '', { src: 'a.jpg' }),
        child('image', 'img', '', { src: 'b.jpg' }),
        child('image', 'img', '', { src: 'c.jpg' })] }),
      'image-gallery', null],
    ['testimonial', comp({ type: 'testimonial', tag: 'blockquote',
      text: 'Great work.', children: [
        child('image', 'img', '', { src: 'face.jpg' }),
        child('text', 'p', 'Jane, CEO')] }), 'testimonial', null],
    ['call to action', comp({ type: 'call-to-action', tag: 'section',
      text: '', styles: { 'background-image': 'url(bg.jpg)' },
      children: [child('heading', 'h2', 'Ready?'),
        child('button', 'a', 'Start')] }), 'call-to-action', null],
    ['price list', comp({ type: 'generic', tag: 'div', text: '',
      children: [child('generic', 'div', 'Coffee $4'),
        child('generic', 'div', 'Tea $3')] }), 'price-list', null],
    ['social icons', comp({ type: 'generic', tag: 'div', text: '',
      children: [
        child('link', 'a', 'Facebook',
          { href: 'https://facebook.com/example' }),
        child('link', 'a', 'Instagram',
          { href: 'https://instagram.com/example' })] }),
      'social-icons', null],
    ['search form', comp({ type: 'search-form', tag: 'form',
      text: '', form: { fields: [{ type: 'search', name: 's',
        label: 'Search', placeholder: 'Search' }],
        submit_text: 'Search' } }), 'search-form', null]
  ];
  rows.forEach(function (row) {
    var mapped = mapOne(row[1]);
    assert.equal(mapped.widgetKey, row[2],
      row[0] + ' -> ' + mapped.widgetKey + ' (decision: ' +
      JSON.stringify(mapped.decision.chosen) + ')');
    if (row[3]) {
      assert.equal(mapped.decision.chosen.pattern, row[3], row[0]);
    }
    var w = mapped.decision.chosen.widget;
    if (w) {
      assert.ok(pack.widgets[w] && !pack.widgets[w].blacklisted,
        row[0] + ' chosen widget in whitelist');
      assert.notEqual(w, 'html');
      assert.ok(['common', 'common-base', 'common-optimized']
        .indexOf(w) === -1, row[0] + ' never a shared stack');
    }
  });
  /* Breadcrumbs and product listing: honest absence fallback. */
  ['breadcrumbs', 'product-listing'].forEach(function (type) {
    var mapped = mapOne(comp({ type: type, tag: 'div', text: '',
      children: [] }));
    assert.equal(mapped.widgetKey, 'container', type);
    assert.ok(mapped.decision.absence_record, type);
    assert.equal(mapped.decision.confidence, 'Low', type);
    assert.ok(/Not Detected/.test(mapped.notes.join(' ')), type);
  });
  /* Card grid row. */
  var grid = mapOne(clone(harness.fabricatedBlueprints()['card-grid']
    .pages[0].sections[0].root));
  assert.equal(grid.widgetKey, 'card-group');
  assert.equal(grid.decision.chosen.pattern, 'card-grid');
});

/* ---------------- F3: low-confidence generic fallback ---------------- */

test('F3 ambiguous components decide generic; strong decide specialized', function () {
  var soup = mapOne(comp({ type: 'generic', tag: 'div', text: '',
    confidence_level: 'Low',
    interaction: { kind: 'unknown-interactive',
      evidence: 'Not Detected' },
    children: [child('generic', 'div', '???'),
      child('generic', 'span', '???')] }));
  assert.equal(soup.widgetKey, 'container');
  assert.equal(soup.decision.chosen.pattern, 'generic-content-stack');
  assert.ok(soup.decision.evidence_needed.length > 0,
    'records what evidence would raise confidence');
  /* One weak signal (type only, no interaction, no panels): the
   * specialized widget is rejected, not guessed. */
  var weakTabs = mapOne(comp({ type: 'tabs', tag: 'div', text: '',
    children: [] }));
  assert.equal(weakTabs.widgetKey, 'container');
  assert.ok(weakTabs.decision.rejected_alternatives.some(function (r) {
    return r.candidate === 'tabs' &&
      /insufficient captured evidence/.test(r.reason);
  }));
  /* High-confidence equivalent still decides specialized. */
  var strongTabs = mapOne(comp({ type: 'tabs', tag: 'div', text: '',
    confidence_level: 'High',
    interaction: { kind: 'tabs', evidence: 'Measured' },
    children: [child('generic', 'div', 'One'),
      child('generic', 'div', 'Two')] }));
  assert.equal(strongTabs.widgetKey, 'tabs');
});

/* ---------------- F4: container reconstruction ---------------- */

test('F4 wrapper keep/drop names owning property evidence', function () {
  var drop = mapOne(comp({ type: 'generic', tag: 'div', text: '',
    styles: {}, children: [child('heading', 'h2', 'Inner')] }));
  assert.equal(drop.decision.container_reconstruction.action,
    'drop-wrapper');
  assert.deepEqual(
    drop.decision.container_reconstruction.owning_properties, []);
  var keepBg = mapOne(comp({ type: 'generic', tag: 'div', text: '',
    styles: { 'background-color': 'rgb(15, 23, 42)',
      padding: '40px' },
    children: [child('heading', 'h2', 'Inner')] }));
  assert.equal(keepBg.decision.container_reconstruction.action,
    'keep-container');
  assert.ok(keepBg.decision.container_reconstruction
    .owning_properties.some(function (p) {
      return /background-color/.test(p);
    }));
  var keepLayout = mapOne(comp({ type: 'section', tag: 'section',
    text: '', styles: { display: 'flex', gap: '24px' },
    children: [child('heading', 'h2', 'A'),
      child('text', 'p', 'B')] }));
  assert.equal(keepLayout.decision.container_reconstruction.action,
    'keep-container');
  assert.ok(keepLayout.decision.container_reconstruction
    .owning_properties.some(function (p) { return /gap/.test(p); }));
  var overflow = mapper.containerReconstruction(comp({
    type: 'generic', tag: 'div', text: '',
    styles: { overflow: 'hidden', position: 'relative' },
    children: [child('image', 'img', '', { src: 'a.jpg' })] }));
  assert.equal(overflow.action, 'keep-container');
  assert.ok(overflow.owning_properties.some(function (p) {
    return /overflow/.test(p);
  }));
});

/* ---------------- F5: static versus dynamic ---------------- */

test('F5 static never Loop; dynamic Loop with evidence; ambiguous neither', function () {
  var grid = mapOne(clone(harness.fabricatedBlueprints()['card-grid']
    .pages[0].sections[0].root));
  assert.equal(grid.decision.content_dynamism.kind, 'static');
  assert.ok(grid.decision.rejected_alternatives.some(function (r) {
    return r.candidate === 'loop-grid' && /static/.test(r.reason);
  }), 'Loop rejected for static grid with reason');
  var dynamic = mapOne(comp({ type: 'cms-listing', tag: 'section',
    text: '', dynamic_content: true,
    content_source: { kind: 'dynamic-query-posts' },
    children: [child('generic', 'article', 'Post 1'),
      child('generic', 'article', 'Post 2')] }));
  assert.equal(dynamic.widgetKey, 'loop-grid');
  assert.equal(dynamic.decision.content_dynamism.kind,
    'dynamic-query');
  assert.ok(dynamic.decision.user_tasks.some(function (t) {
    return /Loop Builder template/.test(t);
  }));
  var ambiguous = mapOne(comp({ type: 'cms-listing', tag: 'section',
    text: '', children: [child('generic', 'article', 'Item 1'),
      child('generic', 'article', 'Item 2')] }));
  assert.equal(ambiguous.widgetKey, 'container',
    'ambiguous listing decides neither Loop nor absence silently');
  assert.equal(ambiguous.decision.content_dynamism.kind, 'ambiguous');
  assert.ok(ambiguous.decision.rejected_alternatives.some(function (r) {
    return r.candidate === 'loop-grid';
  }));
  var product = mapOne(comp({ type: 'product-listing', tag: 'section',
    text: '', dynamic_content: true,
    children: [child('generic', 'article', 'Product 1')] }));
  assert.equal(product.widgetKey, 'container');
  assert.ok(product.decision.absence_record,
    'product listing routes through C10 absence record');
});

/* ---------------- F6: form / nav / mega-menu ---------------- */

test('F6 form, nav and mega-menu decision rules', function () {
  var formComp = function () {
    return comp({ type: 'form', tag: 'form', text: '',
      form: { fields: [{ type: 'email', name: 'e', label: 'Email' }],
        submit_text: 'Send' } });
  };
  var unknown = mapOne(formComp());
  assert.equal(unknown.widgetKey, 'form');
  assert.equal(unknown.decision.target_availability.status,
    'unverified-for-target');
  assert.ok(unknown.decision.user_tasks.some(function (t) {
    return /backend/i.test(t);
  }), 'backend stays a separate user task');
  var present = mapOne(formComp(), { target: harness
    .fabricatedTargetEnvironment({ elementor_pro: 'present',
      custom_css: 'available', source: 'user-declared' }) });
  assert.equal(present.widgetKey, 'form');
  assert.equal(present.decision.target_availability.status,
    'declared');
  assert.equal(present.decision.confidence, 'High');
  var absent = mapOne(formComp(), { target: harness
    .fabricatedTargetEnvironment({ elementor_pro: 'absent',
      custom_css: 'unavailable', source: 'user-declared' }) });
  assert.equal(absent.kind, 'addon-discussion');
  assert.equal(absent.decision.chosen.kind, 'addon-discussion');
  assert.ok(absent.decision.addon_justification);
  assert.ok(/form plugin category/.test(
    absent.decision.addon_justification.fallback));
  assert.ok(absent.decision.user_tasks.some(function (t) {
    return /backend/i.test(t);
  }));
  /* Conditional logic evidence earns the addon discussion. */
  var conditional = mapOne(comp({ type: 'form', tag: 'form', text: '',
    form: { fields: [{ type: 'select', name: 'kind', label: 'Kind',
        conditional: true }], submit_text: 'Send',
      conditional_logic: true } }));
  assert.ok(conditional.decision.addon_justification);
  assert.ok(/conditional/.test(
    conditional.decision.addon_justification.feature_needed));
  /* Navigation: real WordPress menu task recorded. */
  var nav = mapOne(comp({ type: 'nav', tag: 'nav',
    text: 'Home About', children: [] }));
  assert.equal(nav.widgetKey, 'nav-menu');
  assert.ok(nav.decision.user_tasks.some(function (t) {
    return /Appearance, Menus/.test(t);
  }));
  /* Mega menu unverified: documented approximation, evidence cited. */
  var mega = mapOne(comp({ type: 'mega-menu', tag: 'nav', text: '',
    interaction: { kind: 'mega-menu-open', evidence: 'Measured' },
    children: [child('generic', 'div', 'Column 1'),
      child('generic', 'div', 'Column 2')] }));
  assert.equal(mega.widgetKey, 'nav-menu');
  assert.equal(mega.decision.chosen.pattern,
    'nested-menu-approximation');
  assert.ok(mega.decision.addon_justification);
  assert.ok(mega.decision.source_evidence.some(function (s) {
    return /mega-menu evidence/.test(s.detail);
  }), 'open-state evidence cited');
  assert.ok(mega.notes.some(function (n) {
    return /nested menu approximation/.test(n);
  }));
  /* Mega menu verified available: native widget chosen. */
  var megaVerified = mapOne(comp({ type: 'mega-menu', tag: 'nav',
    text: '', interaction: { kind: 'mega-menu-open',
      evidence: 'Measured' },
    children: [child('generic', 'div', 'Column 1'),
      child('generic', 'div', 'Column 2')] }),
    { target: { mega_menu: 'available', elementor_pro: 'present',
        source: 'user-declared' } });
  assert.equal(megaVerified.widgetKey, 'mega-menu');
});

/* ---------------- F7: decisions stored in Blueprint ---------------- */

function loadWorkerValidator() {
  var sandbox = { console: console, process: process,
    module: { exports: {} },
    chrome: {
      runtime: { onInstalled: { addListener: function () {} },
        onMessage: { addListener: function () {} },
        lastError: null, getURL: function (p) { return p; } },
      storage: { local: { set: function (d, cb) { if (cb) cb(); },
        get: function (k, cb) { if (cb) cb({}); return Promise.resolve({}); } } },
      action: { setBadgeText: function () {},
        setBadgeBackgroundColor: function () {},
        onClicked: { addListener: function () {} } }
    } };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'extension',
    'background', 'service-worker.js'), 'utf8'), sandbox,
    { filename: 'service-worker.js' });
  return sandbox.module.exports;
}

test('F7 mapping_decisions recorded, schema and storage validated', function () {
  var schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas',
    'blueprint.schema.json'), 'utf8'));
  var bp = clone(harness.fabricatedBlueprints().hero);
  var rawBefore = JSON.stringify(bp.pages);
  var plan = mapper.map(bp, pack, kb);
  assert.equal(bp.mapping_decisions.status, 'recorded');
  assert.equal(bp.mapping_decisions.pack_version,
    pack.identity.pack_version);
  assert.equal(bp.mapping_decisions.target_status,
    'unverified-for-target');
  assert.equal(bp.mapping_decisions.decision_count,
    plan.decisions.length);
  assert.equal(JSON.stringify(bp.pages), rawBefore,
    'raw capture fields never rewritten by mapping');
  assert.deepEqual(validate(schema.properties.mapping_decisions,
    bp.mapping_decisions, schema), []);
  /* Placeholder shape still validates. */
  assert.deepEqual(validate(schema.properties.mapping_decisions, {
    status: 'not-yet-produced', kind: 'derived',
    evidence: 'Not Detected', value: null,
    reason: 'Derived in Phase 3.'
  }, schema), []);
  /* Malformed decision rejected by schema. */
  var malformed = clone(bp.mapping_decisions);
  delete malformed.decisions[0].pack_version;
  malformed.decisions[0].checks = malformed.decisions[0].checks
    .slice(0, 5);
  assert.ok(validate(schema.properties.mapping_decisions,
    malformed, schema).length > 0);
  /* Service-worker storage validation: recorded shape accepted on a
   * storable Blueprint, malformed rejected, prior capture kept by
   * the existing store path (validation gate). */
  var worker = loadWorkerValidator();
  var storable = {
    schema_version: '1.0', capture_id: 'pf-f7-test',
    source: { url: 'https://example.invalid/' },
    viewports: [], design_tokens: {}, assets: [],
    header: null, footer: null,
    pages: [{ sections: [] }], limitations: [],
    mapping_decisions: clone(bp.mapping_decisions)
  };
  var okVerdict = worker.validateBlueprint(storable);
  assert.equal(okVerdict.ok, true, okVerdict.errors.join('; '));
  assert.equal(okVerdict.errors.length, 0);
  var bad = clone(storable);
  bad.mapping_decisions.decisions[0].chosen.widget = 'html';
  var verdict = worker.validateBlueprint(bad);
  assert.equal(verdict.ok, false);
  assert.ok(verdict.errors.some(function (e) {
    return /malformed decision/.test(e);
  }), verdict.errors.join('; '));
  var placeholder = clone(storable);
  placeholder.mapping_decisions = {
    status: 'not-yet-produced', kind: 'derived',
    evidence: 'Not Detected', value: null, reason: 'Phase 3.'
  };
  assert.equal(worker.validateBlueprint(placeholder).ok, true);
});

/* ---------------- F8: reasons derived from evidence ---------------- */

test('F8 reasons cite differing evidence, never invented evidence', function () {
  var a = mapOne(comp({ type: 'heading', tag: 'h1',
    text: 'Alpha headline' }));
  var b = mapOne(comp({ type: 'heading', tag: 'h3',
    text: 'Beta subheading' }));
  assert.notEqual(a.reason, b.reason);
  assert.ok(a.reason.indexOf('Alpha headline') !== -1);
  assert.ok(b.reason.indexOf('Beta subheading') !== -1);
  assert.ok(a.reason.indexOf('Beta') === -1,
    'no evidence claimed that the capture does not contain');
  assert.ok(/Decision confidence/.test(a.reason));
  assert.ok(/profile records/.test(a.reason),
    'capability reference in reason');
  /* Rejected alternative cited where one exists. */
  var grid = mapOne(clone(harness.fabricatedBlueprints()['card-grid']
    .pages[0].sections[0].root));
  assert.ok(/Rejected alternative: loop-grid/.test(grid.reason));
  /* No em/en dashes in generated reasons. */
  [a, b, grid].forEach(function (m) {
    assert.ok(!/[—–]/.test(m.reason), m.reason);
  });
});

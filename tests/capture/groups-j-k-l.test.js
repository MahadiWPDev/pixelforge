'use strict';
/* Phase 1 Groups J (section/component schema completion), K
 * (pseudo-element deepening) and L (design tokens, backgrounds,
 * fonts). LV only: fabricated pages via the DOM stub and fake CDP
 * payloads; nothing here is Chrome-verified. Real computed pseudo
 * styles, stylesheet access and layout stay pending Group T. */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var stub = require('./dom-stub');
var h = stub.h;
var buildFabricatedPage = require('./fabricated-page').buildFabricatedPage;
var loadCapture = require('./load-capture').loadCapture;
var validate = require('./schema-validator').validate;

var ROOT = path.join(__dirname, '..', '..');
var schema = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'schemas', 'blueprint.schema.json'), 'utf8'));

function pageWith(bodyChildren, opts) {
  opts = opts || {};
  var doc = stub.makeDocument(bodyChildren, {
    title: opts.title || 'J/K/L Fixture',
    scrollHeight: opts.scrollHeight || 1600,
    styleSheets: opts.styleSheets,
    fonts: opts.fonts
  });
  var win = stub.makeWindow(doc, {
    url: opts.url || 'http://localhost:8931/jkl.html',
    innerWidth: opts.innerWidth || 1280,
    innerHeight: 800
  });
  return { document: doc, window: win };
}
async function capturePage(bodyChildren, opts) {
  return loadCapture(pageWith(bodyChildren, opts)).capture.run('capture');
}
function allSections(bp) {
  var out = [];
  if (bp.header) out.push(bp.header);
  bp.pages[0].sections.forEach(function (s) { out.push(s); });
  if (bp.footer) out.push(bp.footer);
  return out;
}
function allComponents(bp) {
  var out = [];
  allSections(bp).forEach(function (section) {
    (function walk(comp) {
      out.push(comp);
      comp.children.forEach(walk);
    })(section.root);
  });
  return out;
}
function byClass(bp, cls) {
  return allComponents(bp).filter(function (c) {
    return c.class_names.indexOf(cls) !== -1;
  })[0];
}
function sides(prefix, top, right, bottom, left) {
  var out = {};
  out[prefix + '-top'] = top + 'px';
  out[prefix + '-right'] = right + 'px';
  out[prefix + '-bottom'] = bottom + 'px';
  out[prefix + '-left'] = left + 'px';
  return out;
}
function corners(tl, tr, br, bl) {
  return {
    'border-top-left-radius': tl, 'border-top-right-radius': tr,
    'border-bottom-right-radius': br, 'border-bottom-left-radius': bl,
    'border-radius': tl
  };
}

/* ---------------- J1: section record to 5.5 ---------------- */

test('J1 every section carries the full 5.5 record or explicit Not Detected slots', async function () {
  var bp = await loadCapture(buildFabricatedPage()).capture.run('capture');
  assert.deepEqual(validate(schema, bp), []);
  var fields = ['id', 'suggested_name', 'name_basis', 'boundary',
    'screenshot_ref', 'dom_root', 'bbox', 'width', 'height', 'margin',
    'padding', 'gap', 'layout_direction', 'alignment', 'content_width',
    'background', 'background_analysis', 'border', 'shadow',
    'position_overflow', 'child_ids', 'responsive_variations',
    'interactions_animations', 'mapping_recommendation', 'evidence',
    'confidence', 'confidence_level'];
  allSections(bp).forEach(function (section) {
    fields.forEach(function (field) {
      assert.ok(field in section, section.id + ' missing ' + field);
    });
    assert.equal(section.screenshot_ref, null);
    assert.equal(section.evidence.screenshot_ref.label, 'Not Detected');
    assert.equal(section.responsive_variations, null);
    assert.equal(section.evidence.responsive_variations, 'Not Detected');
    /* Group O fills the slot where inventory items exist (the
     * sticky header); sections without items keep the honest null. */
    if (section.interactions_animations === null) {
      assert.equal(section.evidence.interactions_animations, 'Not Detected');
    } else {
      assert.ok(section.interactions_animations.item_ids.length >= 1);
      assert.equal(section.evidence.interactions_animations, 'Inferred');
    }
    assert.equal(section.dom_root.component_id, section.root.id);
    assert.equal(section.dom_root.selector_evidence,
      section.root.selector_evidence);
    assert.deepEqual(section.child_ids, section.root.child_ids);
    assert.equal(section.width, section.bbox.width);
    assert.equal(section.height, section.bbox.height);
    assert.ok(section.boundary.confidence > 0);
    assert.ok(section.boundary.basis.length >= 1);
  });
  var hero = bp.pages[0].sections[0];
  assert.deepEqual(hero.padding, [80, 24, 80, 24]);
  assert.equal(hero.background.type, 'solid');
  assert.equal(hero.background.color, 'rgb(241, 245, 249)');
  assert.equal(hero.content_width.width_px, 1232);
  assert.equal(hero.position_overflow.position, 'static');
  assert.equal(hero.shadow, null);
  assert.deepEqual(hero.border.radius, ['0px', '0px', '0px', '0px']);
  var cards = bp.pages[0].sections[1];
  assert.equal(cards.suggested_name, 'Services');
});

/* ---------------- J2: component detail record ---------------- */

test('J2 card, CTA, badge and form-field detail records populate 5.6 fields', async function () {
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 600 } }, [
      h('article', {
        attrs: { 'class': 'card' },
        rect: { left: 24, top: 24, width: 300, height: 200 },
        styles: Object.assign({
          'background-color': 'rgb(255, 255, 255)',
          'box-shadow': '0 2px 8px rgba(0, 0, 0, 0.1)'
        }, sides('padding', 20, 20, 20, 20), corners('12px', '12px', '4px', '4px'))
      }, [
        h('span', {
          attrs: { 'class': 'badge' }, text: 'New',
          rect: { left: 44, top: 44, width: 48, height: 22 },
          styles: Object.assign({
            display: 'inline-block',
            'background-color': 'rgb(252, 163, 17)',
            'font-size': '12px', 'font-weight': '700',
            'text-align': 'center'
          }, corners('999px', '999px', '999px', '999px'))
        }),
        h('a', {
          attrs: { 'class': 'cta', href: '/go' }, text: 'Go now',
          rect: { left: 44, top: 120, width: 160, height: 48 },
          styles: Object.assign({
            display: 'inline-block',
            'background-color': 'rgb(20, 33, 61)',
            color: 'rgb(255, 255, 255)', 'text-align': 'center'
          }, sides('padding', 14, 28, 14, 28))
        })
      ]),
      h('form', { rect: { left: 24, top: 260, width: 400, height: 120 } }, [
        h('input', {
          attrs: { type: 'email', name: 'email', placeholder: 'Email' },
          rect: { left: 24, top: 260, width: 360, height: 44 },
          styles: Object.assign(
            { 'font-size': '15px' },
            sides('padding', 10, 12, 10, 12),
            corners('8px', '8px', '8px', '8px'))
        })
      ])
    ])
  ]);
  assert.deepEqual(validate(schema, bp), []);
  var card = byClass(bp, 'card');
  assert.deepEqual(card.detail.location, [24, 24]);
  assert.equal(card.detail.sizing[0], 300);
  assert.equal(card.detail.sizing[1], 200);
  assert.deepEqual(card.detail.inner_padding, [20, 20, 20, 20]);
  assert.equal(card.detail.background_type, 'solid');
  assert.deepEqual(card.detail.radius, ['12px', '12px', '4px', '4px'],
    'asymmetric corners preserved');
  assert.equal(card.detail.shadow, 'box');
  assert.equal(card.detail.state, null);
  assert.equal(card.evidence.state, 'Not Detected');
  assert.equal(card.detail.responsive, null);
  assert.equal(card.evidence.responsive, 'Not Detected');
  var badge = byClass(bp, 'badge');
  assert.equal(badge.detail.typography[0], '12px');
  assert.equal(badge.detail.alignment[2], 'center');
  assert.deepEqual(badge.detail.radius,
    ['999px', '999px', '999px', '999px']);
  var cta = byClass(bp, 'cta');
  assert.equal(cta.type, 'button');
  assert.deepEqual(cta.detail.inner_padding, [14, 28, 14, 28]);
  assert.equal(cta.detail.typography[0], '16px');
  var field = allComponents(bp).filter(function (c) {
    return c.tag === 'input';
  })[0];
  assert.deepEqual(field.detail.inner_padding, [10, 12, 10, 12]);
  assert.equal(field.detail.typography[0], '15px');
  assert.deepEqual(field.detail.radius, ['8px', '8px', '8px', '8px']);
  /* Parent-child links stay consistent with the detail record. */
  assert.equal(badge.parent_id, card.id);
  assert.ok(card.child_ids.indexOf(badge.id) !== -1);
});

/* ---------------- J3: descriptive naming ---------------- */

test('J3 headed, landmark, aria-labelled and headless sections name honestly', async function () {
  var bp = await capturePage([
    h('header', { rect: { width: 1280, height: 60 } }, [
      h('h1', { text: 'Logo words', rect: { width: 200, height: 30 } })
    ]),
    h('section', { rect: { top: 60, width: 1280, height: 200 } }, [
      h('h2', { text: 'Pricing plans', rect: { top: 80, width: 300, height: 36 } })
    ]),
    h('section', {
      attrs: { 'aria-label': 'Customer stories' },
      rect: { top: 260, width: 1280, height: 200 }
    }, [h('p', { text: 'Quotes.', rect: { top: 280, width: 300, height: 24 } })]),
    h('div', { rect: { top: 460, width: 1280, height: 200 } }, [
      h('p', { text: 'No heading here.', rect: { top: 480, width: 300, height: 24 } })
    ]),
    h('footer', { rect: { top: 660, width: 1280, height: 80 } }, [
      h('p', { text: 'Copyright.', rect: { top: 680, width: 300, height: 24 } })
    ])
  ]);
  assert.equal(bp.header.suggested_name, 'Header');
  assert.equal(bp.header.name_basis.kind, 'landmark');
  var names = bp.pages[0].sections.map(function (s) {
    return s.suggested_name;
  });
  assert.equal(names[0], 'Pricing plans');
  assert.equal(bp.pages[0].sections[0].name_basis.kind, 'first-heading');
  assert.equal(names[1], 'Customer stories');
  assert.equal(bp.pages[0].sections[1].name_basis.kind, 'aria-label');
  assert.match(names[2], /^Section \d+ \(unnamed\)$/,
    'generic fallback is honest: ' + names[2]);
  assert.equal(bp.pages[0].sections[2].name_basis.kind, 'generic-fallback');
  assert.equal(bp.footer.suggested_name, 'Footer');
  allSections(bp).forEach(function (s) {
    assert.equal(s.evidence.suggested_name, 'Inferred');
  });
});

/* ---------------- J4: div-soup boundaries ---------------- */

test('J4 generic wrapper unwraps to heading-led blocks; semantic page unchanged', async function () {
  var bp = await capturePage([
    h('div', { attrs: { id: 'page' }, rect: { width: 1280, height: 900 } }, [
      h('div', { attrs: { 'class': 'block-a' },
        rect: { width: 1280, height: 300 } }, [
        h('h2', { text: 'Alpha', rect: { width: 300, height: 36 } }),
        h('p', { text: 'A.', rect: { top: 50, width: 300, height: 24 } })
      ]),
      h('div', { attrs: { 'class': 'block-b' },
        rect: { top: 300, width: 1280, height: 300 } }, [
        h('h2', { text: 'Beta', rect: { top: 320, width: 300, height: 36 } }),
        h('p', { text: 'B.', rect: { top: 370, width: 300, height: 24 } })
      ]),
      h('div', { attrs: { 'class': 'block-c' },
        rect: { top: 600, width: 1280, height: 300 } }, [
        h('h2', { text: 'Gamma', rect: { top: 620, width: 300, height: 36 } })
      ])
    ])
  ]);
  assert.equal(bp.pages[0].sections.length, 3,
    'wrapper div is not one giant section');
  assert.deepEqual(bp.pages[0].sections.map(function (s) {
    return s.suggested_name;
  }), ['Alpha', 'Beta', 'Gamma']);
  bp.pages[0].sections.forEach(function (s, i) {
    assert.equal(s.root_index, i);
    assert.equal(s.boundary.kind, 'heading-led');
    assert.equal(s.boundary.confidence_level, 'Low');
    assert.match(s.boundary.correction_path, /picker/);
  });

  /* Semantic fixture behaviour unchanged (A4 regression). */
  var fab = await loadCapture(buildFabricatedPage()).capture.run('capture');
  assert.deepEqual(fab.pages[0].sections.map(function (s) { return s.type; }),
    ['hero', 'card-group', 'form']);
  assert.deepEqual(fab.pages[0].sections.map(function (s) {
    return s.root_index;
  }), [1, 2, 3]);
  assert.equal(fab.header.boundary.kind, 'semantic');
  assert.ok(fab.header.boundary.score >= 0.6,
    'semantic header high-confidence under PF7-016 scoring, got ' +
    fab.header.boundary.score);
  assert.equal(fab.header.boundary.candidate, false);
});

test('J4 generic root without heading is Low confidence with picker path; repeated blocks annotated', async function () {
  var bp = await capturePage([
    h('div', { rect: { width: 1280, height: 200 } }, [
      h('p', { text: 'Plain.', rect: { width: 300, height: 24 } })
    ]),
    h('div', { attrs: { 'class': 'tile' },
      rect: { top: 200, width: 1280, height: 100 } }, [
      h('p', { text: 'One', rect: { top: 220, width: 200, height: 24 } })
    ]),
    h('div', { attrs: { 'class': 'tile' },
      rect: { top: 300, width: 1280, height: 100 } }, [
      h('p', { text: 'Two', rect: { top: 320, width: 200, height: 24 } })
    ]),
    h('div', { attrs: { 'class': 'tile' },
      rect: { top: 400, width: 1280, height: 100 } }, [
      h('p', { text: 'Three', rect: { top: 420, width: 200, height: 24 } })
    ])
  ]);
  var sections = bp.pages[0].sections;
  assert.equal(sections[0].boundary.kind, 'generic');
  assert.equal(sections[0].boundary.confidence_level, 'Low');
  assert.match(sections[0].boundary.correction_path, /Capture Section/);
  sections.slice(1).forEach(function (s) {
    assert.equal(s.boundary.kind, 'repeated-block');
    assert.ok(s.boundary.basis[0].includes('repeated'));
  });
});

/* ---------------- J5: responsive merge compatibility ---------------- */

test('J5 mergeResponsive lands diffs on the right records and verifies selector identity', async function () {
  var loaded = loadCapture(buildFabricatedPage());
  var bp = await loaded.capture.run('capture');
  var measured = await loaded.capture.run('measure');
  assert.equal(measured.length, 5);
  var records = [bp.header].concat(bp.pages[0].sections, [bp.footer]);
  measured.forEach(function (entry, i) {
    assert.equal(entry.index, records[i].root_index);
    assert.equal(entry.selector_evidence,
      records[i].dom_root.selector_evidence,
      'measure selector matches section dom_root');
  });
  var responsive = require(path.join(ROOT, 'extension', 'responsive.js'));
  function byWidthWith(heroWidth, heroSelector) {
    var byWidth = {};
    [1366, 1200, 1024, 880, 375].forEach(function (w) {
      byWidth[w] = measured.map(function (entry) {
        var copy = JSON.parse(JSON.stringify(entry));
        if (entry.index === 1) {
          copy.measure.width = heroWidth;
          if (heroSelector) copy.selector_evidence = heroSelector;
        }
        return copy;
      });
    });
    return byWidth;
  }
  responsive.mergeResponsive(bp, byWidthWith(700, null), null);
  var hero = bp.pages[0].sections[0];
  assert.equal(hero.responsive_variations.laptop.width, 700);
  assert.equal(hero.evidence.responsive_variations, 'Measured');
  assert.equal(hero.root.detail.responsive.laptop.width, 700);
  assert.equal(hero.root.evidence.responsive, 'Measured');
  assert.equal(bp.responsive_capture.identity_mismatches, 0);
  assert.ok(!bp.pages[0].sections[1].responsive_variations,
    'unchanged section gets no invented diff');

  /* Shifted roots: selector mismatch skips instead of mis-merging. */
  var bp2 = await loadCapture(buildFabricatedPage()).capture.run('capture');
  responsive.mergeResponsive(bp2,
    byWidthWith(500, 'body > main > section.other'), null);
  assert.ok(!bp2.pages[0].sections[0].responsive_variations);
  assert.ok(bp2.responsive_capture.identity_mismatches >= 1);
});

/* ---------------- K1/K2: pseudo capture + classification ---------------- */

function pseudoPage() {
  return [
    h('section', { rect: { width: 1280, height: 600 } }, [
      h('h2', {
        attrs: { 'class': 'bar-title' }, text: 'Decorated',
        rect: { left: 24, top: 24, width: 400, height: 40 },
        pseudo: {
          '::before': {
            content: '""', display: 'block', position: 'absolute',
            top: '0px', left: '0px', width: '64px', height: '4px',
            'background-color': 'rgb(252, 163, 17)',
            'border-top-left-radius': '2px',
            'border-top-right-radius': '2px',
            'border-bottom-right-radius': '2px',
            'border-bottom-left-radius': '2px',
            opacity: '0.9', 'z-index': '2',
            transform: 'translateX(4px)'
          }
        }
      }),
      h('span', {
        attrs: { 'class': 'icon-star' },
        rect: { left: 24, top: 90, width: 24, height: 24 },
        pseudo: {
          '::before': {
            content: '"\uf005"', display: 'inline-block',
            'font-family': '"Font Awesome 6 Free"',
            'font-size': '20px', 'font-weight': '900',
            color: 'rgb(252, 163, 17)'
          }
        }
      }),
      h('blockquote', {
        attrs: { 'class': 'quote' }, text: 'Wise words.',
        rect: { left: 24, top: 140, width: 500, height: 60 },
        pseudo: {
          '::after': {
            content: '" - The Author"', display: 'inline',
            'font-style': 'italic', color: 'rgb(100, 116, 139)'
          }
        }
      }),
      h('div', {
        attrs: { 'class': 'pattern-box' },
        rect: { left: 24, top: 230, width: 400, height: 160 },
        pseudo: {
          '::before': {
            content: '""', display: 'block', position: 'absolute',
            top: '0px', right: '0px', bottom: '0px', left: '0px',
            'background-image':
              'repeating-linear-gradient(45deg, rgb(20, 33, 61) 0px, rgb(20, 33, 61) 2px, transparent 2px, transparent 12px)',
            'background-repeat': 'repeat'
          }
        }
      }),
      h('p', {
        attrs: { 'class': 'plain' }, text: 'No pseudo here.',
        rect: { left: 24, top: 420, width: 300, height: 24 }
      })
    ])
  ];
}

test('K1 full pseudo style set recorded Measured; absent records no empty object', async function () {
  var bp = await capturePage(pseudoPage());
  assert.deepEqual(validate(schema, bp), []);
  var title = byClass(bp, 'bar-title');
  assert.equal(title.pseudo_status, 'present');
  assert.equal(title.evidence.pseudo, 'Measured');
  var before = title.pseudo.before;
  assert.equal(before.content, '""');
  assert.equal(before.styles.display, 'block');
  assert.equal(before.styles.position, 'absolute');
  assert.equal(before.styles.width, '64px');
  assert.equal(before.styles.height, '4px');
  assert.equal(before.styles.top, '0px');
  assert.equal(before.styles['background-color'], 'rgb(252, 163, 17)');
  assert.equal(before.styles['border-top-left-radius'], '2px');
  assert.equal(before.styles.opacity, '0.9');
  assert.equal(before.styles['z-index'], '2');
  assert.equal(before.styles.transform, 'translateX(4px)');
  assert.ok('font-family' in before.styles);
  assert.ok('border-top-width' in before.styles);
  /* Legacy keys kept for existing consumers. */
  assert.equal(before.background_color, 'rgb(252, 163, 17)');
  var plain = byClass(bp, 'plain');
  assert.equal(plain.pseudo_status, 'checked-absent');
  assert.ok(!('pseudo' in plain), 'absence is not an empty object');
  assert.equal(plain.evidence.pseudo, 'Measured',
    'checked absence is Measured, not Not Detected');
});

test('K2 decorative, icon-glyph, content-bearing and pattern pseudos classify with basis', async function () {
  var bp = await capturePage(pseudoPage());
  assert.equal(byClass(bp, 'bar-title').pseudo.before.classification,
    'decorative');
  var icon = byClass(bp, 'icon-star').pseudo.before;
  assert.equal(icon.classification, 'icon-font-glyph');
  assert.ok(icon.basis.some(function (b) { return b.includes('icon font'); }));
  var quote = byClass(bp, 'quote').pseudo.after;
  assert.equal(quote.classification, 'content-bearing');
  var pattern = byClass(bp, 'pattern-box').pseudo.before;
  assert.equal(pattern.classification, 'pattern-layer');
  assert.equal(pattern.gradient.type, 'repeating-linear');
  assert.equal(pattern.gradient.stops.length, 4);
  [icon, quote, pattern].forEach(function (entry) {
    assert.equal(entry.classification_evidence, 'Inferred');
    assert.ok(entry.basis.length >= 1);
  });
});

/* ---------------- K3: pseudo asset references ---------------- */

test('K3 pseudo background URL is an asset reference on component, pseudo and assets list', async function () {
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 400 } }, [
      h('div', {
        attrs: { 'class': 'texture' },
        rect: { left: 24, top: 24, width: 400, height: 200 },
        pseudo: {
          '::after': {
            content: '""', display: 'block', position: 'absolute',
            'background-image': 'url("/images/dots.png")',
            'background-repeat': 'repeat', 'background-size': '24px 24px'
          }
        }
      })
    ])
  ]);
  var texture = byClass(bp, 'texture');
  var asset = bp.assets.filter(function (a) {
    return a.url === '/images/dots.png';
  })[0];
  assert.ok(asset, 'asset listed');
  assert.match(asset.id, /^asset-\d+$/);
  assert.equal(asset.context, 'pseudo-after-background');
  assert.match(asset.usage, /::after background/);
  assert.equal(asset.component_id, texture.id);
  assert.ok(texture.asset_refs.indexOf(asset.id) !== -1,
    'reference on owning component');
  assert.deepEqual(texture.pseudo.after.asset_refs, [asset.id]);
  assert.equal(texture.evidence.asset_refs, 'Measured');
});

/* ---------------- K4: absence honesty ---------------- */

test('K4 checked-absent vs not-inspected vs partial are labelled differently', async function () {
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 400 } }, [
      h('p', {
        attrs: { 'class': 'absent' }, text: 'Checked.',
        rect: { width: 200, height: 24 }
      }),
      h('p', {
        attrs: { 'class': 'unreadable' }, text: 'Unreadable.',
        rect: { top: 40, width: 200, height: 24 },
        pseudoError: true
      }),
      h('p', {
        attrs: { 'class': 'half' }, text: 'Half.',
        rect: { top: 80, width: 200, height: 24 },
        pseudo: {
          '::before': {
            content: '""', display: 'block', width: '8px', height: '8px',
            'background-color': 'rgb(1, 2, 3)'
          }
        },
        pseudoError: '::after'
      })
    ])
  ]);
  var absent = byClass(bp, 'absent');
  assert.equal(absent.pseudo_status, 'checked-absent');
  assert.equal(absent.evidence.pseudo, 'Measured');
  var unreadable = byClass(bp, 'unreadable');
  assert.equal(unreadable.pseudo_status, 'not-inspected');
  assert.equal(unreadable.evidence.pseudo.label, 'Not Detected');
  assert.ok(!('pseudo' in unreadable));
  var half = byClass(bp, 'half');
  assert.equal(half.pseudo_status, 'partial');
  assert.equal(half.evidence.pseudo.label, 'Not Detected');
  assert.ok(half.pseudo.before, 'readable side still captured');
  var record = bp.confidence_summary.not_detected.filter(function (r) {
    return r.kind === 'pseudo-element-styles';
  })[0];
  assert.ok(record && record.count >= 2,
    'aggregate Not Detected record counts read failures');
});

/* ---------------- L1: spacing and width tokens ---------------- */

function spacingPage(paddings) {
  return [h('section', {
    rect: { width: 1280, height: 900 },
    styles: sides('padding', 64, 24, 64, 24)
  }, paddings.map(function (pad, i) {
    return h('div', {
      attrs: { 'class': 'box-' + i },
      rect: { left: 24, top: 80 + i * 120, width: 300, height: 100 },
      styles: Object.assign(
        sides('padding', pad, pad, pad, pad),
        { 'max-width': '1200px' })
    }, [h('p', {
      text: 'Box ' + i,
      rect: { left: 24 + pad, top: 80 + i * 120 + pad, width: 200, height: 24 }
    })]);
  }))];
}

test('L1 real spacing rhythm yields a scale with counts and sample locations', async function () {
  var bp = await capturePage(spacingPage([16, 16, 16, 24]));
  var tokens = bp.design_tokens;
  var sixteen = tokens.spacing.filter(function (t) {
    return t.value_px === 16;
  })[0];
  assert.ok(sixteen, '16px is a recurring spacing token');
  assert.ok(sixteen.count >= 12);
  assert.ok(sixteen.occurrences.length >= 1);
  assert.ok(sixteen.occurrences[0].component_id);
  assert.ok(sixteen.occurrences[0].section_id);
  assert.ok(sixteen.usages.padding >= 12);
  var width = tokens.widths.filter(function (t) {
    return t.kind === 'max-width' && t.value_px === 1200;
  })[0];
  assert.ok(width && width.count === 4);
  assert.ok(tokens.section_paddings.length >= 1);
  assert.deepEqual(tokens.section_paddings[0].value, [64, 24, 64, 24]);
});

test('L1 irregular spacing yields exceptions, not a forced scale', async function () {
  var bp = await capturePage(spacingPage([7, 13, 29]));
  var values = bp.design_tokens.spacing.map(function (t) {
    return t.value_px;
  });
  [7, 13, 29].forEach(function (v) {
    /* Each value occurs 4 times (four sides of one box) so it can be
     * a token only with its real count; the point is no tidy
     * 4/8/16 scale is invented. */
    var token = bp.design_tokens.spacing.concat(
      bp.design_tokens.spacing_exceptions).filter(function (t) {
        return t.value_px === v;
      })[0];
    assert.ok(token, v + 'px reported with its real count');
    assert.equal(token.count, 4);
  });
  assert.ok(values.indexOf(8) === -1 && values.indexOf(4) === -1,
    'no invented tidy scale values');
  var bp2 = await capturePage([
    h('section', { rect: { width: 1280, height: 300 } }, [
      h('div', {
        rect: { width: 300, height: 100 },
        styles: sides('padding', 11, 0, 0, 0)
      }, [h('p', { text: 'One-off.', rect: { width: 200, height: 24 } })])
    ])
  ]);
  var exception = bp2.design_tokens.spacing_exceptions.filter(
    function (t) { return t.value_px === 11; })[0];
  assert.ok(exception && exception.count === 1,
    'one-off value is an exception');
  assert.ok(!bp2.design_tokens.spacing.some(function (t) {
    return t.value_px === 11;
  }));
});

/* ---------------- L2: button and icon tokens ---------------- */

test('L2 button tokens match computed values; icon family evidence or Not Detected', async function () {
  function cta(text, top) {
    return h('a', {
      attrs: { 'class': 'btn', href: '/x' }, text: text,
      rect: { left: 24, top: top, width: 180, height: 52 },
      styles: Object.assign({
        display: 'inline-block',
        'background-color': 'rgb(252, 163, 17)',
        color: 'rgb(20, 33, 61)', 'font-size': '16px',
        'font-weight': '700'
      }, sides('padding', 14, 28, 14, 28),
        corners('999px', '999px', '999px', '999px'))
    });
  }
  var bp = await capturePage([
    h('section', { rect: { width: 1280, height: 500 } }, [
      cta('One', 24), cta('Two', 100),
      h('i', {
        attrs: { 'class': 'fa-solid fa-star' },
        rect: { left: 24, top: 180, width: 24, height: 24 }
      }),
      h('i', {
        attrs: { 'class': 'fa-solid fa-heart' },
        rect: { left: 60, top: 180, width: 24, height: 24 }
      })
    ])
  ]);
  var button = bp.design_tokens.buttons[0];
  assert.equal(button.count, 2);
  assert.deepEqual(button.padding, [14, 28, 14, 28]);
  assert.deepEqual(button.radius, ['999px', '999px', '999px', '999px']);
  assert.equal(button.background_color, 'rgb(252, 163, 17)');
  assert.equal(button.typography.font_weight, '700');
  assert.deepEqual(button.sample_dimensions, { width: 180, height: 52 });
  assert.equal(button.states, null);
  assert.equal(button.states_evidence, 'Not Detected');
  assert.ok(button.occurrences.length >= 1);
  assert.equal(bp.design_tokens.icon_family.family, 'Font Awesome');
  assert.equal(bp.design_tokens.icon_family.evidence, 'Inferred');
  assert.ok(bp.design_tokens.icons.some(function (t) {
    return t.width === 24 && t.height === 24 && t.count === 2;
  }));

  var plain = await capturePage([
    h('section', { rect: { width: 1280, height: 300 } }, [
      h('p', { text: 'No icons.', rect: { width: 300, height: 24 } })
    ])
  ]);
  assert.equal(plain.design_tokens.icon_family.family, null);
  assert.equal(plain.design_tokens.icon_family.evidence, 'Not Detected');
  assert.ok(plain.design_tokens.icon_family.reason.length > 10);
});

/* ---------------- L3: color roles ---------------- */

test('L3 themed palette roles match usage, every role token has occurrences', async function () {
  var bp = await loadCapture(buildFabricatedPage()).capture.run('capture');
  var roles = {};
  bp.design_tokens.color_roles.forEach(function (r) { roles[r.role] = r; });
  assert.deepEqual(Object.keys(roles).sort(), [
    'accent', 'background', 'border', 'muted', 'primary', 'secondary',
    'state', 'surface', 'text'
  ]);
  assert.equal(roles.primary.value, 'rgb(252, 163, 17)',
    'CTA button background is primary');
  assert.equal(roles.primary.evidence, 'Inferred');
  assert.ok(roles.primary.occurrences.length >= 1);
  assert.ok(roles.background.value);
  assert.ok(roles.text.value);
  assert.equal(roles.state.value, null);
  assert.equal(roles.state.evidence, 'Not Detected');
  Object.values(roles).forEach(function (role) {
    if (role.value) {
      assert.ok(role.count >= 1 && role.occurrences.length >= 1,
        role.role + ' has a real occurrence reference');
      assert.ok(role.basis, role.role + ' basis recorded');
    }
  });
  bp.design_tokens.colors.forEach(function (token) {
    assert.ok(token.occurrences.length >= 1);
  });
});

/* ---------------- L4: type scale ---------------- */

test('L4 type scale matches used heading and body sizes exactly', async function () {
  var bp = await loadCapture(buildFabricatedPage()).capture.run('capture');
  var scale = bp.design_tokens.type_scale;
  var h1 = scale.filter(function (t) { return t.level === 'h1'; })[0];
  assert.equal(h1.font_size, '48px');
  assert.equal(h1.font_weight, '800');
  assert.equal(h1.line_height, '56px');
  assert.ok(h1.occurrences.length >= 1);
  var h2 = scale.filter(function (t) { return t.level === 'h2'; });
  assert.ok(h2.some(function (t) { return t.font_size === '32px'; }));
  var body = scale.filter(function (t) { return t.scale === 'body'; });
  assert.ok(body.length >= 1);
  assert.ok(body.some(function (t) { return t.font_size === '18px'; }));
  scale.forEach(function (t) {
    assert.equal(t.evidence, 'Inferred');
    assert.ok('letter_spacing' in t);
  });
});

/* ---------------- L5: fonts ---------------- */

function fontFaceRule(family, src, weight) {
  var decls = {
    'font-family': '"' + family + '"',
    src: src,
    'font-weight': weight || '400',
    'font-style': 'normal'
  };
  return {
    type: 5,
    cssText: '@font-face { font-family: "' + family + '"; src: ' + src + '; }',
    style: {
      getPropertyValue: function (name) { return decls[name] || ''; }
    }
  };
}

test('L5 system, Google, self-hosted, external and unknown fonts classify honestly', async function () {
  var inaccessible = {};
  Object.defineProperty(inaccessible, 'cssRules', {
    get: function () { throw new Error('cross-origin'); }
  });
  var bp = await capturePage([
    h('link', {
      attrs: {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap'
      },
      rect: { width: 0, height: 0 }, styles: { display: 'none' }
    }),
    h('section', { rect: { width: 1280, height: 600 } }, [
      h('h1', {
        text: 'Inter heading', rect: { width: 500, height: 50 },
        styles: {
          'font-family': 'Inter, Arial, sans-serif',
          'font-weight': '700', 'font-size': '40px'
        }
      }),
      h('p', {
        text: 'Local font body.', rect: { top: 70, width: 500, height: 24 },
        styles: { 'font-family': '"Local Sans", Arial, sans-serif' }
      }),
      h('p', {
        text: 'External font body.', rect: { top: 110, width: 500, height: 24 },
        styles: { 'font-family': '"CDN Sans", Arial, sans-serif' }
      }),
      h('p', {
        text: 'Mystery font body.', rect: { top: 150, width: 500, height: 24 },
        styles: { 'font-family': '"Mystery Sans", Arial, sans-serif' }
      }),
      h('p', {
        text: 'System body.', rect: { top: 190, width: 500, height: 24 },
        styles: { 'font-family': 'Georgia, serif' }
      })
    ])
  ], {
    styleSheets: [
      { cssRules: [
        fontFaceRule('Local Sans',
          'url("/fonts/local-sans.woff2") format("woff2")'),
        fontFaceRule('CDN Sans',
          'url("https://cdn.example.com/fonts/cdn-sans.woff2") format("woff2")')
      ] },
      inaccessible
    ],
    fonts: [
      { family: 'Inter', weight: '700', style: 'normal', status: 'loaded' }
    ]
  });
  assert.deepEqual(validate(schema, bp), []);
  var byFamily = {};
  bp.fonts.families.forEach(function (f) { byFamily[f.family] = f; });
  assert.equal(byFamily.Inter.source.classification, 'google');
  assert.equal(byFamily.Inter.source.evidence, 'Source');
  assert.deepEqual(byFamily.Inter.weights, ['700']);
  assert.ok(byFamily.Inter.fallback_stacks[0].includes('Arial'));
  assert.equal(byFamily['Local Sans'].source.classification, 'self-hosted');
  assert.equal(byFamily['CDN Sans'].source.classification, 'external');
  assert.equal(byFamily['Mystery Sans'].source.classification, 'unknown',
    'unclassifiable is unknown, not a guess');
  assert.equal(byFamily['Mystery Sans'].source.evidence, 'Not Detected');
  assert.equal(byFamily.Georgia.source.classification, 'system');
  assert.equal(bp.fonts.status, 'partial',
    'inaccessible stylesheet makes the inventory partial');
  assert.equal(bp.fonts.inaccessible_stylesheets, 1);
  assert.equal(bp.fonts.declared.length, 2);
  assert.equal(bp.fonts.document_fonts.available, true);
  assert.equal(bp.fonts.document_fonts.loaded[0].family, 'Inter');
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('font-stylesheets');
  }));
  assert.ok(bp.limitations.some(function (l) {
    return l.includes('Mystery Sans');
  }));
});

/* ---------------- L6: background analysis ---------------- */

test('L6 gradient stops parsed, overlay detected, pattern classified per section', async function () {
  var bp = await capturePage([
    h('section', {
      attrs: { 'class': 'hero-grad' },
      rect: { width: 1280, height: 500 },
      styles: {
        'background-image':
          'linear-gradient(rgba(20, 33, 61, 0.7), rgba(20, 33, 61, 0.7)), url("/images/hero.jpg")',
        'background-size': 'cover, cover',
        'background-position': '50% 50%, 50% 50%',
        'background-repeat': 'no-repeat, no-repeat',
        'background-blend-mode': 'normal, multiply',
        'border-bottom-width': '4px', 'border-bottom-style': 'solid',
        'border-bottom-color': 'rgb(252, 163, 17)'
      }
    }, [h('h1', { text: 'Hero', rect: { width: 400, height: 50 } })]),
    h('section', {
      attrs: { 'class': 'pattern-sec' },
      rect: { top: 500, width: 1280, height: 300 },
      styles: {
        'background-image':
          'repeating-linear-gradient(45deg, rgb(241, 245, 249) 0px, rgb(241, 245, 249) 10px, rgb(255, 255, 255) 10px, rgb(255, 255, 255) 20px)'
      }
    }, [h('h2', { text: 'Pattern', rect: { top: 530, width: 300, height: 36 } })]),
    h('section', {
      attrs: { 'class': 'plain-sec' },
      rect: { top: 800, width: 1280, height: 300 },
      styles: { 'background-color': 'rgb(255, 255, 255)' }
    }, [h('h2', { text: 'Plain', rect: { top: 830, width: 300, height: 36 } })])
  ]);
  assert.deepEqual(validate(schema, bp), []);
  var hero = bp.pages[0].sections[0].background_analysis;
  assert.equal(hero.type, 'mixed');
  assert.equal(hero.layers.length, 2);
  assert.equal(hero.layers[0].kind, 'gradient');
  assert.equal(hero.layers[0].gradient.type, 'linear');
  assert.equal(hero.layers[0].gradient.stops[0].color,
    'rgba(20, 33, 61, 0.7)');
  assert.equal(hero.layers[1].kind, 'image');
  assert.equal(hero.layers[1].url, '/images/hero.jpg');
  assert.equal(hero.overlay.opacity, 0.7);
  assert.equal(hero.overlay.evidence, 'Inferred');
  assert.equal(hero.pattern_classification, 'downloadable-asset');
  assert.equal(hero.separators.bottom.width, 4);
  assert.equal(hero.separators.bottom.style, 'solid');
  assert.ok(hero.blend_modes.indexOf('multiply') !== -1);

  var pattern = bp.pages[0].sections[1].background_analysis;
  assert.equal(pattern.type, 'gradient');
  assert.equal(pattern.pattern_classification, 'css-generated');
  assert.equal(pattern.layers[0].gradient.repeating, true);
  assert.equal(pattern.layers[0].gradient.prelude, '45deg');
  assert.equal(pattern.layers[0].gradient.stops.length, 4);
  assert.equal(pattern.layers[0].gradient.stops[1].position, '10px');
  assert.equal(pattern.overlay, null);
  assert.equal(pattern.overlay_status, 'none-detected');

  var plain = bp.pages[0].sections[2].background_analysis;
  assert.equal(plain.type, 'solid');
  assert.equal(plain.pattern_classification, 'not-detected');
});

test('L6 pseudo pattern, inline SVG and video backgrounds classify', async function () {
  var bp = await capturePage([
    h('section', {
      attrs: { 'class': 'pseudo-sec' },
      rect: { width: 1280, height: 300 },
      pseudo: {
        '::before': {
          content: '""', display: 'block', position: 'absolute',
          'background-image': 'url("/images/grid.svg")',
          'background-repeat': 'repeat'
        }
      }
    }, [h('h2', { text: 'Pseudo', rect: { width: 300, height: 36 } })]),
    h('section', {
      attrs: { 'class': 'svg-sec' },
      rect: { top: 300, width: 1280, height: 300 }
    }, [
      h('svg', {
        attrs: { 'class': 'deco' },
        rect: { top: 300, width: 1280, height: 300 },
        styles: { position: 'absolute' }
      }),
      h('h2', { text: 'SVG', rect: { top: 330, width: 300, height: 36 } })
    ]),
    h('section', {
      attrs: { 'class': 'video-sec' },
      rect: { top: 600, width: 1280, height: 400 }
    }, [
      h('video', {
        attrs: { src: '/media/bg.mp4', poster: '/media/bg.jpg' },
        rect: { top: 600, width: 1280, height: 400 },
        styles: { position: 'absolute' },
        props: { videoWidth: 1920, videoHeight: 1080 }
      }),
      h('h2', { text: 'Video', rect: { top: 640, width: 300, height: 36 } })
    ])
  ]);
  var pseudo = bp.pages[0].sections[0].background_analysis;
  assert.equal(pseudo.pseudo_layers.length, 1);
  assert.equal(pseudo.pattern_classification, 'pseudo-generated');
  var svg = bp.pages[0].sections[1].background_analysis;
  assert.equal(svg.pattern_classification, 'inline-svg');
  assert.ok(svg.decorative_media.some(function (m) {
    return m.tag === 'svg';
  }));
  var video = bp.pages[0].sections[2].background_analysis;
  assert.equal(video.type, 'video');
  assert.ok(video.decorative_media.some(function (m) {
    return m.tag === 'video' && m.covers_section;
  }));
});

/* ---------------- K authored via hifi + mapper/prompt smoke ---------------- */

test('K1 authored pseudo rules link from hifi; state slot fills; mapper/prompt smoke', async function () {
  var bp = await capturePage(pseudoPage());
  var title = byClass(bp, 'bar-title');
  var calls = [];
  global.chrome = {
    runtime: { lastError: null },
    debugger: {
      attach: function (t, v, cb) { calls.push('attach'); cb(); },
      detach: function (t, cb) { calls.push('detach'); cb(); },
      sendCommand: function (t, method, params, cb) {
        calls.push(method);
        if (method === 'DOM.getDocument') return cb({ root: { nodeId: 1 } });
        if (method === 'DOM.querySelector') return cb({ nodeId: 2 });
        if (method === 'CSS.getMatchedStylesForNode') {
          return cb({
            matchedCSSRules: [],
            pseudoElements: [{
              pseudoType: 'before',
              matches: [{
                rule: {
                  selectorList: { text: '.bar-title::before',
                    selectors: [{ text: '.bar-title::before' }] },
                  origin: 'regular',
                  style: { cssProperties: [
                    { name: 'content', value: '""' },
                    { name: 'width', value: '4rem' },
                    { name: 'background-color', value: '#fca311' }
                  ] }
                },
                matchingSelectors: [0]
              }]
            }]
          });
        }
        if (method === 'CSS.getComputedStyleForNode') {
          return cb({ computedStyle: [
            { name: 'color', value: 'rgb(255, 0, 0)' }
          ] });
        }
        return cb({});
      }
    }
  };
  delete require.cache[require.resolve(
    path.join(ROOT, 'extension', 'hifi.js'))];
  var hifi = require(path.join(ROOT, 'extension', 'hifi.js'));
  try {
    await hifi.capture(1, bp, function (tabId, mode) {
      if (mode === 'hifi-tag') {
        return Promise.resolve([{ id: title.id, tag: 'h2', depth: 1 }]);
      }
      return Promise.resolve({ removed: 1 });
    }, {});
  } finally {
    delete global.chrome;
  }
  var updated = byClass(bp, 'bar-title');
  assert.ok(updated.hifi && updated.hifi.pseudo &&
    updated.hifi.pseudo.before.length === 1,
    'authored pseudo rules captured via Group G pass');
  assert.equal(updated.pseudo.before.authored_evidence, 'Source');
  assert.equal(updated.pseudo.before.authored_rules_count, 1);
  assert.equal(updated.evidence.pseudo_authored, 'Source');

  /* Mapper + prompt smoke on the J/K/L shape with the real pack. */
  global.PF_PACK = require(path.join(
    ROOT, 'extension', 'knowledge', 'pack-knowledge.js'));
  for (var i = 1; i <= 15; i++) /* chunk count synced with PF_PACK.knowledge_files (Phase 3 C) */ {
    require(path.join(ROOT, 'extension', 'knowledge',
      'pack-widgets-' + i + '.js'));
  }
  global.PF_KNOWLEDGE = require(path.join(
    ROOT, 'extension', 'knowledge', 'elementor-knowledge.js'));
  var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
  global.PixelForgeMapper = mapper;
  try {
    var plan = mapper.map(bp, global.PF_PACK, global.PF_KNOWLEDGE);
    assert.ok(plan && Array.isArray(plan.sections));
    delete require.cache[require.resolve(
      path.join(ROOT, 'extension', 'prompt-generator.js'))];
    var prompt = require(path.join(
      ROOT, 'extension', 'prompt-generator.js'));
    var text = prompt.generate(bp, global.PF_PACK);
    assert.match(text, /Master Build Prompt/);
    assert.ok(!text.includes('—') && !text.includes('–'),
      'no em/en dashes in generated prompt');
  } finally {
    delete global.PixelForgeMapper;
    delete global.PF_PACK;
    delete global.PF_KNOWLEDGE;
  }
});

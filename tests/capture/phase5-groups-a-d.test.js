'use strict';
/*
 * Phase 5 Groups A-D: asset test foundation, record model, schema
 * and store/service-worker validation, discovery completion, and
 * normalization/dedupe/usage. Fabricated data and local fixtures
 * only; no asset file is ever fetched. LV only, nothing here is
 * Chrome-verified.
 */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..', '..');
var harness = require('./asset-harness');
var assets = require(path.join(ROOT, 'extension', 'asset-library.js'));
var validate = require('./schema-validator').validate;
var schema = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'schemas', 'blueprint.schema.json'), 'utf8'));
var stub = require('./dom-stub');
var h = stub.h;
var loadCapture = require('./load-capture').loadCapture;

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
function byUrl(records, url) {
  return records.filter(function (r) {
    return r.source_url === url;
  })[0];
}
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/* ---------------- Group A: test foundation ---------------- */

test('A1 harness builds a library input without throwing', function () {
  var bp = harness.fabricatedAssetBlueprint();
  assert.ok(bp.header && bp.footer);
  assert.equal(bp.pages[0].sections[0].suggested_name,
    'Hero section');
  var library = assets.buildAssetLibrary(bp);
  assert.ok(library.records.length > 20);
  assert.ok(library.excluded.length >= 2);
  assert.equal(library.summary.total, library.records.length);
  /* Token value never appears; only the stripped name travels. */
  assert.ok(!JSON.stringify(bp).includes('FIXTURE-TOKEN'));
  assert.ok(JSON.stringify(bp).includes('"token"'));
});

test('A2 asset fixtures exist, parse and are listed', function () {
  var readme = read('tests/fixtures/README.md');
  var index = read('tests/fixtures/index.html');
  ['assets-rich-media.html', 'assets-head-metadata.html',
   'assets-font-face.html', 'assets-tracking-hidden.html']
    .forEach(function (file) {
      var html = read('tests/fixtures/' + file);
      assert.ok(html.startsWith('<!DOCTYPE html>'), file);
      assert.ok(readme.includes('`' + file + '`'),
        'README lists ' + file);
      assert.ok(index.includes(file), 'index lists ' + file);
      /* Local or data URLs only: absolute URLs are .invalid
       * metadata markers that load nothing. */
      (html.match(/(?:src|href|content)="https?:\/\/[^"]+"/g) || [])
        .forEach(function (attr) {
          assert.ok(attr.includes('.invalid'),
            file + ' external resource: ' + attr);
        });
    });
  assert.ok(fs.existsSync(path.join(
    ROOT, 'tests', 'fixtures', 'assets-sprite.svg')));
});

test('A3 baseline flat asset shape is recorded and deliberate',
  function () {
    var baseline = JSON.parse(read(
      'tests/capture/asset-baseline.json'));
    assert.ok(baseline._meta.reason.length > 20);
    assert.match(baseline._meta.regenerate_rule,
      /explicit recorded reason/);
    assert.equal(baseline.asset_count,
      harness.flatAssets().length);
    assert.deepEqual(baseline.assets, harness.flatAssets(),
      'flat shape drifted from the A3 baseline; regenerate only ' +
      'with an explicit recorded reason in the baseline file');
  });

test('A4 validation-status carries Phase 5 rows starting LV',
  function () {
    var status = read('docs/validation-status.md');
    assert.ok(status.includes('extension/asset-library.js'));
    assert.ok(status.includes('Phase 5 Groups A-D'));
    var phase5 = status.split('\n').filter(function (line) {
      return line.includes('Phase 5') &&
        line.trim().startsWith('|');
    });
    assert.ok(phase5.length >= 2, 'Phase 5 module rows present');
    phase5.forEach(function (line) {
      assert.ok(!/\|\s*CV\b/.test(line),
        'no CV claim in Phase 5 rows: ' + line.slice(0, 80));
      assert.ok(line.includes('LV'), 'row starts LV');
    });
  });

/* ---------------- Group B: record model ---------------- */

test('B1 pure module loads, exposes API, no fetch/DOM/chrome',
  function () {
    ['buildAssetLibrary', 'applyAssetLibrary',
     'validateAssetRecord', 'validateBlueprintAssets',
     'checkReferenceIntegrity', 'groupAssetsByLocation']
      .forEach(function (name) {
        assert.equal(typeof assets[name], 'function', name);
      });
    var code = read('extension/asset-library.js');
    assert.ok(!/\bfetch\s*\(/.test(code), 'no fetch in core');
    assert.ok(!/XMLHttpRequest/.test(code), 'no XHR in core');
    assert.ok(!/\bchrome\s*\./.test(code), 'no chrome in core');
    assert.ok(!/\bdocument\s*\./.test(code), 'no DOM in core');
    /* Loaders carry the module in order: privacy, asset-library,
     * css-translation, mapper. */
    var popup = read('extension/popup.html');
    assert.ok(popup.indexOf('privacy.js') <
      popup.indexOf('asset-library.js'));
    assert.ok(popup.indexOf('asset-library.js') <
      popup.indexOf('css-translation.js'));
    assert.ok(popup.indexOf('asset-library.js') <
      popup.indexOf('mapper.js'));
    var sw = read('extension/background/service-worker.js');
    assert.ok(sw.includes("'../asset-library.js'"),
      'service worker imports the core');
    var inject = sw.slice(sw.indexOf('PF_INJECT_PROMPT_STACK'));
    assert.ok(inject.indexOf("'asset-library.js'") !== -1 &&
      inject.indexOf("'asset-library.js'") <
        inject.indexOf("'mapper.js'"),
      'prompt stack injects asset-library before mapper');
    var manifest = JSON.parse(read('extension/manifest.json'));
    assert.equal(manifest.version_name, '0.0.02');
    assert.deepEqual(manifest.permissions.slice().sort(),
      ['activeTab', 'debugger', 'scripting', 'storage']);
  });

test('B2 every record carries the full shape, honestly labelled',
  function () {
    var library = assets.buildAssetLibrary(
      harness.fabricatedAssetBlueprint());
    var required = ['asset_id', 'kind', 'source_url',
      'resolved_url', 'file_type', 'mime_type', 'intrinsic',
      'rendered', 'file_size', 'alt', 'used_in', 'classification',
      'variants', 'download_status', 'download', 'provenance',
      'suggested_elementor_target', 'evidence', 'confidence'];
    library.records.concat(library.excluded).forEach(
      function (record) {
        required.forEach(function (field) {
          assert.ok(field in record,
            record.asset_id + ' missing ' + field);
        });
        assert.ok(assets.KINDS.includes(record.kind));
        assert.ok(assets.DOWNLOAD_STATUSES
          .includes(record.download_status));
        assert.equal(record.file_size, null,
          'file size null until measured');
        assert.equal(record.download, null);
        /* Batch 2 (Groups E/F) filled the Batch 1 placeholders:
         * classification carries a basis and every record has a
         * destination instruction. */
        assert.ok(assets.CLASSIFICATIONS
          .includes(record.classification.value));
        assert.ok(record.classification.basis.length > 0,
          'classification basis named');
        assert.ok(record.suggested_elementor_target.instruction,
          'destination instruction present after Group F');
        assert.equal(record.provenance.licence_note,
          'unknown - confirm authorization');
        assert.ok(assets.EVIDENCE_LABELS
          .includes(record.evidence.label));
        assert.ok(assets.CONFIDENCE_LEVELS
          .includes(record.confidence));
        assert.ok(record.used_in.length >= 1,
          record.asset_id + ' has a usage or honest unknown');
      });
    var logo = byUrl(library.records, '/assets/logo.svg');
    assert.equal(logo.resolved_url,
      'https://example.invalid/assets/logo.svg');
    assert.equal(logo.alt, 'Fixture Co logo');
    assert.equal(logo.intrinsic.width, 480);
    assert.equal(logo.intrinsic.evidence, 'Measured');
  });

test('B3 schema validates new, old and malformed asset shapes',
  function () {
    var bp = harness.fabricatedAssetBlueprint();
    bp.assets.forEach(function (entry) {
      assert.deepEqual(validate(schema.$defs.asset, entry, schema),
        [], 'flat entry validates: ' + entry.id);
    });
    assets.applyAssetLibrary(bp);
    bp.assets.forEach(function (record) {
      assert.deepEqual(validate(schema.$defs.asset, record, schema),
        [], 'library record validates: ' + record.asset_id);
    });
    assert.deepEqual(
      validate(schema.$defs.assetLibrary, bp.asset_library, schema),
      []);
    assert.deepEqual(validate(schema.$defs.asset, {
      type: 'image', url: 'https://example.invalid/x.jpg',
      evidence: 'Source'
    }, schema), [], 'old flat record still validates');
    var badStatus = clone(bp.assets[0]);
    badStatus.download_status = 'definitely-downloaded';
    assert.ok(validate(schema.$defs.asset, badStatus, schema)
      .length > 0, 'malformed status rejected by schema');
    var badKind = clone(bp.assets[0]);
    badKind.kind = 'hologram';
    assert.ok(validate(schema.$defs.asset, badKind, schema)
      .length > 0, 'malformed kind rejected by schema');
    var readme = read('schemas/README.md');
    assert.ok(readme.includes('assetRecord') &&
      readme.includes('asset_library'),
      'schemas README documents the Phase 5 shape');
    /* Mapping carries library records: mapper.map applies the
     * library so blueprint.assets is records, not flat entries. */
    var knowledge = require('./knowledge-harness');
    var mapper = require(path.join(
      ROOT, 'extension', 'mapper.js'));
    var mapped = harness.fabricatedAssetBlueprint();
    var plan = mapper.map(mapped, knowledge.loadRuntimePack(),
      knowledge.loadKnowledgeBase(), {});
    assert.ok(mapped.assets.every(function (record) {
      return record.asset_id && record.kind &&
        record.download_status;
    }), 'assets are library records after mapping');
    assert.equal(mapped.asset_library.total,
      mapped.assets.length);
    assert.equal(plan.asset_library.records.length,
      mapped.assets.length);
  });

test('B4 store and service worker reject planted violations',
  async function () {
    var store = require(path.join(
      ROOT, 'extension', 'capture-store.js'));
    var clean = harness.fabricatedAssetBlueprint();
    assets.applyAssetLibrary(clean);
    assert.deepEqual(store.assetErrors(clean), []);

    var downloaded = clone(clean);
    downloaded.assets[0].download_status = 'downloaded';
    assert.ok(store.assetErrors(downloaded).some(function (e) {
      return e.includes('downloaded without a download record');
    }), 'downloaded claim rejected by name');

    var token = clone(clean);
    token.assets[0].source_url =
      'https://example.invalid/logo.svg?token=SECRETVALUE';
    token.assets[0].url = token.assets[0].source_url;
    assert.ok(store.assetErrors(token).some(function (e) {
      return e.includes('token-bearing');
    }), 'token-bearing URL rejected by name');

    var dangling = harness.assetCase('dangling-ref');
    assert.ok(assets.validateBlueprintAssets(dangling)
      .some(function (e) {
        return e.includes('asset-999') &&
          e.includes('resolves to no asset record');
      }), 'dangling reference rejected by name');

    /* Store refuses to persist a violating Blueprint. */
    var saved = {};
    var fakeStore = store.createStore({
      indexedDB: null,
      chromeStorage: {
        get: function () { return Promise.resolve(saved); },
        set: function (obj) {
          Object.assign(saved, obj);
          return Promise.resolve();
        },
        remove: function () { return Promise.resolve(); }
      }
    });
    var refused = await fakeStore.saveBlueprint(downloaded);
    assert.equal(refused.stored, 'none');
    assert.match(refused.error, /downloaded without/);
    var accepted = await fakeStore.saveBlueprint(clean);
    assert.equal(accepted.stored, 'chrome-storage',
      'clean Blueprint still stores (fallback in this harness)');

    /* Service-worker validation, loaded without the core so the
     * inline contract is exercised too. */
    var listeners = [];
    var sandbox = {
      console: console, setTimeout: setTimeout,
      module: { exports: {} },
      process: { versions: { node: process.versions.node } },
      chrome: {
        runtime: {
          onMessage: { addListener: function (fn) {
            listeners.push(fn);
          } },
          onInstalled: { addListener: function () {} },
          getURL: function (p) { return p; }, lastError: null
        },
        storage: { local: {
          get: function (keys, cb) {
            if (cb) cb({});
            return Promise.resolve({});
          },
          set: function (obj, cb) {
            if (cb) cb();
            return Promise.resolve();
          },
          remove: function (keys, cb) {
            if (cb) cb();
            return Promise.resolve();
          }
        } },
        action: {
          setBadgeText: function () {},
          setBadgeBackgroundColor: function () {},
          onClicked: { addListener: function () {} }
        }
      }
    };
    sandbox.self = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(
      read('extension/background/service-worker.js'), sandbox,
      { filename: 'service-worker.js' });
    var validateBlueprint = sandbox.module.exports
      .validateBlueprint;
    var full = clone(clean);
    full.capture_record = full.capture_record || {};
    full.viewports = full.viewports || [];
    full.design_tokens = full.design_tokens || {};
    full.limitations = [];
    assert.equal(validateBlueprint(clone(full)).ok, true,
      'clean library Blueprint passes worker validation');
    var badWorker = clone(full);
    badWorker.assets[0].download_status = 'downloaded';
    var verdict = validateBlueprint(badWorker);
    assert.equal(verdict.ok, false);
    assert.match(verdict.errors.join('; '),
      /downloaded without a download record/);
  });

/* ---------------- Group C: discovery ---------------- */

function fontFaceRule(family, src, weight, style) {
  var decls = {
    'font-family': '"' + family + '"', src: src,
    'font-weight': weight || '400',
    'font-style': style || 'normal'
  };
  return {
    type: 5,
    cssText: '@font-face { font-family: "' + family +
      '"; src: ' + src + '; }',
    style: {
      getPropertyValue: function (name) {
        return decls[name] || '';
      }
    }
  };
}

async function captureAssetPage() {
  var headChildren = [
    h('link', { attrs: { rel: 'icon', type: 'image/png',
      sizes: '32x32', href: '/favicon-32.png' } }),
    h('link', { attrs: { rel: 'apple-touch-icon',
      sizes: '180x180', href: '/apple-touch-icon.png' } }),
    h('link', { attrs: { rel: 'preload', as: 'image',
      href: '/assets/hero-1200.jpg' } }),
    h('meta', { attrs: { property: 'og:image',
      content: 'https://example.invalid/og.jpg' +
        '?token=FIXTURE-TOKEN-DO-NOT-KEEP&utm_source=fixture' } }),
    h('meta', { attrs: { property: 'og:image:alt',
      content: 'Share image' } }),
    h('meta', { attrs: { name: 'twitter:image',
      content: 'https://example.invalid/twitter.jpg' } })
  ];
  var inaccessible = {};
  Object.defineProperty(inaccessible, 'cssRules', {
    get: function () { throw new Error('cross-origin'); }
  });
  var body = [
    h('header', { rect: { width: 1280, height: 72 } }, [
      h('img', {
        attrs: { src: '/assets/logo.svg', alt: 'Logo' },
        rect: { width: 160, height: 40 },
        currentSrc: 'http://localhost:8931/assets/logo.svg',
        props: { naturalWidth: 480, naturalHeight: 120 }
      }),
      h('nav', {
        attrs: { 'class': 'mobile-menu' },
        rect: { width: 0, height: 0 },
        styles: { display: 'none' }
      }, [
        h('img', {
          attrs: { src: '/assets/menu-promo.jpg',
            alt: 'Menu promotion' },
          rect: { width: 0, height: 0 },
          props: { naturalWidth: 600, naturalHeight: 400 }
        })
      ])
    ]),
    h('main', { rect: { width: 1280, height: 1600 } }, [
      h('section', {
        attrs: { 'class': 'hero' },
        rect: { width: 1280, height: 700 },
        styles: {
          'background-image':
            'url("/assets/texture.png"), ' +
            'linear-gradient(90deg, rgb(37, 99, 235), ' +
            'rgb(16, 185, 129))',
          'mask-image': 'url("/assets/mask.png")',
          'border-image-source': 'url("/assets/border.png")',
          'list-style-image': 'url("/assets/bullet.png")',
          cursor: 'url("/assets/cursor.cur"), pointer'
        },
        pseudo: {
          '::before': {
            content: '""', display: 'block', width: '48px',
            height: '48px',
            'background-image': 'url("/assets/sparkle.png")'
          }
        }
      }, [
        h('h1', { text: 'Assets',
          rect: { width: 400, height: 50 } }),
        h('img', {
          attrs: {
            src: '/assets/hero-1200.jpg',
            srcset: '/assets/hero-600.jpg 600w, ' +
              '/assets/hero-1200.jpg 1200w',
            sizes: '900px', alt: 'Hero'
          },
          rect: { width: 900, height: 600 },
          currentSrc: 'http://localhost:8931/assets/hero-1200.jpg',
          props: { naturalWidth: 1200, naturalHeight: 800 }
        }),
        h('video', {
          attrs: { src: '/assets/demo.mp4',
            poster: '/assets/poster.jpg', controls: '' },
          rect: { width: 640, height: 360 },
          props: { videoWidth: 1280, videoHeight: 720 }
        }, [
          h('source', { attrs: { src: '/assets/demo.webm',
            type: 'video/webm' } })
        ]),
        h('svg', {
          attrs: { viewBox: '0 0 24 24' },
          rect: { width: 24, height: 24 }
        }, [
          h('use', { attrs: { href: '/assets/sprite.svg#check' },
            rect: { width: 24, height: 24 } })
        ]),
        h('form', { attrs: { action: '#' },
          rect: { width: 200, height: 60 } }, [
          h('input', {
            attrs: { type: 'image', src: '/assets/go.png',
              alt: 'Go' },
            rect: { width: 80, height: 32 }
          })
        ]),
        h('object', {
          attrs: { data: '/assets/brochure.pdf',
            type: 'application/pdf' },
          rect: { width: 400, height: 300 }
        }),
        h('embed', {
          attrs: { src: '/assets/diagram.svg',
            type: 'image/svg+xml' },
          rect: { width: 300, height: 200 }
        }),
        h('img', {
          attrs: { src: 'https://tracker.example.invalid/p.gif',
            alt: '' },
          rect: { width: 1, height: 1 },
          currentSrc: 'https://tracker.example.invalid/p.gif',
          props: { naturalWidth: 1, naturalHeight: 1 }
        })
      ])
    ]),
    h('footer', { rect: { width: 1280, height: 120 } }, [
      h('p', { text: 'Footer', rect: { width: 200, height: 24 } })
    ])
  ];
  var document = stub.makeDocument(body, {
    title: 'Asset fixture page',
    headChildren: headChildren,
    styleSheets: [
      { cssRules: [
        fontFaceRule('Fixture Sans',
          'url("/fonts/fixture-sans.woff2") format("woff2")'),
        fontFaceRule('Hosted Sans',
          'url("https://fonts.gstatic.com/s/x/fixture.woff2") ' +
          'format("woff2")', '700'),
        fontFaceRule('Embedded Sans',
          'url("data:font/woff2;base64,AAAA") format("woff2")',
          '400', 'italic'),
        fontFaceRule('Fixture Icons',
          'url("/fonts/fixture-icons.woff") format("woff")')
      ] },
      inaccessible
    ]
  });
  var window = stub.makeWindow(document, {
    url: 'http://localhost:8931/assets.html',
    innerWidth: 1280, innerHeight: 800
  });
  var loaded = loadCapture({ document: document, window: window });
  return loaded.capture.run('capture');
}

test('C1 head and metadata assets discovered, token stripped',
  async function () {
    var bp = await captureAssetPage();
    assert.deepEqual(validate(schema, bp), []);
    function entry(context) {
      return bp.assets.filter(function (a) {
        return a.context === context;
      })[0];
    }
    assert.equal(entry('favicon').url, '/favicon-32.png');
    assert.equal(entry('favicon').sizes, '32x32');
    assert.equal(entry('favicon').evidence, 'Source');
    assert.equal(entry('apple-touch-icon').sizes, '180x180');
    assert.equal(entry('preload-image').url,
      '/assets/hero-1200.jpg');
    var og = entry('og-image');
    assert.equal(og.url,
      'https://example.invalid/og.jpg?utm_source=fixture',
      'token stripped, ordinary parameter kept');
    assert.deepEqual(og.stripped_parameters, ['token']);
    assert.equal(og.alt, 'Share image');
    assert.equal(entry('twitter-image').url,
      'https://example.invalid/twitter.jpg');
    assert.ok(!JSON.stringify(bp)
      .includes('FIXTURE-TOKEN-DO-NOT-KEEP'),
      'token value never reaches the Blueprint');
  });

test('C2 sprite, mask, border, list, cursor, input, embed',
  async function () {
    var bp = await captureAssetPage();
    var contexts = bp.assets.map(function (a) {
      return a.context || a.type;
    });
    ['svg-use', 'mask-image', 'border-image', 'list-style-image',
     'cursor', 'image-input', 'object', 'embed',
     'pseudo-before-background', 'background',
     'background-gradient', 'video-poster', 'video-source']
      .forEach(function (context) {
        assert.ok(contexts.includes(context),
          'discovered context ' + context);
      });
    var gradient = bp.assets.filter(function (a) {
      return a.context === 'background-gradient';
    })[0];
    assert.equal(gradient.url, '');
    assert.match(gradient.css_value, /linear-gradient/);
    var library = assets.buildAssetLibrary(bp);
    var gradientRecord = library.records.filter(function (r) {
      return r.details.css_value_kind === 'gradient';
    })[0];
    assert.equal(gradientRecord.download_status, 'generated_css',
      'gradient classified generated, not a downloadable file');
    var dataRecord = assets.buildAssetLibrary(
      harness.fabricatedAssetBlueprint()).records.filter(
      function (r) { return r.source_url === 'data:image/png'; }
    )[0];
    assert.equal(dataRecord.download_status, 'generated_css',
      'data URI classified generated/inline, no download offer');
  });

test('C3 font file assets linked, embedded inline, none fetched',
  async function () {
    var bp = await captureAssetPage();
    var fonts = bp.assets.filter(function (a) {
      return a.type === 'font-file';
    });
    assert.equal(fonts.length, 4);
    var byFamily = {};
    fonts.forEach(function (f) { byFamily[f.font_family] = f; });
    assert.equal(byFamily['Fixture Sans'].host_class,
      'self-hosted');
    assert.equal(byFamily['Fixture Sans'].font_weight, '400');
    assert.equal(byFamily['Hosted Sans'].host_class,
      'google-fonts');
    assert.equal(byFamily['Fixture Icons'].host_class,
      'icon-font');
    assert.equal(byFamily['Embedded Sans'].embedded, true);
    assert.equal(byFamily['Embedded Sans'].url, 'data:font/woff2');
    var library = assets.buildAssetLibrary(bp);
    var embedded = library.records.filter(function (r) {
      return r.kind === 'font' &&
        r.details.font_faces.some(function (f) {
          return f.family === 'Embedded Sans';
        });
    })[0];
    assert.equal(embedded.download_status, 'generated_css');
    assert.equal(embedded.details.font_faces[0].host_class,
      'embedded-data');
    var captureCode = read('extension/content/capture.js');
    assert.ok(!/\bfetch\s*\(/.test(captureCode),
      'capture never fetches an asset file');
  });

test('C4 tracking excluded with reason, hidden material stays',
  async function () {
    var bp = await captureAssetPage();
    var library = assets.buildAssetLibrary(bp);
    var tracker = library.excluded.filter(function (r) {
      return r.source_url.includes('tracker.example.invalid');
    })[0];
    assert.ok(tracker, 'tracker excluded, not dropped');
    assert.equal(tracker.exclusion.reason, 'tracking-pixel');
    var menu = byUrl(library.records, '/assets/menu-promo.jpg');
    assert.ok(menu, 'material hidden menu image stays');
    assert.ok(menu.details.visibility.includes('display-none'));
    assert.ok(menu.used_in.some(function (u) {
      return u.location === 'header';
    }), 'hidden menu usage located in header');

    var harnessLibrary = assets.buildAssetLibrary(
      harness.fabricatedAssetBlueprint());
    assert.deepEqual(
      harnessLibrary.excluded.map(function (r) {
        return r.exclusion.reason;
      }).sort(),
      ['hidden-decorative', 'tracking-pixel']);
    assert.ok(byUrl(harnessLibrary.records,
      'https://example.invalid/assets/menu-promo.jpg'));
  });

test('C5 cap truncates with limitation, inaccessible recorded',
  async function () {
    var bp = await captureAssetPage();
    var discovery = bp.capture_record.asset_discovery;
    assert.equal(discovery.cap.limit, 500);
    assert.equal(discovery.cap.hit, false);
    assert.ok(discovery.counts_by_kind.image >= 3);
    assert.ok(discovery.not_detected.some(function (entry) {
      return entry.kind === 'cross-origin-stylesheet-assets' &&
        entry.evidence === 'Not Detected';
    }), 'cross-origin stylesheet assets Not Detected with reason');

    var capped = assets.buildAssetLibrary(
      harness.fabricatedAssetBlueprint(), { max_assets: 5 });
    assert.equal(capped.records.length +
      capped.excluded.length, 5);
    assert.ok(capped.summary.truncated_count > 0);
    assert.equal(capped.summary.cap.hit, true);
    assert.ok(capped.limitations.some(function (line) {
      return line.includes('cap reached') &&
        line.includes('not silent');
    }), 'truncation carries a limitation');

    /* Capture-side cap: sightings beyond MAX_ASSETS are counted. */
    var loaded = loadCapture((function () {
      var document = stub.makeDocument([]);
      return { document: document,
        window: stub.makeWindow(document, {}) };
    })());
    var state = loaded.helpers.newState();
    for (var i = 0; i < loaded.helpers.MAX_ASSETS + 3; i++) {
      loaded.helpers.addAssetRef(state, null, {
        type: 'image', url: '/assets/cap-' + i + '.jpg',
        usage: 'image source', evidence: 'Source'
      });
    }
    assert.equal(state.assets.size, loaded.helpers.MAX_ASSETS);
    assert.equal(state.caps.assets.hit, true);
    assert.equal(state.caps.assets.count, 3);
  });

/* ---------------- Group D: normalization ---------------- */

test('D1 dedupe merges reuse, variants attach, query stays split',
  function () {
    var library = assets.buildAssetLibrary(
      harness.fabricatedAssetBlueprint());
    var logo = byUrl(library.records, '/assets/logo.svg');
    assert.deepEqual(logo.used_in.map(function (u) {
      return u.location;
    }).sort(), ['footer', 'header'],
      'same cleaned URL merges with every usage');
    var hero = byUrl(library.records,
      'https://example.invalid/assets/hero-1200.jpg');
    assert.equal(hero.variants.length, 3);
    assert.deepEqual(hero.variants.map(function (v) {
      return v.descriptor;
    }).sort(), ['1200w', '600w', '700w'],
      'variant descriptors preserved verbatim');
    var current = hero.variants.filter(function (v) {
      return v.current;
    });
    assert.equal(current.length, 1);
    assert.equal(current[0].descriptor, '1200w',
      'candidate current at capture is marked');
    var picture = hero.variants.filter(function (v) {
      return v.context === 'picture-source';
    })[0];
    assert.equal(picture.declared_type, 'image/webp');
    assert.equal(picture.media, '(max-width: 700px)');
    assert.ok(byUrl(library.records,
      'https://example.invalid/assets/query-variant.jpg?w=800'));
    assert.ok(byUrl(library.records,
      'https://example.invalid/assets/query-variant.jpg?w=1600'),
      'query-string variants stay distinct');
    assert.ok(hero.used_in.some(function (u) {
      return u.context === 'preload-image';
    }), 'preload sighting merges into the hero record');
  });

test('D2 usage locations and grouping cover header/hero/footer',
  function () {
    var library = assets.buildAssetLibrary(
      harness.fabricatedAssetBlueprint());
    var logo = byUrl(library.records, '/assets/logo.svg');
    assert.ok(library.groups.header.includes(logo.asset_id));
    assert.ok(library.groups.footer.includes(logo.asset_id));
    var hero = byUrl(library.records,
      'https://example.invalid/assets/hero-1200.jpg');
    assert.ok(library.groups.sections['Hero section']
      .includes(hero.asset_id));
    assert.ok(library.groups.page.includes(hero.asset_id),
      'preload usage groups under page');
    library.records.forEach(function (record) {
      record.used_in.forEach(function (usage) {
        assert.ok(['header', 'footer', 'section', 'page',
          'unknown'].includes(usage.location));
        if (usage.location === 'section') {
          assert.ok(usage.section_name,
            'section usage names the section');
        }
        if (usage.location === 'unknown') {
          assert.ok(usage.basis, 'unknown carries a reason');
        }
      });
    });
    assert.deepEqual(
      assets.groupAssetsByLocation(library.records),
      library.groups);
  });

test('D3 dimensions and format evidence labelled per field',
  function () {
    var library = assets.buildAssetLibrary(
      harness.fabricatedAssetBlueprint());
    var hero = byUrl(library.records,
      'https://example.invalid/assets/hero-1200.jpg');
    assert.equal(hero.intrinsic.evidence, 'Measured');
    assert.equal(hero.rendered.evidence, 'Measured');
    assert.equal(hero.file_type.value, 'jpg');
    assert.equal(hero.file_type.evidence, 'Inferred');
    assert.match(hero.file_type.basis, /extension/);
    var favicon = byUrl(library.records, '/favicon-32.png');
    assert.equal(favicon.file_type.evidence, 'Source',
      'declared type is Source');
    assert.equal(favicon.intrinsic.width, 32);
    assert.equal(favicon.intrinsic.evidence, 'Source',
      'declared sizes are Source, not Measured');
    var extensionless = byUrl(library.records,
      'https://example.invalid/assets/extensionless');
    assert.equal(extensionless.file_type.value, null);
    assert.equal(extensionless.file_type.evidence, 'Not Detected');
    var misleading = byUrl(library.records,
      'https://example.invalid/assets/misleading.jpg');
    assert.equal(misleading.file_type.value, 'webp',
      'declared type wins over misleading extension');
    assert.equal(misleading.file_type.evidence, 'Source');
    assert.match(misleading.mime_type.basis, /extension/);
    var og = byUrl(library.records,
      'https://example.invalid/assets/og-share.jpg');
    assert.deepEqual(og.stripped_parameters, ['token']);
    assert.equal(og.possibly_expired, true);
    assert.equal(og.rendered.evidence, 'Not Detected');
    assert.equal(og.file_size, null);
  });

test('D4 references resolve after normalization, excluded marked',
  function () {
    var bp = harness.fabricatedAssetBlueprint();
    var library = assets.applyAssetLibrary(bp);
    assert.deepEqual(assets.checkReferenceIntegrity(bp),
      { ok: true, errors: [] });
    var ids = {};
    bp.assets.forEach(function (r) { ids[r.asset_id] = true; });
    var excludedIds = {};
    bp.asset_library.excluded.forEach(function (r) {
      excludedIds[r.asset_id] = true;
    });
    var trackerComp = null;
    var heroImg = null;
    (function walk(comp) {
      if (comp.id === 'cmp-tracker') trackerComp = comp;
      if (comp.id === 'cmp-hero-img') heroImg = comp;
      (comp.children || []).forEach(walk);
    })(bp.pages[0].sections[0].root);
    assert.ok(!trackerComp.asset_refs,
      'excluded reference leaves asset_refs');
    assert.equal(trackerComp.asset_refs_excluded.length, 1);
    assert.ok(excludedIds[trackerComp.asset_refs_excluded[0]],
      'excluded reference resolves to the excluded list');
    heroImg.asset_refs.forEach(function (ref) {
      assert.ok(ids[ref], 'hero reference resolves: ' + ref);
    });
    assert.equal(heroImg.asset_refs.length, 1,
      'srcset/picture refs collapse to the primary record');
    var pseudo = bp.pages[0].sections[0].root.pseudo.before;
    assert.ok(ids[pseudo.asset_refs[0]],
      'pseudo reference resolves');
    assert.equal(bp.asset_library.total, library.records.length);
    assert.equal(bp.asset_library.excluded_count,
      library.excluded.length);

    var dangling = harness.assetCase('dangling-ref');
    assets.applyAssetLibrary(dangling);
    var integrity = assets.checkReferenceIntegrity(dangling);
    assert.equal(integrity.ok, false);
    assert.match(integrity.errors.join('; '), /asset-999/);

    /* Re-mapping is idempotent and preserves a recorded download. */
    var again = harness.fabricatedAssetBlueprint();
    assets.applyAssetLibrary(again);
    again.assets[0].download_status = 'downloaded';
    again.assets[0].download = { bytes: 1234,
      status: 'downloaded' };
    again.assets[0].file_size = 1234;
    var before = again.assets.length;
    assets.applyAssetLibrary(again);
    assert.equal(again.assets.length, before);
    assert.equal(again.assets[0].download_status, 'downloaded');
    assert.equal(again.assets[0].file_size, 1234);
    assert.deepEqual(assets.validateBlueprintAssets(again), []);
  });

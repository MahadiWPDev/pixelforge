'use strict';
/*
 * Phase 5 Groups E-H: classification with basis, provenance and
 * licence honesty, download status model, signed/stripped URL
 * labelling, Elementor destination instructions validated against
 * the runtime pack whitelist, CSS url() integration with
 * cross-references both ways, and the JSON/CSV manifest with
 * reference resolution. Fabricated data only; no asset file is
 * ever fetched and no download is attempted. LV only.
 */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..', '..');
var harness = require('./asset-harness');
var assets = require(path.join(ROOT, 'extension',
  'asset-library.js'));
var knowledge = require('./knowledge-harness');
var promptGen = require(path.join(ROOT, 'extension',
  'prompt-generator.js'));

function byUrl(records, url) {
  return records.filter(function (r) {
    return r.source_url === url;
  })[0];
}
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
function appliedBlueprint() {
  var bp = harness.fabricatedAssetBlueprint();
  assets.applyAssetLibrary(bp);
  return bp;
}

/* ---------------- Group E ---------------- */

test('E1 classification corpus with basis, ambiguous unclassified',
  function () {
    var bp = appliedBlueprint();
    var logo = byUrl(bp.assets, '/assets/logo.svg');
    assert.equal(logo.classification.value, 'logo');
    assert.equal(logo.classification.evidence, 'Inferred');
    assert.match(logo.classification.basis, /logo/);
    assert.match(logo.classification.basis, /header/);
    assert.equal(byUrl(bp.assets,
      'https://example.invalid/assets/demo-poster.jpg')
      .classification.value, 'poster');
    assert.equal(byUrl(bp.assets, '/favicon-32.png')
      .classification.value, 'favicon');
    assert.equal(byUrl(bp.assets,
      'https://example.invalid/assets/texture.png')
      .classification.value, 'background');
    assert.equal(byUrl(bp.assets,
      'https://example.invalid/assets/sparkle.png')
      .classification.value, 'decoration');
    assert.equal(byUrl(bp.assets, '/assets/sprite.svg#check')
      .classification.value, 'icon');
    assert.equal(byUrl(bp.assets,
      'https://example.invalid/fonts/fixture-sans.woff2')
      .classification.value, 'font');
    assert.equal(byUrl(bp.assets,
      'https://example.invalid/assets/hero-1200.jpg')
      .classification.value, 'foreground');
    bp.assets.forEach(function (record) {
      assert.ok(assets.CLASSIFICATIONS
        .includes(record.classification.value));
      assert.ok(record.classification.basis.length > 10,
        record.asset_id + ' basis named');
      if (record.classification.value !== 'unclassified') {
        assert.equal(record.classification.evidence, 'Inferred');
      }
    });
    /* Icon-size SVG and ambiguous image, direct corpus. */
    var iconSvg = assets.classifyAsset({
      kind: 'svg', contexts: ['inline-svg'], used_in: [],
      source_url: '', alt: null,
      rendered: { width: 24, height: 24 }, intrinsic: null,
      font_faces: [], svg_roles: [] });
    assert.equal(iconSvg.value, 'icon');
    assert.match(iconSvg.basis, /icon-size/);
    var ambiguous = assets.classifyAsset({
      kind: 'image', contexts: [], used_in: [
        { location: 'unknown', usage: 'image source' }],
      source_url: 'https://example.invalid/assets/mystery.png',
      alt: null, rendered: null, intrinsic: null,
      font_faces: [], svg_roles: [] });
    assert.equal(ambiguous.value, 'unclassified');
    assert.equal(ambiguous.evidence, 'Not Detected');
    assert.match(ambiguous.basis, /not guessed/);
  });

test('E2 provenance, third-party flags, licence never claimed',
  function () {
    var bp = appliedBlueprint();
    var team = byUrl(bp.assets,
      'https://cdn.example.invalid/photos/team.jpg');
    assert.equal(team.provenance.origin_class, 'cross-origin');
    assert.equal(team.provenance.hotlink_risk, true);
    assert.equal(team.provenance.third_party_host, true);
    assert.equal(team.provenance.host_category, 'cdn');
    assert.ok(team.provenance.warnings.some(function (w) {
      return /hotlink risk/.test(w);
    }));
    var hosted = byUrl(bp.assets,
      'https://fonts.gstatic.com/s/fixturesans/v1/fixture.woff2');
    assert.equal(hosted.provenance.host_category, 'hosted-font');
    var stock = assets.provenanceFor(
      'https://images.unsplash.com/photo-fabricated',
      harness.SOURCE_URL);
    assert.equal(stock.host_category, 'stock');
    assert.ok(stock.warnings.some(function (w) {
      return /stock licence is normally required/.test(w);
    }));
    var same = byUrl(bp.assets, '/assets/logo.svg');
    assert.equal(same.provenance.origin_class, 'same-origin');
    assert.equal(same.provenance.hotlink_risk, false);
    assert.equal(same.provenance.third_party_host, false);
    /* Licence honesty over records, manifest and CSV. */
    var manifest = assets.buildManifest(bp);
    var csv = assets.manifestToCsv(manifest);
    bp.assets.concat(bp.asset_library.excluded)
      .forEach(function (record) {
        assert.equal(record.provenance.licence_note,
          'unknown - confirm authorization');
        assert.equal(record.provenance.licence.status,
          'unknown');
      });
    [JSON.stringify(manifest), csv].forEach(function (text) {
      assert.ok(!/licen[cs]ed for reuse|free to use|royalty-free|rights granted/i
        .test(text), 'no licence or rights claim anywhere');
      assert.ok(text.includes('unknown - confirm authorization'));
    });
    /* Page-declared licence is Source text, not a right. */
    var declared = harness.fabricatedAssetBlueprint();
    declared.assets[1].licence_declared =
      'Fabricated page footer: images CC BY 4.0';
    var lib = assets.buildAssetLibrary(declared);
    var hero = byUrl(lib.records,
      'https://example.invalid/assets/hero-1200.jpg');
    assert.equal(hero.provenance.licence.status,
      'declared-by-page');
    assert.equal(hero.provenance.licence.evidence, 'Source');
    assert.match(hero.provenance.licence.basis,
      /does not by itself grant/);
    assert.equal(hero.provenance.licence_note,
      'unknown - confirm authorization');
    /* Validation rejects a licence claim and a missing
     * hotlink flag by name. */
    var claim = clone(team);
    claim.provenance.licence_note = 'free to use';
    assert.ok(assets.validateAssetRecord(claim, 'asset')
      .some(function (e) { return /licence_note claims/.test(e); }));
    var noFlag = clone(team);
    noFlag.provenance.hotlink_risk = false;
    assert.ok(assets.validateAssetRecord(noFlag, 'asset')
      .some(function (e) { return /hotlink risk flag/.test(e); }));
  });

test('E3 download status model and recorded transitions',
  function () {
    var bp = appliedBlueprint();
    var byStatus = {};
    bp.assets.forEach(function (r) {
      byStatus[r.download_status] = true;
      assert.ok(!r.download, 'discovery records no download');
    });
    assert.deepEqual(Object.keys(byStatus).sort(),
      ['external_embed', 'generated_css', 'inline_vector',
        'not_verified'],
      'discovery alone yields only the four honest statuses');
    var hero = byUrl(bp.assets,
      'https://example.invalid/assets/hero-1200.jpg');
    /* Downloaded only with user trigger + measured bytes. */
    var ok = assets.recordDownloadOutcome(hero, {
      result: 'downloaded', user_triggered: true, bytes: 12345,
      filename: 'hero-1200.jpg',
      attempted_at: '2026-12-10T00:00:00Z' });
    assert.equal(ok.ok, true);
    assert.equal(ok.record.download_status, 'downloaded');
    assert.equal(ok.record.file_size, 12345);
    assert.equal(hero.download_status, 'not_verified',
      'input record unchanged');
    assert.equal(assets.recordDownloadOutcome(hero, {
      result: 'downloaded', bytes: 10 }).ok, false,
      'no user trigger, no downloaded claim');
    assert.equal(assets.recordDownloadOutcome(hero, {
      result: 'downloaded', user_triggered: true }).ok, false,
      'no measured bytes, no downloaded claim');
    var check = assets.recordDownloadOutcome(hero, {
      result: 'downloadable', user_triggered: true });
    assert.equal(check.ok, true);
    assert.equal(check.record.file_size, null,
      'a check measures no file size');
    var restricted = assets.recordDownloadOutcome(hero, {
      result: 'restricted', user_triggered: true,
      error: 'fabricated CORS failure' });
    assert.equal(restricted.record.download_status, 'restricted');
    assert.equal(restricted.record.download.error,
      'fabricated CORS failure');
    assert.equal(assets.recordDownloadOutcome(hero, {
      result: 'missing', user_triggered: true }).ok, false,
      'missing without error detail refused');
    /* No-file statuses cannot become downloadable/downloaded. */
    ['generated_css', 'inline_vector', 'external_embed']
      .forEach(function (status) {
        var record = bp.assets.filter(function (r) {
          return r.download_status === status;
        })[0];
        assert.equal(assets.recordDownloadOutcome(record, {
          result: 'downloaded', user_triggered: true,
          bytes: 10 }).ok, false, status + ' has no file');
      });
    /* Validation: claims without records rejected by name. */
    ['downloadable', 'restricted', 'missing'].forEach(
      function (status) {
        var planted = clone(hero);
        planted.download_status = status;
        planted.download = null;
        assert.ok(assets.validateAssetRecord(planted, 'asset')
          .length > 0, status + ' without record rejected');
      });
    /* Re-map preserves a recorded outcome, resets a bare claim. */
    var remap = appliedBlueprint();
    var idx = remap.assets.findIndex(function (r) {
      return r.source_url.endsWith('hero-1200.jpg');
    });
    remap.assets[idx] = assets.recordDownloadOutcome(
      remap.assets[idx], { result: 'downloaded',
        user_triggered: true, bytes: 777 }).record;
    var relib = assets.buildAssetLibrary(remap);
    var rehero = byUrl(relib.records,
      'https://example.invalid/assets/hero-1200.jpg');
    assert.equal(rehero.download_status, 'downloaded');
    assert.equal(rehero.file_size, 777);
    remap.assets[idx].download = null;
    var reset = byUrl(assets.buildAssetLibrary(remap).records,
      'https://example.invalid/assets/hero-1200.jpg');
    assert.equal(reset.download_status, 'not_verified');
  });

test('E4 stripped URL labelled possibly expired end to end',
  function () {
    var bp = appliedBlueprint();
    var og = byUrl(bp.assets,
      'https://example.invalid/assets/og-share.jpg');
    assert.equal(og.possibly_expired, true);
    assert.deepEqual(og.stripped_parameters, ['token']);
    assert.ok(og.url_warnings.some(function (w) {
      return /possibly expired/.test(w) && /token/.test(w);
    }));
    var pattern = byUrl(bp.assets,
      'https://unknown.example.invalid/pattern.png');
    assert.equal(pattern.possibly_expired, true);
    assert.deepEqual(pattern.stripped_parameters, ['signature']);
    /* Download attempt warns and needs acknowledgement. */
    var refused = assets.recordDownloadOutcome(pattern, {
      result: 'downloadable', user_triggered: true });
    assert.equal(refused.ok, false);
    assert.ok(refused.errors.some(function (e) {
      return /possibly expired/.test(e);
    }));
    assert.ok(refused.warnings.some(function (w) {
      return /possibly expired/.test(w);
    }));
    assert.equal(assets.recordDownloadOutcome(pattern, {
      result: 'downloadable', user_triggered: true,
      possibly_expired_acknowledged: true }).ok, true);
    /* Record, manifest, CSV and prompt gap carry the label;
     * no stripped value appears anywhere. */
    var manifest = assets.buildManifest(bp);
    var entry = manifest.assets.filter(function (a) {
      return a.asset_id === pattern.asset_id;
    })[0];
    assert.equal(entry.possibly_expired, true);
    assert.ok(entry.url_warnings.some(function (w) {
      return /possibly expired/.test(w);
    }));
    var csv = assets.buildManifestCsv(bp);
    assert.ok(csv.includes(pattern.asset_id));
    assert.ok(/possibly expired/.test(csv));
    var lines = promptGen.gapBlockLines(
      { css: 'selector { background-image: ' +
          'url("https://unknown.example.invalid/pattern.png"); }',
        classification: { custom_css_gate: { state: 'available' } } },
      { custom_css: 'available' }, 'container',
      bp.css_translations.translations[0]);
    var text = lines.join('\n');
    assert.ok(text.includes(pattern.asset_id),
      'prompt gap names the asset id');
    assert.match(text, /possibly expired/);
    assert.match(text, /signature/);
    assert.ok(!/signature=/.test(text + csv +
      JSON.stringify(manifest)), 'stripped value never returns');
  });

/* ---------------- Group F ---------------- */

test('F1 destinations per kind validated against pack whitelist',
  function () {
    var pack = knowledge.loadRuntimePack();
    var whitelist = Object.keys(pack.widgets);
    var bp = harness.fabricatedAssetBlueprint();
    var lib = assets.buildAssetLibrary(bp, {
      widget_whitelist: whitelist,
      pack_version: pack.identity.pack_version });
    lib.records.forEach(function (record) {
      var target = record.suggested_elementor_target;
      assert.ok(target.instruction, record.asset_id);
      assert.notEqual(target.widget, 'html',
        'HTML widget never suggested');
      if (target.widget) {
        assert.ok(whitelist.includes(target.widget),
          target.widget + ' exists in the pack whitelist');
        assert.equal(target.widget_validation.status,
          'validated-against-pack');
      }
      target.also_widgets.forEach(function (slug) {
        assert.ok(whitelist.includes(slug));
      });
    });
    function dest(url) {
      return byUrl(lib.records, url).suggested_elementor_target;
    }
    var logo = dest('/assets/logo.svg');
    assert.equal(logo.widget, 'theme-site-logo');
    assert.match(logo.instruction, /Site Logo/);
    assert.match(logo.instruction, /Customizer > Site Identity/);
    var favicon = dest('/favicon-32.png');
    assert.equal(favicon.widget, null);
    assert.match(favicon.location, /Site Identity > Site Icon/);
    var poster = dest(
      'https://example.invalid/assets/demo-poster.jpg');
    assert.equal(poster.widget, 'video');
    assert.equal(poster.control, 'poster');
    var hero = dest('https://example.invalid/assets/hero-1200.jpg');
    assert.equal(hero.widget, 'image');
    assert.equal(hero.control, 'image');
    var texture = dest('https://example.invalid/assets/texture.png');
    assert.equal(texture.control, 'background_image');
    assert.match(texture.location, /container Style > Background/);
    var sprite = dest('/assets/sprite.svg#check');
    assert.equal(sprite.widget, 'icon');
    assert.equal(sprite.control, 'selected_icon');
    var font = dest(
      'https://example.invalid/fonts/fixture-sans.woff2');
    assert.match(font.location, /Custom Fonts/);
    var hosted = dest(
      'https://fonts.gstatic.com/s/fixturesans/v1/fixture.woff2');
    assert.match(hosted.instruction, /Do not download and rehost/);
    var embedded = dest('data:font/woff2');
    assert.match(embedded.instruction, /no file to download/);
    var mask = dest('https://example.invalid/assets/mask-shape.png');
    assert.equal(mask.control, 'custom_css_url_replacement');
    assert.match(mask.instruction, /Advanced > Custom CSS/);
    /* Mapper supplies the whitelist in production. */
    var mapper = require(path.join(ROOT, 'extension', 'mapper.js'));
    var mapped = harness.fabricatedAssetBlueprint();
    mapper.map(mapped, pack, knowledge.loadKnowledgeBase(), {});
    assert.ok(mapped.assets.some(function (r) {
      return r.suggested_elementor_target.widget_validation
        .status === 'validated-against-pack';
    }), 'mapper-validated destinations on the Blueprint');
  });

test('F2 rebuild instruction completeness, never hotlink',
  function () {
    var bp = appliedBlueprint();
    bp.assets.forEach(function (record) {
      var text = record.suggested_elementor_target.instruction;
      assert.match(text, /never hotlink/i, record.asset_id);
      assert.match(text, /alt text/i, record.asset_id);
      assert.match(text, /variant/i, record.asset_id);
      assert.match(text, /responsive/i, record.asset_id);
      assert.match(text, /Licence confirmation step/,
        record.asset_id);
      assert.match(text, /unknown - confirm authorization/,
        record.asset_id);
      assert.ok(!/hotlink the source(?! file;| file\.)/.test(text) ||
        /never hotlink/.test(text));
      assert.ok(!/use the HTML widget(?! is never)/.test(text) ||
        /never use the HTML widget|HTML widget is never/.test(text),
        record.asset_id + ' never instructs HTML widget use');
    });
    var hero = byUrl(bp.assets,
      'https://example.invalid/assets/hero-1200.jpg');
    assert.match(hero.suggested_elementor_target.instruction,
      /Upload your own copy to the target Media Library/);
    assert.match(hero.suggested_elementor_target.instruction,
      /600w/);
    assert.match(hero.suggested_elementor_target.instruction,
      /900x600/);
    assert.match(hero.suggested_elementor_target.instruction,
      /Hero product photo/);
    var team = byUrl(bp.assets,
      'https://cdn.example.invalid/photos/team.jpg');
    assert.match(team.suggested_elementor_target.instruction,
      /Hotlink risk/);
  });

/* ---------------- Group G ---------------- */

test('G1 CSS url labels become or merge into records', function () {
  var bp = appliedBlueprint();
  var texture = byUrl(bp.assets,
    'https://example.invalid/assets/texture.png');
  assert.deepEqual(texture.translation_refs, ['css-tr-1']);
  var cssUsage = texture.used_in.filter(function (u) {
    return u.context === 'css-url';
  })[0];
  assert.ok(cssUsage, 'merged record carries the CSS usage');
  assert.equal(cssUsage.translation_id, 'css-tr-1');
  assert.equal(cssUsage.decision_ref, 'dec-1');
  assert.equal(cssUsage.hierarchy_path,
    'Hero section > container');
  assert.equal(bp.assets.filter(function (r) {
    return r.source_url.endsWith('/assets/texture.png');
  }).length, 1, 'duplicate CSS/image URL merges once');
  var pattern = byUrl(bp.assets,
    'https://unknown.example.invalid/pattern.png');
  assert.ok(pattern, 'unknown-origin label became a record');
  assert.equal(pattern.provenance.origin_class, 'unknown');
  assert.equal(pattern.details.css_origin_class,
    'unknown-origin');
  assert.equal(pattern.provenance.hotlink_risk, true);
  assert.equal(bp.asset_library.css_url_labels_merged, 2);
  assert.equal(bp.asset_library.css_url_labels_pending, 0);
  assert.equal(bp.asset_library.css_unknown_origin_count, 1);
  /* Data-image label: payload never enters the record. */
  var dataBp = harness.fabricatedAssetBlueprint();
  dataBp.css_translations.translations[0].sanitization
    .url_labels.push({
      url: 'data:image/png;base64,FABRICATEDPAYLOAD',
      origin_class: 'data-image', origin: null,
      label: 'data-image reference',
      asset_reference: 'phase-5-asset-library',
      stripped_parameters: [] });
  var dataLib = assets.buildAssetLibrary(dataBp);
  var dataRecord = dataLib.records.filter(function (r) {
    return r.source_url === 'data:image/png' &&
      r.translation_refs.length;
  })[0];
  assert.ok(dataRecord, 'data-image label classified as record');
  assert.equal(dataRecord.download_status, 'generated_css');
  assert.ok(!JSON.stringify(dataLib)
    .includes('FABRICATEDPAYLOAD'), 'payload stripped');
});

test('G2 cross-references both ways, prompt gap shows asset id',
  function () {
    var bp = appliedBlueprint();
    var labels = bp.css_translations.translations[0]
      .sanitization.url_labels;
    labels.forEach(function (label) {
      assert.ok(label.asset_id, 'label stamped with asset id');
      assert.equal(label.asset_status, 'in-library');
      var record = bp.assets.filter(function (r) {
        return r.asset_id === label.asset_id;
      })[0];
      assert.ok(record, 'label resolves to a record');
      assert.ok(record.translation_refs.includes('css-tr-1'),
        'record names the translation back');
    });
    assert.deepEqual(
      bp.css_translations.translations[0].asset_refs.slice()
        .sort(),
      labels.map(function (l) { return l.asset_id; }).sort());
    assert.deepEqual(assets.validateBlueprintAssets(bp), []);
    var lines = promptGen.gapBlockLines(
      { css: 'selector { background-image: ' +
          'url("/assets/texture.png"); }',
        classification: { custom_css_gate: { state: 'available' } } },
      { custom_css: 'available' }, 'container',
      bp.css_translations.translations[0]);
    var text = lines.join('\n');
    labels.forEach(function (label) {
      assert.ok(text.includes(label.asset_id),
        'gap block shows ' + label.asset_id);
    });
    /* Planted dangling label reference fails by name. */
    var planted = clone(bp);
    planted.css_translations.translations[0].sanitization
      .url_labels[0].asset_id = 'asset-999';
    assert.ok(assets.validateBlueprintAssets(planted)
      .some(function (e) {
        return e.includes('asset-999') &&
          e.includes('resolves to no asset record');
      }));
    /* Re-mapping keeps the cross-references stable. */
    var before = labels.map(function (l) { return l.asset_id; });
    assets.applyAssetLibrary(bp);
    assert.deepEqual(bp.css_translations.translations[0]
      .sanitization.url_labels.map(function (l) {
        return l.asset_id;
      }), before, 'ids stable across re-map');
  });

/* ---------------- Group H ---------------- */

test('H1 manifest JSON complete, deterministic, counts match',
  function () {
    var bp = appliedBlueprint();
    var manifest = assets.buildManifest(bp);
    assert.equal(manifest.manifest_version, '1.0');
    assert.equal(manifest.capture_id,
      'pf-fabricated-asset-harness');
    assert.equal(manifest.source.url, harness.SOURCE_URL);
    assert.equal(manifest.assets.length, bp.assets.length);
    assert.equal(manifest.excluded.length,
      bp.asset_library.excluded.length);
    var ids = manifest.assets.map(function (a) {
      return a.asset_id;
    });
    assert.equal(new Set(ids).size, ids.length,
      'every record exactly once');
    assert.deepEqual(ids.slice().sort(function (a, b) {
      return Number(a.split('-')[1]) - Number(b.split('-')[1]);
    }), ids, 'deterministic asset-id ordering');
    assert.equal(manifest.summary.total, manifest.assets.length);
    var kindSum = Object.values(manifest.summary.counts_by_kind)
      .reduce(function (a, b) { return a + b; }, 0);
    assert.equal(kindSum, manifest.assets.length,
      'counts recomputed match');
    manifest.assets.forEach(function (entry) {
      ['asset_id', 'kind', 'classification', 'source_url',
        'used_in', 'variants', 'download_status', 'provenance',
        'licence_note', 'suggested_elementor_target', 'alt',
        'evidence', 'confidence'].forEach(function (field) {
        assert.ok(field in entry, entry.asset_id + ' ' + field);
      });
      assert.equal(entry.licence_note,
        'unknown - confirm authorization');
    });
    assert.ok(manifest.limitations.length > 0);
    assert.match(manifest.hotlink_warning, /Never hotlink/);
    /* Deterministic and derivable from an unmapped Blueprint
     * without mutating it. */
    assert.equal(JSON.stringify(assets.buildManifest(bp)),
      JSON.stringify(manifest));
    var raw = harness.fabricatedAssetBlueprint();
    var derived = assets.buildManifest(raw);
    assert.equal(derived.assets.length, manifest.assets.length);
    assert.ok(!raw.asset_library, 'input Blueprint not mutated');
    assert.ok(!/token=|signature=/.test(
      JSON.stringify(manifest)), 'no token values');
  });

function parseCsv(text) {
  var rows = [];
  var row = [];
  var cell = '';
  var quoted = false;
  for (var i = 0; i < text.length; i++) {
    var ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && text[i + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

test('H2 manifest CSV quoting round-trip, row count equals assets',
  function () {
    var bp = appliedBlueprint();
    var nasty = 'Comma, "quote" and\nnewline alt';
    bp.assets[1].alt = nasty;
    var manifest = assets.buildManifest(bp);
    var csv = assets.manifestToCsv(manifest);
    var rows = parseCsv(csv);
    assert.deepEqual(rows[0], assets.MANIFEST_CSV_COLUMNS);
    assert.equal(rows.length - 1, manifest.assets.length,
      'one row per asset');
    var altIndex = assets.MANIFEST_CSV_COLUMNS.indexOf('alt');
    var idIndex = assets.MANIFEST_CSV_COLUMNS.indexOf('asset_id');
    var nastyRow = rows.filter(function (r) {
      return r[idIndex] === bp.assets[1].asset_id;
    })[0];
    assert.equal(nastyRow[altIndex], nasty,
      'commas, quotes and newlines round-trip');
    var licenceIndex = assets.MANIFEST_CSV_COLUMNS
      .indexOf('licence_note');
    rows.slice(1).forEach(function (r) {
      assert.equal(r[licenceIndex],
        'unknown - confirm authorization');
      assert.equal(r.length, assets.MANIFEST_CSV_COLUMNS.length);
    });
    assert.equal(assets.buildManifestCsv(bp), csv);
  });

test('H3 reference resolution clean passes, planted fails by name',
  function () {
    var bp = appliedBlueprint();
    var clean = assets.checkReferenceResolution(bp, {
      prompt_text: 'Use asset-1 in the header and ' +
        bp.assets[4].asset_id + ' as the background.' });
    assert.equal(clean.ok, true, clean.errors.join('; '));
    assert.ok(clean.checked.component_refs > 0);
    assert.ok(clean.checked.translation_refs > 0);
    assert.ok(clean.checked.prompt_refs >= 2);
    assert.equal(clean.checked.manifest_assets, bp.assets.length);
    var plantedPrompt = assets.checkReferenceResolution(bp, {
      prompt_text: 'Use asset-999 here.' });
    assert.equal(plantedPrompt.ok, false);
    assert.ok(plantedPrompt.errors.some(function (e) {
      return e.includes('prompt asset reference asset-999');
    }));
    var planted = clone(bp);
    planted.css_translations.translations[0].sanitization
      .url_labels[0].asset_id = 'asset-998';
    var result = assets.checkReferenceResolution(planted);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(function (e) {
      return e.includes('asset-998') &&
        e.includes('no manifest entry');
    }));
    var dupManifest = assets.buildManifest(bp);
    dupManifest.assets.push(dupManifest.assets[0]);
    var dup = assets.checkReferenceResolution(bp, {
      manifest: dupManifest });
    assert.equal(dup.ok, false);
    assert.ok(dup.errors.some(function (e) {
      return /more than once/.test(e);
    }));
  });

test('E-H core stays pure and manifest/version untouched',
  function () {
    var source = fs.readFileSync(path.join(ROOT, 'extension',
      'asset-library.js'), 'utf8');
    assert.ok(!/\bfetch\s*\(|XMLHttpRequest|chrome\./.test(source),
      'no fetch/XHR/chrome in the pure core');
    var manifest = JSON.parse(fs.readFileSync(path.join(ROOT,
      'extension', 'manifest.json'), 'utf8'));
    assert.equal(manifest.version_name, '0.0.02');
    assert.deepEqual(manifest.permissions.slice().sort(),
      ['activeTab', 'debugger', 'scripting', 'storage']);
  });

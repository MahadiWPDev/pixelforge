# PixelForge Phase 5 - Detailed To-Do List (Asset Library)

Scope: Phase 5 of the PixelForge Complete Plan v4 (section 35,
Part XI sections 20-22, section 3.4, export part 12 in section 15,
QA section 24.4), worked against the Phase 0 audit
(`docs/phase-0-audit.md`, gap G3 core, G7 asset-reference
remainder, G11 export-QA asset remainder) and the Phase 4
close-out (`docs/phase-4-closeout.md`, Phase 5 handoff contract:
labelled `url()` references in `sanitization.url_labels`, nothing
downloaded, no URL rewritten). This phase builds the Asset
Library: every discoverable image, background, video poster,
icon, font file and labelled CSS `url()` reference collected
with source URL, usage location, dimensions, format, alt text,
evidence and confidence, deduplicated with responsive variants,
classified with provenance and licence honesty, mapped to a
rebuild destination instruction, and exported as a mapping
manifest (JSON and CSV). Downloads are explicit and
user-triggered only, with accurate recorded status.

Working rule for this list (owner instruction): slow, detailed,
step by step. An item is ticked only after its **Verify** step
has actually been run and passed. Items are worked in order;
earlier groups unblock later ones. Sub-bullets under an item are
part of that item, not separate items. Owner auto-continue order
(2026-12-10): this phase starts when the previous finishes;
owner decisions at the end of this file are taken on their
recommended defaults, recorded as taken, and reported, not
waited on.

Phase 5 pass criteria (v4 section 35), the bar every group
serves:

- Download status is accurate.
- Original URLs and usage locations are preserved.
- Every asset in the guide has a manifest entry.

## Hard rules (apply to every item below)

- No silent downloading. Capture, mapping, prompt generation and
  manifest export never fetch an asset file. A download happens
  only from an explicit user click on a per-asset or bulk
  download control, is recorded with its real outcome, and a
  file is never claimed downloaded when it was only discovered
  (v4 3.4, 21, 41).
- Copyright and licence honesty: provenance is recorded (origin
  class, same/cross origin, host), rights are never claimed,
  third-party and hotlink risks are flagged on the record, in
  the manifest and in the prompt. The builder is told to confirm
  they are authorized to reuse each file and to upload their own
  copy to the target Media Library instead of hotlinking the
  source (v4 21).
- No bypassing hotlink protection, paywalls, authentication or
  access controls. Cross-origin assets that cannot be inspected
  or fetched under normal browser permissions are recorded
  restricted or Not Detected with the reason, never retried
  silently or fetched through a side channel. No fetching
  arbitrary internal/private network addresses; download URLs
  are http/https only and private/loopback/link-local hosts are
  refused before any request (v4 21).
- Token-bearing URL parameters are stripped everywhere, as in
  earlier phases; stripped parameters never come back in a
  manifest entry, a download URL or a prompt line. Signed URLs
  whose signature was stripped are labelled as possibly expired
  or restricted rather than presented as working originals.
- Downloaded bytes are validated, never trusted by extension:
  content type and magic bytes are checked against the claimed
  kind, SVG is sanitized before being offered as a reusable
  local asset (no script, event handlers, foreignObject or
  javascript: URLs), downloaded scripts are never executed, and
  original bytes are preserved without upscale or conversion
  (v4 21).
- Evidence labels and confidence apply to asset claims too:
  DOM attributes are Source, rendered/intrinsic dimensions and
  currentSrc are Measured, format-from-extension, classification
  and destination mapping are Inferred with the basis named,
  uninspectable values are Not Detected with a reason. File size
  is recorded only when actually measured (download response or
  a recorded header), never estimated.
- Screenshot bytes stay separate from the Asset Library.
  Screenshots are visual references in IndexedDB (Phase 1/2);
  they are never listed as page assets and asset downloads never
  include them.
- Never read input values, passwords, cookies, tokens or hidden
  secrets. No form submission, login, purchase or synthetic-click
  automation beyond the existing auto-menu toggle exception;
  this phase does not widen it. Asset discovery reads attributes
  and computed styles only; it never starts media playback.
- Tests run only on local fixtures and fabricated data, never on
  a client live site, and never fetch a real third-party asset.
- Extension version stays **0.0.02** (`0.0.2` /
  `version_name 0.0.02`). Manifest permissions unchanged; if a
  permission seems required, stop on that item and report
  instead of changing the manifest.
- Nothing is claimed Chrome-verified (CV) unless it actually ran
  in real Chrome. Local syntax checks and Node tests are LV. The
  combined owner Chrome session (Steps 1-64) is still pending,
  so every module this phase touches starts as LV.
- Do not touch `plugin/` (frozen) or `knowledge-pack/` contents
  (read only). No GitHub push; the parent agent handles push
  and zip.
- Standard capture and export stay useful with no download ever
  attempted: the library, manifest and prompt asset mapping are
  complete from discovery evidence alone, with honest
  `not_verified` statuses.

## Where asset handling stands today (evidence for this list)

Read from the code at list-writing time; this is the base
Phase 5 builds on, not a rebuild target.

- Capture already collects a deduplicated flat list in
  `extension/content/capture.js`: `addAssetRef()` records image
  `src`/`currentSrc`, srcset and picture-source candidates,
  video source and poster, computed `background-image` URLs,
  pseudo-element backgrounds, withheld inline SVG references and
  font family names into `state.assets`, each with type, cleaned
  URL, alt where present, context, usage text, component id
  where known and an evidence label. `resolveAssetRefs()` stamps
  `asset-N` ids and resolves component and pseudo `asset_refs`
  to those ids, so per-component asset references exist (K3).
- Component media records are richer than the asset list:
  `comp.media` carries src/current_src, srcset candidates,
  sizes, picture sources, loading, intrinsic and rendered
  dimensions for images; sources, poster, playback attribute
  presence and intrinsic/rendered size for video; viewBox,
  intrinsic/rendered size, role and safe markup or a withheld
  reference for inline SVG; record-only iframe data. The asset
  list does not yet carry dimensions, variants as one record,
  format, file size, classification or destination.
- Fonts: `blueprint.fonts` (Group L5) records families, weights,
  styles, occurrences, fallback stacks, declared `@font-face`
  rules with `src_urls` (cleaned, capped, embedded data fonts
  flagged), stylesheet links, `document.fonts` entries and
  source classification. No font file is downloaded and font
  file URLs are not asset records yet. Font family names also
  appear as flat `{type: 'font', family}` asset entries.
- Phase 4 hands over labelled CSS `url()` references:
  `sanitization.url_labels` on each translation record carries
  cleaned `url`, `origin_class`, `origin`, human `label`,
  `asset_reference: "phase-5-asset-library"` and
  `stripped_parameters`. The prompt surfaces unknown-origin
  labels per gap block. No manifest entry exists for them yet,
  and no URL was rewritten to a target asset.
- Not yet discovered as assets: favicon and touch icons
  (`link rel=icon`), Open Graph / Twitter card images, external
  SVG sprite `<use>` references, `mask-image` and
  `border-image` URLs, `list-style-image`, cursor URLs, image
  inputs, `embed`/`object` media, preload image links, and
  icon-font files behind declared `@font-face` rules.
- No download status exists anywhere: no `downloadable`,
  `downloaded`, `restricted`, `missing`, `generated_css`,
  `inline_vector`, `external_embed` or `not_verified` values
  (v4 3.4), no download or bulk download control, no manifest
  export (JSON or CSV), no asset grouping by header/footer/
  section in any UI, and the prompt has no asset mapping
  section (export part 12 is absent; only per-gap url labels
  mention assets).
- Storage: Blueprint and screenshot bytes live in IndexedDB via
  `extension/capture-store.js` (stores `blueprints` and
  `screenshots`); downloaded Blueprint JSON carries screenshot
  metadata, not bytes. The service worker validates Blueprint
  shape before storage, including that `assets` is an array;
  the schema `$defs/asset` requires only `type` and allows
  additional properties, so asset records are unvalidated in
  substance.
- Privacy: `trackedUrl()` and the Phase 4 URL labelling already
  strip token-bearing query and fragment parameters before any
  asset URL is recorded; `capture-qa.js` scans `assets[].url`
  for token leaks. Any new discovery path must go through the
  same cleaning.
- Test baseline at phase start: 472 tests passing
  (`node --test "tests/**/*.test.js"`), independently
  re-verified before this list was written.

## Fenced out of Phase 5 (later phases, do not build here)

- Phase 6: the 19-part export structure, separate Header and
  Footer guide files, and final Asset Library export packaging.
  Phase 5 delivers the library, manifest data and an interim
  prompt asset mapping section; it does not restructure the
  export.
- Phase 7: real-site validation of asset discovery and
  downloads on authorized sites.
- Phase 8: hardening, permission-model changes, release and
  Chrome Web Store decisions, automated export QA beyond the
  asset checks added here.
- Deferred (v4 section 39): WordPress companion plugin, Media
  Library import, automatic page building, Novamira
  integration. Destination instructions tell the builder what
  to upload where; nothing uploads anything.
- Device View preview: deferred by the owner pending his own
  detailed plan; untouched here.

---

## Group A - Test foundation (closes: G3 test base)

### [x] A1. Fabricated asset harness
- `tests/capture/asset-harness.js`: fabricated Blueprints with
  header/footer/sections, image/video/svg/font/background
  components, srcset variants, reused assets, cross-origin and
  data-URI assets, CSS translation url labels, tracking-pixel
  and hidden-image cases, token-bearing URLs.
- Verify: harness loads in Node; a smoke test builds a library
  input from it without throwing.
- Evidence: Done 2026-12-10 (LV, Batch 1): tests/capture/asset-harness.js fabricated rich-media Blueprint; phase5-groups-a-d.test.js A1 smoke + no token values.

### [x] A2. Asset fixture pages
- Local fixtures under `tests/fixtures/`: rich media page
  (img/srcset/picture/video poster/inline svg/background/
  pseudo background), favicon + og:image + sprite use page,
  font-face page, tracking/hidden asset page. Fixtures use
  local or data URLs only; no external fetch in tests.
- Verify: fixtures listed in `tests/fixtures/README.md` and
  index; fixture test asserts the files exist and parse.
- Evidence: Done 2026-12-10 (LV): assets-rich-media/head-metadata/font-face/tracking-hidden fixtures + assets-sprite.svg, README/index rows, fixtures.test.js markers, local/data URLs only.

### [x] A3. Baseline asset snapshot
- Record today's flat asset list shape from a fabricated
  capture as a baseline JSON so Phase 5 changes are deliberate
  and reviewable.
- Verify: baseline test passes against the recorded file;
  regenerating requires an explicit recorded reason.
- Evidence: Done 2026-12-10 (LV): tests/capture/asset-baseline.json records the 38-entry flat shape with recorded reason and regenerate-only-with-reason rule.

### [x] A4. Validation-status rows
- Add Phase 5 module rows to `docs/validation-status.md`,
  starting LV.
- Verify: rows present; no CV claim anywhere in the new rows.
- Evidence: Done 2026-12-10 (LV): validation-status.md Phase 5 rows for asset-library, discovery, schema/store validation and fixtures, all LV, no CV claim.

## Group B - Asset record model (closes: G3 records, G7 remainder)

### [x] B1. Asset library module
- New pure module `extension/asset-library.js`
  (`PixelForgeAssets`), same loading pattern as
  `css-translation.js`: global in popup/pill injection stack,
  `require` fallback in Node. No DOM, no fetch, no storage in
  the pure core.
- Verify: `node --check` passes; Node require exposes the API;
  module contains no fetch/XMLHttpRequest/chrome references
  (grep test).
- Evidence: Done 2026-12-10 (LV): extension/asset-library.js pure core (global + require fallback), wired in popup.html, service-worker importScripts and PF_INJECT_PROMPT_STACK before css-translation/mapper; grep test proves no fetch/XHR/chrome/DOM; manifest version/permissions unchanged.

### [x] B2. Record shape
- One record per deduplicated asset: `asset_id`, `kind`
  (image/video/svg/font/icon/background/poster/embed),
  `source_url` (cleaned), `resolved_url` where different,
  `file_type` + `mime_type` with evidence, `intrinsic` and
  `rendered` dimensions, `file_size` (null unless measured),
  `alt`, `used_in[]` (location, section name, component id,
  usage, context), `classification`
  (foreground/background/logo/favicon/poster/icon/font/
  decoration), `variants[]`, `download_status`,
  `download` record when attempted, `provenance`
  (origin class, host, hotlink risk, licence note),
  `suggested_elementor_target`, `evidence`, `confidence`.
- Verify: unit tests over fabricated inputs assert every field
  present or honestly null/Not Detected; no invented values.
- Evidence: Done 2026-12-10 (LV): full record shape with evidence/confidence per field, file_size null unless measured download, classification/destination honest placeholders for Groups E/F.

### [x] B3. Schema and Blueprint field
- Tighten `$defs/asset` in `schemas/blueprint.schema.json` to
  the B2 shape (additive under schema_version 1.0; old flat
  records still validate), document in `schemas/README.md`.
  `blueprint.assets` carries library records after mapping;
  `blueprint.asset_library` summary (status, counts by kind
  and status, evidence) added beside it.
- Verify: schema tests validate new, old and malformed asset
  shapes; malformed status values are rejected.
- Evidence: Done 2026-12-10 (LV): assetFlat/assetRecord union + asset_library summary in blueprint.schema.json (additive, schema_version 1.0), schemas README section, old flat and malformed-status schema tests, mapper.map carries library records.

### [x] B4. Store and service-worker validation
- Reject a `downloaded` claim without a download record,
  token-bearing asset URLs, and asset references that resolve
  to no record, at capture-store and service-worker validation.
- Verify: planted violations are rejected by name in tests;
  clean Blueprints still store.
- Evidence: Done 2026-12-10 (LV): capture-store and service-worker validation reject downloaded-without-record, token-bearing URLs, malformed kind/status/classification, duplicate ids, summary mismatch and dangling references by name; clean Blueprints still store.

## Group C - Discovery completion (closes: G3 discovery, v4 20)

### [x] C1. Head and metadata assets
- Capture favicon/touch icons (`link rel` icon variants with
  sizes/type), `og:image` and `twitter:image` meta, preload
  image links, as asset entries with Source evidence and
  header/page usage. Token cleaning via `trackedUrl()`.
- Verify: fixture test records each kind with cleaned URL and
  usage; token-bearing og URL is stripped and labelled.
- Evidence: Done 2026-12-10 (LV): favicon/touch/mask icons, og/twitter images, preload image + imagesrcset with Source evidence, sizes/type, token stripping with names recorded.

### [x] C2. Sprite, mask, border and list assets
- External SVG `<use href>` sprite references, computed
  `mask-image`, `border-image-source` and `list-style-image`
  URLs, image inputs and `embed`/`object` media recorded with
  context and component linkage.
- Verify: fixture tests per kind; data-URI and gradient values
  are classified, not recorded as downloadable files.
- Evidence: Done 2026-12-10 (LV): sprite use, mask/border/list/cursor URLs, image input (value never read), embed/object/iframe, gradient/data classification, context + component linkage.

### [x] C3. Font file assets
- Declared `@font-face` `src_urls` become font asset records
  linked to family/weight/style; embedded data fonts recorded
  as generated/inline with no download offer; Google Fonts and
  icon-font hosts classified in provenance.
- Verify: font fixture yields font records with family linkage;
  no font file is fetched during capture (grep + test).
- Evidence: Done 2026-12-10 (LV): declared @font-face files linked to family/weight/style, embedded data font inline with no download offer, google-fonts/icon-font/self-hosted/external host classes, no fetch in capture.

### [x] C4. Tracking and hidden asset honesty
- 1x1, zero-size and hidden images classified as tracking or
  hidden decorative: excluded from the library proper, recorded
  in an excluded list with reason and count, never silently
  dropped (decision D5). Material hidden assets (e.g. menu
  imagery) stay included with visibility noted.
- Verify: tracking fixture produces excluded records with
  reasons; a hidden-but-material case stays in the library.
- Evidence: Done 2026-12-10 (LV): hidden-subtree scan (cap 50/root, sources only) keeps material hidden imagery with visibility reason; tracking/hidden-decorative excluded with reasons in the library, never silently dropped.

### [x] C5. Discovery caps and failure honesty
- Asset count cap with recorded truncation, per-kind counts,
  and Not Detected records where discovery could not inspect
  (cross-origin stylesheet backgrounds, closed shadow content).
- Verify: cap test truncates with a limitation; inaccessible
  cases carry Not Detected reasons, not silence.
- Evidence: Done 2026-12-10 (LV): 500-record discovery cap with truncation count + aggregate limitation, capture_record.asset_discovery per-kind counts and Not Detected records (cross-origin stylesheet, possible closed shadow, pseudo/hidden-subtree backgrounds).

## Group D - Normalization, dedupe, usage (closes: G3 records)

### [x] D1. Deduplication and variants
- Same cleaned URL across contexts merges into one record with
  all usages; srcset/picture candidates attach as `variants[]`
  of the primary image record with descriptors, sizes and
  which candidate was current at capture; query-string variants
  of one file stay distinct unless identical after cleaning.
- Verify: reuse and srcset harness cases merge exactly as
  specified; variant descriptors preserved verbatim.
- Evidence: Done 2026-12-10 (LV): dedupe by cleaned/resolved URL merges reuse across header/hero/footer/preload, srcset/picture candidates attach as variants with descriptor/sizes/media/declared type/current, query variants stay split.

### [x] D2. Usage locations and grouping
- Every record's `used_in[]` names header, footer or section
  (descriptive section name), component id and usage text;
  library grouping by header/footer/section derived from
  usages; reused assets list every location.
- Verify: grouping test over header+hero+footer reuse;
  no record lacks a usage location or an honest unknown.
- Evidence: Done 2026-12-10 (LV): used_in locations header/footer/section/page/unknown with section names and component ids; grouping by header/footer/section/page recorded in asset_library.groups.

### [x] D3. Dimensions and format evidence
- Intrinsic from natural/video/viewBox size (Measured),
  rendered from bbox (Measured), format/MIME from declared
  type (Source) or extension (Inferred, basis named) or
  Not Detected; file size null until measured.
- Verify: tests assert evidence labels per field; extensionless
  and misleading-extension URLs are labelled honestly.
- Evidence: Done 2026-12-10 (LV): intrinsic Measured, declared sizes Source, rendered Measured, declared type Source over misleading extension, extension format Inferred, extensionless Not Detected, stripped-parameter possibly-expired label.

### [x] D4. Component reference integrity
- Component and pseudo `asset_refs` resolve to library ids
  after normalization; references to excluded tracking assets
  are marked excluded, not dangling.
- Verify: integrity test walks a fabricated Blueprint and
  resolves every reference; planted dangling ref fails by name.
- Evidence: Done 2026-12-10 (LV): component/pseudo references remap to library ids, excluded references marked asset_refs_excluded, dangling references fail validation by name, re-mapping idempotent with recorded download preserved.

## Group E - Classification, provenance, status (closes: G3, v4 21)

### [x] E1. Classification with basis
- Foreground/background/logo/favicon/poster/icon/font/
  decoration classification from context, role signals and
  location, each Inferred with basis named; ambiguous cases
  stay unclassified with reason rather than guessed.
- Verify: classification corpus tests incl. logo-in-header,
  poster, icon-size svg, ambiguous image.
- Evidence: Done 2026-12-10 (LV, Batch 2): classifyAsset in asset-library.js, every classification Inferred with signals named (logo-in-header/footer, favicon, poster, background, decoration pseudo/border/cursor/gradient, icon incl. icon-size SVG and sprite, font, foreground), ambiguous stays unclassified Not Detected with reason; corpus tests in phase5-groups-e-h.test.js.

### [x] E2. Provenance and licence honesty
- Origin class (same-origin/cross-origin/data/inline/unknown),
  host, hotlink risk flag for cross-origin, licence field
  always `unknown - confirm authorization` unless the page
  itself declares otherwise (recorded as Source); third-party
  stock/CDN hosts flagged.
- Verify: provenance tests; no record claims a licence or
  rights anywhere (grep over generated manifest and prompt).
- Evidence: Done 2026-12-10 (LV): provenance origin/host/hotlink/third_party_host/host_category (stock/cdn/hosted-font/embed-host) with warnings; licence_note always unknown - confirm authorization, page-declared licence recorded as Source text under provenance.licence without upgrading the note; validation rejects licence claims and cross-origin without hotlink flag; grep over manifest+CSV proves no rights claim.

### [x] E3. Download status model
- Statuses exactly per v4 3.4: `downloadable`, `downloaded`,
  `restricted`, `missing`, `generated_css`, `inline_vector`,
  `external_embed`, `not_verified`. Discovery alone yields
  `not_verified` (remote), `generated_css` (CSS-generated),
  `inline_vector` (inline SVG), `external_embed` (iframe/embed
  media); `downloadable` only after a recorded successful
  user-triggered check or download; failures record
  `restricted`/`missing` with error detail.
- Verify: status transition tests; no path sets `downloaded`
  without a download record (B4 enforced).
- Evidence: Done 2026-12-10 (LV): initialDownloadStatus discovery-only four statuses; recordDownloadOutcome records downloaded (user-triggered + measured bytes), downloadable (recorded check), restricted/missing (error detail required), refuses non-user-triggered and no-file statuses; re-map preserves recorded outcomes and resets bare claims; validation rejects claims without records.

### [x] E4. Signed and stripped URL labelling
- Assets whose token/signature parameters were stripped are
  labelled possibly-expired with stripped parameter names
  recorded; download attempts on them warn before fetching.
- Verify: token URL case carries the label end to end
  (record, manifest, prompt) with no token value anywhere.

## Group F - Elementor destination mapping (closes: G3 mapping)
- Evidence: Done 2026-12-10 (LV): possibly_expired + stripped names + url_warnings on record, manifest entry, CSV and prompt gap block; downloadWarnings names the label and recordDownloadOutcome requires possibly_expired_acknowledged before recording downloadable/downloaded; no stripped value anywhere (tested).

### [x] F1. Destination instructions per kind
- Each record gets `suggested_elementor_target`: instruction
  text plus widget/control where applicable (Image widget,
  container background, Site Logo / header logo, Site Icon
  favicon, Video widget poster, Icon widget / SVG upload,
  custom font install note, CSS background replacement).
  Widget names validated against the pack whitelist; HTML
  widget never suggested.
- Verify: destination corpus tests; every named widget exists
  in the whitelist; favicon/font instructions name the correct
  WordPress/Elementor location.
- Evidence: Done 2026-12-10 (LV): destinationFor per kind/classification (Image, container background_image, Site Logo theme-site-logo + Image fallback, Site Icon favicon location, Video poster/hosted_url, Icon selected_icon incl. sprite extraction, Custom Fonts/Custom Icons/hosted-font enqueue, CSS url() replacement for mask/border/list/cursor/pseudo gaps, Button link for PDF, provider Video embed); mapper passes pack whitelist, widget_validation recorded per record, HTML widget never suggested and validation rejects it.

### [x] F2. Rebuild instruction completeness
- Instruction states: upload own copy to Media Library (never
  hotlink), set alt text, choose variant by rendered size,
  responsive variant guidance, and licence confirmation step.
- Verify: instruction text tests assert each element present;
  no instruction tells the builder to hotlink the source.

## Group G - CSS url() integration (closes: Phase 4 handoff)
- Evidence: Done 2026-12-10 (LV): every instruction carries upload-own-copy to Media Library, never hotlink, alt text (recorded alt quoted where present), variant choice by rendered size with responsive guidance, licence confirmation step, plus possibly-expired and hotlink-risk lines where they apply; completeness asserted over all harness records.

### [x] G1. Labelled references become records
- Every `sanitization.url_labels` entry from CSS translations
  becomes or merges into a library record with usage locations
  from translation record id, decision reference and hierarchy
  path; unknown-origin stays explicit; stripped parameters
  never return.
- Verify: fabricated translation labels produce records with
  full usage linkage; duplicate CSS/image URL merges once.
- Evidence: Done 2026-12-10 (LV): sanitization.url_labels collected as css-url observations merging by cleaned/resolved URL (texture merges once, unknown-origin pattern becomes its own record with origin unknown preserved), usage carries translation_id/decision_ref/hierarchy_path, data-image payload stripped to media type, summary css_url_labels_merged/pending 0/css_unknown_origin_count.

### [x] G2. Cross-references both ways
- Translation records and prompt gap blocks name the asset id;
  asset records name the translation records that reference
  them. Data-image and generated references classified, not
  offered for download.
- Verify: cross-reference test resolves ids in both
  directions; prompt gap block shows the asset id.

## Group H - Manifest export (closes: G3 manifest, v4 22)
- Evidence: Done 2026-12-10 (LV): applyAssetLibrary stamps label asset_id/asset_status and translation asset_refs; records carry translation_refs + details.css_references; prompt gap blocks name the asset id, origin class and possibly-expired label; dangling label reference rejected by name; ids stable across re-map; data/generated references classified generated_css, not offered for download.

### [x] H1. Manifest JSON
- `buildManifest(blueprint)` in the pure module: schema
  version, source URL, capture id, generated-from evidence,
  assets with ids, URLs, type, dimensions, used_in, target,
  status, alt, variants, provenance and licence note, excluded
  list, summary counts, limitations. Deterministic ordering.
- Verify: manifest snapshot test; every library record appears
  exactly once; no token values; counts recomputed match.
- Evidence: Done 2026-12-10 (LV): buildManifest(blueprint, opts) pure and deterministic (no timestamp), manifest_version 1.0, source/capture id/generated-from evidence, sorted assets with classification/URLs/dimensions/used_in/variants/target/status/alt/provenance/licence note/warnings/translation_refs, excluded list, recomputed summary counts, limitations, hotlink warning; snapshot/determinism/no-token tests; derives without mutating an unmapped Blueprint.

### [x] H2. Manifest CSV
- CSV serializer with proper quoting/escaping, one row per
  asset, stable columns mirroring the JSON essentials.
- Verify: CSV round-trip test with commas, quotes and newlines
  in alt/usage text; row count equals asset count.
- Evidence: Done 2026-12-10 (LV): manifestToCsv/buildManifestCsv with MANIFEST_CSV_COLUMNS stable columns, RFC-style quoting, one row per library asset; round-trip test with commas/quotes/newline in alt, row count equals asset count, licence note on every row.

### [x] H3. Reference resolution check
- Every asset reference in the prompt and Blueprint resolves
  to a manifest entry (v4 24.4); unresolved references are a
  named QA failure, not a silent gap.
- Verify: planted unresolved reference fails by name; clean
  corpus passes.
- Evidence: Done 2026-12-10 (LV): checkReferenceResolution(blueprint, {manifest, prompt_text}) resolves component/pseudo/variant/translation/grouping/prompt references to manifest entries, duplicate manifest entries and planted unresolved references fail by name, clean corpus passes with checked counts.

## Group I - User-triggered downloads (closes: G3 download, v4 21)

### [x] I1. Download safety core (pure)
- URL gate: http/https only, private/loopback/link-local/
  metadata hosts refused, token parameters refused, filename
  sanitization with kind-correct extension, size cap, content
  validation by magic bytes and declared type, SVG sanitizer
  (strip script/handlers/foreignObject/javascript: URLs).
- Verify: hostile corpus tests (private IP, localhost,
  metadata host, token URL, HTML-as-jpg, scripted SVG) all
  refused or sanitized with reasons; valid samples pass.

- Evidence: Done 2026-12-10 (LV, Batch 3): validateDownloadUrl/isPrivateOrReservedHost (private/loopback/link-local/metadata/CGNAT/documentation, IPv4-mapped IPv6, single-label and .local/.internal hosts, token params, userinfo, non-http schemes refused), sanitizeDownloadFilename with kind-correct extension, detectFileType magic bytes (HTML/script detected to refuse), validateDownloadBytes (cap 50 MiB, kind/claimed/declared-type match), sanitizeSvg (script/handlers/foreignObject/javascript URLs/external refs/doctype entities stripped, removals named); hostile corpus in phase5-groups-i-l.test.js.

### [x] I2. Per-asset download (popup)
- Explicit per-asset Download button: fetch with credentials
  omitted, validate bytes (I1), save via browser download,
  record outcome (status, bytes, measured file size, error)
  onto the stored Blueprint. Cross-origin failure records
  `restricted` with the real error; no retry loop, no bypass.
- Verify: Node tests over the fetch/save seam with fabricated
  responses (success, CORS failure, 404, wrong type, oversize);
  status recorded accurately in each case. Real-browser
  behaviour stays LV until the owner session.

- Evidence: Done 2026-12-10 (LV): downloadAsset orchestration over injected requestBytes/saveFile seams (exactly one request, credentials omit passed to seam, redirect final URL re-gated, byte validation before save, outcome recorded via recordDownloadOutcome with measured bytes/filename or real error as restricted/missing, no retry/bypass, possibly-expired acknowledgement required before request, no-file statuses refused unrecorded); popup seam fetches credentials omitted + no-referrer with streaming cap and saves via blob anchor. Fabricated seam tests: success, CORS throw, 404, 403, wrong type, oversize, redirect-to-private, save failure. Real-browser behaviour LV only.

### [x] I3. Bulk download (popup)
- Explicit Bulk Download button: same-origin `not_verified`/
  `downloadable` assets only (decision D2), sequential with
  progress and cancel, per-file recorded outcomes, licence
  warning shown before starting. Cross-origin assets are
  listed as skipped with reason, downloadable individually.
- Verify: fabricated bulk run records per-file outcomes,
  cancel stops cleanly, skipped cross-origin list is honest.

- Evidence: Done 2026-12-10 (LV): planBulkDownload same-origin not_verified/downloadable only, cross-origin/possibly-expired/downloaded/restricted/missing/no-file skipped with named reasons; bulkDownloadAssets sequential with progress callback and between-file cancel, licence acknowledgement gate before first request (BULK_LICENCE_WARNING), per-file recorded outcomes; popup bulk button confirms warning with eligible/skipped counts, progress line, cancel button, skipped list shown after run.

### [x] I4. Download record persistence
- Download outcomes persist in the stored Blueprint
  (IndexedDB) and survive popup reopen; clear-capture removes
  them with the capture; downloaded bytes themselves are not
  stored in the Blueprint.
- Verify: store round-trip test with download records;
  clear removes residue.

## Group J - Prompt asset mapping (closes: export part 12 interim)

- Evidence: Done 2026-12-10 (LV): outcomes replace records on the stored Blueprint, summary counts refreshed from records, asset QA refreshed, persisted via capture-store IndexedDB (fake-IDB round-trip test incl. clear-capture removing records and no downloaded bytes in Blueprint JSON); popup reports memory-only recording honestly if storing fails.

### [x] J1. Asset Mapping section
- Prompt gains an Asset Mapping part (interim placement before
  Limitations; full 19-part structure stays Phase 6): grouped
  by header/footer/sections, each asset with id, kind,
  original URL, alt, dimensions, variants, destination
  instruction, download status, provenance/hotlink/licence
  warnings. Zero-asset honesty line when none.
- Verify: prompt tests assert grouping, fields and warnings;
  no hotlink instruction; no downloaded claim without record.

- Evidence: Done 2026-12-10 (LV): Asset Mapping part before Limitations in prompt-generator (assetMappingLines), grouped header/sections/footer/page/unknown with reuse cross-references, per-asset id/kind/classification, original URL, alt (missing-alt guidance), dimensions/format/file-size honesty, variants, used_in, destination instruction, download status (planted downloaded claim without record called out, never repeated), provenance/hotlink/third-party/possibly-expired/licence warnings, translation refs; zero-asset and pre-mapping flat honesty lines; no hotlink instruction.

### [x] J2. Summary honesty
- Asset summary counts (total, by kind, by status, excluded,
  cross-origin) recomputed from records in prompt, popup and
  pill with identical wording.
- Verify: parity test across the three surfaces; counts match
  the manifest summary.

## Group K - QA and privacy (closes: G11 asset remainder)

- Evidence: Done 2026-12-10 (LV): assetSummaryLine recomputed from records (total, by kind, by status, excluded, cross-origin, possibly-expired), byte-identical copies in asset-library.js, prompt-generator.js, popup.js and pill/pill.js (parity test extracts and compares), counts asserted against manifest summary; pre-mapping line claims no status.

### [x] K1. Asset QA family
- `assets` family in `capture_qa`: references resolve,
  manifest complete, statuses honest, URLs token-free, usage
  locations present, dedupe holds, destinations valid,
  licence note present. Failures mirror into limitations and
  confidence summary, preserved across refreshes.
- Verify: clean corpus passes; each planted violation fails
  its named check.

- Evidence: Done 2026-12-10 (LV): assetQaChecks family (group assets, 9 checks: references resolve, manifest complete, statuses honest, URLs token-free, usage locations, dedupe holds, destinations valid, licence note, summary counts) in asset-library core, merged by mapper at mapping time and refreshed via capture-qa refreshAssetQa; capture-qa copy block preserves the family across refreshes and mirrors failures as Asset QA limitations + asset-qa confidence records (byte-identical QA block in content/capture.js maintained); schema captureQaCheck group enum gains assets + asset_counts, additive. Clean corpus passes, each planted violation fails its named check, stale mirrors prune when fixed.

### [x] K2. Privacy re-verification
- Marker-string scan over asset records, manifest JSON/CSV and
  prompt asset section: no input values, no token values, no
  signed-URL secrets; provenance scan extended to new files.
- Verify: marker tests pass; provenance scan 0 findings with
  limits stated.

## Group L - UI wiring (closes: G3 UI, v4 3.4 UI list)

- Evidence: Done 2026-12-10 (LV): marker scan over asset records, manifest JSON/CSV and prompt asset section (no input/token/password markers, no token values); provenance scan extended to asset-library.js and phase-5-todo.md (tools/scan-knowledge-provenance.js), 32 files, 0 findings, limits as stated in the tool.

### [x] L1. Popup asset panel
- Grouped asset list (Header/Footer/sections) with thumbnail
  preview where possible (`referrerpolicy=no-referrer`, lazy),
  open-original link, per-asset download, status and reuse
  indication; manifest JSON and CSV download buttons; bulk
  download button with licence warning (I3).
- Verify: popup wiring tests over fabricated Blueprint;
  buttons disabled honestly with no capture; README matches.

- Evidence: Done 2026-12-10 (LV): popup Asset Library panel (popup.html/css/js) grouped Header/Sections/Footer/Page with lazy referrerpolicy=no-referrer thumbnails gated like downloads, open-original links, per-asset Download with eligibility reason when disabled, status/reuse/licence notes, manifest JSON/CSV buttons, bulk button with licence warning/progress/cancel and skipped list; buttons disabled with no capture; panel model unit-tested over fabricated Blueprint, wiring grep-asserted. Rendering not Chrome-verified.

### [x] L2. Pill parity
- Pill summary carries the identical asset line (J2); pill
  Export Master Prompt includes the asset mapping via the
  shared injection stack (asset-library.js added to loaders).
- Verify: loader lists in popup.html, service worker injection
  and pill path all include the module in order (grep test);
  parity wording identical.

- Evidence: Done 2026-12-10 (LV): pill carries identical assetSummaryLine in capture summary and Export Master Prompt status; ensurePromptStack waits for PixelForgeAssets; loader order grep test covers popup.html, service-worker PF_INJECT_PROMPT_STACK and popup TARGET_STACK_FILES (asset-library.js before css-translation.js/mapper.js); pill export includes Asset Mapping via shared stack.

### [x] L3. README and manifest honesty
- Extension README asset documentation grep-audited against
  implemented behaviour, LV labelled; manifest diff empty.
- Verify: README claims each trace to code; manifest version
  and permissions asserted unchanged by test.

## Group M - Validation and close-out

- Evidence: Done 2026-12-10 (LV): extension README Asset Library section added and Phase 4-era url() wording fixed (labels resolve to asset records), file table rows for asset-library.js/popup/prompt/capture-qa updated, LV labelled; manifest diff empty asserted by test (version 0.0.2/version_name 0.0.02, permissions activeTab/scripting/storage/debugger, no downloads permission).

### [x] M1. Full local validation
- `node --check` over all extension/tools JS, full test suite,
  schema validation over asset shapes, provenance scan.
- Verify: exact counts recorded in the close-out; 472 baseline
  kept green and grown.
- Evidence: Done 2026-12-10 (LV): node --check 37 extension/tools JS files all pass; full suite 527 tests, 527 pass, 0 fail (472 baseline grown through 493/505/525); schema asset shapes validated in Groups B/M tests; provenance scan 32 files, 0 findings; manifest unchanged (0.0.2/0.0.02, permissions activeTab/scripting/storage/debugger, no downloads permission). Counts recorded in docs/phase-5-closeout.md M1.

### [x] M2. Chrome protocol extension
- Append Phase 5 steps after Step 64 in
  `docs/chrome-validation-protocol.md` with exact button and
  fixture names, Expected and Evidence lines: asset panel and
  grouping, manifest JSON/CSV download, per-asset download
  success and restricted failure, bulk download with skipped
  cross-origin list, prompt asset mapping.
- Verify: steps numbered continuously; failure template still
  applies; no CV claim.
- Evidence: Done 2026-12-10 (LV): Steps 65-70 appended after Step 64 (asset panel grouping/statuses, manifest JSON/CSV, per-asset download success, restricted failure honesty, bulk same-origin with skipped list, prompt Asset Mapping and summary parity) with exact button/fixture names, Expected and Evidence lines; failure template unchanged; step-count assertions updated 64 to 70 with reasons; asserted by phase5-groups-m.test.js. No CV claim.

### [ ] M3. Owner Chrome execution
- Owner runs the combined session (Steps 1-64 plus Phase 5
  steps). Pending-owner per decision D8; stays unticked until
  dated evidence is recorded.
- Verify: evidence recorded in `docs/validation-status.md`;
  LV to CV only per module with evidence.

### [x] M4. Pass-criteria review (v4 section 35)
- Verdict per criterion on local evidence, limits named.
- Verify: review written in `docs/phase-5-closeout.md`.
- Evidence: Done 2026-12-10 (LV): all three section 35 criteria (download status accurate; original URLs and usage locations preserved; every asset in the guide has a manifest entry) verdict met on local evidence with limits named in docs/phase-5-closeout.md M4; Chrome confirmation pending M3.

### [x] M5. Gap-status update and Phase 6 handoff
- G3 and related gap statuses updated against the audit;
  handoff contract for Phase 6 export packaging written.
- Verify: close-out contains statuses and handoff; audit file
  cross-referenced, not rewritten.
- Evidence: Done 2026-12-10 (LV): G3 closed for Phase 5 scope, G7 asset remainder closed, G11/G18 asset parts closed, Q6 strengthened partial (not solved), all LV, in docs/phase-5-closeout.md M5 with Phase 6 handoff contract; audit file cross-referenced, not rewritten.

---

## Owner decisions (taken on recommended defaults, auto-continue)

Recorded as taken 2026-12-10 under the auto-continue order;
reported to the owner, not waited on.

- **D1 Download trigger**: never automatic; per-asset and bulk
  downloads only from explicit user clicks, outcomes recorded.
  (Recommended; taken.)
- **D2 Bulk scope**: bulk covers same-origin assets only;
  cross-origin assets download individually with a licence/
  hotlink warning, and are listed as skipped in bulk results.
  (Recommended; taken. Flagged: bulk downloading even
  same-origin third-party files carries copyright risk; the
  licence warning and provenance flags mitigate but do not
  remove it. Owner may narrow this later.)
- **D3 Manifest formats**: both JSON and CSV exported.
  (Recommended; taken.)
- **D4 Metadata assets**: favicon, touch icons, og/twitter
  images and preload images included, labelled by context.
  (Recommended; taken.)
- **D5 Tracking/hidden assets**: excluded from the library,
  recorded in an excluded list with reasons and counts.
  (Recommended; taken.)
- **D6 Font files**: recorded with install/enqueue guidance;
  download only user-triggered under the same rules; hosted
  fonts (Google Fonts etc.) get an enqueue note, not a
  download recommendation. (Recommended; taken.)
- **D7 Data-URI assets**: recorded as generated/inline with
  size noted; no download offered. (Recommended; taken.)
- **D8 Chrome validation**: one combined owner session after
  Phase 5 covering Steps 1-64 plus Phase 5 steps.
  (Recommended; taken.)

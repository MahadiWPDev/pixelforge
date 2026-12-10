# PixelForge Phase 5 close-out (Groups A-M except M3 execution)

Date: 2026-12-10. Status: **LV only, not Chrome-verified.**
M3 execution is **pending-owner**: per owner decision D8, the
Phase 5 steps (Steps 65-70 in
`docs/chrome-validation-protocol.md`) join the one combined
owner Chrome session with Phase 1 T3 (Steps 1-27), Phase 2 P3
(Steps 28-40), the auto-menu steps (41-46), the Phase 3
knowledge steps (47-59) and the Phase 4 CSS steps (60-64).
M3 is the sole unticked Phase 5 item (43/44). Nothing in
Phase 5 is CV until that session is run and recorded with
dated evidence in `docs/validation-status.md`. Extension
version stays 0.0.02 and manifest permissions are unchanged.

Owner decisions D1-D8 were taken on their recommended defaults
under the auto-continue order and are recorded in
`docs/phase-5-todo.md`: explicit user-triggered downloads only
(D1), bulk same-origin only with licence warning (D2), JSON
and CSV manifest (D3), metadata assets included (D4),
tracking/hidden excluded with reasons (D5), font files
recorded with install/enqueue guidance (D6), data-URI assets
recorded without download offer (D7), combined Chrome session
(D8). D2 is flagged as the genuinely risky default: bulk
downloading even same-origin third-party files carries
copyright risk; the licence warning, provenance flags and
per-file recorded outcomes mitigate but do not remove it, and
the owner may narrow bulk scope later.

## What was built (Groups A-M)

- **A**: fabricated asset harness (reuse, srcset/picture,
  video+poster, sprite, mask/border/list/cursor, image input,
  embed/object/iframe, cross-origin, data URI, tracker, hidden
  material, query variants, favicon/OG/Twitter/preload, font
  files), four local asset fixtures plus sprite SVG, 38-entry
  flat-shape baseline, validation-status rows starting LV.
- **B**: pure `extension/asset-library.js` core (no DOM, fetch
  or chrome references, grep-proven), B2 record shape with
  evidence and confidence per field, `assetFlat`/`assetRecord`
  schema union plus `asset_library` summary under
  schema_version 1.0, store and service-worker validation
  rejecting downloaded-without-record, token-bearing URLs,
  malformed kind/status/classification, duplicate ids, summary
  mismatch and dangling references by name.
- **C**: discovery completion in capture: favicon/touch/mask
  icons, og/twitter images, preload and imagesrcset, external
  SVG sprite `<use>`, mask/border/list/cursor URLs, image
  inputs (value never read), embed/object/iframe, declared
  `@font-face` files linked to family/weight/style with host
  classification, hidden-subtree scan, 500-record cap with
  truncation limitation, `capture_record.asset_discovery`
  per-kind counts and Not Detected reasons. Nothing is fetched
  during capture.
- **D**: normalization in the pure core: dedupe by
  cleaned/resolved URL (query variants stay distinct), srcset
  and picture candidates as variants with descriptors, sizes,
  media and current candidate, `used_in[]` header/footer/
  section/page/unknown with grouping, dimension and format
  evidence (intrinsic Measured, declared Source, extension
  Inferred, extensionless Not Detected), tracking and hidden
  decorative assets excluded with reasons, reference remap
  with excluded/truncated markers, idempotent re-map
  preserving recorded downloads. Mapper applies the library
  after mapping.
- **E**: classification with named signals (logo, favicon,
  poster, background, decoration, icon, font, foreground;
  ambiguous stays unclassified with reason), provenance with
  origin class, host, hotlink risk, third-party and host
  category flags, licence always `unknown - confirm
  authorization` (page-declared licence recorded as Source
  text without upgrading the note), download status model
  where discovery yields only `not_verified`, `generated_css`,
  `inline_vector` or `external_embed` and every other status
  requires a recorded user-triggered outcome, possibly-expired
  labelling for stripped signed URLs end to end.
- **F**: Elementor destination instructions per kind validated
  against the pack whitelist (Image, container background,
  Site Logo, Site Icon favicon, Video poster/hosted/embed,
  Icon, Custom Fonts/Icons, hosted-font enqueue without
  rehosting, CSS url() replacement, PDF Button link; HTML
  widget never suggested and rejected by validation), each
  instruction carrying upload-own-copy, never hotlink, alt
  text, variant choice by rendered size, responsive guidance
  and the licence confirmation step.
- **G**: Phase 4 `sanitization.url_labels` merged into library
  records by cleaned/resolved URL (duplicate CSS/image merges
  once, unknown-origin explicit, data-image payload reduced to
  media type), usage carrying translation id, decision
  reference and hierarchy path, cross-references both ways,
  prompt gap blocks naming the asset id with origin class,
  possibly-expired label and never-hotlink wording.
- **H**: deterministic manifest JSON (`buildManifest`, no
  timestamp, asset-id order, excluded list, summary counts,
  licence and hotlink warnings), CSV serializer with RFC
  quoting and 28 stable columns, reference resolution check
  over component/pseudo/variant/translation/grouping/prompt
  references failing planted violations by name.
- **I**: download safety core (private/loopback/link-local/
  metadata/CGNAT/documentation host refusal including
  IPv4-mapped IPv6, token and userinfo refusal, filename
  sanitization, magic-byte validation with 50 MiB cap, SVG
  sanitizer stripping script/handlers/foreignObject/
  javascript:/external refs with removals named) and
  user-triggered download orchestration over injected seams:
  exactly one request per asset with credentials omitted,
  gate refusals before any request, redirect re-gating,
  404/410 as `missing`, other failures as `restricted` with
  the real error, validation before save, save failure never
  claiming downloaded. Bulk is same-origin only, sequential,
  licence acknowledgement before the first request, cancel
  between files, cross-origin skipped with reasons. Outcomes
  persist on the stored Blueprint in IndexedDB; downloaded
  bytes never enter the Blueprint; clear-capture removes the
  records.
- **J**: prompt Asset Mapping part before Limitations, grouped
  header/sections/footer/page/unknown with reuse
  cross-references, all record fields and warnings, zero-asset
  and pre-mapping honesty, planted downloaded-without-record
  claims called out rather than repeated; asset summary line
  recomputed from records and byte-identical in core, prompt,
  popup and pill, counts reconciled with the manifest.
- **K**: 9-check `assets` QA family (references, manifest
  completeness, status honesty, token-free, usage, dedupe,
  destinations, licence note, summary counts) merged by the
  mapper and preserved across capture refreshes with
  limitation and confidence mirrors; marker-string scan over
  records, manifest JSON/CSV and the prompt asset section;
  provenance scan extended to the new module and to-do.
- **L**: popup Asset Library panel (grouped, lazy
  no-referrer gated thumbnails, open-original, per-asset
  download with cross-origin/third-party/possibly-expired
  confirmation, status and reuse, manifest JSON/CSV buttons,
  bulk with licence warning, progress and cancel; disabled
  honestly with no capture), pill summary parity and Asset
  Mapping through the shared injection stack, README Asset
  Library documentation grep-audited with LV labelling,
  manifest diff empty (blob-anchor saves, no `downloads`
  permission).
- **M**: full local validation (below), Chrome protocol
  Steps 65-70 appended after Step 64 with Expected and
  Evidence lines and exact button and fixture names, this
  close-out. M3 owner execution stays unticked
  pending-owner.

## M1 local validation (exact counts, LV)

Run 2026-12-10 on this build:

- `node --check` over every extension and tools JS file:
  37 files, all pass, 0 failures.
- Full suite `node --test "tests/**/*.test.js"`: 527 tests,
  527 pass, 0 fail. Phase 5 moved the suite from 472 (phase
  start, independently re-verified) through 493 (Groups A-D),
  505 (Groups E-H) and 525 (Groups I-L) to 527 (Group M).
- Schema validation over asset shapes: new library records
  and old flat records validate against
  `schemas/blueprint.schema.json`; malformed kind, status and
  classification values are rejected (Groups B, M tests).
- Manifest unchanged: version `0.0.2`, `version_name`
  `0.0.02`, permissions `activeTab`, `scripting`, `storage`,
  `debugger`, host permissions `http://*/*` and
  `https://*/*`, asserted by test. No `downloads` permission.
- Provenance scan `node tools/scan-knowledge-provenance.js`:
  32 files, 0 findings.
- Deliberate baseline updates, recorded where they live:
  mapping baseline prompt regenerated for the Asset Mapping
  part and Asset QA line (widget choices unchanged); protocol
  step count 64 to 70 and suite count assertions updated with
  reasons; schema `captureQaCheck` group enum and
  `asset_counts` added additively.

All of the above is LV: Node tests over fabricated Blueprints,
local fixtures and fabricated fetch/save seams, syntax checks
and schema validation. None of it is Chrome-verified. In
particular, real-browser download behaviour, panel rendering
and thumbnail loading have never run in Chrome.

## M4 pass-criteria review (v4 section 35)

Verdict per criterion on local evidence only. Chrome
confirmation for every criterion is pending M3; no criterion
is claimed CV.

1. **Download status is accurate: met on local evidence.**
   Discovery alone yields only `not_verified`,
   `generated_css`, `inline_vector` or `external_embed`;
   `downloaded` requires a recorded user-triggered outcome
   with measured bytes, `downloadable` a recorded check,
   `restricted`/`missing` real error detail, and store,
   service-worker, QA and prompt layers each reject or call
   out a bare downloaded claim. Download orchestration makes
   exactly one credentials-omitted request per asset, gates
   private/token URLs before any request, re-gates redirects,
   validates bytes before saving, and records gate refusals,
   CORS failures, 404s, wrong types and oversize files with
   their real outcomes over fabricated seams. Limit: actual
   Chrome fetch, CORS and save behaviour is unproven until
   M3, and panel thumbnails are lazy preview loads from the
   source host (gated, no-referrer), which is previewing, not
   downloading, and is documented as such.
2. **Original URLs and usage locations are preserved: met on
   local evidence.** Records carry cleaned source and resolved
   URLs (token parameters stripped with names recorded and
   possibly-expired labelling, never the token values),
   variants with descriptors, and `used_in[]` naming header,
   footer, descriptive section, component id and usage for
   every location including CSS translation references;
   grouping and reuse are derived from those usages, and the
   manifest and prompt carry the same URLs and locations.
   Limit: URLs inside cross-origin stylesheets, closed shadow
   roots and record-only iframes cannot be inspected and stay
   Not Detected with reasons; a stripped signed URL may no
   longer work as an original, which is labelled rather than
   hidden.
3. **Every asset in the guide has a manifest entry: met on
   local evidence.** The prompt Asset Mapping part, gap-block
   asset ids, component and pseudo references, variants and
   translation references all resolve through
   `checkReferenceResolution` to manifest entries, the assets
   QA family re-checks manifest completeness on every mapped
   Blueprint, and planted unresolved or duplicate references
   fail by name. Excluded tracking/hidden assets appear in the
   manifest excluded list with reasons instead of vanishing.
   Limit: the interim Asset Mapping part is not yet the
   Phase 6 export part 12 in the 19-part structure, and
   reference resolution against a real captured site is
   Phase 7 scope.

## M5 gap-status update and Phase 6 handoff

Statuses are against `docs/phase-0-audit.md`; the audit file
itself is cross-referenced, not rewritten. All statuses LV.

- **G3 (Asset Library with records, download statuses,
  downloads and a manifest export): closed for Phase 5 scope,
  LV.** Discovery, records, classification, provenance,
  statuses, destinations, manifest JSON/CSV, user-triggered
  per-asset and bulk downloads, prompt asset mapping, QA and
  popup/pill surfaces are built and unit-tested. Remainder:
  real Chrome behaviour (M3), real-site asset fidelity
  (Phase 7), and final export packaging (Phase 6). Q6 (which
  asset types can be downloaded under normal browser
  permissions) has a strengthened partial answer: the seam,
  gates and status model are proven locally, but the true
  per-type answer needs the owner Chrome session and Phase 7
  sites; it is not marked solved.
- **G7 remainder (per-component asset references): closed,
  LV.** Component and pseudo references resolve to library
  ids, excluded references are marked, and the `assets` field
  carries full records with an `asset_library` summary. The
  `exports` placeholder remains Phase 6 scope.
- **G11 export-QA asset remainder: closed for the asset
  parts, LV.** The `assets` QA family covers reference
  resolution, manifest completeness and status honesty with
  mirrors. Export QA as a whole (19-part structure, separate
  guides) remains Phase 6 and Phase 8 scope.
- **G18 remainder (build instruction format): asset parts
  closed, LV; remainder Phase 6.** Asset Mapping entries carry
  destination instruction, evidence, status and warnings per
  asset; the full section 15/16 export structure is Phase 6.

### Phase 6 handoff contract

Phase 6 (Export and Build Guides) inherits the Asset Library
as a finished data product. The contract:

- `blueprint.assets` holds library records and
  `blueprint.asset_library` the summary after mapping;
  `buildManifest`/`buildManifestCsv` in
  `extension/asset-library.js` produce the deterministic
  manifest from any Blueprint without mutating it. Phase 6
  packages these as the Asset Library export deliverable and
  places asset mapping as export part 12; it must not
  re-derive asset data or drop excluded entries, provenance,
  licence notes or possibly-expired labels.
- Every asset reference in any guide (Main Page, Header,
  Footer) must resolve to a manifest entry; header and footer
  guides carry their own grouped asset subsets from
  `used_in[]` locations, with reused assets cross-referenced
  rather than duplicated silently.
- Download statuses and records are facts at export time:
  guides state the recorded status per asset and never claim
  a download that has no record. Screenshot references stay
  separate from asset entries.
- The interim prompt Asset Mapping part and the identical
  asset summary line are the wording baseline; Phase 6 may
  restructure placement but must keep counts recomputed from
  records and parity across surfaces.

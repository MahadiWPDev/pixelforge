# PixelForge validation status (LV vs CV)

Per-module record of what has actually been verified, and how.
Phase 1 item A5; every later group updates this table in the same
change instead of claiming verification in prose.

- **LV**: locally verified: `node --check` syntax checks, Node tests
  (`node --test "tests/**/*.test.js"`), structure checks, code review.
  LV never proves real Chrome behaviour (layout, cascade, debugger,
  storage, popup rendering).
- **CV**: Chrome-verified: actually run in real Chrome against local
  fixture/dev pages, with dated evidence recorded here. Owner decision
  D9: the owner runs the Group T protocol; until then nothing is CV.

Starting position (Phase 0 audit, headline finding 1): **nothing CV.**
Group A (2026-12-10) added the first LV test evidence; it changed no
CV status. Groups B/C (2026-12-10) added the Blueprint schema,
evidence labels/confidence and storage validation, all LV: 82 Node
tests pass; popup/pill/service-worker wiring is exercised only via
vm-loaded stubs, never in real Chrome. Groups D/E/F (2026-12-10)
added capture scope/selection (controls summary, progress,
cancellation, picker ancestor control, Scan/Pick Header/Footer,
scroll honesty, own-UI exclusion), DOM hierarchy/attributes/media/
hidden inventory/cap honesty, and the expanded computed-style set
with the F6 normalization rule, all LV: 107 Node tests pass at that point.
Popup/pill rendering and real picker interaction remain pending
the Group T Chrome protocol; nothing is CV. Groups G/H/I
(2026-12-10) added authored CSS capture (inline style in the base
capture; matched rules with media context, origin, cascade order,
conflicts and coverage/truncation flags via the opt-in hifi pass),
box model and geometry with spacing attribution, filled
page_geometry with sticky/fixed, overlap, overflow and consistency
inventories, and container layout reasoning, all LV: 125 Node tests
pass, including fake-CDP payloads and a mapper/prompt smoke run
against the real knowledge pack. Real CDP payload shapes, real
layout geometry and debugger cleanup in Chrome remain pending
Group T; nothing is CV. Groups J/K/L (2026-12-10) added the 5.5
section record with suggested names and boundary confidence, the
compact 5.6 component detail record, full pseudo-element capture
with classification, asset references and checked-absent vs
not-inspected honesty, design tokens with occurrence samples,
colour roles and type scale, the filled fonts inventory with
source classification, and per-section background/decorative
analysis, all LV: 144 Node tests pass, including a fake-CDP
authored-pseudo link and a mapper/prompt smoke run. Real computed
pseudo styles, stylesheet/@font-face access, document.fonts and
div-soup boundaries on real pages remain pending Group T; nothing
is CV. Groups M/N/O (2026-12-10) added ranked header/footer
detection with candidates and override disagreement, header/footer
structure records, open shadow-root traversal with possible-closed
labelling, record-only iframes (D7), canvas/SVG/video embed
records, the overlay inventory, and the filled interaction/motion
inventory with hover/focus/active tested-or-not state records, all
LV: 162 Node tests pass, including fake-CDP forced states and a
mapper/prompt smoke run. Real shadow DOM, iframe origins, forced
pseudo-states and overlay rendering in Chrome remain pending
Group T; nothing is CV. Groups P/Q (2026-12-10) added the
screenshot engine (viewport/header/section/footer/full-page
records, scroll-and-crop stitching with seams and sticky
interference, CDP clip/beyond-viewport when high-fidelity is on,
normalization record, IndexedDB storage for screenshot bytes and
the Blueprint with quota degradation, failure/cancel honesty,
clear-capture control) and privacy hardening (per-field-group
audit in `docs/privacy-audit.md`, D5 URL policy with assembly
sweep, form/contenteditable value exclusion, no-transmission
grep), all LV: 180 Node tests pass, including fake
chrome/CDP/IndexedDB harnesses and a mapper/prompt smoke run.
Real captureVisibleTab, CDP capture, IndexedDB quota and popup
rendering in Chrome remain pending Group T; nothing is CV. Groups
R/S/T (2026-12-10) added capture/measurement QA self-checks
(`capture_qa`, refreshed after every pass merge, failures mirrored
into limitations and the confidence summary), integration wiring
(popup flow order, pill pre-scroll viewport shot parity via the
service worker, screenshot cancel, storage-key/badge documentation,
README capture documentation, manifest untouched), the 27-step
owner Chrome protocol (`docs/chrome-validation-protocol.md`) and
the Phase 1 close-out review (`docs/phase-1-closeout.md`), all LV:
193 Node tests pass. T3 (executing the protocol) is pending-owner
per D9; nothing is CV. Phase 2 Groups A-D (2026-12-10) added
responsive fixtures with known authored thresholds, a fabricated
per-width harness, a baseline responsive snapshot, the responsive
Blueprint/schema contract, the configurable test ladder
(Standard/Wide/Compact/custom, persisted with per-run override),
and emulation hardening (per-width conditions, fixed D7 profile,
settle wait, scroll hygiene, per-width failure/cancel granularity,
no-debugger fallback honesty), all LV. Phase 2 Groups E-H
(2026-12-10) added key-component selection and identity anchors
(cap 300), expanded per-width measurement, privacy-safe authored
media-query extraction with cross-origin sheets counted Not
Detected, basic observed-change detection, bounded/confirmed/
inferred threshold reporting, a breakpoint summary and refinement
probes either side of authored thresholds (strict cap 12, authored
first, no synthetic clicks), all LV. Phase 2 Groups I-L
(2026-12-10) added classified layout-change detection (fluid
collapsed over its observed range), nav modes per tested width,
user-opened state capture from popup and pill (owner decision
D3: user opens by hand, extension never clicks; changed
mid-capture detected by signature), Elementor breakpoint mapping
against the baseline model labelled unverified-for-target
(confirmed non-aligned threshold = scoped CSS media query
recommendation, no CSS generated, owner decision D6; straddling
bounds flagged; widescreen layer separate), mapper responsive
lines for pack-verified controls only with gap records and
inheritance-aware minimality, and key-width viewport+header
screenshots under emulation (owner decision D4) plus state
screenshots sharing the IndexedDB budget, all LV. Phase 2 Groups
M-P except P3 execution (2026-12-10) added prompt responsive
honesty (four labelled classes, tested-width per-device tables with
Not Detected untested modes, per-section summaries tracing to
change records, checklist widths from the tested ladder), nine
responsive capture_qa checks (21 total) with privacy
re-verification and clear-capture residue checks, Responsive Scan
as the named popup/pill action with identical pre-run summary,
ladder settings UI with invalid rejection and round-trip,
progress/cancel/completion summary shaping, service-worker
responsive inner-shape validation with popup/pill parity, README
responsive documentation, manifest untouched, the combined
40-step Chrome protocol (Phase 1 T3 Steps 1-27 plus Phase 2 Steps
28-40) and the Phase 2 close-out, all LV: 290 Node tests pass
(271 before Groups M-P). P3 execution is pending-owner per D8;
nothing responsive is CV, and nothing else is CV either.
Auto-menu (owner order 2026-12-10, D3 reversed for menu toggles
only; Device View preview deferred by owner, not built) added
toggle detection with refusals, auto open/capture/close-verify at
collapsed widths inside Responsive Scan, navigation abort/restore,
Blueprint auto_attempts + method auto-toggle captures, prompt Menu
state row, auto-opened screenshots, popup/pill parity via the
service worker, and protocol Steps 41-46, all LV: 315 Node tests
pass (290 before). Nothing auto-menu is CV until the owner runs
Steps 41-46.

Phase 3 Groups A-B (2026-12-10) started the Elementor knowledge
brain from the honest position: fabricated component/target harness,
mapping baseline snapshot and Knowledge Pack integrity tests (Group
A), then pack identity/versioning (Group B: `PF_PACK.identity`
`kp-e4.4.3-pro4.4.2-20261210-76ff1bd287d4`, SHA-256 fingerprint over
317 pack files, Blueprint `elementor_knowledge_version` filled by
mapping runs, schema union contract, update discipline; see the
Phase 3 rows below), all LV: 332 Node tests pass (315 before).
Nothing knowledge-related is CV, and the combined
owner Chrome session (Phase 1 T3 + Phase 2 P3 + auto-menu Steps
41-46, owner decision D8) is still pending, so every module Phase 3
touches starts and stays LV until that session runs. Phase 3
Groups C-P except P3 execution (2026-12-10) completed widget
profiles, hand-written reconciliation, the decision matrix and
native-first engine, property matching, target model and
designated-page detection, availability gating, addon rules,
mapping QA, prompt knowledge honesty, interface wiring, privacy
and provenance safety (O1 scan clean over 22 files, O2
clear-capture removing the target profile, O3 marker tests) and
close-out (protocol extended to 59 steps, section 33 verdicts
met on local evidence, gap statuses G8/G13/G7/G11/G18, Q7/Q8
partial), all LV: 423 Node tests pass (412 before Groups O-P).
P3 execution is pending-owner per D8; nothing Phase 3 is CV.
Phase 4 Groups A-E (2026-12-10) added the fabricated gap harness,
baseline gap CSS snapshot and hostile CSS corpus, the
css_translations placeholder-or-recorded union with translation
records cross-referenced to decisions, authored/computed pairing
with conflict and media-context honesty, the declaration sanitizer
with URL labelling, and selector construction plus render-structure
and syntax validation, all LV. Nothing Phase 4 is CV; the combined
owner Chrome session (Steps 1-59, extended in Group M) is still
pending.
Phase 4 Groups F-H (2026-12-10, Batch 2) added background pattern
and multi-layer translation, mask/filter/transform and text-effect
native-vs-gap splits, sticky/fixed remainders, unsupported-effect
fidelity labels, responsive scoped CSS generation per owner
decision D3 (confirmed threshold exact, baseline labelled
unverified, bounded never exact), inheritance-aware emission,
per-device state/pseudo media context, and placement completion
(hierarchy paths, D4 class assignment, left-to-native,
responsive behaviour), all LV over fabricated components
(`phase4-groups-f-h.test.js`, 14 tests). Deliberate snapshot
updates: gap-css diffs named in the A2 test (transform and
compound-filter kinds, plain form gradient native, responsive CSS
generated, new gradient-blend harness case) and mapping-baseline
key additions only. Nothing Phase 4 is CV.
Phase 5 Groups A-D (2026-12-10, Batch 1) added the fabricated
asset harness, asset fixtures and flat-shape baseline, the pure
asset-library core (dedupe, variants, usage grouping, dimension and
format evidence, tracking/hidden exclusion, cap honesty), the
assetFlat/assetRecord schema union with the asset_library summary,
store and service-worker asset validation, and discovery completion
in capture (head/metadata, sprite/mask/border/list/cursor, image
input, embed/object, font files, material hidden imagery), all LV.
Classification, provenance detail, destination mapping, manifest,
downloads and prompt/UI asset surfaces are later Phase 5 groups.
Phase 5 Groups E-H (2026-12-10, Batch 2) added classification with
basis, provenance/licence honesty with third-party host flags, the
download status model with recorded user-triggered transitions,
possibly-expired stripped-URL labelling end to end, Elementor
destination instructions validated against the pack whitelist,
CSS url() label merging with cross-references both ways (prompt
gap blocks name the asset id), and the deterministic JSON/CSV
manifest with reference resolution, all LV. Downloads, the prompt
Asset Mapping section and UI surfaces are Groups I-L. Nothing
Phase 5 is CV; the combined owner Chrome session is still
pending.
Phase 5 Groups I-L (2026-12-10, Batch 3) added the download
safety core (URL gate refusing private/loopback/link-local/
metadata hosts and token parameters, filename sanitization,
magic-byte validation, SVG sanitizer, 50 MiB cap), user-triggered
per-asset and same-origin bulk download orchestration over
injected request/save seams with recorded outcomes persisted on
the stored Blueprint, the prompt Asset Mapping part with the
identical recomputed summary line in prompt/popup/pill, the
assets QA family with limitation/confidence mirrors, privacy
marker scan and extended provenance scan (0 findings), and the
popup Asset Library panel plus pill parity, all LV
(`phase5-groups-i-l.test.js`, 20 tests; fabricated seams only, no
real asset requested). Real-browser download behaviour is not
Chrome-verified; manifest version and permissions unchanged.
Nothing Phase 5 is CV; the combined owner Chrome session is
still pending.
Phase 5 Group M (2026-12-10) completed local validation
(527 tests passing, 37 extension/tools JS files syntax-checked,
provenance scan 32 files 0 findings, manifest unchanged),
appended Chrome protocol Steps 65-70, and wrote
`docs/phase-5-closeout.md` with per-criterion verdicts against
v4 section 35 (met on local evidence), gap statuses and the
Phase 6 handoff. M3 owner execution is the sole unticked
Phase 5 item (43/44), pending-owner per decision D8. Nothing
Phase 5 is CV until that session is run with dated evidence.

| Module | LV evidence | CV evidence | Status |
| --- | --- | --- | --- |
| `extension/content/capture.js` | `node --check` green (all extension JS files, 2026-12-10); Node tests via vm + DOM stub: helpers, mode shapes, no-global-leak, baseline snapshot (Group A); capture_environment, evidence map, Not Detected records, confidence summary, generated limitations (Groups B/C, `blueprint-model.test.js`); controls/progress/cancel/picker/landmark/scroll/own-UI, selector re-resolution, attribute allowlist, media, hidden inventory, text/caps, 108-property styles + normalization (Groups D/E/F, `groups-d-e-f.test.js`); inline style capture with section 27 filtering, box_model/geometry/spacing attribution/caveats, filled page_geometry, layout classification/flex/grid rules/summaries/pattern exceptions (Groups G/H/I, `groups-g-h-i.test.js`); 5.5 section records/naming/boundaries, 5.6 detail records, full pseudo capture/classification/asset refs/absence honesty, tokens/roles/type scale, fonts inventory, background analysis (Groups J/K/L, `groups-j-k-l.test.js`); ranked landmark detection/structure, shadow traversal, record-only iframes, canvas/SVG/video records, overlays, interactions inventory (Groups M/N/O, `groups-m-n-o.test.js`); D5 URL sanitizer + assembly sweep, form/contenteditable value exclusion, visual-state fields, screenshot normalization/scroll/state/hide-UI modes (Groups P/Q, `groups-p-q.test.js`); capture_qa at end of capture (Group R) | none | LV only |
| `extension/popup.js` | Phase 2 O1-O3: Responsive Scan named action with pre-run summary, ladder settings UI (presets/custom, invalid rejected before run/save, round-trip), per-width progress, cancel partial honesty and plain-language completion summary, unit-tested shaping (`phase2-groups-m-n-o-p.test.js`); `node --check` green; summary shaping + schema-version acceptance unit-tested via vm stub (Groups B3/B5); pass-state honesty on responsive/hifi failure by code review; controls/progress shaping identical to pill, Scan/Pick Header/Footer + Cancel wiring, partial/cancelled handling and storage-quota honesty by code review + shaping tests (Groups D1-D5); hifi failure limitation de-duplication by code review (Group G5); pre-capture viewport shot, screenshot pass wiring, IndexedDB storage + clear-capture control by code review, engine/store behaviour harness-tested (Groups P/Q); flow order + QA summary/refresh asserted (Group S) | none; rendering pending Group T | LV only |
| `extension/background/service-worker.js` | Phase 2 O4: PF_RUN_RESPONSIVE_SCAN / PF_CANCEL_RESPONSIVE_SCAN / PF_GET_RESPONSIVE_LADDER (legacy breakpoint aliases retained), responsive inner-shape validation on store rejecting corrupt payloads with prior capture kept, popup/pill parity, unit-tested; `node --check` green; `validateBlueprint` + PF_CAPTURE_RESULT wiring unit-tested via vm chrome stub: invalid payload stores error, keeps prior capture (Group B6); capture_status validation, progress messages ignored/not stored, PF_CANCEL_RESPONSIVE_SCAN partial marking (legacy PF_CANCEL_BREAKPOINTS alias retained) (Groups D2/D3); PF_GET_CAPTURE/PF_CLEAR_CAPTURE + screenshot pass + IndexedDB store wiring unit-tested via vm chrome/IndexedDB stubs (Groups P/Q); PF_PRE_CAPTURE_SHOT, screenshot cancel, badge and capture_qa validation unit-tested via vm chrome stub (Group S) | none; real storage pending Group T | LV only |
| `extension/pill/pill.js` | Phase 2 O1/O3: Responsive Scan button with hover pre-run summary identical to popup, completion summary and PF_CANCEL_RESPONSIVE_SCAN, unit-tested shaping; `node --check` green; summary shaping + schema-version acceptance unit-tested via vm stub (Groups B3/B5); controls/progress shaping identical to popup, Scan/Pick Header/Footer + Cancel buttons in code (Groups D1-D5); Clear Capture button + PF_GET_CAPTURE read path in code (Groups P/Q); pre-scroll shot request + cancel messages + QA summary asserted (Group S) | none; rendering pending Group T | LV only |
| `extension/hifi.js` | `node --check` green; authored pseudo-rule linking and state-slot fill asserted under fake CDP (Groups J2/K1); hover/focus/active forcing with tested/no-difference records, authored keyframe names and shadow-entry skip asserted under fake CDP (Groups N1/O1/O4); authored-evidence fill + summary/limitations update tested with a fake CDP chrome stub (Group C6); progress + cancel with pseudo-state release/untag/detach asserted under fake CDP (Groups D2/D3); media/origin/cascade/conflict/coverage records, honest off/on/forced-fail outcomes, per-node pseudo-state release on success/error/cancel with cleanup record asserted under fake CDP (Groups G1-G6, `groups-g-h-i.test.js`) | none; real CDP pending Group T | LV only |
| `extension/responsive.js` | Phase 2 O1-O3 shared UI shaping: responsiveScanSummaryLines, ladderSettingsState (whole-input rejection), responsiveCompletionSummary, unit-tested; `node --check` green; merge honesty (capture_environment, Not Detected removal, stale limitation removal) unit-tested (Group C6); per-width progress + cancel with emulation clear/detach asserted under fake debugger (Groups D2/D3); selector-identity verification, responsive_variations/detail slot fill unit-tested on new-shape Blueprints (Group J5); Phase 2 A-D: ladder presets/validation/persistence/override, per-width conditions and mismatch labelling, D7 profile, settle wait (settles and cap), scroll snapshot/prepare/restore, per-width failure continuation, cancel partial, attach-failure Not Detected, desktop-reference from widest tested width, honest pass states, all under fake debugger/scripted page harness (`phase2-groups-a-b-c-d.test.js`); Phase 2 E-H: key-component selection/identity/visibility/root-set records, container layout derivation, authored breakpoint dedupe/ranking, observed-change ranges with tolerance and fluid marking, threshold confirmation/inference, breakpoint summary, refinement probes inside the same attach with restore/detach, attach failure keeping authored Source (`phase2-groups-e-f-g-h.test.js`, 28 tests) | none; real debugger emulation pending owner Chrome protocol (Phase 1 T3 + Phase 2 protocol) | LV only |
| Responsive measure mode (`content/capture.js` mode `measure` + `responsive-*` modes) | `node --check` green; conditioned measure (actual inner width/height, DPR, scrollbar, scroll state), scroll snapshot/prepare/restore and settle probe (fonts status, layout signature) unit-tested via DOM stub/fabricated page (Phase 2 D1/D3/D4); Phase 2 E/F: expanded 57-field measure, identity anchors and fingerprint search, visibility mechanisms, children positions, text/media metrics and page geometry unit-tested via DOM stub/fabricated page | none; real layout/scroll/sticky behaviour pending owner Chrome protocol | LV only |
| Authored media-query extraction (Phase 2 Group G) | `node --check` green; same-origin stylesheet walk with caps, inaccessible cross-origin sheets counted Not Detected, query/selector redaction, declaration values never read, no fetch, full media-query parser (range syntax, em/rem basis, non-width/container/supports conditions), dedupe/ranking and hifi merge unit-tested on fabricated sheets/records (Phase 2 G1-G5) | none; real stylesheet access pending owner Chrome protocol | LV only |
| Layout-change detection and bound reporting (Phase 2 Groups H/I) | Basic detection for H plus Group I classification unit-tested: adjacent-width changes with tolerance, categories/classifications, fluid runs collapsed to one record over the observed range, header/nav/logo/CTA/sticky, grid/flex/footer, typography/spacing/alignment, visibility/overflow/button-form/image records, base comparisons, section/component change references (`phase2-groups-i-j-k-l.test.js`) | none; real layout behaviour pending owner Chrome protocol | LV only |
| Elementor breakpoint mapping (Phase 2 Group K) | Baseline model unverified-for-target on every mapping, tested-width/authored-threshold/bounded-range assignment, straddling flagged with no silent assignment, confirmed 900px scoped-media-query recommendation with Source evidence and no CSS text, widescreen candidates separate from desktop base and Not Detected on the standard ladder, prompt baseline wording corrected (K1, completed by Group M), all unit-tested | none; target device enablement is Phase 3 | LV only |
| Width/state screenshots (Phase 2 Group L) | D4 plan exactly key widths intersected with tested widths, CDP capture inside the emulation attach with failure as Not Detected entry and measurements intact, per-width normalization with only PixelForge UI masked, shared IndexedDB budget degradation to metadata-only, references resolving to entries with explicit absence, state shots labelled with state and width, all unit-tested under fake CDP/cropper/store | none; real capture pending owner Chrome protocol | LV only |
| Responsive fixtures (`tests/fixtures/responsive-*.html`, 7 pages) | Structure-checked by `fixtures.test.js`: authored thresholds 520/560/640/700/900/1100px differ from ladder and Elementor values, fluid page has no media queries, mobile-first page uses min-width, no external resources (Phase 2 A1) | none; visual rendering pending owner Chrome protocol | LV only |
| `extension/mapper.js` | `node --check` green; smoke run on the G/H/I Blueprint shape against the real knowledge pack, authored value selection prefers determinable conflict winner then inline style (Groups G4/G5); full computed pseudo set used for gap CSS, smoke run on J/K/L shape (Group K1); Phase 2 K5/K6: responsive lines only for pack-verified responsive controls with correct suffixes, gap records for the rest, HTML widget never used, equal-to-wider emits no line and return-to-base is explicit, unit-tested against the real pack; Phase 3 A1/A2 baselines + B4 knowledge-version stamping unit-tested (`phase3-groups-a-b.test.js`) | none | LV only |
| `extension/prompt-generator.js` | Phase 2 M1-M4: four-class responsive setup with baseline unverified-for-target and no baseline-setting instruction, per-device tables naming tested widths with Not Detected untested modes, per-section tablet/mobile summaries tracing to change records, checklist widths from tested ladder plus confirmed-threshold neighbours, unit-tested (`phase2-groups-m-n-o-p.test.js`); `node --check` green; smoke generation on the G/H/I Blueprint shape incl. page-geometry and conflict lines (Groups G/H); colour-role, font-source, spacing-scale and suggested-name/background section lines, smoke generation on J/K/L shape (Groups J/K/L); logo/nav/footer-structure, interaction-inventory and overlay lines, smoke generation on M/N/O shape (Groups M/N/O); screenshot-evidence lines + Not Detected gaps, smoke generation on P/Q shape (Groups P/Q) | none | LV only |
| `extension/compare.js` | `node --check` green (baseline 2026-12-10); separation from the Group P engine asserted by code/README checks (Group P8) | none | LV only |
| `extension/screenshots.js` | `node --check` green; viewport/header/section/footer/full-page records, stitching seams/sticky interference, CDP clip + fallback, normalization merge, budget/quota degradation, failure/cancel honesty under fake captureVisibleTab/CDP/cropper/page-runner (Group P, `groups-p-q.test.js`) | none; real capture pending Group T | LV only |
| `extension/capture-store.js` | `node --check` green; IndexedDB Blueprint/screenshot storage, fallback honesty, pruning, clear-capture under fake IndexedDB/chrome storage (Groups P6/Q5) | none; real IndexedDB pending Group T | LV only |
| `extension/privacy.js` | `node --check` green; D5 URL policy table identical to capture.js copy, token-URL fixture, visible email/phone kept (Groups Q3/Q4) | none | LV only |
| `extension/capture-qa.js` | `node --check` green; Phase 2 N1-N4: 9 responsive QA checks (21 total) pass clean and trip on corrupted Blueprints, privacy markers absent, clear-capture residue checked; 12 capture/measurement QA checks pass clean on the fabricated capture and every check trips on a corrupted Blueprint with failure mirrors in limitations + confidence summary; copy in capture.js byte-identical; refresh after screenshot/responsive merges asserted (Group R, `groups-r-s-t.test.js`) | none; real failure modes pending T3 | LV only |
| `docs/chrome-validation-protocol.md` | Combined 76-step owner protocol: Phase 1 T3 Steps 1-27 plus Phase 2 Steps 28-40 (ladder settings, Responsive Scan, authored confirmation, bounded wording, open states, width screenshots, debugger-denied fallback, cancel, emulation restored, clear) plus auto-menu Steps 41-46 (hamburger, mega menu, no-toggle Not Detected, navigating-toggle abort/restore, pill parity, manual still works; no preview steps, preview deferred by owner) plus Phase 3 Steps 47-59 (target unknown defaults, invalid declaration rejection, declared persistence, unknown and declared no-Pro export wording, pack identity, addon justification earned/not earned, designated-page detection on classic/non-Elementor/ambiguous/Atomic fixtures, pill parity, Clear Target Profile, Clear Stored Capture removing target profile, Blueprint knowledge spot-check) plus Phase 4 Steps 60-64 (pattern gap block placement on layered-backgrounds.html, hostile pseudo filtering visible in the export on gradient-overlay-pseudo.html, responsive media block on responsive-fluid.html, unfillable and reference-only wording with Custom CSS declared Unavailable, popup and pill CSS summary parity with CSS QA in the Blueprint) plus Phase 5 Steps 65-70 (asset panel grouping and statuses on assets-rich-media.html, manifest JSON/CSV export, per-asset download success with recorded status, restricted failure honesty and excluded tracking assets on assets-tracking-hidden.html, bulk same-origin download with licence warning and skipped list, prompt Asset Mapping and summary parity) plus Phase 6 Steps 71-76 (individual guide downloads and filenames, popup bundle contents with screenshot images, pill metadata-only bundle, absent header/footer stub guides, export QA failure visibility, manifest integration and asset reference resolution), exact button names, Expected/Evidence per step, Failure report template; coverage asserted by test (Phase 2 P2, Phase 3 P2, Phase 4 M2, Phase 5 M2, Phase 6 L2) | not executed; combined session pending-owner (D8/D9, Phase 4 D6, Phase 5 D8, Phase 6 D8) | LV only |
| `extension/auto-menu.js` + auto-menu in `responsive.js`/`content/capture.js` | Detection scoring/refusals/ambiguity, page-side candidate/click/state/cleanup modes, orchestration open-capture-close-verify, navigation abort/restore, cancel/error close paths, Blueprint merge, prompt Menu state row, QA/validator click-evidence rules, all unit-tested (`tests/capture/auto-menu.test.js`, 21 tests) under fabricated runners/DOM stub | none; real Chrome pending protocol Steps 41-46 | LV only |
| `docs/phase-2-closeout.md` | P1 validation counts, P4 per-criterion verdicts (met on local evidence, Chrome confirmation pending P3), P5 gap statuses G9/G6/G17/G11/G7/G1/G2, Q1/Q2/Q3/Q10 partial, F6 size figure, Phase 3 handoff | n/a | LV |
| `docs/phase-1-closeout.md` | T1 validation counts, T4 per-criterion verdicts (met on local evidence, Chrome confirmation pending T3), T5 gap statuses and Phase 2 handoff | n/a | LV |
| `docs/privacy-audit.md` | Per-field-group audit over Groups B-P vs v4 section 27, written 2026-12-10 (Group Q1); Phase 3 section added 2026-12-10 (Group O3) with per-field verdicts for knowledge version, declaration, stored profile, detection, registry export, decisions, addon records, QA mirrors and prompt lines, marker-tested | n/a | LV |
| `docs/phase-3-closeout.md` | P1 validation counts, P4 per-criterion verdicts vs v4 section 33 (met on local evidence, Chrome confirmation pending P3), P5 gap statuses G8/G13 closed LV, G7/G11 remainders closed for Phase 3 scope, G18 partial, Q7/Q8 partial and not solved, Phase 4 handoff | n/a | LV |
| `tools/scan-knowledge-provenance.js` (Phase 3 O1) | Read-only provenance scan over 22 files at Phase 3 O1, extended in Phase 4 L2 to 30 files (runtime knowledge, hand-written base, mapper catalogues, Phase 3 docs, CSS translation text and catalogues, Phase 4 docs), 0 findings; injected PHP/API/long-string fragments in temp copies trip it; limits stated in tool header (tripwire, not proof of originality) | none | LV only |
| `tools/distill-knowledge.js` (Phase 3) | Node tests + regeneration runs only; pack identity/fingerprint (A-B) and profile/overlay/reconciliation generation (C-D, `tools/knowledge-profiles.js`) asserted in `tests/capture/phase3-groups-a-b.test.js` + `phase3-groups-c-d.test.js`; loader+15 chunks each under 105000-byte cap | none | LV only |
| Runtime knowledge files `extension/knowledge/pack-knowledge.js` + `pack-widgets-*.js` (Phase 3) | A3 integrity report re-reads counts/coverage/chunk sizes (15 chunks, deliberate C update); C1 matrix + C2-C10 profile assertions re-read pack/runtime; loader+chunks assembled in a fresh vm sandbox per test | none | LV only |
| Hand-written knowledge base `extension/knowledge/elementor-knowledge.js` (Phase 3) | Reconciled against pack at distill time (32 discrepancies listed, D1/D2), merged as labelled overlay with per-target verification status (D3/D4/D6); mapper reads via knowledgeFor() with provenance | none | LV only |
| Mapper decision engine `extension/mapper.js` (Phase 3) | A1 baselines + A2 snapshot (regenerated deliberately for C/D provenance keys, choices/prompt unchanged); C9 partial lower-confidence/preference, C10 absence routing, D3 provenance, D4 unverified-class gap flag asserted. Groups E-F: coverage index, pattern catalogue, confidence rules, candidate generation, six-step decision records stored in Blueprint, evidence-derived reasons asserted in `phase3-groups-e-f.test.js` (13 tests); A2 baseline regenerated deliberately, widget choices identical. Groups G-H: property-matching audit (native 360 to 2030 of 4250 pairs), Advanced flavour matching, responsive mode-status decisions, classified gaps, duplicate CSS check asserted in `phase3-groups-g-h.test.js`; A2 baseline regenerated deliberately again, choices identical, diffs are target flags/control ids/new native assignments. Groups I-J: designated-page signal reader, declared/detected/export merge with conflicts, availability gates (Pro/Custom CSS/breakpoint/dependency/Atomic warning) asserted in `phase3-groups-i-j.test.js` (13 tests); A2 baseline regenerated deliberately, choices identical, diffs are target ask line and form/nav fallback wording. Groups K-L: addon catalogue/justification/one-pack consistency and mapping QA family asserted in `phase3-groups-k-l.test.js` (13 tests); A2 baseline regenerated deliberately, choices identical, diffs are Mapping QA counts, addon-none line and old regex form note removal | none | LV only |
| Target environment handling (Phase 3) | Groups G-H: ask-and-label target record (per-field source/evidence/confidence/date, unknown first-class, declared never upgraded), declaration validation with whole-input rejection, local profile store with clear and export snapshot, unverified labelling in decisions/prompt, baseline drift records and E5 confidence effects asserted in `phase3-groups-g-h.test.js` (11 tests with Group G); Groups I-J add designated-page passive signal reading (`docs/target-detection.md` S1-S10 inventory; designated + user gesture required or nothing read; presence-only detection, suggestions never facts, conflicts recorded, registry only from user-provided export), editor-mode field and Atomic warning, and availability-aware gating (Pro reroute/fallback, Custom CSS unfillable-gap state with no paste instruction, breakpoint mode gates with user tasks, dependency records with assumed_installed false) asserted in `phase3-groups-i-j.test.js`; Groups M-N add prompt knowledge honesty (source/coverage traceability per block, three-state unverified wordings, pack identity/provenance/ask-to-confirm in setup, decision-recomputed mapping summary, corpus output scanner for invented widgets/controls) and interface wiring (popup Target Elementor site declaration controls with unknown defaults and invalid rejection, designated-page Read Target Signals gesture in popup and pill, shared target-ui.js summary/snapshot, service-worker PF_GET/SAVE/CLEAR_TARGET_PROFILE + PF_SAVE_TARGET_DETECTION validated contract with prior kept, pill parity with popup-only editing stated, manifest permissions/version untouched) asserted in `phase3-groups-m-n.test.js` (11 tests); Groups O-P add provenance scan, clear-capture removing target profile/detection end to end with wording on popup/pill/service worker, marker-string privacy re-verification with reader/store/prompt hardening, protocol Steps 47-59 and close-out, asserted in `phase3-groups-o-p.test.js` (11 tests); popup/pill rendering and real designated-page reading pending D8 owner Chrome protocol (Steps 1-59), Q7/Q8 partially answered in `docs/phase-3-closeout.md`, nothing Chrome-verified | none | LV only |
| Mapping QA (Phase 3) | Groups K-L: addon catalogue + justified records + one-pack consistency (K1-K5) and 10-check mapping QA family in capture_qa with limitation/confidence mirrors, decision regression corpus (28 cases) and schema/store validation (L1-L4) asserted in `phase3-groups-k-l.test.js` (13 tests); clean mapping passes, each check trips on corrupted counterpart, A2 baseline regenerated deliberately (choices identical) | none | LV only |
| `extension/knowledge/*.js` (17 files) | `node --check` green; Phase 3 B2/B3 identity+fingerprint and C/D profiles/overlay/absence/pattern records asserted, 15 chunks regenerated under cap | none | LV only |
| `extension/manifest.json` | Parsed by smoke test; version asserted `0.0.2` / `version_name 0.0.02`, MV3 (Group A) | none (extension load in Chrome pending Group T) | LV only |
| `tests/fixtures/*.html` (43 pages, incl. 4 auto-menu `device-view-*.html`, 4 Phase 3 `target-*.html` signal fixtures and 4 Phase 5 `assets-*.html` fixtures plus `assets-sprite.svg`) | Structure-checked by `fixtures.test.js`: doctype/shell, balanced tags, per-case markers, no external resources (Group A) | none; visual rendering pending owner Chrome protocol | LV only |
| `tests/capture/` suite | 548 tests, 548 pass, 0 fail (`node --test "tests/**/*.test.js"`, 2026-12-10; was 527 before Phase 6, 525 before Phase 5 Group M, 505 before Phase 5 Groups I-L, 493 before Phase 5 Groups E-H, 472 before Phase 5 Groups A-D, 459 before Phase 4 Groups I-M, 423 before Phase 4, 412 before Phase 3 Groups O-P, 401 before Phase 3 Groups M-N, 388 before Phase 3 Groups K-L, 371 before Phase 3 Groups I-J, 360 before Phase 3 Groups G-H, 347 before Groups E-F, 332 before Phase 3 Groups C-D, 315 before Phase 3 Groups A-B, 290 before auto-menu, 271 before Phase 2 Groups M-P, 251 before Phase 2 Groups I-L, 223 before Phase 2 Groups E-H, 193 before Groups A-D, 180 before Groups R/S/T, 162 before Groups P/Q, 144 before Groups M/N/O, 125 before Groups J/K/L, 107 before Groups G/H/I, 82 before D/E/F, 58 before B/C) | n/a (Node suite; it verifies logic/shapes, not Chrome) | LV |
| Blueprint baseline snapshot | `tests/capture/baseline-blueprint.json` from fabricated run; regenerated deliberately for Groups B/C, D/E/F, G/H/I, J/K/L, M/N/O, P/Q, R/S and Phase 2 Groups M-P shape changes 2026-12-10 (21 capture_qa checks) (`capture_id` + `captured_at` normalised); validates against `schemas/blueprint.schema.json` root, legacy-stripped shape validates against `$defs/blueprintLegacy` | none | LV only |
| `schemas/blueprint.schema.json` + `schemas/README.md` | Schema parses; fresh capture + baseline + hand-written four-label component validate via hand-rolled validator; invalid label/version/missing-key cases rejected (Groups B1/C1); capture_status/capture_record, selector/attributes/media/background/selection defs and F6 normalization + measured Blueprint sizes documented (Groups D/E/F); box_model/geometry/layout/layout_item/inline_style/authored rule/conflict/hifi coverage/page_geometry defs and G/H/I size impact documented (Groups G/H/I); section 5.5 record, component detail, pseudo-element, background-analysis, colour-role, icon-family and fonts defs plus J/K/L size impact documented (Groups J/K/L); landmark detection/structure, shadow, overlay and interaction defs plus M/N/O size impact documented (Groups M/N/O); screenshot entry/container, normalization and privacy-record defs plus P/Q storage design and size impact documented (Groups P/Q); responsive inner-shape contract, capture_qa responsive group and Phase 2 M-P documentation; Phase 3 B1/B5/B6 pack identity design, knowledgeVersionRecord union contract and update discipline, placeholder/filled/provenance-free cases unit-tested; Groups G-H targetEnvironmentRecord union and decision G fields, placeholder/recorded schema validation unit-tested; Groups I-J detected/declared-and-detected sources, editor_mode field, user-provided-export source and gate/dependency/atomic record shapes documented in schemas/README and schema-validated in `phase3-groups-i-j.test.js` | n/a | LV |

| `extension/css-translation.js` (Phase 4 Groups D-E) | `node --check` green; declaration sanitizer, URL labelling with privacy token stripping, importance and hiding rules, global/leakage rejection, selector construction and render-structure validation, syntax validation and translation-record safety validation unit-tested over the hostile corpus and harness cases (`phase4-groups-a-e.test.js`), all LV | none; real Chrome pending combined owner session | LV only |
| CSS translation records in `extension/mapper.js` (Phase 4 Groups B-C) | Pairing records, conflict honesty, source context marked never-to-paste, media wrapping, record cross-references and Blueprint fill unit-tested over fabricated components, all LV | none | LV only |
| Prompt CSS honesty in `extension/prompt-generator.js` (Phase 4 Groups C-E surface) | Conflict both-values wording, unverified inner-class flag, unknown-origin label, sanitization drop naming, media behaviour and unfillable wording unit-tested, all LV | none | LV only |
| Gap coverage, responsive generation and placement (Phase 4 Groups F-H) | Pattern-only declarations with padding/radius native, native-vs-gap splits per pack controls, fidelity labels and alternatives, no `@keyframes` generated, 900px exact scoped query with `css_generated` record reference, bounded threshold fallback, return-to-base explicit rule, inherited-equal skip record, per-device state/pseudo media context, nested and Theme Builder hierarchy paths, D4 class assignment, left-to-native reconciliation and prompt/record responsive wording unit-tested over fabricated components (`phase4-groups-f-h.test.js`), all LV | none; real Chrome pending combined owner session | LV only |
| `css_translations` schema and store validation (Phase 4 B2/B4) | Placeholder, recorded and old-shape Blueprints schema-validated; malformed records and unfiltered unsafe CSS rejected by schema, store and service-worker validators in Node tests, all LV | none; real storage pending combined owner session | LV only |

| Prompt CSS honesty completion (Phase 4 Group I) | Placement-complete gap blocks in all three gate states (limitation, classification, hierarchy path, paste location, class instruction, selector statement, responsive behaviour, left-to-native, reference-only unavailable wording preserved), translation summary recomputed from records with zero-gap honesty, conflict and authored-vs-computed wording naming both values, prompt-wide no-source-selector scanner passing the harness corpus and failing planted leaks, asserted in `phase4-groups-i-m.test.js`, all LV | none; real Chrome pending combined owner session Steps 60-64 | LV only |
| CSS QA family (Phase 4 Group J) | 10-check `css` family in capture_qa (scoped-with-selector, flavour match, unsafe filtered, placement complete, limitation labelled, duplicate documented, media labelled, content not in CSS with pseudo-decoration exception named, url labelled, syntax valid) passing clean runs and failing each planted violation by name; failures mirror into limitations and confidence summary and survive capture refresh; mapping scope check reads final CSS rule by rule; decision regression corpus gains 5 CSS cases with exact selector, media-line and CSS expectations, all LV | none; real Chrome pending Steps 60-64 | LV only |
| Popup and pill CSS summary parity (Phase 4 Group K) | Identical CSS translation line (block count, unfillable gaps, sanitization drops; honest not-recorded line before mapping) in popup summary, pill summary and both post-export status lines; extension README CSS documentation grep-audited against behaviour, LV labelled; manifest version and permissions unchanged, all LV | none; real rendering pending Steps 60-64 | LV only |
| Privacy and provenance re-verification (Phase 4 Group L) | Marker strings absent from translation records, generated CSS and prompt including authored pseudo copying (text-bearing pseudo content dropped and recorded, recorded values redact content text and token-bearing URLs, token url() parameters stripped with names recorded); provenance scan extended to translation text and catalogues, 30 files, 0 findings, limits stated in the tool header, all LV | none | LV only |
| `docs/phase-4-closeout.md` | M1 validation counts, M4 per-criterion verdicts vs v4 section 34 (met on local evidence, Chrome confirmation pending M3), M5 gap statuses G10/G7/G11/G18 and Q9, Phase 5 handoff of labelled url() asset references | n/a | LV |
| `docs/phase-5-closeout.md` | M1 validation counts (527 tests, 37 JS files checked, provenance scan 32 files 0 findings), M4 per-criterion verdicts vs v4 section 35 (met on local evidence, Chrome confirmation pending M3), M5 gap statuses G3/G7/G11/G18 and Q6 partial, Phase 6 handoff of the Asset Library and manifest contract; D2 bulk-download copyright risk flagged | n/a | LV |

| `extension/asset-library.js` (Phase 5 Groups B-H) | `node --check` green; pure normalization unit-tested over the fabricated asset harness (`phase5-groups-a-d.test.js`): dedupe by cleaned/resolved URL, srcset/picture variants with descriptors and current candidate, header/footer/section/page grouping, dimension/format evidence, tracking/hidden exclusion with reasons, cap truncation with limitation, reference integrity and re-map idempotency with download preservation; grep test proves no fetch/XHR/chrome/DOM in the core; Groups E-H unit-tested in `phase5-groups-e-h.test.js`: classification corpus incl. ambiguous unclassified, provenance/stock/CDN/hosted-font flags with licence never claimed over records/manifest/CSV, status transitions (downloaded/downloadable only via recorded user-triggered outcome, restricted/missing need error detail, possibly-expired acknowledgement), destinations validated against the runtime pack whitelist (HTML widget never suggested) with F2 completeness, CSS url() merge + cross-references both ways + prompt gap asset id, deterministic manifest JSON, CSV quoting round-trip, reference resolution planted-failure by name, all LV | none; real Chrome pending combined owner session | LV only |
| Asset discovery in `extension/content/capture.js` (Phase 5 Group C) | Node tests via vm + DOM stub over a fabricated rich-media page: favicon/touch/preload/og/twitter with token stripping and stripped names, sprite/mask/border/list/cursor, image input, embed/object/iframe, declared font files with host classification and embedded data font, material hidden menu image, tracker exclusion input, asset cap counting and asset_discovery Not Detected honesty; capture contains no fetch, all LV | none; real Chrome pending combined owner session | LV only |
| Asset schema and store validation (Phase 5 B3/B4) | assetFlat/assetRecord union and asset_library summary schema-validated for new, old and malformed shapes (malformed status/kind rejected); store and service-worker validation reject downloaded-without-record, token-bearing URLs and dangling references by name while clean Blueprints still store, all LV | none | LV only |
| Asset fixtures (`tests/fixtures/assets-*.html`, Phase 5 A2) | Structure-checked by `fixtures.test.js`: rich media, head/metadata with fixture token marker, font-face declarations, tracking/hidden cases, local/data URLs only, README and index coverage, all LV | none; rendering pending combined owner session | LV only |

| Export set model (Phase 6 Groups A-B) | `generateExports` builds main/header/footer guides plus manifest JSON/CSV in one mapper pass; host-and-date filenames with hostile-host sanitization and fallback; exports record persisted on the Blueprint (filenames, kinds, counts, QA; guide content never stored) validated by schema union and capture-store `exportsErrors`; export summary line recomputed from records; asserted in `phase6-groups-a-l.test.js` | none | LV only |
| Main Page guide, nineteen parts (Phase 6 Group C) | All nineteen v4 section 15 parts present in order on rich and empty fabricated cases; empty data stated Not Detected per part; Part 05 header reference only with sibling filename; Part 07 whole-page container hierarchy tree; Part 12 asset mapping before Part 18 limitations; Part 15 indexes every Custom CSS gap block across guides exactly once; Part 17 screenshot references before limitations; asserted in `phase6-groups-a-l.test.js` | none | LV only |
| Standalone Header/Footer guides (Phase 6 Groups D-E) | Each guide self-contained (Theme Builder instructions, element blocks, responsive behaviour, asset subset, screenshot references, limitations, own checklist); no collapsible parts and no main-guide part references; absent header/footer produce honest Not Detected stub guides with Scan/Pick instructions and no invented element blocks; asserted in `phase6-groups-a-l.test.js` | none | LV only |
| Asset manifest integration (Phase 6 Group F) | Manifest JSON/CSV byte-equal to Phase 5 `buildManifest`/`buildManifestCsv`; excluded entries kept; every guide asset id resolves to a manifest entry including excluded; header/footer subsets grouped from `used_in[]` with reuse cross-referenced; planted downloaded-without-record claim called out; manifest source URL token-stripped; asserted in `phase6-groups-a-l.test.js` | none | LV only |
| Screenshot references (Phase 6 Group G) | Per-entry status and availability honesty (captured with bundle filename when bytes supplied, captured metadata-only with IndexedDB wording, captured-not-stored with reason, Not Detected with reason, seam lines labelled capture artifacts, unresolved section refs named, zero screenshots stated Not Detected); asserted in `phase6-groups-a-l.test.js` | none | LV only |
| Export bundle ZIP (Phase 6 Group H) | Hand-rolled uncompressed store-method ZIP, deterministic for identical input, duplicate entry names refused; popup shape carries guides, manifest and screenshot PNGs; pill shape carries guides and manifest only; no asset files bundled; independent central-directory walk in tests; asserted in `phase6-groups-a-l.test.js` | none | LV only |
| Export QA and privacy (Phase 6 Groups I-J) | Ten export QA checks (nineteen parts, guides separate, asset references resolve, CSS copy-pasteable, screenshot references, confidence/limitations visible, token-free, no HTML widget recommendation, no em/en dashes, manifest present); planted token stripped from every file including manifest; failures named in Part 18 and status line, download never silently blocked (decision D6); asserted in `phase6-groups-a-l.test.js` | none | LV only |
| Export UI wiring (Phase 6 Group K) | Popup Download Main Page/Header/Footer Guide and Download Export Bundle buttons with visible-content screenshot warning; popup bundle reads screenshot bytes from IndexedDB on explicit click only; pill Export Build Guides downloads metadata-only bundle with labelled honesty; README claims traced to code; manifest permissions and version unchanged; asserted in `phase6-groups-a-l.test.js` | none | LV only |
| `docs/phase-6-closeout.md` | L1 validation counts, L4 per-criterion verdicts vs v4 section 36 (met on local evidence, Chrome confirmation pending-owner), gap statuses G1/G2/G4/G11/G15/G16/G18, Phase 7 handoff contract | none | LV only |

| Minimal UI, automatic pipeline (owner order 2026-12-11, PF7-002) | Popup and pill reduced to Scan This Page, status, Cancel, prompt box, Copy Prompt (popup also Download .md); high-fidelity always on, Responsive Scan with auto-menu, header/footer, assets, mapping and gap CSS automatic; combined copy text = Main Page guide + Header guide + Footer guide verbatim from generateExports; WordPress/target/asset/compare UI removed, engines kept; asserted in tests/ui-simplification.test.js plus updated UI assertions across phase test files | owner loaded 0.0.02 in Chrome 2026-12-11 (load only); new UI and scan not yet Chrome-verified | LV only |
| Scan scopes + Image box (owner order 2026-12-12, PF7-004) | Popup and pill: four small options Scan Section (click-to-pick, section-only prompt), Scan Full Page, Scan Header, Scan Footer; view chips removed, scope selects shown prompt, Copy copies shown text; loading spinner/stage/bar and Cancel kept; automatic hifi/responsive/mapping per scope; per-image Image box spec (size, aspect ratio, object-fit, radius, container offset, decorative pseudo/offset-shape layers, Not Detected where uncaptured); standalone Section Build Prompt | not yet checked by owner in Chrome | LV only |

## Update rules

1. A module moves to CV only with dated real-Chrome evidence (protocol
   step, fixture page, result) recorded in its row. Group T owns the
   first CV pass.
2. New Phase 1 behaviour adds or updates its module row in the same
   change that ticks the todo item; the evidence note in
   `docs/phase-1-todo.md` and this table must agree.
3. A failing or unrun check is recorded as such. Silence means not
   verified, never implied verified.

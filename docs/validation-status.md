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
| `extension/mapper.js` | `node --check` green; smoke run on the G/H/I Blueprint shape against the real knowledge pack, authored value selection prefers determinable conflict winner then inline style (Groups G4/G5); full computed pseudo set used for gap CSS, smoke run on J/K/L shape (Group K1); Phase 2 K5/K6: responsive lines only for pack-verified responsive controls with correct suffixes, gap records for the rest, HTML widget never used, equal-to-wider emits no line and return-to-base is explicit, unit-tested against the real pack | none | LV only |
| `extension/prompt-generator.js` | Phase 2 M1-M4: four-class responsive setup with baseline unverified-for-target and no baseline-setting instruction, per-device tables naming tested widths with Not Detected untested modes, per-section tablet/mobile summaries tracing to change records, checklist widths from tested ladder plus confirmed-threshold neighbours, unit-tested (`phase2-groups-m-n-o-p.test.js`); `node --check` green; smoke generation on the G/H/I Blueprint shape incl. page-geometry and conflict lines (Groups G/H); colour-role, font-source, spacing-scale and suggested-name/background section lines, smoke generation on J/K/L shape (Groups J/K/L); logo/nav/footer-structure, interaction-inventory and overlay lines, smoke generation on M/N/O shape (Groups M/N/O); screenshot-evidence lines + Not Detected gaps, smoke generation on P/Q shape (Groups P/Q) | none | LV only |
| `extension/compare.js` | `node --check` green (baseline 2026-12-10); separation from the Group P engine asserted by code/README checks (Group P8) | none | LV only |
| `extension/screenshots.js` | `node --check` green; viewport/header/section/footer/full-page records, stitching seams/sticky interference, CDP clip + fallback, normalization merge, budget/quota degradation, failure/cancel honesty under fake captureVisibleTab/CDP/cropper/page-runner (Group P, `groups-p-q.test.js`) | none; real capture pending Group T | LV only |
| `extension/capture-store.js` | `node --check` green; IndexedDB Blueprint/screenshot storage, fallback honesty, pruning, clear-capture under fake IndexedDB/chrome storage (Groups P6/Q5) | none; real IndexedDB pending Group T | LV only |
| `extension/privacy.js` | `node --check` green; D5 URL policy table identical to capture.js copy, token-URL fixture, visible email/phone kept (Groups Q3/Q4) | none | LV only |
| `extension/capture-qa.js` | `node --check` green; Phase 2 N1-N4: 9 responsive QA checks (21 total) pass clean and trip on corrupted Blueprints, privacy markers absent, clear-capture residue checked; 12 capture/measurement QA checks pass clean on the fabricated capture and every check trips on a corrupted Blueprint with failure mirrors in limitations + confidence summary; copy in capture.js byte-identical; refresh after screenshot/responsive merges asserted (Group R, `groups-r-s-t.test.js`) | none; real failure modes pending T3 | LV only |
| `docs/chrome-validation-protocol.md` | Combined 46-step owner protocol: Phase 1 T3 Steps 1-27 plus Phase 2 Steps 28-40 (ladder settings, Responsive Scan, authored confirmation, bounded wording, open states, width screenshots, debugger-denied fallback, cancel, emulation restored, clear) plus auto-menu Steps 41-46 (hamburger, mega menu, no-toggle Not Detected, navigating-toggle abort/restore, pill parity, manual still works; no preview steps, preview deferred by owner), exact button names, Expected/Evidence per step, Failure report template; coverage asserted by test (Phase 2 P2) | not executed; combined session pending-owner (D8/D9) | LV only |
| `extension/auto-menu.js` + auto-menu in `responsive.js`/`content/capture.js` | Detection scoring/refusals/ambiguity, page-side candidate/click/state/cleanup modes, orchestration open-capture-close-verify, navigation abort/restore, cancel/error close paths, Blueprint merge, prompt Menu state row, QA/validator click-evidence rules, all unit-tested (`tests/capture/auto-menu.test.js`, 21 tests) under fabricated runners/DOM stub | none; real Chrome pending protocol Steps 41-46 | LV only |
| `docs/phase-2-closeout.md` | P1 validation counts, P4 per-criterion verdicts (met on local evidence, Chrome confirmation pending P3), P5 gap statuses G9/G6/G17/G11/G7/G1/G2, Q1/Q2/Q3/Q10 partial, F6 size figure, Phase 3 handoff | n/a | LV |
| `docs/phase-1-closeout.md` | T1 validation counts, T4 per-criterion verdicts (met on local evidence, Chrome confirmation pending T3), T5 gap statuses and Phase 2 handoff | n/a | LV |
| `docs/privacy-audit.md` | Per-field-group audit over Groups B-P vs v4 section 27, written 2026-12-10 (Group Q1) | n/a | LV |
| `extension/knowledge/*.js` (12 files) | `node --check` green (baseline 2026-12-10) | none | LV only |
| `extension/manifest.json` | Parsed by smoke test; version asserted `0.0.2` / `version_name 0.0.02`, MV3 (Group A) | none (extension load in Chrome pending Group T) | LV only |
| `tests/fixtures/*.html` (35 pages, incl. 4 auto-menu `device-view-*.html`) | Structure-checked by `fixtures.test.js`: doctype/shell, balanced tags, per-case markers, no external resources (Group A) | none; visual rendering pending owner Chrome protocol | LV only |
| `tests/capture/` suite | 315 tests, 315 pass, 0 fail (`node --test "tests/**/*.test.js"`, 2026-12-10; was 290 before auto-menu, 271 before Phase 2 Groups M-P, 251 before Phase 2 Groups I-L, 223 before Phase 2 Groups E-H, 193 before Groups A-D, 180 before Groups R/S/T, 162 before Groups P/Q, 144 before Groups M/N/O, 125 before Groups J/K/L, 107 before Groups G/H/I, 82 before D/E/F, 58 before B/C) | n/a (Node suite; it verifies logic/shapes, not Chrome) | LV |
| Blueprint baseline snapshot | `tests/capture/baseline-blueprint.json` from fabricated run; regenerated deliberately for Groups B/C, D/E/F, G/H/I, J/K/L, M/N/O, P/Q, R/S and Phase 2 Groups M-P shape changes 2026-12-10 (21 capture_qa checks) (`capture_id` + `captured_at` normalised); validates against `schemas/blueprint.schema.json` root, legacy-stripped shape validates against `$defs/blueprintLegacy` | none | LV only |
| `schemas/blueprint.schema.json` + `schemas/README.md` | Schema parses; fresh capture + baseline + hand-written four-label component validate via hand-rolled validator; invalid label/version/missing-key cases rejected (Groups B1/C1); capture_status/capture_record, selector/attributes/media/background/selection defs and F6 normalization + measured Blueprint sizes documented (Groups D/E/F); box_model/geometry/layout/layout_item/inline_style/authored rule/conflict/hifi coverage/page_geometry defs and G/H/I size impact documented (Groups G/H/I); section 5.5 record, component detail, pseudo-element, background-analysis, colour-role, icon-family and fonts defs plus J/K/L size impact documented (Groups J/K/L); landmark detection/structure, shadow, overlay and interaction defs plus M/N/O size impact documented (Groups M/N/O); screenshot entry/container, normalization and privacy-record defs plus P/Q storage design and size impact documented (Groups P/Q); responsive inner-shape contract, capture_qa responsive group and Phase 2 M-P documentation | n/a | LV |

## Update rules

1. A module moves to CV only with dated real-Chrome evidence (protocol
   step, fixture page, result) recorded in its row. Group T owns the
   first CV pass.
2. New Phase 1 behaviour adds or updates its module row in the same
   change that ticks the todo item; the evidence note in
   `docs/phase-1-todo.md` and this table must agree.
3. A failing or unrun check is recorded as such. Silence means not
   verified, never implied verified.

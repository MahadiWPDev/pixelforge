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
per D9; nothing is CV.

| Module | LV evidence | CV evidence | Status |
| --- | --- | --- | --- |
| `extension/content/capture.js` | `node --check` green (all extension JS files, 2026-12-10); Node tests via vm + DOM stub: helpers, mode shapes, no-global-leak, baseline snapshot (Group A); capture_environment, evidence map, Not Detected records, confidence summary, generated limitations (Groups B/C, `blueprint-model.test.js`); controls/progress/cancel/picker/landmark/scroll/own-UI, selector re-resolution, attribute allowlist, media, hidden inventory, text/caps, 108-property styles + normalization (Groups D/E/F, `groups-d-e-f.test.js`); inline style capture with section 27 filtering, box_model/geometry/spacing attribution/caveats, filled page_geometry, layout classification/flex/grid rules/summaries/pattern exceptions (Groups G/H/I, `groups-g-h-i.test.js`); 5.5 section records/naming/boundaries, 5.6 detail records, full pseudo capture/classification/asset refs/absence honesty, tokens/roles/type scale, fonts inventory, background analysis (Groups J/K/L, `groups-j-k-l.test.js`); ranked landmark detection/structure, shadow traversal, record-only iframes, canvas/SVG/video records, overlays, interactions inventory (Groups M/N/O, `groups-m-n-o.test.js`); D5 URL sanitizer + assembly sweep, form/contenteditable value exclusion, visual-state fields, screenshot normalization/scroll/state/hide-UI modes (Groups P/Q, `groups-p-q.test.js`); capture_qa at end of capture (Group R) | none | LV only |
| `extension/popup.js` | `node --check` green; summary shaping + schema-version acceptance unit-tested via vm stub (Groups B3/B5); pass-state honesty on responsive/hifi failure by code review; controls/progress shaping identical to pill, Scan/Pick Header/Footer + Cancel wiring, partial/cancelled handling and storage-quota honesty by code review + shaping tests (Groups D1-D5); hifi failure limitation de-duplication by code review (Group G5); pre-capture viewport shot, screenshot pass wiring, IndexedDB storage + clear-capture control by code review, engine/store behaviour harness-tested (Groups P/Q); flow order + QA summary/refresh asserted (Group S) | none; rendering pending Group T | LV only |
| `extension/background/service-worker.js` | `node --check` green; `validateBlueprint` + PF_CAPTURE_RESULT wiring unit-tested via vm chrome stub: invalid payload stores error, keeps prior capture (Group B6); capture_status validation, progress messages ignored/not stored, PF_CANCEL_BREAKPOINTS partial marking (Groups D2/D3); PF_GET_CAPTURE/PF_CLEAR_CAPTURE + screenshot pass + IndexedDB store wiring unit-tested via vm chrome/IndexedDB stubs (Groups P/Q); PF_PRE_CAPTURE_SHOT, screenshot cancel, badge and capture_qa validation unit-tested via vm chrome stub (Group S) | none; real storage pending Group T | LV only |
| `extension/pill/pill.js` | `node --check` green; summary shaping + schema-version acceptance unit-tested via vm stub (Groups B3/B5); controls/progress shaping identical to popup, Scan/Pick Header/Footer + Cancel buttons in code (Groups D1-D5); Clear Capture button + PF_GET_CAPTURE read path in code (Groups P/Q); pre-scroll shot request + cancel messages + QA summary asserted (Group S) | none; rendering pending Group T | LV only |
| `extension/hifi.js` | `node --check` green; authored pseudo-rule linking and state-slot fill asserted under fake CDP (Groups J2/K1); hover/focus/active forcing with tested/no-difference records, authored keyframe names and shadow-entry skip asserted under fake CDP (Groups N1/O1/O4); authored-evidence fill + summary/limitations update tested with a fake CDP chrome stub (Group C6); progress + cancel with pseudo-state release/untag/detach asserted under fake CDP (Groups D2/D3); media/origin/cascade/conflict/coverage records, honest off/on/forced-fail outcomes, per-node pseudo-state release on success/error/cancel with cleanup record asserted under fake CDP (Groups G1-G6, `groups-g-h-i.test.js`) | none; real CDP pending Group T | LV only |
| `extension/responsive.js` | `node --check` green; merge honesty (capture_environment, Not Detected removal, stale limitation removal) unit-tested (Group C6); per-width progress + cancel with emulation clear/detach asserted under fake debugger (Groups D2/D3); selector-identity verification, responsive_variations/detail slot fill unit-tested on new-shape Blueprints (Group J5) | none; real debugger emulation pending Group T | LV only |
| `extension/mapper.js` | `node --check` green; smoke run on the G/H/I Blueprint shape against the real knowledge pack, authored value selection prefers determinable conflict winner then inline style (Groups G4/G5); full computed pseudo set used for gap CSS, smoke run on J/K/L shape (Group K1) | none | LV only |
| `extension/prompt-generator.js` | `node --check` green; smoke generation on the G/H/I Blueprint shape incl. page-geometry and conflict lines (Groups G/H); colour-role, font-source, spacing-scale and suggested-name/background section lines, smoke generation on J/K/L shape (Groups J/K/L); logo/nav/footer-structure, interaction-inventory and overlay lines, smoke generation on M/N/O shape (Groups M/N/O); screenshot-evidence lines + Not Detected gaps, smoke generation on P/Q shape (Groups P/Q) | none | LV only |
| `extension/compare.js` | `node --check` green (baseline 2026-12-10); separation from the Group P engine asserted by code/README checks (Group P8) | none | LV only |
| `extension/screenshots.js` | `node --check` green; viewport/header/section/footer/full-page records, stitching seams/sticky interference, CDP clip + fallback, normalization merge, budget/quota degradation, failure/cancel honesty under fake captureVisibleTab/CDP/cropper/page-runner (Group P, `groups-p-q.test.js`) | none; real capture pending Group T | LV only |
| `extension/capture-store.js` | `node --check` green; IndexedDB Blueprint/screenshot storage, fallback honesty, pruning, clear-capture under fake IndexedDB/chrome storage (Groups P6/Q5) | none; real IndexedDB pending Group T | LV only |
| `extension/privacy.js` | `node --check` green; D5 URL policy table identical to capture.js copy, token-URL fixture, visible email/phone kept (Groups Q3/Q4) | none | LV only |
| `extension/capture-qa.js` | `node --check` green; 12 capture/measurement QA checks pass clean on the fabricated capture and every check trips on a corrupted Blueprint with failure mirrors in limitations + confidence summary; copy in capture.js byte-identical; refresh after screenshot/responsive merges asserted (Group R, `groups-r-s-t.test.js`) | none; real failure modes pending T3 | LV only |
| `docs/chrome-validation-protocol.md` | 27-step owner protocol; coverage of every Phase 1 user-visible behaviour asserted by test (Group T2) | not executed; T3 pending-owner (D9) | LV only |
| `docs/phase-1-closeout.md` | T1 validation counts, T4 per-criterion verdicts (met on local evidence, Chrome confirmation pending T3), T5 gap statuses and Phase 2 handoff | n/a | LV |
| `docs/privacy-audit.md` | Per-field-group audit over Groups B-P vs v4 section 27, written 2026-12-10 (Group Q1) | n/a | LV |
| `extension/knowledge/*.js` (12 files) | `node --check` green (baseline 2026-12-10) | none | LV only |
| `extension/manifest.json` | Parsed by smoke test; version asserted `0.0.2` / `version_name 0.0.02`, MV3 (Group A) | none (extension load in Chrome pending Group T) | LV only |
| `tests/fixtures/*.html` (24 pages) | Structure-checked by `fixtures.test.js`: doctype/shell, balanced tags, per-case markers, no external resources (Group A) | none; visual rendering pending owner Chrome protocol | LV only |
| `tests/capture/` suite | 193 tests, 193 pass, 0 fail (`node --test "tests/**/*.test.js"`, 2026-12-10; was 180 before Groups R/S/T, 162 before Groups P/Q, 144 before Groups M/N/O, 125 before Groups J/K/L, 107 before Groups G/H/I, 82 before D/E/F, 58 before B/C) | n/a (Node suite; it verifies logic/shapes, not Chrome) | LV |
| Blueprint baseline snapshot | `tests/capture/baseline-blueprint.json` from fabricated run; regenerated deliberately for Groups B/C, D/E/F, G/H/I, J/K/L, M/N/O, P/Q and R/S shape changes 2026-12-10 (`capture_id` + `captured_at` normalised); validates against `schemas/blueprint.schema.json` root, legacy-stripped shape validates against `$defs/blueprintLegacy` | none | LV only |
| `schemas/blueprint.schema.json` + `schemas/README.md` | Schema parses; fresh capture + baseline + hand-written four-label component validate via hand-rolled validator; invalid label/version/missing-key cases rejected (Groups B1/C1); capture_status/capture_record, selector/attributes/media/background/selection defs and F6 normalization + measured Blueprint sizes documented (Groups D/E/F); box_model/geometry/layout/layout_item/inline_style/authored rule/conflict/hifi coverage/page_geometry defs and G/H/I size impact documented (Groups G/H/I); section 5.5 record, component detail, pseudo-element, background-analysis, colour-role, icon-family and fonts defs plus J/K/L size impact documented (Groups J/K/L); landmark detection/structure, shadow, overlay and interaction defs plus M/N/O size impact documented (Groups M/N/O); screenshot entry/container, normalization and privacy-record defs plus P/Q storage design and size impact documented (Groups P/Q) | n/a | LV |

## Update rules

1. A module moves to CV only with dated real-Chrome evidence (protocol
   step, fixture page, result) recorded in its row. Group T owns the
   first CV pass.
2. New Phase 1 behaviour adds or updates its module row in the same
   change that ticks the todo item; the evidence note in
   `docs/phase-1-todo.md` and this table must agree.
3. A failing or unrun check is recorded as such. Silence means not
   verified, never implied verified.

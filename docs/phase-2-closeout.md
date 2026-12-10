# PixelForge Phase 2 close-out (Groups A-P except P3 execution)

Date: 2026-12-10. Status: **LV only, not Chrome-verified.**
P3 execution is **pending-owner**: per owner decision D8, Phase 1 T3
and the Phase 2 protocol steps run in one combined owner Chrome
session after this build. P3 is the sole unticked Phase 2 item
(79/80). Nothing in Phase 2 is CV until that session is run and
recorded with dated evidence.

## What was built

Groups A-L (61/80, 271 tests green at that point) built the
responsive data model, ladder, emulation hardening, key-component
measurement, authored media-query extraction, observed-change
detection and classification, threshold bound reporting with
refinement probes, nav modes, user-opened state capture, Elementor
breakpoint mapping against the baseline model, and key-width
screenshots. Groups M-P (this change, except P3) added:

- **M**: prompt responsive honesty. The global setup step separates
  four classes (widths tested, authored breakpoints
  confirmed/unverified, observed change ranges, baseline Elementor
  device model unverified for the target) and never instructs
  setting baseline values as confirmed target settings. Per-device
  tables name the tested width behind each value and mark untested
  modes Not Detected. Per-section tablet/mobile summaries trace to
  change records; a section with no changes says none observed at
  tested widths. The QA checklist uses widths actually tested plus
  one pixel either side of confirmed authored thresholds.
- **N**: nine responsive `capture_qa` checks (21 total), each
  pass/fail/not-applicable with detail, failures mirrored into
  limitations and the confidence summary. Privacy re-verified over
  responsive data; clear-capture removes responsive Blueprint data
  and width/state screenshot bytes while keeping the ladder setting.
- **O**: Responsive Scan as the named action in popup and pill with
  identical pre-run summary (ladder test widths as samples, debugger
  notice, standard-capture fallback), ladder settings UI
  (Standard/Wide/Compact/custom, invalid input rejected with the
  recorded reason before any run or save, saved ladder round-trips),
  per-width progress/cancel/completion summary in plain language,
  service-worker responsive inner-shape validation on store with
  popup/pill parity, README responsive documentation, and manifest
  untouched (version still 0.0.02).
- **P1/P2/P4/P5**: full local validation (below), the combined
  Chrome protocol extended to 40 steps, this review, and the gap
  statuses plus Phase 3 handoff below.

Hard rules held throughout: no secrets or form values read at any
width, no synthetic clicks, submission, login or purchase
automation, local fixtures only, no client live site, version
0.0.02, manifest unchanged, frozen `plugin/` and `knowledge-pack/`
untouched, no GitHub push, evidence labels and confidence on
responsive values, no invented breakpoint, generated prompt free of
em/en dashes, HTML widget banned.

## P1 local validation (2026-12-10, LV)

- `node --check` on every extension JS file: 25 files, 25 pass.
- Full suite `node --test "tests/**/*.test.js"`: 290 tests,
  290 pass, 0 fail (271 baseline before Groups M-P plus 19 new
  tests in `tests/capture/phase2-groups-m-n-o-p.test.js`).
- Schema validation over 6 Blueprint shapes (fabricated full
  capture, header capture, footer capture, regenerated baseline
  snapshot, full responsive pass with width screenshots, responsive
  plus user-opened state): 0 schema errors.
- Clean fabricated capture `capture_qa`: 21 checks, 12 pass,
  0 fail, 9 not-applicable (responsive checks honestly
  not-applicable before a responsive pass). Full responsive pass:
  19 pass, 0 fail, 2 not-applicable.
- Baseline snapshot regenerated deliberately for Groups M-P
  (21 capture_qa checks; E-L root-measure expansion and responsive
  not-run inner records now carried). The A3 responsive baseline
  prompt-table lines were updated deliberately for M2 (tested-width
  labels, widescreen layer, Not Detected untested modes).
- Manifest unchanged: permissions `activeTab`, `scripting`,
  `storage`, `debugger`, host permissions `http://*/*`,
  `https://*/*`; version `0.0.2` / `version_name` `0.0.02`.

## P2 Chrome protocol

`docs/chrome-validation-protocol.md` is now one combined session:
Steps 1-27 (Phase 1 T3) plus Steps 28-40 (Phase 2), with exact
current button names (Responsive Scan, Save Ladder, Capture Page,
Cancel Capture, Capture Open State (5s delay), Open State,
Arm Open State (5s), Clear Stored Capture, Download Blueprint,
Download Master Build Prompt (.md), Export Master Prompt), an
Expected result and Evidence to note per step, and a Failure report
template. Coverage includes ladder settings and invalid rejection,
pre-run summary parity, ladder run and nav transition on
`responsive-nav.html`, authored 900px confirmation visible in
output, bounded range wording on the fluid fixture, grid/flex and
footer stacking, user-opened dropdown and accordion state capture
with closed-state honesty, width screenshots (`width-viewport`,
`width-header`) at key widths, debugger-denied fallback with
DevTools open, cancel mid-ladder, emulation restored with no
debugging banner left, prompt checklist widths, and clear-capture
removing responsive data while the ladder setting survives.
Fixture serving instructions (`python3 -m http.server 8931
--directory tests/fixtures`, localhost not `file://`) remain
accurate. The protocol has not been executed; that is P3,
pending-owner.

## P4 pass-criteria review (v4 section 32)

1. **It does not confuse test widths with actual breakpoints.**
   Met on local evidence, Chrome confirmation pending P3. Ladder
   widths are labelled test samples in the Blueprint, both UIs and
   the prompt; fixture authored thresholds (520/560/640/700/900/
   1100px) differ from ladder and Elementor values; the prompt
   separates widths tested, authored confirmed/unverified, observed
   ranges and the unverified baseline model; QA fails any exact
   threshold claimed from bounded evidence; the checklist names
   only tested widths plus confirmed-threshold neighbours.
2. **It correctly reports observed layout changes.** Met on local
   evidence, Chrome confirmation pending P3. Classified change
   records cover nav-mode transition, grid/flex stacking, footer
   columns, typography and spacing steps, visibility, overflow
   onset, image crop and sticky behaviour, each bounded by the
   tested widths either side, fluid scaling collapsed to one
   record over its observed range, with per-section prompt
   summaries tracing to those records and none-observed stated
   explicitly where nothing changed at tested widths.
3. **It separates confirmed thresholds from inferred ranges.**
   Met on local evidence, Chrome confirmation pending P3. Exact
   values exist only for authored Source thresholds confirmed by
   Measured behaviour on both sides (optionally tightened by
   refinement probes, strict cap 12, authored first);
   authored-but-unverified values stay separate and labelled;
   bounded and inferred records carry `exact_value: null`, their
   evidence label, confidence and, for inferred, the derivation.
   Mapping recommendations follow the same split: native device
   override, scoped CSS media query at a confirmed non-aligned
   threshold (Phase 4 generates CSS), flagged straddling bounds,
   fluid values with no device override; every mapping records
   `baseline_status: "unverified-for-target"` and
   `css_generated: false`.

No criterion is claimed on LV evidence alone where Chrome behaviour
is the point: real layout, emulation, settle, scroll, sticky,
stylesheet access, screenshot rendering and popup/pill rendering
remain unproven until the combined P3 session.

## Size figure (F6)

Fabricated full ladder run (10 widths plus 2 probes, 32 selected
components): Blueprint grew from 228,972 bytes to 337,200 bytes, a
growth of 108,228 bytes; `responsive_capture` itself is 99,709
bytes. Caps recorded: 300 key components, 64 properties per entry,
24 child positions, 3600 stored component entries.

## P5 gap statuses

Audit file cross-referenced, not rewritten. All statuses are LV;
real Chrome confirmation waits on P3.

- **G9 (core responsive capture)**: closed for Phase 2 scope at LV
  level. Configurable ladder, authored media-query extraction,
  layout-change detection/classification, bounded versus confirmed
  versus inferred threshold reporting, Elementor breakpoint mapping
  against the baseline model, prompt honesty and the Responsive
  Scan UI are built and tested. Remaining: combined P3 Chrome
  session; target-site breakpoint detection is Phase 3 (G8);
  scoped CSS generation is Phase 4.
- **G6 remainder (screenshots)**: responsive-width and open-state
  screenshots implemented at LV (key-width viewport/header shots
  under emulation, state shots, shared IndexedDB budget and
  degradation, references or explicit absence). Remaining: real
  Chrome capture confirmation; guided comparison and export
  screenshot use stay in later phases.
- **G17 remainder (open states)**: user-opened dropdown, mega-menu,
  mobile-nav, accordion, tabs, modal and drawer state capture
  implemented at LV; the extension never clicks. Remaining: real
  Chrome confirmation; states the user does not open stay
  explicitly not captured; keyboard and scroll-triggered behaviour
  are not fully solved.
- **G11 remainder (QA)**: responsive-difference QA implemented;
  capture, measurement and responsive QA families are present.
  Remaining: mapping and export QA families in later phases; real
  failure modes pending Chrome.
- **G7 remainder (schema)**: responsive inner shapes carry a schema
  contract, bounded/inferred exact values are rejected, and the
  `capture_qa` responsive group is in the schema. Remaining:
  mapping, CSS and export fields plus pack version recording in
  later phases.
- **G1/G2 capture-side responsive parts**: header/nav behaviour per
  tested width, nav modes, user-opened dropdown/mega/mobile states,
  footer stacking change records and prompt header/footer
  responsive summaries implemented at LV. Remaining: separate
  Header/Footer guide export files are Phase 6; real Chrome
  confirmation pending P3.

## Open questions restated (partial, none solved)

- **Q1 capture reliability across widths**: partial. Fabricated and
  fake-debugger evidence is strong locally, but real Chrome layout,
  emulation, settle, scroll and sticky behaviour is unproven until
  the combined session.
- **Q2 debugger requirement and fallback**: partial. Debugger use
  is viewport emulation and CDP reads; the fallback is the base
  capture plus Not Detected responsive data with the reason.
  Permission-model review remains Phase 8; live attach reliability
  is pending Chrome.
- **Q3 authored CSS association**: partial. Same-origin stylesheet
  extraction, media parsing, dedupe/ranking, high-fidelity media
  evidence and cross-origin Not Detected scope are implemented.
  Accuracy across real stylesheets and cascade is unmeasured until
  Chrome and real-site validation.
- **Q10 screenshot normalization at other widths**: partial.
  Key-width and state shots have normalization, references and
  budget honesty locally; real rendering, animation, overlay and
  sticky interference at emulated widths are pending Chrome.

## Phase 3 handoff

Phase 3 inherits, all LV until P3 evidence exists:

- Baseline-versus-target breakpoint records
  (`elementor_baseline`, `baseline_status: "unverified-for-target"`)
  awaiting target detection and ask-and-label (G8).
- Mapping records (`elementor_mappings`) awaiting the widget
  capability matrix and native-first mapping engine; confirmed
  non-aligned thresholds with scoped-media-query recommendations
  awaiting Phase 4 CSS generation, with Phase 3 inheriting the
  mapping context.
- Pack versioning and capability records (G13-related).
- Open-state captures and the not-captured inventory, plus width
  screenshot references, for later export phases.
- P3 combined Chrome session still pending-owner; every module
  remains LV, not Chrome-verified, until dated step evidence is
  recorded in `docs/validation-status.md`.

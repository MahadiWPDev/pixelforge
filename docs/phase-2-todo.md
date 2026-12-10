# PixelForge Phase 2 - Detailed To-Do List (Responsive Intelligence)

Scope: Phase 2 of the PixelForge Complete Plan v4 (section 32), worked
against the Phase 0 audit (`docs/phase-0-audit.md`, gaps G1-G19) and the
Phase 1 close-out (`docs/phase-1-closeout.md`). This phase teaches
PixelForge to tell four different things apart, exactly as v4 section 7
requires: a viewport width used for testing, a CSS media-query
breakpoint authored by the source site, an Elementor device breakpoint
on the target site, and a layout change merely observed between two
sampled widths. It builds the configurable test ladder, responsive
capture and comparison, authored media-query extraction, actual
layout-change detection, header/nav responsive behaviour, grid/flex/
typography/spacing/image change records, Elementor breakpoint mapping,
and confidence plus breakpoint-bound reporting.

Working rule for this list (owner instruction): slow, detailed, step by
step. An item is ticked only after its **Verify** step has actually been
run and passed. Items are worked in order; earlier groups unblock later
ones. Sub-bullets under an item are part of that item, not separate
items. This list is shown to the owner before any Phase 2 code is
written.

Phase 2 pass criteria (v4 section 32), the bar every group serves:

- Does not confuse test widths with actual breakpoints.
- Correctly reports observed layout changes.
- Separates confirmed thresholds from inferred ranges.

## Hard rules (apply to every item below)

- Never read input values, password data, cookies, session IDs, auth
  tokens, hidden form values, payment details, or secrets in inline
  scripts/config (v4 section 27). Responsive passes re-measure layout;
  they never re-read form contents at any width.
- No form submission, no login automation, no purchase automation, and
  no synthetic clicking to open menus, accordions, tabs, or modals.
  Open-state capture (Group J) records a state the user opened by hand,
  or a pseudo-state forced through CDP where Phase 1 already does so
  safely. Capture never clicks through a site on the user's behalf.
- Tests run only on dev/authorized pages (local fixtures, localhost dev
  sites). Never on a client live site.
- Extension version stays **0.0.02** (`0.0.2` / `version_name 0.0.02`).
  No version bump in this phase.
- Nothing is claimed Chrome-verified (CV) unless it actually ran in real
  Chrome. Local syntax checks and Node tests are LV and are recorded as
  LV. Phase 1 item T3 (owner executes the Chrome protocol) is still
  pending, so every module Phase 2 touches starts this phase as LV.
- Never invent a breakpoint value. A threshold is reported only as
  Source (read from an authored media query), Measured (observed change
  bounded by two tested widths), Inferred (derived, with the derivation
  named), or Not Detected (v4 sections 2, 17, 18). A layout change
  between two sampled widths is a bounded range, never an exact
  breakpoint (v4 section 7.3).
- Evidence labels and confidence apply to responsive values too: every
  per-width value, change record, and threshold carries its label, the
  viewport width and state it was observed at, and a confidence level
  (High / Medium / Low / Not Detected, no false numeric precision).
- Standard capture must remain useful without the debugger (v4 section
  29). The responsive pass needs viewport emulation; when the debugger
  cannot attach, the base capture still stands and responsive data is
  labelled Not Detected with the reason, never silently absent and
  never faked from the base viewport.
- Emulation state is always restored and the debugger always detached,
  including on error and cancel. The user's browser is never left in a
  modified emulation state (v4 section 29).
- HTML widget stays banned; content stays in native editable fields;
  Custom CSS only for genuine gaps. Phase 2 records which Elementor
  responsive control or scoped media query a behaviour maps to; it does
  not generate the translated CSS (Phase 4) and does not lock content
  into CSS.
- Do not touch `plugin/` (frozen) or `knowledge-pack/` contents. The
  Knowledge Pack breakpoint model is read as baseline evidence from its
  source environment, never presented as the target site's verified
  configuration (that detection is Phase 3, gap G8).

## Where responsive capture stands today (evidence for this list)

Read from the code at list-writing time; this is the base Phase 2 builds
on, not a rebuild target.

- `extension/responsive.js` (241 lines) is the shared multi-breakpoint
  pass, used by `popup.js` after Capture Page and by the service worker
  for the pill bar Breakpoints button (`PF_RUN_BREAKPOINTS`). It
  attaches `chrome.debugger`, emulates a **fixed ladder** of 10 widths
  (1440, 1366, 1200, 1024, 880, 768, 600, 480, 375, 360), and at each
  width asks the content script to re-measure. The ladder is hard-coded
  (`WIDTHS`), not configurable, and differs from the v4 section 7.1
  ladder (no 2400, 1920, 1600, 1280, 430, 390, 320). Audit G9.
- Emulation profile today: height 900 (800 at widths up to 767),
  `deviceScaleFactor: 1`, `mobile: true` at widths up to 767, a fixed
  350 ms settle sleep per width. No record is kept of the height, scale
  factor, mobile flag, scrollbar presence, or actual inner width the
  page saw, so a measured value cannot be tied to its exact test
  conditions afterwards. No wait for fonts/images/layout settle beyond
  the fixed sleep, and no check that emulation actually took effect
  before measuring.
- Measurement today (`measureElement` / `measureSections` in
  `extension/content/capture.js`, mode `measure`): only section, header,
  and footer **roots** are re-measured, and only 17 properties (width,
  height, per-side padding and margin, gap, flex-direction, font-size,
  line-height, text-align, display, border-radius shorthand). Nothing
  below root level is compared across widths, so column counts, card
  stacking, nav mode, image crop, button stacking, visibility changes,
  overflow, and sticky behaviour per width are not observed (v4 section
  7.2 list is mostly unimplemented).
- Identity across widths (Phase 1 item J5): measure entries are matched
  to records by `root_index` plus E1 selector evidence; a selector
  mismatch is counted in `identity_mismatches` and skipped rather than
  merged onto the wrong section. This anchor is the contract Phase 2
  extends below root level. Entries without selector evidence (older
  captures) still merge by index alone.
- Merge today (`mergeResponsive`): desktop values are the base; for five
  Elementor device modes (laptop 1366, tablet_extra 1200, tablet 1024,
  mobile_extra 880, mobile 375) only properties differing from the next
  wider mode are stored, on the record, its root component, and
  `responsive_variations`, labelled Measured. Widths 1440, 768, 600,
  480, and 360 are measured and stored raw in
  `responsive_capture.by_width` but never merged into any device mode,
  and no change-range analysis is derived from them. There is no
  widescreen handling at all. A mode whose measure entry is missing is
  skipped silently; the stored record does not say which modes were
  actually measured versus skipped.
- **No authored media-query discovery exists.** Nothing reads
  `document.styleSheets` for media rules in the responsive path, and no
  breakpoint threshold is ever extracted from the source page. The only
  media-query evidence in the system is incidental: the Phase 1
  high-fidelity pass (`extension/hifi.js`) stores `media_queries` text
  on matched rules for roots and key components (cap depth 5 / 120
  nodes), but nothing parses, deduplicates, or validates those texts as
  breakpoint evidence. Fixtures barely exercise this: only two fixture
  pages contain an `@media` rule (hero-card-grid at 760px,
  footer-columns at 860px).
- No layout-change detection or breakpoint-bound reporting: the merge
  diff is a coarse change observation, but there is no record of last
  width before a change, first width after it, observed behaviour,
  confirmed-versus-bounded status, or confidence (v4 section 7.3).
  Nothing stops a reader from mistaking a ladder width for a real
  breakpoint.
- Elementor mapping today: `extension/mapper.js` turns root responsive
  diffs into native setting lines with device suffixes read from the
  pack breakpoint model (`suffixFor`), covering typography size and
  line height, alignment, text padding, padding, margin, border radius,
  and for containers gap and flex direction. Other measured differences
  (width, height, display) produce no instruction. The pack model in
  `extension/knowledge/pack-knowledge.js` records seven modes
  (widescreen 2400 min-width, desktop base, laptop 1366, tablet_extra
  1200, tablet 1024, mobile_extra 880, mobile 767, each with label,
  direction, enabled flag, and suffix) from the pack's source
  environment, where only tablet and mobile were enabled.
- Prompt today (`extension/prompt-generator.js`): per-device tables for
  section roots, and a global setup step that recites the baseline pack
  breakpoint values as values to set on the target site, without saying
  they are baseline/unverified for that target (audit G8) and without
  any authored-breakpoint or change-range analysis (export part 04 of
  v4 section 15 is missing in substance). The QA checklist hard-codes
  compare widths 1440 / 1024 / 375 regardless of what was tested.
- Screenshots: Phase 1 built viewport, header/section/footer crop, and
  CDP full-page shots at the base viewport, with normalization records
  and IndexedDB storage. Screenshot entries already carry viewport,
  bbox, method, and normalization reference, and the engine accepts an
  injected capture function, but **no screenshot at a responsive width
  or in an open state exists yet** (audit G6 remainder, v4 section 6.1).
- Interactions: Phase 1 inventories dropdowns, mega menus, accordions,
  tabs, carousels, modals, mobile nav, and sticky/scroll-triggered
  items with tested-or-not state records, and names likely hidden
  menus in the hidden-element inventory. **Open states are not
  captured**; Phase 1 clicked and opened nothing (audit G17, Phase 1
  close-out handoff). Header structure records note the mobile toggle,
  but nav mode per width is not observed.
- QA: `capture_qa` runs capture and measurement checks (v4 24.1/24.2)
  and refreshes after the responsive merge, but there are no
  responsive-difference checks yet; that remainder was explicitly left
  to Phase 2 (audit G11, Phase 1 close-out).
- Blueprint/schema: `responsive_capture` is an open object in
  `schemas/blueprint.schema.json` (`additionalProperties: true`, no
  inner contract), `viewports` gains one entry per ladder width, and
  per-component `responsive` / `responsive_variations` slots exist with
  Not Detected honesty when the pass has not run. The responsive inner
  shapes have no schema contract to validate against.
- Progress and cancel exist for the responsive pass (per-width progress
  events, cancel checked between widths, emulation cleared and debugger
  detached in a finally block, cancelled captures stored explicitly
  partial). Attach failure degrades to the base capture with a
  limitation note. These behaviours are kept and extended, not rebuilt.
- Validation: 193 Node tests pass locally (Phase 1 close-out), including
  responsive merge and identity-mismatch coverage in the group test
  files. Nothing responsive is verified in real Chrome; emulation,
  settle timing, and merge behaviour against a real rendered page are
  all LV until the owner runs the Chrome protocol.

Gap ownership in this phase: **G9** (configurable ladder, layout-change
detection, breakpoint discovery with bounded-versus-confirmed reporting,
target mapping) is the core gap. Phase 2 also closes the responsive
remainders of **G6** (screenshots at responsive widths and in open
states), **G17** (open-state capture for dropdowns, menus, accordions,
mobile nav), **G11** (responsive-difference QA checks), **G7**
(responsive inner shapes get a real schema contract), and the
capture-side responsive parts of **G1/G2** (header/nav and footer
behaviour per width; the separate guide files stay Phase 6). It makes
partial, honest progress on open questions **Q1** (capture reliability
across widths, still unproven until Chrome runs), **Q2** (what needs
the debugger and what the fallback is), **Q3** (authored CSS association
across media queries), and **Q10** (screenshot normalization at other
widths). None of these is marked solved by this phase.

Explicitly fenced out of Phase 2:

- **Phase 3 (Knowledge Brain):** pack versioning (G13), target
  environment detection or ask-and-label (G8), widget capability matrix,
  native-first mapping engine changes. Phase 2 maps responsive behaviour
  against the baseline pack model and labels it unverified for the
  target; it does not detect the target.
- **Phase 4 (CSS Translation Engine):** generating scoped Custom CSS,
  including responsive media-query CSS blocks, selector rewriting, and
  CSS validation/unsafe-rule filtering (G10). Phase 2 records that a
  behaviour needs a scoped media query and what threshold evidence
  supports it; Phase 4 writes the CSS.
- **Phase 5 (Asset Library):** asset records, downloads, manifest, and
  responsive image variant handling as assets (G3). Phase 2 may record
  which image candidate rendered at a width as layout evidence; it does
  not build the asset library.
- **Phase 6 (Export and Build Guides):** the 19-part export structure
  (G4), separate Header/Footer guide files (G1/G2 export side), results
  workspace (G15), per-value evidence status in build instructions
  (G18). Phase 2 only corrects and enriches what the existing prompt
  already prints about responsive behaviour (Group M), so the current
  export stops overstating baseline breakpoints.
- **Phase 7/8:** real-site validation on authorized sites, permission
  model review (G12 flags 1-2: install-time debugger, all-sites host
  permissions), hardening and release decisions. Phase 2 works under
  today's permissions and degrades honestly without the debugger.

---

## Group A - Test foundation for responsive work (extends G19)

### [x] A1. Responsive fixture pages with known breakpoints
- Evidence (2026-12-10, LV): 7 responsive fixtures (nav/grid-flex/footer-type/media-buttons/overflow/fluid/mobile-first), thresholds 520/560/640/700/900/1100px documented in tests/fixtures/README.md; structure tests green, LV not CV.
- New local fixtures under `tests/fixtures/`, each with authored media
  queries at known thresholds chosen to differ from ladder widths and
  from Elementor device values (for example 900px, 700px, 520px), so a
  test can prove the engine reports the authored threshold and not a
  ladder width. Cover: nav collapsing to a toggle, card grid column
  count changes, flex row to column stacking, footer column reduction,
  typography step-down, element hidden below a width, image size/crop
  change, button full-width stacking, sticky header behaviour change,
  horizontal overflow appearing at a narrow width.
- Include one fixture with no media queries at all (fluid layout only)
  and one with min-width (mobile-first) queries, so discovery is tested
  in both directions.
- Verify: fixtures documented in `tests/fixtures/README.md` with the
  authored threshold and expected layout change per page; structure
  checks green; no external resources; visual rendering recorded as
  pending Chrome protocol, LV not CV.

### [x] A2. Fabricated per-width measurement harness
- Evidence (2026-12-10, LV): tests/capture/responsive-harness.js scripted width-to-layout runner + fake debugger/storage; identity shift, disappearing/appearing roots and per-width failure tested; legacy merge behaviour reproduced in A3 baseline.
- Extend the Node test harness so a fabricated page can answer `measure`
  mode differently per emulated width (scripted width-to-layout map),
  letting merge, change detection, and bound reporting be tested
  without Chrome.
- The harness must be able to simulate: identity shift between widths,
  a root disappearing at a width, a root appearing only below a width,
  and measure failure at one width.
- Verify: Node tests drive the current `mergeResponsive` through the
  harness and reproduce today's behaviour as the recorded baseline
  before any change.

### [x] A3. Baseline responsive snapshot for regression detection
- Evidence (2026-12-10, LV): tests/capture/responsive-baseline.json records Standard ladder, modes, merge diffs, legacy responsive_capture keys and prompt device-table lines; A3 test asserts them.
- Store the current responsive output shape (ladder, modes, merge diffs,
  `responsive_capture`, prompt device table text) from a fabricated run
  as a reference fixture, so Phase 2 changes show up as deliberate
  diffs.
- Verify: a Node test asserts the baseline keys; it fails if a key
  disappears without the snapshot being updated on purpose.

### [x] A4. Validation-status rows for responsive modules
- Evidence (2026-12-10, LV): docs/validation-status.md Phase 2 rows added for responsive.js, measure mode, extraction, change detection, mapping, width screenshots and fixtures; all LV/not started, nothing CV.
- Add Phase 2 rows to `docs/validation-status.md` for responsive.js,
  the measure mode, media-query extraction, change detection, mapping,
  and width screenshots, starting from the honest position: all LV,
  nothing CV, Phase 1 T3 still pending.
- Verify: table exists with LV starting state; every later group
  updates it instead of claiming verification in prose.

## Group B - Blueprint responsive data model and schema (G7 remainder)

### [x] B1. Responsive record shapes designed before code
- Evidence (2026-12-10, LV): schemas/README.md Phase 2 A-D section defines ladder, per-width, authored, observed-change, threshold, mapping and screenshot-reference shapes with evidence/confidence/viewport/state, traced to v4 7/17/18/23.
- Define, in `schemas/README.md` first, the additive shapes under
  schema_version "1.0" (Phase 1 decision D1 still applies): test ladder
  record (widths requested, widths actually tested, per-width test
  conditions), authored breakpoint record, observed change record,
  threshold record (confirmed / bounded / inferred / not detected),
  per-width measurement record, Elementor mapping record, and
  responsive screenshot references.
- Every shape names its evidence label and confidence fields and the
  viewport/state each value belongs to.
- Verify: design note reviewed against v4 sections 7, 17, 18, 23;
  each shape traces to a v4 requirement or is removed.

### [x] B2. Schema contract for responsive inner shapes
- Evidence (2026-12-10, LV): schemas/blueprint.schema.json responsiveCapture contract; legacy shape and new shape validate, bounded exact-value and inferred-as-Source records rejected by test.
- Replace the open `responsive_capture` object in
  `schemas/blueprint.schema.json` with the B1 contract (still additive:
  old-shape Blueprints without the new fields keep validating).
- Verify: schema parses; baseline snapshot and fabricated old-shape
  Blueprint validate; a Blueprint with a malformed threshold record
  (exact value claimed from bounded evidence) is rejected by test.

### [x] B3. Evidence and confidence attachment for responsive values
- Evidence (2026-12-10, LV): Per-width/threshold/change/mapping records carry label+confidence; confidence_summary.responsive counts them without raw by_width double counting; recompute test green.
- Per-width values, change records, and thresholds carry label plus
  confidence using the Phase 1 attachment design; confidence summary
  counting includes responsive records without double counting raw
  by-width data.
- Verify: Node test on a fabricated responsive merge shows labels and
  confidence present and summary counts recomputable from the records.

### [x] B4. Honest not-run and partial states
- Evidence (2026-12-10, LV): not-run (every base capture), failed, cancelled/partial and complete records distinct and tested; later success prunes stale ND/limitation, failed re-run preserves prior data as last_attempt.
- Responsive slots distinguish: pass not run, pass failed (debugger
  unavailable), pass cancelled partway (which widths completed), pass
  completed. Each state leaves the correct Not Detected records and
  limitations, and a later successful pass prunes stale ones (Phase 1
  C6 pattern).
- Verify: fabricated runs for all four states produce the four distinct
  records; no state is represented as complete except a finished pass.

## Group C - Configurable viewport ladder (G9, v4 section 7.1)

### [x] C1. Ladder configuration model
- Evidence (2026-12-10, LV): Owner D1 implemented: Standard 10 default, Wide adds 1920/1600/1280, Compact preset, custom incl. 2400/430/390/320; stored as test widths, never breakpoints.
- Ladder becomes data, not a constant: an ordered width list with a
  named default. Default decision is owner decision D1; the model must
  support at least the current 10 widths and the wider v4 widths
  (2400, 1920, 1600, 1280) plus small widths (430, 390, 320) when
  selected.
- Widths are test samples and are labelled as such everywhere they are
  stored or shown; nothing in the model calls a ladder width a
  breakpoint.
- Verify: Node tests load default and custom ladders; stored record
  names them test widths.

### [x] C2. Ladder validation and redundancy avoidance
- Evidence (2026-12-10, LV): validateLadder drops non-numeric/out-of-range/duplicate/redundant widths with recorded notes, 17-width cap recorded keeping narrowest; unit tests per class green.
- Reject or repair invalid input honestly: non-numeric, zero/negative,
  duplicate, and out-of-range widths are dropped with a recorded note;
  widths closer than a documented minimum gap are flagged redundant and
  skipped unless the user explicitly keeps them (v4 section 7.1: avoid
  testing redundant widths unnecessarily).
- A hard cap on ladder length protects capture time; hitting it is
  recorded, never silent.
- Verify: unit tests for each invalid class and the cap; notes appear
  in the Blueprint limitations or ladder record.

### [x] C3. Ladder persistence and per-run override
- Evidence (2026-12-10, LV): pf_responsive_ladder persistence (save/load, invalid rejected, corrupt fallback) plus per-run override in popup/pill/service-worker paths; capture records ladder actually used; round-trip/override tests green.
- The chosen ladder persists in extension storage as a user setting;
  a single run can override it without changing the saved setting.
  Stored captures record the ladder actually used, so old Blueprints
  stay interpretable after the setting changes.
- Verify: harness test round-trips the setting; a Blueprint captured
  with an override records the override widths, not the saved ones.

### [x] C4. Base viewport relationship
- Evidence (2026-12-10, LV): base_viewport records tested flag and desktop reference; narrow-base diffs referenced to widest tested width and labelled, tested with 700px base.
- Record how the ladder relates to the base capture viewport: whether
  the base width was itself tested, and which ladder width is the
  desktop reference for diffs when the user's window is narrower than
  the widest test width. Desktop base values must come from a measured
  width, never assumed from a narrow base capture.
- Verify: fabricated capture from a narrow base viewport still produces
  desktop-referenced diffs from the widest tested width, labelled with
  that width.

## Group D - Emulation engine hardening (v4 sections 7, 29; Q1, Q2)

### [x] D1. Per-width test conditions recorded
- Evidence (2026-12-10, LV): Per-width conditions recorded (requested/actual width+height, DPR, mobile/touch, scrollbar, scroll state); mismatch test labels actual width with limitation.
- Each tested width records requested width, actual inner width and
  height the page reported, device scale factor, mobile/touch flags,
  and scrollbar presence where detectable, so every measured value can
  be tied to its conditions. A mismatch between requested and actual
  width is recorded, and values are labelled with the actual width.
- Verify: fabricated measure responses with a deliberate mismatch
  produce records labelled with actual width and a limitation note.

### [x] D2. Emulation profile decision implemented
- Evidence (2026-12-10, LV): Owner D7 fixed profile in EMULATION_PROFILE only (900, 800 <=767, DPR 1); unit test per width class; extension README states it plainly.
- Height, scale factor, and mobile flag per width follow owner
  decision D7 (fixed profile versus aspect-derived), documented in the
  ladder record. The profile is one place in code, not scattered
  constants.
- Verify: unit test asserts the profile applied per width class;
  README states the profile in plain language.

### [x] D3. Settle wait instead of fixed sleep only
- Evidence (2026-12-10, LV): Settle probe waits fonts + two agreeing document-height/root-box signatures within cap; settles-after-change and never-settling cap tests green, timeout recorded.
- After each emulation change, wait for layout settle within a timeout:
  fonts ready where available, a stable-layout check (two consecutive
  measurements of document height/root boxes agreeing), and a maximum
  wait cap. Timeout is recorded per width; measurement still proceeds
  and is labelled accordingly.
- Verify: harness with a page that changes height twice then settles
  measures after settle; a never-settling page hits the cap, records
  it, and still returns data.

### [x] D4. Scroll and state hygiene across widths
- Evidence (2026-12-10, LV): Scroll snapshot before pass, top-of-page state per width, restore asserted on success/failure/cancel; page scale reset, touch disabled, no pseudo-states forced.
- Emulation changes must not leave the page scrolled, zoomed, or with
  forced pseudo-states: scroll position recorded before the pass and
  restored after, per-width measurement taken from a defined scroll
  state, sticky elements measured in that stated state.
- Verify: harness asserts restore calls on success, error, and cancel
  paths; sticky fixture record names the scroll state measured.

### [x] D5. Failure and cancel granularity per width
- Evidence (2026-12-10, LV): Failure at width 3 of 5 recorded and pass continues; debugger-gone stops with rest not-tested; cancel after 2 keeps completed widths partial; clear/detach asserted in both.
- A failure at one width (measure error, emulation error) is recorded
  for that width and the pass continues or stops according to a
  documented rule; cancel between widths keeps completed widths and
  marks the pass partial with the completed list. Debugger detach and
  emulation clear happen in all paths (existing finally behaviour
  preserved and tested).
- Verify: harness injects failure at width 3 of 5 and cancel after
  width 2; records match the rule; detach/clear asserted in both.

### [x] D6. No-debugger fallback honesty
- Evidence (2026-12-10, LV): Attach failure records Not Detected with plain-language reason, base capture stands, by_width/diffs empty (nothing synthesized); harness test green.
- When the debugger cannot attach (permission denied, DevTools open,
  restricted page), the base capture stands, responsive records are
  Not Detected with the reason, and the user-facing message says what
  is missing and why. No responsive value is synthesized from the base
  viewport.
- Verify: harness attach-failure run produces Not Detected records and
  limitation; grep/test confirms no fallback path writes measured
  responsive values.

## Group E - Identity across widths (extends Phase 1 J5)

### [x] E1. Key-component selection for per-width measurement
- Decide and document which components below root level are re-measured
  per width (owner decision D5): for example nav container, logo, hero
  heading/image, card grid container and first-row cards, footer column
  containers, form container. Selection is by captured role/structure,
  capped, with the cap and any truncation recorded.
- Verify:
- Evidence (2026-12-10, LV not CV): selection by captured role/structure with documented reasons and priorities, hidden nav/toggle candidates included, cap 300 with candidate/selected/truncated counts; test "E1 selection picks documented set, cap truncation recorded". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). fabricated capture selects the documented set; cap hit is
  recorded, not silent.

### [x] E2. Cross-width identity anchors
- Each re-measured component carries anchors that survive width
  changes: selector evidence (E1 from Phase 1), structural path,
  role/type, and a privacy-safe content fingerprint where needed
  (length/hash class only, never form values or secrets). Matching
  requires anchor agreement; disagreement is an identity mismatch,
  counted and skipped, never merged onto the wrong element.
- Verify:
- Evidence (2026-12-10, LV not CV): selector, structural path, role/type, class names and privacy-safe fingerprint (tag, text length class, child count, descendant structure signature; no text or form value hashed); page-side fingerprint search re-finds reordered elements, ambiguous duplicates counted and skipped; tests "E2 reordered/duplicated siblings mismatch, never merge wrong" and "E2 page-side fingerprint search re-finds reordered element". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). harness with reordered/duplicated siblings shows correct
  matches and counted mismatches; no diff lands on a mismatched node.

### [x] E3. Appearing and disappearing elements
- Elements present at some widths and absent or hidden at others
  (mobile toggle, desktop nav, hidden columns) are recorded as
  visibility changes with the widths observed, not treated as identity
  failures. Display none, visibility hidden, zero-size, and removed
  from DOM are distinguished where detectable.
- Verify:
- Evidence (2026-12-10, LV not CV): visibility changes record widths and mechanism (display-none self/ancestor, visibility-hidden, zero-size, removed-from-dom, not-detected); test "E3 nav/toggle visibility changes with mechanisms, no mismatch". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). nav fixture data produces visibility change records naming
  widths and hide mechanism; mismatch counter stays at zero for them.

### [x] E4. Root set stability across widths
- Section/header/footer roots themselves can merge, split, or reorder
  at narrow widths. The pass records root count and identity per width;
  when the root set changes, affected sections are labelled with the
  widths where their root identity held, and diffs stop at the change
  instead of guessing.
- Verify:
- Evidence (2026-12-10, LV not CV): root_set count/selectors per width, responsive_identity held/absent/mismatch/hidden widths per section, diffs stop at identity boundary and resume as fresh baseline; test "E4 root disappearing stops diffs at the boundary". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). harness with a root disappearing below a width produces the
  labelled partial record; no cross-boundary diff is emitted.

## Group F - Per-width measurement expansion (v4 section 7.2)

### [x] F1. Root measurement property set completed
- Extend root measure beyond today's 17 properties to the section 7.2
  needs: per-corner radius, min/max width and height, position and
  sticky/fixed offsets, overflow behaviour, flex wrap/grow/shrink/
  basis, grid template columns/rows and gaps, alignment and
  justification, order, visibility, background size/position where it
  changes crop.
- Verify:
- Evidence (2026-12-10, LV not CV): measure expanded from 17 to 57 flat fields keeping old names (x/y, gaps, flex wrap/grow/shrink/basis, letter spacing, visibility, opacity, position/offsets/z-index/order, alignment, grid templates, min/max sizes, overflow, box sizing, per-corner radii, background size/position, object fit/position); schema updated; tests "F1 expanded measure keeps old fields" and helpers shape test updated deliberately. Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). measure output on fabricated roots contains the new fields;
  old fields unchanged; schema updated.

### [x] F2. Container layout measurement
- For key containers: direction, wrap, column count derived from
  measured child positions, row count, gaps, child width pattern
  (equal, fractional, fixed), stacking order versus DOM order.
  Derived counts are labelled Inferred with the measured basis named;
  raw positions stay Measured.
- Verify:
- Evidence (2026-12-10, LV not CV): deriveContainerLayout clusters measured child positions into rows; column/row counts, child width pattern, stacking versus DOM order and median gaps labelled Inferred with measured basis, raw positions Measured; test "F2 grid column counts and stacking order with labels". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). grid fixture data at three widths yields correct column
  counts and stacking order; labels checked.

### [x] F3. Typography and text behaviour per width
- For key text components: font size, line height, letter spacing,
  text alignment, measured line count or height change indicating
  rewrap, and truncation/ellipsis appearance where detectable.
- Verify:
- Evidence (2026-12-10, LV not CV): text metrics record font size, line height, letter spacing, alignment, inferred line count, text length class and truncation/ellipsis detection without reading text content beyond length class; test "F3 typography step, rewrap and truncation records". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). typography fixture data shows size step and rewrap records
  with widths; no text content beyond Phase 1 capture rules is read.

### [x] F4. Image and media behaviour per width
- For key images: rendered size, aspect ratio change indicating crop,
  object-fit/position, and which responsive candidate rendered
  (currentSrc class evidence) where readable. This is layout evidence
  only; asset records and downloads stay Phase 5.
- Verify:
- Evidence (2026-12-10, LV not CV): media measure records rendered size, aspect ratio, intrinsic size, object fit/position, sanitized currentSrc and candidate descriptor as layout evidence only; token-bearing URL parameters stripped, ordinary width parameter kept; test "F4 image size, crop and candidate switch; URL policy". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). image fixture data records size/crop change and candidate
  switch width; URLs pass the Phase 1 D5 privacy policy.

### [x] F5. Page-level geometry per width
- Per tested width: document width/height, horizontal overflow
  presence and amount, content max-width and gutters, header height,
  sticky/fixed inventory changes. Overflow is reported as observed
  behaviour with the width, never blamed on a guessed element without
  evidence.
- Verify:
- Evidence (2026-12-10, LV not CV): page geometry per width records inner/document size, horizontal overflow presence and amount without blaming an element, content max width, gutters, header height, sticky/fixed inventory and scroll state; test "F5 overflow records at right widths, clean widths explicit". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). overflow fixture data produces overflow records at the right
  widths with amounts; clean widths produce explicit no-overflow
  records.

### [x] F6. Measurement size and cap honesty
- Per-width raw data is bounded: documented caps on components measured
  and properties stored, with truncation counted and recorded.
  Blueprint size growth from a full ladder run is measured on fixtures
  and recorded in the close-out.
- Verify:
- Evidence (2026-12-10, LV not CV): caps recorded in measurement_caps (300 key components, 64 properties per entry, 24 child positions, 3600 stored component entries) with truncation counts; fabricated full ladder run (10 widths plus 2 probes, 32 selected) grew the Blueprint from 228,972 to 337,200 bytes (growth 108,228 bytes; responsive_capture 99,709 bytes), measured 2026-12-10, to be repeated in the Phase 2 close-out; test "F6 caps truncate with counts; size measured from real run". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). cap test truncates with counts; size figure recorded from a
  real fabricated full run, not estimated.

## Group G - Authored media-query extraction (v4 section 7.3; Q3)

### [x] G1. Same-origin stylesheet media rules read
- Walk accessible stylesheets (`document.styleSheets` cssRules where
  the browser allows) and collect media rules: full query text, parsed
  features, rule count inside, and stylesheet origin class. Cross-
  origin sheets that refuse access are counted and labelled Not
  Detected for their contents, never guessed.
- Verify:
- Evidence (2026-12-10, LV not CV): extractAuthoredMedia walks document.styleSheets within caps (200 sheets, 20,000 rules, 500 media records), records query text, inner rule count, redacted example selectors and origin class; inaccessible cross-origin sheets counted Not Detected with sanitized href, never fetched or guessed; test "G1 same-origin media rules read; inaccessible counted ND". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). fixture with same-origin style blocks yields its media rules;
  a simulated inaccessible sheet increments the Not Detected count.

### [x] G2. Media query parsing
- Parse width features in all common forms: min-width, max-width,
  range syntax, combined and/or/not, em/rem units converted with the
  page root font size recorded as the conversion basis, and non-width
  features (orientation, hover, pointer, prefers-reduced-motion,
  resolution) recorded as conditions, not width breakpoints.
- Container queries and supports rules are recorded as their own
  conditional kinds, not confused with viewport media queries.
- Verify:
- Evidence (2026-12-10, LV not CV): parser covers min/max/exact width, range syntax both directions, and/or/not, comma alternatives, media types, px/em/rem/pt/in/cm/mm/pc/q conversion with recorded root font basis (assumed 16px labelled Low when unknown), unconvertible units recorded without a value; non-width features, container and supports rules recorded as conditions, never viewport thresholds; test "G2 parser covers width forms, units and non-width conditions". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). parser unit tests cover each form; em/rem conversion names
  its basis; non-width conditions never produce a width threshold.

### [x] G3. Threshold deduplication and ranking
- Identical thresholds from many rules collapse into one authored
  breakpoint record with rule counts and example selectors (privacy-
  safe, no secret-bearing values). Ranking by rule count and by
  whether layout actually changed near the threshold (Group H) is
  recorded, so a stray print stylesheet query is not presented like a
  layout breakpoint.
- Verify:
- Evidence (2026-12-10, LV not CV): thresholds dedupe by direction/value/exclusive/exact with screen and all collapsed and print kept separate; rule and occurrence counts, capped redacted example selectors, origin classes and ranking basis recorded, print-only labelled and ranked last; test "G3 repeated thresholds dedupe; print ranked last labelled". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). fixture with repeated and stray queries produces deduped,
  ranked records; print-only queries labelled as such.

### [x] G4. High-fidelity media evidence folded in
- When the hifi pass ran, its per-rule `media_queries` texts are parsed
  by the same parser and merged as additional Source evidence tied to
  the components they matched. When hifi did not run, authored
  evidence is limited to G1 and labelled accordingly; absence of hifi
  never blocks standard responsive capture.
- Verify:
- Evidence (2026-12-10, LV not CV): hifi matched_rules media_queries parsed by the same parser and merged with component references and no duplicates; no-hifi scope labelled stylesheet-only and capture still completes; test "G4 hifi media merges without duplicates; no-hifi labelled". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). fabricated hifi records merge without duplicates; no-hifi run
  labels the evidence scope honestly.

### [x] G5. Authored extraction privacy and safety
- Media extraction reads query text and selector evidence only; it
  never reads declaration values that could carry secrets (Phase 1
  inline-style secret url() rule applies), never fetches stylesheet
  URLs itself, and adds no network call.
- Verify:
- Evidence (2026-12-10, LV not CV): extraction reads query text and redacted selector evidence only, never declaration values (style/cssText getters throw in the test), never fetches stylesheet URLs, adds no network call and no click; token-bearing selector examples contribute no secret to the serialized Blueprint; test "G5 no fetch in extraction path; token rule contributes nothing". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). grep/test shows no fetch in the extraction path; a fixture
  rule with a token-bearing url() contributes no secret string to the
  Blueprint.

## Group H - Breakpoint discovery and bound reporting (v4 section 7.3)

### [x] H1. Observed change ranges from ladder data
- For each detected layout change (Group I), compute the bounded range:
  last tested width before the change and first tested width after it,
  with direction (narrowing/widening) stated. The range is the claim;
  no exact threshold is derived from samples alone.
- Verify:
- Evidence (2026-12-10, LV not CV): basic observed-change detection (reusable records/API for Group I) compares adjacent tested widths with documented tolerance, excludes continuous scaling, marks fluid candidates, and reports each change as a bounded range with no exact_value field; tests "H1 change between 880 and 768 reports exactly that bound" and "change tolerance filters noise; fluid scaling marked". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). fixture change between 880 and 768 reports exactly that
  bound; test asserts no exact-value field is populated from samples.

### [x] H2. Authored threshold confirmation
- An authored threshold (Group G) is confirmed when observed behaviour
  differs on the two sides of it in tested data, or when a refinement
  probe (H3, if approved) measures both sides. Confirmed thresholds
  carry Source label for the value and Measured label for the observed
  behaviour, with confidence High only when both agree.
- Verify:
- Evidence (2026-12-10, LV not CV): authored threshold confirmed only when an observed change bound straddles its applies/not-applies sides; exact value stays Source, behaviour Measured, shared bounds lower confidence; unobserved authored thresholds stay authored-unverified in the summary; test "H2 authored 900 confirms; unobserved stays unverified". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). fixture threshold 900 with ladder widths either side confirms;
  an authored threshold with no observed change stays unconfirmed and
  is reported as authored-but-unverified, not deleted.

### [x] H3. Refinement probes around candidate thresholds
- Only if owner decision D2 approves: after the ladder, probe widths
  immediately either side of authored thresholds (and optionally
  bisect wide bounded ranges) within a strict probe cap, to confirm or
  narrow bounds. Probes are recorded as test widths with the same
  conditions record as ladder widths.
- Verify:
- Evidence (2026-12-10, LV not CV): refinement probes either side of authored thresholds, authored first by rank, strict cap 12, already-tested and out-of-range widths recorded, skips recorded, probes measured inside the same debugger attach with the same conditions record and restore/detach cleanup; optional bisect of wide structural ranges is opt-in; declining probes leaves H1/H2 functional; tests "H3 probe plan", "H3 probes measure either side and confirm with High", "H3 declining probes", "H3 bisect probe narrows a wide structural bound" and "probe failure recorded, ladder complete, cleanup asserted". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). probe count never exceeds the cap; bounds narrow correctly
  on fixture data; declining D2 leaves H1/H2 fully functional.

### [x] H4. Inferred thresholds labelled and bounded
- Where no authored query is accessible but changes cluster, a
  threshold may be reported only as Inferred, always with its bounded
  range and the evidence it was inferred from. Inferred values are
  never written into fields reserved for authored thresholds.
- Verify:
- Evidence (2026-12-10, LV not CV): unmatched ranges stay bounded Measured with exact_value null; inferred thresholds only when extraction is incomplete and at least two changes cluster at one bound, always Inferred with derivation and range, never in authored fields; schema rejects inferred-as-Source; test "H4 cross-origin cluster infers bounded, never Source exact". Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). cross-origin-only fixture produces Inferred bounded records;
  schema/test rejects an Inferred value in a Source field.

### [x] H5. Breakpoint summary record
- One summary per capture: authored breakpoints (confirmed and
  unverified), observed change ranges without authored match, inferred
  thresholds, and Not Detected scope (inaccessible sheets, widths not
  tested, states not captured). This is the data export part 04 will
  print in Phase 6; Phase 2 makes it true and complete.
- Verify:
- Evidence (2026-12-10, LV not CV): breakpoint_summary carries authored confirmed, authored unverified, observed ranges without authored match, inferred thresholds, Not Detected scope and counts, with empty classes explicit; test "H5 summary contains all four classes, empty explicit" plus full E-H and attach-failure tests (authored Source stands, widths Not Detected). Suite 251/251 green (223 baseline plus 28 new E-H tests in tests/capture/phase2-groups-e-f-g-h.test.js). summary on mixed fixture data contains all four classes with
  correct labels; empty classes are explicit, not absent.

## Group I - Layout-change detection and classification (v4 section 7.2)

### [x] I1. Change detection engine over per-width data
- Compare adjacent tested widths (and base versus each width) over
  Group F measurements and emit change records: what changed, from/to
  values, widths bounding the change, component/section reference,
  evidence label, confidence. Unchanged properties emit nothing;
  noise-level differences (sub-pixel rounding) are filtered by a
  documented tolerance.
- Verify: fixture data with known changes emits exactly those records;
  identical widths emit none; tolerance boundary tested.
- Evidence (2026-12-10, LV not CV): detectLayoutChanges over Group F data with documented tolerance, base-versus-width comparisons, identical/sub-tolerance widths emit nothing; test "I1 identical widths emit nothing; tolerance boundary held". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] I2. Header and navigation changes
- Detect header height change, desktop nav to mobile toggle transition
  (bounded range), nav item wrapping, logo size/position change, CTA
  visibility change, sticky behaviour change per width.
- Verify: header fixture data produces each record type with correct
  bounds; no toggle transition is claimed at an exact width without
  authored confirmation.
- Evidence (2026-12-10, LV not CV): header height, bounded nav-mode transition, logo size/position, CTA visibility and sticky presence records; no exact toggle width claimed; test "I2/J1 nav mode per width, one bounded transition, ambiguous Low". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] I3. Grid, flex, and stacking changes
- Detect column count change, flex direction change, wrap onset, gap
  change, stacking order change versus DOM order, card size pattern
  change, footer column reduction and order change.
- Verify: grid/footer fixture data produces the records with from/to
  counts; order changes name both orders.
- Evidence (2026-12-10, LV not CV): grid column, flex direction/wrap, gap, stacking-order and footer column/order records from the container detector, classified grid-flex/footer-layout; test "I3 grid columns, flex wrap/direction, footer stacking". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] I4. Typography, spacing, and alignment changes
- Detect font size and line height steps, alignment changes, padding/
  margin/gap steps at section and key-component level, gutter and
  content max-width changes. Fluid scaling (values changing at every
  width, suggesting vw/clamp) is classified as fluid, not as a stack
  of breakpoints.
- Verify: fluid fixture data classifies as fluid with the observed
  range; stepped fixture produces step records at bounded ranges.
- Evidence (2026-12-10, LV not CV): fluid run collapses to one fluid record with observed_range and intervals; stepped padding/typography/alignment/gutter/content-width records bounded; test "I4 fluid run collapses to one record; stepped stays stepped". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] I5. Visibility, overflow, and button/form changes
- Detect element show/hide per width, horizontal overflow onset,
  button width/stacking change, form field stacking and width change
  (structure only, never values), image crop change onset.
- Verify: fixture data produces each record; form records contain no
  field values (privacy assertion in test).
- Evidence (2026-12-10, LV not CV): visibility transitions, overflow onset, button width pattern, form stacking structure only and image crop records; serialized records carry no form values; test "I5 overflow onset, button full width, image crop, no form values". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] I6. Change records attached to sections and components
- Change records link to their section/component records so per-section
  responsive differences (v4 5.5/5.6 slots) are filled from evidence,
  replacing today's root-only diff as the primary record while keeping
  the device-mode diff merge working for the mapper (Group K).
- Verify: section records on fixture data carry their change lists;
  mapper input shape still validates against the A3 baseline contract
  or its deliberate successor.
- Evidence (2026-12-10, LV not CV): section responsive_changes and component responsive_change_refs attached after merge; device-mode diff merge unchanged for the mapper; test "I6 changes attach to sections and components" plus full I-L pass. Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

## Group J - Header/nav behaviour and open states (G17, G1/G2 capture side)

### [x] J1. Nav mode per width record
- For each tested width, record header/nav mode from evidence: full
  nav visible, toggle visible, nav hidden without toggle, mega menu
  present. Mode transitions feed Group I/H bounds; the record names
  the evidence (visibility of nav and toggle elements).
- Verify: header fixture data yields mode per width and one bounded
  transition; ambiguous evidence yields Low confidence, not a guess.
- Evidence (2026-12-10, LV not CV): nav_modes per tested width with nav/toggle visibility evidence and mega flag; ambiguous is Low, missing evidence Not Detected; test "I2/J1 nav mode per width, one bounded transition, ambiguous Low". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] J2. User-opened state capture flow
- A capture flow for open states that never clicks: the user opens the
  dropdown, mobile menu, accordion, tab, or modal by hand, then runs
  the state capture; PixelForge records the open state's structure,
  geometry, and styles, labelled with state name, width, and that the
  user opened it. Closing or changing state mid-capture is detected
  where feasible and recorded.
- Verify: harness state capture records the open structure; code review
  plus grep confirms no synthetic click dispatch in the flow.
- Evidence (2026-12-10, LV not CV): popup Capture Open State (5s delay) and pill Open State / Arm Open State (5s) via service worker PF_CAPTURE_OPEN_STATE; user opens by hand, probe-capture-probe signature detects mid-capture change; grep test confirms no synthetic click dispatch in the flow; test "J2 captureOpenState flow, changed mid-capture, no-click grep". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] J3. Dropdown and mega-menu open-state records
- Open dropdown/mega-menu capture records columns, groups, featured
  content, icons/images, positioning relative to the header, and
  whether it overlays or pushes content. Keyboard behaviour (focus
  order, Esc handling) is recorded only if actually observed through
  the Phase 1 focus evidence; otherwise Not Detected.
- Verify: header-dropdown fixture state data produces the record;
  unobserved keyboard behaviour is Not Detected, not described.
- Evidence (2026-12-10, LV not CV): mega-menu columns/groups/featured/icons/images, header-relative positioning, overlay inference with basis, keyboard Not Detected unless focus observed; test "J3/J5 mega menu + accordion captured; closed menu not open". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] J4. Mobile navigation open-state record
- At a narrow tested width with the user-opened mobile menu: panel
  geometry, item list structure, submenu expansion state as left by
  the user, overlay versus push behaviour, close control presence.
- Verify: fixture state data produces the record tied to its width;
  a closed menu is never reported as captured open.
- Evidence (2026-12-10, LV not CV): mobile-nav panel geometry, item structure, submenu state as left by the user, overlay mode, close control, tied to actual width; closed menu never reported open; tests "J4/J5 mobile nav, tab panel and modal records tied to width" and J3/J5 closed-menu assertion. Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] J5. Accordion, tab, and modal state records
- User-opened accordion/tab/modal states record expanded panel content
  structure and geometry per state captured; states not captured are
  listed from the Phase 1 interaction inventory as not captured, so
  the export cannot imply full coverage.
- Verify: accordion/tabs fixture state data records captured states;
  inventory items without state capture appear as not captured.
- Evidence (2026-12-10, LV not CV): accordion/tab/modal expanded records captured; Phase 1 inventory items without capture listed not_captured; tests "J3/J5 mega menu + accordion captured" and "J4/J5 mobile nav, tab panel and modal records". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] J6. State screenshots hookup
- Open-state captures can attach a screenshot through the Group L
  engine, labelled with state and width, under the same storage budget
  and normalization rules. A state capture without a screenshot is
  still valid and says so.
- Verify: state record with and without screenshot both validate;
  screenshot entry carries state and width labels.
- Evidence (2026-12-10, LV not CV): state screenshot through the Group L engine labelled state name/kind and actual width under the shared budget; capture without screenshot stays valid with explicit absence; test "J6 state capture with and without screenshot validates shape". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

## Group K - Elementor breakpoint mapping (v4 section 7.4)

### [x] K1. Baseline device model handling corrected
- Mapping reads the pack breakpoint model as baseline evidence:
  desktop base, tablet and mobile always on, laptop/tablet_extra/
  mobile_extra/widescreen only if enabled on the target (unverified,
  Phase 3 detects). Every mapping record states this assumption;
  nothing presents baseline values as the target's confirmed settings.
- Verify: mapping records on fixture data carry the baseline/unverified
  label; prompt text test asserts the wording.
- Evidence (2026-12-10, LV not CV): baseline model unverified-for-target on every mapping and in prompt wording; baseline values never presented as target settings; test "K1 baseline labelled unverified on every mapping". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] K2. Source behaviour to device mode assignment
- Each observed change and per-width value is assigned to the narrowest
  applicable Elementor device mode by measured width, with the
  assignment basis recorded (tested width, authored threshold, or
  bounded range). Changes whose bound straddles a device boundary are
  flagged as straddling instead of silently assigned.
- Verify: changes at known widths assign correctly; a straddling bound
  produces the flag and no silent assignment.
- Evidence (2026-12-10, LV not CV): narrowest applicable device mode by measured width with assignment basis; straddling bound flagged, device_mode null, candidate recorded; test "K2 straddling bound flagged, no silent assignment". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] K3. Non-aligned behaviour handling record
- Source behaviour that does not align with baseline Elementor device
  breakpoints (for example a confirmed 900px threshold) produces a
  mapping record recommending either enabling an additional breakpoint
  or a scoped CSS media query, per owner decision D6, with the
  threshold evidence attached. Phase 2 records the recommendation;
  Phase 4 generates any CSS.
- Verify: 900px fixture produces the record with Source threshold
  evidence; no CSS text is generated in this phase.
- Evidence (2026-12-10, LV not CV): confirmed 900px threshold produces scoped-css-media-query recommendation with Source threshold evidence, css_generated false and no CSS text; aligned threshold assigns natively; test "K3 confirmed 900px threshold: scoped query rec, no CSS". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] K4. Widescreen and above-desktop behaviour
- When the ladder includes widths above the desktop reference,
  differences are recorded as widescreen-layer candidates (min-width
  direction) and never merged into desktop base values. When no wide
  width was tested, widescreen behaviour is Not Detected.
- Verify: wide-ladder fixture data keeps desktop base clean; standard
  ladder records widescreen Not Detected.
- Evidence (2026-12-10, LV not CV): above-desktop differences are min-width widescreen-layer candidates, desktop reference capped below 2400 so widescreen values never become the desktop base; standard ladder records widescreen Not Detected; test "K4 widescreen candidates separate; standard ladder ND". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] K5. Mapper responsive instruction coverage
- Extend mapper responsive lines beyond today's subset so measured
  differences that have native responsive controls (per pack control
  responsive flags) produce setting lines with correct suffixes, and
  differences with no native control are recorded as gaps for Phase 4
  instead of dropped silently. Only controls that exist in the pack
  record for that widget are ever named.
- Verify: fabricated diffs produce lines only for pack-verified
  responsive controls; gap records exist for the rest; HTML widget
  never appears.
- Evidence (2026-12-10, LV not CV): mapper responsive lines only for pack-verified responsive controls (r flag, suffixed variant, typography group, or layout/visibility allowlist present in the pack), gap records for the rest, HTML widget never appears; test "K5 mapper names only pack-verified controls, gaps for rest". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] K6. Inheritance-aware diff minimality
- Device-mode diffs respect Elementor downward inheritance: a value
  equal to the next wider mode emits no override, and an override that
  returns to the desktop value at a narrower mode is emitted
  explicitly (it is a real instruction, not noise).
- Verify: unit tests for equal-to-wider (no line) and return-to-base
  (explicit line) cases.
- Evidence (2026-12-10, LV not CV): inheritanceAwareDiffs and mapper lines: equal-to-wider emits no override, return-to-base emitted explicitly; tests "K6 inheritance: equal-to-wider skipped, return-to-base kept" and K5 mobile-line absence. Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

## Group L - Screenshots at responsive widths and states (G6 remainder)

### [x] L1. Width screenshot plan
- Screenshot plan extended to tested widths per owner decision D4
  (which widths, viewport and/or header/section shots), reusing the
  Phase 1 record model: viewport, bbox, method, normalization
  reference, plus width and state labels. Shots are taken under
  emulation so the screenshot matches the measured layout.
- Verify: plan on fixture Blueprint lists exactly the decided shots
  with width labels; no shot is planned for an untested width.
- Evidence (2026-12-10, LV not CV): planWidthScreenshots lists exactly D4 key widths intersected with tested widths, viewport plus header, no untested width; test "L1 plan is exactly D4 key widths intersected with tested". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] L2. Capture under emulation with restore guarantees
- Width screenshots run inside the emulation pass or a dedicated pass
  with the same restore/detach guarantees (Group D). A screenshot
  failure at a width is a Not Detected entry with reason; it never
  fails the measurement pass.
- Verify: harness failure at one width leaves measurements intact and
  records the failed shot; restore asserted.
- Evidence (2026-12-10, LV not CV): width shots run inside the emulation attach via onWidthMeasured with the same restore/detach; shot failure is a Not Detected entry and measurements stand; tests "L2/L3 width shots under emulation, failure ND, normalization per width" and full I-L pass detach assertion. Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] L3. Normalization per width
- Each width shot carries its own normalization record (fonts/images
  load status at that width, overlays visible at that width, animation
  state recorded not frozen, only PixelForge UI masked and recorded),
  extending Phase 1 Group P rules (Q10 partial progress).
- Verify: records differ per width where fixture evidence differs;
  masking record names only PixelForge UI.
- Evidence (2026-12-10, LV not CV): per-width normalization records norm-w<width> with fonts/images/overlays and only PixelForge UI masked; test "L2/L3 width shots under emulation, failure ND, normalization per width". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] L4. Storage budget across widths
- IndexedDB budget and quota degradation from Phase 1 extend across
  width/state shots with a documented priority order (base viewport
  first, then decided key widths, then states), degrading to
  downscaled or metadata-only entries with records, never silent loss.
- Verify: quota harness degrades in priority order; metadata always
  kept; Blueprint references resolve to entries.
- Evidence (2026-12-10, LV not CV): shared IndexedDB budget with priority base viewport, key widths, then states; over-budget degrades to captured-not-stored metadata, references resolve; test "L4 budget degradation keeps metadata, refs resolve". Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

### [x] L5. Screenshot references in responsive records
- Change records, threshold records, and section responsive records
  reference the screenshot entries that evidence them (width/state
  match), so Phase 6 export part 17 can cite them without guessing.
- Verify: references resolve on fixture data; a change with no shot
  says so explicitly.
- Evidence (2026-12-10, LV not CV): change/threshold/section/per-width/open-state screenshot references resolve to entries; no-shot changes carry explicit not-planned/not-detected absence; tests "L4 budget degradation keeps metadata, refs resolve" and full I-L pass. Suite 271/271 green (251 baseline plus 20 new I-L tests in tests/capture/phase2-groups-i-j-k-l.test.js).

## Group M - Existing prompt responsive honesty (interim, Phase 6 owns structure)

### [x] M1. Breakpoint setup step corrected
- The prompt global setup step stops reciting baseline pack values as
  target instructions. It reports: widths tested, authored breakpoints
  found (confirmed/unverified), observed change ranges, and the
  baseline Elementor device model labelled unverified for the target,
  with the exact responsive control or scoped-media-query
  recommendation per behaviour (Group K records).
- Verify: generated prompt on fixture data contains the four classes
  with labels; test asserts no sentence instructs setting baseline
  values as confirmed target settings.
- Evidence (2026-12-10, LV not CV): four-class setup (widths tested, authored confirmed/unverified, observed ranges, baseline unverified-for-target), mapping recommendations per behaviour, no baseline-setting instruction; tests "M1 setup step" and "M1 not-run prompt".

### [x] M2. Per-device tables from change evidence
- Section per-device tables draw on Group I change records as well as
  root diffs, show the tested width behind each value, and mark
  untested modes Not Detected instead of blank.
- Verify: prompt fixture output shows width-labelled values and
  explicit Not Detected modes; em/en dash sanitization still holds.
- Evidence (2026-12-10, LV not CV): per-device tables name tested width per value, widescreen layer included, untested modes Not Detected, dash sanitization holds; test "M2 per-device table"; A3 baseline table lines updated deliberately.

### [x] M3. Tablet and mobile instruction content
- Existing prompt gains per-section tablet/mobile change summaries
  (direction/order, widths and gaps, typography, visibility, image
  crop, header behaviour, footer stacking) sourced only from change
  records. This is content correctness inside the current structure;
  the 19-part restructure stays Phase 6.
- Verify: summaries on fixture data trace line-by-line to change
  records; a section with no changes says none observed at tested
  widths.
- Evidence (2026-12-10, LV not CV): per-section tablet/mobile summaries trace to change records, header nav mode/toggle and footer stacking included, none-observed explicit; test "M3 section summaries".

### [x] M4. QA checklist widths from actual tests
- The final checklist compare widths come from the ladder actually
  tested (plus confirmed thresholds), replacing the hard-coded
  1440/1024/375.
- Verify: checklist on a custom-ladder fixture names the custom widths;
  no untested width is presented as tested.
- Evidence (2026-12-10, LV not CV): checklist widths from tested ladder plus confirmed threshold neighbours, no untested width presented as tested; test "M4 QA checklist widths".

## Group N - Responsive QA checks and privacy (G11 remainder)

### [x] N1. Responsive-difference QA checks
- New `capture_qa` measurement checks: responsive differences recorded
  when the pass ran; every threshold record correctly classed
  (confirmed/bounded/inferred); no exact threshold claimed from
  bounded evidence; identity mismatches counted and excluded; width
  screenshots referenced or explicitly absent. Each check passes,
  fails, or is not-applicable with detail.
- Verify: corrupted fixture Blueprints trip each check; clean fixture
  passes; failures mirror into limitations and confidence summary
  (Phase 1 R3 pattern).
- Evidence (2026-12-10, LV not CV): nine responsive capture_qa checks (21 total), clean pass, corrupted Blueprints trip each check, failures mirror into limitations and confidence summary; tests "N1/N2 clean" and "N1 corrupted".

### [x] N2. Ladder and conditions QA
- Checks that tested widths match the recorded ladder, per-width
  conditions exist, requested-versus-actual width mismatches are
  labelled, and cancelled/partial passes are not represented as
  complete.
- Verify: trip-and-pass fixtures for each check.
- Evidence (2026-12-10, LV not CV): ladder/conditions and partial-honesty checks trip and pass, requested-versus-actual mismatch labelling enforced; test "N2 ladder/conditions".

### [x] N3. Privacy re-verification across widths
- Serialized Blueprint assertions extended to responsive data: form
  values, hidden/password markers, and token-bearing URLs never appear
  in per-width records, change records, state records, or screenshot
  metadata. Clear-capture removes responsive data and width/state
  screenshots with the rest of the capture.
- Verify: marker search over a full fabricated responsive Blueprint
  finds nothing; clear-capture harness leaves no responsive residue.
- Evidence (2026-12-10, LV not CV): privacy markers absent from serialized responsive data; clear-capture removes Blueprint and width/state screenshot bytes, ladder setting kept; test "N3 privacy".

### [x] N4. QA regression assertions
- The responsive QA checks join the Node suite as regression
  assertions so later phases cannot silently weaken responsive
  honesty.
- Verify: `node --test` includes the assertions and passes with counts
  recorded.
- Evidence (2026-12-10, LV not CV): responsive QA regression assertions in tests/capture/phase2-groups-m-n-o-p.test.js, suite counts in P1; test "N4 responsive QA checks".

## Group O - Interface wiring (popup, pill, service worker)

### [x] O1. Responsive Scan as a named action
- Popup and pill expose the responsive pass as a clear action (v4
  section 4.1 Responsive Scan; today's Breakpoints button renamed or
  relabelled consistently in both UIs) with pre-run summary: ladder
  widths, debugger use notice, and that standard capture remains
  available without it.
- Verify: both UIs show identical naming and summary content in
  harness/source tests; rendering pending Chrome protocol.
- Evidence (2026-12-10, LV not CV): Responsive Scan named identically in popup and pill with identical pre-run summary (ladder samples, debugger notice, fallback); test "O1 Responsive Scan". Rendering pending Chrome protocol.

### [x] O2. Ladder settings interface
- User can view and edit the ladder (presets plus custom widths per
  decision D1), with validation messages from C2 shown before a run,
  not after failure. Settings persist per C3.
- Verify: invalid input is rejected in the UI logic tests with the
  recorded reason; saved ladder round-trips.
- Evidence (2026-12-10, LV not CV): ladder presets/custom editing, invalid input rejected whole with recorded reason before run/save, saved ladder round-trips; test "O2 ladder settings".

### [x] O3. Progress, cancel, and partial honesty in UI
- Per-width progress names the width being tested and its position in
  the ladder; cancel leaves a clearly partial result; completion
  summary reports widths tested, changes found, thresholds confirmed
  versus bounded, and anything Not Detected, in plain language.
- Verify: harness progress/cancel/summary shaping tests; summary never
  calls a test width a breakpoint.
- Evidence (2026-12-10, LV not CV): per-width progress naming test sample position, cancel partial honesty, completion summary with confirmed versus bounded and Not Detected items, never calls a test width a breakpoint; test "O3 progress, cancel and completion".

### [x] O4. Service-worker message and storage contract
- Responsive messages and stored shapes validated on store (Phase 1
  B6 pattern extended to Group B shapes); pill-initiated and
  popup-initiated runs produce identical Blueprint records.
- Verify: invalid responsive payload rejected with prior capture kept;
  parity test between the two entry paths.
- Evidence (2026-12-10, LV not CV): PF_RUN_RESPONSIVE_SCAN/PF_CANCEL_RESPONSIVE_SCAN/PF_GET_RESPONSIVE_LADDER with legacy aliases, responsive inner-shape validation on store, corrupt payload rejected with prior capture kept, popup/pill records identical; tests "O4 service-worker validation" and "O4 popup and pill entry paths".

### [x] O5. README responsive documentation
- Extension README updated: ladder meaning (test widths, not
  breakpoints), authored versus observed versus inferred thresholds,
  open-state flow (user opens, PixelForge records, nothing is
  clicked), width screenshots, debugger requirement and fallback,
  LV/CV status honest.
- Verify: every README statement traces to implemented behaviour; no
  feature described that this phase did not build.
- Evidence (2026-12-10, LV not CV): extension README responsive documentation (ladder meaning, threshold classes, open-state flow, width screenshots, debugger fallback, LV not CV, 290 tests); test "O5 README responsive documentation".

### [x] O6. Permissions untouched unless owner-approved
- No manifest permission change in this phase by default; the
  debugger-as-optional review stays Phase 8 (G12 flags 1-2). Any new
  responsive capability works, or degrades honestly, under today's
  permissions.
- Verify: manifest diff empty, or every change names the owner
  decision that approved it; version still 0.0.02.
- Evidence (2026-12-10, LV not CV): manifest unchanged, permissions activeTab/scripting/storage/debugger plus http/https hosts, version 0.0.02; test "O6 manifest and version untouched".

## Group P - Validation and phase close-out

### [x] P1. Full local validation run
- `node --check` on every extension JS file; full `node --test` suite;
  schema validation over all fixture Blueprints including responsive,
  state, and width-screenshot shapes.
- Verify: all green, output recorded with counts (tests run/passed).
- Evidence (2026-12-10, LV not CV): node --check 25 extension JS files, 25 pass; full suite 290 tests, 290 pass, 0 fail (271 baseline plus 19 new M-P tests); schema validation 6 Blueprint shapes, 0 errors; clean capture_qa 21 checks 12 pass/0 fail/9 not-applicable, full responsive 19/0/2.

### [x] P2. Chrome protocol extended for responsive behaviour
- `docs/chrome-validation-protocol.md` gains numbered steps for:
  ladder run on responsive fixtures, authored threshold confirmation
  visible in output, bounded range wording, nav transition, user-
  opened dropdown/mobile-menu state capture, width screenshots,
  debugger-denied fallback, cancel mid-ladder, emulation restored
  afterwards (page back to normal width, no debugging banner left).
  Each step has Expected result and Evidence to note.
- Verify: protocol covers every Phase 2 user-visible behaviour; fixture
  serving instructions still accurate.
- Evidence (2026-12-10, LV not CV): combined protocol Steps 1-27 Phase 1 T3 plus Steps 28-40 Phase 2, exact button names, Expected/Evidence per step, Failure report template, fixture serving unchanged; test "P2 Chrome protocol".

### [ ] P3. Execute the Chrome protocol and record LV to CV honestly
- Run the protocol in real Chrome (owner, per Phase 1 decision D9, now
  covering Phase 1 T3 and Phase 2 steps together if the owner prefers
  one session; owner decision D8). Record pass/fail per step with
  dated evidence. Failures become logged bugs/limitations, not quiet
  retries. Until this passes, every module remains LV.
- Verify: completed protocol with dated results; validation-status
  table updated only where evidence exists.

### [x] P4. Phase 2 pass-criteria review (v4 section 32)
- Evidence review against: does not confuse test widths with actual
  breakpoints; correctly reports observed layout changes; separates
  confirmed thresholds from inferred ranges. Each criterion cites
  fixture/Chrome evidence or is declared not yet met.
- Verify: written review in `docs/phase-2-closeout.md`; no criterion
  claimed on LV evidence alone where Chrome behaviour is the point.
- Evidence (2026-12-10, LV not CV): docs/phase-2-closeout.md pass-criteria review: each criterion met on local evidence with Chrome confirmation pending P3, pending-owner, not Chrome-verified.

### [x] P5. Gap-status update and Phase 3 handoff
- Update audit gap statuses for G9 (core), G6/G17/G11/G7 remainders,
  and capture-side G1/G2 responsive parts: what closed, what remains,
  and what Phase 3 inherits (baseline-versus-target breakpoint
  records awaiting target detection, mapping records awaiting the
  capability matrix). Restate Q1/Q2/Q3/Q10 partial answers; none
  marked solved without test evidence.
- Verify: updated statuses trace to ticked items above; audit file
  cross-referenced, not rewritten.
- Evidence (2026-12-10, LV not CV): close-out gap statuses G9/G6/G17/G11/G7/G1/G2, Q1/Q2/Q3/Q10 partial, Phase 3 handoff, F6 growth 108,228 bytes; test "P4/P5 close-out".

---

## Owner decisions needed before the marked items start

Decisions received for Groups A-D (2026-12-10): D1 approved as
recommended (Standard 10 default, Wide adds 1920/1600/1280,
Compact preset, custom editing) and D7 approved as recommended
(fixed heights 900, 800 at widths up to 767, DPR 1, recorded per
width).

Decisions received for Groups E-H (2026-12-10): D5 approved as
recommended (roots plus key components capped at 300, truncation
recorded), D2 approved as recommended (refinement probes either
side of authored thresholds, strict cap 12, authored thresholds
first) and D3 approved as recommended (user-opened only, no
synthetic clicks ever; E-H code contains no click automation).
Decisions received for Groups I-P (2026-12-10): D4 approved as
recommended (key-width viewport plus header screenshots), D6
approved as recommended (scoped CSS media query recommendation at
the confirmed source threshold, Phase 4 generates CSS) and D8
approved as recommended (one combined owner Chrome session after
the Phase 2 build covering Phase 1 T3 plus Phase 2; P3 execution
pending-owner, nothing CV until then). All D1-D8 approved as
recommended.

Work can begin on Groups A and B design items, but these decisions gate
the items noted. Each decision lists the recommended default first.
None of them blocks writing fixtures or the schema draft.

- **D1 - Default test ladder** (gates C1, O2): keep today's 10 widths
  (1440, 1366, 1200, 1024, 880, 768, 600, 480, 375, 360) as the
  Standard default, with Wide (adds 1920, 1600, 1280) and Compact
  presets plus custom editing? Or adopt the full v4 section 7.1 ladder
  (17 widths, slower per capture) as default?
  Recommended: Standard 10 as default, Wide/Compact presets, custom
  editing allowed.
- **D2 - Refinement probes** (gates H3): after the ladder, probe widths
  immediately either side of authored thresholds (strict cap, for
  example 12 probes) to confirm thresholds exactly? Or ladder-only,
  accepting bounded ranges?
  Recommended: probes on, capped, authored thresholds first.
- **D3 - Open-state method** (gates J2-J5): user opens the menu/
  accordion/modal by hand, then PixelForge records the state (nothing
  is ever clicked by the extension)? Or also allow extension-triggered
  opening on fixture-like toggles?
  Recommended: user-opened only; no synthetic clicks, ever.
- **D4 - Width screenshots** (gates L1): viewport plus header shots at
  key widths only (for example 1440, 1024, 768, 375), section shots
  optional? Or shots at every ladder width (more storage, slower)?
  Recommended: key widths only, section shots at base width as today.
- **D5 - Per-width measurement depth** (gates E1, F6): roots plus key
  components with a cap (for example 300 components), or every captured
  component at every width (much larger Blueprint, slower)?
  Recommended: roots plus key components, capped, truncation recorded.
- **D6 - Non-aligned source breakpoints** (gates K3): when a confirmed
  source threshold (for example 900px) matches no baseline Elementor
  device value, recommend enabling an additional Elementor breakpoint,
  or recommend a scoped CSS media query at the source threshold?
  Recommended: scoped media query recommendation recorded (exact
  threshold preserved, no target setting change required); Phase 4
  generates the CSS.
- **D7 - Emulation profile** (gates D2): fixed heights per width class
  (today: 900 desktop, 800 mobile, scale factor 1), or aspect-derived
  heights per width?
  Recommended: keep fixed profile, record it per width; simpler and
  comparable across captures.
- **D8 - Chrome validation session** (gates P3): run Phase 1 T3 and the
  Phase 2 protocol steps in one owner Chrome session after Phase 2, or
  run Phase 1 T3 first before Phase 2 build starts?
  Recommended: one combined session after Phase 2 build, fixtures for
  both phases served the same way; nothing is CV until then either way.

## Phase 2 definition of done

All groups A-P ticked with their Verify steps actually run, except
P3 execution which is pending-owner per D8 (79/80, P3 sole
unticked); P4 pass criteria met on local evidence with Chrome
confirmation pending P3; gap statuses updated (P5); version still
0.0.02; no client live site touched; no synthetic clicks; no invented
breakpoint values; LV/CV recorded honestly per module.

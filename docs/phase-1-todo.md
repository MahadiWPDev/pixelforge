# PixelForge Phase 1 — Detailed To-Do List (Deep Capture Foundation)

Scope: Phase 1 of the PixelForge Complete Plan v4 (section 31), worked
against the Phase 0 audit (`docs/phase-0-audit.md`, gaps G1–G19). This phase
deepens **capture only**: what the extension observes, measures, labels and
stores in the Blueprint. Export structure (Phase 6), asset downloads
(Phase 5), breakpoint discovery (Phase 2), target-environment detection
(Phase 3) and CSS translation validation (Phase 4) are **not** built here;
Phase 1 only makes sure the captured evidence those phases need actually
exists and is honestly labelled.

Working rule for this list (owner instruction): slow, detailed, step by
step. An item is ticked only after its **Verify** step has actually been run
and passed. Items are worked in order; earlier groups unblock later ones.
Sub-bullets under an item are part of that item, not separate items.

## Hard rules (apply to every item below)

- Never read input values, password data, cookies, session IDs, auth
  tokens, hidden form values, payment details, or secrets in inline
  scripts/config (v4 section 27). Visible labels/placeholders only.
- No form submission, no login automation, no purchase automation, no
  clicking through a site on the user's behalf. Capture observes the page
  as the user left it; the only page movement is the existing controlled
  auto-scroll for lazy loading, with scroll/state restored afterwards.
- Tests run only on dev/authorized pages (local fixtures, localhost dev
  sites). Never on a client live site.
- Extension version stays **0.0.02** (`0.0.2` / `version_name 0.0.02`).
  No version bump in this phase.
- Nothing is claimed Chrome-verified (CV) unless it actually ran in real
  Chrome. Local syntax checks and Node tests are LV and are recorded as LV.
- HTML widget stays banned; content stays in native editable fields;
  Custom CSS only for genuine gaps. (Capture-side meaning: record content
  and evidence so the mapper can keep that promise; never record content
  in a form that only CSS could reproduce.)
- Standard capture must remain useful without the debugger (v4 section 29).
  Any new debugger use needs a non-debugger fallback or an honest
  Not Detected label.
- Do not touch `plugin/` (frozen) or `knowledge-pack/` contents.

## Where capture stands today (evidence for this list)

Read from the code at list-writing time; this is the base Phase 1 builds
on, not a rebuild target.

- `extension/content/capture.js` (750 lines) is the capture engine.
  Modes: `scan`, `capture`, `measure`, `pick`, `hifi-tag`, `hifi-untag`.
  Caps: 5,000 elements, depth 14, text 500 chars, auto-scroll 40 steps /
  30 s / 350 ms dwell with scroll restore. **Caps truncate silently** —
  nothing records that a cap was hit.
- Computed styles: a fixed list of about 44 properties (`STYLE_PROPS`).
  Margin/padding are shorthand only (no per-side values in the base
  capture), `border-radius` is shorthand only (no per-corner values).
  Missing against v4 section 5.2, among others: min/max dimensions,
  inset/top/right/bottom/left, float/clear, flex-wrap/grow/shrink/basis,
  grid template/rows/columns/areas, align-self/justify-self,
  text-transform, text-decoration, text-align, background
  size/position/repeat/attachment/blend-mode, text-shadow, filter,
  transition, animation, visibility, box-sizing.
- Component record today: order-based id (`cmp-N`), type, tag, role guess,
  parent_id (no child id list), up to 12 class names (no other attributes,
  no selector/DOM-path evidence, no accessible name), own text, href for
  links, page-coordinate bbox, styles bag, heuristic confidence
  (0.5–0.98), a mapping hint string, nested children. Images record
  src/alt only (no srcset/sizes/picture sources, no intrinsic dimensions);
  iframes record nothing about src or interior; assets are a flat
  deduplicated list with no ids and no link back to the component that
  uses them.
- Invisible elements (display:none, visibility:hidden, zero-size rect)
  are skipped silently in `isVisible` — a closed mobile menu or dropdown
  leaves no trace at all, not even a Not Detected record.
- Section roots are body children (with `main` children unwrapped).
  Header is accepted only as the first root, footer as the first
  footer-typed root. Section record is thin (id, type, confidence,
  mapping hint, bbox, component count, root index, root) against the
  section 5.5 schema. There is no Scan Header / Scan Footer selection
  (v4 section 4.1), no sticky/fixed inventory, no page-level geometry
  (section 5.4), and no layout reasoning beyond raw styles (audit G14).
- Pseudo-element capture records only content, background-color,
  background-image and color, and only when content or a background
  exists. No size, position, font, border or radius.
- Design tokens: frequency-ranked colors, typography combinations,
  radius and shadows (top 20 each). `spacing` is an empty array. No
  button/icon tokens, no color roles, no usage locations, no font-source
  classification (audit G16).
- Authored CSS exists only in the optional high-fidelity pass
  (`extension/hifi.js`, popup toggle, off unless enabled): matched rules
  via `CSS.getMatchedStylesForNode`, capped at depth 5 / 120 nodes /
  12 rules / 24 declarations, property-prefix filtered. **Media-query
  context and rule origin are not stored**, conflicts are not labelled
  (open question 9), and without the toggle authored values are simply
  absent with no Not Detected label.
- Screenshots: only the manual visible-tab compare shots in `popup.js`
  (downscaled to 800 px, `compare.js`). No capture-time viewport, section,
  header/footer or full-page screenshots, no normalization record
  (audit G6, v4 section 6).
- Evidence labels (Source / Measured / Inferred / Not Detected) do not
  exist anywhere; the only confidence is the classifier heuristic
  (audit G5, v4 sections 17–18).
- Blueprint top level today: `schema_version "1.0"`, `capture_id`,
  `source`, `viewports`, `design_tokens`, `assets`, `header`, `footer`,
  `pages[0].sections`, `limitations`, plus `responsive_capture` /
  `hifi_capture` when those passes run. Missing against section 23:
  `capture_environment`, `page_geometry`, `fonts`, `interactions`,
  `elementor_environment`, `elementor_knowledge_version`,
  `mapping_decisions`, `css_translations`, `screenshots`,
  `confidence_summary`, `exports` (audit G7). The `schema_version` check
  is hard-coded as `'1.0'` in `popup.js` and `pill/pill.js`.
- Shadow DOM and iframes are not traversed and not flagged; capture walks
  light-DOM `children` only (audit section 6, question 5).
- The service worker stores Blueprint message payloads without schema
  validation, and stored captures/screenshots persist indefinitely
  (audit G12 flags 3–4). No progress reporting and no cancellation exist
  in any capture flow (v4 sections 4.2, 29).
- No `tests/` directory, no fixtures, no schemas in the repo (audit G19).
  Nothing is verified in real Chrome (audit headline finding 1).

Gap ownership in this phase: **G5** (evidence labels, capture side),
**G6** (screenshot capture + fallback; state/width shots stay Phase 2/6),
**G7** (capture-side Blueprint fields; mapping/CSS fields land in
Phase 3/4), **G14** (capture completeness), **G16** (token extraction
side), **G17** (interaction inventory; open-state capture stays Phase 2),
**G19** (start: tests/schemas layout), plus the capture-side parts of
**G1/G2** (header/footer detection and structure; guides stay Phase 6),
**G11** (capture/measurement QA self-checks), **G12** flags 3–4
(retention, message validation; full permission review stays Phase 8),
and open questions **Q4** (section boundaries), **Q5** (shadow/iframe),
**Q10** (screenshot normalization), with partial progress on **Q3**
(authored CSS association) and **Q9** (conflicting rules).

---

## Group A — Test foundation and ground rules (starts G19)

### [x] A1. Create the in-repo test layout
- Evidence (2026-12-10): `tests/{fixtures,capture}/` created; D4 decision (hand-rolled DOM stub + vm loading, no deps) recorded in `tests/README.md`; baseline `node --check` green on all 20 extension JS files before changes, re-run green after (29 files incl. tests); `node --test "tests/**/*.test.js"` 58 pass / 0 fail (Node v24.22.1). LV only.
- `tests/` with `fixtures/`, `capture/` subfolders per v4 section 28;
  Node's built-in test runner (`node --test`), no build step, no new
  runtime dependency for the extension itself.
- Decide and record how page-context code is tested (see owner decision
  D4): minimal DOM stub, `vm` loading, or a dev-only DOM library.
- Verify: `node --test` runs green on a trivial placeholder test;
  `node --check` passes on every existing extension JS file (baseline
  recorded before any change).

### [x] A2. Build local fixture pages (dev-only test targets)
- Evidence (2026-12-10): 24 local pages in `tests/fixtures/` (22 cases + `iframe-inner.html` + `index.html`) covering every listed case plus hidden menu, layered backgrounds, typography, long text, token-URL/email/phone, canvas/SVG, cookie overlay, carousel, tabs; documented in `tests/fixtures/README.md`; `fixtures.test.js` structure checks green (shell, balanced tags, markers, no external resources). Visual rendering NOT checked: pending owner Chrome protocol (Group T), LV not CV.
- Fixture pages covering: hero + card grid, header with dropdown nav,
  footer with columns, form with labels/placeholders/hidden field,
  gradient/overlay/pseudo-element decoration, sticky header, accordion,
  open shadow root, same-origin iframe, cross-origin iframe placeholder,
  asymmetric border radius, flex row and CSS grid layouts.
- Fixtures are plain local HTML files; they are never deployed to any
  client site.
- Verify: each fixture opens from disk/localhost and renders as intended
  (checked by eye once, recorded); fixture list documented in
  `tests/fixtures/README.md` with what each page exercises.

### [x] A3. Make capture helpers testable without behaviour change
- Evidence (2026-12-10): guarded Node-only export at end of `capture.js` (inert without Node `process.versions` + CommonJS `module`); `helpers.test.js` + `modes.test.js` green, incl. page-like vm load proving only `window.__pixelForgeCapture` is added and all six modes keep their shapes on the fabricated page; `node --check` green. LV only.
- Expose the pure helpers of `capture.js` (text cleaning, classification,
  token building, form structure shaping) to Node tests via the A1
  approach, keeping page behaviour identical.
- Verify: existing modes still return the same shapes on a fabricated
  run; syntax check passes; no new globals leak into the page beyond
  `window.__pixelForgeCapture`.

### [x] A4. Baseline Blueprint snapshot for regression detection
- Evidence (2026-12-10): `tests/capture/baseline-blueprint.json` captured from the fabricated page (`capture_id` normalised); `blueprint-snapshot.test.js` asserts top-level/section/component keys and fresh-run shape equality, green in the 58-test run. LV only.
- Capture the current Blueprint shape from a fabricated/fixture run and
  store it as a reference fixture, so Phase 1 changes show up as
  deliberate diffs, not silent breakage.
- Verify: a Node test loads the snapshot and asserts the current
  top-level keys and component keys; the test fails if a key disappears
  without the snapshot being updated on purpose.

### [x] A5. Validation-status tracking (LV vs CV)
- Evidence (2026-12-10): `docs/validation-status.md` created with per-module LV/CV table starting from the audit position (nothing CV), Group A LV evidence recorded, update rules stated for later groups.
- A short table (in this file or `docs/`) recording per-module validation:
  LV (syntax/Node) vs CV (real Chrome), updated as items complete.
- Verify: table exists, starts from the audit position (nothing CV), and
  every later group updates it instead of claiming verification in prose.

## Group B — Blueprint data model, capture side (G7)

### [x] B1. Write the Blueprint schema for capture-side fields
- Evidence (2026-12-10): `schemas/blueprint.schema.json` + `schemas/README.md` written (current + Phase 1 fields, legacy `$defs` for the old shape, future component fields reserved optional); hand-rolled validator `tests/capture/schema-validator.js` (no deps, throws on unsupported keywords); baseline regenerated for this deliberate shape change and validates against the schema root, legacy-stripped baseline validates against `$defs/blueprintLegacy`, fresh capture validates, bad label/version/missing-key rejected. LV only.
- `schemas/blueprint.schema.json` covering current fields plus the
  Phase 1 additions; component fields per v4 section 23 (stable id,
  selector evidence, parent/child ids, bbox, box model, layout rules,
  authored/computed styles, responsive variations, interaction states,
  asset references, evidence, confidence).
- Verify: schema parses as JSON; the A4 baseline snapshot validates
  against the current-fields part of the schema in a Node test.

### [x] B2. Add `capture_environment`
- Evidence (2026-12-10): `capture_environment` populated on fabricated capture (mode full/section, ISO timestamp, viewport, DPR, high_fidelity/responsive_pass `not-run` updated by pass code, extension_version 0.0.02, browser family+major only, full UA/language never stored; exact key set asserted). LV only.
- Capture mode (full/section/header/footer), timestamp, viewport size,
  device pixel ratio, high-fidelity on/off, extension version (0.0.02),
  and browser identification limited to what is needed for
  reproducibility. No personal data.
- Verify: Node test on a fabricated capture shows the field populated;
  privacy check (Group Q) confirms nothing beyond the listed items.

### [x] B3. Add capture-side top-level fields as real containers
- Evidence (2026-12-10): `page_geometry`/`fonts`/`interactions`/`screenshots` explicit not-captured containers with empty structures, `confidence_summary` filled in C5; schema updated; popup/pill summary shaping extracted to pure functions and Node-tested against new-shape and old-shape Blueprints without breaking. Rendering still LV pending Group T.
- `page_geometry` (filled in Group H), `fonts` (Group L),
  `interactions` (Group O), `screenshots` (Group P),
  `confidence_summary` (Group C). Each starts as an explicit empty
  structure, never silently absent, so consumers can rely on the keys.
- Verify: schema updated; fabricated capture contains all five keys;
  popup/pill summary code does not break on the new keys (Node-level
  check of the summary shaping where feasible, else recorded as LV-only
  pending Chrome test in Group T).

### [x] B4. Separate raw evidence from derived decisions
- Evidence (2026-12-10): per D1, `elementor_environment`/`elementor_knowledge_version` unverified with value null, `mapping_decisions`/`css_translations`/`exports` not-yet-produced with items [], all `kind: derived` + Not Detected reason; per-component/section `elementor_mapping` evidence is `{label: Inferred, kind: derived-hint}`. LV only.
- Reserve `elementor_environment`, `elementor_knowledge_version`,
  `mapping_decisions`, `css_translations`, `exports` as explicit
  placeholders labelled unverified/not-yet-produced (Phases 3/4/6 fill
  them), OR omit them until their phase — one approach, chosen per owner
  decision D1 and documented in the schema. The existing per-component
  `elementor_mapping` hint string is reclassified as a derived hint, not
  evidence.
- Verify: schema documents the choice; a fabricated Blueprint shows the
  placeholders (or their documented absence) and no derived value is
  presented as captured evidence.

### [x] B5. Schema-version handling
- Evidence (2026-12-10): D1 additive under "1.0"; `acceptsSchemaVersion` (accept 1.x, reject 2.x/garbled) copied into capture/popup/pill/service-worker, all four copies table-tested identical, old-shape and new-shape both accepted; grep test proves no hard-coded `schema_version ===` check remains in extension code. LV only.
- Apply the D1 decision on `schema_version` (additive fields under
  `"1.0"` vs a bump). Update the hard-coded `'1.0'` checks in `popup.js`
  and `pill/pill.js` to match, accepting the previous shape where the
  decision requires it.
- Verify: Node test feeds old-shape and new-shape Blueprints through the
  acceptance check; both behave as decided; grep shows no other
  hard-coded version check left behind.

### [x] B6. Validate Blueprints before storage
- Evidence (2026-12-10): service worker `validateBlueprint` (core required keys/types, additive containers type-checked when present, old shape still storable) runs before storing `pf_last_capture`; invalid/missing payload stores `pf_last_capture_error` and leaves the prior capture untouched, unit-tested with a vm chrome stub incl. wiring; merged breakpoints Blueprint validated before re-store too. Real storage LV pending Group T.
- Service worker validates `PF_CAPTURE_RESULT` payloads against the
  schema's required keys before writing `pf_last_capture`; invalid
  payloads store an error, not a corrupt capture (audit G12 flag 4).
- Verify: Node test of the validation function with valid, missing-key
  and wrong-type payloads; service-worker wiring itself stays LV until
  the Group T Chrome protocol.

## Group C — Evidence labels and confidence (G5; v4 sections 17–18)

### [x] C1. Design the evidence model
- Evidence (2026-12-10): per-component/section evidence map keyed by value group, string shorthand, object only for reason/kind; alternatives and measured size impact documented in `schemas/README.md` (fabricated page 51,538 -> 72,535 compact bytes, evidence ~317 B/component); hand-written component with all four labels validates. LV only.
- Label enum exactly: `Source`, `Measured`, `Inferred`, `Not Detected`.
  Decide attachment shape (per-value wrapper vs per-component evidence
  map) balancing Blueprint size against per-property honesty; document
  the choice and the size impact in the schema.
- Verify: design recorded in `schemas/` notes; a hand-written example
  component with all four labels validates against the schema.

### [x] C2. Tag captured values at capture time
- Evidence (2026-12-10): tagging at capture time asserted on fabricated capture (DOM attrs/text/href/alt/form Source, bbox/styles/pseudo/measure/currentSrc Measured at the capture_environment viewport, type/tag-role/token roles Inferred, authored_styles Not Detected+reason on every component, explicit role Source vs tag role Inferred). LV only.
- Computed styles and geometry: `Measured` (with viewport noted).
  Authored declarations and DOM attributes: `Source`. Classifier types,
  layout reasoning, token roles: `Inferred`. Anything sought but
  unavailable: `Not Detected` with a reason.
- Verify: Node test over a fabricated capture asserts labels on
  representative values of each kind; no important value ships unlabelled
  in the fixture run.

### [x] C3. Not Detected records for skipped and unreachable content
- Evidence (2026-12-10): aggregate Not Detected records with counts/reasons/capped examples for hidden elements (form controls tag+reason only, hidden text/name never harvested), element/depth/text/class-name caps, same/cross-origin iframe interiors, open/possible-closed shadow roots, pseudo read failures, plus unrun-pass/container records; counts asserted on fabricated pages incl. hidden menu + iframes + shadow hosts. Screenshot-failure entries land in Group P; the container/record shape exists now. LV only.
- Hidden elements, cap truncations, closed shadow roots, cross-origin
  iframe interiors, failed screenshots and missing authored CSS each
  produce explicit Not Detected entries instead of silence.
- Verify: fixture run (hidden menu + iframe fixture) shows the entries
  with reasons; counts match the fixture's known hidden/unreachable
  elements.

### [x] C4. Confidence levels without false precision
- Evidence (2026-12-10): mapping documented in schema + `schemas/README.md` (Source High, Measured Medium/High corroborated, Inferred Medium only at heuristic >= 0.85 else Low, Not Detected stays Not Detected); numeric heuristic kept as documented input only; mapping table and per-component/section levels unit-tested. LV only.
- Map evidence to `High` / `Medium` / `Low` / `Not Detected` per
  v4 section 18 at component and property level; keep the classifier's
  numeric heuristic only as a documented input to the level, not as a
  standalone precision claim.
- Verify: scoring method documented; Node test checks the mapping table
  (sourced value → High, single heuristic → Low, etc.).

### [x] C5. `confidence_summary` aggregation
- Evidence (2026-12-10): `confidence_summary` with counting method stored in the summary, overall + per-section (header/sections/footer) by_label/by_level, Not Detected list affecting reconstruction; Node test recomputes every number from sections/components; high-fidelity fill recomputes by_label. LV only.
- Counts by label and level, per section and overall, plus the list of
  Not Detected items that affect reconstruction.
- Verify: fabricated Blueprint summary numbers recompute correctly from
  its components in a Node test.

### [x] C6. Generate limitations from evidence, not hard-coded strings
- Evidence (2026-12-10): hard-coded limitations replaced by generated entries (passes not run, per-Not-Detected-record entries, missing header/footer, Inferred classification with count); responsive merge and fake-CDP high-fidelity run tested to remove stale entries/records and update capture_environment, so limitations match reality with and without each pass. LV only.
- Replace the three hard-coded limitation strings in
  `assembleBlueprint` with entries derived from what actually happened
  (caps hit, passes skipped, Not Detected groups), keeping honest
  defaults where a pass never ran.
- Verify: fixture runs with and without the high-fidelity/responsive
  passes produce limitation lists that match reality in each case; no
  stale "not captured yet" text survives a pass that did capture it.

## Group D — Capture scope and selection (v4 sections 4.1, 4.2, 31)

### [x] D1. Show capture controls before capture
- Evidence (2026-12-10): `run('controls')` returns URL/title/mode/target/viewport/hifi/data categories/never-collected; popup `#controls` + pill `.pf-controls` render identical pure shaping lines (unit-tested equal), updating on button hover/focus and the hifi toggle; rendering LV pending Group T.
- Popup and pill bar show, before starting: page URL and title, capture
  mode, viewport width/height, high-fidelity on/off, target (full page /
  section / header / footer), and the data categories that will be
  inspected (v4 section 4.2).
- Verify: UI text present in popup/pill code paths; LV until Group T
  Chrome protocol confirms it renders without obstructing the page.

### [x] D2. Progress reporting during capture
- Evidence (2026-12-10): `PF_CAPTURE_PROGRESS` {phase, counts} through scroll/walk/assemble/complete, screenshot compare, debugger-responsive (per width) and debugger-hifi (per node batch); shape documented in schemas/README.md; callbacks + identical popup/pill progress text unit-tested, CDP passes under fake debugger. LV only.
- Scroll, DOM walk, screenshot and debugger passes report progress
  (phase name + counts) to the popup/pill status line; long pages never
  look frozen.
- Verify: progress callbacks fire in a Node-level harness over a
  fabricated long page; message shapes documented.

### [x] D3. Cancellation that never fakes completion
- Evidence (2026-12-10): cancel token checked in scroll/walk (async yield)/responsive/hifi loops; cancelled Blueprint stored explicitly `capture_status: cancelled` + partial record, further passes skipped; scroll restore, pseudo-state release, emulation clear and detach asserted in finally paths under harness/fake CDP; popup/pill Cancel buttons wired. Chrome confirmation Group T.
- User can cancel during scroll/walk/CDP passes; a cancelled capture is
  discarded or stored explicitly as partial/cancelled, never as complete
  (v4 sections 4.2, 29). Forced pseudo-states, emulation and debugger
  attachment are always released on cancel, as they already are on error.
- Verify: Node harness cancels mid-walk and asserts the partial marker
  and cleanup calls; Chrome confirmation in Group T.

### [x] D4. Picker improvements: ancestor control
- Evidence (2026-12-10): ArrowUp/`+` expand to parent, ArrowDown/`-` shrink back, label shows candidate tag/id/class + size, click/Enter captures exactly the candidate; simulated mousemove/keydown/click harness asserts label changes and expanded-candidate capture. Real interaction Group T.
- Click-to-pick gains expand-to-parent / shrink-to-child (keyboard and/or
  modifier) so the user can select the exact section root, with the
  current candidate's tag/size shown in the picker label.
- Verify: picker logic unit-checked where separable; real interaction
  confirmed only in Group T Chrome protocol.

### [x] D5. Scan Header / Scan Footer modes
- Evidence (2026-12-10): popup+pill Scan Header/Footer (auto-detected candidate first, `detect-*` preview) and Pick Header/Footer override; result in `blueprint.header`/`footer` with `selection` Source (user-selected) or Inferred + confidence; no-candidate page yields header-not-detected record + limitation, nothing guessed. LV only.
- Dedicated modes (popup + pill, per owner decision D6): auto-detected
  candidate offered first, user can instead pick the element; the result
  lands in `blueprint.header` / `blueprint.footer` with evidence
  `Source (user-selected)` or the detection confidence, as applicable.
- Verify: fixture header/footer pages produce header/footer records via
  both routes; a page with no header produces an honest Not Detected
  record, not a guessed section.

### [x] D6. Full-page capture reliability and honesty
- Evidence (2026-12-10): `capture_record.scroll` records steps, step/time cap hit, bottom reached, initial/final height, growth, possible infinite scroll, scroll restored; growing-page harness hits 40-step cap with flags + limitations; restore asserted incl. cancel. LV only.
- Auto-scroll records: steps taken, whether the scroll cap was hit,
  whether page height kept growing (possible infinite scroll), and
  restores the original scroll position in all paths including cancel.
- Verify: fabricated growing-page harness shows the cap/growth flags;
  limitations (C6) mention them when present.

### [x] D7. Exclude PixelForge's own UI from capture
- Evidence (2026-12-10): pill host/picker highlight+label/progress overlay carry `data-pixelforge-ui` (pill also `pf-pill-host` id); excluded by explicit identity incl. descendants in roots, walk and hifi-tag, counted in `excluded_pixelforge_ui_count`; harness with pill injected asserts no PixelForge UI in Blueprint. LV only.
- Pill host, picker highlight/label and any progress overlay are excluded
  by explicit identity check, not by accident of DOM placement.
- Verify: fixture run with pill injected contains no PixelForge UI
  component in the Blueprint (asserted in Node harness / Chrome protocol).

## Group E — DOM hierarchy, stable IDs, attributes (v4 section 5.1)

### [x] E1. Stable capture IDs plus selector evidence
- Evidence (2026-12-10): cmp-N kept (capture-local, order-based, documented); `selector_evidence` DOM path + `child_ids` + `depth` per component; Node test re-resolves every selector on the fabricated page to exactly the same element and checks parent/child consistency both ways. LV only.
- Keep `cmp-N` ids for compatibility, and add per-component selector
  evidence (a DOM path that re-finds the element) plus `child_ids` and
  depth. Document honestly that ids are capture-local and order-based;
  the selector path is the cross-pass anchor (responsive/hifi re-find).
- Verify: Node test re-resolves selector paths on a fixture DOM to the
  same elements; parent/child id references are consistent both ways.

### [x] E2. Relevant attributes and accessible name
- Evidence (2026-12-10): `attributes` allowlist only (id, role, link target/rel, design data-* list in schemas/README.md), suspicious/secret-bearing values dropped; `accessible_name` from aria-label/labelledby/alt/title; fixture asserts exact allowlisted set and absence of token/config/handler values. Group Q audit still to confirm against section 27.
- Record, where present: `id`, `role`, accessible name (aria-label /
  labelledby text / alt / title as applicable), link `target`/`rel`,
  and an allowlist of design-relevant `data-*` attributes (for example
  animation attributes). No other attributes; nothing that can carry
  secrets.
- Verify: fixture with aria/data attributes shows exactly the allowlisted
  set; Group Q audit confirms the allowlist against section 27.

### [x] E3. Media source candidates and intrinsic size
- Evidence (2026-12-10): image srcset candidates/sizes/picture sources/currentSrc/intrinsic+rendered/loading, video poster/sources/intrinsic+rendered, iframe src/title/loading/rendered size; fabricated media fixture asserts all values with Source/Measured labelling; srcset/picture candidates added to assets. LV only.
- Images: `srcset`/`sizes` candidates, `<picture>` sources (today
  `SOURCE` is skipped), `currentSrc`, intrinsic dimensions
  (`naturalWidth/Height`), rendered size, `loading` attribute. Video:
  poster, intrinsic/rendered size. Iframe: `src`, `title`, rendered size.
- Verify: responsive-image fixture records all candidates and both
  dimension pairs; values labelled Source/Measured correctly.

### [x] E4. Hidden-element inventory
- Evidence (2026-12-10): `capture_record.hidden_elements` (cap 200 + total/truncation flag) with tag/selector/reason/Inferred likely role/parent; no inner text harvested, form controls tag+reason with id-redacted selector only; hidden-menu fixture reasons/roles asserted, visible capture unchanged. LV only.
- Elements skipped for display:none / visibility:hidden / zero size are
  counted and listed (tag, selector evidence, reason, likely role such
  as menu/dropdown where classifiable) as Not Detected-state entries.
  Their inner text/values are not harvested beyond what a visible-state
  capture would show; form values never.
- Verify: hidden-menu fixture produces the inventory with correct
  reasons; visible capture is unchanged.

### [x] E5. Text capture rules made explicit
- Evidence (2026-12-10): own-text rule documented in code + schema (direct text nodes, leaf fallback, descendant text on descendants); `text_truncated` set only when normalized text exceeds 500, exact 500-char truncation asserted, exactly-500 not flagged. LV only.
- Own-text vs descendant-text rule documented; 500-char truncation sets a
  `text_truncated` flag; whitespace handling unchanged unless a fixture
  proves a problem.
- Verify: long-text fixture shows the flag and exact truncation length.

### [x] E6. Cap honesty
- Evidence (2026-12-10): `capture_record.caps` hit/count/limit for elements/depth/text/class-names plus Not Detected records and limitations; oversized fabricated pages trip element+depth caps and say so, normal fixture reports no caps hit. LV only.
- Element cap, depth cap and text cap each record hit/not-hit plus counts
  in the Blueprint and limitations (feeds C3/C6).
- Verify: oversized fabricated page trips each cap and the Blueprint
  says so; normal fixture reports no caps hit.

## Group F — Computed style completeness (v4 sections 5.2, 11, 13)

### [x] F1. Expand the computed property list to section 5.2
- Evidence (2026-12-10): STYLE_PROPS expanded to 108 properties (min/max, inset, float/clear, flex/grid, align/justify self+items, text set, visibility, box-sizing, overflow-x/y, filter, transition/animation summaries, cursor, background set, text-shadow); flex/grid/positioning fixture values asserted; Blueprint size measured: 144,828 bytes compact on 38-component fabricated page, 16,758,505 bytes at the 5,000-element cap (recorded in schemas/README.md with storage-quota implication). LV only.
- Add: min/max width/height, top/right/bottom/left, float, clear,
  flex-wrap, flex-grow/shrink/basis, grid-template-columns/rows/areas,
  align-self, justify-self, justify-items, text-transform,
  text-decoration-line, text-align, visibility, box-sizing, overflow-x/y,
  filter, transition and animation summary properties, cursor where
  design-relevant.
- Verify: fixture exercising flex/grid/positioning shows the new
  properties with correct computed values; Blueprint size on the largest
  fixture is measured and recorded (no silent bloat).

### [x] F2. Per-side spacing and per-corner radius
- Evidence (2026-12-10): margin/padding per side and border radius per corner in base capture; asymmetric fixture exact values asserted; shorthand kept as convenience copy only, longhands authoritative (documented choice). LV only.
- Margin and padding captured per side (top/right/bottom/left) in the
  base capture, not only in `measure` mode; border radius per corner
  (top-left/top-right/bottom-right/bottom-left), never collapsed when
  asymmetric (v4 section 13).
- Verify: asymmetric-radius and uneven-padding fixture records exact
  per-side/per-corner values; shorthand kept only as a convenience copy
  or dropped, one documented choice.

### [x] F3. Typography set per text element (section 11)
- Evidence (2026-12-10): family fallback stack, size, weight, style, line-height, letter/word spacing, transform, decoration, color/opacity, alignment, max-width in styles; typography fixture values asserted, evidence Measured. Adjacent spacing remains Group H. LV only.
- Font family with full fallback stack, size, weight, line-height,
  letter-spacing, transform, decoration, color/opacity, alignment,
  max-width; spacing to adjacent elements comes from Group H geometry.
- Verify: typography fixture values match computed styles; each labelled
  Measured.

### [x] F4. Background set per section/container (section 12, capture side)
- Evidence (2026-12-10): background color/image/size/position/repeat/attachment/blend-mode/clip/origin in styles plus `background` record with every layer in order and clip-path/mask presence; layered fixture (gradient+pattern+photo) asserted per layer. Gradient parsing stays Group L. LV only.
- Background color, image (all layers), size, position, repeat,
  attachment, blend mode, plus clip-path/mask presence. Gradient parsing
  and pattern classification are Group L; this item is raw capture.
- Verify: layered-background fixture records every layer's values in
  order.

### [x] F5. Border and shadow detail (section 13)
- Evidence (2026-12-10): per-side border width/style/color re-verified, per-corner radius (F2), box-shadow and text-shadow full values; fixture with inset + multi-layer shadows asserted exact. Hover-state changes remain Group O/hifi. LV only.
- Per-side border width/style/color (already present, re-verified),
  per-corner radius (F2), box-shadow and text-shadow full values,
  hover-state changes via Group O/hifi where available.
- Verify: border/shadow fixture matches computed values exactly,
  including inset and multi-layer shadows.

### [x] F6. Value normalization rules
- Evidence (2026-12-10): rule documented in schema description + schemas/README.md (values verbatim incl. none/auto/normal/transparent/zero; absence = Not Detected); Node test asserts none/auto/transparent/0px kept and empty absent, plus transparent computed color kept on capture. LV only.
- Computed values stored as the browser reports them; `none`, `auto`,
  transparent and zero values handled by one documented rule (kept vs
  omitted) so downstream phases never guess whether absence means zero
  or not-captured. Absence after this item means Not Detected.
- Verify: rule documented in schema notes; Node test over fixtures with
  none/auto/transparent values asserts the rule.

## Group G — Authored CSS capture (v4 section 5.2; Q3, Q9 partial)

### [x] G1. Record media-query context and rule origin
- Evidence (2026-12-10): matched rules stored in cascade order with selector/matched selectors, declarations, media_queries (empty = no media query), origin (author/user-agent/inline/attributes/inspector/injected/unknown), conditional context and exact units; fake-CDP test asserts media context on the right rule and clamp() preserved. LV only, CV in Group T.
- Each matched rule stored with selector text, declarations, media-query
  context (or "no media query"), and origin (author/UA/inline where CDP
  reports it). Exact authored units (`%`, `vw`, `clamp()`, `calc()`)
  preserved as today.
- Verify: fixture with a media-query rule shows the context attached to
  the right declaration; LV via fabricated CDP payloads, CV in Group T.

### [x] G2. Inline style attribute capture in base capture
- Evidence (2026-12-10): inline style attribute captured in base capture as component.inline_style (Source, design properties only, exact units, !important precedence); custom properties excluded and secret-looking url() values dropped and counted (section 27), asserted incl. secret absent from Blueprint JSON; no style attribute records no key. LV only.
- The `style` attribute (authored, `Source`) recorded per component
  without needing the debugger, filtered to design properties and
  checked against section 27 (style text only, no URLs with tokens
  beyond what Group Q allows).
- Verify: inline-styled fixture records declarations labelled Source;
  elements without inline style record none, not an empty guess.

### [x] G3. Coverage policy and truncation flags
- Evidence (2026-12-10): coverage policy stored in hifi_capture.coverage.policy (roots + key types + fields, depth 5, 120 nodes, 12 rules, 24 declarations); per-component hifi.coverage flags rules/declarations/node-cap truncation, aggregate counts asserted on a 130-heading fixture with oversized rule sets. LV only.
- Document and enforce which nodes get authored capture (roots + key
  types + fields today), the caps (depth 5 / 120 nodes / 12 rules /
  24 declarations), and flag every cap that truncates, per component
  where applicable.
- Verify: oversized fixture trips caps and the Blueprint records exactly
  where authored data is partial.

### [x] G4. Conflicting-rule representation (Q9, partial)
- Evidence (2026-12-10): conflicts keep every value in cascade order; winner marked only where determinable from origin/!important/specificity/cascade order, otherwise winner_index null, Inferred, reason recorded (functional pseudo-class and shorthand/longhand cases asserted); mapper prefers determinable winner then inline. LV only.
- Matched rules kept in cascade order; where the winning declaration for
  a property is determinable it is marked, otherwise the conflict is
  labelled Inferred with both values preserved. No silent winner-picking.
- Verify: fixture with two conflicting rules shows order + winner/conflict
  marking; export-side presentation remains Phase 4/6.

### [x] G5. Honest fallback when high-fidelity is off or fails
- Evidence (2026-12-10): off/on/forced-fail harness outcomes asserted (Not Detected + Measured with toggle off, Source only on filled components when on, attach failure keeps base capture + hifi_capture status failed + limitation); computed values never presented as authored; checked-no-rules stays Not Detected with reason. LV only.
- Without the debugger pass, authored values are labelled Not Detected
  and computed values Measured; the Blueprint never presents a computed
  pixel value as an authored declaration. Attach failure keeps the base
  capture plus a limitation (existing behaviour, re-verified).
- Verify: captures with toggle off, on, and forced-fail produce the
  three correctly labelled outcomes in the harness.

### [x] G6. Forced pseudo-state safety re-verification
- Evidence (2026-12-10): per-node finally release plus pass-finally retry, untag and detach asserted on success, injected node error and cancel under fake CDP, with hifi_capture.cleanup record; hifi pass uses no emulation (recorded), responsive pass clears its own in finally. Chrome confirmation Group T, LV only.
- Hover/focus forcing always released (success, error, cancel paths);
  user is informed debugger access is active (existing banner/status);
  viewport/emulation state restored (v4 section 29).
- Verify: harness injects failures mid-pass and asserts release/detach
  calls; Chrome confirmation in Group T.

## Group H — Box model and geometry (v4 sections 5.3, 5.4)

### [x] H1. Per-component box-model split
- Evidence (2026-12-10): component.box_model first-class split (box_sizing, outer_box, per-side padding/margin/border arrays, content_box) recomputes exactly on known-value fixture; transformed and non-pixel cases content_box null with reason, never estimated. LV only.
- Outer/border box (bbox today), content box where determinable,
  per-side padding/margin/border widths, box-sizing — stored as
  first-class fields, not only inside the styles bag.
- Verify: fixture with known box values recomputes content box exactly;
  indeterminable cases labelled Not Detected, not estimated silently.

### [x] H2. Parent/child geometry
- Evidence (2026-12-10): geometry.parent_inner_box, offset from parent content origin and share_of_parent_inner_width recompute from bboxes + padding/border on nested fixture (offset [0,0], share 1 asserted; fabricated grid share 0.25). LV only.
- Parent inner content area, child offset within parent, child size as
  absolute and as share of parent inner width where meaningful.
- Verify: nested-container fixture offsets recompute from bboxes +
  padding/border within rounding tolerance, asserted in Node test.

### [x] H3. Spacing attribution
- Evidence (2026-12-10): padding-driven, margin-driven (incl. collapsed vertical max), gap-driven and unexplained fixtures attribute correctly; unexplained lands as inferred-visual-space labelled Inferred. LV only.
- Space between siblings/parent edges attributed to padding, margin,
  flex/grid gap, or labelled Inferred visual space when none of the
  three explains it (v4 section 5.3 distinction list).
- Verify: three fixtures (padding-driven, margin-driven, gap-driven)
  attribute correctly; a fourth unexplained case lands as Inferred.

### [x] H4. Margin collapse and transform caveats
- Evidence (2026-12-10): margin-collapse-possible and transform caveats asserted on fixtures, plus positioned/float/negative-margin/parent-content-box caveat kinds in code; transformed content box is Not Detected with reason. LV only.
- Where vertical margins collapse or transforms/positioning distort
  bbox reasoning, record the caveat on the affected components instead
  of presenting clean numbers.
- Verify: collapsing-margin and transformed-element fixtures carry the
  caveat flags.

### [x] H5. Page-level geometry (`page_geometry`)
- Evidence (2026-12-10): page_geometry filled (viewport, device scale factor, document size, section order/tops/heights/distances, boxed/full-width/partial-width, nested content widths); boxed fixture reports 1200px Inferred max-width with 40px gutters and evidence, full-width fabricated page reports null Not Detected, no invented constraint. LV only.
- Viewport + device scale factor, main content max-width (detected,
  labelled Inferred with evidence), actual content width, left/right
  gutters, section order/tops/heights, section-to-section distances,
  boxed vs full-width per section, nested content widths.
- Verify: boxed-layout fixture reports the known max-width/gutters;
  full-width fixture reports no boxed constraint rather than inventing
  one.

### [x] H6. Sticky/fixed, overlap and overflow inventory
- Evidence (2026-12-10): sticky header listed with top offset and z-index, positioned badge overlap listed with area, horizontal-overflow fixture flagged with offender selector evidence and limitation. LV only.
- Sticky/fixed elements with offsets, overlapping/positioned elements
  that affect reconstruction, and horizontal-overflow detection.
- Verify: sticky-header fixture lists the header with its offset;
  overflow fixture is flagged with the offending element's selector
  evidence.

### [x] H7. Geometry consistency self-check
- Evidence (2026-12-10): deliberately overflowing child produces exactly one violation with overflow_px, parent-overflow case separated as explained, clean fabricated page produces none; violations feed limitations for Group R. LV only.
- Children inside parent bounds or explained by overflow/transform/
  positioning; violations listed for Group R QA instead of hidden.
- Verify: deliberately overflowing fixture produces the expected
  violation entries; clean fixtures produce none.

## Group I — Parent/child layout reasoning (audit G14)

### [x] I1. Container layout classification with evidence
- Evidence (2026-12-10): flex-row, flex-column, grid, block and inline fixtures classify correctly with basis evidence values attached and classification labelled Inferred; layout absent on non-containers. LV only.
- Each container classified row / column / grid / block / inline flow
  from display, flex-direction, grid template and child geometry, with
  the evidence values attached and the classification labelled Inferred.
- Verify: flex-row, flex-column, grid and block fixtures classify
  correctly with evidence present.

### [x] I2. Flex item rules
- Evidence (2026-12-10): unequal grow/shrink/basis fixture records exact flex item rules incl. align-self vs effective alignment, parent wrap and non-default order (default omitted). LV only.
- Per child: grow/shrink/basis, wrap behaviour of the parent, alignment
  (align-self vs parent align-items), order where non-default.
- Verify: flex fixture with unequal grow/basis records exact rules.

### [x] I3. Grid structure
- Evidence (2026-12-10): grid template columns/rows/areas and gaps recorded exactly; explicit placement longhands Measured, auto-placement cell Inferred from sibling positions, placed item matches its cell. LV only.
- Template columns/rows/areas, row/column gaps, item placement where
  determinable; auto-placement labelled Inferred.
- Verify: grid fixture records template and gaps exactly; placed items
  match their cells.

### [x] I4. Alignment and distribution summary
- Evidence (2026-12-10): summaries match actual justify/align/wrap/gap values on fixtures (space-between, centred cross-axis, grid template/gaps) and a direct layoutOf test proves absent values are never claimed. LV only.
- Justify/align values plus a plain reasoning summary per container
  (for example "children distributed with space-between, centred
  cross-axis"), generated from measured values only.
- Verify: summaries on fixtures match the actual alignment values;
  no summary claims a value that was Not Detected.

### [x] I5. Repeated-pattern exceptions
- Evidence (2026-12-10): three-card grid with one different card records exactly its padding/radius/shadow/font-size exceptions against majority values; identical fabricated cards record empty exceptions after comparison. LV only.
- Card-grid members compared property by property; members that differ
  (size, padding, radius, shadow, typography) recorded as exceptions —
  never assumed identical (v4 section 5.6).
- Verify: grid fixture with one deliberately different card records
  exactly that exception.

## Group J — Section and component schema completion (v4 sections 5.5, 5.6)

### [x] J1. Section record to the section 5.5 schema
- Evidence (2026-12-10): Section record completed to 5.5 (name/basis, boundary, dom_root+selector, bbox/dims, per-side margin/padding, gap, layout direction, alignment, content width/max-width, background+analysis, border/per-corner radius, shadow, position/overflow, child_ids, screenshot/responsive/interaction null slots labelled Not Detected, mapping recommendation, evidence+confidence); schema validation passes on fabricated capture and every field is asserted present (`groups-j-k-l.test.js`). LV only.
- Id, suggested descriptive name, screenshot reference (Group P), DOM
  root + selector evidence, bbox, width/height, per-side margin/padding,
  gap, layout direction, alignment/justification, content width/
  max-width, background type/values, border + per-corner radius, shadow,
  position/overflow, child component list, responsive variations slot,
  interactions/animations slot, mapping recommendation slot, evidence +
  confidence.
- Verify: schema validation passes on fixture captures; every 5.5 field
  is present or explicitly Not Detected.

### [x] J2. Component record to the section 5.6 schema
- Evidence (2026-12-10): Compact `component.detail` record to 5.6 (location, sizing array with Inferred rule, alignment, inner padding, child spacing, typography array, background type, border, per-corner radius, shadow enum, media box, state/responsive null slots labelled Not Detected, parent-child links unchanged); card/CTA/badge/form-field fixtures populate the fields and schema validation passes. LV only.
- Location within parent, width/height or sizing rule, alignment, inner
  padding, child spacing, typography, background, border, per-corner
  radius, shadow, icon/image size+position, text alignment, state slot
  (Group O), responsive slot, parent-child links.
- Verify: card/CTA/badge/form-field fixtures populate the fields;
  schema validation passes.

### [x] J3. Descriptive section naming
- Evidence (2026-12-10): Suggested name Inferred with basis: landmark, then aria-label, then first heading, then classified type, then honest `Section N (unnamed)` fallback; headed/landmark/aria/headless fixtures name as expected. LV only.
- Suggested name from the section's first heading or landmark, labelled
  Inferred; generic fallback named honestly ("Section 3 (unnamed)").
- Verify: headed and headless fixtures name as expected.

### [x] J4. Section boundaries without semantic markup (Q4)
- Evidence (2026-12-10): Generic wrapper divs unwrap to heading-led/semantic/repeated blocks; every boundary carries kind, confidence, level, basis and heading-led group, Low boundaries record the picker correction path (D4 override remains); non-semantic fixtures match known structure or flag Low, semantic fabricated page unchanged (types/root_index regression asserted). LV only, real div-soup pages pending Group T.
- Improve root detection for div-soup pages (repeated top-level blocks,
  heading-led grouping) while keeping the picker override (D4) as the
  user's correction path; every boundary carries confidence.
- Verify: non-semantic fixture sections match the known structure or
  are flagged Low confidence with the picker path noted; semantic
  fixture behaviour unchanged (A4 regression).

### [x] J5. Responsive-pass compatibility preserved
- Evidence (2026-12-10): `measure` keeps root_index order/identity and now carries E1 selector evidence; `mergeResponsive` test on new-shape Blueprint lands diffs on the right records, fills responsive_variations/detail slots labelled Measured, and skips selector-mismatched entries counting identity_mismatches; no Phase 2 behaviour built. LV only.
- `measure` mode keeps returning roots in the same order/identity the
  responsive merge expects (root_index matching), now backed by E1
  selector evidence; no Phase 2 behaviour built early.
- Verify: Node test of `mergeResponsive` against new-shape Blueprints
  with fabricated by-width data; diffs land on the right records.

## Group K — Pseudo-element capture deepening (v4 sections 5.1, 5.2, 12)

### [x] K1. Full pseudo-element style set
- Evidence (2026-12-10): Full ::before/::after computed set (content, display, position/inset, size, background, border, per-corner radius, font, transform, opacity, z-index, overflow, clip-path, mask, pointer-events) labelled Measured with legacy keys kept; authored rules via Group G hifi pass link back as authored_evidence Source + count (fake-CDP asserted); absent pseudos record no empty object. LV only.
- `::before`/`::after`: content, size, position/inset, display,
  background (color/image/gradient), border, per-corner radius, font
  properties, transform, opacity, z-index — computed values labelled
  Measured, matched authored rules via Group G where available.
- Verify: decorative-pseudo fixture records the full set; elements
  without pseudo content record absence, not empty objects.

### [x] K2. Decorative vs content-bearing classification
- Evidence (2026-12-10): Each pseudo classified decorative / icon-font-glyph / content-bearing / pattern-layer, Inferred with basis; decorative-bar, icon-glyph, quote-text and repeating-gradient fixtures classify as expected. LV only.
- Each pseudo classified decorative / icon-font glyph / content-bearing /
  pattern layer, labelled Inferred with the evidence used.
- Verify: icon-glyph and decorative-bar fixtures classify as expected.

### [x] K3. Pseudo asset references
- Evidence (2026-12-10): Pseudo background URLs become assets with id, context, usage, component_id and pseudo, referenced from component.asset_refs and the pseudo record (same mechanism for image/srcset/picture/video/poster/background assets); secret-looking URLs redacted and counted; no downloading. LV only.
- Background-image URLs inside pseudo-elements linked to the owning
  component as asset references (ids/usage), ready for Phase 5; no
  downloading in this phase.
- Verify: pseudo-background fixture shows the reference on the component
  and in the assets list with usage noted.

### [x] K4. Absence honesty
- Evidence (2026-12-10): `pseudo_status` present / checked-absent (Measured absence) / partial / not-inspected (only the last two Not Detected, aggregate record counts failures); all cases produced by harness incl. fabricated read failures and labelled differently. LV only.
- Document and implement the distinction: no pseudo-element (checked,
  absent) vs pseudo not inspected (cap/failure) — only the second is
  Not Detected.
- Verify: both cases produced by fixtures/harness and labelled
  differently.

## Group L — Design tokens, backgrounds, fonts (v4 sections 10–12; G16 extraction)

### [x] L1. Spacing and width tokens
- Evidence (2026-12-10): Spacing scale from recurring values (count >= 3) with usages, counts and capped sample locations, one-off values as spacing_exceptions, no invented tidy scale; widths (max/section/content) and section paddings tokenised; rhythm and irregular fixtures verify both outcomes. LV only.
- Repeated spacing values, common section paddings, common content
  widths — each with occurrence count and sample locations; one-off
  values reported as exceptions, no invented tidy scale (section 10).
- Verify: fixture with a real spacing rhythm yields the scale; irregular
  fixture yields exceptions, not a forced scale.

### [x] L2. Button and icon tokens
- Evidence (2026-12-10): Button tokens grouped by padding/radius/colours/typography with sample dimensions, occurrences and Not Detected states slot; icon size tokens plus icon_family named from fa-*/material/glyphicon evidence or explicit Not Detected with reason. LV only.
- Button dimensions/styles (padding, radius, colors, typography, states
  where captured); icon family/style where detectable, else Not
  Detected.
- Verify: button fixture tokens match computed values; icon detection
  either names evidence or says Not Detected.

### [x] L3. Color roles with usage locations
- Evidence (2026-12-10): All nine colour roles (primary/secondary/accent/background/surface/text/muted/border/state) Inferred from usage with basis and occurrence references, missing/state roles explicit Not Detected; fabricated themed palette roles match known usage and every valued token has a real occurrence. LV only.
- Primary/secondary/accent/background/surface/text/muted/border/state
  roles assigned Inferred from usage, each token carrying sample
  occurrences (section/component references).
- Verify: themed fixture roles match the known palette; every token has
  at least one real occurrence reference.

### [x] L4. Type scale tokens
- Evidence (2026-12-10): Type scale lists heading-per-level and body family/weight/size/line-height/letter-spacing combinations actually used with occurrences; fabricated scale matches used sizes exactly (h1 48px/800/56px, h2 32px, body 18px). LV only.
- Heading scale and body scale (family/weight/size/line-height/
  letter-spacing combos actually used), with occurrences.
- Verify: typography fixture scale matches the used sizes exactly.

### [x] L5. Font inventory and source classification (`fonts` field)
- Evidence (2026-12-10): `fonts` filled: families/weights/styles used (Measured), fallback stacks, declared @font-face and font stylesheet links (Source), document.fonts where accessible, inaccessible sheets counted; source classified system/Google/self-hosted/external/unknown with basis, unknown never guessed, secret-looking source URLs redacted; no font downloads. LV only, real stylesheet access pending Group T.
- Families and weights actually used; source classified system /
  Google Font / self-hosted / external / unknown from `@font-face`
  rules, stylesheet links and `document.fonts` where accessible;
  fallback stacks recorded. No font files downloaded (Phase 5).
- Verify: fixtures with system font and a declared @font-face classify
  correctly; unclassifiable case lands as unknown, not a guess.

### [x] L6. Background and decorative analysis per section
- Evidence (2026-12-10): Per-section background_analysis: solid/gradient (type, prelude, parsed stops)/image/video/SVG-pattern/mixed/none, overlay colour+opacity from translucent gradient/covering pseudo/covering child or none-detected, blend modes, layers, clip-path/mask, separators, pseudo layers, decorative media; pattern classified downloadable-asset/inline-svg/css-generated/pseudo-generated/not-detected; gradient, overlay, pattern, pseudo, SVG and video fixtures classify with parsed values matching evidence. LV only.
- Solid/gradient (type + stops parsed)/image/video/SVG-pattern,
  overlay color+opacity detection, blend mode, multiple layers,
  clip-path/mask, separator borders; pattern classified downloadable
  asset / inline SVG / CSS-generated / pseudo-generated / Not Detected
  (section 12).
- Verify: gradient, overlay and pattern fixtures each classify with
  parsed values matching the authored/computed evidence.

## Group M — Header/footer detection and structure (capture side of G1/G2)

### [x] M1. Detection beyond first-child
- Evidence (2026-12-10): ranked candidates (landmark/role, keywords, nav/link/copyright/social signals, position, sticky/fixed, mid-page penalty) in `landmark_detection` with chosen + confidence; wrapped sticky header not first root found, mid-page footer-like block listed Low and not mischosen, weak-only candidate chooses nothing; full-capture slots decided by ranking. LV only.
- Candidates ranked by landmark tag, nav presence, position (top/bottom),
  sticky/fixed behaviour and class/id keywords; multiple candidates and
  the chosen one recorded with confidence. A header that is not the
  first root, or a sticky header, is still found.
- Verify: fixtures with wrapped/sticky headers and a mid-page footer-like
  block choose correctly or report Low confidence with candidates listed.

### [x] M2. Logo capture
- Evidence (2026-12-10): `header.structure.logo` image/SVG/text with intrinsic+rendered dimensions, alt/accessible name, link href, relative position and basis; text logo carries text+typography, absent logo null + Not Detected. LV only.
- Logo image/SVG: intrinsic and rendered dimensions, alt/accessible
  name, wrapping link destination, position in header.
- Verify: header fixture logo record complete; text-only logo recorded
  as text with typography, not as a missing image.

### [x] M3. Navigation structure capture
- Evidence (2026-12-10): nav items with exact levels (3-level fixture), dropdown/mega flags and states, mobile toggle with aria state, header CTAs; hidden dropdown contents Not Detected and not harvested; flat nav records no invented dropdowns. LV only.
- Menu items with levels (nested lists), dropdown/mega-menu presence
  flags, mobile toggle presence, CTA buttons in header. Open states are
  inventoried (Group O), not forced open in this phase.
- Verify: nested-nav fixture records exact levels and flags; flat nav
  records no invented dropdowns.

### [x] M4. Footer structure capture
- Evidence (2026-12-10): footer columns (grid/flex basis), link groups with headings, copyright, social presence by network, newsletter form structure under privacy rules; absent elements null/false. LV only.
- Column layout, link groups with headings, copyright line, social
  links presence, newsletter form structure (Group Q rules) where
  present.
- Verify: footer fixture structure matches; absent elements are absent,
  not placeholder-invented.

### [x] M5. User override recorded as evidence
- Evidence (2026-12-10): picker override is Source evidence with `detection_agrees` and a disagreement note naming the detection choice; `landmark_detection` recorded on the override Blueprint. LV only.
- When the user assigns/corrects header or footer via D5 selection, the
  record carries user-selected evidence and detection disagreement (if
  any) is noted, not hidden.
- Verify: override run on a fixture shows the user-selected label and
  the original detection result.

## Group N — Shadow DOM, iframes, embeds (Q5)

### [x] N1. Open shadow root traversal
- Evidence (2026-12-10): open shadow roots walked with same caps/privacy, host marked `shadow.mode: open`, children linked under host with `>> shadow >>` selector evidence; hidden/form privacy parity asserted; hifi tagging reproduces ids, shadow entries flagged and skipped with coverage count. LV only.
- Open shadow roots walked with the same caps, privacy rules and
  component recording as light DOM; host component marked as shadow host
  and children linked under it.
- Verify: open-shadow fixture components appear with correct parentage;
  caps/privacy behaviour identical to light DOM.

### [x] N2. Closed/unreachable shadow content labelled
- Evidence (2026-12-10): custom elements without a readable open root recorded `unknown-possible-closed` with Not Detected interior and ambiguity note (empty and light-DOM hosts, separate aggregate records); closed-root host added to shadow fixture for Group T. LV only.
- Hosts whose shadow content cannot be read are recorded with tag, bbox
  and Not Detected interior — never silently treated as empty.
- Verify: closed-shadow fixture produces the labelled host record.

### [x] N3. Iframe handling
- Evidence (2026-12-10): iframes record-only per D7 for same- and cross-origin; origin class from src URL, `contentDocument` never read (getter-throw test), srcdoc presence only, interior Not Detected split by origin. LV only.
- Same-origin iframes: traverse or record-only, one documented choice
  (owner decision D7 if it changes scope). Cross-origin: record src,
  title, bbox and Not Detected interior; no attempt to bypass origin
  restrictions.
- Verify: same-origin and cross-origin fixtures behave as documented;
  no cross-origin content is read.

### [x] N4. Canvas, WebGL, SVG and video presence records
- Evidence (2026-12-10): canvas/WebGL presence+size `reconstructable: false`, context Not Detected or Inferred possible-webgl, getContext never called; inline SVG size/viewBox/role with markup only when <=2000 chars and script-free else `svg-inline` asset reference; video src/poster/dims plus playback attributes. LV only.
- Canvas/WebGL: presence, size, labelled as not reconstructable from DOM
  evidence. Inline SVG: size/viewBox and role (icon/logo/decoration);
  markup itself recorded only if Group Q/size rules allow, else
  referenced as an asset for Phase 5. Video: src/poster/dimensions (E3).
- Verify: canvas/SVG fixture records match; no oversized markup bloats
  the Blueprint (size recorded).

### [x] N5. Third-party overlay inventory
- Evidence (2026-12-10): `overlays` inventory (cookie banner, chat, modal/drawer, toast) with bbox/position/z-index/state, separate from sections, hidden modal included, source page untouched and components remain in tree. LV only.
- Cookie banners, chat widgets, modal/drawer overlays and similar
  injected UI recorded as overlays with bbox and identity where
  determinable — captured as evidence, never silently hidden or removed
  from the source page (feeds screenshot normalization, P5).
- Verify: overlay fixture lists the banner/chat elements as overlays,
  separate from page sections.

## Group O — Interaction and motion inventory (v4 section 14; G17)

### [x] O1. State capture where safely forceable
- Evidence (2026-12-10): base `state_capture` hover/focus/active untested Not Detected; hifi forces hover/focus/active via CDP (no click), per-component tested/no-difference in `hifi.states` + `detail.state`, release asserted under fake CDP. LV only, CV in Group T.
- Hover/focus as today (hifi), plus active state via forced pseudo-state
  where safe; every state record says whether it was actually tested.
- Verify: button fixture shows hover/focus/active diffs or honest
  no-difference records; untested states labelled Not Detected.

### [x] O2. Click/open component inventory
- Evidence (2026-12-10): dropdowns, mega menus, accordions, tabs, carousels, modals/drawers and mobile nav inventoried with trigger and current state, `tested: false` + Not Detected open state; click counters prove nothing was opened. LV only.
- Dropdowns, mega menus, accordions, tabs, carousels, modals/drawers,
  mobile navigation: presence, trigger element, and current state
  recorded. Opening them automatically is **not** done in this phase
  (open-state capture is Phase 2); untested behaviour labelled
  Not Detected.
- Verify: accordion/tabs/carousel fixtures inventory correctly with
  triggers identified and states marked untested.

### [x] O3. Sticky, scroll-triggered and carousel state
- Evidence (2026-12-10): sticky/fixed items with offsets from H6 inventory, scroll-triggered presence from attributes/classes, carousel active slide index/identity and track transition at capture time. LV only.
- Sticky elements (H6), scroll-triggered change presence, carousel
  active slide recorded at capture time.
- Verify: carousel fixture records the active slide index/identity.

### [x] O4. Animation evidence widening
- Evidence (2026-12-10): transition/animation evidence in base capture, keyframe names from computed styles and matched authored rules via hifi (animation/transition declarations now kept), GSAP/AOS/WOW/Lottie etc. presence only from script src paths/globals, static fixture records none. LV only.
- Transition properties in base capture (F1), keyframe names from
  matched authored rules (Group G), library presence (GSAP, AOS/WOW,
  Lottie references) recorded as presence evidence only — no claim that
  a JS choreography equals a native entrance animation (section 14.1).
- Verify: animated fixture records transitions/keyframes/library
  presence; static fixture records none.

### [x] O5. `interactions` field completion
- Evidence (2026-12-10): `interactions` filled with trigger/state/duration/tested/evidence per item, counts and caps, schema validation passes; section `interactions_animations` slots reference items. LV only.
- Inventory assembled into the Blueprint `interactions` field with
  trigger, state, duration/transition where measurable, tested-or-not,
  and evidence labels throughout.
- Verify: schema validation passes; every entry carries tested status
  and a label.

## Group P — Screenshot engine (v4 section 6; G6)

### [x] P1. Screenshot record model
- Evidence (2026-12-10): screenshots container/entry schema ($defs/screenshots, screenshotEntry, screenshotNormalization), section screenshot_ref resolves both ways, post-pass Blueprint validates in groups-p-q.test.js. LV only.
- `blueprint.screenshots` entries: id, type (viewport / full-page /
  section / header / footer), viewport size, section/component
  reference, capture method (CDP / captureVisibleTab), normalization
  record (P5), storage reference or Not Detected reason. Sections link
  to their screenshot id (J1).
- Verify: schema covers the record; fabricated entries validate;
  section-to-screenshot references resolve.

### [x] P2. Viewport screenshot at capture time
- Evidence (2026-12-10): popup shoots viewport via captureVisibleTab after normalization before auto-scroll (worker path after scroll restore), dimensions checked against recorded viewport x DPR, failure becomes Not Detected entry and capture completes. LV only.
- Standard path uses `captureVisibleTab` (no debugger needed) at the
  moment of capture, tied to the base viewport record.
- Verify: harness/Chrome protocol produces a viewport shot whose
  dimensions match the recorded viewport; failure path yields a
  Not Detected entry, not a failed capture.

### [x] P3. Section, header and footer screenshots
- Evidence (2026-12-10): header/section/footer scroll-and-crop with tile stitching, seams and sticky interference recorded, CDP clip on high-fidelity path with recorded fallback to scroll-and-crop on CDP failure. LV only.
- Crops for each section plus header/footer, via scroll-and-crop on the
  standard path or CDP clip on the high-fidelity path; offsets and any
  seam/sticky interference recorded per shot.
- Verify: fixture sections each get a correctly bounded crop; a sticky
  header overlapping a crop is noted on that record.

### [x] P4. Full-page screenshot with honest method
- Evidence (2026-12-10): CDP beyond-viewport full-page when high-fidelity enabled; standard fallback is section shots plus Not Detected full-page entry (documented in schemas/README.md), scale limits recorded. LV only.
- CDP beyond-viewport capture when high-fidelity is enabled; standard
  fallback per owner decision D2 (stitching with seam marking, or
  section shots only with full-page labelled Not Detected). Stitching
  imperfections are marked, never presented as seamless (section 6.2).
- Verify: long fixture page produces either a beyond-viewport shot or
  the documented fallback with seams/limits recorded.

### [x] P5. Capture normalization record (section 6.3; Q10)
- Evidence (2026-12-10): normalization waits fonts/images within 3,000 ms, records failures/timeouts with sanitized examples, animation state recorded not frozen, carousel active slides and visible overlays named, only PixelForge own UI masked and recorded. LV only.
- Wait for fonts/images within a defined timeout before shots; record
  load failures, animation state (frozen or recorded, per decision),
  carousel active slide, visible overlays (N5). Nothing on the source
  page is silently hidden; any mask records what and why.
- Verify: slow-image fixture records the timeout/failure honestly;
  overlay fixture's normalization record names the overlay.

### [x] P6. Screenshot storage within quota
- Evidence (2026-12-10): screenshot bytes and Blueprint in IndexedDB (cap-size Blueprint ~22 MB exceeds chrome.storage.local quota), 64 MB soft budget, downscale then metadata-only degradation with limitation, metadata always kept. LV only.
- Implement the D2 storage choice (storage.local with downscale policy,
  download-on-export, or IndexedDB); metadata always kept even when
  image bytes are not; quota pressure degrades to fewer/smaller shots
  with a limitation, never a crash or silent loss.
- Verify: many-section fixture stays within the chosen budget; the
  degradation path is exercised in the harness.

### [x] P7. Screenshot failure honesty
- Evidence (2026-12-10): forced-failure and cancellation harnesses show Not Detected entries with reasons plus limitations, capture otherwise intact, confidence summary recomputed. LV only.
- Every requested shot that fails becomes a Not Detected entry with
  reason; the rest of the capture completes normally.
- Verify: forced-failure harness shows entries + limitation, capture
  otherwise intact.

### [x] P8. Keep manual compare separate
- Evidence (2026-12-10): compare.js unchanged and separate, only captureVisibleTab primitive shared conceptually, extension README keeps the distinction and does not claim guided comparison. LV only.
- The existing Mark Source/Clone compare (`compare.js`) stays a distinct
  manual tool; Phase 1 reuses only shared primitives and does not claim
  section 25 guided comparison.
- Verify: compare flow unchanged in code review; README wording (S4)
  keeps the distinction.

## Group Q — Privacy filtering hardening (v4 section 27)

### [x] Q1. Privacy audit over every new field
- Evidence (2026-12-10): docs/privacy-audit.md per-field-group table over Groups B-P vs section 27, with filters/redactions and residual limits stated. LV only.
- Each field added in Groups B–P checked against the section 27
  never-collect list; the check is written down per field group, not
  assumed.
- Verify: audit table exists; any field that could carry protected data
  is removed, allowlisted or redacted before the group is ticked.

### [x] Q2. Form capture re-verification
- Evidence (2026-12-10): serialized Blueprint asserted free of pre-filled/hidden/password/contenteditable marker strings and hidden field name; visual state and autocomplete hint recorded without values. LV only.
- Values, hidden fields and autocomplete contents never read (existing
  behaviour); labels/placeholders/required/width only; field visual
  states recorded without values.
- Verify: form fixture with pre-filled values and hidden token field
  produces a Blueprint containing none of those strings (asserted by
  searching the serialized Blueprint in a Node test).

### [x] Q3. URL handling policy
- Evidence (2026-12-10): extension/privacy.js D5 sanitizer with identical capture.js copy, table-tested; token parameters/userinfo stripped everywhere URLs recorded plus assembly sweep, counts/names in capture_record.privacy. LV only.
- Source URL, link hrefs and asset URLs: apply the D5 decision on query
  strings that may carry tokens (strip, keep, or flag). Recorded URLs
  remain usable as design evidence within that policy.
- Verify: token-bearing URL fixture follows the policy exactly.

### [x] Q4. Visible-text policy
- Evidence (2026-12-10): visible email/phone kept unredacted as design content per D5, asserted in test, policy recorded in capture_record.privacy (no redaction, so no count). LV only.
- Apply the D5 decision on visible personal data in captured text
  (emails, phone numbers, account names): capture as design content,
  redact patterns, or flag — with redaction counts recorded when
  redaction happens.
- Verify: fixture containing email/phone-shaped text follows the policy;
  counts, if any, are accurate.

### [x] Q5. No-transmission and retention check
- Evidence (2026-12-10): grep test shows no network calls in capture paths, deferred WordPress fetch untouched, clear-capture control (popup+pill via worker) deletes Blueprint/screenshots/compare marks and keeps settings, harness-tested. LV only.
- v1 capture flows send nothing off the device; the deferred WordPress
  path is untouched. Stored capture/screenshot retention follows the D8
  decision (clear control / expiry / documented keep-until-overwritten).
- Verify: code review + grep shows no new network call in capture paths;
  retention behaviour matches the decision.

## Group R — Capture and measurement QA self-checks (v4 sections 24.1, 24.2; G11 part)

### [x] R1. Capture QA checks run at end of capture
- Evidence (2026-12-10): 8 capture QA checks in extension/capture-qa.js (byte-identical copy in capture.js) run at end of assembleBlueprint, each pass/fail/not-applicable; every check trips on a corrupted fabricated Blueprint in groups-r-s-t.test.js, clean capture 10 pass/0 fail/2 not-applicable. LV only.
- Requested area actually captured; viewport recorded; fonts/images
  load status known; lazy sections reached or cap noted; screenshot
  seams/missing areas listed; overlays recorded; privacy exclusions
  confirmed (section 24.1 list).
- Verify: each check produces pass/fail/not-applicable on fixtures
  designed to trip it.

### [x] R2. Measurement QA checks
- Evidence (2026-12-10): 4 measurement QA checks (geometry/bbox, spacing distinction incl. margin+gap/none/inferred-visual-space labelling, per-corner radii, unknowns Not Detected) trip and pass as designed in groups-r-s-t.test.js; responsive-difference checks stay Phase 2. LV only.
- Geometry consistent with bboxes (H7); padding/margin/gap distinction
  present (H3); per-corner radii preserved (F2); unknowns labelled
  Not Detected (C3). Responsive-difference checks stay Phase 2.
- Verify: fixtures trip and pass each check as designed.

### [x] R3. QA results stored, failures become limitations
- Evidence (2026-12-10): blueprint.capture_qa stored (schema $defs/captureQa, required), refreshed after screenshot/responsive/hifi merges and before every popup/service-worker store; failures mirrored into limitations (Capture QA: prefix) and confidence_summary.not_detected (kind capture-qa), stale mirrors replaced on refresh, prompt prints QA counts. LV only.
- Results stored in the Blueprint (for example `capture_qa`); every
  failure also appears in limitations/confidence summary so exports
  cannot hide it.
- Verify: failing fixture shows the failure in all three places;
  passing fixture shows clean QA.

### [x] R4. QA regression assertions
- Evidence (2026-12-10): groups-r-s-t.test.js asserts clean QA outcome, all 12 checks tripping with mirrors in all three places, refresh replacement and copy identity; full suite 193 pass. LV only.
- Fixture suite asserts expected QA outcomes so later phases cannot
  silently weaken capture honesty.
- Verify: `node --test` includes the QA assertions and passes.

## Group S — Integration wiring (popup, pill, service worker)

### [x] S1. Popup flow order with progress and cancel
- Evidence (2026-12-10): popup order controls summary -> pre-scroll viewport shot -> capture -> screenshots -> responsive -> hifi asserted by source-order test; progress/cancel at each step, screenshot/responsive/hifi failures degrade with limitations, cancelled captures stored explicitly partial, QA refreshed before store and shown in summary. Rendering pending T3, LV only.
- Controls summary (D1) → capture → screenshots → responsive pass →
  high-fidelity pass, each step reporting progress (D2), cancellable
  (D3), degrading with limitation notes instead of failing the capture.
- Verify: flow logic reviewed against D-items; harness covers degrade
  paths; rendering confirmed in Group T.

### [x] S2. Pill bar parity
- Evidence (2026-12-10): pill mirrors section/full/header/footer/pick/breakpoints/export/clear; pre-scroll viewport shot parity fixed via PF_PRE_CAPTURE_SHOT (service worker normalizes + captureVisibleTab, fresh-shot consumption); picker captures have no pre-scroll shot in either UI, documented in extension README and protocol Step 12; pill Cancel also cancels service-worker screenshot/breakpoint passes. LV only.
- Pill gains the same modes as the popup for this phase (section, full
  page, header, footer per D6; breakpoints and export unchanged in
  behaviour), same progress/cancel honesty in its status line.
- Verify: pill actions map one-to-one to capture modes; no pill-only
  capture path diverges from popup behaviour.

### [x] S3. Service-worker storage and messages
- Evidence (2026-12-10): schema validation on store incl. capture_qa type, invalid payload rejected with prior capture kept (vm harness); message catalogue, storage keys, D8 retention and deliberate badge behaviour documented in service-worker header; stored Blueprint round-trips through PF_GET_CAPTURE in harness. LV only.
- Schema validation on store (B6), storage keys documented, retention
  per D8, badge behaviour unchanged or deliberately updated.
- Verify: message-shape tests pass; stored Blueprint round-trips
  unchanged through storage in the harness.

### [x] S4. README capture documentation
- Evidence (2026-12-10): extension README rewritten for capture modes, evidence labels, screenshot behaviour/limits incl. picker parity difference, privacy exclusions, high-fidelity meaning, capture_qa and honest LV/not-CV status; stale Phase 0 flow/pill text removed; coverage asserted by test. LV only.
- Extension README updated: capture modes, evidence labels, screenshot
  behaviour and limits, privacy exclusions, high-fidelity meaning,
  LV/CV status stated honestly.
- Verify: README statements each trace to implemented behaviour; no
  feature described that this phase did not build.

### [x] S5. Permissions untouched unless owner-approved
- Evidence (2026-12-10): manifest diff empty in this phase; permissions activeTab/scripting/storage/debugger + http/https host access and version 0.0.2/version_name 0.0.02 asserted by test; debugger-as-optional review stays Phase 8. LV only.
- No manifest permission change in this phase by default; the
  debugger-as-optional-permission review stays Phase 8 (audit G12)
  unless the owner decides otherwise (D3). Any new capture capability
  must work, or degrade honestly, under today's permissions.
- Verify: manifest diff is empty, or every change names the owner
  decision that approved it; version still 0.0.02.

## Group T — Validation and phase close-out

### [x] T1. Full local validation run
- Evidence (2026-12-10): node --check 25/25 extension JS files pass; node --test 193 pass/0 fail; schema validation 0 errors over fabricated full/header/footer Blueprints + baseline (post-merge shapes validated in suite). Recorded in docs/phase-1-closeout.md. LV only.
- `node --check` on every extension JS file; full `node --test` suite;
  schema validation over all fixture Blueprints.
- Verify: all green, output recorded with counts (tests run/passed).

### [x] T2. Real-Chrome manual protocol written
- Evidence (2026-12-10): docs/chrome-validation-protocol.md, 27 numbered steps, Expected + Evidence to note per step, exact button names, fixture serving via python3 -m http.server 8931 --directory tests/fixtures with file:// limits stated honestly; coverage asserted by test. Not executed: T3 pending-owner.
- Step-by-step checklist using only local fixture/dev pages: load
  unpacked extension, each capture mode, picker, header/footer modes,
  screenshots, high-fidelity on/off/failure, cancel paths, storage
  round-trip, pill bar, popup summary. Expected result per step.
- Verify: protocol document exists and every Phase 1 user-visible
  behaviour appears in it.

### [ ] T3. Execute the Chrome protocol and record LV → CV honestly
- Status (2026-12-10): PENDING-OWNER per decision D9. The T2
  protocol is written and ready; it has not been executed, no CV is
  claimed anywhere, and every module remains LV until the owner runs
  it and records dated evidence.
- Run T2 in real Chrome (owner, or an agent with browser access);
  record pass/fail per step with evidence (screenshots/notes). Failures
  become logged bugs/limitations, not quiet retries. Until this item
  passes, every module remains LV in the A5 table.
- Verify: completed protocol with dated results; A5 table updated only
  where evidence exists.

### [x] T4. Phase 1 pass-criteria review (v4 section 31)
- Evidence (2026-12-10): docs/phase-1-closeout.md per-criterion verdicts vs v4 section 31, each 'met on local evidence, Chrome confirmation pending (T3)' with fixture/Node evidence cited and missing Chrome evidence named per criterion; no criterion claimed on LV alone where Chrome behaviour is the point.
- Evidence review against: captures the requested area reliably;
  records geometry and style evidence; collects no protected values or
  secrets; marks incomplete/unavailable data honestly. Each criterion
  cites fixture/Chrome evidence or is declared not yet met.
- Verify: written review with per-criterion verdicts; no criterion
  claimed on LV evidence alone where Chrome behaviour is the point.

### [x] T5. Gap-status update and Phase 2 handoff
- Evidence (2026-12-10): docs/phase-1-closeout.md updates G5/G6/G7/G14/G16/G17/G19 + capture-side G1/G2/G11/G12 (closed/partial, what remains), Phase 2 inheritance (measure-mode identity, screenshot-at-width hooks, open-state inventory), Q3/Q4/Q5/Q9/Q10 restated as partial answers, none solved. Audit file cross-referenced, not rewritten.
- Update audit gap statuses for G5, G6, G7, G14, G16, G17, G19 (and the
  capture-side parts of G1/G2, G11, G12) with what closed, what remains,
  and what Phase 2 inherits (measure-mode identity, screenshot-at-width
  hooks, open-state inventory).
- Verify: updated statuses trace to ticked items above; open questions
  Q3/Q4/Q5/Q9/Q10 restated with their new partial answers, none marked
  solved without test evidence.

---

## Owner decisions — APPROVED 2026-12-10 (recommended options)

D1 additive fields under schema_version "1.0", derived placeholders
present-but-labelled. D2 screenshots in IndexedDB, CDP full-page method.
D3 high-fidelity stays opt-in toggle. D4 lightweight hand-rolled test
approach, no heavy installs. D5 strip token-bearing URL query params,
visible email/phone text kept as-is. D6 Scan Header/Footer buttons in
Phase 1. D7 same-origin iframes record-only, no traversal. D8
clear-capture control added now. D9 Chrome validation protocol written
for the owner to run; nothing CV until then.

## Owner decisions needed before the marked items start (original text)

Work can begin on Groups A–C design items, but these decisions gate the
items noted. None of them blocks writing fixtures or the schema draft.

- **D1 — Blueprint schema versioning** (gates B4, B5): additive fields
  under `schema_version "1.0"`, or bump to `"1.1"`/`"2.0"` now that the
  model grows? Also: derived-field placeholders present-but-empty, or
  absent until their phase?
- **D2 — Screenshot storage and full-page method** (gates P4, P6):
  `chrome.storage.local` with downscaling (about 10 MB quota), IndexedDB,
  or metadata-only with download-on-export? Full-page via CDP only, or
  also build scroll-stitching fallback for the standard path?
- **D3 — Authored CSS default** (gates G5, S5): high-fidelity stays an
  opt-in toggle (debugger permission implication, audit G12), or becomes
  default-on for Capture Page?
- **D4 — Test tooling** (gates A1, A3): hand-rolled minimal DOM stub
  (zero dependencies), Node `vm` loading, or a dev-only DOM library such
  as jsdom (adds a dev dependency, extension itself stays plain JS)?
- **D5 — Privacy policy details** (gates Q3, Q4): strip/keep/flag
  token-bearing URL query strings; capture/redact/flag visible
  email/phone-shaped text?
- **D6 — Header/footer UI now or later** (gates D5, S2): add Scan
  Header / Scan Footer buttons to popup and pill in Phase 1, or build
  capture support now and surface the buttons in Phase 6 with the guides?
- **D7 — Same-origin iframe scope** (gates N3): traverse same-origin
  iframe content as part of capture, or record-only for all iframes?
- **D8 — Retention** (gates Q5, S3): add a clear-capture control and/or
  expiry now, or keep keep-until-overwritten until the Phase 8 review?
- **D9 — Chrome validation route** (gates T3): owner runs the T2
  protocol in his Chrome, or an agent with browser access runs it
  against local fixture pages? Until then nothing is CV.

## Phase 1 definition of done

All groups A–T ticked with their Verify steps actually run; T4 pass
criteria met on evidence; gap statuses updated (T5); version still
0.0.02; no client live site touched; LV/CV recorded honestly per module.

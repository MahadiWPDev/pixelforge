# PixelForge Phase 1 — Close-Out Review (Groups R, S, T)

Date: 10 December 2026. Scope: final Phase 1 groups R (capture and
measurement QA), S (integration wiring) and T (validation and
close-out), against `docs/phase-1-todo.md` and Complete Plan v4
section 31. **T3 (executing the Chrome protocol) is pending-owner**
per decision D9: it is not ticked, and nothing in this document claims
Chrome verification (CV). Every verdict below distinguishes local
evidence (LV: `node --check`, Node tests over fabricated pages and
fake Chrome/CDP/IndexedDB harnesses) from the Chrome confirmation
that is still missing.

## T1. Full local validation run (recorded 2026-12-10)

- `node --check` on every extension JS file: **25 files, all pass**
  (includes the new `extension/capture-qa.js`).
- Full suite `node --test "tests/**/*.test.js"`: **193 tests,
  193 pass, 0 fail** (was 180 before Groups R/S/T; 13 new tests in
  `tests/capture/groups-r-s-t.test.js`).
- Schema validation (`schemas/blueprint.schema.json`, hand-rolled
  validator) over every Blueprint shape available locally: fabricated
  full capture, header capture, footer capture and the regenerated
  baseline snapshot: **4 Blueprints, 0 schema errors**, each carrying
  `capture_qa` at 10 pass / 0 fail / 2 not-applicable. Post-merge
  shapes (screenshot, responsive, high-fidelity) are schema-validated
  inside the Groups P/Q, G/H/I and R/S/T tests.
- Manifest unchanged: version `0.0.2` / `version_name 0.0.02`,
  permissions `activeTab, scripting, storage, debugger`, host
  permissions `http://*/*`, `https://*/*` (asserted by test).
- No client live site was touched; tests ran only on local fixtures
  and fabricated pages. `plugin/` and `knowledge-pack/` untouched.
  No GitHub push.

## T2. Chrome protocol

`docs/chrome-validation-protocol.md`: 27 numbered steps for a
non-expert owner working alone, simple English, exact button names,
an Expected result and Evidence to note per step, and a failure
report template. Fixtures are served with
`python3 -m http.server 8931 --directory tests/fixtures` from the
project root; the document states honestly why `file://` capture
proves nothing (host permissions are http/https, scripting on file
URLs needs a per-extension toggle, the same-origin iframe fixture
needs one localhost origin) and which check (true cross-origin
iframe) is optional and needs a second origin. Coverage: load
unpacked, controls summary, scan, every capture mode, picker ancestor
control and Esc, header/footer scan and pick, no-header honesty,
screenshots (viewport/section/full-page, high-fidelity on/off),
high-fidelity failure with DevTools open, pill bar parity including
Breakpoints/Export/Clear, cancel from popup and pill, clear capture,
storage round-trip and badge, privacy spot checks, overlay/shadow/
iframe/hidden labelling, manual compare separation, final summary.

## T3. Execute the Chrome protocol — pending-owner

Not run. Not ticked in `docs/phase-1-todo.md`. Until the owner runs
T2 and records dated evidence, every module remains LV in
`docs/validation-status.md`, and the T4 verdicts below stay at
"met on local evidence, Chrome confirmation pending (T3)" wherever
Chrome behaviour is the point.

## T4. Phase 1 pass-criteria review (v4 section 31)

### Criterion 1: Captures the requested area reliably

Verdict: **met on local evidence, Chrome confirmation pending (T3).**
Reliability in real Chrome is exactly what T3 measures, so this
criterion is not claimed met outright.

Local evidence: full/section/header/footer modes with ranked
detection, user-pick override and honest no-candidate Not Detected
(Groups D/M); picker ancestor expand/shrink with candidate label
(D4); auto-scroll with step/time caps, growth detection and scroll
restore in all paths including cancel (D6); progress and cancel that
never fakes completion (D2/D3); own-UI exclusion by identity (D7);
Group R `requested-area-captured` and `lazy-sections-reached` QA
checks trip on cancelled, missing-landmark and cap-hit Blueprints
and pass on the clean fabricated capture. Missing Chrome evidence:
real scroll/lazy-load behaviour, real picker interaction, popup
closing on page click, badge timing (protocol Steps 4, 9, 18, 19).

### Criterion 2: Records geometry and style evidence

Verdict: **met on local evidence, Chrome confirmation pending (T3).**

Local evidence: 108-property computed style set with per-side
spacing and per-corner radii (Group F); box-model split,
parent/child geometry, spacing attribution to padding/margin/gap or
labelled inferred visual space, page geometry with sticky/overlap/
overflow/consistency inventories (Group H); layout classification
with basis evidence, flex/grid rules, pattern exceptions (Group I);
5.5 section and 5.6 component records (Group J); pseudo-elements
(Group K); tokens, fonts, background analysis (Group L); authored
CSS with media context, origin, cascade order and conflicts when
high-fidelity runs, inline styles always (Group G); screenshots with
seams, sticky interference and normalization (Group P); Group R
measurement QA (geometry/bbox consistency, spacing distinction,
per-corner radii) passes clean and trips on corrupted fixtures.
Missing Chrome evidence: real layout/cascade values, real CDP
payload shapes, real screenshot pixels and seams (Steps 4, 5, 7).

### Criterion 3: Does not collect protected form values or secrets

Verdict: **met on local evidence, Chrome confirmation pending (T3)**
for the on-page behaviour; the code-level exclusion itself is
directly testable and tested.

Local evidence: per-field-group privacy audit (`docs/privacy-audit.md`,
Group Q1); serialized-Blueprint assertions that pre-filled, hidden,
password and contenteditable marker strings and the hidden field
name never appear (Q2); D5 URL policy stripping token-bearing
parameters and userinfo everywhere URLs are recorded, with counts
(Q3); attribute allowlist with secret-bearing values dropped (E2);
inline-style secret `url()` values dropped and counted (G2);
no-network-call grep over capture paths (Q5); Group R
`privacy-exclusions-confirmed` check re-scans recorded URLs and the
privacy record on every capture and trips on a token-bearing URL.
Missing Chrome evidence: the same checks against a real rendered
form page (Step 21, searching the downloaded Blueprint for the
fixture marker).

### Criterion 4: Marks incomplete/unavailable data honestly

Verdict: **met on local evidence, Chrome confirmation pending (T3).**

Local evidence: evidence labels Source/Measured/Inferred/Not
Detected attached at capture time with confidence levels and a
recomputable summary (Group C); Not Detected records for hidden
elements, caps, shadow/iframe interiors, failed screenshots and
unrun passes (C3, E4, E6, N, P7); limitations generated from what
actually happened and pruned when a pass later runs (C6);
cancelled captures stored explicitly partial (D3); screenshot
fallback and quota degradation recorded, metadata always kept
(P4, P6); Group R QA failures mirrored into limitations and the
confidence summary so exports cannot hide them, and the prompt
generator prints the QA counts. Missing Chrome evidence: whether
real failure modes (debugger attach denied, captureVisibleTab
failure, IndexedDB quota) produce these records in practice
(Steps 8, 18, 20).

No criterion is claimed met on LV alone where Chrome behaviour is
the point; each verdict above names the protocol steps that would
confirm it.

## T5. Gap-status update and Phase 2 handoff

Statuses below update the Phase 0 audit (`docs/phase-0-audit.md`
section 5) for the gaps Phase 1 owned. This close-out is the one
place they are updated; the audit keeps its as-found text and this
section cross-references it. "Closed (LV)" means the Phase 1 scope
is implemented and locally verified; CV still waits on T3 for every
gap that involves Chrome behaviour.

| Gap | Phase 1 scope | Status after Phase 1 | What remains |
| --- | --- | --- | --- |
| G5 evidence labels/confidence | Labels at capture, confidence levels, summary | Closed (LV) for capture; export surfacing is Phase 6 | Per-property labels in export parts (G18, Phase 6); CV via T3 |
| G6 screenshot engine | Viewport/header/section/footer/full-page capture + fallback + normalization | Closed (LV) for capture-time shots | State and responsive-width shots (Phases 2/6); guided comparison (section 25); CV via T3 |
| G7 Blueprint data model | Capture-side fields, schema, derived placeholders labelled | Closed (LV) capture side | Mapping/CSS/export fields land in Phases 3/4/6; pack version recording Phase 3 |
| G14 deep capture completeness | 5.5/5.6 records, layout reasoning, geometry, pseudo, tokens | Closed (LV) for Phase 1 scope | Open-state capture (Phase 2); real-page boundary accuracy (Q4) unmeasured until T3/Phase 7 |
| G16 design-system depth | Token extraction: spacing, widths, buttons, icons, colour roles, type scale, fonts, backgrounds | Closed (LV) extraction side | Dedicated export parts 10/11 (Phase 6) |
| G17 interaction inventory | Inventory plus hover/focus/active tested-or-not records | Partial (LV): inventory closed, open states not captured | Click/open state capture (dropdowns, menus, accordions open) is Phase 2; nothing is clicked by capture |
| G19 schemas/tests layout | `schemas/` + `tests/` with fixtures and Node suite | Closed (LV): 193 tests, schema-validated Blueprints | Chrome evidence records join the layout after T3 |
| G1/G2 header/footer (capture side) | Ranked detection, structure records, Scan/Pick modes, override evidence | Closed (LV) capture side | Separate Header/Footer guide export files (Phase 6); dropdown/mega open-state captures (Phase 2) |
| G11 QA self-checks | Capture + measurement QA (24.1/24.2) stored and mirrored | Partial (LV): capture/measurement families done | Mapping and export QA families (Phases 6/8); responsive-difference checks Phase 2 |
| G12 permissions/retention/validation | Flags 3-4: clear-capture retention, message/schema validation on store | Partial (LV): flags 3-4 closed | Flags 1-2 (install-time debugger, all-sites host permissions) stay Phase 8 permission review; manifest untouched in Phase 1 (S5) |

### Open questions restated (audit section 6), none marked solved

- **Q3 authored CSS association:** partial answer strengthened.
  Matched rules now carry selector, media-query context, origin,
  cascade order and coverage/truncation flags, and association is
  by CDP node identity for roots and key components (cap depth 5 /
  120 nodes). Accuracy across real stylesheets is still unmeasured;
  T3 Step 7 is the first real check.
- **Q4 section boundaries without semantic markup:** partial answer
  strengthened. Generic wrappers unwrap to heading-led, semantic or
  repeated blocks; every boundary carries kind, confidence and
  basis, Low boundaries name the picker correction path. Accuracy
  on real div-soup pages is unmeasured until T3/Phase 7.
- **Q5 shadow DOM / iframes / embeds:** partial answer. Open shadow
  roots are walked under the same caps and privacy rules;
  possible-closed hosts and all iframe interiors (same-origin
  included, D7) are labelled Not Detected with reasons; canvas,
  WebGL, SVG and video presence are recorded. Closed shadow
  content remains unreachable by design.
- **Q9 conflicting rules:** partial answer. Conflicts keep every
  value in cascade order; a winner is marked only where origin,
  `!important`, specificity and order determine it, otherwise the
  conflict is Inferred with the reason recorded. Export-side
  presentation is Phase 4/6.
- **Q10 screenshot normalization:** partial answer. Fonts/images are
  waited on within a timeout with failures recorded, animations are
  recorded not frozen, carousel active slides and visible overlays
  are named, and only PixelForge's own UI is masked, with the mask
  recorded. Whether this matches real-page rendering is a T3 check
  (Steps 4, 23).

### What Phase 2 inherits

- **Measure-mode identity:** responsive measurement re-finds roots by
  `root_index` plus E1 selector evidence, and identity mismatches
  are counted and skipped rather than merged onto the wrong section
  (J5). Phase 2 breakpoint discovery builds on that anchor; it
  still measures section/header/footer roots only.
- **Screenshot-at-width hooks:** screenshot entries carry viewport,
  bbox, method and normalization reference, and the engine accepts
  an injected capture function; width/state shots can reuse the
  record model. No width shots exist yet, and the standard-path
  full-page Not Detected fallback (D2) is the documented limit.
- **Open-state inventory:** `interactions` lists dropdowns, mega
  menus, accordions, tabs, carousels, modals, mobile nav and
  sticky/scroll-triggered items with tested-or-not state records,
  and the hidden-element inventory names likely menus/dropdowns.
  Phase 2 open-state capture starts from that inventory; Phase 1
  clicked and opened nothing.
- **QA extension point:** `capture_qa` checks are pure Blueprint
  functions refreshed after every merge; responsive-difference
  checks (24.2 remainder) slot into the measurement group.
- **Known limits carried forward:** picker captures have no
  pre-scroll viewport shot in either UI (documented in the README
  and protocol Step 12); high-fidelity is popup-toggle only for the
  matched-rules pass; debugger and host permissions are unchanged
  pending the Phase 8 review (G12 flags 1-2).

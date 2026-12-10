# PixelForge Phase 3 close-out (Groups A-P except P3 execution)

Date: 2026-12-10. Status: **LV only, not Chrome-verified.**
P3 execution is **pending-owner**: per owner decision D8, Phase 1
T3 (Steps 1-27), Phase 2 P3 (Steps 28-40), the auto-menu steps
(41-46) and the Phase 3 knowledge steps (47-59) run in one
combined owner Chrome session. P3 is the sole unticked Phase 3
item (85/86). Nothing in Phase 3 is CV until that session is run
and recorded with dated evidence in
`docs/validation-status.md`.

Knowledge Pack identity:
`kp-e4.4.3-pro4.4.2-20261210-76ff1bd287d4` (pack schema 1.0),
separate from extension version 0.0.02. Baseline environment:
Elementor 4.4.3, Elementor Pro 4.4.2, WordPress 7.2, PHP
8.3.37, Hello Elementor Child 2.0.0, dumped 2026-12-10.
Baseline facts are unverified for every target until target
evidence exists.

## What was built (Groups A-P)

- **A**: fabricated component/target harness, mapping baseline
  snapshot, Knowledge Pack integrity tests, validation-status
  rows starting LV.
- **B**: pack identity derived from baseline versions, dump date
  and SHA-256 fingerprint over 317 pack files (owner D1);
  distiller stamps identity, not the extension version; Blueprint
  `elementor_knowledge_version` filled by mapping runs; schema
  union contract; pack update discipline.
- **C**: widget profiles completed for all 130 whitelist records
  (status, purpose and use cases labelled Inferred, control role
  classification, capped conditional evidence with dropped counts
  per owner D3, render structure and selector flavours,
  limitations and sourced CSS fallbacks, evidence source and
  validation date), 23 partial records labelled and routed around
  (D4), known absences (breadcrumbs, 30 WooCommerce widgets) as
  Not Detected records with no invented controls.
- **D**: hand-written knowledge base reconciled against the pack
  (32 discrepancies listed, none silently resolved), conflict
  precedence, labelled overlay as the single runtime source (D6),
  per-target verification status, pattern and container profiles.
- **E**: decision record shape, capability claim traceability,
  native control coverage index over the v4 section 9.2 families,
  combination and container pattern catalogue, confidence rules
  with a defined low-confidence consequence.
- **F**: six-step v4 section 8.4 decision process recorded per
  component, candidate generation beyond the type table,
  low-confidence generic fallback, container reconstruction,
  static versus dynamic rule, form/nav/mega-menu rules, decision
  records stored in the Blueprint, evidence-derived reasons.
- **G**: property-to-control matching expanded and audited,
  Advanced and shared stack matching by selector flavour,
  responsive control verification against breakpoint records,
  classified gap records, duplicate CSS prevention.
- **H**: target environment record with per-field source,
  evidence, confidence and date; ask-and-label declaration with
  unknown defaults and whole-input rejection; local profile
  persistence with clear control and export snapshot (D7);
  unverified labelling; baseline-versus-target drift records.
- **I**: browser-visible signal inventory (S1-S10),
  designated-page passive signal reader (D2: user designation
  plus gesture, presence only, no network, no clicks, no values),
  detected/declared/export precedence with conflicts visible,
  widget registry honesty, detection limits, Q7/Q8 restated
  below.
- **J**: availability-aware gating for Pro widgets, Custom CSS,
  breakpoint enablement, third-party and absence records, and
  warn-only Atomic targets. No target setting is ever changed.
- **K**: addon rules: justified records only, minimal
  category-first catalogue with brands as examples (D5),
  one-addon-pack consistency, no default recommendations,
  surfacing in the existing prompt only where earned.
- **L**: 10-check mapping QA family in `capture_qa` (v4 section
  24.3) with limitation and confidence mirrors, 28-case decision
  regression corpus, schema and store validation over decision
  shapes.
- **M**: prompt knowledge honesty inside the existing structure:
  Knowledge source line per block, three-state unverified
  wordings (unknown, declared, detected), pack identity and
  baseline provenance in Part 1 with ask-to-confirm, mapping
  summary recomputed from decision records, corpus output
  scanner proving no invented widget or control is named.
- **N**: interface wiring: popup Target Elementor site controls,
  pill summary parity with popup-only editing stated,
  service-worker PF_GET/SAVE/CLEAR_TARGET_PROFILE and
  PF_SAVE_TARGET_DETECTION validated contract, README knowledge
  documentation, manifest permissions and version untouched.
- **O**: privacy and provenance safety. O1 repeatable provenance
  scan (`tools/scan-knowledge-provenance.js`) over runtime
  knowledge, hand-written base, decision/addon catalogues and
  Phase 3 docs: 22 files, 2,238,423 bytes, 0 findings, with its
  limits stated (tripwire, not proof of originality). O2 target
  retention: local only, never sent, Clear Stored Capture now
  also removes the target profile and detection end to end and
  says so on popup, pill and service worker; Clear Target
  Profile removes only target data; recorded target URLs are
  origin plus path. O3 marker-string privacy re-verification
  over declaration, detection, stored envelope, decisions,
  addon records, QA mirrors and prompt, with hardening fixes
  recorded in the to-do evidence; per-field verdicts in
  `docs/privacy-audit.md`.
- **P1/P2/P4/P5**: full local validation (below), Chrome
  protocol extended to 59 steps, this pass-criteria review, and
  gap statuses plus Phase 4 handoff below. P3 execution stays
  pending-owner under D8.

Hard rules held throughout: no Elementor or Elementor Pro source
bundled or copied (identifiers as facts only, O1 scan), no
invented widget capability or target fact, evidence labels and
confidence on knowledge claims, baseline never presented as
target, HTML widget blacklisted and Atomic excluded, content in
native editable fields, Custom CSS only for genuine gaps scoped
with the `selector` keyword, no input values, passwords, cookies
or tokens read, no login, submission, purchase or synthetic
clicking in target handling, local fixtures only, no client live
site touched, version 0.0.02, manifest permissions unchanged,
frozen `plugin/` and read-only `knowledge-pack/` untouched,
generated knowledge files under the 105,000 byte cap, no GitHub
push, generated prompt, UI and protocol text free of em/en
dashes.

## P1 local validation (2026-12-10, LV)

- `node --check` on every extension JS file plus tools:
  35 files (32 extension, 3 tools), 35 pass.
- Full suite `node --test "tests/**/*.test.js"`: 423 tests,
  423 pass, 0 fail (412 baseline before Groups O-P, plus 11 new
  O/P tests).
- Schema validation over fixture Blueprints including target,
  decision and mapping-QA shapes: covered by the suite (Groups
  B, H, L and O/P tests validate and reject as documented).
- Distiller regeneration with A3 integrity and B3 fingerprint
  checks: covered by the suite; pack identity and runtime
  totals unchanged, every generated file under the cap.
- Manifest valid JSON, version 0.0.2 / version_name 0.0.02,
  permissions activeTab, scripting, storage, debugger.

All of the above is LV. It proves logic, shapes and wording
over fabricated components and fake Chrome harnesses. It does
not prove popup or pill rendering, real storage, designated
page reading on real markup, or any other real Chrome
behaviour.

## P2 Chrome protocol

`docs/chrome-validation-protocol.md` now runs Steps 1-59 in one
combined owner session: Phase 1 Steps 1-27, Phase 2 Steps
28-40, auto-menu Steps 41-46, Phase 3 Steps 47-59 (target
controls unknown defaults, invalid declaration rejection,
declared persistence, unknown-target export wording and pack
identity, declared no-Pro wording with earned addon
justification, addon absent where not earned, designated-page
detection on classic, non-Elementor, ambiguous and Atomic
fixtures, pill parity, Clear Target Profile, Clear Stored
Capture removing the target profile, Blueprint knowledge
spot-check). Each step names exact current buttons (including
Save Target Profile, Clear Target Profile and Read Target
Signals From This Page), Expected result and Evidence to note,
and the failure report template closes the document. Fixture
serving instructions are unchanged and still accurate; the four
target fixtures are listed in `tests/fixtures/index.html`.

## P3 execution: pending-owner (D8)

Not run. No Chrome verification is claimed for any Phase 3
module. The to-do item P3 stays unticked with the D8 reason,
exactly as Phase 1 T3 and Phase 2 P3 were left. When the owner
runs the combined session, results are recorded per step with
dated evidence, failures become logged bugs or limitations, and
`docs/validation-status.md` moves modules to CV only where
evidence exists.

## P4 pass-criteria review (v4 section 33)

Criteria, verbatim from v4 section 33: every recommended widget
is supported by a knowledge record; unverified target
capabilities are clearly flagged; native controls are selected
before CSS fallback.

### Criterion 1: every recommended widget is supported by a knowledge record

Verdict: **met on local evidence (LV); Chrome confirmation
pending P3.** Every runtime record carries a completed profile
(Group C); container and pattern decisions cite pattern or
container profiles (D5, E4); absence decisions cite the
known-absence record with capability Not Detected (C10);
capability claims without a profile reference are downgraded
(E2); mapping QA fails any recommended widget missing from the
pack (L1); the M5 output scanner over the 28-case corpus proves
every widget and control named in generated prompts exists in
the pack or absence records, and the HTML widget is never
recommended. Limit: this proves the decision layer over
fabricated components. Whether real captured pages classify
into the right components is capture quality, proven only by
the D8 session and Phase 7 authorized-site work.

### Criterion 2: unverified target capabilities are clearly flagged

Verdict: **met on local evidence (LV); Chrome confirmation
pending P3.** Unknown target is a first-class state (H1-H4);
Pro widgets, Custom CSS, Motion Effects, Theme Builder,
breakpoints and third-party widgets carry unverified flags in
decisions, UI summary and prompt, and lose them only with
declared or detected evidence named (M2 three-state wording
test); baseline pack facts are labelled unverified-for-target
in Part 1, decision records and the knowledge version record
(B4, M3); detection proves presence only and absence of a
signal is Not Detected (I2-I5); availability gating reroutes or
falls back instead of assuming (Group J). Limit: popup and pill
rendering of these flags, and signal shapes on real target
markup, are unproven until P3.

### Criterion 3: native controls are selected before CSS fallback

Verdict: **met on local evidence (LV); Chrome confirmation
pending P3.** The six-step decision process records native
control, combination and container reconstruction checks before
the Custom CSS gap check (F1); property matching prefers native
controls including Advanced stack routes by selector flavour
(G1, G2); gaps are classified with exact unsupported properties
(G4); duplicate CSS for natively covered properties is checked
(G5, L1); addon recommendations require a failed native check
plus justification (K1); content stays in native editable
fields and gap CSS is scoped with the `selector` keyword.
Limit: Phase 3 records the decision and the gap; writing and
validating the translated CSS is Phase 4, and buildability in
a real Elementor editor is unproven until P3 and later phases.

No criterion is claimed on Chrome evidence, because none
exists yet. Each verdict above is LV and says so.

## P5 gap statuses (audit cross-reference)

Statuses trace to ticked items in `docs/phase-3-todo.md`; the
audit file `docs/phase-0-audit.md` is cross-referenced, not
rewritten. All statuses are LV.

- **G8 (target environment detection or ask-and-label): closed
  on local evidence.** Ask-and-label declaration (H2), local
  profile with clear and snapshot (H3, O2), unverified labelling
  (H4, M2), designated-page signal reading with presence-only
  honesty (I2), precedence and conflicts (I3), availability
  gating (Group J), popup and pill wiring (Group N). Remaining:
  real-markup signal shapes and rendering, pending P3 and
  Phase 7; full registry, exact version, licence, experiments,
  enabled breakpoints and Custom CSS availability remain
  declare-or-unknown by design (Q7).
- **G13 (versioned widget profiles and pack versioning): closed
  on local evidence.** Derived pack identity and fingerprint
  (B1-B3), completed profiles with evidence source and
  validation date (Group C), hand-written reconciliation (Group
  D), update discipline (B6). Remaining: a future pack update
  from a dev environment where absence widgets are registered,
  under the B6 discipline; no update channel (Phase 8).
- **G7 remainder (Blueprint knowledge fields): closed for the
  Phase 3 fields.** `elementor_environment`,
  `elementor_knowledge_version` and `mapping_decisions` carry
  real records under the schema contract (B4, B5, F7, H1, L4).
  `css_translations` and `exports` remain Phase 4 and Phase 6
  fields.
- **G11 remainder (mapping QA): closed for the mapping family.**
  The v4 section 24.3 checks run at mapping time with mirrors
  (L1, L2). Export QA content stays Phase 6 and automated
  checks Phase 8, as the audit already scoped them.
- **G18 knowledge-honesty parts: partial, as scoped.** The
  existing prompt now carries capability source, coverage,
  unverified flags, pack identity, addon justification and a
  decision-recomputed mapping summary (Group M). Full per-value
  evidence status in the 19-part build instructions stays
  Phase 6.

## Q7 and Q8 partial answers (I6)

### Q7. How should the extension detect the target Elementor version and registered widget registry without requiring a companion plugin?

Restated answer: it cannot fully, and Phase 3 does not pretend
otherwise. What this phase proved, against local fixtures only
(LV, `tests/fixtures/target-*.html`,
`tests/capture/phase3-groups-i-j.test.js`):

- A user-designated page can be read passively (rendered markup
  data attributes, generated-CSS and plugin asset URLs, loaded
  stylesheet media queries, generator meta, body classes) with no
  network call, no synthetic click, no login, no admin fetch and
  no reading of form values, cookies, tokens or inline config
  (I1 inventory in `docs/target-detection.md`, I2 reader).
- That reading proves presence facts for that page: which widgets
  rendered there (available there), classic container structure,
  Atomic elements, Theme Builder location templates (I2/I4/I5).
- It only suggests, never proves: Elementor Pro presence from a
  rendered baseline-Pro widget or Pro asset references, Theme
  Builder availability from a rendered location, version from an
  asset `ver` parameter, breakpoint enablement from generated-CSS
  media widths (I1 S5-S8, I3 precedence).
- It cannot detect: the full widget registry, exact Elementor or
  Pro version, licence state, experiments other than Atomic
  markup on the page, the enabled breakpoint set, or Custom CSS
  control availability. Absence of a signal is Not Detected,
  never proof of absence (I4/I5).
- The honest route for the rest is ask-and-label (Group H) plus a
  user-provided registry export (slug list only, labelled
  user-provided, never detected) where the user chooses to supply
  one (I4). Declared, detected, export and baseline sources stay
  separate per field, conflicts are recorded, and decisions cite
  the winning source with the loser visible (I3). Availability
  gating then acts on that merged record (Group J).

Still open: whether the signal shapes assumed from pack render
samples match real target sites across Elementor versions, themes
and optimisation plugins; whether asset URL patterns survive
common caching/minification setups; and how often designated
pages carry enough rendered widgets to matter. Closing Q7 needs
the owner Chrome session on authorized dev sites (D8) and Phase 7
real-site validation evidence. A target-site export route beyond
the slug list (for example a user-exported settings summary) would
need its own privacy design and owner decision; it is not built.

Q7 is therefore partially answered, not solved.

### Q8. Which parts of the existing Knowledge Pack can be validated from public/browser-visible evidence, and which require a user-provided target-site export?

Restated answer, split by claim kind:

Browser-visible evidence on a designated page can validate, for
that page at read time:

- that a named classic widget exists and renders there, which
  corroborates the baseline profile's existence and tier
  classification for that widget (a baseline-Pro slug rendering
  suggests Pro; a baseline-free slug rendering needs no Pro);
- that classic containers, Atomic elements or Theme Builder
  locations render there, corroborating the container model and
  the classic/Atomic distinction in the pack;
- that an unknown-origin slug renders there, which the pack does
  not cover and which is recorded as third-party-or-newer, never
  silently added to the baseline inventory;
- media widths served in generated CSS, as suggestions beside
  the baseline breakpoint model, never as the enabled set.

Browser-visible evidence cannot validate:

- control inventories, defaults, conditions, selector targets or
  limitations inside the editor (nothing on a rendered page shows
  the control stack);
- widgets not rendered on the designated page, including the
  C10 absence records, whose capability stays Not Detected;
- exact versions, licence state, experiments, enabled
  breakpoints, Custom CSS availability, or Kit values;
- behaviour notes beyond render presence (interaction behaviour,
  settings behaviour, known-bug absence).

Those need a user-provided target-site export or a dev-environment
dump like the one that produced the baseline pack, with provenance
recorded and the pack update discipline followed (Group B). The
slug-list registry export (I4) is the only export route built in
this phase, and it validates registry membership claims only as
user-provided data.

Still open: validating pack render-structure and output-class
claims against real target renders (the pack samples validate the
baseline environment only), and measuring how often designated page evidence agrees or conflicts with declarations in practice.
That needs D8 Chrome evidence and Phase 7 authorized-site work.

Q8 is therefore partially answered, not solved. Neither question
is marked solved without test evidence (v4 section 43); the
evidence above is fixture-level LV and is labelled as such
everywhere it surfaces.

## Phase 4 handoff (CSS Translation Engine)

Phase 4 inherits, all LV:

- Classified gap records per decision (G4): exact unsupported
  properties, gap classification, native controls already used,
  so CSS generation covers genuine gaps only and duplicate CSS
  stays checked (G5).
- Selector-target evidence with verification status: each
  widget record carries its `advanced_selector_target` flavour
  (wrapper, widget-container, subset-239, none) and inner class
  targets carry render-sample-verified, pack-note-supported or
  hand-written-unverified status (C6, D4). Unverified inner
  classes must stay flagged in generated CSS instructions.
- Availability context per decision: Custom CSS availability
  state (declared, unknown, unavailable with unfillable-gap
  handling, J2), Pro gating outcomes, breakpoint mode status
  and scoped-media-query recommendations from Phase 2, now with
  decision context (G3, J3).
- Decision records as the contract: six checks, chosen
  structure, rejected alternatives, confidence and pack version
  per component (F7), plus mapping QA as the regression net
  (L1-L3) and the provenance scan as a tripwire for any new
  knowledge text (O1).
- Open items Phase 4 must not silently absorb: P3 Chrome
  evidence for everything Phase 3 built, Q7/Q8 remainders
  above, absence-widget enrichment only via a future pack
  update, and the 19-part export structure (Phase 6).

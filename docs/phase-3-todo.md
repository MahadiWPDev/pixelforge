# PixelForge Phase 3 - Detailed To-Do List (Elementor Knowledge Brain)

Scope: Phase 3 of the PixelForge Complete Plan v4 (section 33), worked
against the Phase 0 audit (`docs/phase-0-audit.md`, gaps G1-G19), the
Phase 1 close-out (`docs/phase-1-closeout.md`) and the Phase 2 close-out
(`docs/phase-2-closeout.md`). Phase 1 taught PixelForge to capture a page
with evidence labels; Phase 2 taught it to tell test widths, authored
breakpoints, observed change ranges and the baseline Elementor device
model apart. This phase builds the decision layer v4 Part V requires: a
preserved and versioned Knowledge Pack, complete widget profiles with
render structure, selector targeting and capability/limitation data, a
target environment validation strategy (detect where honestly possible,
otherwise ask the user and label unverified), the six-step Widget
Capability Decision Matrix (v4 section 8.4), a native-first mapping
engine that records its decisions in the Blueprint, and addon
recommendation rules that require a justified capability gap.

Working rule for this list (owner instruction): slow, detailed, step by
step. An item is ticked only after its **Verify** step has actually been
run and passed. Items are worked in order; earlier groups unblock later
ones. Sub-bullets under an item are part of that item, not separate
items. This list is shown to the owner before any Phase 3 code is
written.

Phase 3 pass criteria (v4 section 33), the bar every group serves:

- Every recommended widget is supported by a knowledge record.
- Unverified target capabilities are clearly flagged.
- Native controls are selected before CSS fallback.

## Hard rules (apply to every item below)

- Never bundle, copy or republish Elementor or Elementor Pro source
  code. Behaviour notes are written in original words only. Identifiers
  may be recorded as facts: widget names, class names, method names,
  setting keys, selector strings and CSS class names. Nothing from a
  supplied plugin zip enters the repository as code, and no licensed
  code is installed, activated or redistributed by this phase.
- Never invent a widget capability, control, limitation or bug. Every
  knowledge claim is traceable to Knowledge Pack data, to the
  hand-written knowledge base with its verification status named, or is
  marked Not Detected (v4 sections 2, 8.5, 17, 18). Baseline pack values
  are labelled unverified for the target until target evidence exists.
- Evidence labels and confidence apply to knowledge claims too: Source
  (read from pack data or a detected target), Measured (observed on a
  page the user designated), Inferred (derived, derivation named), Not
  Detected. Confidence is High / Medium / Low / Not Detected, with no
  false numeric precision.
- Never read input values, password data, cookies, session IDs, auth
  tokens, hidden form values, payment details, or secrets in inline
  scripts/config (v4 section 27). Target environment work reads only
  the environment facts listed in v4 section 8.3, only on a page the
  user designates, only after a user gesture.
- No form submission, no login automation, no purchase automation, and
  no synthetic clicking. PixelForge never logs in to a target site,
  never opens its admin, and never changes a target setting (breakpoints,
  experiments, Kit values) on the user's behalf.
- Tests run only on dev/authorized pages (local fixtures, localhost dev
  sites, fabricated data). Never on a client live site. The Knowledge
  Pack source environment is provenance history, not a test target.
- Extension version stays **0.0.02** (`0.0.2` / `version_name 0.0.02`).
  No version bump in this phase. The Knowledge Pack gets its own
  version identity in this phase (Group B); that identity is separate
  from the extension version and must never be conflated with it again.
- Nothing is claimed Chrome-verified (CV) unless it actually ran in real
  Chrome. Local syntax checks and Node tests are LV and are recorded as
  LV. The combined owner Chrome session (Phase 1 T3 plus Phase 2 P3) is
  still pending, so every module Phase 3 touches starts this phase as
  LV, not CV.
- HTML widget stays banned; Atomic widgets stay excluded; content stays
  in native editable fields; Custom CSS only for genuine gaps. Phase 3
  decides and records which native control, container pattern, addon or
  CSS gap a component needs; it does not generate the translated CSS
  (Phase 4) and does not lock content into CSS.
- Do not touch `plugin/` (frozen) or `knowledge-pack/` contents. The
  pack is read-only baseline evidence from its source environment
  (v4 section 8.1): preserved, versioned and cited, never silently
  overwritten or relabelled as current for every user's site. All
  Phase 3 knowledge work happens in the distiller, the generated
  runtime files, the hand-written knowledge base, the mapper, the
  prompt generator, schemas, tests and docs.
- Standard capture and export must remain useful with no target
  information at all: an unknown target produces honest unverified
  labels and ask-the-user prompts, never a blocked export and never
  baseline values presented as target facts (v4 section 8.3).

## Where Elementor knowledge stands today (evidence for this list)

Read from the code and data at list-writing time; this is the base
Phase 3 builds on, not a rebuild target.

- The Knowledge Pack (`knowledge-pack/`, read-only) is a single
  environment snapshot dumped 2026-12-10 from a live runtime
  (WordPress 7.2, PHP 8.3.37, Hello Elementor Child 2.0.0, Elementor
  4.4.3, Elementor Pro 4.4.2, Kit id 4; `meta.json` carries the full
  provenance, including the active `e_atomic_elements` experiment and
  the enrichment record). It holds 153 widget files (69 free, 84 Pro),
  a 130-entry classic whitelist, 23 excluded Atomic widgets, 48,665
  control entries including shared stacks, 10,961 unique controls, 16
  group-control types with 2,286 fields, container and shared Advanced
  stacks, a breakpoint model (only mobile 767 and tablet 1024 enabled
  in the source environment), render samples, behaviour verification,
  and `style-system.json`. These are baseline facts from that
  environment, not universal constants (v4 section 8.1; audit
  section 3).
- **The pack has no version or schema identifier of its own** (audit
  G13). `meta.json` has `generated_at` and an enrichment record but no
  pack version field. The distiller stamps `version: "0.0.02"` (the
  extension version) onto the runtime pack data
  (`tools/distill-knowledge.js`, the `pack` object), conflating pack
  version with extension version. Per-widget Elementor/Pro version
  observed and last validation date exist only at pack level, if at
  all.
- Per-widget pack files are strong on name, title, categories, free/Pro
  flag, icon, keywords, PHP class name, editor type, the full control
  list (id, type, label, tab, section, default, options, size units,
  range, responsive flag, devices, condition, selectors, dynamic flag),
  `advanced_selector_target`, runtime script/style dependencies,
  behaviour notes (coverage, how it works, render structure, settings
  behaviour, limitations, dependencies; `style_definition` on the 84
  Pro widgets; render verification on 13 widgets), and render samples.
  Missing or only implicit against v4 section 8.2: availability status
  (implied by whitelist membership), plugin dependency beyond the
  free/Pro flag, purpose and ideal use cases as their own field,
  content/layout/style/typography/responsive/advanced control
  classification, known bugs or compatibility notes, recommended CSS
  fallback patterns (they live in the hand-written knowledge base and
  `style-system.json`, not in the widget files), evidence source and
  last validation date per widget, and any third-party classification
  (no third-party widgets existed in the source environment).
- Behaviour coverage is 130 full / 23 partial. The 23 partial records
  are the three shared stacks (`common-base`, `common`,
  `common-optimized`), 19 `wp-widget-*` WordPress widget wrappers, and
  `floating-bars-var-1`. Six whitelist entries legitimately own no
  controls (the three shared stacks, legacy `inner-section`, proxy
  `global`, and the blacklisted `html` record). Nothing today stops a
  partial-coverage widget from being recommended with the same
  confidence as a full-coverage one.
- Known absences are not represented as records: 30 WooCommerce widgets
  and `breadcrumbs` were seen in the Pro source study but were not
  registered in the baseline environment, so they are not in the pack
  at all. A source component needing one of them today falls through
  to a generic container with no record saying the widget exists but is
  outside the baseline inventory (Not Detected honesty is missing
  here).
- The distiller (`tools/distill-knowledge.js`) generates the runtime
  knowledge: a loader (`extension/knowledge/pack-knowledge.js`) with
  provenance, blacklist, counts, container stack, shared Advanced
  stack, breakpoint model, style-system essentials and a widget index
  without controls, plus size-capped chunks (`pack-widgets-1.js` to
  `pack-widgets-10.js`) appending full widget records in whitelist
  order. Runtime totals: 130 entries (58 free, 71 Pro, 1 blacklisted),
  10,664 widget controls, 454 container controls, 295 shared Advanced
  controls. Per widget it keeps name, title, Pro flag, categories,
  `advanced_selector_target`, behaviour coverage, a condensed
  capability summary (320 chars), condensed render structure (300
  chars), condensed limitations (220 chars each) and minimal controls
  (id, tab, type, selector flag, responsive flag, group parent).
  Defaults, options, ranges and **conditions are dropped on purpose**
  for size, so conditional-control dependencies (v4 section 8.2)
  cannot be reasoned about at runtime today, and capability text is a
  truncation, not a structured capability record.
- The hand-written knowledge base
  (`extension/knowledge/elementor-knowledge.js`, `PF_KNOWLEDGE`) covers
  platform rules, breakpoints, the container model, 9 widgets
  (heading, text-editor, image, button, video, icon-list, divider,
  spacer, form) with settings inventories, real output classes,
  `css_targets`, menu paths and limits with CSS fallbacks, plus 3
  patterns (card-group, faq, nav). It is the only source of exact inner
  CSS classes and menu paths, and the mapper uses it only for that.
  Its claims carry no per-claim evidence label, no version observed,
  and no reconciliation against pack data: where hand-written and pack
  data disagree, nothing detects or reports the conflict.
- The mapper (`extension/mapper.js`) is where decisions happen today,
  and it is narrower than v4 sections 8.4 and 8.5. Widget choice is a
  fixed type table (`TYPE_TO_WIDGET`: 12 capture types) validated
  against the pack whitelist, with a small fallback table
  (accordion to toggle/nested-accordion; icon-list, nav-menu and form
  have no fallback) and a container fallback, each fallback recorded
  as a note. Capture itself only classifies a small type set (heading,
  text, image, button, link, video, list, form, faq, nav, card-group,
  hero, section, container, header, footer, generic and a few more),
  so tabs, sliders, pricing tables, icon boxes, counters, galleries
  and most of the 130 whitelist widgets can never be recommended, and
  the v4 section 8.6 mapping examples are mostly unimplemented as
  decisions. Reasons are canned strings per widget (`REASONS`), not
  derived from the component's captured evidence.
- Native-versus-gap decisions today: hand-written property maps
  (`PROP_MAPS`) for 8 widgets assign a captured property to the first
  candidate control id that exists in the widget's pack control list;
  container lines check container control ids the same way; responsive
  values use device suffixes from the pack breakpoint model; the rest
  becomes gap CSS scoped with `selector` per
  `advanced_selector_target`, with inner classes from the hand-written
  base where present. There is no six-step decision process, no
  control-combination check, no container-reconstruction check as a
  recorded step, no third-party dependency check, and no decision
  record: mapping outcomes exist only inside the generated prompt text
  and mapper return values, not in the Blueprint (audit G7 remainder).
  `mapping_decisions` in the Blueprint is still the Phase 1 derived
  placeholder (`status: "not-yet-produced"`).
- Addon recommendations today are two hard-coded notes, not a rule
  system: a form conditional-logic note naming dedicated form plugins
  (mapper, triggered by a regex over the form widget's limitation
  text), and a mega-menu note naming example addon packs
  (prompt-generator). Neither carries a structured justification
  record, a dependency-worthiness check, or one-addon-pack consistency
  enforcement across a page (v4 sections 8.4 step 4, 8.5, 8.6).
- **Target environment detection does not exist** (audit G8). Nothing
  detects or asks for the destination Elementor/Pro version, active
  widgets, experiments, enabled breakpoints, third-party widgets,
  Custom CSS availability or Theme Builder availability. The popup and
  pill bar have no target fields. Phase 2 made the prompt honest about
  the baseline breakpoint model (`baseline_status:
  "unverified-for-target"` on every responsive mapping record, prompt
  wording that separates baseline values from target settings), and
  the Blueprint carries `elementor_environment` and
  `elementor_knowledge_version` as labelled derived placeholders
  (`status: "unverified"`, `value: null`). Phase 3 inherits those
  records and placeholders and must fill them honestly.
- The prompt generator (`extension/prompt-generator.js`) prints, per
  widget block, what the widget can do and its known limits from the
  condensed pack text, why it was chosen (the mapper's canned reason),
  native settings and gap CSS. It does not state the pack version or
  baseline provenance in the setup part, does not flag Pro widgets or
  Custom CSS blocks as unverified for the target, and does not surface
  addon justification. The 19-part export structure stays Phase 6;
  Phase 3 only makes the existing prompt stop overstating knowledge.
- QA: `capture_qa` covers capture, measurement and responsive checks
  (21 checks, Phase 2 Group N). The v4 section 24.3 mapping QA family
  (every recommended widget exists in the selected pack version,
  available in target or marked unverified, native preferred over CSS,
  CSS scoped to the correct target, content editable, addon
  recommendations justified) is not implemented (audit G11 remainder).
- Validation: 290 Node tests pass locally (Phase 2 close-out),
  including mapper and prompt coverage over fabricated Blueprints.
  Nothing knowledge-related is verified in real Chrome; pack data was
  validated against renders on its own source environment only, which
  proves nothing about any other target site (audit Q8).

Gap ownership in this phase: **G8** (target environment detection or
ask-and-label, v4 section 8.3) and **G13** (versioned widget profiles
and pack versioning, v4 section 8.2) are the core gaps. Phase 3 also
closes the mapping-decision remainder of **G7** (Blueprint
`elementor_environment`, `elementor_knowledge_version` and
`mapping_decisions` filled with real records under the schema
contract), the mapping-QA remainder of **G11** (v4 section 24.3
checks), and the knowledge-honesty parts of **G18** that the existing
prompt can carry without the Phase 6 restructure (capability source,
unverified flags, addon justification per widget block). It makes
partial, honest progress on open questions **Q7** (detecting target
version and widget registry without a companion plugin) and **Q8**
(which pack claims browser-visible evidence can validate and which
need a target-site export). Neither is marked solved by this phase
without test evidence.

Explicitly fenced out of Phase 3:

- **Phase 4 (CSS Translation Engine):** authored/computed pairing
  depth, selector rewriting, `selector`-scoped CSS generation changes,
  placement instruction format, responsive CSS generation,
  pseudo-element/background translation, CSS validation and
  unsafe-rule filtering (G10). Phase 3 records the native-versus-gap
  decision and the exact unsupported properties; Phase 4 writes and
  validates the CSS. Existing gap CSS output keeps working unchanged
  except where a Phase 3 decision record explains it.
- **Phase 5 (Asset Library):** asset records, downloads, manifest,
  asset-to-widget mapping (G3). Phase 3 may note which widget an asset
  belongs to as a mapping decision; it does not build the library.
- **Phase 6 (Export and Build Guides):** the 19-part export structure
  (G4), separate Header/Footer guide files (G1/G2 export side),
  results workspace (G15), full per-value evidence status in build
  instructions (G18). Phase 3 only corrects and enriches what the
  existing prompt already prints about capability, limits, target
  verification and addons (Group M).
- **Phase 7 (Real-site validation):** testing mapping quality on 10-15
  authorized sites. Phase 3 validates against fixtures and fabricated
  components only.
- **Phase 8 (Hardening and release):** permission model review (G12
  flags 1-2), Knowledge Pack version management as a release process,
  public distribution. Phase 3 defines the pack version identity and
  the update discipline; it does not ship a pack update channel.
- **Deferred (v4 section 39):** WordPress companion plugin, secure
  pairing, automatic page/template creation, Media Library import,
  Kit updates, Novamira-specific integration. Target detection in this
  phase must work without any of them, or honestly fall back to
  ask-and-label.

---

## Group A - Test foundation for knowledge work (extends G19)

### [x] A1. Fabricated component and decision harness
- Evidence: Done 2026-12-10 (LV): `tests/capture/knowledge-harness.js` fabricated component/target records + pack simulations (missing, blacklisted, partial, Pro vs no-Pro baseline, no-table type); 6 A1 tests in `tests/capture/phase3-groups-a-b.test.js` reproduce current chooseWidget/mapElement behaviour.
- Extend the Node test harness so a fabricated component (capture type,
  tag, text, styles, children, interaction and responsive records) can
  be fed through widget choice and mapping without a full Blueprint,
  and so a fabricated target environment (versions, Pro present or
  absent or unknown, enabled breakpoints, Custom CSS availability) can
  be injected. The harness must be able to simulate: a widget missing
  from the pack, a blacklisted widget, a partial-coverage widget, a Pro
  widget against a no-Pro target, and a component type with no table
  entry.
- Verify: Node tests drive today's `chooseWidget` and `mapElement`
  through the harness and reproduce current behaviour as the recorded
  baseline before any change.

### [x] A2. Baseline mapper and prompt snapshot for regression detection
- Evidence: Done 2026-12-10 (LV): `tests/capture/mapping-baseline.json` from fabricated hero/card-grid/form/nav/faq Blueprints (choices, mapped shape/content, prompt widget-block lines + full prompt, Generated normalised); A2 test deep-compares, so a dropped choice/key fails.
- Store the current mapping output shape (widget choices, reasons,
  capability and limitation text, native lines, gap records, notes,
  prompt widget-block text) from fabricated hero, card-grid, form, nav
  and faq Blueprints as a reference fixture, so Phase 3 changes show
  up as deliberate diffs.
- Verify: a Node test asserts the baseline keys and widget choices; it
  fails if a choice or key disappears without the snapshot being
  updated on purpose.

### [x] A3. Knowledge Pack integrity checks as tests
- Evidence: Done 2026-12-10 (LV): integrity report re-reads pack + runtime files (153/130/23, coverage 130 full + 23 partial named, runtime 130 = 58 free/71 Pro/1 blacklisted, controls 10664/454/295, 10 chunks under 105000 cap); corrupting a temp chunk copy trips it, real files untouched.
- Read-only integrity assertions over `knowledge-pack/` and the
  generated runtime files: 153 widget files, 130 whitelist entries, 23
  excluded Atomic, behaviour coverage 130 full / 23 partial with the
  partial list named, runtime totals 130 entries (58 free, 71 Pro, 1
  blacklisted) with 10,664 widget controls, 454 container and 295
  shared Advanced controls, every chunk under the size cap, loader plus
  chunks assembling all records with controls. These numbers are
  re-read from the files, never copied from prose.
- Verify: integrity test green on the untouched pack; deliberately
  corrupting a copy of a chunk in a temp directory makes it fail.

### [x] A4. Validation-status rows for knowledge modules
- Evidence: Done 2026-12-10 (LV): Phase 3 rows added to `docs/validation-status.md` for distiller, runtime knowledge files, hand-written KB, mapper decision engine, target environment handling and mapping QA, all LV only with no CV evidence; combined owner Chrome session recorded still pending. A4 test asserts the rows and LV starting state.
- Add Phase 3 rows to `docs/validation-status.md` for the distiller,
  runtime knowledge files, hand-written knowledge base, mapper decision
  engine, target environment handling and mapping QA, starting from
  the honest position: all LV, nothing CV, combined owner Chrome
  session still pending.
- Verify: table exists with LV starting state; every later group
  updates it instead of claiming verification in prose.

## Group B - Knowledge Pack identity and versioning (G13, v4 8.1/8.2)

### [x] B1. Pack version identity designed before code
- Evidence: Done 2026-12-10 (LV): identity record designed first in `schemas/README.md` (Phase 3 Groups A-B section) against v4 8.1/8.2 + G13, owner D1 derivation `kp-e<elementor>-pro<pro>-<dump YYYYMMDD>-<fingerprint12>`; every field traced to `meta.json`/`whitelist.json` or marked Not Detected (`parent_theme_version` null + named in `not_detected`); what changes/does not change the identifier stated. Field-level trace asserted by B2 tests.
- Design, in `schemas/README.md` first, the pack identity record:
  a pack version identifier of its own (owner decision D1), the schema
  version of the pack data shape, the baseline environment it was
  observed in (WordPress, PHP, theme and parent theme, Elementor,
  Elementor Pro, Kit id, atomic experiment state), dump date and
  route, enrichment date and method, and the counts. The design states
  what changes the identifier (new dump, enrichment, profile
  completion) and what does not (extension releases).
- Verify: design note reviewed against v4 sections 8.1 and 8.2; every
  field traces to `meta.json` evidence or is marked Not Detected.

### [x] B2. Distiller stamps pack identity, not the extension version
- Evidence: Done 2026-12-10 (LV): distiller stamps `PF_PACK.identity` (pack_version `kp-e4.4.3-pro4.4.2-20261210-76ff1bd287d4`, pack_schema_version 1.0, baseline env, dump/enrichment provenance) and completed `generated_from` (PHP, theme version, parent theme, Kit, atomic state); `version: "0.0.02"` removed from pack data. Regenerated; A3 totals unchanged (130 entries, 10664/454/295 controls, chunks under cap); B2 test asserts identity trace to meta.json and no extension-version-as-pack-version field.
- `tools/distill-knowledge.js` stops stamping `version: "0.0.02"` onto
  pack data. The loader carries the B1 identity record (pack version,
  pack schema version, baseline environment, generated-from provenance
  completed with PHP, theme version, Kit and atomic state) as its own
  fields, separate from any extension version reference.
- Verify: regenerate; Node test loads loader plus chunks and asserts
  the identity record, the unchanged runtime totals from A3, and that
  no field presents the extension version as the pack version.

### [x] B3. Content fingerprint and drift detection
- Evidence: Done 2026-12-10 (LV): SHA-256 fingerprint over all 317 files under `knowledge-pack/` (sorted path + per-file hash), recorded in loader identity as integrity record, not a security claim. Stable across two distiller runs; recomputation matches loader; one flipped byte in a temp pack copy changes it and trips drift detection (B3 tests). Distiller exports fingerprint/identity builders for tests; main runs only as CLI.
- The distiller computes a deterministic fingerprint over the pack
  inputs it consumed (file list plus content hashes) and records it in
  the loader identity. A test recomputes it from `knowledge-pack/` and
  fails on drift, so a silent pack edit can never ship unnoticed. The
  fingerprint is an integrity record, not a security claim, and is
  labelled as such.
- Verify: fingerprint stable across two distiller runs on the
  untouched pack; changing one byte in a temp copy of a widget file
  changes the fingerprint and trips the test.

### [x] B4. Blueprint records the knowledge version used
- Evidence: Done 2026-12-10 (LV): `mapper.knowledgeVersionRecord(pack)` builds the filled derived record (pack version/schema, fingerprint, baseline Elementor/Pro, Source/High, reason naming baseline-not-target, `baseline_status: unverified-for-target`); every `mapper.map` run stamps `blueprint.elementor_knowledge_version` and returns it as `plan.knowledge_version` (prompt generation stamps via the mapper). Capture keeps the placeholder (runtime knowledge not loaded in content script); a pack without identity leaves the placeholder and returns null. Fabricated capture+mapping and old-shape tests pass.
- Every capture and every mapping run records
  `elementor_knowledge_version` as a real derived record (pack
  version, pack schema version, fingerprint, baseline Elementor/Pro
  versions, evidence label, reason), replacing the Phase 1 placeholder
  wherever the runtime knowledge is loaded. Blueprints captured before
  this phase keep their placeholder and validate unchanged.
- Verify: fabricated capture plus mapping run carries the filled
  record; old-shape Blueprint still validates; the record never claims
  the baseline versions are the target versions.

### [x] B5. Schema contract for knowledge identity fields
- Evidence: Done 2026-12-10 (LV): `elementor_knowledge_version` schema is now placeholder-or-`knowledgeVersionRecord` union, additive under schema_version 1.0; baseline snapshot (placeholder) and filled record validate; provenance-free pack-version claim, `verified-for-target` baseline claim and extension-version-as-pack-version are all rejected by test.
- Replace the open derived-placeholder contract for
  `elementor_knowledge_version` in `schemas/blueprint.schema.json`
  with the B1/B4 shape (still additive under schema_version "1.0";
  placeholder shape keeps validating for older Blueprints).
- Verify: schema parses; baseline snapshot and fabricated old-shape
  Blueprint validate; a record claiming a pack version without
  baseline provenance is rejected by test.

### [x] B6. Pack update discipline documented
- Evidence: Done 2026-12-10 (LV): update discipline documented in `extension/README.md` (Knowledge Pack identity and update discipline section) and `schemas/README.md` (B6): dev/authorized dump only with full provenance, counts/coverage re-read, distiller re-run moving fingerprint+pack_version, schema-version bump rule, A3 expectations updated deliberately, baseline-versus-target wording preserved, no update channel (Phase 8). B6 test asserts both docs and that every named file exists; no step touches a client live site.
- Document, in the extension README and `schemas/README.md`, how a
  future pack is produced and adopted: new dump from a dev/authorized
  environment only, provenance recorded, counts and coverage re-read,
  fingerprint and pack version change, distiller re-run, A3 integrity
  tests updated deliberately, baseline-versus-target wording preserved.
  No update channel is built (Phase 8); this is the discipline only.
- Verify: every documented step traces to an existing file or test;
  no step instructs touching a client live site.

## Group C - Widget profile completion (G13, v4 8.2)

### [x] C1. Profile field audit against section 8.2
- Evidence: Done 2026-12-10 (LV): `tools/knowledge-profiles.js auditProfiles()` generates `tests/capture/profile-field-matrix.json` (130 widgets + container row, 24 v4 8.2 fields, P/R/H/- codes per field); C1 test deep-compares fixture to regeneration and to A3 integrity counts. Measured starting gaps: plugin dependency, availability, list status, purpose/use cases and known-bugs carried by no source (130/130 none); runtime carried no classification, conditional, output-class, render-sample, fallback or evidence fields. Matrix regenerated after C2-C8/D overlay so the fixture always matches the files.
- Produce a field-by-field matrix over all 130 whitelist widgets (plus
  container): for each v4 section 8.2 profile field, whether the pack
  file, the runtime record, the hand-written base or nothing carries
  it today. The matrix is a generated report from the files, kept as a
  test fixture, so Groups C2-C10 close measured gaps, not assumed
  ones.
- Verify: matrix generated by script from the actual files; counts in
  the report match A3 integrity numbers.

### [x] C2. Availability and classification status explicit
- Evidence: Done 2026-12-10 (LV): every runtime record carries profile.status (whitelist/blacklist+reason, classic/not-atomic, free/Pro tier, plugin dependency incl. wordpress-core wrappers, present-in-baseline, unverified-for-target, placeable/recommendable); six no-control records (3 shared stacks, inner-section, global, html) each state why; html still blacklisted, zero controls, refusal reason. C2 test asserts all 130.
- Every runtime widget record gains explicit status fields: whitelist
  or blacklist (with reason), classic or Atomic-excluded, free or Pro,
  plugin dependency as far as evidence allows (Elementor core,
  Elementor Pro, WordPress core widget, third-party unknown), and
  availability in the baseline environment. The six no-control records
  state why they own no controls.
- Verify: Node test asserts status fields on all 130 records; the
  blacklisted `html` record still carries no controls and its refusal
  reason.

### [x] C3. Purpose and ideal use cases with evidence labels
- Evidence: Done 2026-12-10 (LV): purpose + ideal use cases on 130/130, Inferred with derivation code (behaviour first sentence + categories, original pack words, no plugin source/docs verbatim), Medium confidence full / Low partial with partial stated in the purpose text. C3 spot-checks heading/form/nav-menu traceability.
- Each widget record gains a purpose statement and ideal use cases,
  derived from behaviour notes and categories, in original words, each
  labelled Inferred where derived rather than read from pack data.
  Widgets whose behaviour coverage is partial say so in the same
  record instead of presenting a confident purpose.
- Verify: coverage test counts records with purpose and use cases;
  spot-checked entries trace to their behaviour notes; no purpose text
  copied from plugin source or documentation verbatim.

### [x] C4. Control classification by role
- Evidence: Done 2026-12-10 (LV): documented classification rule in loader profile_schema; per-control role code c (content/layout/style/typography/responsive/advanced/not-detected) derived only from tab/type/id/group-parent/responsive evidence, structural controls Not Detected; group parents kept, 16 group types named in loader. C4 recomputes counts+codes from pack for all widgets and hand-checks heading/button/form/container.
- Runtime controls are classified content / layout / style /
  typography / responsive / advanced using tab, type, group parent and
  selector evidence from the pack, with the classification rule
  documented and unclassifiable controls labelled Not Detected rather
  than guessed. Group-control fields keep their group parent and the
  16 group types stay named.
- Verify: classification counts per widget recomputable from pack
  files; heading, button, form and container classifications asserted
  against hand-checked expectations.

### [x] C5. Conditional controls and dependencies
- Evidence: Done 2026-12-10 (LV, owner D3): recommendable widgets keep capped 6 conditional controls (pack order) with exact conditions + short scalar defaults; dropped conditions/defaults/options/ranges counted per widget; non-recommendable keep none. Form/nav-menu kept conditions deep-equal pack. Regenerated 15 chunks + loader all under 105000 cap (A3 chunk count updated 10 to 15 deliberately, totals unchanged).
- Decide and implement what conditional evidence survives distillation
  (owner decision D3): control conditions and defaults are currently
  dropped, so the mapper cannot know a control only appears when
  another setting is on. Keep the runtime files inside their size caps
  and record what was dropped, per widget, as a known limitation of
  the runtime record.
- Verify: chunk sizes still under cap after regeneration; a widget
  with known conditional controls (for example form or nav-menu)
  either carries the condition evidence or an explicit dropped-data
  record; A3 totals updated deliberately if they change.

### [x] C6. Render structure, output classes and selector targets
- Evidence: Done 2026-12-10 (LV): render summary + output classes extracted only from pack render_structure (112 widgets recorded, 18 Not Detected, none invented) + selector flavour per record with all four meanings stated once in loader profile_schema.selector_flavours. Flavour counts re-read: wrapper 94, widget-container 33, subset-239 1, none 2 (global + blacklisted html).
- Each record carries its render structure summary, known output CSS
  classes where evidence exists (pack behaviour notes, render samples,
  hand-written base), and its `advanced_selector_target` flavour with
  the meaning of each flavour (wrapper, widget-container, subset-239,
  none) stated once in the loader. Widgets without class evidence are
  labelled Not Detected, never assigned invented classes.
- Verify: flavour counts match the pack (wrapper, widget-container,
  subset-239, none as recorded at audit time, re-read from files);
  every class named in a record traces to a render sample or a
  hand-written entry with named verification status.

### [x] C7. Limitations, known bugs and CSS fallback patterns
- Evidence: Done 2026-12-10 (LV): limitations structured {text, source}; css_fallbacks attached from hand-written overlay limits and style-system custom-css-gap pattern, each source-labelled, none for html/shared stacks; known_bugs none-verified on all records with loader policy stating that is not a claim none exist; grep test finds no unverified bug claim.
- Limitations stay per widget and gain structure where the notes allow
  (what cannot be done, what to do instead). Known bugs or
  compatibility notes are recorded only when verified evidence exists;
  otherwise the field states none verified, which is different from
  claiming none exist. Recommended CSS fallback patterns from the
  hand-written base and `style-system.json` are attached to the widget
  records they belong to, labelled with their source.
- Verify: every limitation and fallback in a record traces to pack
  notes, style-system data or the hand-written base; a grep-level test
  confirms no bug claim exists without a verification reference.

### [x] C8. Evidence source and last validation date per widget
- Evidence: Done 2026-12-10 (LV): evidence_source (baseline-dump, +enrichment-study for Pro, +render-verification, +hand-written-overlay), last_validation_date 2026-12-10, baseline versions 4.4.3/4.4.2 unverified-for-target, render sample path+bytes on all 130; render-verified set deep-equals behaviour-verification.json exactly (13 widgets + container).
- Each record states where its knowledge came from (baseline dump,
  enrichment study, render verification, hand-written base) and the
  last validation date that evidence supports. Render-verified widgets
  (13 in the pack) are distinguished from note-only widgets.
- Verify: date and source fields present on all records; the 13
  render-verified widgets match `behaviour-verification.json` exactly.

### [x] C9. Partial-coverage widgets handled honestly
- Evidence: Done 2026-12-10 (LV, owner D4): 23 partial records Low purpose confidence; mapper prefers full-coverage alternative (partial accordion -> toggle), otherwise chooses partial only with confidence Low, partial_coverage flag and explicit note; shared stacks placeable/recommendable false and never returned by chooseWidget. C9 fabricated tests pass.
- The 23 partial records (shared stacks, `wp-widget-*` wrappers,
  `floating-bars-var-1`) carry their partial status into every
  decision that touches them: lower confidence, explicit limitation
  text, and a preference for a full-coverage native alternative or a
  container pattern where one exists. Shared stacks are never
  recommended as placeable widgets.
- Verify: fabricated components that would map to a partial widget
  produce the labelled, lower-confidence decision; no decision record
  names a shared stack as the recommended widget.

### [x] C10. Known absences recorded as Not Detected
- Evidence: Done 2026-12-10 (LV, owner D4): absence_records in loader for breadcrumbs and the 30 WooCommerce widgets (known_count 30, individual slugs Not Detected, capability Not Detected, zero controls/limitations, container-pattern-or-addon-discussion fallback); product-listing and breadcrumbs components map to container with absence_record, Low confidence, Not Detected note, and no invented WooCommerce slug/control named.
- Widgets known to exist but absent from the baseline inventory (the
  30 WooCommerce widgets and `breadcrumbs` from the source study) get
  explicit not-in-baseline records: name known, capability Not
  Detected, no invented controls or limitations, and the fallback
  behaviour when a component needs one (container pattern or addon
  discussion, never a fabricated profile). Owner decision D4 gates
  whether any of these records may carry more than name-level facts.
- Verify: absence records validate against the profile shape; mapper
  test shows a product-listing component producing the Not Detected
  record plus fallback, with no invented WooCommerce control named.

## Group D - Hand-written knowledge base reconciliation

### [x] D1. Hand-written inventory audited against the pack
- Evidence: Done 2026-12-10 (LV): generated cross-check report tests/capture/hand-written-reconciliation.json (tools/knowledge-profiles.js reconcile): platform rules (7), breakpoints, container, 9 widgets, 3 patterns inventoried with settings/classes/css_targets/menu paths/limits/fallbacks per entry; every hand-written key checked against pack control ids (exact, expanded group fields, shared Advanced); 32 discrepancies listed (e.g. image object_fit, container justify_content), none silently resolved.
- Inventory `PF_KNOWLEDGE` exactly: platform rules, breakpoints,
  container, 9 widgets, 3 patterns, and per entry which claims exist
  (settings, classes, css_targets, menu paths, limits, fallbacks).
  Cross-check every hand-written setting key against the same widget's
  pack control list and report keys present in one source only.
- Verify: generated cross-check report; every discrepancy is listed,
  none silently resolved.

### [x] D2. Conflict rules and conflict reporting
- Evidence: Done 2026-12-10 (LV): precedence defined and stamped in loader (pack control existence wins; hand-written classes stand only with verification status; conflicts recorded with both claims named). Distiller runs reconciliation at build time, loader carries true discrepancy_count 32 + compact conflicts, affected widget records carry knowledge_conflicts and mapper decisions surface them. Injected-conflict test (invented key + Pro-flag mismatch) reported with both sources.
- Define precedence when hand-written and pack data disagree (pack
  control existence wins for availability; hand-written inner classes
  stand only with their verification status; conflicts are recorded
  as limitations with both claims named). Implement conflict detection
  in the distiller or a knowledge test so new conflicts surface at
  build time, not in a user export.
- Verify: injecting a deliberate conflict into a temp copy is reported
  with both sources named; the real files report their true conflict
  count, even if zero.

### [x] D3. Single runtime source of truth
- Evidence: Done 2026-12-10 (LV, owner D6): hand-written entries merged into generated records as hand_written_overlay with provenance; mapper.knowledgeFor() is the single access path (pack record, overlay, raw base only as fallback for old/fabricated packs), every mapped record carries knowledge_provenance. OLD_KB_KEY alias (nav-menu->nav, accordion/toggle->faq) documented and retained only for fallback; overlay source names the pattern key.
- Decide the runtime shape (owner decision D6): hand-written entries
  merged into generated widget records as a labelled overlay, or kept
  as a separate base the mapper consults under D2 rules. Either way,
  the mapper reads knowledge through one access path with provenance
  attached, and `OLD_KB_KEY` name translation (nav, faq) is documented
  or removed.
- Verify: mapper tests pass through the single access path; every
  knowledge value the mapper uses can name its source.

### [x] D4. Inner class and menu path verification status
- Evidence: Done 2026-12-10 (LV): every overlay css_target and menu path carries verification status (render-sample-verified / pack-note-supported / hand-written-unverified / selector-keyword-only) derived from pack render samples and behaviour notes; image/video main targets are hand-written-unverified. Fabricated image clip-path gap surfaces the Unverified inner class flag in the decision record and in the generated prompt.
- Every `css_targets` inner class and menu path carries a verification
  status (render-sample verified, pack-note supported, hand-written
  unverified). Unverified inner classes are flagged wherever a gap
  decision depends on them, so Phase 4 inherits honest selector
  evidence.
- Verify: status present on all hand-written targets; prompt and
  decision records surface the flag in a fabricated gap case.

### [x] D5. Pattern knowledge completed to profile standard
- Evidence: Done 2026-12-10 (LV): pattern_profiles (card-group, faq, nav) and container.profile in the loader carry purpose/use cases, structure, menu path, css_targets, structured limitations, sourced fallbacks, known-bugs none-verified, evidence source and validation date; mapper card-group and container decisions cite the profile record in knowledge_provenance.
- The card-group, faq and nav patterns, plus the container itself,
  gain the same profile fields as widgets where applicable (purpose,
  structure, limits, fallbacks, evidence source, validation date), so
  container-pattern decisions are supported by records exactly like
  widget decisions (pass criterion 1).
- Verify: pattern and container records validate against the profile
  shape; mapper container decisions cite the record.


## Group E - Widget Capability Decision Matrix data model (v4 8.4)

### [x] E1. Decision record shape designed before code
- Evidence: Done 2026-12-10 (LV): decision record designed first in `schemas/README.md` (Phase 3 Groups E-F section) against v4 8.4/8.5/8.6/9.2/17/18/23; every field traced or removed (css-gap is never a standalone chosen kind). E1 test asserts design fields and produced record keys, six check names in order, pack version, mapping_ref, and raw component unannotated.
- Design, in `schemas/README.md` first, the mapping decision record:
  component reference, source pattern, the six v4 section 8.4 checks
  each with outcome and evidence, chosen structure (widget, container
  pattern, combination, addon, CSS gap), rejected alternatives with
  reasons, native controls used, exact unsupported properties, addon
  justification reference, target availability status, evidence label,
  confidence, pack version used. Raw capture evidence and derived
  decisions stay visibly separate (v4 section 23).
- Verify: design note reviewed against v4 sections 8.4, 8.5, 17, 18,
  23; each field traces to a v4 requirement or is removed.

### [x] E2. Capability claim traceability
- Evidence: Done 2026-12-10 (LV): `mapper.validateCapabilityClaims()` resolves control/limitation/behaviour-note/profile-field/fallback-pattern/absence-record/pattern-profile references against the pack; `sanitizeDecision()` relabels untraceable claims Not Detected, drops confidence to Low and records the downgrade. E2 test: fabricated magic-control + reference-free claims downgraded; every A2 fixture decision traced.
- Every capability statement a decision relies on references the
  widget profile field it came from (control id, limitation entry,
  behaviour note, fallback pattern). A capability with no profile
  reference cannot justify a decision; it is recorded as Not Detected
  and the decision routes around it.
- Verify: fabricated decision with an untraceable capability claim is
  rejected or downgraded by test; real decisions from A2 fixtures all
  carry references.

### [x] E3. Native control coverage index
- Evidence: Done 2026-12-10 (LV): `mapper.buildCoverageIndex(pack)` derives the 13 v4 9.2 families per widget (130) plus container and Advanced stack (indexed once) from control-id patterns at mapping time, labelled derivation, responsive subset per family, undeterminable families `not-detected`. E3 test: deterministic deep-equal regeneration, hand-checked heading/button/image/form/container/Advanced, every covered id verified present.
- Build, from pack data, a per-widget index of which visual property
  families native controls cover (width/height, padding/margin, gap,
  alignment, typography, color, background, border/radius, shadow,
  position, responsive visibility, hover/focus styling,
  motion/transition: the v4 section 9.2 list), including responsive
  capability per control and Advanced-stack coverage. The index is
  generated, labelled with its derivation, and honest about families
  it cannot determine from control metadata alone.
- Verify: index regenerated deterministically from the pack; heading,
  button, image, form and container coverage asserted against
  hand-checked expectations; undeterminable families say Not Detected.

### [x] E4. Combination and container pattern catalogue
- Evidence: Done 2026-12-10 (LV): `mapper.PATTERN_CATALOGUE` 10 records (card-grid, hero-overlay, pill-badge, pricing-composition, icon-text-rows, image-caption, button-group, footer-columns, nested-menu-approximation, generic-content-stack) extending D5 profiles, each with structure, editable-content guarantee, limits, evidence source and static/dynamic property. E4 test: whitelist-only widgets, no HTML, no Loop in static patterns, no content locked in CSS.
- Catalogue the multi-widget and container reconstructions the engine
  may choose (card grid, hero with overlay, pill/badge, pricing
  composition, icon-plus-text rows, image with caption, button group,
  footer columns, nested menu approximation), each as a record with
  structure, editable-content guarantee, limits and evidence source,
  extending the D5 pattern profiles. Static versus dynamic content is
  a stated property of each pattern (Loop Grid rule, v4 section 8.5).
- Verify: every catalogue entry validates against the pattern shape;
  no entry locks content into CSS or uses the HTML widget.

### [x] E5. Decision confidence rules
- Evidence: Done 2026-12-10 (LV): rule table in `schemas/README.md` E5 implemented as `mapper.deriveConfidence()` over recorded inputs (coverage, traceability, target availability, classification, relied-on conflict); target-unverified caps at Medium, partial/absence/untraceable/Low-classification/conflict force Low with generic-structure consequence. E5 test derives every table row.
- Define how decision confidence is derived: profile coverage (full
  versus partial), capability traceability, target availability
  (verified, declared, unverified, known-absent), classification
  confidence from capture, and conflict presence. Low confidence has
  a defined consequence (generic container structure preferred, v4
  section 8.5), not just a label.
- Verify: rule table documented; fabricated decisions at each
  confidence level derive the documented level and consequence.

## Group F - Native-first mapping engine (v4 8.4, 8.5, 8.6)

### [x] F1. Six-step decision process implemented
- Evidence: Done 2026-12-10 (LV): every mapped component runs the six 8.4 checks as recorded steps (pass/fail/not-applicable-with-reason/gap, never silently skipped); existing native lines and gap records unchanged in shape, now explained by the decision record. F1 test over hero/card/form/nav fixtures. A2 baseline regenerated deliberately: widget choices identical, diffs are decision/mapping_ref/pattern_name/confidence keys, evidence-derived reasons (F8), hero pattern capability/limits, and decision summaries in the snapshot.
- The mapper runs the v4 section 8.4 process per component as recorded
  steps: native control check, control combination check, container
  reconstruction check, third-party dependency check, Custom CSS gap
  check, final mapping decision. Steps that do not apply say why;
  no step is silently skipped. Existing native lines and gap records
  keep working, now explained by the decision record.
- Verify: fabricated hero, card, form and nav components produce
  six-step records; A2 baseline diffs are deliberate and reviewed.

### [x] F2. Candidate generation beyond the type table
- Evidence: Done 2026-12-10 (LV): `generateCandidates()` from tag/role/structure/children/interaction/repeated/media/text-shape signals against the pack, type table as one signal; specialized widgets need two independent signals. F2 test: one fabricated component per 8.6 row plus accordion/toggle, icon box, image box, counter, gallery, testimonial, call to action, price list, social icons, search form, breadcrumbs/product absence; no chosen widget outside the whitelist, never html or a shared stack.
- Widget candidates are generated from captured evidence (tag, role,
  structure, children, interaction inventory, repeated patterns,
  media type) against the capability index, not only from the
  12-entry type table. The v4 section 8.6 examples become testable
  decisions: tabs, accordion/toggle, pricing table, slider/carousel,
  icon box, image box, counter, gallery, testimonial, call to action,
  price list, social icons, search form, breadcrumbs absence, CMS or
  product listing. Capture classification limits are stated honestly:
  a pattern capture cannot distinguish is decided at lower confidence
  or as a container pattern, never guessed into a specialized widget.
- Verify: one fabricated component per 8.6 row produces the documented
  decision or the documented honest fallback; no candidate outside the
  whitelist is ever chosen.

### [x] F3. Low-confidence generic fallback
- Evidence: Done 2026-12-10 (LV): ambiguous generic/unknown-interactive and single-weak-signal components decide generic-content-stack with rejected specialized candidate and `evidence_needed` recorded; Low classification with indirect evidence also routes generic. F3 test contrasts weak tabs (container) with strong tabs (tabs widget).
- When classification or capability confidence is low, the engine
  prefers a clear Container plus Heading/Text/Image/Button structure
  over an incorrect specialized widget (v4 section 8.5), and records
  what evidence would have raised confidence.
- Verify: ambiguous fabricated components (generic div soup, unknown
  interactive element) decide generic with the reason recorded;
  high-confidence equivalents still decide specialized.

### [x] F4. Container reconstruction rules
- Evidence: Done 2026-12-10 (LV): `containerReconstruction()` keep/drop decisions name owning properties (background, positioning, width/max-width, overflow, display/gap shared layout, padding/margin, border/radius/shadow) from Measured styles; single-child wrappers owning nothing decide drop-wrapper. F4 test covers drop, background keep, layout keep, overflow/position keep.
- Container decisions follow v4 section 8.5 as checks, not habits:
  containers for layout, widgets for content/behaviour, no meaningless
  wrappers, parent kept when it owns background, positioning, width,
  overflow or shared layout. Wrapper-keeping and wrapper-dropping
  decisions name the owning property evidence.
- Verify: fabricated nested wrappers with and without owning
  properties produce the documented keep/drop decisions.

### [x] F5. Static versus dynamic content rule
- Evidence: Done 2026-12-10 (LV): static card grids decide card-grid with loop-grid rejected by name; dynamic-query evidence decides loop-grid/loop-carousel with template user task; ambiguous listings decide container with loop rejected and dynamism `ambiguous`; product listings route through C10 absence records even with dynamic flags. F5 test covers all four.
- Static card grids and repeated static blocks decide container/grid/
  flex structures, never Loop Grid. Loop Grid or Loop Carousel is
  recommended only with dynamic CMS/product query evidence, and the
  evidence (or its absence) is recorded. Product-listing components
  route through the C10 absence records honestly.
- Verify: static grid fixture decides container pattern; fabricated
  dynamic listing decides Loop with evidence named; ambiguous listing
  decides neither silently.

### [x] F6. Form, navigation and mega-menu decision rules
- Evidence: Done 2026-12-10 (LV): form decisions carry target status (unverified flag by default, declared present, Pro declared absent routes to addon-discussion with justification reference) and backend as a separate user task; conditional-logic evidence earns the addon discussion; nav records the real WordPress menu task; mega-menu unverified decides documented nested-menu-approximation citing open-state evidence, verified-available decides mega-menu. Full target model/gating remains Groups H-J, addon justification record Group K.
- Form decisions require a verified form widget path for the target
  (Pro Form, documented addon, or explicit unverified flag) and keep
  backend configuration as a separate user task in the record.
  Navigation decisions use a real WordPress menu equivalent; mega-menu
  decisions choose between verified native/addon capability and the
  documented nested approximation, with open-state evidence from
  Phase 2 cited where present.
- Verify: form, nav and mega-menu fabricated cases produce records
  covering target support, backend task and approximation honesty.

### [x] F7. Decision records stored in the Blueprint
- Evidence: Done 2026-12-10 (LV): `mapper.map()` writes `blueprint.mapping_decisions` recorded records (pack version, target status, decision count) plus per-element `mapping_ref`; raw capture fields byte-identical after mapping (asserted). Schema placeholder-or-recorded union additive under 1.0; service-worker validator accepts recorded shape, rejects malformed decisions (incl. html widget) so a corrupt payload cannot overwrite a prior capture; placeholder Blueprints still validate. F7 test covers schema + storage validation.
- Mapping runs write `mapping_decisions` as real records (E1 shape)
  plus a per-component mapping reference, replacing the derived
  placeholder, with pack version and target status attached. Raw
  capture fields are never rewritten by mapping. Service-worker
  storage validation accepts the new shape and rejects malformed
  decision records without losing the prior capture.
- Verify: schema validation over mapped fabricated Blueprints;
  malformed decision payload rejected with prior capture kept;
  placeholder-shape Blueprints still validate.

### [x] F8. Reasons derived from evidence
- Evidence: Done 2026-12-10 (LV): why-chosen text generated from the decision record (captured signals, profile capability claim, first rejected alternative, confidence + target flag); canned REASONS remain only as labelled generic explanation when no component evidence exists. F8 test: two headings produce reasons citing their different text/tag, no invented evidence, loop-grid rejection cited on card grid, no em/en dashes.
- The why-chosen text is generated from the decision record (source
  evidence, capability reference, rejected alternative, confidence),
  replacing canned per-widget strings as the primary reason. Canned
  text may remain only as a labelled generic explanation where no
  component evidence exists.
- Verify: two different components mapping to the same widget produce
  reasons citing their different evidence; no reason claims evidence
  the capture does not contain.

## Group G - Property-to-control matching depth (native before CSS)

### [x] G1. Property map coverage audit and expansion
- Evidence: Done 2026-12-10 (LV): audit fixture `tests/capture/property-matching-audit.json` over 125 recommendable widgets x 34 captured properties: native 360/gap 3890 before (8-widget PROP_MAPS, Advanced margin/padding only), native 2030/gap 2220 after, container 16/34; `mapper.propertyMatchingAudit()` recomputes and deep-compares. Expansion: corrected image object-fit/object-position hyphen ids and nav menu_ ids, typography groups for specialized widgets, generic lone-group typography/color/alignment/gap/opacity, single-function filter, button gradient assigned to verified gradient controls instead of a gap. Every route control id asserted present in its pack record; transform/clip-path/backdrop/overflow stay non-native. A2 baseline regenerated deliberately: widget choices identical, diffs are target ask-and-label line, Pro/Theme Builder flags, control ids on native lines, and new native text-shadow/form/nav assignments.
- Audit `PROP_MAPS` and container lines against the E3 coverage index:
  which captured properties, on which widgets, currently fall to gap
  CSS although a native control exists. Expand matching only where
  the control id is verified in the pack record; every expansion is a
  tested mapping, not a guess.
- Verify: audit report counts native versus gap outcomes per widget
  before and after; expanded matches assert the control id exists in
  the pack record.

### [x] G2. Advanced and shared stack matching
- Evidence: Done 2026-12-10 (LV): shared Advanced matching for margin/padding/background/border/radius/shadow/width (custom width)/position (absolute/fixed)/z-index/visibility with flavour record per element (wrapper selector, widget-container selector > .elementor-widget-container, subset-239 and none not assumed, no Advanced route for global/common-base). Pro-only families (Custom CSS, Motion Effects, Transform, Attributes, Sticky, entrance animation) flagged target-dependent; custom_css availability recorded per element. G2 test covers wrapper/widget-container/none/subset and sticky flag.
- Margin, padding, background, border, shadow, transform, motion,
  sticky, visibility and Custom CSS availability are matched through
  the shared Advanced stack with the widget's selector-target flavour
  respected, including the subset-239 and none flavours. Pro-only
  Advanced controls are flagged as target-dependent (Group J), not
  assumed present.
- Verify: fabricated components on wrapper, widget-container and none
  flavour widgets produce flavour-correct records; Pro-only controls
  carry the target flag.

### [x] G3. Responsive control verification against breakpoint records
- Evidence: Done 2026-12-10 (LV): responsive_decisions cite control id, pack responsive evidence, mode status (baseline-enabled/baseline-disabled/target-declared/target-declared-disabled) and baseline_status unverified-for-target; baseline-disabled lines are conditional wording only, declared-disabled devices emit no native line and become gap records. Phase 2 elementor_mappings consumed read-only as responsive_context (scoped-media-query count, css_generated false), byte-identical after mapping (G3 test).
- Responsive native settings are emitted only for controls verified
  responsive in the pack and device modes whose status is known:
  baseline-enabled, baseline-disabled, target-declared or
  target-detected. Phase 2 mapping records
  (`baseline_status: "unverified-for-target"`, scoped-media-query
  recommendations with `css_generated: false`) are consumed as
  decision context, not overwritten.
- Verify: responsive decisions cite control responsive evidence and
  mode status; a disabled-in-baseline mode is never instructed as
  confirmed.

### [x] G4. Gap classification records
- Evidence: Done 2026-12-10 (LV): every gap carries classification {kind, property, value, evidence, why_native_cannot, limitation_reference or null, native_check, decision_step 5, css_scope, target_dependence custom-css, duplicate_reason}; existing gap CSS text unchanged, prompt gap line gains classification reference. G4 test covers gradient text, multi-layer shadow, elliptical radius, backdrop filter, clip path, pseudo decoration, clamp typography, hover/focus; no fixture gap lacks a native-check record.
- Every property that remains unsupported after native matching is
  recorded as a classified gap: exact property, captured value with
  evidence label, why native controls cannot cover it (limitation
  reference), and the decision step that isolated it. Phase 3 records
  gaps; Phase 4 generates and validates the CSS. Existing gap CSS
  blocks gain the classification reference without changing their
  content in this phase.
- Verify: gap records exist for the known gap kinds (gradient text,
  multi-layer shadow, elliptical radius, backdrop filter, clip path,
  pseudo decoration, clamp typography, hover/focus); no gap exists
  without a native-check record behind it.

### [x] G5. Duplicate CSS prevention check
- Evidence: Done 2026-12-10 (LV): duplicateCssCheck over property_assignments versus gap CSS declarations; fabricated undocumented duplicate fails with Group L QA wording, clamp/hover-focus/responsive/pseudo overlaps documented with reasons. All fabricated Blueprint mappings pass with duplicate_css_failures 0; decision records carry the check (G5 test).
- A check proves no property is both assigned to a native control and
  emitted in gap CSS for the same element without a documented reason
  (v4 section 9.2). Violations become mapping QA failures (Group L),
  not silent output.
- Verify: fabricated duplicate is caught; clean fixture mappings pass
  with zero undocumented duplicates.

## Group H - Target environment model and ask-and-label (G8, v4 8.3)

### [x] H1. Target environment record shape designed before code
- Evidence: Done 2026-12-10 (LV): record designed first in schemas/README.md Groups G-H against v4 8.3; elementor_environment placeholder-or-recorded union in schema (additive 1.0), per-field value/source/evidence/confidence/date, unknown first-class, baseline separate unverified-for-target, drift/warnings. Produced record and placeholder both schema-validate (H1 test). Detection source reserved for Group I, not produced here.
- Design, in `schemas/README.md` first, the `elementor_environment`
  record: Elementor version, Pro version or absent, active/available
  widgets where known, experiments/features affecting availability,
  enabled breakpoints with values, registered third-party widgets
  where detectable, Custom CSS availability, Theme Builder
  availability, and for every field its source (detected, user
  declared, baseline assumed, Not Detected), evidence label,
  confidence and date. Unknown is a first-class state per field.
- Verify: design note reviewed against v4 section 8.3; each field
  traces to the section list or is removed.

### [x] H2. Ask-and-label user input
- Evidence: Done 2026-12-10 (LV): mapper.parseTargetDeclaration plain-control contract (versions, Pro present/absent/unknown, breakpoints shorthand or mode map, Custom CSS/Theme Builder, unknown default); invalid version, Pro version without Pro, out-of-order/duplicate/unknown-mode/out-of-range breakpoints, available+unavailable widget, detected-source claim all rejected whole with reasons before save; inconsistent Custom CSS without Pro kept declared with warning. Declared fields labelled user-declared/Inferred/Medium, never upgraded. Popup/pill control wiring remains Group N (scope fence).
- The user can declare the target facts they know (Elementor version,
  Pro present/absent/unknown, enabled breakpoints, Custom CSS
  availability, Theme Builder availability) through plain controls
  with unknown as the default. Declared values are labelled user
  declared, never upgraded to detected. Invalid input (unparseable
  version, impossible breakpoint set) is rejected with the recorded
  reason before save, Phase 2 ladder-input pattern.
- Verify: harness tests for valid, invalid and unknown declarations;
  declared record round-trips through storage unchanged in meaning.

### [x] H3. Target profile persistence and export snapshot
- Evidence: Done 2026-12-10 (LV, owner D7): createTargetProfileStore local persistence under pixelforge.targetProfile.v1 with save/load/clear adapter contract; invalid save keeps prior profile, corrupt stored value loads as none, clear removes and reports existed/not, each mapping snapshots the profile into blueprint.elementor_environment deep copy so later profile changes never mutate old exports (H3 test). Chrome storage wiring with stored-capture controls remains Group N.
- The declared target profile persists locally under the retention
  rules (owner decision D7), can be cleared with the stored capture
  controls, and each export snapshots the profile it used so a
  Blueprint never silently changes meaning when the profile later
  changes.
- Verify: save, reload, clear and snapshot tests; clearing removes the
  profile and says so; old exports keep their snapshot.

### [x] H4. Unverified labelling everywhere it matters
- Evidence: Done 2026-12-10 (LV): no-target mapping/prompt flags Pro widgets per block, Custom CSS blocks (element and container), Motion Effects/Pro Advanced, Theme Builder header/footer, breakpoint baseline, and Part 1 ask-and-label confirmation list stating the baseline inventory is not a live inspection; declared target wording says user-declared not detected. Per-decision target_availability is dependence-specific (H4 test, grep/output over form+nav+gap prompt).
- With no target information, every target-dependent claim in
  decisions and prompt output is flagged unverified: Pro widgets,
  Custom CSS blocks, Motion Effects, Theme Builder instructions,
  breakpoint values and enabled modes, third-party widgets. The
  baseline inventory is never presented as a live inspection of the
  destination site (v4 section 8.3), in UI, Blueprint or prompt.
- Verify: grep-level and output tests over a no-target mapping run;
  every Pro widget block and CSS block carries the flag.

### [x] H5. Baseline-versus-target comparison
- Evidence: Done 2026-12-10 (LV): compareTargetToBaseline drift records/warnings for older/newer Elementor and Pro versions, Pro absent, baseline widgets declared unavailable, breakpoint enablement/value differences, Custom CSS/Theme Builder unavailable or without Pro; baseline never adjusted. Confidence via E5 dependence availability: declared form High, no-target Medium cap, Pro-absent nav known-absent Low. Service-worker store validation rejects declared fields claiming Source evidence (H5 test). Full recommendation gating remains Group J.
- When target facts exist, the engine compares them with the baseline
  pack environment and records drift: version differences, widgets in
  baseline but declared absent, breakpoints enabled in one and not
  the other, Custom CSS present or absent. Drift lowers or raises
  decision confidence per E5 and produces plain-language warnings,
  never silent adjustment of baseline data.
- Verify: fabricated older, newer and no-Pro targets produce the
  documented drift records and confidence effects.


## Group I - Target detection strategy (Q7, Q8, v4 8.3)

### [x] I1. Browser-visible signal inventory
- Evidence: Done 2026-12-10 (LV): `docs/target-detection.md` inventory S1-S10 plus excluded signals, prove/suggest/cannot-prove per signal, mirrored as `mapper.SIGNAL_INVENTORY`; every claim fixture-tested or marked untested (real-site shapes, Atomic classes, generated-CSS media shapes); Atomic slug table re-read against pack whitelist in test.
- Inventory, from documentation and fixture experimentation only,
  which target facts a browser extension can honestly observe on a
  page the user designates and opens themselves: rendered Elementor
  markup and classes, generated CSS file references, breakpoint media
  queries in served stylesheets, widget wrapper classes present on
  that page. For each signal: what it proves, what it merely suggests,
  and what it cannot prove (full widget registry, admin settings,
  experiments, licence state). No signal is collected from any page
  the user did not designate.
- Verify: inventory document with prove/suggest/cannot-prove per
  signal; every claim tested against a local fixture page or marked
  untested.

### [x] I2. Detection scope decision implemented as designed
- Evidence: Done 2026-12-10 (LV, owner D2): `mapper.readTargetSignals()` passive allowlist reader (markup data attributes, asset URLs with query stripped except ver hint, generator meta, body classes, loaded-sheet media texts); requires designated + user_gesture or reads nothing and degrades to ask-and-label; classic/non-Elementor/ambiguous fixtures produce detected/not-detected/ambiguous; network_calls and synthetic_clicks recorded 0 and reader source asserted free of fetch/click/cookie machinery; privacy traps in classic fixture never enter the record. Popup/pill gesture wiring remains Group N.
- Implement only the detection scope the owner approves (owner
  decision D2): ask-and-label only, or ask-and-label plus
  user-designated-page signal reading. Whatever is built runs on a
  user gesture, reads environment facts only, never logs in, never
  clicks through admin, never reads form values or secrets, and
  degrades to ask-and-label with the reason recorded when signals are
  absent or ambiguous.
- Verify: fixture target pages (Elementor-like markup, non-Elementor
  page, ambiguous page) produce detected, Not Detected and ambiguous
  records respectively; no network call and no synthetic click in the
  detection path, asserted by test.

### [x] I3. Precedence: detected, declared, baseline
- Evidence: Done 2026-12-10 (LV): `mapper.mergeTargetSources()` keeps declared/detected/export sources per field with conflicts[] naming winning/losing sources; detected presence wins (Pro, Theme Builder, editor mode, observed widget), suggestions (version hint, media widths) never overwrite declarations, detection never proves absence; decisions cite winning source via support_sources and conflict caps confidence at Medium.
- Define and implement precedence when sources disagree: detected
  evidence, user declaration and baseline assumption are kept as
  separate field sources with the conflict shown, never merged into
  one silent value. The decision engine states which source each
  availability claim rests on.
- Verify: conflicting fabricated sources produce conflict records and
  decisions citing the winning source with the loser still visible.

### [x] I4. Widget registry honesty
- Evidence: Done 2026-12-10 (LV): `mapper.widgetAvailability()` observed/declared-available/export-provided/declared-unavailable/absent-from-provided-export/not-detected are distinct; not observed is never absent; full registry only from user-provided slug-list export (validated, capped, labelled user-provided-export/Inferred/Medium, format and privacy limits in schemas/README); unknown-origin observed widgets labelled third-party-or-newer, never assumed installed.
- State and enforce what availability claims are allowed: a widget
  observed rendered on a designated page is available there; a widget
  not observed is Not Detected, not absent; the full registry is
  claimed only from a user-provided export if that route is approved,
  with its format and privacy limits documented. Third-party widgets
  follow the same rule.
- Verify: decision tests show observed, not-observed and
  export-provided widgets labelled distinctly; no test or output
  claims a full registry from page signals alone.

### [x] I5. Experiments, breakpoints and feature detection limits
- Evidence: Done 2026-12-10 (LV): editor_mode field (declared atomic/classic, detected atomic/classic/mixed-observed, unknown labels classic assumption unverified); breakpoints suggestion-only from generated-CSS media widths, enablement declare-or-unknown; Custom CSS has no detection path and stays declared/unknown; Theme Builder location suggests availability, absence Not Detected; experiments other than Atomic markup declare-or-unknown. Classic/atomic/mixed/unknown fixtures asserted.
- Atomic editor state, enabled breakpoints, Custom CSS and Theme
  Builder availability each get a detection-or-declare path with its
  limits stated: what page evidence can show (for example atomic
  markup classes, media queries in generated CSS), what only the user
  can declare, and the safe default when unknown (classic assumption
  labelled unverified, atomic target warned, never silently planned
  for).
- Verify: fixture pages with classic and atomic-style markup produce
  the documented records; unknown states stay unknown in decisions.

### [x] I6. Q7 and Q8 partial answers recorded
- Evidence: Done 2026-12-10 (LV): Q7/Q8 restated in `docs/phase-3-closeout.md` draft (Groups A-J scope stated, K-P pending): what fixture evidence proved, what remains open, D8 Chrome session and Phase 7 evidence needed to close; neither marked solved.
- Restate open questions Q7 and Q8 with what this phase proved, what
  remains open, and what would close them (target-site export route,
  Phase 7 real-site evidence). Neither is marked solved without test
  evidence (v4 section 43).
- Verify: written restatement in the Phase 3 close-out draft; claims
  trace to I1-I5 items.

## Group J - Availability-aware recommendations

### [x] J1. Pro widget gating
- Evidence: Done 2026-12-10 (LV): `availabilityGateFor()` plus `PRO_FREE_ALTERNATIVES` on every candidate; Pro present declared/detected proceeds labelled, unknown proceeds only flagged with fallback named in decision, reason and prompt, Pro absent or widget declared-unavailable/export-absent reroutes to free alternative, container pattern (new menu-link-list pattern for nav/mega) or addon discussion with trade-off recorded and known-absent/Low honesty. Form/nav present/absent/unknown/detected asserted. A2 baseline regenerated deliberately: choices identical, diffs are target ask line (editor mode/fallback/scoped-media-query) and form/nav fallback wording.
- A Pro widget decision checks target Pro status: verified or declared
  present (proceed, labelled), declared absent (choose the documented
  free alternative, container pattern or addon path, with the trade-off
  recorded), unknown (proceed only with the unverified flag and the
  fallback named). Form and nav-menu decisions follow F6 under the
  same gate.
- Verify: the same fabricated form/nav components under present,
  absent and unknown targets produce the three documented outcomes.

### [x] J2. Custom CSS availability gating
- Evidence: Done 2026-12-10 (LV): every gap classification carries `custom_css_gate` with native approximation per gap kind and addon alternative; declared available proceeds labelled, unknown flagged with approximation, declared unavailable or Pro-absent records gap-unfillable-by-custom-css and prompt shows reference-only CSS with no paste instruction into a missing control. Gradient-text three states asserted in records and prompt.
- Gap decisions check Custom CSS availability (Pro control): available,
  declared absent (gap recorded as unfillable by Custom CSS with the
  native approximation or addon alternative named), or unknown
  (flagged). No export instructs pasting CSS into a control the target
  is known not to have.
- Verify: gradient-text component under the three target states
  produces the documented records; prompt wording matches each state.

### [x] J3. Breakpoint enablement gating
- Evidence: Done 2026-12-10 (LV): responsive decisions carry gate {mode_state, source, user_task}; declared modes instructed plainly, baseline-only and detected-suggested modes flagged conditional with enable-or-confirm user task, declared-disabled emits no native line; `enabled_breakpoints_complete` makes omitted modes declared disabled (tablet-only target asserted: no unflagged laptop/mobile-extra/mobile instruction); enabling declaration changes the record, never baseline data; Phase 2 scoped-media-query validity stated in records, user tasks and prompt.
- Responsive native instructions name only device modes the target is
  known or declared to have enabled, or flag the mode as
  baseline-only with the enablement step stated as a user task.
  Phase 2 scoped-media-query recommendations remain valid regardless
  of mode enablement and say so.
- Verify: tablet-only target produces no unflagged laptop or
  mobile-extra instruction; enabling declaration changes the record,
  not the baseline data.

### [x] J4. Third-party and absence-record gating
- Evidence: Done 2026-12-10 (LV): mega-menu, conditional-form, product-listing, breadcrumbs and no-Pro form decisions carry `dependency_record` {needed, why_native_cannot, fallback, assumed_installed:false, source} mirrored on addon justification and surfaced in prompt; category first with brands as examples only (D5); one-addon-pack consistency remains Group K.
- Decisions needing a third-party widget or a C10 absence-record widget
  state the dependency explicitly: what is needed, why native cannot
  cover it, and the no-dependency fallback. Nothing third-party is
  assumed installed.
- Verify: fabricated mega-menu, conditional-form and product-listing
  cases carry dependency records with fallbacks; no decision assumes
  an addon silently.

### [x] J5. Atomic target warning
- Evidence: Done 2026-12-10 (LV): declared/detected/mixed Atomic produces atomic_warning on target record, mapping_decisions, decisions and prompt (classic plan, mismatch limitation, no Atomic widget recommended, no setting change recommended, baseline Atomic provenance cited as history only); classic declared/observed produces none; unknown labels classic assumption unverified. Asserted in records and prompt, including no enable/disable instruction wording.
- If target evidence or declaration indicates the Atomic editor, the
  export warns that PixelForge plans classic containers and widgets,
  records the mismatch as a limitation, and does not recommend Atomic
  widgets. The baseline pack's own atomic-experiment provenance is
  cited correctly and never confused with the target state.
- Verify: atomic-declared and atomic-detected fixture targets produce
  the warning; classic targets produce none.

## Group K - Addon recommendation rules (v4 8.4 step 4, 8.5, 8.6)

### [x] K1. Justification requirement and record shape
- Evidence: Done 2026-12-10 (LV): addon_justification is a structured catalogue record (gap, feature, category, trigger evidence, native_checks_failed with step refs, dependency cost, no-addon fallback, assumed_installed false, evidence/confidence/source, pack_consistency); validateAddonJustification rejects missing trigger/native-failure/catalogue/cost/fallback, assumed-installed and non-example-only brands; builder returns null rather than emitting unjustified. K1 test in tests/capture/phase3-groups-k-l.test.js (13 K/L tests).
- An addon recommendation exists only as a structured record: the
  exact capability gap, the native checks that failed (decision step
  references), the feature the addon is needed for, the dependency
  cost stated plainly, and the no-addon fallback. A recommendation
  without a failed native check behind it cannot be emitted.
- Verify: fabricated unjustified recommendation is rejected by test;
  justified ones carry every field.

### [x] K2. Addon catalogue, minimal and evidence-based
- Evidence: Done 2026-12-10 (LV): mapper.ADDON_CATALOGUE 7 entries only (mega-menu-panel, conditional-form-logic, form/search/login-without-pro, slider-beyond-native, absence-widget), each trigger + native failure + category-first + cost + fallback; brands only the two pre-existing example sets, example-only/unverified, other entries none, no pricing/install/compatibility claims. Old limitation-regex form note removed (grep-asserted); conditional fires only on captured conditional evidence. Mega header prompt note rebuilt brand-free, traced to justified record.
- Catalogue the only situations where recommendations may fire
  (true mega menu behaviour, conditional form logic, slider behaviour
  beyond native widgets, and any further case the decision corpus
  proves), each with trigger evidence required, category-first wording
  and named examples only as examples (owner decision D5). The two
  current hard-coded notes (form conditional logic, mega menu) are
  rebuilt on this catalogue or removed.
- Verify: catalogue entries each cite trigger evidence and a native
  failure; the old regex-triggered form note no longer fires without
  captured conditional evidence.

### [x] K3. One-addon-pack consistency
- Evidence: Done 2026-12-10 (LV): applyAddonPackConsistency over the page; elementor-addon-pack entries share primary-addon-pack slot (mega+slider one slot asserted), dedicated categories take own slot only with recorded no-single-verified-pack reason (mega+conditional-form justified two slots asserted); mapping_decisions.addon_summary + plan.addon_summary summarise count/slots/one_pack_consistent.
- Across a page, recommendations prefer one addon pack consistently;
  a second pack is recommended only with a recorded reason the first
  cannot cover the gap. Dependency count is summarised in the
  decision records and prompt.
- Verify: fabricated page needing mega menu plus conditional form
  produces one-pack or justified two-pack records, never two silent
  packs.

### [x] K4. No default recommendations
- Evidence: Done 2026-12-10 (LV): clean fabricated page and plain-form page yield zero recommendations, addon_summary.native_coverage_sufficient true, prompt states native coverage was sufficient; grep-level test finds no brand name outside justified blocks/summary.
- A page whose components all map natively produces zero addon
  recommendations, and the export says native coverage was sufficient
  instead of inserting marketing. Addon text never appears in
  decisions that did not pass through K1.
- Verify: clean fabricated page yields zero recommendations; grep-level
  test over prompt output for addon names outside justified blocks.

### [x] K5. Recommendation surfacing in existing prompt
- Evidence: Done 2026-12-10 (LV): justified records print in element block (category, gap, cost, fallback, examples-only disclaimer, pack slot) and page dependency summary in limitations part, both traced to K1 records (feature/gap text asserted from records); em/en dash absence asserted. A2 baseline regenerated deliberately: choices identical, diffs are Mapping QA counts line, addon-none line, and removal of the old regex form note.
- Justified recommendations appear in the relevant widget block and in
  a page-level dependency summary with gap, feature and fallback, in
  the current prompt structure (19-part restructure stays Phase 6).
- Verify: prompt tests assert summary and per-block text trace to K1
  records; em/en dash sanitization still holds.

## Group L - Elementor mapping QA (G11 remainder, v4 24.3)

### [x] L1. Mapping QA checks implemented
- Evidence: Done 2026-12-10 (LV): mapper.mappingQaChecks 10-check mapping family in capture_qa (widget exists in pack, no blacklisted/shared/Atomic, target availability or unverified+fallback+source, native preferred incl. G5 duplicates, selector scope/flavour, content editable, addon justified, pack consistency, claims traceable, confidence within E5 cap); runs at mapping time, refreshes on re-map after target change (asserted), NA when mapping not run. Clean mapping passes; each check trips on corrupted counterpart (14 corruption cases).
- `capture_qa` gains the mapping family, each check pass, fail or
  not-applicable with detail: every recommended widget exists in the
  selected pack version; every recommendation is available in the
  target or marked unverified; native settings preferred over CSS
  (G5 duplicate check included); CSS gaps scoped to the correct
  selector target; content fields editable (no content in CSS);
  addon recommendations justified (K1). Checks run at mapping time
  and refresh when target facts change.
- Verify: clean fabricated mapping passes; each check trips on its
  deliberately corrupted counterpart.

### [x] L2. Failures mirrored, never hidden
- Evidence: Done 2026-12-10 (LV): mapping failures mirror into limitations (Mapping QA: prefix) and confidence_summary.not_detected (kind mapping-qa); prompt limitations part shows mapping counts separately and keeps failure lines; capture-QA refresh preserves mapping checks/mirrors (capture-qa.js + byte-identical capture.js copy); fixing input and re-running prunes stale mirrors (asserted).
- Mapping QA failures appear in limitations and the confidence summary
  exactly like capture and responsive failures (Phase 1/2 pattern),
  and the prompt limitations part keeps the counts visible.
- Verify: corrupted mapping run shows failures in all three places;
  fixing the input prunes stale failures on re-run.

### [x] L3. Decision regression corpus
- Evidence: Done 2026-12-10 (LV): tests/capture/decision-regression-corpus.json 28 fabricated cases (8.6 rows, partial, absence, Pro present/absent/unknown gating, low-confidence/weak-signal) with per-case reason and expected decision; corpus test green, tampered expectation trips.
- A corpus of fabricated components covering the 8.6 rows, partial
  widgets, absence records, Pro gating states and low-confidence
  cases, with expected decisions stored as fixtures. Engine changes
  that alter a decision fail the corpus until the expectation is
  updated on purpose with the reason recorded.
- Verify: corpus test green; deliberate engine change in a temp copy
  trips it.

### [x] L4. Schema validation over decision shapes
- Evidence: Done 2026-12-10 (LV): schema addonJustification/dependencyRecord defs, mapping QA group, full availability status set, pack_version required string per decision and record, availability source required, additive under 1.0; placeholder and valid K/L records validate, no-pack-version/no-source/unjustified-addon rejected by schema and by service-worker store validator (asserted).
- Blueprint schema contract for `elementor_environment` and
  `mapping_decisions` inner shapes (H1/E1 designs), additive under
  schema_version "1.0", placeholders and old shapes still validating,
  malformed records rejected (decision without pack version,
  availability claimed without source, addon without justification).
- Verify: schema parses; valid and malformed fabricated Blueprints
  validate and reject as documented.

## Group M - Prompt knowledge honesty (interim, before Phase 6)

### [x] M1. Capability and limitation traceability in widget blocks
- Evidence: Done 2026-12-10 (LV): every element/container block carries a Knowledge source line (pack record slug or pattern/container profile, pack version, behaviour coverage full/partial, evidence sources, last validation, decision confidence/evidence); capability line traced to profile, each limitation carries its source. Partial block warns profile incomplete; absence block names known-absence record, capability Not Detected, no fabricated profile. M5 scanner caught rerouted decision labels (form-addon-discussion, container) claiming pack records; source lines now trace to the original record or container profile and state the label has no pack record. M1 tests in tests/capture/phase3-groups-m-n.test.js.
- Widget blocks state capability and limits from profile records with
  their source (pack version, coverage full or partial), replacing
  bare condensed text. Partial-coverage and absence-record decisions
  say so in the block.
- Verify: prompt tests assert source lines; partial widget block
  carries its status.

### [x] M2. Unverified target flags in output
- Evidence: Done 2026-12-10 (LV): same Blueprint under unknown/declared/detected targets produces three wordings for Pro widget, Custom CSS, Theme Builder and breakpoints; flags lost only with declared/detected source named, Custom CSS never claimed detected (no detection path), declared breakpoints govern with baseline modes not declared staying unverified, declared-disabled mode flagged in mapping lines, Motion Effects wording follows detected/declared/absent support. M2 test with designated-page detection fixture.
- Pro widgets, Custom CSS blocks, Motion Effects, Theme Builder
  instructions and breakpoint instructions carry the H4 unverified
  flag in the prompt when target facts are unknown, and lose it only
  when detected or declared evidence supports the claim, with the
  source named.
- Verify: same Blueprint exported under unknown, declared and
  detected targets produces the three documented wordings.

### [x] M3. Pack identity and baseline provenance in setup
- Evidence: Done 2026-12-10 (LV): Part 1 setup states Knowledge Pack version + pack schema (separate from extension version), baseline environment observed (Elementor/Pro/WordPress/PHP/theme, dump date), baseline facts unverified for target and not target settings, plain ask-to-confirm target versions when unknown (removed per-version once declared); no baseline-as-target claim (asserted). M3 test.
- The global setup part states the Knowledge Pack version, baseline
  environment (Elementor and Pro versions observed) and the sentence
  that baseline facts are unverified for the target until target
  evidence exists. It asks the user to confirm target versions when
  unknown (v4 section 8.3 fallback), in plain language.
- Verify: prompt test asserts identity, provenance and ask-to-confirm
  lines; no line presents baseline values as target settings.

### [x] M4. Decision summary in existing structure
- Evidence: Done 2026-12-10 (LV): mapping summary inside existing limitations part (decisions + confidence counts, widgets chosen with confidence, container patterns, addon dependency count, classified CSS gaps, unverified and known-absent decision counts), every count recomputed from decision records in test; no 19-part structure. A2 baseline regenerated deliberately: widget choices and mapped records identical, prompt diffs exactly M1-M4 lines (source/capability/limitation-source/summary/identity/provenance/ask/baseline-wording).
- A mapping summary in the current prompt structure: widgets chosen
  with confidence, container patterns used, addon dependencies with
  justification, gaps left to CSS, unverified items count. This is
  interim honesty inside today's structure, not the Phase 6 19-part
  export.
- Verify: summary counts recomputable from decision records in test.

### [x] M5. No invented widget or setting, proven by test
- Evidence: Done 2026-12-10 (LV): output scanner over all 28 L3 corpus prompts asserts every named widget slug exists in pack whitelist or absence records, every parenthesised native control id exists in that block widget/container/Advanced record (device suffix stripped), HTML widget never recommended; injecting invented widget, invented control and html into temp copies each trip it. Scanner scope stated in test. M5 test; em/en dash absence asserted across M prompts.
- An output-level test scans generated prompts over the L3 corpus and
  asserts every widget named exists in the pack whitelist or absence
  records, every control id named exists in that widget's record, and
  the HTML widget is never recommended.
- Verify: test green on the corpus; injecting an invented widget name
  into a temp prompt copy trips it.

## Group N - Interface wiring

### [x] N1. Popup target environment controls
- Evidence: Done 2026-12-10 (LV): popup Target Elementor site section (versions, Pro present/absent/unknown, Custom CSS, Theme Builder, editor mode, breakpoints text + completeness, all unknown defaults), shared target-ui.js declaration shaping, mapper.parseTargetDeclaration validation with invalid input rejected with reasons before save, one-line known/declared/unverified summary, Save/Clear Target Profile, Read Target Signals designating the active tab page on the user gesture (passive reader only, no click/submit/login/value reading), prompt export with stored snapshot; capture/export work with target entirely unknown. N1 harness test; popup rendering LV pending D8 Chrome protocol, not CV.
- Popup gains the H2 declaration controls with unknown defaults, plain
  labels, invalid-input rejection with reason, and a one-line summary
  of what is known, declared or unverified. Existing capture and
  export flows keep working with the target left entirely unknown.
- Verify: harness tests for declaration flow and summary wording;
  popup rendering itself recorded as pending Chrome protocol, LV not
  CV.

### [x] N2. Pill bar parity
- Evidence: Done 2026-12-10 (LV): pill shows identical target summary line via PF_GET_TARGET_PROFILE plus popup-only editing stated in the summary itself, Read Target Signals button designates the pill page, export uses same target-ui exportOptions snapshot as popup; parity test over same fabricated capture/profile: identical elementor_environment snapshot, target status and prompt text apart from generation time, snapshot isolation asserted. Real pill rendering LV pending D8.
- The pill bar shows the same target summary state (known, declared,
  unverified) and exports with the same snapshot rules as the popup;
  declaration editing may stay popup-only if the pill summary says
  where to change it. Parity differences are documented, not silent.
- Verify: parity test between popup and pill export records over the
  same fabricated capture and target profile.

### [x] N3. Service-worker storage and message contract
- Evidence: Done 2026-12-10 (LV): service-worker PF_GET/SAVE/CLEAR_TARGET_PROFILE + PF_SAVE_TARGET_DETECTION contract over chrome.storage.local pixelforge.targetProfile.v1; target-ui validation (declared never upgraded, detected presence-only evidence, baseline unverified-for-target, detection requires designation+gesture, network/synthetic clicks zero) rejects corrupt profile/detection whole with prior kept; valid round-trip unchanged; clear removes and says so, second clear honest; malformed decision payload still rejected on capture store with prior capture kept. N3 vm harness test.
- Target profile and decision records are validated on store (Phase 1
  B6 and Phase 2 O4 pattern extended to Group L shapes); corrupt
  payloads are rejected with the prior capture and profile kept.
- Verify: invalid payload tests for profile and decisions; valid
  round-trip unchanged in meaning.

### [x] N4. README knowledge documentation
- Evidence: Done 2026-12-10 (LV): extension/README.md gains decision-engine/addon/QA/prompt-honesty and target declaration/detection sections (pack identity kp-e4.4.3-pro4.4.2-20261210-76ff1bd287d4, baseline unverified, declaration controls, designated-page detection limits, storage key and clear control, one-addon-pack justified rule, pill parity, LV not Chrome-verified), target-ui.js file row, popup/pill/SW rows updated, test count 412. N4 test asserts statements trace and Phase 6/plugin not claimed built.
- Extension README updated: Knowledge Pack identity and baseline
  meaning, target declaration and detection scope as built, unverified
  labelling, addon justification rule, LV/CV status honest. No
  feature described that this phase did not build.
- Verify: every README statement traces to implemented behaviour.

### [x] N5. Permissions untouched unless owner-approved
- Evidence: Done 2026-12-10 (LV): manifest untouched, permissions activeTab/debugger/scripting/storage (storage already granted covers target profile, detection uses existing scripting/activeTab), host permissions unchanged, version 0.0.2 / version_name 0.0.02 asserted by N5 test; debugger-as-optional stays Phase 8.
- No manifest permission change in this phase by default; target
  detection as approved in D2 works, or degrades honestly, under
  today's permissions. The debugger-as-optional review stays Phase 8
  (G12 flags 1-2).
- Verify: manifest diff empty, or every change names the owner
  decision that approved it; version still 0.0.02.

## Group O - Privacy and provenance safety

### [x] O1. No licensed code or copied text in knowledge data
- Evidence: Done 2026-12-10 (LV): repeatable read-only scan `tools/scan-knowledge-provenance.js` over 22 files (17 runtime knowledge files incl. hand-written base, mapper.js decision/addon catalogues, Phase 3 docs and schemas/README; knowledge-pack/ and plugin/ excluded and untouched), 2,238,423 bytes, 0 findings. Rules flag PHP open tags, namespace/use/class/method declarations, PHP variable code, WordPress/Elementor API call syntax, licence/plugin headers, and quoted strings over 700 chars in knowledge data; identifier mentions (class names, setting keys, selectors, WP_Query named in a note) stay allowed facts. Injected PHP fragment, API call and long copied-prose string in temp copies each trip it; real files untouched (O1 tests). Limits stated in the tool header: no plugin source is held to diff against by design, so the scan is a tripwire, not proof of originality; behaviour/purpose originality rests on the recorded pack production method plus this scan.
- A repeatable scan over generated knowledge files, hand-written base
  and decision catalogue confirms: no plugin source fragments, no
  copied documentation prose beyond short factual identifiers (widget
  names, setting keys, selector strings, CSS classes). Behaviour and
  purpose text remains original wording.
- Verify: scan script and test green; injecting a source-like fragment
  into a temp copy trips it.

### [x] O2. Target data retention and clear behaviour
- Evidence: Done 2026-12-10 (LV, owner D7): target profile/detection stored locally only under pixelforge.targetProfile.v1, never sent (no fetch/XHR/beacon/WebSocket in target-ui/mapper/prompt-generator/capture-store; service-worker fetch is pill CSS only, popup fetches pill CSS plus deferred WordPress send, asserted). Clear Stored Capture now also removes the stored target profile and designated-page detection end to end (capture-store report target_profile_cleared, service-worker PF_CLEAR_CAPTURE incl. fallback path, popup resets target controls and says so, pill refreshes summary and says so, popup note and README updated); Clear Target Profile still removes only target data and is honest when none existed. Post-clear export snapshot is empty/unknown, pre-clear snapshot unchanged; unrelated settings and ladder kept. Recorded target URL is origin plus path (token query/fragment/userinfo stripped). O2 tests over store and service-worker harness; real Chrome clear pending D8, LV not CV.
- Declared and detected target facts follow the retention rules:
  stored locally only, cleared by the clear-capture control (or its
  documented equivalent), never sent anywhere, and excluded from
  exports except as the H3 snapshot the user chose to include.
  Token-bearing URL stripping (Phase 1 D5) applies to any target URL
  recorded.
- Verify: clear behaviour and URL stripping tests over target records;
  no network call in target handling paths, asserted by test.

### [x] O3. Privacy re-verification over new fields
- Evidence: Done 2026-12-10 (LV): marker-string tests (form value, password, cookie, token, hidden field) over declaration, detection, stored envelope, mapping_decisions, elementor_environment, capture_qa, limitations, confidence summary and generated prompt: no marker in any serialized record. Hardening found and fixed by the tests: experiment/feature keys slug-only, widget skin slug-only, generator meta and media text capped with token URLs and long opaque strings removed, store validation refuses token-bearing designated URLs, non-slug skins, query-bearing asset paths and free-text field values with prior profile kept, mapping QA detail withholds non-slug names, prompt prints form action as origin plus path only. `docs/privacy-audit.md` gains the Phase 3 per-field verdict table with known limits (path-segment credential limit as D5). LV only.
- The privacy audit (`docs/privacy-audit.md`) gains the Phase 3 fields
  (target environment, decision records, addon records): serialized
  Blueprint tests prove no form values, passwords, cookies or tokens
  can enter through declaration, detection or decision paths.
- Verify: marker-string tests over fabricated target and decision
  inputs; audit document updated with per-field verdicts.

## Group P - Validation and phase close-out

### [x] P1. Full local validation run
- Evidence: Done 2026-12-10 (LV): `node --check` on all 35 extension and tools JS files (32 extension, 3 tools), 35 pass; full suite `node --test "tests/**/*.test.js"` 423 tests, 423 pass, 0 fail (412 before Groups O-P); schema validation over fixture Blueprints incl. target, decision and mapping-QA shapes covered by the suite; distiller regeneration byte-identical to the committed runtime files (pack identity kp-e4.4.3-pro4.4.2-20261210-76ff1bd287d4, totals 130 entries and 10664/454/295 controls, every generated file under 105,000 bytes, A3 integrity and B3 fingerprint green in suite); manifest valid JSON, version 0.0.2 / version_name 0.0.02, permissions unchanged. LV only; Chrome execution is P3 pending-owner.
- `node --check` on every extension JS file; full `node --test`
  suite; schema validation over all fixture Blueprints including
  target, decision and mapping-QA shapes; distiller regeneration with
  A3 integrity and B3 fingerprint checks.
- Verify: all green, output recorded with counts (tests run/passed).

### [x] P2. Chrome protocol extended for knowledge behaviour
- Evidence: Done 2026-12-10 (LV): `docs/chrome-validation-protocol.md` extended from 46 to 59 steps in one combined owner session (D8): Steps 47-59 cover target unknown defaults, invalid declaration rejection, declared persistence as user-declared, unknown-target export wording and pack identity, declared no-Pro wording with earned addon justification, addon absent where not earned, designated-page detection on classic/non-Elementor/ambiguous/Atomic fixtures, pill parity, Clear Target Profile keeping capture, Clear Stored Capture removing the target profile, and Blueprint knowledge spot-check. Exact current button names incl. Save/Clear Target Profile and Read Target Signals From This Page, Expected result and Evidence to note per step, failure report template retained, fixture serving unchanged and target fixtures listed in the fixture index (P2 test). Not executed; execution is P3 pending-owner.
- `docs/chrome-validation-protocol.md` gains numbered steps for:
  target declaration entry and invalid rejection, unknown-target
  export wording, declared no-Pro export wording, pack identity
  visible in output, addon justification visible only where earned,
  clear-capture removing the target profile, and detection steps if
  D2 approved them. Each step has Expected result and Evidence to
  note. The protocol stays one combined owner session unless the
  owner decides otherwise (D8).
- Verify: protocol covers every Phase 3 user-visible behaviour;
  fixture serving instructions still accurate.

### [ ] P3. Execute the Chrome protocol and record LV to CV honestly
- Status: pending-owner (owner decision D8), intentionally unticked. The combined session (Phase 1 T3 Steps 1-27, Phase 2 P3 Steps 28-40, auto-menu Steps 41-46, Phase 3 Steps 47-59) has not been run; no Chrome verification is claimed and every Phase 3 module remains LV in `docs/validation-status.md`. Left exactly as Phase 1 T3 and Phase 2 P3 were left.
- Run the combined protocol in real Chrome (owner; Phase 1 T3, Phase 2
  P3 and Phase 3 steps together if the owner prefers one session).
  Record pass/fail per step with dated evidence. Failures become
  logged bugs/limitations, not quiet retries. Until this passes, every
  module remains LV.
- Verify: completed protocol with dated results; validation-status
  table updated only where evidence exists.

### [x] P4. Phase 3 pass-criteria review (v4 section 33)
- Evidence: Done 2026-12-10 (LV): `docs/phase-3-closeout.md` finalized from the A-J draft to full A-P scope; verdict per section 33 criterion (supported widget records, unverified flags, native before CSS) each met on local evidence with Chrome confirmation pending P3, limits stated, no criterion claimed on Chrome evidence. Q7/Q8 restated in full, neither marked solved (P4 test).
- Evidence review against: every recommended widget supported by a
  knowledge record; unverified target capabilities clearly flagged;
  native controls selected before CSS fallback. Each criterion cites
  fixture/Chrome evidence or is declared not yet met.
- Verify: written review in `docs/phase-3-closeout.md`; no criterion
  claimed on LV evidence alone where Chrome behaviour is the point.

### [x] P5. Gap-status update and Phase 4 handoff
- Evidence: Done 2026-12-10 (LV): close-out gap statuses trace to ticked items, audit cross-referenced not rewritten: G8 and G13 closed on local evidence, G7 and G11 remainders closed for Phase 3 scope, G18 knowledge-honesty parts partial with Phase 6 remainder, Q7/Q8 partial. Phase 4 handoff records classified gap records, selector-target evidence with verification status, availability and scoped-media-query context, decision records as contract, and open items not to absorb (P5 test).
- Update audit gap statuses for G8 and G13 (core), G7/G11 remainders
  and the G18 knowledge-honesty parts: what closed, what remains, and
  what Phase 4 inherits (classified gap records awaiting CSS
  generation and validation, selector-target evidence with
  verification status, scoped-media-query recommendations from
  Phase 2 with decision context). Restate Q7/Q8 partial answers; none
  marked solved without test evidence.
- Verify: updated statuses trace to ticked items above; audit file
  cross-referenced, not rewritten.

---

## Owner decisions needed before the marked items start

Work can begin on Groups A and B design items, but these decisions
gate the items noted. Each decision lists the recommended default
first. None of them blocks writing the harness or the schema drafts.

- **D1 - Pack version identity** (gates B1, B2, B4): derived identity
  built from baseline versions, dump date and content fingerprint
  (for example a readable id naming Elementor 4.4.3 / Pro 4.4.2 plus
  date, with the fingerprint recorded beside it), or a manual semantic
  version kept in a repo manifest file outside the read-only pack?
  Recommended: derived identity plus fingerprint; it cannot drift from
  the data it names and needs no manual bookkeeping.
- **D2 - Target detection scope in v1** (gates I2, N1, P2):
  ask-and-label only (user declares versions and features, everything
  else labelled unverified), or ask-and-label plus reading
  browser-visible signals on a target page the user designates and
  opens themselves (markup classes, generated CSS references, media
  queries), with detected/declared/baseline kept separate?
  Recommended: ask-and-label first as the guaranteed path, plus the
  designated-page signal reading limited to environment facts, because
  v4 section 8.3 prefers validation where honestly possible and the
  fallback stays ask-and-label either way. No login, no admin access,
  no companion plugin in both options.
- **D3 - Conditional evidence in runtime records** (gates C5, G1):
  keep control conditions and defaults only where decisions need them
  (core mapped widgets first, size-capped), keep them for all 130
  widgets (larger chunks, more chunk files), or keep dropping them and
  record the dropped-data limitation per widget?
  Recommended: conditions and defaults for the widgets the engine can
  recommend, capped, with dropped-data records elsewhere.
- **D4 - Partial and absent widget knowledge** (gates C9, C10): label
  the 23 partial records and the WooCommerce/breadcrumbs absences
  honestly and route around them, or invest in enriching them from
  study notes (original words only, no source copy) before the engine
  may recommend them?
  Recommended: label and route around now; enrichment is a future pack
  update under the B6 discipline, from a dev environment where those
  widgets are actually registered.
- **D5 - Addon naming** (gates K2, K5): category-first recommendations
  with named products only as examples (for example "a mega menu addon
  such as ElementsKit"), or category-only with no brand names, or one
  named recommended pack?
  Recommended: category first, examples named as examples, one pack
  consistently; the justification record matters more than the brand.
- **D6 - Hand-written knowledge base future** (gates D3): merge
  hand-written entries into the generated widget records as a labelled
  overlay (one runtime source), or keep `PF_KNOWLEDGE` separate with
  documented precedence and conflict reporting?
  Recommended: labelled overlay into generated records; one access
  path, provenance preserved per claim.
- **D7 - Target profile persistence** (gates H3, N1, O2): remember the
  last declared target profile locally until cleared, or ask per
  export and store nothing between sessions?
  Recommended: remember locally with a visible summary and clear
  control; exports snapshot what they used either way.
- **D8 - Chrome validation session** (gates P3): run Phase 1 T3,
  Phase 2 P3 and the Phase 3 protocol steps in one combined owner
  Chrome session after Phase 3, or run the pending Phase 1/2 session
  before Phase 3 build starts?
  Recommended: one combined session after Phase 3 build, fixtures for
  all phases served the same way; nothing is CV until then either way.

## Phase 3 definition of done

All groups A-P ticked with their Verify steps actually run, except P3
execution if the owner keeps it pending under D8; P4 pass criteria met
on local evidence with Chrome confirmation pending P3; gap statuses
updated (P5); pack identity separate from extension version 0.0.02;
`knowledge-pack/` and `plugin/` untouched; no client live site
touched; no login, submission, purchase or synthetic-click automation;
no invented widget capability; unverified target capabilities flagged
in data, UI and prompt; LV/CV recorded honestly per module.

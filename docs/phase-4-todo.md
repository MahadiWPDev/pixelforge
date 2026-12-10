# PixelForge Phase 4 - Detailed To-Do List (CSS Translation Engine)

Scope: Phase 4 of the PixelForge Complete Plan v4 (section 34, Part VI
section 9 in full), worked against the Phase 0 audit
(`docs/phase-0-audit.md`, gap G10 core, G7 `css_translations` field,
G11 CSS QA remainder, open question Q9) and the Phase 3 close-out
(`docs/phase-3-closeout.md`, Phase 4 handoff). Phase 3 decided and
recorded which native control, container pattern, addon or CSS gap each
component needs, with classified gap records and native-check evidence.
This phase writes, scopes, sanitizes, validates and places the actual
translated CSS: authored/computed pairing, source selector and DOM
context, native control matching confirmation, gap isolation, Elementor
selector rewriting, `selector`-scoped generation, per-element placement
instructions (v4 9.4), responsive CSS generation, pseudo-element and
background-pattern translation, and CSS validation with unsafe-rule
filtering (v4 9.1 step 11).

Working rule for this list (owner instruction): slow, detailed, step by
step. An item is ticked only after its **Verify** step has actually been
run and passed. Items are worked in order; earlier groups unblock later
ones. Sub-bullets under an item are part of that item, not separate
items. Owner auto-continue order (2026-12-10): this phase starts when
the previous finishes; owner decisions at the end of this file are taken
on their recommended defaults, recorded as taken, and reported, not
waited on.

Phase 4 pass criteria (v4 section 34), the bar every group serves:

- No blind source-selector copy.
- No global CSS leakage.
- Every CSS block has a precise target and placement instruction.
- CSS only covers genuine native-control gaps.

## Hard rules (apply to every item below)

- Native Elementor settings first (v4 9.2). Custom CSS only for
  genuine, classified gaps from Phase 3 gap records, always scoped
  with the `selector` keyword and the correct
  `advanced_selector_target` flavour. Never blind-copy source
  selectors, classes, IDs or DOM hierarchy; translate visual intent
  into the Elementor target structure and scope every rule (v4 9.3).
  No broad global selectors (`h2`, `.button`, `img`), no leakage into
  other sections or pages, no brittle generated-ID selectors.
- Unsafe CSS filtering is mandatory on every generated declaration,
  including declarations copied from captured authored rules:
  no `expression()`, `behavior`, `-moz-binding`, no `@import`, no
  global resets, no `url()` to an unknown origin without an explicit
  label and asset reference, no `!important` unless justified and
  recorded, no rule that hides content, blocks editing, or locks
  content away. Dropped or rewritten declarations are recorded with
  reasons, never silently vanished.
- Content stays in native editable fields; CSS is appearance only.
  The one exception is pseudo-element `content` for a decorative
  layer, which is recorded as decoration, never as page copy.
- Margin, padding, spacing, font and colour values in translated CSS
  match the original exactly as measured or authored; no rounding,
  no unit conversion, no invented values. A value that was not
  captured is Not Detected, never filled in.
- Every CSS block is labelled with the limitation it covers and
  exactly where to paste it (v4 9.4): target widget/container name,
  hierarchy path, Advanced > Custom CSS location, any class that must
  be assigned first, whether it uses `selector`, responsive behaviour,
  and which properties are intentionally left to native controls.
- Never bundle or copy Elementor or Elementor Pro source code.
  Original-words notes only; identifiers, setting keys, selectors and
  CSS class names may be recorded as facts.
- Never invent a widget capability, control, inner class or selector
  target. Inner-class targets carry their verification status
  (render-sample-verified, pack-note-supported,
  hand-written-unverified, Not Detected) into the CSS record and the
  prompt; unverified stays flagged.
- Evidence labels and confidence apply to CSS claims too: authored
  declarations are Source, computed values are Measured, pairing and
  conflict winners are Inferred with the derivation named, missing
  authored evidence is Not Detected.
- Never read input values, passwords, cookies, tokens or hidden
  secrets. No form submission, login, purchase or synthetic-click
  automation beyond the existing auto-menu toggle exception; this
  phase does not widen it.
- Tests run only on local fixtures and fabricated data, never on a
  client live site.
- Extension version stays **0.0.02** (`0.0.2` /
  `version_name 0.0.02`). Manifest permissions unchanged.
- Nothing is claimed Chrome-verified (CV) unless it actually ran in
  real Chrome. Local syntax checks and Node tests are LV. The combined
  owner Chrome session (Steps 1-59) is still pending, so every module
  this phase touches starts as LV.
- Do not touch `plugin/` (frozen) or `knowledge-pack/` contents
  (read only). No GitHub push; the parent agent handles push and zip.
- Standard capture and export stay useful with no high-fidelity pass
  and no target information: computed-only gaps still translate with
  honest evidence labels, and Custom CSS availability gating from
  Phase 3 (available / unknown / unavailable) keeps applying to every
  block this phase emits.

## Where CSS translation stands today (evidence for this list)

Read from the code at list-writing time; this is the base Phase 4
builds on, not a rebuild target.

- The gap engine already exists inside `extension/mapper.js`
  (7,515 lines). `gapCss()` emits scoped blocks for pseudo-element
  decorations, gradient text, gradient button/submit backgrounds,
  multi-layer box/text shadows, elliptical radius, backdrop filter,
  `clamp()` font size and letter spacing from authored values,
  clip-path, transform, compound filter, relative position offset and
  overflow. `stateGaps()` emits hover/focus difference blocks with a
  per-property native state check and a transition rule.
  `animationNotes()` maps AOS to Motion Effects as an approximation
  note and flags keyframes and GSAP as not clonable natively; it
  generates no keyframe CSS.
- Selector targets come from `knowledgeFor()` / `cssTargetsFor()`:
  generated pack overlay `css_targets` first, hand-written base as
  fallback with `hand-written-unverified` status, otherwise the
  flavour base (`selector` or
  `selector > .elementor-widget-container`) with
  `pack-note-supported` status. `mapElement()` already warns when a
  gap uses a hand-written-unverified inner class. Slots are `root`,
  `main`, `shadow`, `button` where the overlay defines them.
- Phase 3 attached a classified record beside every gap
  (`classifyGap()`): kind, property/properties, value, evidence,
  `why_native_cannot`, limitation reference, native-check record,
  decision step 5, `css_scope` (flavour, target,
  `scoped_with_selector`), Custom CSS gate with native approximation,
  and documented duplicate reasons. `duplicateCssCheck()` proves no
  undocumented native/CSS overlap. Mapping QA check
  `mapping-css-selector-scope` proves every emitted gap starts from
  the `selector` keyword and matches the widget flavour.
- Responsive gaps are recorded but generate no CSS: when a measured
  per-device value has no pack-verified responsive control, or the
  device is declared disabled on the target, `responsiveMapping()`
  pushes a gap with `css: null` and reason text saying Phase 4 scoped
  CSS decides. Phase 2 scoped-media-query recommendations for
  confirmed non-aligned authored thresholds likewise carry
  `css_generated: false`; the prompt states Phase 4 generates the CSS.
- Authored evidence exists but is only partly paired:
  `authoredValues()` / `authoredValue()` read hifi matched rules and
  inline style per property, prefer a determinable conflict winner,
  and keep both values in the Blueprint conflict record. Gap CSS
  values are chosen from authored where the engine looks (clamp,
  pseudo) and computed elsewhere, with no per-gap pairing record
  naming source selector, media context, origin, importance, the
  computed counterpart, or why the chosen value won (audit Q9).
- **No unsafe-rule filtering exists.** Pseudo-element gap CSS copies
  authored declarations from hifi matched rules verbatim
  (`gapCss()` pseudo branch), including any `content`, `url()`,
  `!important` or legacy dangerous declaration the source page
  carried. Computed-value gaps are browser-normalized and safer, but
  nothing scans any emitted block for `@import`, `expression()`,
  global selectors, content-hiding rules or unknown-origin `url()`
  (audit G10, v4 9.1 step 11 missing).
- **No step-11 selector validation pass exists** beyond the QA scope
  check: nothing validates each generated selector against the
  widget's known render structure for all widgets, checks pseudo and
  state suffix placement, media-query scoping, or declaration syntax
  (balanced braces, known property names, value sanity).
- Placement instructions are partial (audit G10): the prompt gap
  block (`gapBlockLines()` in `extension/prompt-generator.js`) names
  the limitation, the classification kind, the paste location
  (this widget/container, Advanced > Custom CSS) and the Custom CSS
  availability flag, with reference-only wording when unavailable.
  Missing per v4 9.4: hierarchy path (for example
  `Hero > Right Column > Heading`), any class to assign first,
  explicit `selector` use statement, responsive behaviour of the
  block, and the list of properties intentionally left to native
  controls.
- The Blueprint `css_translations` field is still the derived
  placeholder (`not-yet-produced`) in capture and schema
  (`schemas/blueprint.schema.json` references `derivedPlaceholder`
  only). Mapping fills `mapping_decisions`,
  `elementor_knowledge_version` and `elementor_environment`, but no
  translation records are stored; CSS exists only inside decision
  gap classifications and prompt text (audit G7 remainder).
- Knowledge for translation: the runtime pack loader carries
  `style_system` (selector rule, Custom CSS control note, responsive
  suffixes and inheritance rule, where generated CSS lands) distilled
  from `knowledge-pack/style-system.json`; each widget record carries
  `advanced_selector_target` flavour and profile limitations with
  sourced CSS fallbacks (Phase 3 Group C). Inner-class targets exist
  only where the overlay defines them (core widgets); other widgets
  fall back to the flavour base.
- Test baseline at phase start: 423 tests passing
  (`node --test "tests/**/*.test.js"`, re-run at list-writing time),
  including the Phase 3 decision regression corpus (28 cases), mapping
  QA tests and prompt honesty scanners. No CSS-translation-specific
  test file or fixture set exists yet.

## Fenced out of Phase 4 (later phases, do not absorb)

- Asset Library, downloads and manifest (Phase 5): `url()` values in
  translated CSS are labelled and referenced, never downloaded or
  rewritten to Media Library URLs here.
- 19-part export structure, separate Header/Footer guide files,
  results workspace (Phase 6): CSS honesty lands inside the existing
  prompt structure only.
- Real-site validation (Phase 7) and hardening, permission review,
  automated export QA, release decision (Phase 8).
- Device View preview: deferred by owner, awaiting his detailed plan;
  not built here.
- Automatic WordPress building, direct Elementor JSON/meta writing,
  Kit updates: deferred beyond v1 (v4 section 39).
- Keyframe animation cloning and GSAP choreography: flagged with
  fidelity labels and alternatives (v4 9.6), never silently generated.

## Group A - Test foundation for translation (audit G19 pattern)

Closes: testability for G10; regression net for every later group.

### [x] A1. Fabricated gap and component harness
- Build a harness that fabricates components, decisions and classified
  gaps for every current gap kind plus responsive `css: null` gaps,
  scoped-media-query recommendations, pseudo decorations with hostile
  authored declarations, and hover/focus state gaps, with target
  states available / unknown / unavailable injectable.
- Verify: harness loads in Node, fabricates each case deterministically,
  and the existing suite still passes unchanged.

### [x] A2. Baseline gap CSS snapshot
- Snapshot current mapper gap CSS output over the harness corpus so
  Phase 4 changes are deliberate diffs, not silent drift.
- Verify: snapshot test passes on unmodified code and fails when a
  gap block is perturbed in a scratch copy.

### [x] A3. Hostile CSS corpus
- A corpus of unsafe declarations and selectors: `@import`,
  `expression()`, `behavior`, `-moz-binding`, `javascript:` and
  `data:text/html` URLs, unknown-origin `url()`, global resets,
  `* { margin: 0 }`, bare `h2`/`img` selectors, content-hiding rules,
  `!important` storms, unbalanced braces, unknown properties.
- Verify: corpus file loads; every entry names the expected filter
  verdict class (drop / rewrite / label) for Group D to satisfy.

### [x] A4. Validation-status rows
- Add Phase 4 modules to `docs/validation-status.md` starting LV.
- Verify: rows present, no CV claim anywhere for Phase 4 work.

## Group B - Translation record and Blueprint field (audit G7 remainder)

Closes: G7 `css_translations`; v4 9.1 steps 10-12 record shape.

### [x] B1. Translation record shape
- Define one record per emitted CSS block: id, decision/component/
  section references, gap kind, limitation covered, properties,
  chosen values with evidence, authored/computed pairing reference,
  selector text and target slot with verification status, placement
  record (Group H fields), responsive behaviour, sanitization
  verdicts, validation verdicts, Custom CSS gate state, confidence.
- Verify: shape documented in `schemas/README.md`; fabricated records
  validate; a record missing placement or limitation is rejected.

### [x] B2. Schema union contract
- `css_translations` becomes placeholder-or-recorded in
  `schemas/blueprint.schema.json`, additive under schema_version 1.0;
  capture keeps the placeholder, mapping fills records, old Blueprints
  validate unchanged.
- Verify: schema tests accept placeholder, recorded and old-shape
  Blueprints and reject malformed translation records.

### [x] B3. Mapping fills the field
- `map()` in mapper.js stores translation records on the Blueprint
  beside `mapping_decisions`, cross-referenced both ways; raw capture
  fields are never rewritten.
- Verify: fabricated Blueprint mapping run fills records; every gap
  classification with CSS has exactly one translation record and
  every record points back to a decision.

### [x] B4. Store and service-worker validation
- Stored-envelope validation accepts the recorded shape and rejects
  records whose CSS fails the Group D/E safety contract.
- Verify: store tests pass for valid records and reject a record
  carrying an unfiltered `@import`.

## Group C - Authored/computed pairing and conflict honesty (Q9)

Closes: v4 9.1 steps 1-3; audit Q9 remainder.

### [x] C1. Pairing record per gap property
- For each gap property: authored declarations (source selector,
  media-query context, origin, importance, cascade order), computed
  value, chosen value, and the basis (authored exact expression,
  computed measured value, determinable conflict winner).
- Verify: harness cases with hifi rules, inline style, computed-only
  and no evidence produce correct pairing records with evidence labels.

### [x] C2. Conflict representation in translation
- Indeterminable conflicts keep both values in the record, name the
  value used in CSS and why, and lower confidence; no silent winner.
- Verify: fabricated conflicting rules produce a conflict record and
  prompt wording naming both values (Group I surfaces it).

### [x] C3. Source selector and DOM context capture into the record
- The source selector text and owning element/parent relationship are
  recorded as evidence only, explicitly marked never-to-paste.
- Verify: record carries source context; generated CSS contains no
  source class, ID or selector fragment (scanner test).

### [x] C4. Media-context honesty
- Authored declarations captured inside a media query are labelled
  with that context; a value authored only for narrow widths is never
  emitted as an unconditional desktop rule.
- Verify: media-scoped authored fixture produces a media-scoped or
  labelled translation, never a bare global rule.

## Group D - Unsafe-rule filtering (audit G10, v4 9.1 step 11)

Closes: G10 filtering half; hard-rule safety contract.

### [x] D1. Declaration sanitizer
- Pure module function over parsed declarations: drop `expression()`,
  `behavior`, `-moz-binding`, `javascript:`/`vbscript:` URLs,
  `@import` and other at-rules except generated `@media`; record
  every drop with reason.
- Verify: hostile corpus entries D1-class all dropped with reasons;
  benign declarations pass byte-identical.

### [x] D2. URL labelling
- `url()` values: same-origin and data-image URLs kept with an asset
  reference label; unknown-origin URLs kept only with an explicit
  unknown-origin label and limitation, or dropped per decision D2
  below; token-bearing query strings stripped by the existing privacy
  rules before emission.
- Verify: corpus URL cases produce the recorded verdicts; no emitted
  block contains an unlabelled unknown-origin `url()`.

### [x] D3. Importance and hiding rules
- `!important` removed unless the pairing record justifies it (source
  conflict winner), and then recorded; rules that hide content
  (`display: none`, `visibility: hidden`, zero size/opacity on the
  target itself) are dropped or converted to a labelled limitation,
  never emitted silently. Pseudo-layer hiding of the decoration
  itself is distinguished from hiding page content.
- Verify: corpus cases verdict as recorded; justified `!important`
  case keeps exactly one with its justification.

### [x] D4. Global and leakage filtering
- Any selector not starting from the `selector` keyword, universal
  selector, bare element selector or reset pattern is rejected before
  emission; sanitizer runs on pseudo authored declarations first
  (today's verbatim copy path).
- Verify: pseudo fixture with hostile authored rules emits only the
  safe scoped remainder; scanner over harness output finds no global
  selector.

### [x] D5. Sanitization verdicts in the record
- Every translation record lists kept / rewritten / dropped
  declarations with reasons; a block left empty by filtering becomes
  an honest unfillable-gap record, not an empty paste block.
- Verify: emptied-block case produces the unfillable record and prompt
  wording; verdict counts reconcile with input declarations.

## Group E - Selector rewriting and step-11 validation (audit G10)

Closes: G10 validation half; v4 9.3, 9.1 step 11.

### [x] E1. Selector construction rules
- All generated selectors built from the flavour base plus verified
  inner target, pseudo suffix or state suffix; construction is one
  shared function, not per-gap string concatenation.
- Verify: every harness block selector matches the construction
  grammar; flavour mismatch cases are impossible by construction.

### [x] E2. Render-structure validation
- Each selector validated against the widget record: flavour match,
  inner class existence in overlay with verification status, pseudo/
  state suffix legality for the slot. Unverified inner classes stay
  flagged in record and prompt; a slot with no target falls back to
  the flavour base with the fidelity loss recorded.
- Verify: validation verdicts per harness case; unverified flag
  survives into prompt text; no invented inner class is ever emitted
  (corpus scanner).

### [x] E3. CSS syntax validation
- Generated blocks parse-checked: balanced braces, declaration shape,
  known property names (allowlist from captured property universe plus
  standard properties), value sanity (no stray braces/semicolons from
  captured text).
- Verify: malformed captured values are dropped with reasons; all
  harness blocks parse clean.

### [x] E4. Duplicate and overlap re-check after translation
- Phase 3 duplicate check extended over final translated CSS
  including responsive and state blocks; undocumented overlap fails
  QA (Group J).
- Verify: planted duplicate fails; documented clamp/state/responsive
  overlaps pass with reasons.

## Group F - Gap coverage completion (v4 9.6)

Closes: v4 9.6 feature inspection; pass criterion genuine gaps only.

### [x] F1. Background pattern and multi-layer translation
- Multi-layer backgrounds, background-size/position/repeat, blend
  modes and overlay opacity beyond native controls become scoped gap
  CSS with exact captured values; single-layer native-representable
  backgrounds stay native (no duplicate CSS).
- Verify: pattern fixture (radial dots, v4 9.5 shape) emits only the
  pattern declarations; padding/radius stay native instructions.
- Evidence: Done 2026-12-10 (LV): backgroundPlan native-vs-gap split; pattern/multi-layer/blend/opacity cases in phase4-groups-f-h.test.js F1 tests.

### [x] F2. Mask, filter and transform completeness
- Mask-image/mask properties, compound filters and transform values
  that native controls cannot represent translate with exact values;
  single-function filters with verified native controls stay native.
- Verify: harness cases split native vs gap correctly per pack
  control existence.

### [x] F3. Text effects and complex borders/shadows
- Gradient text, multi-layer shadows (existing) plus text stroke,
  complex border-image and shadow spread cases where captured;
  fidelity label where approximation is required.
- Verify: each case emits scoped CSS or a labelled limitation, never
  silence.

### [x] F4. Sticky/fixed and positioning gaps
- Sticky/fixed positioning beyond native sticky controls, offsets and
  z-index layering translate scoped, with overlap risk labelled.
- Verify: sticky fixture case records native check first, CSS only
  for the genuine remainder.

### [x] F5. Unsupported-effect fidelity labels
- Keyframes, GSAP choreography and other untranslatable effects carry
  expected-fidelity label and a practical alternative (v4 9.6), in
  record and prompt; no keyframe CSS is generated.
- Verify: animation harness cases produce labels and alternatives;
  scanner finds no `@keyframes` in generated CSS.
- Evidence: Done 2026-12-10 (LV): unsupportedEffectGaps unfillable records with fidelity/alternative; F5 test scans for @keyframes.

## Group G - Responsive CSS generation (v4 9.1 step 9)

Closes: Phase 2 `css_generated: false` remainder; responsive gaps.

### [x] G1. Responsive property gap CSS
- `css: null` responsive gaps generate scoped CSS: device value exact
  as measured, wrapped per decision D3 below (Elementor device media
  query from baseline values labelled unverified-for-target, or
  scoped media query at the confirmed authored threshold where one
  exists).
- Verify: fabricated responsive gaps emit scoped media blocks with
  exact values and unverified labelling; desktop base stays native.

### [x] G2. Scoped-media-query recommendation generation
- Confirmed non-aligned authored thresholds (Phase 2, owner D6 then)
  now generate the actual scoped CSS at the confirmed threshold,
  Source evidence, `css_generated` becomes true with record reference.
- Verify: 900px-threshold fixture emits `@media` at exactly 900px
  scoped to `selector`; bounded/inferred thresholds never generate an
  exact-threshold block.
- Evidence: Done 2026-12-10 (LV): 900px fixture emits exact scoped media query, css_generated true with css_translation_id; bounded falls back to baseline query, never exact.

### [x] G3. Inheritance-aware responsive CSS
- Values returning to the desktop base at narrower widths are emitted
  explicitly where inheritance would otherwise keep a wider override;
  inherited-equal values emit nothing.
- Verify: return-to-base case emits the explicit rule; equal-value
  case emits no block and records the skip.

### [x] G4. Responsive state and pseudo CSS
- Hover/focus and pseudo gaps with per-device differences carry the
  media context; state rules never leak to touch widths unlabelled.
- Verify: per-device state fixture produces labelled media-scoped
  state rules.

## Group H - Placement instructions (v4 9.4)

Closes: G10 placement remainder.

### [x] H1. Hierarchy path
- Every translation record carries the hierarchy path
  (section > container chain > widget) from the mapped structure;
  header/footer paths named as Theme Builder locations.
- Verify: nested harness structure yields correct paths; prompt shows
  the path per block.

### [x] H2. Class assignment instructions
- Where a block needs a class assigned first (decision D4 below), the
  record and prompt name the exact class, where to assign it
  (Advanced > CSS Classes) and that the class is PixelForge-suggested,
  not source-copied.
- Verify: class-needing case emits instruction; selector-only cases
  state no class is needed.

### [x] H3. Left-to-native list
- Each block lists properties intentionally left to native controls
  (from Phase 3 assignments for that element) so the builder does not
  duplicate them in CSS.
- Verify: v4 9.5 pattern case lists padding and radius as native;
  list reconciles with assignment records.

### [x] H4. Responsive behaviour statement
- Each block states its responsive behaviour: applies at all widths,
  media-scoped range, or device-mode conditional, with baseline
  unverified labelling where breakpoint values are baseline.
- Verify: prompt wording per case class matches the record.
- Evidence: Done 2026-12-10 (LV): placementLines in prompt match record responsive_behaviour per case class (H3/H4 test).

## Group I - Prompt CSS honesty (interim structure)

Closes: G18 CSS parts; v4 15 part 15 substance inside existing prompt.

### [x] I1. Placement-complete gap blocks
- Prompt gap blocks carry limitation, classification, hierarchy path,
  paste location, class instruction, `selector` statement,
  responsive behaviour, left-to-native list and availability gate
  wording (existing J2 behaviour preserved).
- Verify: prompt snapshot tests per gate state; unavailable target
  still reference-only with native approximation.

### [x] I2. Translation summary
- Prompt gains a CSS translation summary recomputed from records:
  block count by kind, sanitization drops, unfillable gaps,
  unverified inner targets, media-scoped blocks.
- Verify: summary counts reconcile with records in harness runs;
  zero-gap run states so honestly.

### [x] I3. Conflict and pairing wording
- Indeterminable conflicts and authored-vs-computed choices explained
  in the block wording with both values where they differ.
- Verify: conflict fixture prompt names both values and the basis.

### [x] I4. No-source-selector scanner
- Prompt-wide scanner proves no source class/ID/selector, no global
  selector, no `@import`/`@keyframes`, no em/en dashes in generated
  CSS sections.
- Verify: scanner passes harness corpus and fails on planted leaks.

## Group J - CSS QA family (v4 24.3 CSS parts, 24.4 CSS parts)

Closes: G11 CSS remainder.

### [x] J1. CSS QA checks
- New `css` check family in `capture_qa`: scoped-with-selector,
  flavour match, unsafe filtered, placement complete, limitation
  labelled, duplicate documented, media labelled, content not in CSS
  (pseudo decoration exception named), url labelled, syntax valid.
- Verify: clean harness run passes; each planted violation fails its
  named check.

### [x] J2. QA mirrors
- CSS QA failures mirror into limitations and confidence summary,
  never hidden; mapping QA scope check updated to the final CSS.
- Verify: planted failure appears in all three places.

### [x] J3. Regression corpus extension
- Decision regression corpus gains CSS cases (pattern, responsive,
  hostile pseudo, conflict, unfillable) with expected records.
- Verify: corpus test passes; expectations are exact, not substring
  only, for selector and media lines.

## Group K - Interface wiring

Closes: user-visible honesty; no new permissions.

### [x] K1. Popup and pill summary parity
- Completion summary names CSS block count, unfillable gaps and
  sanitization drops identically in popup and pill.
- Verify: parity tests over summary strings; manifest unchanged.

### [x] K2. README CSS documentation
- Extension README documents translation, filtering, placement and
  limits honestly, LV labelled.
- Verify: README claims match implemented behaviour (grep audit);
  no Chrome-verified claim.

## Group L - Privacy and provenance safety

Closes: v4 26/27 for the new surface.

### [x] L1. Marker-string re-verification
- Privacy markers (form values, tokens, hidden data) never appear in
  translation records, generated CSS or prompt CSS sections, including
  via authored declaration copying.
- Verify: marker tests over hostile fixtures pass; token-bearing
  `url()` query strings stripped with counts recorded.

### [x] L2. Provenance scan extension
- `tools/scan-knowledge-provenance.js` coverage extended to new
  translation text/catalogues; 0 findings or findings explained.
- Verify: scan runs over the extended file set with recorded limits.

## Group M - Validation and close-out

Closes: pass-criteria evidence; Phase 5 handoff.

### [x] M1. Full local validation run
- `node --check` every extension and tools JS file; full test suite;
  schema validation over fixture Blueprints including translation
  shapes; manifest version/permissions unchanged.
- Verify: exact pass counts recorded in close-out; LV labelled.

### [x] M2. Chrome protocol extension
- `docs/chrome-validation-protocol.md` gains Phase 4 steps after
  Step 59 (pattern gap block placement, hostile pseudo filtering
  visible in export, responsive media block, unfillable wording,
  summary parity), each with Expected and Evidence lines, for the
  combined owner session.
- Verify: steps name exact current buttons and fixture pages; failure
  template unchanged.

### [ ] M3. Owner Chrome execution
- Pending-owner under the combined-session decision: Phase 1 T3,
  Phase 2 P3, auto-menu and Phase 3 steps plus Phase 4 steps run in
  one session; results recorded dated, LV moves to CV only with
  evidence. This item stays unticked until the owner runs it.
- Verify: dated evidence in `docs/validation-status.md` per step.

### [x] M4. Pass-criteria review
- Verdict per v4 section 34 criterion on local evidence, limits
  stated, no Chrome claim.
- Verify: close-out `docs/phase-4-closeout.md` carries the four
  verdicts with evidence references.

### [x] M5. Gap-status update and Phase 5 handoff
- G10, G7, G11, G18 remainders and Q9 status updated with evidence;
  Phase 5 inherits labelled `url()` asset references awaiting the
  Asset Library.
- Verify: close-out names each status and the handoff contract.
- Evidence: Done 2026-12-10 (LV): Groups I-M asserted in
  `tests/capture/phase4-groups-i-m.test.js` (13 tests); full
  suite 472 passing (459 before Batch 3), `node --check` green
  over 36 extension and tools JS files, provenance scan 30
  files 0 findings, protocol Steps 60-64 appended. M3 stays
  unticked pending-owner under decision D6; nothing is CV.

## Owner decisions (taken on recommended defaults, auto-continue order)

Recorded as taken 2026-12-10 under the owner auto-continue order;
reported to the owner in the phase report, not waited on.

- **D1. Sanitizer strictness:** drop-and-record dangerous declarations,
  keep the safe remainder of the block (recommended) vs reject the
  whole block on any unsafe declaration. Taken: drop-and-record, so
  one hostile declaration never loses a whole decoration; every drop
  is named in the record and summary.
- **D2. Unknown-origin `url()`:** keep with explicit unknown-origin
  label and asset reference for Phase 5 (recommended) vs drop all
  unknown-origin URLs. Taken: keep labelled, because background
  patterns and images are core fidelity; the label plus Phase 5
  manifest handoff keeps it honest. Token-bearing query strings are
  still stripped.
- **D3. Responsive CSS wrapping:** confirmed authored threshold where
  one exists (Source), otherwise Elementor baseline device media
  query labelled unverified-for-target (recommended) vs baseline
  always. Taken: authored-first, matching Phase 2 evidence classes;
  bounded/inferred thresholds never become exact media queries.
- **D4. Unverified inner targets:** keep `selector` plus inner class
  with unverified flag (recommended) vs require a PixelForge custom
  class on the widget instead. Taken: selector plus flag, because a
  custom class changes the builder workflow for every core widget;
  class assignment instructions are generated only where no inner
  target exists at all and the gap needs a child.
- **D5. `!important`:** strip unless pairing-justified and recorded
  (recommended) vs keep all authored importance. Taken: strip by
  default; scoped `selector` rules rarely need it and keeping it
  breaks builder editability.
- **D6. Chrome validation:** extend the one combined owner session
  with Phase 4 steps (recommended) vs a separate session. Taken:
  combined, consistent with Phase 3 D8.

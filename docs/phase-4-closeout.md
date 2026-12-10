# PixelForge Phase 4 close-out (Groups A-M except M3 execution)

Date: 2026-12-10. Status: **LV only, not Chrome-verified.**
M3 execution is **pending-owner**: per owner decision D6, the
Phase 4 steps (Steps 60-64 in
`docs/chrome-validation-protocol.md`) join the one combined
owner Chrome session with Phase 1 T3 (Steps 1-27), Phase 2 P3
(Steps 28-40), the auto-menu steps (41-46) and the Phase 3
knowledge steps (47-59). M3 is the sole unticked Phase 4 item
(49/50). Nothing in Phase 4 is CV until that session is run
and recorded with dated evidence in
`docs/validation-status.md`. Extension version stays 0.0.02 and
manifest permissions are unchanged.

Owner decisions D1-D6 were taken on their recommended defaults
under the auto-continue order and are recorded in
`docs/phase-4-todo.md`: drop-and-record sanitization (D1),
unknown-origin `url()` kept labelled (D2), authored threshold
first for responsive wrapping (D3), selector plus unverified
flag for inner targets (D4), importance stripped unless
pairing-justified (D5), combined Chrome session (D6).

## What was built (Groups A-M)

- **A**: fabricated gap and component harness over every gap
  kind, baseline gap CSS snapshot, hostile CSS corpus with
  expected verdict classes, validation-status rows starting LV.
- **B**: translation record shape (one record per gap, placement
  and limitation required), `css_translations`
  placeholder-or-recorded schema union under schema_version
  1.0, mapping fills the field cross-referenced with decisions,
  store and service-worker validation rejecting unfiltered
  unsafe CSS.
- **C**: authored/computed pairing per gap property (source
  selector, media context, origin, importance, cascade order,
  chosen value and basis), indeterminable conflicts keeping
  both values with lowered confidence, source context recorded
  as evidence only and marked never-to-paste, media-scoped
  authored values never emitted as unconditional rules.
- **D**: declaration sanitizer over everything including
  authored copies: `expression()`, `behavior`, `-moz-binding`,
  script and non-image data URLs, `@import` and other at-rules
  except generated `@media` dropped and recorded; URL labelling
  with privacy token stripping; importance and content-hiding
  rules; global and leakage selector rejection; emptied blocks
  become honest unfillable records.
- **E**: one selector-construction function from flavour base
  plus known inner target, render-structure validation with
  verification status carried into record and prompt, CSS
  syntax validation, duplicate and overlap re-check over final
  translated CSS.
- **F**: background pattern and multi-layer translation with
  native-first split, mask/filter/transform completeness, text
  effects and complex borders/shadows, sticky/fixed remainder
  CSS with overlap risk labelled, unsupported-effect fidelity
  labels with practical alternatives and no `@keyframes`
  generated.
- **G**: responsive property gap CSS at the confirmed authored
  threshold (Source) or the baseline device media query
  labelled unverified for the target, scoped-media-query
  recommendations generating real CSS with `css_generated`
  true and a translation record reference, inheritance-aware
  return-to-base rules and recorded inherited-equal skips,
  per-device state and pseudo media context.
- **H**: hierarchy path per block (Theme Builder locations
  named for header and footer), class assignment instructions
  only where no inner target exists (D4), left-to-native list
  reconciled with Phase 3 assignments, responsive behaviour
  statement matching the record.
- **I**: placement-complete prompt gap blocks in every gate
  state (reference-only wording preserved when Custom CSS is
  unavailable), CSS translation summary recomputed from the
  records (blocks by kind, sanitization drops, unfillable
  gaps, unverified inner targets, media-scoped blocks,
  zero-gap honesty), conflict and authored-vs-computed wording
  naming both values, prompt-wide no-source-selector scanner
  over the generated CSS sections.
- **J**: 10-check `css` QA family in `capture_qa`
  (scoped-with-selector, flavour match, unsafe filtered,
  placement complete, limitation labelled, duplicate
  documented, media labelled, content not in CSS with the
  pseudo-decoration exception named, url labelled, syntax
  valid), failures mirrored into limitations and the
  confidence summary and preserved across capture refreshes,
  mapping QA scope check over the final CSS rule by rule,
  decision regression corpus extended with five CSS cases
  (pattern, responsive, hostile pseudo, conflict, unfillable)
  with exact selector, media-line and CSS expectations.
- **K**: identical CSS translation line (block count,
  unfillable gaps, sanitization drops; honest not-recorded
  line before mapping) in the popup summary, the pill summary
  and both post-export status lines; extension README CSS
  documentation grep-audited against implemented behaviour,
  LV labelled.
- **L**: marker-string re-verification over translation
  records, generated CSS and prompt CSS sections including
  authored pseudo copying (text-bearing pseudo content dropped
  and recorded; recorded values redact text-bearing content
  and token-bearing URLs; token `url()` parameters stripped
  with names recorded); provenance scan extended to the new
  translation text and catalogues, 30 files, 0 findings, with
  the scan limits stated in the tool header.
- **M**: full local validation (below), Chrome protocol
  Steps 60-64 appended after Step 59 with Expected and
  Evidence lines and exact button and fixture names, this
  close-out. M3 owner execution stays unticked
  pending-owner.

## M1 local validation (exact counts, LV)

Run 2026-12-10 on this build:

- `node --check` over every extension and tools JS file:
  36 files, all pass, 0 failures.
- Full suite `node --test "tests/**/*.test.js"`: 472 tests,
  472 pass, 0 fail. Baseline at Batch 3 start was 459 passing;
  Groups I-M add 13 tests in
  `tests/capture/phase4-groups-i-m.test.js`. Phase 4 as a
  whole moved the suite from 423 (phase start) to 472.
- Schema validation over fixture Blueprints including
  translation shapes: recorded `css_translations` and
  `capture_qa` with the css family validate against
  `schemas/blueprint.schema.json`; placeholder and old-shape
  Blueprints still validate; malformed translation records
  and unfiltered unsafe CSS are rejected (Groups B2/B4, J, M
  tests).
- Manifest unchanged: version `0.0.2`, `version_name`
  `0.0.02`, permissions `activeTab`, `scripting`, `storage`,
  `debugger`, host permissions `http://*/*` and
  `https://*/*`, asserted by test.
- Provenance scan `node tools/scan-knowledge-provenance.js`:
  30 files, 0 findings.
- Deliberate baseline updates, recorded where they live:
  mapping baseline prompt text regenerated for Group I
  wording (widget choices unchanged, reason in the baseline
  note); fabricated Blueprint size bound moved from 235,000
  to 240,000 bytes for the Group J `css_counts` field and
  note wording (measured 235,018 bytes); combined protocol
  step count expectation moved from 59 to 64 for Steps 60-64.

All of the above is LV: Node tests over fabricated components
and local fixtures, syntax checks and schema validation. None
of it is Chrome-verified.

## M4 pass-criteria review (v4 section 34)

Verdict per criterion on local evidence only. Chrome
confirmation for every criterion is pending M3; no criterion
is claimed CV.

1. **No blind source-selector copy: met on local evidence.**
   Every generated selector is built by one construction
   function from the flavour base plus a known inner target;
   source selectors, classes and IDs live only in the pairing
   and source-context evidence, marked never-to-paste, with
   recorded values redacted for text-bearing content and
   token-bearing URLs. The Group I4 prompt-wide scanner proves
   no source fragment, global selector, `@import` or
   `@keyframes` reaches the generated CSS sections over the
   harness corpus, and fails on planted leaks. Limit: inner
   classes exist only where the pack overlay defines them;
   unverified inner targets stay flagged rather than proven
   against a live target render.
2. **No global CSS leakage: met on local evidence.** The
   sanitizer rejects any rule not starting from the `selector`
   keyword, universal and bare-element selectors, resets and
   non-media at-rules before emission, including on the
   authored pseudo copy path. The `css-scoped-with-selector`
   QA check and the mapping QA scope check re-verify the
   final CSS rule by rule, media wrappers included. Limit:
   leakage inside a real Elementor render (theme or addon CSS
   interacting with a block) cannot be observed locally.
3. **Every CSS block has a precise target and placement
   instruction: met on local evidence.** Each record carries
   selector text, slot, flavour and verification status plus
   hierarchy path, paste location, class instruction,
   selector statement, responsive behaviour and left-to-native
   list; a record missing placement or limitation is rejected
   by validation. Prompt gap blocks are placement-complete in
   all three gate states, with reference-only wording when
   Custom CSS is unavailable and nothing-to-paste wording for
   unfillable gaps. The `css-placement-complete` and
   `css-limitation-labelled` QA checks fail planted omissions
   by name. Limit: placement precision against a real target
   site structure is unproven until M3 and Phase 7.
4. **CSS only covers genuine native-control gaps: met on
   local evidence.** Gap CSS is emitted only from classified
   Phase 3 gap records with a native-check record; native
   assignments and gap CSS overlap only where documented
   (`css-duplicate-documented`, duplicate check over final
   CSS including responsive and state blocks); single-layer
   native-representable backgrounds and single-function
   filters with verified controls stay native; the translation
   summary and zero-gap wording keep the count honest.
   Limit: genuine-gap judgement inherits the pack profile
   limits from Phase 3 (partial-coverage widgets may hide a
   native control the pack does not record).

## M5 gap-status update and Phase 5 handoff

Statuses are against `docs/phase-0-audit.md`; the audit file
itself is cross-referenced, not rewritten. All statuses LV.

- **G10 (CSS translation pipeline, step 11 validation,
  unsafe-rule filtering, 9.4 placement): closed for Phase 4
  scope, LV.** Sanitizer, selector construction and
  render-structure validation, syntax validation, responsive
  generation, placement completion, prompt honesty and the
  css QA family are built and unit-tested. Remainder: real
  Chrome behaviour (M3), real-site fidelity (Phase 7), and
  inner-class coverage beyond the pack overlay, which stays
  flagged unverified rather than invented.
- **G7 remainder (`css_translations` field): closed, LV.**
  The placeholder-or-recorded union is filled by mapping with
  one record per gap, cross-referenced with decisions, and
  validated by schema, store and service worker. Other G7
  fields landed in Phases 1-3; the `exports` placeholder is
  Phase 6 scope and untouched here.
- **G11 CSS remainder (QA families): closed for the CSS
  parts, LV.** The `css` family covers the v4 24.3 and 24.4
  CSS checks with mirrors into limitations and confidence.
  Export QA as a whole (19-part structure, asset reference
  resolution) remains Phase 6 and Phase 8 scope.
- **G18 remainder (build instruction format with per-value
  evidence): CSS parts closed, LV; remainder Phase 6.** Gap
  blocks now carry limitation, classification, placement,
  pairing basis and evidence, and the prompt carries a
  recomputed translation summary. The full section 15/16
  export structure is Phase 6.
- **Q9 (authored/computed pairing and conflict honesty):
  answered for Phase 4 scope, LV.** Pairing records name
  authored declarations, computed value, chosen value and
  basis per gap property; indeterminable conflicts keep both
  values, name the value used and why, and lower confidence
  in record and prompt. What remains unknowable locally is
  the true cascade winner where origin, importance,
  specificity and order do not determine it; that stays
  labelled Inferred with both values visible, by design.

### Phase 5 handoff contract

Phase 5 (Asset Library) inherits the labelled `url()` asset
references from translation records. The contract:

- Every `url()` kept in translated CSS has a record label in
  `sanitization.url_labels`: cleaned `url`, `origin_class`
  (`same-origin`, `relative`, `data-image` or
  `unknown-origin`), `origin` where absolute, the human
  `label` text, `asset_reference: "phase-5-asset-library"`,
  and `stripped_parameters` naming any token-bearing query
  parameters already removed by the privacy rules.
- Unknown-origin URLs are references only: Phase 5 decides
  download permission, manifest entry and Media Library
  replacement; Phase 4 downloaded nothing and rewrote no URL
  to a target asset.
- The prompt already surfaces unknown-origin labels per gap
  block, so the builder is never told an unlabelled external
  URL is a verified target asset.
- Phase 5 must keep the privacy rule: stripped parameters
  never come back, and a manifest entry carries the cleaned
  URL plus its usage locations (translation record id,
  decision reference, hierarchy path).

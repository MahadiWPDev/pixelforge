# PixelForge Analysis Pipeline Audit

Date: 2026-12-12. Trigger: owner pasted evaluation of the
MTS Moving 0.0.15 scan report (20 detected sections, 15
needing review, 825 low-confidence components, 161 cards,
responsive 4 of 10 widths, carousel 0, icons 0, asset cap
exceeded). Core finding accepted: the main problem is not
detection accuracy alone. Wrong analysis produces wrong
Elementor building instructions, and no amount of Master
Prompt detail fixes wrong instructions.

Mandatory rule adopted in 0.0.17 (PF7-022): **Never
convert uncertain detection into confirmed Elementor
instructions.**

| Confidence | Behaviour |
|---|---|
| 90-100% | Verified instruction |
| 70-89% | Instruction with minor uncertainty noted |
| 40-69% | Needs visual verification, marked VERIFY FIRST, screenshot comparison before building |
| 0-39% | No confirmed instructions; listed as Not Detected, owner Section Map decision only |

A value that was not captured is never shown as a
measured value. Uncertainty is labelled, never silently
upgraded.

## The nine pipeline stages mapped to current modules

### 1. DOM Structure Analysis
DOM hierarchy, parent-child relationship, semantic
elements, wrapper identification.
Current: `extension/content/capture.js` (recursive band
walker, selector paths, child_ids, attribute allowlist,
hidden inventory, shadow/iframe records).
Gap: wrapper bands are still promoted to sections when a
background changes; nested wrappers with the same box
were counted repeatedly (fixed partly in PF7-021 dedupe).
Next: wrapper transparency score, a wrapper with no own
background, padding or heading is structurally invisible
for section purposes.

### 2. Visual Section Detection
Screenshot, background boundary, content grouping and
vertical geometry combined into true sections.
Current: capture.js band splitting plus
`extension/section-map.js` (confidence scoring PF7-016,
auto-merge PF7-019/021, owner Section Map lock).
Gap: background change alone still creates a candidate
section (MTS hero counted three times, section 1 height
0). Screenshot evidence is captured but not yet used as a
second opinion on boundaries.
Next: screenshot background-band second opinion compared
against DOM boundaries; disagreement lowers confidence
into the VERIFY FIRST band instead of producing a
confirmed section.

### 3. Component Recognition
Hero, card, carousel, testimonial, FAQ, form, navigation.
Current: capture.js classification with confidence,
carousel broadening in PF7-021, interaction inventory.
Gap: card detection over-counts (89 review cards on MTS,
repeated slides counted as cards). Parent-child
relationship and repeated component fingerprint exist
only partly (unique vs duplicate card counting in the
report, PF7-021).
Next: component fingerprint (structure signature plus
geometry) as the counting unit everywhere: section,
card group, cards per group, carousel container, child
elements of one card. Report and prompt state group
counts, not raw repeated items.

### 4. Pixel Measurement Engine
Width, height, padding, margin, gap, radius, typography,
alignment, aspect ratio.
Current: capture.js computed styles (108 properties),
box model, spacing attribution, page geometry; prompt
scaled TARGET px tables (PF7-018).
Gap: measurement is strong where elements are correctly
identified; wrong identification makes exact numbers
misleading (a 16x16 hero image record). Confidence gate
now withholds instructions for low-confidence records.
Next: measurement sanity checks per component type
(hero media below a size floor is flagged, not
instructed).

### 5. Asset Intelligence
Images, SVG, PNG, WebP, fonts, videos, background assets.
Current: `extension/asset-library.js` (discovery,
classification, manifest, licence unknown, download
safety), image box and ancestor clipping chain
(PF7-017), background/gradient capture (PF7-013).
Gap: asset discovery cap exceeded on MTS (500 cap, 376
over). Image records need original dimensions, rendered
size, aspect, object-fit/position, container size,
background-image/size/position, clipping and radius in
one record; most exist, not yet unified per image.
Next: one unified image record; asset cap prioritised
by visibility and size so truncation drops tracking
pixels before content images.

### 6. Interaction and Animation Analysis
Hover, click, dropdown, sticky, carousel, animation.
Current: `extension/hifi.js` (CDP matched styles, forced
hover/focus/active, pseudo, keyframes), auto-menu
capture, carousel behaviour record.
Gap: MTS report showed 1261 authored CSS records not in
base capture, many of 1360 interaction states Not
Detected, hover tested on 20 elements, 38 animations.
Per-section hifi budget (PF7-017) helps but coverage is
still partial on long pages.
Next: coverage statement per section in the prompt
(tested vs Not Detected), so untested interaction is
never presented as absent.

### 7. Responsive Intelligence
Desktop, tablet and mobile layout analysis separately.
Current: `extension/responsive.js` (10-width ladder,
emulation, breakpoint discovery, auto-menu open state).
Gap: MTS measured only 4 of 10 widths. Responsive
capture is not yet a mandatory QA gate; partial results
flow into instructions.
Next: responsive completeness gate. A section whose
tablet/mobile widths were not measured carries VERIFY
FIRST responsive instructions, never confirmed ones.
Failed widths are retried once before being recorded
Not Detected.

### 8. Elementor Translation Engine
Container, widget, settings and Custom CSS per component.
Current: `extension/mapper.js` with the Knowledge Pack
(130 classic widgets), `extension/css-translation.js`
(scoped selector CSS, sanitizer), prompt ready-to-paste
CSS (PF7-013).
Gap: translation quality is bounded by analysis quality.
Correct data can still become wrong instruction where
native control limits are misjudged; the confidence gate
now stops low-confidence translation entirely.
Next: instruction audit pass over generated prompts
(every instruction traceable to a measured record above
the gate threshold).

### 9. Visual QA and Confidence Validation
Screenshot versus measurement and generated instructions.
Current: `extension/capture-qa.js`, `extension/compare.js`,
scan report (PF7-015), confidence gate (PF7-022),
per-section visual QA tolerances in the prompt.
Gap: no closed verify loop yet (reference screenshot vs
rebuilt section, pixel diff, correction). This is the
Claude sequence step still open.
Next: verify loop with per-section screenshot comparison
and a diff threshold; mismatch returns the section to
VERIFY FIRST.

## Ordered next fixes

1. Screenshot boundary second opinion for section
   detection (stage 2). Disagreement lowers confidence,
   never silently confirms.
2. Component fingerprint counting everywhere (stage 3):
   groups and unique patterns as the unit, raw repeats
   only as totals.
3. Responsive completeness gate plus one retry per
   failed width (stage 7).
4. Unified image record and asset-cap prioritisation
   (stage 5).
5. Per-section interaction coverage statement (stage 6).
6. Verify loop: reference vs rebuilt screenshot diff
   per section (stage 9).
7. Regression benchmark: 8-10 reference sites with
   recorded section counts checked every version.

## What 0.0.17 changed

Confidence gate module (`extension/confidence-gate.js`)
applied in prompt and report: band counts for sections
and components, per-section gate line, VERIFY FIRST
marking with screenshot comparison step, blocked
sections (0-39%) generate no confirmed instruction and
are listed as Not Detected needing an owner Section Map
decision. This audit document. No new detection feature:
Detection, Analysis and Translation correctness first,
per the evaluation recommendation.

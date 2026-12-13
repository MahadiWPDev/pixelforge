# PixelForge Decision Playbook

Owner order 2026-12-12 (PF7-040): teach the extension how Muse
thinks, how a section is identified, how it is measured, and how
measured values become Elementor building decisions, so the prompt
carries the reasoning and any builder follows the same judgement
smoothly.

The compact version ships in every prompt build rules from
`extension/decision-playbook.js` (`playbookLines()`), loaded before
`prompt-generator.js` in popup and pill injection. This document is
the full version. Measured values always win over every habit here;
a value not captured is Not Detected, never invented.

## 1. Identify the section first

- A real page section has its own heading or clear content purpose,
  a background band or boundary, and full-width presence.
- Card groups, carousels, accordions and grids inside it are
  Level 2 content groups, never new page sections without strong
  evidence (semantic boundary plus background transition).
- Unnamed fragments, repeated card rows and heading bands bind to
  the section they belong to (auto-merge, Section Map lock).
- Header and footer are separate builds, excluded from Full Page.
- Confidence score decides firmness (section 9), not enthusiasm.

## 2. Measure in evidence order

1. HTML structure first: what contains what, element order top to
   bottom, parent and child relationships, repeated patterns.
2. Authored CSS: the rules the designer wrote. Padding, margin,
   gap, flex, grid, clamp, percent, variables and media conditions
   preserved as written, because they carry intent (fluid values
   stay fluid, never frozen to px).
3. Computed values and rendered boxes: what the browser actually
   drew, pixel for pixel, box model on all four sides, per-corner
   radius, displayed image box, clipping ancestors.
4. Screenshot verify: does the measured structure match what the
   eye sees, section by section.

Disagreement rule: computed geometry wins for size, authored CSS
wins for intent, the disagreement is stated with exact values,
never averaged into a close-enough number.

## 3. Translate to Elementor, native first

- Each measured declaration maps to the native container or widget
  setting that expresses it (per-section CSS to Elementor mapping
  table: source CSS, Elementor setting, value, route).
- Scoped Custom CSS (`selector`, Advanced > Custom CSS) only where
  no native setting reaches the measured look. Ready-to-paste
  blocks with exact placement; copy exactly, never improvise.
- Never the HTML widget. Content editable in native fields;
  appearance only in CSS. Never assume `.elementor-widget-container`
  exists (Optimized Markup safety).

## 4. Container tree decision

- One mother container per section.
- Two-column: two child containers directly inside the mother
  (left, right), total 3 containers, never 4, no wrapper between.
- Single column: mother only, total 1.
- Column widths and gap exact target px on the 1140 frame; never
  default 50/50, never collapse a measured large gap.
- Mobile stacks in measured order.

## 5. Image displayed size

- Build the displayed box: width, height, aspect ratio, object-fit,
  object-position, radius per corner, clipping visible box.
- Never the natural file resolution; a high-resolution image shown
  small stays small.
- Cover crops exactly as measured, contain shows the full image,
  fill distorts only where measured. One instruction per fit.
- Offset colour shape behind an image: build shape first at the
  measured peek on each side, image on top, z-order stated.

## 6. Radius justify check

- Per element, state the pattern from the reference before
  building: all four corners, two corners, one corner, or none,
  TL TR BR BL separately, Elementor four corner options unlinked.
- Card-top label bar measured X X 0 0 stays X X 0 0; bottom strip
  0 0 X X stays 0 0 X X. Patterns are detection results, never
  blanket rules.

## 7. Animation timing per element

- Duration and easing read from each element CSS and matched
  element by element: 300ms where the reference uses 300ms, 500ms
  where it uses 500ms, measured cubic-bezier or easing keyword as
  stated. Never one blanket duration, never browser defaults where
  a measured value exists.
- Hover colour/lift, card movement, carousel slide, entrance
  reveal each keep their own timing. Gradient static unless
  animation measured on it; never invent keyframes.
- Respect prefers-reduced-motion.

## 8. One H1, content rewrite

- Exactly one H1 per page. Two-line or two-colour heading is ONE
  heading widget with a span inside, never two heading widgets.
  Extra visual headings demote keeping the measured look.
- Design copied exactly; content rewritten for the target brand,
  same meaning, length and line count. Source brand, phone, email
  replaced everywhere; REPLACE token search ends at zero.

## 9. Confidence gate

- 90-100%: verified instruction, build as stated.
- 70-89%: build, confirm flagged values against source screenshot.
- 40-69%: VERIFY FIRST, build only what the screenshot confirms.
- 0-39%: no confirmed instruction; Not Detected, owner Section Map
  decision only.
- Uncertain detection never becomes a confirmed instruction.

## 10. Lightweight output

- Minimal containers: the exact tree in section 4, nothing extra.
- No duplicate CSS: one scoped block per measured gap, reused
  values stated once, no repeated rules across widgets.
- Images lazy-loaded below the fold, measured width and height
  set so layout never shifts; hero image eager only where it is
  the measured first view.
- No spacer or decorative wrapper where container gap or padding
  expresses the measured space. Fast page, same look.

## 11. Verify loop, redo until it matches

- Screenshot rebuilt section and source section at the same
  viewport width; compare per section, never whole page only.
- Diff under 1 percent excellent, 1 to 3 percent good, over 3
  percent redo the section. SSIM target 0.98 or higher.
- Tolerances: image aspect and column ratio within 2 percent,
  gaps and offsets within 4px, font sizes exact, line counts
  exact, radius pattern exact, element order exact.
- Fix the largest measured delta first, re-screenshot, accept a
  fix only when the diff measurably improves.
- A section with a known mismatch is not done. Redo, verify again,
  then move to the next section.

## 12. Responsive order

- Desktop first at measured values, then Tablet device mode, then
  Mobile device mode, only the values named per section.
- Breakpoints discovered from authored media rules where captured;
  unaligned source bands flagged with scoped media query, never
  averaged into Elementor defaults.

## 13. Canonical Design Blueprint and cloning plan brain (PF7-046)

- One canonical Design Blueprint, never separate interpretations in scanner, analyzer and prompt generator. Three layers: capture.json raw evidence (never overwritten), blueprint.json canonical interpretation, build-spec.json Elementor instructions derived from the blueprint only.
- Stable element IDs are deterministic from section index, element path and element type: same capture input, same ID, so builder, diff and fix rounds refer to the same element.
- Confidence belongs to each key property (size, spacing, typography, colour, image box, radius, animation), not whole sections. Evidence per property: Measured, Source CSS, Inferred, Not Detected.
- Deterministic measurement: measurement is deterministic code, not AI guessing. AI only interprets and finds root cause. Not Detected never becomes a build instruction.
- Plan phases: Phase 1 measure like the browser at real viewports; Phase 2 brain decides lightest structure and exact counts, width as intent; Phase 3 build loop with screenshot diff (pixel, structural, geometry, typography, interaction), correction by patch, parent fixed when the parent is wrong, regression across viewports, stop after five rounds or two without improvement; Phase 4 Brain Core knowledge compounds from every finished clone; Phase 5 proof is screenshot proof at three widths.
- Owner brain thinking example, every section: third-person designer thinking, section structure counts, limitation CSS ready for Advanced > Custom CSS, minimal code, smooth animation at measured timing.

## Gestalt grouping laws (PF7-051, owner UX laws list 2026-12-14)

Wired as named evidence in section merge/separation reasoning
(`extension/section-map.js` reasons and kept-separate reasons) and in
the prompt decision playbook, not decorative:

- Law of Proximity: near elements group; a far gap is a boundary.
- Common Region: shared background/border is one group/section; a
  background change separates.
- Similarity: same size/style cards are one card group.
- Uniform Connectedness: connected by line/background is a group.
- Praegnanz: simplest structure interpretation that fits the boxes.
- Von Restorff: visually distinct element is a CTA/badge (or overlay);
  preserve the distinction, never flatten or merge it away.
- Progressive Disclosure: repeated title bars with hidden panels are
  accordion/tabs pattern recognition.

All 20 owner-listed UX laws (2026-12-14 image) and where each
applies or does not apply to PixelForge. The prompt carries only the
laws applicable to the section being built (one BUILD SPEC line per
section), so the prompt does not bloat:

| Law | Applies to PixelForge |
|---|---|
| Aesthetic-Usability | Yes, prompt clarity: a clean, ordered spec is trusted and followed; measured design beauty is preserved, never flattened. |
| Proximity | Yes, detection: near elements group, far gap is a section boundary. Wired in merge reasoning. |
| Von Restorff | Yes, detection: distinct CTA/badge/icon/overlay stays distinct. Wired in merge reasoning and BUILD SPEC. |
| Zeigarnik | Partly, workflow: ticked mandatory steps and unfinished-section state keep the builder on the current section; not a detection rule. |
| Tesler's Law | Yes, architecture: complexity stays in the Brain, builder steps stay simple; complexity is conserved, not deleted. |
| Praegnanz | Yes, detection: simplest structure interpretation that fits measured boxes. Wired. |
| Serial Position | Yes, prompt order: BUILD SPEC first, VERIFY last; heading first in a section. Per-section line. |
| Progressive Disclosure | Yes, detection: accordion/tabs pattern recognition. Wired. |
| Common Region | Yes, detection: shared background/border is one group/section. Wired. |
| Goal-Gradient | Partly, workflow: section-by-section progress with verify ticks; not a detection rule. |
| Similarity | Yes, detection: same size/style cards are one card group. Wired. |
| Recognition over Recall | Yes, prompt clarity: named measured values in the spec, builder never recalls defaults. |
| Pareto | Yes, prompt focus: foreground the measured values that carry the design (BUILD SPEC), detail follows. |
| Occam's Razor | Yes, structure: lightest container tree that fits. Per-section line. |
| Parkinson's Law | Partly, workflow: mandatory steps with ticking bound the work per section; not a detection rule. |
| Uniform Connectedness | Yes, detection: connected by line/background is a group. Wired in playbook. |
| Paradox of the Active User | Yes, prompt clarity: builder will not read manuals, so the spec itself carries every value and order. |
| Cognitive Load | Yes, prompt structure: section-by-section, one decision at a time. Per-section line. |
| Default Effect | Yes, guardrail: Elementor defaults must never win over measured values; compensation table exists for this. |
| Peak-End | Partly, workflow: final VERIFY step and section finish quality shape trust in the result; not a detection rule. |

## PF7-052 two brains, Atomic included, visual method (0.0.47)

Owner decision 2026-12-14 reverses Atomic exclusion. Two brains:
Classic Brain (classic Elementor/Pro widgets) and Atomic Brain
(Elementor v4 Atomic Builder, 23 atomic e- widgets from Brain
Core, global classes, variables, components, Interactions).
Shared capture/measurement core, separate decision/prompt layers.
Two separate self-contained prompts, each section-wise with own
BUILD SPEC, mandatory steps and settings-first order (native
element, content basic, settings fully, Custom CSS only at named
limitation). Popup and pill copy/download Classic and Atomic
separately. HTML widget blacklisted in both.

30 unique video techniques (playlist PLP7FTFIz1J9mR6HgloUO7nYnueKxajsW7
plus owner videos, deduped) are wired per section in
extension/atomic-mixer.js TECHNIQUES with source video IDs;
only techniques whose signal matches the section enter its prompt.

Visual working method: open reference, screenshot whole page,
examine each section (heading size, text/image side, gap,
colour, corner radius), measure from CSS (animation ms,
spacing), build native settings first, Custom CSS only at
limitation in Advanced, screenshot both sides same width,
compare and pixel-diff, fix mismatch, repeat per section.
Prompt detail is never shrunk; size doubling is acceptable,
section-wise copy is the delivery answer.

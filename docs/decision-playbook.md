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

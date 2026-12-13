# PixelForge Brain Architect (PF7-045)

Owner order 2026-12-13: the total knowledge sits as a brain inside the extension, thinking like a third-person designer between the reference website and Elementor.

## What the brain does per section

1. Sees the captured design layer by layer (HTML structure, authored CSS, computed boxes, screenshot verify, per decision playbook PF7-040).
2. Decides the Elementor structure tree using the structure playbook (PF7-041) and YouTube-learned craft (PF7-042/043/044): grid for cards, mother plus two direct children for two-column, mother only for single column.
3. States exact counts: containers total (structural plus card containers), heading widgets, paragraphs built as text editor widgets, button widgets, cards, image widgets, links, icons. A different count in the Navigator means the decision was not followed.
4. Limitation analysis: where native Elementor settings stop, the ready scoped CSS for that exact element Advanced > Custom CSS is given in the prompt. No gap means native covers it and no CSS is added. Unfillable gaps say so, never invented.
5. Lightweight decision: minimal containers, one Grid for cards, global colours/fonts, one CSS block per gap, displayed-size lazy images, spacing by margin/padding/gap, no spacer widgets.
6. Animation smoothness: measured per-element duration and easing (300ms where 300, 500ms where 500), transform and opacity only, prefers-reduced-motion respected, smoothness equal to or better than the reference.
7. Numbered brain step-by-step build guide, every detail, ending in verify.

## Full Page behaviour

Sections are auto-merged by the brain (heading binding, fragment rules) and the prompt is generated automatically for all sections together. The Section Map lock UI stays as before for owner corrections.

Image brain: every image states full resolution and displayed box px, margin and padding on all sides, and position inside the section.

Optimize This Prompt: button in popup and pill, disabled until a Full Page prompt has been generated, enabled after. Clicking regenerates the prompt optimized: lightning fast, pro smooth motion, timing choices under brain control, visually better than the reference where possible without changing design identity.

## Brain Core

The Elementor knowledge formerly called Knowledge Pack is named Brain Core in prompt, UI and docs wording. Completeness per section: Elementor 4.4.3 / Pro 4.4.2 baseline, 153 widgets (69 free, 84 Pro), 130 classic whitelisted, 23 atomic excluded, HTML blacklisted, 10,664 widget controls, 454 container controls, 295 shared Advanced, 2,286 group fields, 10,961 unique controls, breakpoints Mobile 767 / Tablet 1024 active. Nothing the Brain Core contains is omitted from the decision; a control not in it is never claimed native.

Image box constraint: however large the full resolution, the image displays inside the measured box px only.

## Honest limits

Counts come from the captured tree; a wrong capture gives wrong counts, foregrounded rather than hidden. Limitation analysis covers mapped gaps; a visual the mapper did not flag still depends on the full detail and verify loop. Local tests only; Chrome rescan and rebuild are the real proof.

## PF7-046 cloning plan update (2026-12-13)

Owner addition: update Brain itself per the cloning-100 plan (`cloning-100-plan-2026-12-13.md`), including his brain thinking example. The brain now states, in every section prompt, how it thinks across the plan phases and the standing example pattern:

- Phase 1: measure like the browser, not like a scraper. Computed styles, bounding boxes, box model, type, displayed image box, per-corner radius, hover and animation timing from CSS, evidence label on every value, responsive measured at real viewports, never inferred, never invent a breakpoint.
- Phase 2: the brain decides structure. Visual section boundaries, lightest Elementor tree, exact counts, native widget first, Custom CSS only at a real widget limit, pixel width converted to intent (percent, max-width, grid fraction) where the original CSS proves it.
- Phase 3: build with the loop, not one shot. One section at a time, screenshot built and reference at the same width, diff visually and numerically, fix by patch (never regenerate the page for a small diff), spacing and sizes within 2px, colours and type exact, then tablet and mobile fixing only that device mode.
- Phase 4: knowledge compounds. Brain Core holds widget controls, limits and ready CSS fixes; every finished clone teaches which mapping, CSS fix and measurement was right or wrong.
- Phase 5: proof standard. Done means screenshot proof at desktop, tablet and mobile against the reference, honest counts (captured, built, verified, awaiting owner phone check), dev sites only.

Around all phases sits one canonical Design Blueprint (`extension/design-blueprint.js`, PF7-046): capture.json raw evidence never overwritten, blueprint.json canonical interpretation with stable element IDs (deterministic from section index, element path and type) and per-property confidence plus evidence (size, spacing, typography, colour, image box, radius, animation), build-spec.json Elementor instructions. Measurement is deterministic code, not AI guessing; AI only interprets and finds root cause.

Owner brain thinking example (standing pattern): third-person designer thinking between the reference site and Elementor, seeing the design layer by layer; section structure with exact counts (containers, headings, paragraphs as text editors, buttons, cards, image widgets); limitation analysis with ready scoped CSS for that element Advanced > Custom CSS where native stops; minimal code, light and fast; smooth animation at measured per-element timing and easing, transform and opacity only; numbered step-by-step guide, then verify.

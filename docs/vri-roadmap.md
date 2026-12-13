# PixelForge VRI Roadmap

Owner order 2026-12-12: follow the Claude sequence and start the
ChatGPT blueprint. PixelForge is a Visual Reverse-Engineering +
Elementor Reconstruction Intelligence System, not only a website
scanner: DOM says what an element is, CSS says how it is arranged,
the screenshot says what it actually looks like. All three evidence
streams are used together.

## Claude sequence (order of work)

1. **Section Map confirm** — after a scan, show the detected
   section map (candidate sections, scores, need-review items) and
   let the owner confirm, merge or split before the prompt is used.
   Corrections become regression tests. **Next version** (not in
   0.0.12; 0.0.12 shipped the scoring and candidate listing the map
   will display).
2. **Image ready CSS** — every image carries a copy-paste scoped
   CSS block with measured width, aspect-ratio, object-fit,
   max-width 100%, height auto or measured max-height, labelled
   placement. Written rules alone are insufficient.
   Done in 0.0.12 (PF7-016).
3. **Skill file** — a dedicated design/reconstruction skill the
   builder follows: section hierarchy, geometry judgement, card and
   carousel behaviour, spacing rhythm, effects, hover, responsive
   step-by-step, limitation means scoped Custom CSS in Advanced.
   Partially encoded in the prompt design-knowledge block; a
   standalone skill file is the next step after Section Map.
4. **Verify loop** — reference screenshot vs rebuilt screenshot
   comparison per section (layout, image size, typography, spacing,
   background, alignment), issue list with pixel deltas, correction
   instructions, re-check. The builder does not call a section done
   while a known mismatch remains.

## ChatGPT VRI blueprint (modules)

Visual Reconstruction Intelligence (VRI) Engine, three layers with a
JSON Blueprint between them so one module's error does not spread:

- **Layer A, Deterministic Capture** (code-driven): DOM, CSS,
  geometry, assets, responsive states, screenshots, interactions.
- **Layer B, Visual Intelligence** (vision + reasoning): screenshot
  hierarchy, section boundaries, design patterns, ambiguous
  structure.
- **Layer C, Elementor Reconstruction** (knowledge-driven):
  evidence to native widgets, containers, controls, scoped CSS.

Eight modules:

1. Visual Perception Engine: DOM + CSS + screenshot together;
   section start/end, shared backgrounds, columns, cards, layers.
2. Section Intelligence Engine: Level 1 page sections, Level 2
   content groups (card grid, carousel, accordion), Level 3
   elements; a Level 2/3 item never becomes Level 1 without
   sufficient visual and structural evidence. Section confidence
   scoring started in 0.0.12.
3. Geometry Intelligence Engine: x/y, parent-relative position,
   padding/margin per side, row/column gaps, container max-width,
   flex/grid, alignment, overflow, per-corner radius, border,
   shadow, z-index. Bounding rect alone is never Elementor padding;
   computed + authored CSS + box model + parent-child geometry
   decide the layout rule.
4. Image Intelligence Engine: intrinsic vs rendered size, aspect,
   parent dimensions, widget width/height, object-fit/position,
   crop analysis, background image vs image widget, decorative
   shape behind, responsive scaling, visual image matching against
   the asset library. Parent-child enforcement and ready CSS
   started in 0.0.12.
5. Background and Layer Intelligence: solid, multi-gradient,
   background image, SVG/CSS pattern, ::before/::after, overlay,
   opacity, blend mode, position/size/repeat, decorative shapes,
   mask/clip-path, attachment; every layer captured with position,
   size, colour and stacking order.
6. Interaction and Animation Intelligence: normal, hover, focus,
   active, sticky, open (dropdown/mega menu/accordion), carousel,
   scroll-triggered states; duration, delay, easing, direction,
   iteration, keyframes. What cannot be captured is Not Detected,
   never invented.
7. Elementor Knowledge and Decision Engine: native widget check,
   native control check, container reconstruction check, widget
   combination check, Custom CSS gap check, final mapping. Editable
   content stays in native widgets; CSS only closes visual gaps.
8. Visual QA and Self-Correction Engine: reference vs rebuilt
   screenshot comparison, per-dimension scores, pixel-delta issue
   list, correction instructions, re-check loop (Claude sequence
   step 4).

## Priorities

| Priority | Work | Reason |
|---|---|---|
| P0 | Section Detection Engine rebuild | 12 vs 29 section problem |
| P0 | Image Geometry and Crop Engine | Oversized image problem |
| P0 | Parent-Child Geometry Validation | Container and image sizing |
| P1 | Screenshot Visual Perception | Understand the seen design |
| P1 | Background Layer Analysis | Complex background rebuild |
| P1 | Visual QA Engine | Verify against reference |
| P2 | Interaction and Animation Intelligence | Hover, carousel, animation |
| P2 | Elementor Decision Engine improvement | Right widget and CSS mapping |
| P3 | Self-Correction Loop | Find errors, instruct fixes |

P0 first slice shipped in 0.0.12: confidence scoring with Level
1/Level 2 cap, candidate listing, image geometry spec with
parent-child tree, single object-fit instruction, ready CSS per
image, JSON spec summary.

## Quality standard (mandatory)

Never invent. Never silently approximate. Never promote a child
component into a page section without sufficient evidence.

Every fact is one of: **Measured** (directly measured), **Source**
(declared in HTML/CSS), **Inferred** (reasoned from evidence),
**Not Detected** (could not be determined reliably). A missing
important measurement is reported, never replaced with an invented
pixel value.

## Release gates (targets, not yet achieved)

Benchmark on real websites with hand-verified ground truth (true
section count, per-section screenshots, image dimensions, card
count and hierarchy, container width, spacing, typography,
background layers, responsive layout, hover and animation), across
multiple sites, viewports and states, with a perceptual similarity
metric for visual comparison.

| Check | Release target |
|---|---|
| Section count accuracy | at least 95% |
| Image geometry accuracy | at least 95% |
| Card hierarchy accuracy | at least 95% |
| Responsive layout accuracy | at least 90% |
| Major visual property capture | at least 95% |
| Critical element omission | 0 |

Honest limit: literal pixel-perfect reconstruction on every website
in one pass is not guaranteed. Third-party iframes, inaccessible
stylesheets, canvas/WebGL, dynamic content and browser-specific
rendering can hide information; those are reported as Not Detected,
not guessed.

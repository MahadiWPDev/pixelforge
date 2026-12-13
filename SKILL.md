---
name: pixelforge-scraper
description: Scrape any website section by section like a human designer, measure every element in pixels, and rebuild it same-to-same in Elementor (classic widgets first, Atomic Builder when classic cannot reach the design) with a strict validation ruler and screenshot verify loop.
---

# PixelForge Scraper

## References

- Strict ruler validation loops: `references/strict-ruler.md`
- Extension operation guide: `references/extension-guide.md`


Use this skill when asked to copy, clone, scrape, or rebuild a website design in Elementor, or to produce a build prompt another AI or human can follow to recreate a design same-to-same.

## Core principle

Measure like the browser, think like a third-person designer, build native first, prove with screenshots. Never guess a measurement. A value you did not measure is Not Detected, never invented.

## Part 1: How to scrape a page (the human designer method)

1. Open the site. Screenshot the whole page first. Look at the design before touching any code.
2. Divide the page into sections visually: a new section starts where the background changes, a new heading begins, or a distinct purpose begins (hero, logo strip, reviews, why choose, steps, services, FAQ, service areas). Header and footer are separate, never part of the page body.
3. Work one section at a time. Inside a section, note in order: heading, paragraph, image, button, cards, icons, form.
4. For each element measure from the browser's own layout data (computed styles and bounding boxes, like DevTools):
   - Box size: width and height in px, position inside the section
   - Spacing: margin, padding, gap between columns and rows, exact px
   - Typography: font family, size, weight, line height, colour, alignment, line count, text box width
   - Colour: background, text, border, gradient layers and stops
   - Border radius: four corners separately (TL, TR, BR, BL). Note the pattern: all four, two, one, or none. Never apply a pattern by blanket rule.
   - Image: displayed box size (not natural resolution), aspect ratio, object-fit, object-position, offset decoration behind it, background image layers with url, size, position
   - Icon: displayed box as a hard cap, container chip size, background, shape, fill, stroke, stroke width
   - Button: box size, background, text colour, hover state, transition duration
   - Form: fields in order with type, label, placeholder, box size, submit button text and box
   - Carousel: card width px and percent, min-width floor, gap, visible count, peek of next card, snap, arrows, dots
   - Accordion: item count, title bar box and padding, toggle icon size and position, open and closed style
5. Read the authored CSS where available for intent: fluid units (clamp, percent, vw), animation duration and easing per element (300ms where the reference uses 300, 500ms where it uses 500, never one blanket value), breakpoints from media queries.
6. Responsive: measure desktop, then tablet (1024px), then mobile (767px, check 390px). Record per-device values inside the section. Never invent a breakpoint.
7. Design frame: Elementor content width 1140px. Scale proportions from larger captures to the 1140 frame and state source to target values explicitly. Gaps over 64px are large gaps, never collapse them.
8. Content: copy the design exactly, rewrite the words for the target brand. Same meaning, same length, same line count. Replace brand name, phone, email everywhere.

## Part 2: Structure decisions (the Brain)

- Two-column section: one mother container plus two direct child containers, total 3, never 4.
- Single-column section: mother container only, total 1.
- Card section: one parent container, heading inside the same parent first, then one Grid container directly inside the parent, cards inside the grid. No heading container, no wrapper, no per-row container.
- Carousel and accordion sections never get a card-grid tree.
- Exactly one H1 per page. A two-line or two-colour heading is one heading widget with a span inside.
- Long card text: bold plain-text See More or Read More in the corner, no button background, click expands the card taller.
- Gestalt evidence for grouping: proximity (near is one group), common region (shared background is one group, different background is a separate section), similarity (same size and style cards are one group), uniform connectedness, praegnanz (simplest lightest structure), von Restorff (distinct CTA or badge stays distinct), progressive disclosure (accordion and tabs).
- Classic Brain and Atomic Brain are separate. Classic prompt uses classic Elementor and Pro widgets only. Atomic prompt uses Atomic Builder elements, global classes, variables, components, Interactions. Classic is the primary focus; Atomic is used when classic cannot reach the design.

## Part 3: Widget build order (every widget, no exceptions)

1. Insert the native widget first and place the content basic: carousel slides, image, heading, paragraph, button, icon.
2. Use Elementor settings fully with exact measured values: size, margin, padding, gap, alignment, typography, background, per-corner radius, responsive values per device.
3. Only when settings cannot reach the design, at a named limitation, add Custom CSS in that widget or container Advanced > Custom CSS, rewritten from the source, scoped with the selector keyword. Never start a widget with Custom CSS. Never use the HTML widget. Editable content stays in native widget fields.

## Part 4: Strict ruler (validation loop, mandatory)

Before delivering any prompt or calling a section done, run validation loops. Loop until clean:

1. Border radius never exceeds half the smaller side of the element box. A pill is written as half its height in px (a 22px tall pill is 11px). The literal values 999px and 9999px never appear in output.
2. No impossible values: padding, margin, or gap larger than its container; width larger than the frame without a stated reason.
3. No placeholder garbage: no [object Object], undefined, NaN, or null anywhere.
4. Classic prompt contains zero Atomic words. Atomic prompt contains no classic-only confusion.
5. Section names are the full heading text, never truncated.
6. Container math is one coherent account: content width plus left and right padding equals total width equals the max-width to set.
7. Form submit button is associated with its form, with text and box.
8. Background image layers carry their url; gradient-only wording only when there is truly no image layer.
9. Confidence honesty: uncertain detection is never written as a confirmed instruction. Mark VERIFY FIRST where the screenshot must confirm.
10. State how many validation loops ran and what they fixed.

## Part 5: Build and verify loop

1. Build one section completely. Screenshot the rebuilt section and the source section at the same width.
2. Compare: pixel diff under 2 percent and no layout shift over 2px is the target; 98 to 99.5 percent visual accuracy is realistic, literal 100 percent is never claimed without proof.
3. Fix the largest measured mismatch first, re-screenshot, repeat until clean. Only then move to the next section.
4. Repeat per device: desktop, tablet, mobile, fixing only the device mode asked for.
5. Animation: match measured duration and easing per element. A static gradient stays static, never invent movement.

## Part 6: How the PixelForge extension works

PixelForge is a Chrome extension (Manifest V3, plain JavaScript) that automates Part 1 to Part 4:

- Scan modes: Scan Section (click to pick), Scan Full Page (body sections only, header and footer excluded), Scan Header, Scan Footer, Select Region (drag a box).
- Capture: DOM structure, computed styles, authored CSS via DevTools protocol, hover and focus states, responsive ladder, screenshots, assets, interactions. It never reads input values, passwords, or cookies. The only click it ever makes is an identified mobile menu toggle to capture the open state.
- Brain Core: distilled Elementor knowledge (130 classic widgets, 23 Atomic widgets, container and shared Advanced controls, breakpoints tablet 1024 and mobile 767 with inactive defaults 880, 1200, 1366, 2400). Breakpoint knowledge is never deleted in updates.
- Output: section-wise Master Build Prompt. Each section is self-contained with a BUILD SPEC first (container tree, columns and gap, image box, heading, paragraph, button, colours, per-corner radius), then mandatory numbered build steps, then full measured detail. Detail is never shrunk to make the prompt smaller; section-wise copy solves size.
- Buttons: Copy Prompt copies the Classic prompt full detail. Copy Atomic Prompt loads, optimizes for Atomic Builder with all Atomic widget settings, then copies. Download .md saves the Classic prompt.
- Diff Verify: load original and rebuilt screenshots at the same width, get pixel diff percent, heatmap, worst regions, and a delta fix prompt.
- Strict ruler validation loops run on every generated prompt before copy or download.

## Rules that never break

- Native Elementor widgets and containers first, Custom CSS only at a named limitation, HTML widget never.
- Measured values exact, never eyeballed, never rounded to a nicer number.
- Not Detected is stated honestly, never invented.
- One section at a time, verify, then next.
- Test on dev or authorized pages only, never client live sites without exact authorization.
- Report problems immediately with their cause.

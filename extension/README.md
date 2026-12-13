# PixelForge Chrome Extension

> **UI simplified 2026-12-11, scan options 2026-12-12 (owner
> orders):** the popup and the in-page bar have four small
> options, **Scan Section** (click-to-pick one section),
> **Scan Full Page**, **Scan Header** and **Scan Footer**.
> Everything runs automatically for the chosen scope (capture,
> screenshots, responsive widths with auto-menu, high-fidelity
> CSS/hover/focus, asset discovery, Elementor mapping, gap
> Custom CSS) and that scope's prompt appears in a box with
> **Copy Prompt**. Every image in the prompt carries an
> **Image box** specification (exact size, aspect ratio,
> object-fit, radius, offset in its container, decorative
> layers behind it) so placing the image completes the design. Sections below that describe the old
> multi-button popup (separate Scan/Capture/Download buttons,
> target form, Asset Library panel, WordPress fields, Screenshot
> Compare) describe engines that still exist in code; those
> controls are no longer in the UI.


**Current release: 0.0.44**

> **Icons note:** the icon PNGs in `extension/icons/` are included in the
> release zip. In the GitHub repo they are stored as base64 text under
> `.github/icons/`; restore them after cloning or downloading the repo
> (see the root README) before loading the extension unpacked, otherwise
> Chrome shows no PixelForge icon or logo.

PixelForge captures the visual design of any website in the browser and turns it into a **Master Build Prompt**: a structured, section by section Markdown document that a human or an AI follows inside Elementor to rebuild the page with native Flexbox containers, native widgets and scoped Custom CSS. The extension and its prompt are the whole product now. The WordPress companion plugin is **frozen at 0.0.02** and no longer developed; the Send to WordPress button still targets that frozen plugin for anyone who has it installed.

**Master rule:** for every element, PixelForge first tries Elementor and Elementor Pro native widget settings. Only where native settings cannot reach the source design does it fall back to a Custom CSS block for Advanced > Custom CSS. The Elementor HTML widget is never used and never recommended, because its content can only be edited by editing code. All content (text, images, links, placeholders) always lives in native editable fields; Custom CSS carries appearance only.

Version note: the project version is **0.0.44**. Versioning rule (owner order 2026-12-12): the version increments with every update from now on (0.0.03, 0.0.04, 0.0.05, 0.0.06, 0.0.07, 0.0.08, 0.0.09, 0.0.10, 0.0.11, 0.0.12, 0.0.13, 0.0.14, 0.0.15, 0.0.16, 0.0.17, 0.0.18, 0.0.19, 0.0.20, 0.0.21, 0.0.22, 0.0.23, 0.0.24, 0.0.25, 0.0.26, 0.0.27, 0.0.28, 0.0.29, 0.0.30, 0.0.31, 0.0.32, 0.0.33, 0.0.34, 0.0.35, 0.0.36, 0.0.37, 0.0.38, 0.0.39, 0.0.40, 0.0.41, 0.0.42, 0.0.43, 0.0.44, ...), and the zip is named with the version. In `manifest.json` both `version` and `version_name` carry "0.0.44".

## What is new in 0.0.44

Capability engine, Diff Verify loop, replay proof (PF7-049, owner order 2026-12-13: implement the three areas the other agent build was ahead on, the same way, into our extension; ChatGPT plan scope: capability registry, verification, patch correction, deterministic measurement). 1. Per-widget capability decide engine, new pure extension/capability-engine.js: decide(property, value, widgetSlug) returns native, compensate, customCSS or notDetected per widget, never global, data derived from Brain Core (widget control ids, shared Advanced stack, container stack, render structure inner classes, documented limitations). Heading text-shadow is native, Price Table text-shadow is a named limitation with ready selector-scoped CSS; multi-layer shadow/background overflows the single-layer native control; gap and margin-bottom carry compensation arithmetic (20px container gap default, kit widget spacing added to margin); Atomic refused, HTML widget blacklisted; Custom CSS rewrites validated against the widget render inner classes, sanitised (no url, expression, javascript, brace or semicolon injection). CAPABILITY DECISIONS block in every section prompt (Full Page copy blocks, Section, Header, Footer) naming every outcome. 2. In-extension Diff Verify loop, new pure extension/diff-verify.js plus popup and pill UI: load original and rebuilt screenshots at the same width per device (desktop, tablet 1024, mobile 767), canvas pixel diff percent, SSIM, max shift, heatmap, worst regions with local region gate (pass: diff under 2 percent, shift at most 2px, no region above 8 percent), PASS/FAIL verdict, copyable delta fix prompt for failing sections only. Local files only, no network, no eval, width mismatch reported never rescaled. 3. Replay accuracy proof: tools/replay-accuracy.js rebuilds the fixture from scan/spec data only (tests/fixtures/replay-spec.json) and diffs headless Chromium screenshots against the original fixture at 1440/1024/390; actual run 2026-12-13: pixel diff 0.00 percent rounded at all three widths, SSIM 1, max shift 0px, worst region 0.01 percent, PASS. That proves measurement fidelity, not real Elementor rendering; verify on the rebuilt site with Diff Verify. Breakpoint knowledge retained in full: tablet 1024, mobile 767, inactive defaults 880/1200/1366/2400, responsive ladder and per-device measured values stay in Brain, prompt and step-by-step guide. Nothing deleted. Permissions unchanged.

## What is new in 0.0.43

Brain upgrade (PF7-048, ChatGPT cloning plan scope plus owner layer vision): new pure module extension/brain-upgrade.js. The page is treated as one total layer (full width and height at the capture viewport) and every positioned element is mapped layer by layer with exact x, y, width, height, right and bottom distance and percent of layer width, so the Brain knows where each element sits in the layer before deciding structure. Token extractor: global colours by painted area, font families, type scale (role, size, weight, line-height), spacing, radius and shadow scales for Site Settings globals set once. Layout translator: measured flex/grid/block/absolute layout model becomes exact Elementor Container settings (direction, justify, align, gaps, grid columns), structure native first, limitations named with the scoped Custom CSS route. Widget mapper decision matrix with per-element confidence, low confidence stated, never the HTML widget. Compensation table: mother padding, margin, container gap, widget margins and wrapper budget with source value, Elementor value to set and the compensation so Elementor defaults cannot leak (target defaults unverified until confirmed). Custom CSS only at limitation: limitation properties rewritten from the source CSS declarations, sanitised (no url, expression, javascript or brace injection), scoped under selector in that element Advanced > Custom CSS. Prompt (Full Page copy blocks, Section, Header, Footer) and scan report carry the BRAIN UPGRADE block. All previous features kept, nothing deleted. Wired in popup load order and pill prompt-stack injection before prompt-generator.js.

## What is new in 0.0.42

Measurement hardening (PF7-047, agent review roadmap): new pure module extension/measurement-hardening.js. Layout inference per element from measured computed display/position (flex, grid, block, absolute/fixed, inline, none, Not Detected) with direction, wrap, justify, align, row/column gap, grid template columns/rows/areas/auto-flow/auto tracks, order, flex grow/shrink/basis, absolute inset, transform, transform-origin and z-index, so the Brain translates a layout model to Elementor Container settings instead of guessing structure from box positions; named-area grids flagged for scoped Custom CSS. Visual style pass: background layer count with size/position/repeat/blend/clip/origin, border per side, outline, border-image, box/text shadow, filter, backdrop-filter, clip-path, mask, opacity and blend mode, with needs-CSS flags where native settings stop. Pseudo-element summary keeps present, checked-absent and not-inspected distinct. Media summary: displayed box, intrinsic size, object-fit, object-position, aspect-ratio and currentSrc. Elementor measurement widths 1920, 1440, 1024, 768, 390 stated in prompt and report with measured vs Not Detected split, never extrapolated; Standard ladder now carries 390 (1920 in Wide), key screenshots at 1440/1024/768/390. Capture computed property list extended (grid auto tracks, flex, inset, transform-origin, backdrop-filter, mix-blend-mode, outline, border-image, font-feature-settings, text-wrap; pseudo shadow/filter/blend/outline). All previous features kept, nothing deleted. Wired in popup load order and pill prompt-stack injection before prompt-generator.js.

## What is new in 0.0.41

Canonical Design Blueprint (PF7-046, cloning plan Phase 1): new pure module extension/design-blueprint.js derives one canonical Design Blueprint from the existing capture Blueprint, so scanner, analyzer and prompt generator never hold separate interpretations. Every element gets a stable ID deterministic from section index + element path + element type (same capture input, same ID every run, duplicates counted). Confidence belongs to each key property (size, spacing, typography, colour, image box, radius, animation), not whole sections, each with evidence Measured, Source CSS, Inferred or Not Detected and a stated basis; image box is Not Applicable on non-images and excluded from counts. Three layers are summarised with counts in every section prompt (Full Page part 08 copy blocks, Scan Section, Header, Footer) and in the scan report: capture.json raw evidence (never overwritten) > blueprint.json canonical interpretation > build-spec.json Elementor instructions, with build-target counts and mapped/gap counts where the mapper ran. Deterministic measurement statement in prompt and report: measurement is deterministic code, not AI guessing; AI interpretation only where labelled Inferred; Not Detected is never invented. Brain updated per the plan (owner addition): Brain Architect and decision playbook now state the plan phases (measure like the browser, brain decides structure, build with the verify loop and patch correction, knowledge compounds in Brain Core, screenshot proof standard) and the owner brain thinking example (third-person designer thinking, section structure counts, limitation CSS, minimal code, smooth animation). All previous features kept, nothing deleted. Wired in popup load order and the pill prompt-stack injection before prompt-generator.js.

## What is new in 0.0.40

Brain architect (PF7-045): the extension thinks like a third-person designer between the reference and Elementor. Every section prompt (Full Page part 08 copy blocks, Scan Section, Header, Footer) now carries a BRAIN ARCHITECT decision after the BUILD SPEC: structure tree, exact counts (containers total with structural plus cards, headings, paragraphs as text editors, buttons, cards, image widgets, links, icons), limitation analysis naming where native Elementor stops with ready scoped CSS for that element Advanced > Custom CSS (or no CSS needed when native covers it), lightweight decisions (minimal containers, grid, global styles, lazy images, no spacer), animation smoothness at measured per-element timing with transform/opacity only, and a numbered brain step-by-step build guide. Knowledge basis: decision playbook, structure playbook, YouTube-learned craft. Full Page: sections auto-merged and prompt auto generated for all together; Section Map lock UI stays as before. Image brain states full resolution and displayed box px with margin/padding every side and position in section. Optimize This Prompt button (popup and pill) is disabled until a Full Page prompt is generated, then regenerates it optimized: lightning fast, pro smooth motion, timing choices under brain control, visually better than the reference where possible without changing design identity. New pure module extension/brain-architect.js. The Knowledge Pack is renamed Brain Core in prompt, UI and docs wording. Brain Core completeness stated per section (130 classic widgets, 10,664 widget controls, 454 container, 295 shared Advanced, breakpoints, honest partial/absence limits toward 99.9 percent accuracy). Image box constraint: however large the full resolution, displayed inside the measured box px only.

## What is new in 0.0.39

YouTube finish (PF7-044): LyP0hufezJ4 (Saddam Kassim) caption still HTTP 429, so audio downloaded and transcribed locally in full; learned container direction vertical vs horizontal, justify plus align centre both axes, align-self, boxed vs full content width, background slideshow and overlay opacity, button icon position/spacing, image width percent with max-width cap, heading link/tag, video start/end and custom thumbnail. Ali Hossain Bengali video z-okmE4InUE still not fine-learned: captions 429 on all player clients, local Bengali transcription too slow, chapters noted in docs/youtube-knowledge.md for a later caption retry.

## What is new in 0.0.38

YouTube retry (PF7-043): rate-limited owner videos fetched slowly, transcripts learned for 3YG3XLmBX4A (Create a Pro Website, Elementor basics in 15 minutes), DSU9DlcDu90 (Jim Fahad Digital masterclass) and QdxyP4SP-Bo (Create a Pro Website full update): new background means new section, shape divider top/bottom width and height, background classic/gradient/video, justify centre column, absolute positioning with orientation offsets and z-index layering, container overflow hidden clipping, entrance animation duration and staggered delay, hide on tablet/mobile, negative margin overlap. HTML widget Custom CSS trick from tutorials explicitly forbidden. LyP0hufezJ4 still HTTP 429 on caption download, nothing learned from it yet.

## What is new in 0.0.37

YouTube knowledge (PF7-042): owner Elementor playlist (9 official course videos) plus extra videos, captions fetched and distilled in docs/youtube-knowledge.md, compact craft line in every prompt: global design system, content width once, fewer widgets (Image Box/Icon Box, widget Positioning width), margin vs padding, min-height/stretch/background cover-contain, responsive inheritance downward, reuse by duplicate/paste style/template, anchor CSS ID. Honest: transcript only, no frames; Ali Hossain Bengali auto transcript garbled, Saddam Kassim and two later videos rate limited 429, listed in the doc for a later pass.

## What is new in 0.0.35

Decision playbook (PF7-040): Muse thinking taught to the extension as knowledge. New pure extension/decision-playbook.js states compactly in every prompt build rules how to identify sections, measure in evidence order (HTML structure, authored CSS, computed boxes, screenshot verify), translate native-first, container tree total 3/1, image displayed size, per-corner radius justify, animation timing measured per element (300ms where 300, 500ms where 500, measured easing, never one blanket value), exactly one H1, content rewrite, confidence gate, lightweight output (minimal containers, no duplicate CSS, lazy images), and the verify loop with redo over 3 percent diff. Full version in docs/decision-playbook.md. BUILD SPEC STEP 7 carries the per-element timing rule.

## What is new in 0.0.34

Radius justify check (PF7-039): every element radius pattern is stated as a measured detection result (all four corners, two corners, one corner, or none, naming which corners). Prompt STEP 6 and STEP 9 explicitly justify each element against the reference and forbid applying a top-only or bottom-only pattern by blanket rule when the reference differs.

## What is new in 0.0.33

Per-corner border-radius (PF7-038): every element radius stated as four separate corners TL / TR / BR / BL, never one value all around. BUILD SPEC carries per-corner radius for container, main images, buttons and key card/badge/strip elements, with Elementor instruction to unlink Border Radius and set four separate corner options, Custom CSS in four-value form. Card-top label bar / header strip: top corners X, bottom 0, border-radius X X 0 0. Bottom strip reverse 0 0 X X.

## What is new in 0.0.32

Container tree exact (PF7-037): two-column section = ONE mother container + TWO child containers directly inside it (left, right), total 3 containers, never 4, no extra wrapper between mother and children. Single-column = mother only, total 1. BUILD SPEC, mandatory steps and section structure lines state the tree and count exactly.

## What is new in 0.0.31

Hang fix PF7-036: picker no longer swallows PixelForge bar clicks, 90s picker timeout, Esc/Cancel/mode-switch always exit picker, popup opens instantly with lazy prompt building, no auto scan on open, stored scan size guard.

## What is new in 0.0.30

BUILD SPEC first (PF7-035): every section prompt, every section copy block in the Full Page prompt, and captured Header/Footer prompts now start with a BUILD SPEC box inside the first 30 lines: section name, container width, height, padding and background, column widths and gap in target px, each main image box target size, aspect ratio, object-fit and ready CSS that locks width (min(target, 100%)), max-width, max-height and aspect-ratio so Elementor cannot stretch it, heading, paragraph and button key values, and measured colours. Full detail follows below, nothing removed. STRICT RULE at the top of every prompt: whoever builds, AI or human, follows every measurement exactly, image box, section sizes, gaps, curves and radius, no approximation, no default substitution, verify against the BUILD SPEC before finishing, mismatch means redo. Numbered MANDATORY BUILD STEPS 1 to 9 in the BUILD SPEC: take time, follow in order, tick each step, skip none, final VERIFY step compares every BUILD SPEC value one by one before the section is done. Standing rules and content replacement are stated once per section prompt, no longer repeated twice.

## What is new in 0.0.29

Inspect highlight and box-model hardening (PF7-034): hovering a section in the Section Map (popup and pill) highlights that exact region on the page with an overlay box and label (name, kind, type, confidence, size), like the DevTools inspect blue box. Sections are blue, unnamed/candidate fragments are orange and labelled fragment, so the owner can see which region was taken as a section and which as a fragment before merging. Mouse leave clears the overlay; Merge up / Undo merge stays beside the highlighted row. The overlay is pointer-events none and excluded from capture as PixelForge own UI. Box model: every element in the prompt states margin and padding on all four sides, computed (Measured) and authored (Source, inline style and matched rules, shorthand expanded) where captured, with its content box; authored vs computed mismatches, content-box sum mismatches and parent-content-box overflows are flagged with exact px in the prompt and scan report. Fluid authored values are noted, not mismatches. New pure modules extension/inspect-highlight.js and extension/box-model-audit.js. CSS to Elementor translation (owner idea): layout captured from the HTML structure first; each section in part 08 states that structure, then a full mapping table (Element | Source CSS | Elementor setting | Value | Route) translating every applicable declaration (padding, margin, gap, flex, grid, typography, surface) to its Elementor container/widget setting verified against Brain Core controls, gap Custom CSS only where no native setting exists. New pure module extension/css-elementor-map.js.

## What is new in 0.0.28

Owner detail order (PF7-033): heading hierarchy audit in prompt and scan report, exactly one H1 per page, extra visual H1 demoted to H2 keeping the look, two-line/two-colour heading as ONE heading widget with a span inside and scoped CSS, never two heading widgets. Full detail rules: button/pill background, text, hover and other effects, behaviour, entrance and normal animation; heading box width, font size, text width, alignment, spread vs short width and exact line count; paragraph width, alignment, content and line count; image displayed box (not natural resolution) with offset colour card/shade build order; measured row space and column space px. New pure module extension/detail-audit.js.

## What is new in 0.0.27

Accuracy roadmap (PF7-023 to PF7-032): verify loop with per-section diff thresholds, authored fluid CSS preservation, breakpoint discovery from authored media rules, deterministic capture protocol, image geometry, section fusion signals, interaction state graph, confidence recalibration hooks, per-section Copy prompts in popup and pill, and drag-select Select Region capture. No prompt shrinking: every measured detail stays, section-wise prompts solve size. See docs/phase-7-defects.md.

## What is new in 0.0.17

- Confidence gate (PF7-022, owner pasted pipeline evaluation): mandatory rule, never convert uncertain detection into confirmed Elementor instructions. Bands: 90-100% verified instruction; 70-89% instruction with minor uncertainty noted; 40-69% needs visual verification, marked VERIFY FIRST with a screenshot comparison step before building; 0-39% no confirmed instructions, listed as Not Detected needing an owner Section Map decision only. New pure module extension/confidence-gate.js applied per section in the prompt (part 01 band counts for sections and components, per-section gate line in parts 06 and 08, blocked sections generate no reconstruction or element instruction) and in the scan report (band counts, VERIFY FIRST and BLOCKED lists). A value not captured is never shown as measured.
- Analysis pipeline audit (docs/analysis-pipeline-audit.md): nine stages (DOM structure, visual section detection, component recognition, pixel measurement, asset intelligence, interaction/animation, responsive intelligence, Elementor translation, visual QA/confidence) mapped to current modules, gaps from the MTS report (section wrappers, 89 duplicated review cards, image records, responsive 4 of 10, CSS/interaction coverage), next fixes ordered. No new detection feature this version: Detection, Analysis and Translation correctness first.

## What is new in 0.0.16

- Auto-merge before report and prompt (PF7-021, real MTS 0.0.15 report: 20 sections, 15 candidate, auto-merge only in Section Map UI, duplicate hero bands at 601.6px counted 3x, carousels 0, icons 0, links 2, 89 duplicated review cards, 8MB prompt): dedupe nested duplicate bands (same box, height within 2px, overlapping; keep content-rich, drop zero-height unnamed), candidate/card-group/unnamed Level 2 groups auto-merge even when an inner band background differs, heading bands bind following content groups. applyAutoMerge runs inside prompt generation and scan report generation, so every path shows detected -> after auto-merge counts with reasons. Owner-locked maps respected.
- Carousel/icon/link counting: capture detects transform tracks, overflow-hidden viewports and repeated slides with arrows/dots (nested duplicates skipped, unique slide count recorded); small svg and icon-font elements classify as icons; report counts every anchor as a link, derives carousels from geometry when inventory missed them, and states unique card patterns vs duplicate slides/cards.
- Prompt size: repeated cards/slides described once in full, repeats collapse to one summary line per pattern with text variations; capability/limits/knowledge-source stated once per widget; hierarchy and element-order lists collapse repeats. Long-homepage fixture prompt under 500KB. Per-section copy blocks: PF-COPY-SECTION markers in the prompt and section_blocks in the combined result, one section at a time.
- Badge bar radius (owner addition): attached card-top badge bar is flush with the card, radius ONLY on the top two corners, bottom corners 0, ready CSS border-radius: Rpx Rpx 0 0 with R matching the measured card top radius, never all-corner radius; visual QA checks bottom radius exactly zero.


- Content replacement (PF7-020, owner question: prompt taken from MTS, rebuilt on Global Transport, old source text remained): design is copied exactly, content is adapted to the target brand. Every guide now carries a Content Replacement block after the build rules: source text is editable placeholder showing length, line count and structure, never copy to publish; detected source brand/company names (logo alt, title segments), phone numbers and emails form a REPLACE list and the builder must search the built page for every token, zero matches is the pass condition; unknown target content uses clearly marked placeholders ([Target brand], [Target phone]) of about the same length and line count; existing target page text is not preserved by default when it conflicts with the measured structure.

## What is new in 0.0.14

- Scaled target pixel values (PF7-018, live MTS Service Areas inspection: content about 1352px, image box 746x419, column gap 144px, text column 461px, offset shape +24/+24): ratio-only 1140 frame scaling failed live, the builder used a default small gap and an oversized image. Now, when frame scaling applies, each section prompt carries a source px -> TARGET px table (content width, section paddings, column widths, column gap, image box, offset peeks, font sizes) and the builder uses the target px directly, never recalculates. Gaps over 64px are flagged LARGE GAP, DO NOT COLLAPSE with the exact target value. Image target box and ready-to-paste image/offset CSS are already in scaled target px.

- Auto-merge over-segmentation (PF7-019, owner order: manual merge every time is not acceptable): candidate fragments, card groups and unnamed fragments with continuous background (no visual separator) auto-merge into the previous section before the Section Map shows; heading bands bind following content groups on background continuity; notification bands are not sections; a measured background transition protects a band. The map opens with auto-merges pre-selected and badged, the owner only undoes exceptions and locks. Locking stores the correction pattern per site origin in chrome.storage.local and reapplies it on rescan of the same site. Report and prompt state the auto-merged count and reasons.

## What is new in 0.0.13

- Section Map confirm (PF7-017, owner order following three external evaluations; Claude step 3): after a Full Page scan, popup and pill show the detected section list with confidence percent and candidate marks (weak boundary evidence, likely Level 2 content groups). The owner toggles Merge up on a fragment to merge it into the section above (Undo merge reverses it exactly, the original capture is never mutated), then locks the count with the Lock button; the prompt regenerates from the locked map and states the locked count and merges in part 05, with merged parts built as content groups inside their section. Edit map unlocks for changes. Header and footer stay separate scans.
- Ancestor clipping chain for images (PF7-017): capture walks image ancestors and records overflow hidden/clip, max-height and aspect-ratio frames with their boxes, plus the visible intersection box versus the raw img box. The prompt states the chain, builds the visible clipped dimensions (never the raw img box), reproduces the clipping frame where native settings cannot, and applies the measured decision table: contain full image visible, cover cropped frame with width plus height/aspect set together so object-fit takes effect, small icon (120px or less) exact lock, offset shape behind. Ready-to-paste image CSS now locks the visible width.
- Per-section high-fidelity budget (PF7-017): the global 120-node cap starved later sections on long pages. Each section (header/footer included) now gets a 40-node budget spent round-robin across sections, global ceiling scales with section count up to 600, and every truncation is still flagged per component and counted in coverage (per_section_budget, global_node_cap, targeted_by_section).
- Skill package: elementor-pixel-architect skill created outside the extension (custom skills) with capability map, CSS recipes and master prompt format references; Optimized Markup selector safety (never assume .elementor-widget-container), no HTML widget, evidence labels. Design sanity ranges distilled from 84 analysed brand design systems (awesome-design-md) added to the prompt design knowledge block and the skill references: spacing ladder, radius scale, shadow levels, type scale, motion/hover patterns; sanity only, measured values always win, no brand colours or fonts copied.

## What is new in 0.0.12

- Scan report document (PF7-015, owner order 2026-12-12): after any scan, a small **Report** button beside Copy Prompt (popup and pill) copies a capture report built from the existing Blueprint data only, no new capture and no network; the popup also has a small Download report .md link. The report carries the sanitized page URL, date/time, scan mode, extension version and capture viewport; captured counts (sections with names, elements, headings, paragraphs, images, cards and card groups, carousels, videos, icons, buttons, links, forms/fields, badges/pills, accordions, menus/nav items, backgrounds/gradients, animations, hover states tested/changed); what was not captured (Not Detected records, limitations, excluded overlays, merged fragments, low-confidence components with reasons, skipped/hidden elements and why, capture caps); a per-section summary table (name, elements, images, cards, carousel yes/no, confidence); and a coverage summary (captured vs not detected). Full Page reports count body sections only and say header/footer are separate scans. The owner compares the report against the real page visually so weak detection areas can be improved.

## What is new in 0.0.10

- Full Page scope corrected (PF7-014, owner correction 2026-12-12): Scan Full Page now produces the page body sections only. Header and footer are separate scans only (Scan Header / Scan Footer) and are never appended to the Full Page prompt, never counted in its section count, and never listed in its section list, hierarchy tree or asset groups. The Full Page prompt states this scope plainly (part 05 becomes Page Scope). Scan Header and Scan Footer are unchanged, and the export bundle still carries its separate Main/Header/Footer deliverables. Popup and pill share the same generator, so both behave identically.

## What is new in 0.0.09

- Dark hero fidelity (PF7-013, owner comparison 2026-12-12): gradient backgrounds are captured with type, colour stops and positions, background-size/position/repeat and stated per element (section container, descendants, pseudo layers) with a scoped Custom CSS block for Advanced > Custom CSS where native background settings cannot express them; background effects are design, never dropped for a flat colour. Owner correction: the gradient does NOT move unless an animation was actually measured; a gradient with no measured animation is reproduced STATIC with no keyframes or shifting background invented. Animation CSS (scoped pf- keyframes translated from the authored same-origin keyframes body, safe declarations only) is written only when animation name/duration/timing/iteration were measured; an unreadable keyframe body is labelled Not Detected.
- Element order preservation: each section record lists its blocks in measured top-to-bottom order and the builder must not reorder them (a note measured below the button stays below the button).
- Form layout measured: capture records field geometry, arrangement (side-by-side / stacked / mixed rows), column and row gaps, field widths, submit size/position, and whether the form sits bare on the section background or inside its own card surface. Side-by-side fields are never stacked on desktop and a bare form is never wrapped in an invented white card.
- Badge pill measured: pill shape, border, background, padding and icon plus text inside are stated; a badge pill is never flattened to plain text.
- Ready-to-paste CSS, not improvisation (owner follow-up same day): a general limitation rule was not enough, so every measured gap (gradient background, badge pill, form layout, offset decorative shape) now carries a ready-to-paste scoped Custom CSS block labelled with its exact placement (which container/widget Advanced > Custom CSS, which class to add) so the builder copies instead of improvising. Standing instruction: if a measured visual is missing in the rebuild, that is a defect; check each CSS block was pasted. The per-section QA block verifies every ready-to-paste block was pasted in its labelled place.
- Visual QA: heading/paragraph line count mismatch is a FAIL (a two-line centred paragraph rebuilt as one wide line means the measure is wrong), alongside element order, gradient, badge pill and form arrangement checks.

## What is new in 0.0.08

- Container structure guidance (PF7-012, owner guidance): each section is one mother container; two-side sections (hero and normal image/text) use either one row container with the sides separated side by side inside it, or a mother container with two child containers (image side, text side). The prompt states the chosen structure per section with its reason, direction, alignment, gap and child widths, and prefers the lighter structure: fewer containers when the same design and measured layout can be kept, child containers only when alignment, background, padding or responsive stacking needs them. On mobile the two sides stack in measured order unless the section responsive steps state otherwise. Content width frame: 1140px Elementor default is the design frame for every section; each section record states the measured source content width and the scaling ratio to 1140, applied to horizontal sizes, gaps and card widths so nothing is oversized from a big display capture, measured proportions kept and the ratio stated honestly. Card size sense against the 1140 frame (sanity: 3-column near 360px, 4-column near 270px, 2-column near 560px per card after gaps; equal sizes in a row). Long card text uses a See More / Read More toggle with the exact source label where detected (See More where the source uses it), expanding the card accordion-style to the full story readable inside the card and collapsing back. The See More / Read More control is plain text only, no button background, no pill, no border, no shadow, just text on the card background; clicking the text expands; text link colour/weight measured or accent semibold, cursor pointer.

## What is new in 0.0.07

- Elementor layout conventions (PF7-011, owner knowledge addition): design knowledge block in the prompt now carries compact practice conventions, labelled not official rules, measured source values always win, fallback only when a value is Not Detected plus sanity range check. Desktop above 1024px (content width and padding matter, no frame size); Content Width default 1140px, commonly 1200/1280px; breakpoints Tablet 1024px, Mobile 767px, verify in settings; hero min-height 90vh/100vh or 700-800px, boxed Flexbox; section vertical padding desktop 80-120px, tablet 60-80px, mobile 40-60px, mobile side padding 16-20px; inner gap desktop 24-32px, mobile 16-20px; H1 desktop 56-72px, mobile 34-44px, body 16-18px; preview check at 1440px, 1024px, 390px.

## What is new in 0.0.06

- Two-column layout ratio (PF7-010): image column + text column sections state each column width px and percent of the container content width, mandatory column gap px derived from measured column positions (never collapsed, picture and text columns never closer than measured), vertical alignment (top/centre), section max-width and side padding; multi-column rows state every inter-column gap. Standing rule: keep the measured ratio, never let one column swallow the other.
- Image crop analysis: rendered box aspect compared with intrinsic aspect, object-fit/object-position stated; full image visible in the source means full image in the rebuild (matching aspect box or contain, never crop sides with a tall box); cover crops state which sides and by what percent.
- Offset decorative layer exact: offset px on each axis, right peek width, bottom peek height, colour, radius, z-order behind the image; build the shape first at the measured offset, image on top.
- Visual QA self-check block per section with tolerances (image aspect and column ratio within 2 percent, offsets/gaps within 4px, font sizes and section padding exact; fix before the next section) plus proportion/visual-weight design principle, measured values win.

## What is new in 0.0.05

- Section merge refinement (PF7-009): a card-group/row of similar cards with no own h1/h2 heading and the same background as the section above merges into it as components; unnamed small fragments merge into their neighbour; heading-led or background-change bands stay sections. Overlay/toast/notification elements (fixed, role alert/status/log, aria-live, notification containers) are excluded from sections and recorded in limitations as excluded overlays.
- Wide images (16:9 and similar) carry measured max-width, max-height, aspect-ratio box and measured object-fit with the full image visible inside the box; section content containers measured centred state left inset equals right inset with a centre instruction, never left-flush.
- Card carousel behaviour captured from DOM/computed styles without clicking: mechanism (horizontal scroll, scroll-snap type/align, transform track), arrows, dots, autoplay hints, drag/swipe hints, cards fully visible, next-card peek px, gap px, loop hints; prompt states the behaviour and the Elementor rebuild route (Slides/Carousel settings or scoped CSS scroll-snap), Not Detected where unknown.

## What is new in 0.0.04

- Rating pill alignment measured (pill height, padding, line-height, radius, background; text and star optically centred, flex align-items center, scoped Custom CSS where native misaligns); badge bar flagged as a required element where captured, never omitted; tight name-to-date and date-to-comment gaps measured px exact with default card margins zeroed; per-section responsive steps in order (desktop, Tablet device mode, Mobile device mode, measured breakpoints, scoped media-query CSS only at measured values).

## Earlier build notes (version 0.0.02 era)

- **In-page floating pill bar.** The popup's **Show PixelForge Bar** button injects a floating pill bar into the active page (bottom center, draggable, close button, rendered in a shadow root so page CSS cannot break it). Its buttons mirror the popup capture modes: **Scan Section** (click-to-pick, ArrowUp expands to the parent element, ArrowDown shrinks), **Scan Full Page**, **Scan Header** / **Scan Footer** (auto-detected candidate), **Pick Header** / **Pick Footer** (you choose the element), **Cancel**, **Responsive Scan** (the debugger test-width pass, run by the service worker against the stored Blueprint; hover it for the pre-run ladder/debugger/fallback summary), **Open State** / **Arm Open State (5s)** (records a dropdown, menu, accordion, tab or modal the user opens by hand; this manual flow never clicks), **Clear Capture**, and **Export Build Guides** (downloads the export bundle zip: Main Page guide, Header guide, Footer guide and asset manifest; screenshot images are metadata-only from the bar because it cannot read the extension IndexedDB, the popup bundle includes them). A controls summary above the buttons shows the page, mode, target, viewport and data categories before capture starts, and the status line reports progress. High-fidelity is a popup toggle; pill captures use the stored toggle state for the screenshot pass but do not run the matched-rules pass.
- **High-fidelity capture mode.** A new popup toggle. When on, Capture Page runs an extra CDP pass (DOM and CSS domains) over the section roots and their key children (headings, buttons, images, links, form fields; depth and node count capped): `CSS.getMatchedStylesForNode` records the matched author rules with exact units (%, vw, clamp()) plus ::before and ::after matched styles, `CSS.forcePseudoState` captures :hover and :focus computed values (every forced state is released again), and animation evidence (computed animation and transition properties, data-aos attributes, GSAP presence) is stored per component as `component.hifi`. Any CDP failure keeps the normal capture and adds a limitation note.
- **Brain Core powered mapping.** The mapper no longer relies on a small hand-written widget list. `tools/distill-knowledge.js` (repo root) distils the live Elementor Brain Core (`knowledge-pack/`: 130 classic whitelisted widgets, 10,664 widget controls, the 454-control container stack and the 295-control shared Advanced stack) into a small knowledge loader (`knowledge/pack-knowledge.js`: core data plus a widget index) and a series of chunk files (`knowledge/pack-widgets-1.js`, `pack-widgets-2.js`, and so on, 15 chunks, loader and each chunk under the 105,000-byte cap) that carry the full widget records with Phase 3 profiles. The split exists because a single generated file was too large to sync to GitHub; every consumer loads the loader first, then all chunks in order (the loader records the exact list in `PF_PACK.knowledge_files`). At runtime the mapper validates every widget choice against that pack (a missing or blacklisted widget falls back to the nearest whitelisted alternative or a container, and the fallback is noted), assigns captured properties only to native controls that actually exist in the widget's pack control list (responsive values carry the Elementor device suffixes), and turns the rest into gap Custom CSS scoped with the `selector` keyword per the widget's `advanced_selector_target` flavour. The HTML widget exists in the pack data only as a flagged blacklist record and is never mapped.
- **Build guides.** The prompt generator was rebuilt on the mapper. Every widget block now states, in order: the widget and where it lives in Elementor, why it was chosen for that element, what it can do and its known limits (from the pack behaviour notes), the native settings with exact values per device mode (each naming the tested width behind it, untested modes labelled Not Detected), and the gap-filling Custom CSS with the limitation it covers. Gap CSS values come from the high-fidelity matched author rules when available, so exact authored units survive. Header and footer are standalone guide files; the Main Page guide follows the nineteen-part structure and closes with limitations, confidence and the final checklist.
- **Multi-breakpoint capture.** After the normal page capture, PixelForge measures the page again at a configurable ladder of test widths (Standard default: 1440, 1366, 1200, 1024, 880, 768, 600, 480, 375, 360; Wide adds 1920, 1600, 1280; Compact is shorter; custom widths are validated, saved as a setting, and overridable per run) using Chrome debugger device emulation, and merges the differences into Elementor device modes (laptop, tablet extra, tablet, mobile extra, mobile) on each section, header and footer root. Test widths are samples chosen for testing, not authored breakpoints. Emulation uses a fixed profile: height 900px (800px at widths up to 767px), device scale factor 1, mobile/touch emulation up to 767px, recorded per width with the actual inner width the page reported. Raw per width measurements and per-width test conditions are kept in the Blueprint under `responsive_capture`. The pass also re-measures selected key components below root level (nav, logo, headings, hero media, grid/flex containers, first-row cards, form fields, footer columns; capped at 300 with truncation recorded) with identity anchors so reordered or duplicated elements are counted as mismatches instead of merged onto the wrong element, and records appearing/disappearing elements with their hide mechanism. Authored media queries are read from accessible same-origin stylesheets (query text and redacted selector evidence only; declaration values are never read and stylesheet URLs are never fetched; cross-origin sheets that refuse access are counted Not Detected) and parsed into authored breakpoint records, deduplicated and ranked, with print-only queries labelled. Observed layout changes between tested widths are reported as bounded ranges, never as invented exact breakpoints: an exact threshold is claimed only for an authored value confirmed by behaviour on both sides, optionally tightened by refinement probes immediately either side of authored thresholds (strict cap 12, authored first, measured in the same debugger session with the same restore/detach cleanup). The only clicks in the pass are auto-menu clicks: at collapsed-nav widths (1024px and below) PixelForge scores header toggle candidates (aria-expanded/aria-controls, toggle classes, header location, visibility, menu label), clicks ONLY a confidently identified menu/nav toggle, captures the open panel structure/styles/geometry plus a screenshot, then clicks the same toggle to close and verifies closed. Links, submit/form controls, consent, login and purchase patterns are refused even with strong toggle signals; no confident toggle is recorded Not Detected with the detection evidence, never guess-clicked; a toggle click that navigates aborts the attempt, records it, and restores the original URL. This reverses Phase 2 decision D3 for menu toggles only (owner order 2026-12-10); every other state remains user-opened by hand. The Device View preview is deferred by owner and is not built. Layout changes between tested widths are classified (header/nav mode, grid/flex stacking and column counts, typography, spacing, alignment, visibility, overflow, button/form and image behaviour, fluid scaling collapsed over its observed range) and attached to their section and component records. Elementor mapping records assign each behaviour to a native responsive control on a device mode, flag bounded ranges that straddle a baseline device boundary instead of silently assigning them, keep widescreen as a separate min-width layer, and for a confirmed authored threshold that matches no baseline device value record a scoped CSS media query recommendation at the source threshold (Phase 4 generates the scoped CSS at that confirmed threshold and records the translation reference). The baseline Elementor device model is labelled unverified for the target site everywhere it appears; it is never presented as a confirmed target setting. The Master Build Prompt keeps the four classes apart: widths tested, authored breakpoints confirmed or authored-but-unverified, observed change ranges bounded by tested widths (exact threshold Not Detected), and the unverified baseline model, with per-section tablet/mobile summaries sourced only from change records and a QA checklist naming only widths actually tested (plus one pixel either side of confirmed authored thresholds). The pass lives in `responsive.js`, shared by the popup and the service worker.
- **Responsive Scan as a named action (Phase 2 Group O).** The popup and the pill bar both expose **Responsive Scan** with the same pre-run summary: the ladder test widths (test samples, not breakpoints), the Chrome debugger use and banner, emulation restore/detach, and that standard capture remains available without it (base capture stands, responsive data Not Detected). Capture Page runs it automatically; the named button re-runs it on the stored Blueprint. The popup edits the ladder (Standard/Wide/Compact presets or custom widths, **Save Ladder**); invalid input is rejected with the recorded reason before a run or save, and the saved ladder persists across captures. Progress names the width being tested and its position in the ladder, **Cancel Capture** / **Cancel** leaves a clearly partial result, and the completion summary reports widths tested, changes found, thresholds confirmed versus bounded/inferred/unverified, and anything Not Detected, in plain language. Key-width viewport plus header screenshots are taken under emulation at key widths only (1440, 1024, 768, 375 intersected with tested widths); section shots stay at the base width. Auto-menu open-state screenshots (one per collapsed width where the menu was captured) and manual open-state screenshots share the same IndexedDB budget and degrade to metadata-only entries with reasons when it is full.
- **Header and footer as separate Blueprint records.** The page header and footer no longer sit inside the normal section flow; they are stored as `blueprint.header` and `blueprint.footer`, because in Elementor they are built once as Theme Builder templates.
- **Screenshot engine (Phase 1 Group P).** Capture Page and Scan Header/Footer take a viewport screenshot at capture time, header/section/footer crops (scroll-and-crop with marked seams and sticky-header interference recorded, or CDP clip when High-fidelity is on), and a full-page CDP beyond-viewport shot only when High-fidelity is on; without it the full-page entry is honestly Not Detected and the section shots are the record. A normalization record waits for fonts/images within a timeout and records load failures, animation state (recorded, not frozen), carousel active slides and visible overlays; nothing on the source page is hidden except PixelForge's own UI, and that mask is recorded. Every failed shot is a Not Detected entry with a reason; the rest of the capture completes. Screenshot bytes and the Blueprint live in this extension's IndexedDB on this device (the Blueprint JSON carries metadata and references, not image bytes), with quota degradation to downscaled or metadata-only shots. **Clear Stored Capture** (popup and pill bar) deletes the stored Blueprint, screenshot bytes, compare marks and the stored target profile with any designated-page detection; other settings are kept, and exports already made keep the target snapshot they used. The manual Screenshot Compare below stays a separate, distinct tool.
- **Capture QA self-checks (Phase 1 Group R, Phase 2 Group N).** Every Blueprint carries a `capture_qa` record: 21 checks (requested area captured, viewport recorded, fonts/images load status, lazy sections reached or scroll cap noted, screenshot seams/missing areas, overlays recorded, privacy exclusions confirmed, geometry/bounding-box consistency, padding/margin/gap distinction, per-corner radii, unknowns labelled Not Detected, plus responsive checks: differences recorded, threshold classes, no exact value from bounded evidence, identity mismatches counted, width screenshots referenced or explicitly absent, ladder/conditions match, partial honesty, user-opened state honesty, responsive privacy), each `pass`, `fail` or `not-applicable`. The checks run at the end of capture and refresh after the screenshot, responsive and high-fidelity passes. Every failure also appears in the Blueprint limitations and confidence summary, and the popup summary shows the pass/fail counts, so a failed check cannot be hidden by an export.
- **Privacy hardening (Phase 1 Group Q).** Token-bearing URL query/fragment parameters and URL userinfo are stripped from every recorded URL (source, hrefs, assets, backgrounds, fonts, form actions), with counts in the Blueprint; ordinary parameters are kept. Visible email/phone text is kept as design content. Form values, hidden fields, password contents and autocomplete contents are never read. Capture makes no network calls; the deferred WordPress send is unchanged and user-initiated.
- **Elementor knowledge base.** `knowledge/elementor-knowledge.js` holds the hand-written core knowledge: breakpoints and the Additional Custom Breakpoints feature, the flex container model, exact inner CSS target classes and menu paths for the core widgets, and platform rules. The full 130-widget inventory now comes from the distilled pack (above).

## Brain Core identity and update discipline (Phase 3 Groups A-B)

The Brain Core has its own version identity, separate from the
extension version and from the Blueprint `schema_version`.
The loader carries it as `PF_PACK.identity`: `pack_version` derived
from the baseline Elementor/Pro versions, the dump date and a
SHA-256 content fingerprint over every file under `knowledge-pack/`
(for example `kp-e4.4.3-pro4.4.2-20261210-<fingerprint prefix>`),
plus `pack_schema_version`, the baseline environment (WordPress,
PHP, theme and parent theme, Elementor, Elementor Pro, Kit id,
Atomic experiment state), dump and enrichment provenance, and
counts. Baseline values are facts about the dump environment only
and stay labelled unverified for any target site; they are never
presented as a live inspection of a destination site. Every mapping
run records the identity it used in the Blueprint
`elementor_knowledge_version` field (a fresh capture keeps the
labelled placeholder until a mapping run fills it).

How a future pack is produced and adopted (discipline only; no
update channel is built, that is Phase 8):

1. Dump only from a dev or explicitly authorized environment, never
   from a client live site as a test target. Record full provenance
   in `knowledge-pack/meta.json`: WordPress, PHP, theme and parent
   theme with versions, Elementor and Elementor Pro versions, Kit
   id, experiment state, dump date and route, and any enrichment
   date and method. Metadata and original behaviour notes only; no
   plugin source code enters the pack or the repository.
2. Re-read counts and behaviour coverage from the new files (widget
   files, whitelist, excluded Atomic, full/partial coverage) instead
   of copying numbers from prose.
3. Run `node tools/distill-knowledge.js`. The fingerprint and
   `pack_version` change automatically if any pack byte changed;
   regenerating from an untouched pack reproduces the same identity.
   Bump `pack_schema_version` in the distiller only if the pack data
   shape or field meaning changed.
4. Update the A3 integrity expectations in
   `tests/capture/phase3-groups-a-b.test.js` deliberately, in the
   same change, with the new counts re-read from the files; a
   fingerprint mismatch against the shipped loader means the pack
   drifted without regeneration and must be investigated, not
   waved through.
5. Keep the baseline-versus-target wording everywhere: new baseline
   values replace old baseline values, never target facts, and
   unverified-for-target labels stay until target evidence exists
   (Phase 3 Groups H-J).
6. Run the full Node suite and record the result in
   `docs/validation-status.md` as LV; nothing becomes Chrome-verified
   without the owner Chrome session.

## Widget profiles and hand-written reconciliation (Phase 3 Groups C-D)

Every runtime widget record carries a `profile` completing the v4
section 8.2 fields from pack evidence: explicit status
(whitelist/blacklist, classic/not-atomic, free/Pro, plugin
dependency, present-in-baseline, unverified-for-target,
placeable/recommendable, no-controls reason), purpose and ideal use
cases (Inferred from behaviour notes + categories; partial coverage
is Low confidence and stated), control classification counts plus a
per-control role code, group-control types/parents, capped
conditional evidence (owner D3: at most 6 conditional controls with
conditions/short defaults for recommendable widgets, dropped counts
recorded), render structure summary, output classes traced to the
pack render structure or Not Detected, selector-target flavour
(meanings stated once in `PF_PACK.profile_schema.selector_flavours`),
render sample reference, structured limitations, sourced CSS
fallback patterns, known-bugs `none-verified` (not a claim none
exist), evidence sources, last validation date and baseline
versions labelled unverified for the target. The 23
partial-coverage widgets are labelled and lower-confidence in
mapper decisions (full-coverage alternative preferred; shared
stacks never recommended), and known absences (breadcrumbs, the 30
WooCommerce widgets with individual slugs Not Detected) live in
`PF_PACK.absence_records` as Not Detected records routed to
container patterns, never fabricated profiles (owner D4).

The hand-written base is reconciled against the pack at distill
time (`tools/knowledge-profiles.js reconcile`, report fixture
`tests/capture/hand-written-reconciliation.json`): pack control
existence wins for availability, hand-written inner classes/menu
paths stand only with their verification status
(render-sample-verified / pack-note-supported /
hand-written-unverified), and conflicts are recorded with both
claims named on the affected records. Hand-written entries are
merged into generated records as a labelled `hand_written_overlay`
(owner D6); the mapper reads all knowledge through
`mapper.knowledgeFor()` with provenance attached, and pattern
(card-group/faq/nav) plus container profiles in the loader support
container-pattern decisions like widget decisions.

## Decision engine, addons and prompt honesty (Phase 3 Groups E-M)

The mapper runs the six-step Widget Capability Decision Matrix
per component (native control, control combination, container
reconstruction, third-party dependency, Custom CSS gap, final
decision) and stores the records in the Blueprint
`mapping_decisions`, with candidate generation from captured
evidence, low-confidence generic fallback, static-versus-dynamic
rules and evidence-derived reasons. Native controls are matched
before CSS across the widget, container and shared Advanced
stacks (selector-target flavour respected); remaining properties
become classified gaps, and a duplicate check proves no property
is both native-assigned and emitted in gap CSS without a
documented reason. Availability gates reroute or flag Pro
widgets, Custom CSS gaps, breakpoint modes, third-party and
absence-record needs and Atomic targets against the target facts
below, always with the fallback named.

Addon recommendations exist only as justified records: exact
capability gap, trigger evidence, the native checks that failed,
category-first wording with brand names as examples only,
dependency cost and the no-addon fallback. The catalogue has
seven entries (mega-menu panel, conditional form logic, form,
search and login without Pro, slider beyond native, absence
widget), recommendations prefer one addon pack across the page,
and a page that maps natively gets zero recommendations with
native coverage stated sufficient. A 10-check mapping QA family
in `capture_qa` verifies widget existence, target availability
or unverified flags, native-before-CSS, selector scope,
editable content, addon justification and claim traceability;
failures mirror into limitations and the confidence summary.

The prompt states its knowledge honestly inside the existing
structure (the 19-part export is Phase 6, not built): Part 1
names the Brain Core version
`kp-e4.4.3-pro4.4.2-20261210-76ff1bd287d4`, the baseline
environment it was observed in (Elementor 4.4.3, Elementor Pro
4.4.2) and that baseline facts are unverified for the target
until target evidence exists, asking the builder to confirm
target versions when they are unknown. Every element block
names its knowledge source (pack record, pattern or container
profile, behaviour coverage full or partial, evidence sources,
last validation date, decision confidence), traces capability
and each limitation to that record, and says so for
partial-coverage and known-absence decisions. Pro widgets,
Custom CSS blocks, Motion Effects, Theme Builder instructions
and breakpoint instructions carry the unverified flag until
declared or detected evidence supports them, with the source
named. A mapping summary recomputed from the decision records
(widgets with confidence, container patterns, addon
dependencies, CSS gaps, unverified count) closes the prompt.

## Target declaration and detection (Phase 3 Groups H-J and N)

The popup **Target Elementor site** section declares what the
user knows about the destination: Elementor and Pro versions,
Pro present/absent/unknown, Custom CSS and Theme Builder
availability, editor mode and enabled breakpoints, all with
unknown defaults. Invalid input is rejected with the reason
before save. Declared facts are labelled user-declared in every
record and export, never upgraded to detected, and capture and
export keep working with the target entirely unknown. The
profile is remembered locally in `chrome.storage.local` under
`pixelforge.targetProfile.v1` (the storage permission already
granted; no permission was added) until **Clear Target
Profile** removes it (Clear Stored Capture removes it too,
with the stored capture); each export snapshots the profile
it used, so later changes never mutate an export already
made.

**Read Target Signals From This Page** (popup) and **Read
Target Signals** (pill bar) designate that page as a target
page on the user's click and passively read rendered Elementor
markup, asset paths, generator meta and loaded-stylesheet
media-query hints. Detection proves presence only: a rendered
baseline-Pro widget shows Pro is present there, a rendered
Theme Builder location shows Theme Builder is available there,
and observed widgets are available there. It never proves a
full widget registry, a version, licence state, breakpoint
enablement or Custom CSS availability (Custom CSS has no
detection path and stays declared or unknown), and widgets not
observed are Not Detected, not absent. Nothing is read without
the designation gesture; the reader never logs in, clicks,
submits a form or reads input values, passwords, cookies or
tokens. Declared and detected sources are kept separate with
conflicts recorded, and an Atomic target gets a warning that
the plan is classic containers and widgets, with no setting
change recommended.

The pill bar shows the same one-line target summary as the
popup and exports with the same snapshot rules through the
shared `target-ui.js` module and the service-worker profile
contract (`PF_GET_TARGET_PROFILE`, `PF_SAVE_TARGET_PROFILE`,
`PF_SAVE_TARGET_DETECTION`, `PF_CLEAR_TARGET_PROFILE`), which
validates every payload before storage and rejects corrupt
profiles or detections with the prior profile kept. Declaration
editing stays in the popup; the pill summary says where to
change it. All of this is locally verified only (LV: Node
tests and fake Chrome stubs); popup and pill rendering and the
real designated-page reading are not Chrome-verified and go to
the owner Chrome protocol.


## CSS translation engine (Phase 4 Groups A-M)

Custom CSS is the fallback, never the default. Every classified gap from the decision engine becomes exactly one translation record in the Blueprint `css_translations` field (capture keeps the labelled placeholder; mapping fills the records; old Blueprints validate unchanged). A record is emitted (pasteable), reference-only (Custom CSS unavailable on the target, native approximation named, do not paste), or unfillable (no pasteable CSS exists from the captured evidence, limitation and alternative named instead of an empty block).

- **Native first, genuine gaps only.** Properties a verified native control carries stay native instructions. CSS covers only the classified remainder: background patterns and multi-layer backgrounds, mask and compound filter and transform values, text effects, sticky and positioning remainders, pseudo-element decorations, gradient text, multi-layer shadows, clamp() expressions, hover and focus differences, and responsive values with no responsive native control. Keyframe animation and GSAP choreography are never generated as CSS; they carry an expected-fidelity label and a practical alternative.
- **Selector-scoped, never source-copied.** Every rule starts from the `selector` keyword with the widget flavour target (`advanced_selector_target`) and a known inner class where the pack record defines one. Source selectors, classes and IDs are recorded as evidence only, marked never-to-paste, and never appear in generated CSS. No global selectors, no universal reset, no ID selectors. An inner class whose verification status is unverified stays flagged in the record and the prompt. A PixelForge-suggested class is asked for only where no inner target exists at all and the gap needs a child element; the instruction names the exact class and where to assign it (Advanced > CSS Classes), and says the class is PixelForge-suggested, not source-copied.
- **Unsafe-rule filtering on everything, including authored copies.** `expression()`, `behavior`, `-moz-binding`, script and non-image data URLs, `@import` and every other at-rule except generated `@media`, global and reset selectors, content-hiding rules on the element itself, and unknown properties are dropped and recorded with reasons; the safe remainder is kept. `!important` is stripped unless the pairing record justifies it (a determinable source conflict winner), and then recorded. Content declarations on the element itself are dropped because content stays in native editable fields; pseudo-element `content` is kept only as a recorded decoration layer (empty, symbol, counter or attr content), never as page copy; text-bearing pseudo content is dropped and recorded, and recorded values redact text-bearing content and token-bearing URLs so marker strings cannot ride authored copying into records, CSS or the prompt.
- **URL honesty.** Same-origin, relative and data-image `url()` values are kept with an asset-reference label. Unknown-origin URLs are kept only with an explicit unknown-origin label and an asset reference that Phase 5 resolves to an Asset Library record (the label and the record name each other by asset id); nothing is downloaded or rewritten to a Media Library URL during capture, mapping or prompt generation. Token-bearing query parameters are stripped by the privacy rules before emission, and the stripped parameter names are recorded.
- **Pairing and conflict honesty.** Each gap property records authored declarations (source selector, media context, origin, importance, cascade order), the computed value, the chosen value and its basis. Indeterminable conflicts keep both values, name the value used and why, and lower confidence; the prompt wording names both values. A value authored only inside a media query is emitted inside that media context, never as an unconditional desktop rule.
- **Responsive CSS.** A confirmed authored threshold (Source evidence) becomes a scoped media query at exactly that threshold. Otherwise the baseline Elementor device media query is used and labelled unverified for the target; a target-declared device value is labelled user-declared. Bounded or inferred thresholds never become exact media queries, and no breakpoint value is invented. Values returning to the desktop base after a wider override are emitted explicitly; inherited-equal values emit nothing and record the skip.
- **Placement on every block.** Each prompt gap block names the limitation it covers, its classification, the hierarchy path (Theme Builder locations named for header and footer), the paste location (Advanced > Custom CSS on that widget or container), any class to assign first or that none is needed, the `selector` statement, the responsive behaviour, the Left to native controls list (properties intentionally left to native controls), and the Custom CSS availability gate wording. When Custom CSS is unavailable on the target the block is reference-only with the native approximation, and the placement line says do not paste.
- **Summary and QA.** The prompt carries a CSS translation summary recomputed from the records (blocks by kind, emitted and reference-only counts, unfillable gaps, sanitization drops, unverified inner targets, media-scoped blocks; a zero-gap page says so). The popup and pill completion summaries carry the identical CSS line (block count, unfillable gaps, sanitization drops), or say translation is not recorded yet before mapping runs. The `css` QA family in `capture_qa` checks scoped-with-selector, flavour match, unsafe filtered, placement complete, limitation labelled, duplicate documented, media labelled, content not in CSS (pseudo-decoration exception named), url labelled and syntax valid; failures mirror into limitations and the confidence summary, never hidden.
- **Limits, honestly.** Inner-class targets exist only where the pack overlay defines them; other widgets fall back to the flavour base with the fidelity loss recorded. Baseline breakpoint values are unverified for the target until declared. Labelled `url()` asset references resolve to Phase 5 Asset Library records with provenance, destination and download-status honesty (see the Asset Library section below). This engine is locally verified only (LV: Node tests over fabricated components and local fixtures); it is not Chrome-verified, and the combined owner Chrome session in `docs/chrome-validation-protocol.md` (Steps 1-64) is still pending.

## Asset Library (Phase 5 Groups A-L)

Every discoverable asset on the captured page (images, backgrounds, video posters, icons, favicon and social metadata, font files, sprite/mask/border/list/cursor references, embeds and labelled CSS `url()` references) is normalized at mapping time into one deduplicated record per asset in `blueprint.assets`, with variants, usage locations (header, footer, named sections, page), dimension and format evidence, classification with a named basis, provenance and licence honesty, an Elementor destination instruction and a download status. Tracking and hidden-decorative assets are excluded from the library proper and recorded with reasons; screenshot bytes are never asset records and never part of an asset download.

- **No silent downloading.** Capture, mapping, prompt generation and manifest export never request an asset file. A download happens only from an explicit click on a per-asset **Download** button or **Bulk Download Same-Origin Assets** in the popup Asset Library panel, and its real outcome is recorded on the stored Blueprint (status, measured bytes, filename, or the real error). Discovery alone yields `not_verified`, `generated_css`, `inline_vector` or `external_embed`; `downloaded` exists only with a recorded user-triggered outcome, and the store and service worker reject a downloaded claim without one.
- **Download safety.** Requests use credentials omitted and no forged referrer; hotlink protection, paywalls, authentication and access controls are never bypassed, and failures are recorded `restricted` or `missing` with the real error and no retry loop. Only http/https URLs are requested; private, loopback, link-local and metadata hosts and token-bearing parameters are refused before any request, and a redirect to a refused URL discards the bytes. Returned bytes are validated by magic bytes against the recorded kind and file type and the declared content type, capped at 50 MiB, and never executed; an HTML login or error page returned instead of the file is refused, not saved under an image name. SVG is sanitized before saving (script, event handlers, `foreignObject`, `javascript:` URLs and external references removed and named); other files keep their original bytes. Filenames come from the URL path, sanitized, with a kind-correct extension.
- **Bulk scope (decision D2).** Bulk download covers same-origin `not_verified`/`downloadable` assets only, sequentially with progress and cancel, after a licence warning is shown and acknowledged. Cross-origin, possibly-expired (stripped URL parameters), already-downloaded and previously failed assets are skipped and listed with reasons; cross-origin assets can be downloaded individually after their licence and hotlink warnings. Possibly-expired assets always warn before any request, and stripped token values are never restored.
- **Licence honesty.** Provenance records origin class, host, hotlink risk and third-party host category. Licence stays `unknown - confirm authorization` on every record, in the manifest and in the prompt; rights are never claimed. The builder is told to confirm authorization, upload their own copy to the target Media Library and never hotlink the source.
- **Manifest and prompt mapping.** **Download Asset Manifest (JSON)** and **(CSV)** export every library record exactly once (ids, URLs, type, dimensions, usage, destination, status, alt, variants, provenance, licence note) plus the excluded list and recomputed summary counts, without requesting any asset file. The Master Build Prompt carries an Asset Mapping part before Limitations, grouped by header, sections, footer and page, with the same fields and warnings per asset and an honest zero-asset line when none were discovered. The asset summary line (total, by kind, by status, excluded, cross-origin) is recomputed from the records and identical in the prompt, popup and pill.
- **Panel and pill.** The popup panel lists assets grouped by header/footer/sections with lazy `referrerpolicy=no-referrer` thumbnail previews (private and token-bearing URLs are never previewed), open-original links, per-asset download, status and reuse indication; buttons stay disabled with no capture. The pill bar shows the identical asset summary line and its Export Build Guides bundle includes the guides with asset mapping through the shared injection stack. Download outcomes persist in the stored Blueprint in IndexedDB and are removed by Clear Stored Capture with the capture; downloaded bytes themselves are not stored in the Blueprint.
- **QA.** The `assets` QA family in `capture_qa` checks reference resolution, manifest completeness, status honesty, token-free URLs, usage locations, deduplication, destination validity, licence note and summary counts; failures mirror into limitations and the confidence summary like the mapping and CSS families.
- **Limits, honestly.** This is locally verified only (LV: Node tests over fabricated records and fabricated request/save seams, local fixtures); real-browser download behaviour is not Chrome-verified and goes to the combined owner Chrome session. The manifest permissions are unchanged: downloads save through a blob anchor, so no `downloads` permission was added. The full 19-part export structure and separate Header/Footer guide files stay Phase 6.

## What is in this folder

| File | Purpose |
| --- | --- |
| `manifest.json` | Manifest V3 definition: popup, service worker, icons, permissions (`activeTab`, `scripting`, `storage`, `debugger`, plus http/https host access used by the deferred WordPress send path). The `debugger` permission powers the multi-breakpoint measurement passes and the high-fidelity CDP pass; Chrome shows a "PixelForge started debugging this browser" banner while they run, and the debugger is always detached when capture ends. No `web_accessible_resources`: the pill bar receives its stylesheet as text and renders it in a shadow root. |
| `popup.html` / `popup.css` | The popup interface: a pre-capture controls summary, Scan Website, Capture Page, Capture Section, Scan Header, Scan Footer, Pick Header, Pick Footer, Cancel Capture, Download Blueprint, Download Main Page Guide (.md), Download Header Guide (.md), Download Footer Guide (.md), Download Export Bundle (.zip), Send to WordPress (deferred), Show PixelForge Bar, Clear Stored Capture, Capture Open State (5s delay), the Responsive Scan summary/button and ladder settings (preset, custom widths, Save Ladder), the Asset Library panel (grouped asset list with thumbnails, open-original links and per-asset Download, manifest JSON/CSV buttons, bulk download with licence warning, progress and cancel), the Target Elementor site declaration controls with Save/Clear Target Profile and Read Target Signals, the High-fidelity toggle, the WordPress settings fields, and the Screenshot Compare area. No sidebar. |
| `popup.js` | Popup logic: runs captures in the active tab, runs Responsive Scan and the high-fidelity pass, validates and saves the test-width ladder, keeps the current Blueprint, saves settings, downloads the Blueprint JSON and the Master Build Prompt, sends the Blueprint to the frozen WordPress plugin, injects the pill bar, wires the screenshot marking and Compare buttons, and wires the target declaration controls, designated-page signal reading and target-snapshot prompt export through the service-worker profile contract, and wires the Asset Library panel: grouped rendering, manifest export, and explicit-click per-asset and bulk downloads with credentials omitted and outcomes recorded on the stored Blueprint. |
| `responsive.js` | The shared Responsive Scan pass (configurable test-width ladder, debugger emulation, per-width measurement, authored media-query extraction, layout-change detection, threshold bound reporting, Elementor breakpoint mapping, width/state screenshot planning, auto-menu open/close capture at collapsed widths, manual user-opened state records, UI summary shaping). Used by the popup and by the service worker (for the pill bar's Responsive Scan button). |
| `auto-menu.js` | Pure menu/nav toggle detection: candidate scoring, refusal rules (links, form/submit, consent, login, purchase, search), confident/ambiguous/Not Detected detection records with signals and confidence. No DOM access, never clicks itself. |
| `hifi.js` | The optional high-fidelity CDP pass: matched author rules, pseudo-element styles, forced hover and focus states, animation evidence. Popup context only. |
| `asset-library.js` | The Phase 5 Asset Library core: deduplicated asset records with variants, usage, classification, provenance/licence honesty, download status model, destination instructions, JSON/CSV manifest, reference resolution, the download safety core (URL gate, filename sanitizer, magic-byte validation, SVG sanitizer) and user-triggered download orchestration over injected request/save seams, the asset QA family and Blueprint asset validation for the store and service worker. Pure functions, no network or DOM access, locally verified only (LV). |
| `css-translation.js` | The Phase 4 CSS translation core: declaration parsing, unsafe-rule filtering, URL labelling, selector construction and render-structure validation, syntax validation, media-query construction and translation-record safety validation for the store and service worker. Pure functions, locally verified only (LV). |
| `mapper.js` | The Brain Core mapper and Custom CSS gap engine: widget choice with whitelist validation, native control assignment (pack control lists, device suffixes), gap detection and gap CSS generation. Every mapping run stamps the Blueprint `elementor_knowledge_version` with the pack identity it used. |
| `target-ui.js` | Phase 3 Group N shared target wiring for popup, pill and service worker: declaration shaping from plain UI values, one-line known/declared/unverified summary, stored-profile and detection validation before storage, chrome.storage.local load/save/clear under `pixelforge.targetProfile.v1`, and the export snapshot options both surfaces pass to prompt generation. |
| `prompt-generator.js` | The export generator: mapping plan in, four deliverables out (nineteen-part Main Page guide, standalone Header and Footer guides, asset manifest JSON/CSV, bundle zip with export QA; per widget blocks with capability, limits, native settings and gap CSS). |
| `knowledge/pack-knowledge.js` + `knowledge/pack-widgets-N.js` | GENERATED by `tools/distill-knowledge.js` (+ `tools/knowledge-profiles.js`) from `knowledge-pack/`. The loader carries the pack identity, `profile_schema` (v4 8.2 fields, classification rule/role codes, selector flavour meanings, 16 group types, D3/D4/D6 policies), `absence_records`, `pattern_profiles`, hand-written reconciliation summary, provenance, container stack + profile, shared Advanced stack, breakpoint model, style-system essentials and a lean widget index. The 15 chunk files (loader and chunks each under 105,000 bytes) append full records for the 130 classic whitelisted widgets: minimal controls with role codes, capability/render summaries, structured limitations, sourced CSS fallbacks, the full `profile` record, hand-written overlay and conflicts where present. Load order matters: loader first, then every chunk in numeric order (`PF_PACK.knowledge_files`). Do not edit by hand; regenerate with `node tools/distill-knowledge.js`. |
| `knowledge/elementor-knowledge.js` | The hand-written core knowledge base: breakpoints, container model, exact inner CSS target classes and menu paths for the core widgets, native limits and CSS fallback approaches. |
| `pill/pill.js` / `pill/pill-ui.css` | The in-page floating pill bar (shadow DOM, draggable) and its stylesheet, injected programmatically by the popup or the service worker. |
| `compare.js` | The simple Phase 0 screenshot compare: downscales screenshots for storage and computes the pixel mismatch percentage between a marked Source and Clone screenshot. A separate manual tool, distinct from the Group P screenshot engine. |
| `screenshots.js` | The Group P screenshot engine: viewport/header/section/footer/full-page shots, scroll-and-crop stitching with seams, CDP clip/beyond-viewport when high-fidelity is on, normalization record, quota degradation, Not Detected failure entries. |
| `capture-store.js` | IndexedDB storage for the Blueprint and screenshot bytes, chrome.storage.local fallback for small Blueprints, retention pruning and the clear-capture control. |
| `privacy.js` | The D5 URL policy: strips token-bearing parameters and userinfo from recorded URLs. `content/capture.js` carries an identical copy. |
| `capture-qa.js` | The capture/measurement/responsive QA self-checks over a Blueprint (pure functions, no page or Chrome access), preserving and mirroring the mapping, CSS and assets QA families computed at mapping time. `content/capture.js` carries an identical copy; the screenshot, responsive and high-fidelity merges refresh the checks after they run. |
| `content/capture.js` | The capture engine injected into the page: auto-scroll, DOM walk, computed styles, section detection and classification, header and footer routing into their own Blueprint records, per root responsive measurement (`measure` mode), form structure capture, Blueprint assembly, the click-to-pick section picker, and the high-fidelity element tagging modes (`hifi-tag` / `hifi-untag`). |
| `background/service-worker.js` | Receives Blueprints from the section picker and the pill bar, runs the screenshot pass for that tab and stores Blueprint plus screenshot bytes in IndexedDB; injects the capture engine and the prompt stack on pill requests; runs Responsive Scan, serves the saved ladder summary, runs the clear-capture control for the pill bar, and serves the validated target profile contract (get/save profile, save detection, clear) for popup and pill. |
| `icons/` | Extension icons, a gold "P" on a navy rounded square. |

## Load the extension (unpacked)

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension` folder.
4. Pin PixelForge from the extensions menu so its icon sits in the toolbar.

To update after a new release, replace the folder contents and click the reload icon on the PixelForge card in `chrome://extensions`.

## Capture modes and evidence labels

Capture modes, all user-started (page movement is the controlled auto-scroll for lazy loading with scroll restored, plus Responsive Scan auto-menu clicking only the identified menu toggle at collapsed widths and closing it again; nothing else is clicked, and nothing is submitted or logged into):

- **Scan Website** (popup): a quick inventory, no Blueprint.
- **Capture Page** (popup) / **Scan Full Page** (pill bar): the full Blueprint, then screenshots, then Responsive Scan, then the high-fidelity pass when its toggle is on. Each step reports progress in the status line, can be cancelled with **Cancel Capture** / **Cancel**, and degrades with a limitation note instead of failing the capture. A cancelled capture is stored explicitly as partial/cancelled, never as complete.
- **Capture Section** (popup) / **Scan Section** (pill bar): click-to-pick one element subtree. ArrowUp or `+` expands the candidate to its parent, ArrowDown or `-` shrinks back, Enter or click captures, Esc cancels.
- **Scan Header** / **Scan Footer**: captures the auto-detected header/footer candidate. If none is detected, the Blueprint says Not Detected and nothing is guessed. **Pick Header** / **Pick Footer** let you choose the element yourself; that choice is recorded as user-selected evidence.

Every captured value group carries an evidence label: **Source** (read from the page source: DOM attributes, text, authored CSS rules, inline styles), **Measured** (computed styles and geometry at the recorded viewport, screenshots), **Inferred** (rule-based classification, layout reasoning, token roles), or **Not Detected** (sought but unavailable, always with a reason: hidden elements, caps hit, cross-origin iframe interiors, failed screenshots, authored rules when high-fidelity is off). Confidence levels are High / Medium / Low / Not Detected, aggregated in `confidence_summary`. Computed pixel values are never presented as authored declarations.

Screenshot parity note: Capture Page, Scan Header/Footer and the pill bar's Scan Full Page / Scan Header / Scan Footer take the viewport screenshot before the base capture scrolls the page (the pill bar asks the service worker to take it). Picker captures (Capture Section, Scan Section, Pick Header/Footer) have no pre-scroll viewport shot in either UI, because the element is chosen by clicking after the popup closes; their viewport shot is taken after the scroll position is restored. That is the one remaining screenshot difference between the picker path and the button paths, and the shot's `captured_at` time in the Blueprint shows which happened.

**High-fidelity capture** (popup toggle, off by default) means one extra opt-in debugger pass: matched authored CSS rules with exact units (`%`, `vw`, `clamp()`), media-query context and rule origin, pseudo-element rules, and forced hover/focus/active values that are always released afterwards. Chrome shows its standard debugging banner while it runs. With the toggle off, authored rules are labelled Not Detected and the Blueprint works from computed styles plus inline style attributes. Standard capture never needs the debugger for its base evidence; Responsive Scan and the CDP full-page screenshot are the other debugger uses, and each degrades with a limitation when the debugger cannot attach.

**Validation status, honestly:** this build is locally verified only (LV: syntax checks and 472 Node tests over fabricated pages and fake Chrome harnesses). It is **not Chrome-verified** (not CV): no capture mode, screenshot, debugger pass, storage round-trip, target declaration/detection flow or popup/pill rendering has been confirmed in a real Chrome session yet. The owner-run checklist in `docs/chrome-validation-protocol.md` is the step that changes that, per module, with dated evidence in `docs/validation-status.md`.

## The capture flow

### 1. Scan Website

Open any http or https page and click **Scan Website**. PixelForge takes a quick inventory without a full capture: page title, how many top-level sections it detects, and counts of headings, images, videos, forms, links and buttons, plus the current viewport size. Use it to sanity check a page before capturing.

### 2. Capture Page

Click **Capture Page**. PixelForge first performs a controlled auto-scroll through the whole page (stepping by viewport height, with a capped number of steps and total time) so lazy-loaded images and scroll-revealed content appear, then scrolls back to the top. It then walks the rendered DOM and records, for every visible element:

- tag, semantic role guess, class names, its own text (trimmed and capped), link destination, image source and alt text
- bounding box in page coordinates
- computed styles for layout, spacing, flex, background, typography, borders, radius, shadow, object fit/position, opacity, z-index, overflow and transform
- `::before` / `::after` pseudo-element content and colors when present

Elements are grouped into sections (header, main blocks, footer and other top-level blocks) and classified with a confidence score: hero, heading, text, image, video, button, card group, form, FAQ/accordion, nav, header, footer, list, or a generic container fallback. Each component carries an `elementor_mapping` hint for the WordPress side.

Forms are captured as structure only: field type, name, findable label text, placeholder, required flag and width as a percentage of the form, plus the submit button text. **Input values are never read, password fields never yield data, and hidden fields are skipped entirely** because they can carry tokens.

The result is a Blueprint JSON matching the project data contract: `schema_version` "1.0", a unique `capture_id`, `source` (URL and title), `viewports`, frequency-ranked `design_tokens` (colors, typography, radius, shadows), a deduplicated `assets` list (images, videos, font families), `pages[0]` with the captured body `sections`, and dedicated `header` and `footer` records when those elements are detected (they are Theme Builder templates in Elementor, not page sections). If no header or footer is found, the Blueprint carries a limitation note saying so.

After the base capture, PixelForge attaches the Chrome debugger and re-measures every section, header and footer root at the configured test-width ladder (Standard default 1440, 1366, 1200, 1024, 880, 768, 600, 480, 375 and 360; these are test samples, not breakpoints). Each width is measured from the top of the page after layout settles (fonts ready, stable document height/root boxes, within a recorded cap); scroll position is restored afterwards. A failure at one width is recorded for that width and the pass continues; cancel keeps completed widths and marks the pass partial. Chrome shows a debugging banner during these passes; that is expected. Differences, classified layout changes, threshold records and Elementor mapping records are merged as `responsive` data per root component and under `responsive_capture`: the desktop capture stays the base, and each Elementor device mode (laptop from the 1366 pass, tablet extra from 1200, tablet from 1024, mobile extra from 880, mobile from 375) stores only the properties that changed compared with the next wider mode (width, height, padding and margin per side, gap, flex direction, font size, line height, text align, display, border radius). The raw measurements per width are kept under `responsive_capture`. The original viewport is restored and the debugger detached when the passes finish, including when something fails. If the debugger cannot attach (for example because DevTools is open on that tab), the capture still succeeds with the current viewport only, and the Blueprint limitations say the responsive capture was skipped.

If the **High-fidelity capture** toggle is on, a second debugger pass follows: the capture engine tags the section roots and their key children with a temporary attribute, and the pass reads each tagged node through the CDP DOM and CSS domains. Matched author rules are stored with their declared values, so the original units (%, vw, `clamp()`, `calc()`) survive next to the computed pixels; ::before and ::after matched styles come from the same call. For interactive elements the pass forces the :hover state (and :focus where relevant) with `CSS.forcePseudoState`, records the differing computed values, and always clears the forced state again. Animation evidence (computed animation and transition properties, `data-aos` attributes, whether GSAP is loaded) is stored per component as `component.hifi`. Depth (5) and node count (120) are capped; elements that fail to read keep their computed styles and the Blueprint notes the count.

### 3. Capture Section

Click **Capture Section**, then click any element on the page (ArrowUp expands the candidate to its parent, ArrowDown shrinks it). Only that element's subtree is captured, as a single section in its own Blueprint. Press Esc to cancel. Because Chrome closes the popup as soon as you click the page, the picker hands the Blueprint to the service worker, which stores it; reopen PixelForge and the Blueprint is loaded and ready to download or send. A small badge on the extension icon marks a stored section capture.

### 4. The in-page pill bar

Click **Show PixelForge Bar** in the popup and a floating pill bar appears at the bottom center of the page. Drag it by its brand handle; close it with the x button. It runs the same capture paths as the popup without reopening the popup:

- **Scan Section** arms the click-to-pick capture; the picked section is stored as the current Blueprint.
- **Scan Full Page** runs the full capture plus the screenshot pass (run Responsive Scan next for responsive data) and stores the Blueprint.
- **Scan Header** / **Scan Footer** capture the auto-detected candidate; **Pick Header** / **Pick Footer** let you click the element yourself.
- **Cancel** cancels the running capture or pass; the result is stored explicitly partial.
- **Responsive Scan** runs the debugger test-width pass against the stored Blueprint and merges device mode differences, observed changes, thresholds, mappings and the auto-opened mobile/tablet menu (toggle clicked, captured, closed and verified at collapsed widths) into it; hover it first for the pre-run summary (ladder widths, debugger use, no-debugger fallback), and the status line ends with the plain-language completion summary. Ladder editing (presets/custom, Save Ladder) lives in the popup; the pill uses the saved ladder.
- **Open State** / **Arm Open State (5s)** records a dropdown, mega menu, mobile menu, accordion, tab or modal that the user opens by hand (the armed variant gives 5 seconds to open it after clicking the button). This manual flow never clicks anything open; a closed menu is never reported as captured open, and inventoried states not yet captured stay listed as not captured. Responsive Scan separately auto-captures the mobile/tablet menu as described above, with no manual step.
- **Clear Capture** deletes the stored Blueprint, screenshot bytes, compare marks and the stored target profile with any designated-page detection; other settings are kept.
- **Export Build Guides** builds the export set from the latest stored capture and downloads the bundle zip (`pixelforge-<host>-<yyyymmdd>-export-bundle.zip`) with the Main Page guide, Header guide, Footer guide and asset manifest JSON/CSV. Screenshot images are metadata-only from the bar; use the popup bundle to include them.

### 5. Download or send

- **Download Blueprint** saves the current Blueprint as `pixelforge-blueprint-<capture_id>.json`.
- **Download Main Page Guide (.md)**, **Download Header Guide (.md)**, **Download Footer Guide (.md)** and **Download Export Bundle (.zip)** generate the four v4 deliverables from the current Blueprint with host-and-date filenames (`pixelforge-<host>-<yyyymmdd>-main-page-guide.md` and siblings). The Main Page Master Build Prompt follows the nineteen-part structure (source analysis, design system, desktop geometry, responsive analysis, header reference, section reconstruction, container hierarchy, widget configuration, typography and spacing, backgrounds, borders/radius/shadows, asset mapping, interactions, native capability check, Custom CSS index with placement, tablet/mobile instructions, screenshot references, limitations and confidence, final checklist). Header and Footer are standalone guides (Theme Builder workflow, structure, elements, responsive behaviour, their asset subsets, screenshot references, limitations, own checklist); a header or footer that was not captured still gets a guide file stating Not Detected and how to capture it. The bundle zip contains all guides plus the asset manifest JSON/CSV and, from the popup only, the captured screenshot images stored on this device (they can show visible page content, check before sharing); asset files are never bundled or downloaded by exporting. Every element block states the chosen widget and where it lives in Elementor, why it was chosen, what the widget can do and its known limits (from the Brain Core behaviour notes), the native settings with exact values per device mode (setting keys carry their device suffixes and each value names its tested width; untested modes are Not Detected), and a Custom CSS block only where a native limit is hit, with the limitation it covers and its paste location. Every Custom CSS block is generated from the captured values of that element (from the high-fidelity matched author rules when that pass ran) and is scoped with the `selector` keyword, aimed per the widget's Advanced stack flavour and its real inner classes. Export QA checks the nineteen parts, guide separation, asset and screenshot reference resolution, CSS scoping, token-free files and confidence visibility; failures are named in the guide and status line, never hidden. Locally verified only (LV); real Chrome behaviour is pending the combined owner session.
- **Send to WordPress (deferred, not part of v1)** posts it to your site (see pairing below). WordPress building is deferred under plan v4 section 39; the companion plugin is frozen at 0.0.02, and this button exists only for sites that already run it.

### 6. Screenshot Compare (simple, Phase 0)

A quick visual sanity check between the original page and the rebuilt clone. This manual compare is a separate, distinct tool from the Group P screenshot engine that runs during capture: it does not claim guided section comparison, and its marks are stored separately (and deleted by Clear Stored Capture).

1. Open the original page, scroll to the part you want to check, and click **Mark as Source**.
2. Open the built clone page (same tab or a new tab), scroll to the same position, and click **Mark as Clone**.
3. Click **Compare Screenshots**.

Each screenshot is taken with `chrome.tabs.captureVisibleTab`, downscaled to a maximum width of 800 px, and stored in `chrome.storage.local` (`pf_shot_source` and `pf_shot_clone`) together with the page URL and capture time, so the marks survive closing and reopening the popup. Marking a side again replaces its previous screenshot.

For the comparison, both images are normalized to the same size (the smaller width, and the smaller of the two scaled heights), drawn top aligned, and compared pixel by pixel. A pixel counts as different when the sum of its red, green and blue channel differences exceeds 32. The result shows the mismatch percentage, a simple verdict (under 2 percent "Very close", 2 to 10 percent "Close, check details", above 10 percent "Noticeable differences"), and the URL and time of both screenshots so you can confirm which pages were compared. If one side is missing, Compare tells you which one and how to mark it.

## Settings and pairing (deferred WordPress path)

This whole section belongs to the deferred WordPress building path (plan v4, section 39): automatic Elementor page creation is not part of v1. The companion plugin is frozen at 0.0.02 and no longer developed; the Master Build Prompt is the product now. Pairing still works for sites that already run the frozen plugin, and the settings below exist only for those sites.

The popup has two settings fields, saved automatically in `chrome.storage.local` as you type:

- **WordPress URL**: the root URL of the WordPress site running the PixelForge companion plugin, for example `https://your-site.com`.
- **Pairing token**: the token generated in the companion plugin's settings inside WordPress. Treat it like a password; it is stored locally in the extension and sent only as the `X-PixelForge-Token` header over your own site connection.

Send posts the Blueprint JSON to:

```
POST {WordPress URL}/wp-json/pixelforge/v1/blueprint
Header: X-PixelForge-Token: <your pairing token>
```

The popup reports success (including the stored Blueprint ID when the plugin returns one) or the error message returned by the site.

## Known limits of this build

- **Responsive capture covers roots plus key components.** The multi-breakpoint passes measure the root element of every section, the header and the footer, plus selected key components below root level (capped at 300, truncation recorded). Elements outside the selection keep their desktop values in this build; their per device behaviour follows the container settings. Full layout-change classification, header/nav open states, Elementor breakpoint mapping and width screenshots are later Phase 2 groups and are labelled Not Detected until they run.
- **Hover and focus capture needs the High-fidelity toggle.** With the toggle on, hover and focus computed values and matched author rules (original units, `clamp()`, CSS variables) are captured for section roots and their key children, capped at depth 5 and 120 nodes. With the toggle off, only computed styles are captured and the Master Build Prompt works from those.
- **Basic section classification.** Detection is rule-based (landmarks, headings, repeated sibling patterns, class/id keywords) with confidence scores and a generic container fallback. Expect misclassifications on unusual layouts; nothing is silently faked, low confidence stays generic.
- **Animation evidence, not choreography.** With the High-fidelity toggle on, computed animation and transition properties, `data-aos` attributes and GSAP presence are recorded, and entrance animations map to Elementor Motion Effects where a match exists. Scroll choreography, carousels, tabs and popups are not reconstructed in Phase 0.
- **Screenshot Compare is a viewport check, not a full page QA.** It only compares what is visible in the tab at the moment you mark each side, never the full page. Both screenshots are aligned to the top and cropped to the smaller height, so content below that line is not compared at all. Scroll position differences, animations still running, lazy content that has not loaded yet, cookie banners and chat widgets can all skew the score. Capture-time screenshots (viewport, sections, header/footer, CDP full-page with High-fidelity) are separate evidence in the Blueprint; guided comparison is a later phase.
- **Screenshot bytes stay on this device.** They live in the extension's IndexedDB, not inside the downloaded Blueprint JSON (which carries metadata and references). Downloading the Blueprint does not export the images; Clear Stored Capture deletes them. Very large pages can exceed the screenshot storage budget, in which case shots are downscaled or kept as metadata-only entries with a limitation, never silently dropped.
- **Large pages are capped** (element count, tree depth, text length, auto-scroll steps and time) so capture stays responsive; every cap that truncates is recorded in the Blueprint (`capture_record.caps`, limitations and `capture_qa`), never silent.
- Chrome internal pages (`chrome://`, the Web Store, and similar) cannot be captured; Chrome blocks script injection there.

## Troubleshooting

- **Responsive capture skipped (Blueprint limitation mentions the debugger):** the Chrome debugger could not attach to the tab. The usual cause is DevTools being open on that same tab, or another extension already debugging it. Close DevTools for the tab and capture again. The base capture is unaffected either way; only the per width measurements are missing, and the Master Build Prompt then works from desktop values only.
- **High-fidelity capture skipped or partial:** same debugger cause as above, or individual nodes could not be read. The Blueprint keeps the computed styles; its `hifi_capture` record and the limitations list say how many elements were read.
- **A "PixelForge started debugging this browser" banner appears during Capture Page or Responsive Scan:** that is Chrome's standard notice for the `debugger` permission while the responsive passes run. It disappears when capture finishes because PixelForge always detaches, including after errors.
- **Send to WordPress returns the site homepage or a 404 instead of a Blueprint ID:** the WordPress site is almost certainly using Plain permalinks, so the `/wp-json/` routes do not resolve. In the WordPress dashboard go to Settings > Permalinks, choose **Post name** (or any pretty structure) and save. Most real sites already use Post name.
- **Build refused with ATOMIC_EDITOR_ACTIVE:** the target site has Elementor's Atomic Editor on (new Elementor 4.x installs default it on). Turn it off in WP Admin > Elementor > Editor > Settings. PixelForge builds Classic Elementor only and never changes this setting itself.

## Privacy

PixelForge never collects input values, password data, cookies, session tokens or hidden field contents. Token-bearing URL parameters are stripped from every recorded URL; visible email/phone text is kept as design content. Capture only reads the rendered structure and styles of pages you explicitly scan or capture while the extension is open, makes no network calls, and stores the Blueprint and screenshot bytes only in this extension's IndexedDB on this device until you clear them or a newer capture replaces them. Screenshots show the page as you left it; form values visible on screen are your own view and are never extracted.

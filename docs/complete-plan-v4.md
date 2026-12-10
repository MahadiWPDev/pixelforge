# PixelForge — Complete Product & Technical Specification
**Version:** 4.0  
**Updated:** 10 December 2026  
**Product:** PixelForge — Any Website to Native Elementor Build Blueprint  
**Repository:** `MahadiWPDev/pixelforge`  
**Primary deliverable:** A Chrome Extension that analyzes an authorized reference website and exports precise, evidence-backed instructions for rebuilding its page in Elementor.

---

## 0. Version 4.0 — What changed and why

This version consolidates the existing PixelForge plan with the latest product requirements.

### Product direction is now explicit

**PixelForge v1 is an analysis and instruction-generation tool, not an automatic website/page builder.**

The first release will:
1. Inspect an authorized reference website, whether custom-coded, WordPress, or another CMS.
2. Capture its rendered design, DOM structure, CSS, layout geometry, responsive behavior, assets, and observable interactions.
3. Analyze the source design against a versioned Elementor capability knowledge base.
4. Decide which Elementor Containers and native widgets can reproduce each part.
5. Generate a detailed, step-by-step Elementor reconstruction specification.
6. Export four deliverable groups:
   - Main Page Master Build Prompt / Build Specification.
   - Separate Header Builder Guide.
   - Separate Footer Builder Guide.
   - Asset Library with source references, downloads where permitted, and a mapping manifest.
7. Include screenshot references, evidence labels, limitations, and a visual QA checklist.

**It will not automatically create or publish Elementor pages in v1.** The user will use the generated instructions inside Elementor.

### Important corrections to the previous plan

- The WordPress Companion Plugin, REST pairing, direct Elementor document writing, Media Library import, Kit mutation, Theme Builder publishing, rollback, and automated correction loop are deferred.
- The source website does not need to use WordPress or Elementor. It can be custom-coded or use any CMS.
- The destination/rebuild environment is Elementor. The generated instructions must target the actual Elementor and Elementor Pro capabilities available to the user.
- Header and Footer are independent deliverables, not silently merged into the main page prompt.
- The first product goal is high-fidelity, evidence-based reconstruction—not a false promise of guaranteed 100% pixel identity.
- The previous Elementor Knowledge Pack remains valuable, but its captured widget/control inventory is tied to a particular tested environment. It must be versioned and validated against the target Elementor installation before being treated as authoritative.

---

# PART I — PRODUCT DEFINITION

## 1. Product overview

PixelForge is a Chrome Extension that studies the visible and underlying implementation of an authorized website and turns that information into a practical Elementor build blueprint.

The product must answer four questions:

1. **What exactly is present in the reference design?**
2. **How is each visual section, component, and interaction structured?**
3. **Which native Elementor Container/widget/settings can reproduce it most accurately?**
4. **Where native Elementor controls are insufficient, what scoped Custom CSS is required, and exactly where should it be placed?**

The output must be detailed enough that a competent Elementor developer can rebuild the analyzed page without repeatedly inspecting the original website or guessing at important values.

### 1.1 Supported source websites

The source may be:
- Custom HTML/CSS/JavaScript.
- WordPress using Elementor.
- WordPress using another builder or a custom theme.
- Shopify or another hosted CMS.
- Any other website that can be inspected in the browser, subject to browser security and access restrictions.

PixelForge must analyze the rendered page rather than assume that the source uses a particular CMS or builder.

### 1.2 Target build environment

The generated build instructions target:
- Classic Elementor editor and native Flexbox Containers.
- Elementor Free and Elementor Pro widgets, according to the target site's installed versions and registered widget capabilities.
- Native Elementor controls first.
- Scoped Elementor Custom CSS only when native controls cannot reproduce the observed design.

The product must not assume that every user's Elementor installation has the same widgets, breakpoints, experiments, or controls.

### 1.3 Core operating flow

`Select Reference → Capture → Analyze → Measure → Understand Responsive Behavior → Inspect Assets → Consult Elementor Knowledge → Map Components → Generate Guides → Export → Rebuild in Elementor → Visual QA`

The v1 product stops after producing the guides and export package. Rebuilding and final comparison are user-led workflows, with PixelForge supplying the evidence and checklist.

---

## 2. Locked product principles

1. **Evidence before assumptions.** Never invent a pixel value, breakpoint, asset URL, widget capability, or interaction.
2. **Native Elementor first.** Prefer native Containers, widgets, and controls whenever they can reproduce the required result.
3. **CSS only for genuine gaps.** Custom CSS is a fallback for visual behavior that cannot be represented adequately through native controls.
4. **Editable content stays editable.** Text, images, links, form labels, and other content must be assigned to native Elementor widget fields—not embedded in CSS.
5. **No HTML widget as a shortcut.** Do not recommend the HTML widget as the default way to reproduce a section. If an exceptional requirement cannot be represented with supported native widgets, explain the limitation and provide an explicit, reviewed alternative rather than silently using HTML.
6. **No blind source CSS copying.** Source selectors and DOM classes generally do not exist in the Elementor reconstruction. CSS must be translated and scoped to the target Elementor element.
7. **Separate Header and Footer.** Main page, header, and footer receive independent analysis and build guides.
8. **Report uncertainty.** Every important extracted value should identify whether it is Source, Measured, Inferred, or Not Detected.
9. **Respect access and privacy.** Inspect only pages the user is authorized to access. Never collect passwords, cookies, authentication tokens, hidden secrets, or live form values.
10. **No automatic transactions.** Do not submit forms, purchase products, log in, or trigger consequential actions.
11. **High fidelity, honest limits.** PixelForge aims for the closest reproducible result and must disclose what cannot be verified or recreated.
12. **Version compatibility.** Elementor knowledge and generated instructions must identify the environment/version they rely on.
13. **No silent destructive action.** The extension must not modify the source website or the user's WordPress site.
14. **User controls capture.** The user chooses the page/section and starts capture; the extension must clearly show what is being inspected.

---

# PART II — OUTPUTS AND USER EXPERIENCE

## 3. Required exports

### 3.1 Main Page Master Build Prompt

This is the primary deliverable. It must explain how to reconstruct the main page, section by section, using Elementor.

It must include:
- Source page summary and capture conditions.
- Global design system.
- Exact desktop geometry.
- Responsive behavior and tested viewport widths.
- Section-by-section analysis.
- Exact Elementor Container hierarchy.
- Exact widget choices and reasons.
- Native widget settings and values.
- Content fields separated from visual styling.
- Asset references.
- Background, border, radius, shadow, and typography details.
- Hover, focus, active, sticky, scroll, and animation behavior.
- Custom CSS only where required, with exact placement.
- Tablet and mobile build instructions.
- Screenshot references.
- Limitations, confidence, and final QA checklist.

It must not use vague instructions such as “create a beautiful hero section.” It must specify the actual parent/child container tree, widget names, settings, values, content, assets, responsive behavior, and build order.

### 3.2 Header Builder Guide — separate export

The Header Guide must be independently usable and must not require the reader to search the main page prompt for header instructions.

Analyze and document:
- Logo asset, intrinsic dimensions, rendered dimensions, aspect ratio, and link destination.
- Header rows/containers and their hierarchy.
- Header height, width, max-width, gutters, padding, and alignment.
- Navigation item order, labels, typography, spacing, and alignment.
- Dropdown menus: width, position, offset, columns, nested items, icons, images, cards, backgrounds, shadows, and radius.
- Mega menu: columns, groups, card layout, featured content, icons/images, and responsive behavior.
- Hover, focus, active, click, open/close, and keyboard behavior where observable.
- Sticky, fixed, transparent, overlay, and scroll-state behavior.
- Header changes at each tested viewport.
- Desktop-to-mobile navigation transition.
- Mobile menu trigger, panel/drawer, close button, accordion groups, overlay, scroll locking, and animation.
- Elementor implementation: Theme Builder Header workflow, Container tree, Site Logo, Nav Menu or supported equivalent, and any required addon recommendation.
- Exact settings and CSS gaps, including where each CSS block must be placed.
- Screenshot references for desktop, dropdown/mega menu, sticky state, and mobile menu.

If the header behavior cannot be fully inspected (for example, because a menu requires unavailable credentials or a specific user action), label it Not Detected rather than guessing.

### 3.3 Footer Builder Guide — separate export

Analyze and document:
- Footer rows, columns, nested containers, and overall content width.
- Logo and brand description.
- Link groups, headings, labels, and item order.
- Social icons and destinations where available.
- Newsletter/form placement and visible field design.
- Contact information and other visible content.
- Background colors, images, patterns, overlays, borders, and separators.
- Typography, spacing, alignment, column widths, gaps, and responsive stacking.
- Hover/focus behavior for links and icons.
- Mobile/tablet layout changes.
- Elementor implementation: Theme Builder Footer workflow, Container hierarchy, native widgets, settings, content fields, CSS gaps, and asset mapping.
- Screenshot references and final QA checklist.

### 3.4 Asset Library and manifest

The Asset Library must list all discoverable visual assets and fonts used by the analyzed page and its header/footer.

Supported discovery types:
- JPG/JPEG, PNG, WebP, GIF, AVIF where accessible.
- SVG.
- Video sources and poster images where accessible.
- WOFF/WOFF2 and other font files where browser access permits.
- CSS background images.
- Responsive image sources (`srcset`, `sizes`, `<picture>` sources).
- Inline SVG and CSS-generated visual elements, clearly distinguished from downloadable files.

Each asset record should include:
- Unique asset ID.
- Preview/thumbnail where possible.
- Original/source URL.
- Resolved URL if different.
- File type and MIME type.
- Intrinsic width and height.
- Rendered width and height at capture viewport.
- File size when measurable.
- Alt text or accessible label where present.
- Usage location: header, footer, section name, widget/element description.
- Background/foreground classification.
- `srcset` or responsive variant information.
- Download status.
- Download error/restriction details.
- Suggested Elementor destination widget/control.
- Evidence and confidence.

Asset status values:
- `downloadable`
- `downloaded`
- `restricted`
- `missing`
- `generated_css`
- `inline_vector`
- `external_embed`
- `not_verified`

The UI should support:
- Previewing an asset.
- Opening the original URL.
- Downloading an individual file.
- Bulk downloading permitted files.
- Exporting a manifest (JSON and/or CSV).
- Grouping assets by Header, Footer, and page section.
- Showing which assets are reused in multiple places.

**Do not claim that a file was downloaded if it was only discovered.** Cross-origin restrictions, authentication, signed URLs, hotlink protection, expired URLs, CORS, and browser permissions can prevent downloading. Report the actual status.

---

## 4. Extension interface

### 4.1 Main extension entry

Use a compact, clear interface that does not obstruct the reference page.

Suggested actions:
1. `Scan Section`
2. `Scan Full Page`
3. `Scan Header`
4. `Scan Footer`
5. `Responsive Scan`
6. `Assets`
7. `Generate Build Guides`
8. `Export`

The UI may present advanced actions inside a secondary panel to avoid crowding.

### 4.2 Capture controls

Before capture, show:
- Current page URL and title.
- Capture mode.
- Selected viewport width and height.
- Whether high-fidelity debugger capture is enabled.
- Whether the user selected the full page, a section, header, or footer.
- What data categories will be inspected.

During capture, show progress and allow cancellation. A cancelled capture must not be represented as complete.

### 4.3 Results workspace

The results workspace should organize:
- Overview.
- Global design tokens.
- Page sections.
- Header.
- Footer.
- Responsive behavior.
- Elementor mapping.
- CSS translation.
- Assets.
- Screenshots.
- Limitations and confidence.
- Exports.

Every section should link to its evidence: screenshot, DOM node/selector reference, measured geometry, computed/authored style, or asset record.

---

# PART III — CAPTURE AND MEASUREMENT ENGINE

## 5. Deep Capture Foundation

A high-fidelity reconstruction cannot rely on screenshots alone. PixelForge must combine rendered appearance with DOM structure, CSS rules, computed styles, box-model data, and viewport comparisons.

### 5.1 DOM and element capture

For relevant elements, collect:
- Tag name.
- Stable capture-local element ID.
- Relevant class names and attributes.
- Text content, with privacy-safe filtering.
- Parent and child relationships.
- Bounding rectangle.
- Display and visibility.
- Positioning mode.
- z-index.
- Overflow and clipping.
- Transform and opacity.
- Flexbox/grid context.
- Relevant pseudo-elements.
- Link destination.
- Image source and responsive source candidates.
- Accessible name/role where available.

Do not dump the entire page indiscriminately if it creates excessive or sensitive data. Focus on visible design-relevant nodes and preserve parent/child context.

### 5.2 Computed and authored CSS

Capture both:
- Computed styles: what the browser actually applies at the capture state.
- Authored styles: the originating rule, selector, declaration, and media-query context where accessible.

Relevant properties include:
- Width, height, min/max dimensions.
- Display, position, inset, float, clear.
- Flex direction, wrap, grow, shrink, basis.
- Grid template, rows, columns, areas, and gaps.
- Align/justify properties.
- Margin and padding on all four sides.
- Font family, size, weight, line-height, letter-spacing, text-transform, text-decoration.
- Color and opacity.
- Background color, image, size, position, repeat, attachment, blend mode.
- Border style, width, color, and per-corner radius.
- Box shadow and text shadow.
- Overflow, object-fit, object-position.
- Transform, filter, transition, animation.
- Pseudo-element content and styling, where safe and meaningful.

Preserve original units when the authored declaration is available: `px`, `%`, `em`, `rem`, `vw`, `vh`, `clamp()`, `calc()`, `auto`, and other valid CSS values. Do not blindly replace every responsive unit with a computed pixel value.

### 5.3 Geometry and box-model reasoning

`getBoundingClientRect()` alone is not enough to identify margin, padding, and gap.

PixelForge must combine:
- Element bounding rectangles.
- Computed margin and padding.
- Parent and child geometry.
- Flexbox/grid gap.
- Box sizing.
- Border widths.
- Positioning and transforms.
- Margin collapse where applicable.
- Inherited styles.
- Authored CSS declarations and media queries.
- Measurements across multiple viewport widths.

The report must distinguish:
- Element outer bounds.
- Border box.
- Content box where determinable.
- Parent inner content area.
- Space created by padding.
- Space created by margin.
- Space created by flex/grid gap.
- Space that is only inferred from visual geometry.

### 5.4 Page-level geometry

Measure and report:
- Viewport dimensions and device scale factor.
- Main content max-width.
- Actual content width at each tested viewport.
- Left/right page gutters.
- Section boundaries and vertical order.
- Section top/bottom positions and heights.
- Section-to-section distance.
- Container alignment and centering.
- Full-width versus boxed sections.
- Nested content widths.
- Sticky/fixed elements and their offsets.
- Overlapping/positioned elements.
- Horizontal overflow.

### 5.5 Per-section capture schema

For every detected section, record:
- Section ID and suggested descriptive name.
- Screenshot/crop reference.
- DOM root and selector evidence.
- Bounding box.
- Width and height.
- Margin top/right/bottom/left.
- Padding top/right/bottom/left.
- Gap.
- Layout direction.
- Alignment and justification.
- Content width/max-width.
- Background type and values.
- Border and per-corner radius.
- Shadow.
- Position and overflow.
- Child component list.
- Responsive variations.
- Interactions and animations.
- Elementor mapping recommendation.
- Evidence and confidence.

### 5.6 Card/component-level capture

For each card, tile, panel, badge, CTA, form field, icon group, and similar component, inspect:
- Exact location within parent.
- Width/height or sizing rule.
- Horizontal/vertical alignment.
- Inner padding.
- Child spacing.
- Typography.
- Background.
- Border.
- Each corner radius independently.
- Shadow.
- Icon/image size and position.
- Text alignment.
- Hover/focus/active state.
- Responsive changes.
- Parent-child relationship.

Do not assume all cards in a grid have identical styling. Record exceptions individually.

---

## 6. Screenshot and visual capture

### 6.1 Screenshot types

Capture:
- Full-page screenshot where technically reliable.
- Viewport screenshot.
- Section-level screenshots.
- Header screenshot.
- Footer screenshot.
- Dropdown/mega-menu open states.
- Mobile navigation states.
- Hover/focus states where safely triggerable.
- Sticky/scroll states.
- Screenshots at responsive widths.

### 6.2 Screenshot strategy

Preferred capture may use Chrome DevTools Protocol where the user enables the required high-fidelity permission. Standard extension capture must still provide a useful fallback.

Potential methods:
- CDP screenshot capture, including beyond-viewport capture where supported.
- `captureVisibleTab` and controlled scrolling/stitching as fallback.
- Section-level captures for long or dynamically rendered pages.

Do not assume screenshot stitching is perfect. Sticky elements, lazy-loaded content, animations, scroll-triggered behavior, and dynamic layout can create seams or inconsistent states. Mark affected captures.

### 6.3 Capture normalization

For repeatable visual comparisons:
- Wait for fonts and relevant images to load, within a defined timeout.
- Record if any font/image failed to load.
- Freeze or record animations where feasible.
- Record carousel active slide.
- Record visible cookie banners, chat widgets, and overlays.
- Do not silently hide page elements in the source capture.
- If a mask is used for later comparison, record exactly what was masked and why.

---

# PART IV — RESPONSIVE INTELLIGENCE

## 7. Responsive and breakpoint analysis

PixelForge must distinguish between:
- A viewport width used for testing.
- A CSS media-query breakpoint.
- An Elementor device breakpoint.
- A responsive layout change observed at a particular width.

These are not automatically the same.

### 7.1 Viewport test ladder

A configurable test ladder may include widths such as:
- 2400
- 1920
- 1600
- 1440
- 1366
- 1280
- 1200
- 1024
- 880
- 768
- 600
- 480
- 430
- 390
- 375
- 360
- 320

These are test samples, not assumed breakpoints. The capture engine should allow the user to change the ladder and should avoid testing redundant widths unnecessarily.

### 7.2 Detect actual layout changes

Compare across widths:
- Header height and navigation mode.
- Desktop nav to mobile menu transition.
- Container width and page gutters.
- Column count and stacking order.
- Flex direction and wrapping.
- Grid columns and gaps.
- Image size, crop, and placement.
- Typography and line wrapping.
- Padding and margin.
- Element visibility.
- Alignment and justification.
- Card sizing.
- Sticky/fixed behavior.
- Overflow and horizontal scrolling.
- Button width and stacking.
- Footer columns and order.

### 7.3 Breakpoint discovery

Use authored media queries where accessible and validate with rendered differences.

For each detected change, report:
- Last tested width before the change.
- First tested width after the change.
- Authored media-query threshold if found.
- Observed behavior.
- Whether the exact threshold is confirmed or only bounded by test samples.
- Confidence.

Do not claim an exact breakpoint merely because a layout changed between two sampled widths.

### 7.4 Elementor responsive mapping

Map source behavior to the target Elementor installation:
- Base/desktop settings.
- Tablet settings.
- Mobile settings.
- Additional Elementor breakpoints only if actually enabled and available.
- Scoped CSS media queries for source behaviors that do not align with target Elementor breakpoints.

The guide must explain the exact Elementor responsive control or CSS media query to use. Do not assume every installation has the same breakpoint configuration.

---

# PART V — ELEMENTOR KNOWLEDGE BRAIN

## 8. Elementor Knowledge Pack

The Knowledge Pack is the decision engine that prevents PixelForge from recommending the wrong widget or inventing unsupported controls.

### 8.1 Existing baseline inventory

The existing plan records a Knowledge Pack extracted from a specific environment:
- WordPress 7.2.
- PHP 8.3.37.
- Hello Elementor Child 2.0.0.
- Elementor 4.4.3.
- Elementor Pro 4.4.2.
- 153 total widgets in that capture.
- 130 Classic whitelist widgets.
- 23 Atomic-excluded widgets.
- 48,665 control dump entries including shared stacks.
- 10,961 unique controls.
- 16 group-control types and 2,286 fields.
- Per-widget render samples and selector-target notes.

These are **baseline facts from that captured environment**, not universal Elementor constants. Preserve the existing dataset and its provenance. Do not silently overwrite or relabel it as current for every user's site.

### 8.2 Versioned widget profiles

Each widget profile should include:
- Widget name and slug.
- Category.
- Free/Pro/third-party classification.
- Plugin dependency.
- Elementor/Pro version observed.
- Availability status.
- Whitelist/blacklist status.
- Purpose and ideal use cases.
- Content controls.
- Layout controls.
- Style controls.
- Typography controls.
- Responsive controls.
- Advanced controls.
- Group controls and their fields.
- Conditional controls and dependencies.
- Render wrapper and HTML structure.
- Output CSS classes/selectors.
- Selector target behavior.
- Default render sample.
- Known limitations.
- Known bugs or compatibility notes, if verified.
- Recommended CSS fallback patterns.
- Evidence source and last validation date.

### 8.3 Target environment detection

When a user is preparing a build for a specific Elementor site, the knowledge layer should validate:
- Elementor version.
- Elementor Pro version.
- Active/available widgets.
- Active experiments/features that affect widget availability.
- Enabled breakpoints.
- Registered third-party widgets where detectable.
- Custom CSS availability (including Pro requirement).
- Theme Builder availability and relevant constraints.

If target-site detection is not available in v1, the export must ask the user to confirm the Elementor/Pro version and must label unverified capabilities. It must not present the baseline inventory as a live inspection of the destination site.

### 8.4 Widget Capability Decision Matrix

For every source component, run this decision process:

1. **Native Control Check**  
   Is there a native Elementor widget/control that reproduces the required content and style?

2. **Control Combination Check**  
   Can the correct result be achieved by combining multiple native controls or widgets?

3. **Container Reconstruction Check**  
   Can nested Flexbox Containers recreate the structure while keeping content editable?

4. **Third-party Dependency Check**  
   Is a supported addon genuinely necessary? Is the dependency worth introducing?

5. **Custom CSS Gap Check**  
   Which exact visual properties remain unsupported after native mapping?

6. **Final Mapping Decision**  
   Choose the best maintainable native structure and document any CSS/addon limitation.

### 8.5 Mapping rules

- Use Containers for layout and widgets for content/behavior.
- Do not add meaningless wrapper containers.
- Keep a parent container when it owns background, positioning, width, overflow, or shared layout.
- Use the most specific suitable native widget only when its actual capability matches the reference.
- If confidence is low, prefer a clear generic Container + Heading/Text/Image/Button structure over an incorrect specialized widget.
- Use static card grids as Container/grid/flex structures, not Loop Grid.
- Recommend Loop Grid only for actual dynamic CMS/product query content.
- Use Theme Builder concepts in Header/Footer guides, but do not create/publish templates automatically in v1.
- Use a Pro Form or another verified form widget only when the target environment supports it; form backend configuration remains a separate user task.
- Never invent a widget or setting that is absent from the validated capability data.

### 8.6 Elementor mapping examples

| Source pattern | Preferred Elementor reconstruction |
|---|---|
| Section/row/column wrapper | Flexbox Container |
| Hero with background and overlay | Parent Container background/overlay + nested content Container |
| Heading and paragraph | Heading + Text Editor |
| CTA | Button |
| Responsive image | Image widget with suitable object-fit/object-position |
| Card grid | Grid/flex Container + per-card Container or verified Icon Box/Image Box |
| Pill/badge | Small Container or suitable Button without link |
| Contact form | Verified native/Pro form widget, or documented addon |
| FAQ | Accordion/Toggle widget if behavior matches |
| Tabs | Tabs widget if available and behavior matches |
| Navigation | Header guide using available Nav Menu equivalent and real WP menu |
| Mega menu | Verified native/addon capability; otherwise documented nested menu approximation |
| Slider | Verified Slides/Carousel widget or recommended plugin |
| Pricing table | Price Table or documented custom Container composition |
| Footer | Theme Builder Footer guide |
| CMS/product listing | Loop Grid only for actual dynamic query data |

Plugin recommendations must be justified by a capability gap, not inserted by default. Keep addon dependencies minimal and state the exact feature for which each is needed.

---

# PART VI — CSS TRANSLATION ENGINE

## 9. Source CSS to Elementor CSS translation

The source website's CSS cannot usually be copied directly. Its classes, IDs, DOM hierarchy, and wrapper structure will not exist in the new Elementor page.

PixelForge must translate the visual intent into the target structure.

### 9.1 Translation pipeline

1. Capture the source computed style.
2. Capture the authored CSS declaration and media-query context where accessible.
3. Identify which source element and parent/child relationships own the style.
4. Check the matched Elementor widget/container native controls.
5. Apply native settings for supported properties.
6. Isolate only the remaining unsupported properties.
7. Rewrite selectors for the Elementor target structure.
8. Scope the CSS to the exact target widget/container.
9. Add responsive rules where needed.
10. Explain exactly where the CSS belongs in Elementor.
11. Validate selector assumptions against the widget's known render structure.
12. Include the CSS block and a short explanation in the exported guide.

### 9.2 Native-first rule

Before generating CSS, check whether the target widget or Container has a native control for:
- Width/height.
- Padding/margin.
- Gap.
- Alignment.
- Typography.
- Color.
- Background.
- Border/radius.
- Shadow.
- Position.
- Responsive visibility.
- Hover/focus styling.
- Motion/transition.

If a native setting can reproduce the design, use it. Do not generate duplicate CSS for the same property without a documented reason.

### 9.3 Selector rewriting

- Never assume source classes such as `.hero-card` exist in Elementor.
- Prefer Elementor Custom CSS's scoped `selector` keyword when supported.
- For a nested child, use a target class or a verified Elementor output selector, and explain where the class is assigned.
- Follow the widget's validated selector-target profile. Some widgets target the wrapper; others target `.elementor-widget-container`.
- Do not use overly broad selectors such as `h2`, `.button`, or `img` globally.
- Do not leak CSS into other sections or pages.
- Avoid brittle selectors that depend on generated element IDs unless the export explains their lifecycle.

### 9.4 CSS placement instructions

Every CSS block must identify:
- Target Container or widget name.
- Its position in the hierarchy (for example: `Hero > Right Column > Decorative Pattern`).
- Whether the CSS goes in the Container or widget's Advanced → Custom CSS.
- Any CSS class that must be assigned first.
- Whether the code uses `selector`.
- Responsive breakpoint behavior.
- Which properties are intentionally left to native Elementor controls.

### 9.5 Example translation

Source CSS:
```css
.hero-card {
  padding: 32px;
  border-radius: 24px 24px 0 0;
  background-image: radial-gradient(circle, rgba(255,255,255,.18) 1px, transparent 1px);
  background-size: 18px 18px;
}
```

Elementor translation:
- Use the native Container padding control for `32px`.
- Use native per-corner radius controls for `24px 24px 0 0`.
- Use Custom CSS only for the radial pattern if the target background controls cannot represent it.

Scoped CSS example:
```css
selector {
  background-image: radial-gradient(circle, rgba(255,255,255,.18) 1px, transparent 1px);
  background-size: 18px 18px;
}
```

This is an illustration of the translation method, not a claim that every widget/container exposes the same controls. Validate the target element and CSS placement first.

### 9.6 CSS features to inspect

- Linear/radial/conic gradients.
- Multiple background layers.
- Background blend modes.
- Overlay layers and opacity.
- Repeating patterns.
- SVG and image backgrounds.
- Pseudo-elements (`::before`, `::after`).
- Clip paths and masks.
- Complex borders and shadows.
- Text effects.
- Transforms and filters.
- Hover/focus/active states.
- Transitions and keyframes.
- Responsive media queries.
- Sticky/fixed positioning.

For unsupported or risky effects, label the expected fidelity and provide an alternative if practical.

---

# PART VII — VISUAL DESIGN SYSTEM AND COMPONENT ANALYSIS

## 10. Global design system extraction

Before writing the build prompt, create a design-token summary.

Capture:
- Primary, secondary, accent, background, surface, text, muted, border, and state colors.
- Color usage locations.
- Font families and font sources.
- Font weights actually used.
- Heading scale.
- Body text scale.
- Line heights and letter spacing.
- Spacing scale where repeated patterns indicate one.
- Common content widths.
- Common section paddings.
- Border widths/styles.
- Radius scale, including asymmetric corner patterns.
- Shadow presets.
- Button dimensions and styles.
- Icon family/style where detectable.
- Image aspect ratios and crop behavior.

Each token must include sample occurrences and evidence. Do not invent a tidy design system if the source uses inconsistent one-off values; report both recurring tokens and exceptions.

## 11. Typography inspection

For each text element, capture:
- Exact text where safe and visible.
- Font family and fallback stack.
- Font size.
- Font weight.
- Line height.
- Letter spacing.
- Text transform.
- Text decoration.
- Color and opacity.
- Text alignment.
- Max width.
- Margin and spacing to adjacent elements.
- Responsive changes and line wrapping.

Record whether the font is:
- System font.
- Google Font.
- Self-hosted font.
- External font.
- Unknown/not verified.

If the original font cannot be obtained or legally reused, recommend the closest available substitute and state that visual differences may remain.

## 12. Background and decorative visual analysis

For every section/container, inspect:
- Solid color.
- Gradient type and stops.
- Background image/video.
- SVG or raster patterns.
- Background size, position, repeat, attachment.
- Overlay color and opacity.
- Blend mode.
- Multiple background layers.
- Pseudo-elements.
- Decorative shapes.
- Clip-path/mask.
- Border and separator.
- Positioning relative to content.
- Responsive changes.

The report must identify whether a pattern is:
- A downloadable asset.
- Inline SVG.
- CSS-generated.
- Pseudo-element-generated.
- Not detected.

## 13. Borders, corner radius, and shadows

Record:
- Border width/style/color per side where different.
- Top-left, top-right, bottom-right, bottom-left radius independently.
- Box-shadow x/y offset, blur, spread, color, inset.
- Text shadow where relevant.
- Hover-state changes.
- Responsive changes.

Do not collapse asymmetric values into a single generic radius.

---

# PART VIII — INTERACTIONS AND MOTION

## 14. Interaction inspection

Capture observable behavior for:
- Hover.
- Focus.
- Active.
- Click/open/close.
- Dropdowns.
- Mega menus.
- Accordions.
- Tabs.
- Carousels/sliders.
- Sticky headers.
- Scroll-triggered changes.
- Modal/drawer overlays.
- Mobile navigation.
- Form field visual states.
- Button/link transitions.

Record the trigger, resulting state, duration/transition if measurable, and whether the state was actually tested.

### 14.1 Animation analysis

Detect where possible:
- CSS transition properties.
- CSS keyframes.
- Scroll-triggered animation libraries.
- GSAP or other animation frameworks.
- AOS/WOW-style effects.
- Lottie references.
- Video/canvas/WebGL-based effects.

Map to native Elementor Motion Effects or other verified features only when the behavior matches. Otherwise provide a scoped CSS approximation or mark the behavior as requiring custom development.

Do not claim that a complex JavaScript animation can be recreated with a simple Elementor entrance animation if the behavior is materially different.

---

# PART IX — MASTER BUILD SPECIFICATION FORMAT

## 15. Required structure of the Main Page export

Every Main Page Master Build Prompt must follow this structure.

### 01. Source Website Analysis
- URL and page title.
- Capture date/time.
- Tested viewport dimensions.
- Source type if detectable.
- Capture limitations.
- Full-page and section screenshot references.

### 02. Global Design System
- Color tokens.
- Typography.
- Spacing.
- Widths.
- Radius.
- Shadows.
- Buttons.
- Icon style.
- Asset/font notes.

### 03. Desktop Layout Geometry
- Viewport.
- Main max-width.
- Page gutters.
- Section widths/heights.
- Section vertical positions and spacing.
- Container alignment.
- Grid/flex behavior.
- Overlaps and positioned elements.

### 04. Breakpoint and Responsive Analysis
- Tested viewport widths.
- Authored breakpoints.
- Observed change ranges.
- Layout transitions.
- Elementor mapping.
- Unverified breakpoint thresholds.

### 05. Header Reference
- Short summary and link/reference to the separate Header Builder Guide.
- Do not duplicate the full guide here.

### 06. Section-by-Section Reconstruction
For each section:
- Source screenshot/crop.
- Section name and purpose.
- Geometry.
- Background.
- Parent/child structure.
- Content and asset references.
- Interaction.
- Responsive differences.
- Confidence/evidence.

### 07. Elementor Container Hierarchy
Show an explicit tree, for example:
```text
Page
└── Hero — Parent Container
    ├── Left Content Container
    │   ├── Badge — Text/Container
    │   ├── Heading
    │   ├── Text Editor
    │   └── Button
    └── Right Visual Container
        └── Image
```
The actual tree must be derived from the captured page, not copied from this example.

### 08. Widget Placement and Configuration
For every node, specify:
- Exact widget/container name.
- Why it was selected.
- Content fields.
- Native controls and values.
- Layout settings.
- Responsive overrides.
- Known capability limitations.

### 09. Exact Typography and Spacing
- Font settings per element.
- Margin/padding/gap values.
- Units and evidence.
- Responsive changes.

### 10. Background and Pattern Reconstruction
- Native background settings.
- Overlays.
- Gradients.
- CSS patterns.
- Pseudo-elements.
- Exact CSS placement where needed.

### 11. Border, Radius, and Shadow Analysis
- Per-side border.
- Four-corner radius.
- Shadow values.
- Hover-state differences.

### 12. Asset Mapping and Original Files
- Asset IDs.
- Original URLs.
- Download status.
- Intended Elementor widget/control.
- Alt text.
- Dimensions and responsive variants.

### 13. Hover, Focus, and Animation Behavior
- Trigger and state.
- Native Elementor mapping.
- CSS/JS limitation.
- Required manual action.

### 14. Native Elementor Capability Check
- Native controls used.
- Controls unavailable.
- Widget limitations.
- Addon recommendations and reasons.

### 15. Custom CSS Translation and Placement
- Exact target widget/container.
- CSS class/selector.
- Full copy-pasteable CSS.
- Placement instructions.
- Responsive media queries.
- Explanation of why native settings were insufficient.

### 16. Tablet and Mobile Instructions
- Per-section changes.
- Container direction/order.
- Widths and gaps.
- Typography.
- Visibility.
- Image crop.
- Header behavior.
- Footer reference.

### 17. Screenshot References
- Source screenshots and viewport labels.
- Section crops.
- Interaction-state captures.
- Any incomplete or stitched screenshots.

### 18. Known Limitations and Confidence
- Source evidence.
- Measured values.
- Inferences.
- Not detected.
- Restricted assets.
- Unsupported effects.
- Confidence by section/component.

### 19. Final Elementor Build Checklist
A practical sequence to follow in the Elementor editor, followed by a visual QA checklist.

---

## 16. Exact Elementor build instruction format

Every section must have an actionable build sequence.

Example structure (values below are placeholders and must never be reused as measured source values):

1. Add a parent Flexbox Container.
2. Set its content width and maximum width to the measured source values.
3. Set direction, justify-content, align-items, and gap according to captured geometry.
4. Add two child Containers.
5. Configure each child width/flex basis from the source layout.
6. Add the exact native widgets in the specified order.
7. Enter text, link, image, and alt text in native content fields.
8. Apply typography, spacing, colors, borders, radii, and shadows using native controls.
9. Apply tablet/mobile overrides using the target site's actual Elementor breakpoints.
10. Add only the documented CSS gap blocks to the specified element.
11. Compare the result with the linked source screenshot.

Do not output vague instructions or unexplained values. Every value must carry its unit and evidence status.

---

# PART X — EVIDENCE, CONFIDENCE, AND LIMITATIONS

## 17. Evidence labels

Every important value should be tagged with one of these labels:

- **Source** — Directly read from an authored source rule, DOM attribute, asset metadata, or explicit page data.
- **Measured** — Measured from rendered geometry or repeatable browser observation.
- **Inferred** — Derived from multiple pieces of evidence, but not directly declared.
- **Not Detected** — Could not be determined from the available capture.

Examples:
- `max-width: 1200px — Source`
- `left gutter: 32px — Measured at 1440px viewport`
- `section spacing likely uses parent gap — Inferred`
- `mobile menu animation duration — Not Detected`

Where values vary across widths, report the viewport and state rather than selecting one value as universal.

## 18. Confidence scoring

Confidence should be assigned at the component/property level, not only as one overall score.

Suggested meanings:
- High: directly sourced or consistently measured across repeated captures.
- Medium: supported by multiple observations, but one detail remains uncertain.
- Low: inferred from appearance or incomplete interaction/capture.
- Not Detected: insufficient evidence.

Do not turn confidence into false numerical precision. If a numeric score is used, document the scoring method.

## 19. Known technical and visual limits

PixelForge cannot guarantee an exact clone in every situation.

Potential limits include:
- Fonts that are unavailable, licensed, blocked, or substituted.
- Assets blocked by CORS, authentication, hotlink protection, signed URLs, or site policy.
- Dynamic content and personalized content.
- Server-rendered or authenticated states not available to the user.
- Closed shadow DOM.
- Cross-origin iframes.
- Canvas and WebGL.
- Complex GSAP/JavaScript choreography.
- Browser-specific rendering differences.
- Dynamic heights, content changes, and A/B tests.
- Sticky/lazy-load behavior that changes during capture.
- Missing source maps or inaccessible authored CSS.
- Third-party widgets and embedded services.
- Differences between source and destination fonts, browser, OS, Elementor version, theme, and global styles.

For each limitation, explain its effect and whether a practical approximation exists.

---

# PART XI — ASSET LIBRARY TECHNICAL SPECIFICATION

## 20. Asset discovery pipeline

Discover assets from:
- `<img>` elements.
- `<picture>` and `<source>`.
- `srcset` and `sizes`.
- CSS `background-image`.
- Pseudo-element backgrounds.
- Inline SVG.
- External SVG/image URLs.
- Video and poster attributes.
- Font-face declarations.
- Relevant icon fonts or SVG sprite references.

Avoid collecting irrelevant tracking pixels, analytics images, and hidden decorative assets unless they materially affect the visible design.

## 21. Asset download and safety

- Download only assets the user is authorized to access and reuse.
- Respect browser origin/security restrictions.
- Validate file type and actual response content.
- Do not trust filename extensions alone.
- Sanitize SVG before offering it as a reusable local asset.
- Never execute downloaded scripts.
- Do not fetch arbitrary internal/private network addresses.
- Do not bypass authentication, access controls, or hotlink restrictions.
- Record errors rather than silently retrying indefinitely.
- Preserve original file bytes when download succeeds.
- Do not upscale or convert the original without user instruction.

## 22. Asset manifest structure

Suggested JSON shape:
```json
{
  "schema_version": "1.0",
  "source_url": "https://example.com/",
  "assets": [
    {
      "asset_id": "asset-001",
      "source_url": "https://example.com/path/image.webp",
      "file_type": "image/webp",
      "intrinsic_dimensions": {"width": 1600, "height": 900},
      "rendered_dimensions": {"width": 720, "height": 405},
      "used_in": ["Hero / Right Visual"],
      "suggested_elementor_target": "Image widget",
      "download_status": "downloaded",
      "alt": "Example image"
    }
  ]
}
```
This is a schema illustration. Actual URLs, dimensions, IDs, and status must come from capture results.

---

# PART XII — BLUEPRINT DATA MODEL

## 23. Versioned internal Blueprint

The extension should maintain a versioned, structured data model so analysis and exports are reproducible.

Top-level fields:
- `schema_version`
- `capture_id`
- `source`
- `capture_environment`
- `viewports`
- `design_tokens`
- `page_geometry`
- `sections`
- `header`
- `footer`
- `assets`
- `fonts`
- `interactions`
- `elementor_environment` (known, detected, or unverified)
- `elementor_knowledge_version`
- `mapping_decisions`
- `css_translations`
- `screenshots`
- `limitations`
- `confidence_summary`
- `exports`

Component fields:
- Stable capture-local ID.
- Component type.
- Source selector/evidence.
- Parent ID.
- Child IDs.
- Bounding box.
- Box-model values.
- Layout rules.
- Authored styles.
- Computed styles.
- Responsive variations.
- Interaction states.
- Asset references.
- Elementor mapping recommendation.
- Native controls used.
- CSS gaps.
- Evidence labels.
- Confidence.

The Blueprint must preserve the distinction between raw capture evidence and derived mapping decisions.

---

# PART XIII — QA AND VALIDATION

## 24. v1 QA philosophy

Although v1 does not automatically build pages, it must validate the quality and completeness of its own analysis and exports.

### 24.1 Capture QA
- Was the requested page/section actually captured?
- Are viewport dimensions recorded?
- Did fonts and images load?
- Were lazy-loaded sections reached?
- Are screenshot seams or missing areas present?
- Were dynamic overlays recorded?
- Are privacy-sensitive values excluded?

### 24.2 Measurement QA
- Are geometry values consistent with bounding boxes?
- Are padding, margin, and gap distinguished?
- Are per-corner radii preserved?
- Are responsive differences recorded?
- Are unknown values marked Not Detected?

### 24.3 Elementor mapping QA
- Does every recommended widget exist in the selected Knowledge Pack version?
- Is it available in the target environment or marked unverified?
- Are native settings preferred over CSS?
- Is the CSS scoped to the correct Elementor target?
- Are content fields editable?
- Are addon recommendations justified?

### 24.4 Export QA
- Does the Main Page guide contain all required sections?
- Are Header and Footer guides separate?
- Does every asset reference resolve to a manifest entry?
- Are CSS blocks copy-pasteable?
- Is every CSS block accompanied by placement instructions?
- Are screenshot references present?
- Are confidence and limitations visible?
- Can another developer follow the build steps without guessing?

## 25. Future visual comparison

A later phase may add a guided comparison workflow:
- User captures the rebuilt Elementor page.
- PixelForge compares source and destination at matching viewport sizes.
- Compare full page and individual sections.
- Compare structure, geometry, typography, image crop, color, and spacing.
- Mask only documented dynamic regions.
- Produce a mismatch report with likely causes and suggested Elementor settings.

A pixel-difference percentage must not be the only quality metric. Font rasterization, browser rendering, dynamic content, and antialiasing can create pixel differences without meaningful layout errors.

Automated correction is not part of v1.

---

# PART XIV — SECURITY, PRIVACY, AND PERMISSIONS

## 26. Browser extension security

- Use Manifest V3.
- Request the minimum permissions required.
- Prefer `activeTab` and user-initiated capture.
- Make debugger/high-fidelity capture an explicit optional mode if it requires broader permission.
- Explain why a permission is needed before requesting it.
- Do not persist page content longer than necessary without user action.
- Do not transmit captured page data to an external server in v1 unless a future feature explicitly requires it and the user is informed.
- Keep local exports under the user's control.
- Protect extension messaging and validate message schemas.
- Treat all source-page content as untrusted input.
- Avoid executing source-page scripts or downloaded code.

## 27. Privacy exclusions

Never collect:
- Passwords.
- Cookies.
- Session IDs.
- Authentication tokens.
- Hidden form values.
- User-entered form values.
- Payment details.
- Private personal data unrelated to design reconstruction.
- Secrets embedded in inline scripts or page configuration.

Visible labels and placeholders may be captured when necessary for design reconstruction. Form values must not be captured.

---

# PART XV — ARCHITECTURE AND PROJECT STRUCTURE

## 28. v1 architecture

Primary runtime: Chrome Extension, Manifest V3, plain JavaScript for the current codebase.

Suggested modules:
```text
pixelforge/
├── extension/
│   ├── manifest.json
│   ├── background.js
│   ├── content.js
│   ├── popup/
│   ├── ui/
│   ├── capture/
│   │   ├── dom-capture.js
│   │   ├── style-capture.js
│   │   ├── geometry.js
│   │   ├── screenshot.js
│   │   ├── responsive.js
│   │   ├── interactions.js
│   │   └── assets.js
│   ├── analysis/
│   │   ├── section-detector.js
│   │   ├── design-tokens.js
│   │   ├── layout-analyzer.js
│   │   ├── css-translator.js
│   │   ├── mapping-engine.js
│   │   └── confidence.js
│   ├── export/
│   │   ├── master-prompt.js
│   │   ├── header-guide.js
│   │   ├── footer-guide.js
│   │   ├── asset-manifest.js
│   │   └── report.js
│   └── styles/
├── knowledge/
│   ├── manifest.json
│   ├── versions/
│   ├── widgets/
│   ├── controls/
│   ├── group-controls.json
│   ├── whitelist.json
│   ├── excluded.json
│   └── render-samples/
├── schemas/
│   ├── blueprint.schema.json
│   ├── asset-manifest.schema.json
│   └── export.schema.json
├── tests/
│   ├── fixtures/
│   ├── capture/
│   ├── responsive/
│   ├── mapping/
│   ├── css-translation/
│   └── exports/
└── docs/
```

This is a logical structure. Existing repository files should be inspected before moving or renaming anything. Do not destroy working code merely to match this example.

## 29. Optional high-fidelity capture

Chrome DevTools Protocol may provide more complete viewport emulation, matched authored styles, pseudo-state inspection, and beyond-viewport screenshots.

However:
- It should be an optional high-fidelity path where permissions allow.
- Standard capture must remain useful without debugger access.
- The user must be informed when debugger access is active.
- Capture must be cancellable.
- Restore the original viewport/device emulation state after capture.
- Handle debugger detach, tab close, navigation, and permission denial.
- Never leave the user's browser in a modified emulation state.

---

# PART XVI — ROADMAP

## 30. Phase 0 — Existing foundation audit

Goal: understand the current code and preserve verified work.

Tasks:
- Audit current extension repository and version `0.0.02`.
- Identify working modules and unverified modules.
- Preserve the existing Elementor Knowledge Pack and its provenance.
- Review the existing test results.
- Separate real Chrome validation from local/mock validation.
- Confirm the actual source file and runtime permissions.
- Remove or defer code paths that assume automatic WordPress building is part of v1.
- Create a gap list against this v4 specification.

Deliverable: current-state audit and prioritized implementation backlog.

## 31. Phase 1 — Deep Capture Foundation

Tasks:
- User-selected section capture.
- Full-page capture.
- Header/footer selection and detection.
- DOM hierarchy and stable capture IDs.
- Computed and authored CSS capture.
- Box-model and geometry analysis.
- Parent/child layout reasoning.
- Pseudo-element capture.
- Screenshot capture and fallback.
- Privacy filtering.
- Evidence labels.

Pass criteria:
- Captures the requested area reliably.
- Records geometry and style evidence.
- Does not collect protected form values or secrets.
- Marks incomplete/unavailable data honestly.

## 32. Phase 2 — Responsive Intelligence

Tasks:
- Configurable viewport ladder.
- Responsive capture and comparison.
- Authored media-query extraction where available.
- Actual layout-change detection.
- Header/nav responsive behavior.
- Grid/flex/typography/spacing/image changes.
- Elementor breakpoint mapping.
- Confidence and breakpoint-bound reporting.

Pass criteria:
- Does not confuse test widths with actual breakpoints.
- Correctly reports observed layout changes.
- Separates confirmed thresholds from inferred ranges.

## 33. Phase 3 — Elementor Knowledge Brain

Tasks:
- Preserve and version current Knowledge Pack.
- Complete widget profiles.
- Add render structure and selector targeting.
- Add widget capability/limitation data.
- Add target environment validation strategy.
- Build Widget Capability Decision Matrix.
- Build native-first mapping engine.
- Add addon recommendation rules.

Pass criteria:
- Every recommended widget is supported by a knowledge record.
- Unverified target capabilities are clearly flagged.
- Native controls are selected before CSS fallback.

## 34. Phase 4 — CSS Translation Engine

Tasks:
- Authored/computed style pairing.
- Source selector and DOM context capture.
- Native control matching.
- CSS gap identification.
- Elementor selector rewriting.
- `selector`-scoped CSS generation where supported.
- Per-element CSS placement instructions.
- Responsive CSS generation.
- Pseudo-element and background-pattern translation.
- CSS validation and unsafe-rule filtering.

Pass criteria:
- No blind source-selector copy.
- No global CSS leakage.
- Every CSS block has a precise target and placement instruction.
- CSS only covers genuine native-control gaps.

## 35. Phase 5 — Asset Library

Tasks:
- Discover image, SVG, video, font, and background assets.
- Extract original and responsive URLs.
- Generate previews.
- Measure intrinsic/rendered dimensions.
- Download permitted files.
- Bulk download.
- Build manifest.
- Map assets to page sections and Elementor widgets.
- Report blocked/restricted/missing assets.

Pass criteria:
- Download status is accurate.
- Original URLs and usage locations are preserved.
- Every asset in the guide has a manifest entry.

## 36. Phase 6 — Export and Build Guides

Tasks:
- Main Page Master Build Prompt generator.
- Separate Header Builder Guide generator.
- Separate Footer Builder Guide generator.
- Asset Library and manifest export.
- Screenshot references.
- Exact container hierarchy.
- Widget settings and content fields.
- CSS placement instructions.
- Responsive instructions.
- Evidence, confidence, limitations, and checklist.

Pass criteria:
- A developer can follow the exported instructions without repeatedly guessing.
- Header/footer instructions are independent.
- CSS and asset references are complete and traceable.
- Exports are readable Markdown and structured data.

## 37. Phase 7 — Real-site validation

Test on 10–15 authorized websites across:
- Custom-coded websites.
- WordPress non-Elementor websites.
- WordPress Elementor websites.
- Other CMS platforms.
- Simple and complex landing pages.
- Different navigation patterns.
- Responsive grids and card layouts.
- Background patterns and overlays.
- Forms and interactive components.
- Pages with restricted assets and custom fonts.

Use development/test environments and authorized reference pages. Do not modify client production websites.

Measure:
- Capture completeness.
- Geometry accuracy.
- Responsive detection accuracy.
- Asset discovery/download accuracy.
- Elementor mapping usefulness.
- CSS translation correctness.
- Guide completeness.
- Time saved versus manual inspection.
- Number of unsupported assumptions.

## 38. Phase 8 — Hardening and release decision

Tasks:
- Permission review.
- Privacy/security review.
- Browser compatibility.
- Large-page performance.
- Error recovery.
- Export validation.
- Knowledge Pack version management.
- Documentation.
- User testing.
- Release readiness review.

Only after successful validation should public distribution be considered.

## 39. Deferred features — not v1

These features are explicitly outside the first release:
- WordPress Companion Plugin.
- Secure pairing and REST API.
- Automatic Elementor page creation.
- Direct Elementor JSON/meta writing.
- Media Library import.
- Automatic global Kit color/font updates.
- Automatic Theme Builder template creation.
- Automated screenshot correction loop.
- Automatic production publishing.
- Multi-page website crawler.
- Whole-site internal link migration.
- Novamira-specific channel or integration.

They may be reconsidered after the guide-generation product is reliable and validated.

---

# PART XVII — ACCEPTANCE CRITERIA

## 40. v1 must be able to demonstrate

A user opens a reference landing page and can:

1. Start a scan from the extension.
2. Capture the main page and selected sections.
3. Capture Header and Footer separately.
4. Run responsive captures at selected viewport widths.
5. Inspect measured layout geometry and style values.
6. Review design tokens.
7. See each image/font/background asset and its download status.
8. See which Elementor widget/container is recommended for each component.
9. See why the widget was selected and what it cannot reproduce.
10. Receive copy-pasteable scoped CSS only for unsupported visual details.
11. Receive exact CSS placement instructions.
12. Export a detailed Main Page Master Build Prompt.
13. Export a separate Header Builder Guide.
14. Export a separate Footer Builder Guide.
15. Export an Asset Library and mapping manifest.
16. Review screenshots, confidence, evidence, and limitations.

## 41. Quality bar for exported instructions

The output is not acceptable if it:
- Merely describes a design in generic language.
- Omits the exact Container hierarchy.
- Fails to distinguish padding, margin, and gap.
- Omits per-corner border radius where asymmetric.
- Ignores responsive behavior.
- Recommends unsupported Elementor widgets.
- Copies source CSS selectors without translation.
- Uses CSS for content that should remain editable.
- Omits where Custom CSS must be pasted.
- Claims assets were downloaded when they were not.
- Presents inferred values as measured facts.
- Merges Header/Footer instructions into the main page without separate guides.
- Promises 100% pixel-perfect output without acknowledging rendering and environment differences.

---

# PART XVIII — CURRENT BASELINE AND OPEN QUESTIONS

## 42. Existing project baseline from the previous plan

The previous plan records:
- Extension version `0.0.02`.
- A floating capture UI and scan/export actions.
- Multi-viewport capture work.
- Separate header/footer Blueprint records.
- A built-in Elementor Knowledge Pack.
- A Visual Build Prompt export.
- Screenshot comparison work.
- A tested baseline involving WordPress 7.2, Elementor 4.4.3, and Elementor Pro 4.4.2.
- A 153-widget Knowledge Pack with 130 Classic whitelist entries.
- Some work locally validated but not yet confirmed in a real Chrome session.

These statements describe the recorded project baseline. They must be rechecked against the current repository and actual Chrome runtime before being reported as currently working.

## 43. Open technical questions to verify during implementation

1. Which capture methods work reliably across current Chrome versions and long pages?
2. Which CDP features require debugger permission, and what is the best fallback?
3. How accurately can authored CSS be associated with individual DOM nodes across stylesheets and media queries?
4. How should the extension detect section boundaries on pages without semantic section markup?
5. How should it handle shadow DOM, iframes, and cross-origin embedded content?
6. Which asset types can be downloaded under normal browser permissions?
7. How should the extension detect the target Elementor version and registered widget registry without requiring a companion plugin?
8. Which parts of the existing Knowledge Pack can be validated from public/browser-visible evidence, and which require a user-provided target-site export?
9. How should the export represent a value when multiple source rules conflict or browser styles override authored declarations?
10. How should screenshot capture normalize animation and lazy loading without altering the source page's real design?

Do not mark these questions as solved until tested and documented.

---

# FINAL PRODUCT DEFINITION

**PixelForge v1 is a Chrome Extension that deeply analyzes an authorized website—regardless of its original CMS or implementation—and produces evidence-backed, highly detailed Elementor reconstruction instructions.**

Its core deliverables are:
1. **Main Page Master Build Prompt**
2. **Separate Header Builder Guide**
3. **Separate Footer Builder Guide**
4. **Asset Library + Mapping Manifest**
5. **Screenshots, evidence, confidence, limitations, and QA checklist**

It uses a versioned Elementor Knowledge Brain to select the correct native Containers, widgets, and controls. It translates only genuine styling gaps into scoped, ready-to-paste Elementor Custom CSS and tells the user exactly where each block belongs.

The goal is the highest practical visual fidelity with editable native Elementor content, transparent uncertainty, and no invented measurements. Automatic WordPress building remains a future phase—not a dependency for v1.

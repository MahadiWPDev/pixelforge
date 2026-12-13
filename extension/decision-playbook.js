/*
 * PixelForge decision playbook (PF7-040/PF7-041/PF7-042/PF7-043/PF7-046, owner orders
 * 2026-12-12/13): Muse thinking taught to the extension as
 * knowledge. How a section is identified, how it is
 * measured, and how the measured values become Elementor
 * building decisions, so the prompt carries the reasoning
 * compactly and any builder, AI or human, follows the same
 * judgement smoothly instead of guessing.
 *
 * Pure text shaping: no DOM, no network, no clicks.
 * Loaded before prompt-generator.js in popup and pill
 * injection. Also loadable in Node for tests. Full
 * version: docs/decision-playbook.md. A value not
 * captured is Not Detected, never invented. No em dashes
 * emitted.
 */
(function (root) {
  'use strict';

  /* The compact playbook stated once in every prompt build
   * rules. Each line is one decision habit: what to look
   * at, what evidence decides, what to build. */
  function playbookLines() {
    return [
      '**Decision playbook (PF7-040, how to think like ' +
        'the measurer; follow this reasoning for every ' +
        'section):**',
      '- Identify the section before building it: a real ' +
        'page section has its own heading or clear content ' +
        'purpose, a background band or boundary, and ' +
        'full-width presence. Card groups, carousels, ' +
        'accordions and grids inside it are Level 2 content ' +
        'groups, never new sections without strong evidence ' +
        '(semantic boundary plus background transition). ' +
        'Unnamed fragments and repeated card rows belong to ' +
        'the section above them; header and footer are ' +
        'separate builds, never part of the page body.',
      '- Gestalt grouping evidence (PF7-051, named ' +
        'evidence for merge/separation, not decoration): ' +
        'Law of Proximity, near elements group together ' +
        'and a far gap is a boundary; Common Region, a ' +
        'shared background or border makes one group or ' +
        'section and a background change separates; ' +
        'Similarity, same size and style cards are one ' +
        'card group inside their section; Uniform ' +
        'Connectedness, elements connected by a line, ' +
        'border or shared background belong together; ' +
        'Praegnanz, prefer the simplest structure ' +
        'interpretation that fits the measured boxes; ' +
        'Von Restorff, a visually distinct element is a ' +
        'CTA or badge, preserve its distinction, never ' +
        'flatten it into the group; Progressive ' +
        'Disclosure, repeated title bars with hidden ' +
        'panels are an accordion or tabs pattern, build ' +
        'that pattern, not cards. A distinct heading with ' +
        'a distinct purpose plus a Common Region or ' +
        'Proximity boundary stays a separate section, ' +
        'for example Why never merges into Reviews.',
      '- Measure in this order, evidence before opinion: ' +
        '(1) HTML structure first, what contains what, ' +
        'element order top to bottom; (2) authored CSS, the ' +
        'rules the designer wrote (padding, margin, gap, ' +
        'flex, grid, clamp, percent, variables), intent ' +
        'preserved as written; (3) computed values and ' +
        'rendered boxes, what the browser actually drew, ' +
        'pixel for pixel; (4) screenshot verify, does the ' +
        'measured structure match what the eye sees. When ' +
        'sources disagree, computed geometry wins for size, ' +
        'authored CSS wins for intent, and the disagreement ' +
        'is stated, never averaged away.',
      '- Translate, do not copy blindly: each measured ' +
        'declaration goes to the native Elementor container ' +
        'or widget setting that expresses it (the CSS to ' +
        'Elementor mapping table per section). Native first; ' +
        'scoped Custom CSS (selector, Advanced > Custom ' +
        'CSS) only where no native setting reaches the ' +
        'measured look. Same order for EVERY widget: ' +
        'insert the native widget first, content basic ' +
        '(carousel slides, image, text), then settings ' +
        'fully (size, margin, padding, gap, alignment, ' +
        'typography, background, per-corner radius, ' +
        'responsive per device), Custom CSS last at the ' +
        'named limitation only. Never the HTML widget; ' +
        'content stays ' +
        'editable in native fields; appearance only in CSS.',
      '- Container tree is a decision, not a habit: one ' +
        'mother container per section; two-column means two ' +
        'child containers directly inside the mother (left, ' +
        'right), total 3 containers, never 4, no wrapper in ' +
        'between; single column means mother only, total 1. ' +
        'Extra nesting is a defect and slows the page.',
      '- Elementor structure A to Z (PF7-041): a section ' +
        'is ONE parent (mother) container. Heading, ' +
        'paragraph and button go directly inside that ' +
        'parent in measured order, never in their own ' +
        'heading container. Card section (for example 6 ' +
        'to 8 cards): parent container, heading first ' +
        'inside the same parent, then ONE Grid container ' +
        'directly inside the parent, cards inside the ' +
        'grid. No container for the heading, no nested ' +
        'wrapper before the cards, no container per row. ' +
        'Grid settings carry the layout: columns per row ' +
        'as measured, column and row gap measured px, ' +
        'equal card width and height, same aspect ratio ' +
        'on every card; change columns per breakpoint in ' +
        'the grid settings, not with new containers. ' +
        'Heading to grid space is spacing, not structure: ' +
        'set it with the heading margin-bottom or the ' +
        'grid margin-top at the measured px, reducing ' +
        'the top margin removes the space. Two-column: ' +
        'mother plus two direct children, total 3. ' +
        'Carousel: parent, heading inside it, one ' +
        'carousel or scroll-snap container, slides inside, ' +
        'arrows and dots as measured, no wrapper per ' +
        'slide beyond the slide itself. Form: parent, ' +
        'heading inside it, one form widget, fields in ' +
        'measured arrangement, submit measured size and ' +
        'position, no invented card around a bare form. ' +
        'Header and footer: separate Theme Builder ' +
        'builds, one parent each, logo, menu and button ' +
        'as direct children or one row container where ' +
        'measured, mobile menu measured open state. ' +
        'Every extra container must earn its place with ' +
        'measured background, padding, alignment or ' +
        'stacking need; otherwise it is a defect.',
      '- Card long text: keep every card the measured ' +
        'equal size and aspect ratio, truncate long text ' +
        'with ellipsis at the measured line count, and ' +
        'put a bold plain-text See More or Read More ' +
        '(source label) at the card corner, text only, ' +
        'no button background, pill, border or shadow. ' +
        'Clicking it expands that one card taller ' +
        'accordion-style showing the full text inside the ' +
        'card; clicking again collapses it. Never make ' +
        'all cards tall for the longest text, never hover ' +
        'only.',
      '- Image displayed size, not file size: build the ' +
        'measured displayed box (width, height, aspect ' +
        'ratio, object-fit, object-position, clipping), ' +
        'never the natural resolution. A wide image stays ' +
        'wide and short; cover crops exactly as measured, ' +
        'contain shows the full image, fill distorts only ' +
        'where measured. Offset colour shapes behind an ' +
        'image are built first at the measured peek, image ' +
        'on top.',
      '- Radius justify check per element: look at the ' +
        'reference and state the pattern before building: ' +
        'radius on all four corners, two corners, one ' +
        'corner, or none, TL TR BR BL separately. A ' +
        'card-top label bar measured X X 0 0 stays that way, ' +
        'a bottom strip 0 0 X X stays that way, but no ' +
        'pattern is a blanket rule; the measured pattern ' +
        'decides.',
      '- Animation timing is measured per element, never ' +
        'one blanket value: read duration and easing from ' +
        'the element CSS and match element by element, ' +
        '300ms where the reference uses 300ms, 500ms where ' +
        'it uses 500ms, the measured cubic-bezier or easing ' +
        'keyword as stated. Hover colour and lift, card ' +
        'movement, carousel slide, entrance reveal each ' +
        'keep their own timing. A gradient is static unless ' +
        'animation was measured on it; never invent ' +
        'keyframes, never use browser default timing where ' +
        'a measured value exists, and respect ' +
        'prefers-reduced-motion.',
      '- Exactly one H1 per page: the main heading is the ' +
        'H1; a two-line or two-colour heading is ONE ' +
        'heading widget with a span inside for the second ' +
        'line or colour, never two heading widgets. Extra ' +
        'visual headings demote to H2/H3 or styled text ' +
        'keeping the measured look.',
      '- Design copied, content rewritten: layout, spacing, ' +
        'colour and behaviour match the source exactly; ' +
        'words are rewritten for the target brand, same ' +
        'meaning, same length and line count, source brand ' +
        'name, phone and email replaced everywhere, REPLACE ' +
        'token search ending at zero matches.',
      '- Confidence gate decides how firmly to build: ' +
        '90-100% build as stated; 70-89% build and confirm ' +
        'flagged values against the source screenshot; ' +
        '40-69% VERIFY FIRST, build only what the screenshot ' +
        'confirms; 0-39% do not build from it, Not Detected ' +
        'and an owner Section Map decision only. Uncertain ' +
        'detection never becomes a confirmed instruction, ' +
        'and a missing value is never invented or shown as ' +
        'measured.',
      '- Lightweight output is part of correctness: ' +
        'minimal containers (the exact tree above), no ' +
        'duplicate CSS blocks (one scoped block per gap, ' +
        'reused values stated once), images lazy-loaded ' +
        'below the fold with measured width and height so ' +
        'layout never shifts, no decorative wrapper or ' +
        'spacer where container gap or padding expresses ' +
        'the measured space. Fast page, same look.',
      '- YouTube-learned Elementor craft (PF7-042, ' +
        'official Elementor course playlist plus owner ' +
        'videos, transcripts distilled in ' +
        'docs/youtube-knowledge.md): design system first. ' +
        'Repeated colours and fonts go in Site Settings ' +
        'global colours and global fonts and widgets pick ' +
        'the global style, never a custom colour or font ' +
        'per widget; one global change updates the site, ' +
        'less CSS loads, page is faster. A style used once ' +
        'stays custom. Content width is set once in Site ' +
        'Settings layout, page layout Elementor Full Width, ' +
        'header and footer boxed or full width as measured ' +
        'with their own content width and gap, menu ' +
        'breakpoint set where the hamburger must appear, ' +
        'never guessed. Fewer widgets break limitations: ' +
        'an Image Box or Icon Box (image or icon, title, ' +
        'description in one widget) replaces separate ' +
        'image plus heading plus text widgets where the ' +
        'measured card matches, fewer elements, faster ' +
        'page. Widget width under Advanced Positioning ' +
        '(full width, inline content width, or custom ' +
        'percent such as 33.3) places widgets side by ' +
        'side without an inner section or extra columns; ' +
        'use it before adding structure. Margin is space ' +
        'outside the element and shrinks a column, padding ' +
        'is space inside; unlink the linked values to set ' +
        'each side separately, percent padding gives ' +
        'breathing room that scales. Min-height in px or ' +
        'vh holds a section height, column stretch makes ' +
        'columns equal height, vertical align middle ' +
        'centres content; background classic cover fills ' +
        'and crops, contain keeps the whole image visible, ' +
        'fixed attachment is a measured effect only and ' +
        'must be checked on mobile. Responsive edits ' +
        'inherit downward: desktop settings flow to tablet ' +
        'and mobile, tablet to mobile, so build desktop ' +
        'first and override only what changes at tablet, ' +
        'then mobile; a control with a viewport icon is ' +
        'responsive. Tablet column width 100 percent ' +
        'pushes siblings to the next row, mobile columns ' +
        'default full width, reverse columns on mobile ' +
        'when measured order flips, global font size ' +
        'edited in tablet mode does not change desktop. ' +
        'Reuse instead of rebuild: duplicate a finished ' +
        'section or card, copy and paste a styled widget, ' +
        'paste style applies settings without changing ' +
        'content (check it does not paste an unwanted ' +
        'background), save a repeated section as a ' +
        'template and insert it, rename sections in the ' +
        'Navigator so structure stays readable. Anchor ' +
        'links use a CSS ID on the section and a hash link ' +
        'with the exact same case-sensitive name, IDs ' +
        'unique per page and never copied by duplicate. ' +
        'Hover is a tab on the widget: hover colours plus ' +
        'a measured hover animation, border radius 0 ' +
        'removes default rounding where the reference is ' +
        'square. Images carry descriptive file name, title ' +
        'and alt text, file size kept small, dimensions ' +
        'sized to the displayed box, never oversized.',
      '- More YouTube-learned craft (PF7-043, owner ' +
        'videos 3YG3XLmBX4A, DSU9DlcDu90, QdxyP4SP-Bo, ' +
        'transcripts in docs/youtube-knowledge.md): a ' +
        'new background usually means a new section. ' +
        'Section height from measured top and bottom ' +
        'padding or min-height, whichever the reference ' +
        'uses. Background type classic colour or image, ' +
        'gradient, or video as measured, never invented. ' +
        'Shape divider top or bottom with measured width ' +
        'and height where the reference edge is shaped, ' +
        'never a hard line substituted. Justify content ' +
        'centre on the column centres its content ' +
        'vertically. Layered decoration: position ' +
        'absolute with horizontal and vertical orientation ' +
        'offsets in exact px and z-index ordering, higher ' +
        'z-index in front, negative z-index behind; ' +
        'container overflow hidden clips anything ' +
        'spilling outside a card or section. Entrance ' +
        'animation on the element or whole column with ' +
        'measured type, duration and delay; staggered ' +
        'delays such as 0, 150, 300ms across sibling ' +
        'cards only where measured. Hide on tablet or ' +
        'mobile in Advanced Responsive where the ' +
        'reference element disappears at that breakpoint, ' +
        'never delete it from desktop. Negative margin ' +
        'pulls an element to a section edge or overlap ' +
        'only by the measured px. The free-version HTML ' +
        'widget Custom CSS trick from tutorials is ' +
        'forbidden here: HTML widget never, scoped ' +
        'Advanced Custom CSS only.',
      '- More YouTube-learned craft (PF7-044, owner ' +
        'video LyP0hufezJ4, Saddam Kassim, full audio ' +
        'transcribed locally after caption 429, notes in ' +
        'docs/youtube-knowledge.md): container direction ' +
        'is a decision, vertical stacks children top to ' +
        'bottom, horizontal arranges them left to right; ' +
        'set direction from measured arrangement before ' +
        'adding child containers. Centre both ways needs ' +
        'justify content centre plus align items centre ' +
        'together, one alone centres one axis only; ' +
        'align-self overrides alignment for one child ' +
        'without changing its siblings. Content width ' +
        'boxed keeps content inside the measured box ' +
        'width (1140 default), full width lets content ' +
        'use the whole container; container height ' +
        'follows its content unless a measured ' +
        'min-height holds it. Background types are ' +
        'classic, gradient, video and slideshow; a ' +
        'background overlay colour or image sits over ' +
        'the background with measured opacity, so a ' +
        'darkened hero image is background plus overlay, ' +
        'not a darker image file. Button icon position ' +
        'start or end plus measured icon spacing in px ' +
        'are native settings, never spaces typed into ' +
        'the label. Image width percent and max-width ' +
        'interact: max-width caps the image even when ' +
        'width asks larger, set both from the measured ' +
        'box. Heading widget can carry a link and its ' +
        'HTML tag is chosen for hierarchy; long ' +
        'formatted copy belongs in the text editor, ' +
        'not a heading. Video widget carries source, ' +
        'start and end time, and a custom thumbnail ' +
        'image overlay that shows on the page only.',
      '- Verify loop closes every section: screenshot the ' +
        'rebuilt section and the source section at the same ' +
        'viewport width, compare per section. Diff under 1 ' +
        'percent excellent, 1 to 3 percent good, over 3 ' +
        'percent redo the section. Image aspect and column ' +
        'ratio within 2 percent, gaps and offsets within ' +
        '4px, font sizes exact, line counts exact, radius ' +
        'pattern exact. Fix the largest measured delta ' +
        'first, re-screenshot, accept a fix only when the ' +
        'diff measurably improves. A section with a known ' +
        'mismatch is not done; redo until it matches, then ' +
        'move to the next section.',
      '- Canonical Design Blueprint first (PF7-046, ' +
        'cloning plan Phase 1): scanner, analyzer and ' +
        'prompt generator never hold separate ' +
        'interpretations. Three layers: capture.json ' +
        'raw evidence, never overwritten; blueprint.json ' +
        'canonical interpretation with stable element ' +
        'IDs (deterministic from section index, element ' +
        'path and type; same input, same ID) and ' +
        'confidence on each key property (size, spacing, ' +
        'typography, colour, image box, radius, ' +
        'animation) with evidence Measured, Source CSS, ' +
        'Inferred or Not Detected; build-spec.json ' +
        'Elementor instructions derived from the ' +
        'blueprint only. Measurement is deterministic ' +
        'code, not AI guessing; AI interprets and finds ' +
        'root cause only, and Not Detected never becomes ' +
        'a build instruction.',
      '- Brain thinking per the cloning plan (PF7-046): ' +
        'Phase 1 measure like the browser at real ' +
        'viewports, never infer responsive; Phase 2 the ' +
        'brain decides the lightest structure and exact ' +
        'counts, width as intent; Phase 3 build one ' +
        'section at a time and close the loop ' +
        '(screenshot both, diff pixel, structural, ' +
        'geometry, typography and interaction, fix by ' +
        'patch at the parent when the parent is wrong, ' +
        'regression check all viewports, stop after five ' +
        'rounds or two without improvement); Phase 4 ' +
        'knowledge compounds in Brain Core, every clone ' +
        'logs what worked; Phase 5 proof is screenshot ' +
        'proof at three widths, never the prompt alone. ' +
        'Owner example, every section: third-person ' +
        'designer thinking, section structure counts, ' +
        'limitation CSS ready for Advanced > Custom CSS, ' +
        'minimal code, smooth animation at measured ' +
        'timing.'
    ];
  }

  var PixelForgeDecisionPlaybook = {
    playbookLines: playbookLines
  };
  root.PixelForgeDecisionPlaybook =
    PixelForgeDecisionPlaybook;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelForgeDecisionPlaybook;
  }
})(typeof window !== 'undefined' ? window : globalThis);

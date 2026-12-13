# Elementor structure playbook (PF7-041, 2026-12-13)

Owner order: card sections were built with a heading container,
then a nested wrapper, then cards. Structure was wrong, so the
design never matched. This playbook is the A to Z structure
knowledge stated in every prompt (decision-playbook.js) and in
the BUILD SPEC container tree.

Source note updated PF7-042 (2026-12-13): owner supplied an
Elementor YouTube playlist plus extra videos; captions were
fetched and distilled in docs/youtube-knowledge.md (transcript
learning only, no frame by frame analysis; three videos rate
limited or garbled, listed there honestly). This knowledge also
comes from the Elementor Brain Core facts (container and
widget controls from the installed Elementor 4.4.3 / Pro 4.4.2
baseline) plus owner rules given 2026-12-12/13.

## Section
- ONE parent (mother) container per section.
- Heading, paragraph, button directly inside the parent in
  measured order. No heading container.
- Extra container only with measured background, padding,
  alignment or stacking need.

## Card grid (for example 6 to 8 cards)
- Parent container > heading first inside the same parent >
  ONE Grid container directly inside the parent > cards inside
  the grid. Structural containers total 2 plus the cards.
- No nested wrapper before the cards, no container per row.
- Grid settings: columns per row as measured, column gap and
  row gap measured px, equal card width and height, same aspect
  ratio on every card. Columns change per breakpoint in grid
  settings, never with new containers.
- Heading to grid space: heading margin-bottom or Grid
  margin-top at measured px. Spacing is margin, not structure.
- Long card text: ellipsis at measured line count, bold plain
  text See More / Read More (source label) at the card corner,
  text only, no button background or pill. Click expands that
  card taller accordion-style with full text; click collapses.

## Two-column
- Mother plus two direct children left/right, total 3, never 4.

## Carousel
- Parent, heading inside it, one carousel or scroll-snap
  container, slides inside, arrows and dots as measured.

## Form
- Parent, heading inside it, one form widget, fields in measured
  arrangement, submit measured size and position, no invented
  card around a bare form.

## Header and footer
- Separate Theme Builder builds, one parent each, logo, menu,
  button as direct children or one measured row container,
  mobile menu measured open state.

## YouTube-learned craft (PF7-042)
- Design system first: global colours/fonts in Site Settings,
  widgets pick global styles, one-off styles stay custom.
- Content width once in Site Settings; header/footer boxed or
  full width with menu breakpoint where hamburger appears.
- Fewer widgets: Image Box/Icon Box instead of image plus
  heading plus text; widget Positioning width inline or custom
  percent side by side before adding inner structure.
- Margin outside, padding inside, unlink per side; min-height
  px/vh, stretch equal height, vertical align middle;
  background cover crops, contain shows whole image.
- Responsive inherits downward desktop to tablet to mobile;
  tablet column 100 percent wraps siblings; mobile full width
  default, reverse columns when measured.
- Reuse: duplicate, copy/paste, paste style (check background),
  save section as template, Navigator naming, anchor CSS ID
  case sensitive and unique.

# Section detection mechanism

Owner definition (2026-12-12): a section is a full-width band where
the background colour changes, the content type changes, or the
pattern changes (carousel, card grid, accordion, form, logo strip,
steps, map, text-plus-image). Detection must reproduce that split.

## Ground truth: MTS homepage full-page screenshot

Studied visually from the owner's full-page screenshot
(001-home.jpg, 2880x20950). Bands in order, with the boundary
signal a human uses:

1. Header: white nav bar. Landmark.
2. Hero: dark photo background, heading plus quote form card.
   Background image change, form pattern.
3. Trust logo strip: white, row of accreditation logos, no
   heading. Background change from dark hero, logo-strip pattern.
4. Video testimonials: white, heading, video-card carousel.
   Heading-led, carousel pattern. Same white as the strip above,
   so background alone cannot split 3 and 4.
5. Reviews: off-white background, rating heading, review cards.
   Background change, card pattern.
6. Why different: white, heading, six icon cards. Background
   change back to white, heading-led.
7. Explained: very light grey, heading, episode video carousel.
   Background change, carousel pattern.
8. Journey: white, heading, four numbered step cards.
   Background change, steps pattern.
9. Technology: white, image plus paragraph split layout, big
   heading. Same white background as Journey: heading-led and
   layout-pattern change are the only signals.
10. Services: off-white, heading, six numbered service cards.
    Background change, card pattern.
11. FAQ: white, heading, accordion rows. Background change,
    accordion pattern.
12. Expert Guide: off-white, heading, blog article cards.
    Background change, card pattern.
13. Service Areas: white, image plus link list, heading.
    Background change, heading-led.
14. Map and location: light grey rounded panel, address card,
    load-map button, no heading. Background change, map pattern.
15. Footer: black, link columns. Landmark, background change.

The earlier real scan of this page returned 3 sections. The page
has about 13 content bands plus header and footer.

## Rules the detector follows (PF7-003)

Implemented in extension/content/capture.js, sectionRootEntries
with expandBandRoots:

- Start from body children (main children when present), then
  expand recursively, depth capped at 8. The old code unwrapped
  exactly one generic wrapper level, which is why nested wrappers
  collapsed a whole homepage into one or two roots.
- Descend a single-child wrapper only toward real bands: the
  child is a header/footer landmark, or the child itself splits
  into bands. A boxed inner container (max-width content column)
  is part of its band and never becomes a root.
- Split a container into its children when the children are
  stacked (tops non-decreasing), mostly full width (at least 70
  percent of children at 55 percent or more of parent width),
  cover at least 55 percent of the parent height, the parent has
  no direct text of its own, and at least half of the meaningful
  children (height 60px or more) carry a band signal.
- Band signals, in order: semantic band element (section,
  article, header, footer, nav, aside); background colour or
  image different from the parent; content pattern from class/id
  keywords (carousel, accordion, faq, testimonial, pricing,
  steps, logos, cta, hero, form, gallery, services, map,
  location, blog, guide, reviews, areas, journey, trust, badge,
  stories, video) or a descendant form/details; heading-led
  content group.
- Header, footer and nav roots are never split; they stay
  separate deliverables.
- Over-split guards: side-by-side children fail the stacked
  full-width check, so card rows stay components. Repeated
  same-signature children (three or more identical class
  signatures) do not count as bands on heading alone, so stacked
  testimonial or FAQ rows stay inside their band unless their
  background or pattern differs.
- Every root records its boundary basis, including the band
  signal that split it, with Inferred evidence and confidence.

## Known limits

- Consecutive bands with the same background, no heading and no
  pattern keyword (for example two plain text bands) can still
  merge.
- A band whose children are two half-width columns with headings
  on both sides is kept whole by the full-width check, which is
  intended, but a page built as stacked half-width bands would
  under-split.
- Bands positioned absolutely or overlapping (sticky/overlay
  heroes) can fail the stacked check and stay merged.
- Very small bands under 60px tall do not count as meaningful
  for the half-signal rule, though they still become roots when
  their parent splits.

## Merge and overlay rules (PF7-009)

After band expansion, a merge pass runs over the roots:

- A band that is only a card-group/row of similar cards, with
  no own h1/h2 heading and the same effective background as
  the previous section, merges into that section as
  components. The merged section keeps the headed band name,
  a union bbox/measure, and boundary basis lines naming each
  merged band and why.
- An unnamed small fragment (no heading, height 140px or
  less, no strong pattern, same background) merges into its
  neighbour the same way.
- Heading-led bands and background-change bands stay
  sections even when they contain cards. Header, footer and
  nav never absorb or get absorbed.
- Overlay/toast/notification elements are never sections:
  notification containers, fixed toast/notification
  patterns, fixed role alert/status/log and fixed aria-live
  regions are excluded from roots and recorded in the
  Blueprint limitations as excluded overlays.

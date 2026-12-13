# PixelForge capture fixtures

Plain local HTML pages used as dev-only capture targets for Phase 1 and Phase 2.
They are never deployed to any client site and load no external
resources (the one apparent exception, the cross-origin iframe
placeholder, points at a reserved `.invalid` host and loads nothing).

Serve the folder from localhost for the Group T Chrome protocol, for
example `python3 -m http.server 8931 --directory tests/fixtures`, then
open `http://localhost:8931/index.html`. Serving over one localhost
origin also makes `iframe-same-origin.html` truly same-origin.

Validation status: structure-checked by `tests/capture/fixtures.test.js`
(LV). Visual rendering in real Chrome is **pending** the owner-run
Group T protocol; nothing here is Chrome-verified (CV) yet. See
`docs/validation-status.md`.

| Fixture | Exercises | Main Phase 1 groups |
| --- | --- | --- |
| `index.html` | Link list of every fixture for the Chrome protocol | T |
| `hero-card-grid.html` | Hero (h1, lede, CTA) + 3-card grid, media query at 760px, data-URI images with alt text | E, I, J |
| `long-marketing-homepage.html` | Header + 10 alternating-background bands (hero form, logos, services cards, carousel, steps, stories, pricing, FAQ accordion, CTA) + footer, nested in generic divs; PF7-003 band detection, mirrored in tests/capture/section-bands.test.js | J |
| `layout-discipline.html` | Section with side padding and max-width, 16:9 image, button/note gap, equal review cards with line-clamp truncation; PF7-005 layout discipline, mirrored in tests/layout-discipline.test.js | J |
| `dark-hero-gradient.html` | Dark hero, static radial-gradient glows, pill badge with logo+text, two-line centred paragraph, side-by-side bare form, note below button; PF7-013 hero fidelity, mirrored in tests/hero-fidelity.test.js | PF7 |
| `header-dropdown-nav.html` | Header landmark, logo link, nav with two hover/focus dropdowns (closed = `display:none`), header CTA | M, O, E4 |
| `footer-columns.html` | Footer landmark, 4-column grid, link groups with headings, newsletter form structure, copyright bar | M, Q |
| `form.html` | Labels (`for` + wrapping), placeholders, required, select, textarea, checkbox, hidden field, password field, pre-filled values that must never be captured | Q2, E |
| `gradient-overlay-pseudo.html` | Linear gradient hero, overlay `::before`, circle `::after`, eyebrow bar pseudo, content-bearing quote-mark `::before`, tick `::after` | K, L6 |
| `sticky-header.html` | `position:sticky; top:0` header over a long page with three tall sections | H6, M, O3, P3 |
| `accordion.html` | Native `details` accordion (one open, two closed) plus button-controlled panels (one open, one `display:none`) | O2, E4 |
| `shadow-dom.html` | Custom element with an **open** shadow root containing heading, text and button, plus a **closed** shadow root host that must be labelled possible-closed Not Detected | N1, N2 |
| `iframe-same-origin.html` + `iframe-inner.html` | Same-origin iframe (record-only per owner decision D7), title and size evidence | N3 |
| `iframe-cross-origin.html` | Cross-origin placeholder (`.invalid` host, loads nothing); point a local copy at a second localhost origin for the true cross-origin check | N3, C3 |
| `asymmetric-border-radius.html` | Four different corner radii per box, uneven per-side padding/margin, per-side border width/style/color | F2, F5, H1 |
| `flex-row.html` | Space-between toolbar, unequal flex-grow with fixed basis, wrapping chip row, row-reverse | F1, I1, I2 |
| `css-grid.html` | Named grid areas with fixed/fr tracks, spanning cells, auto rows | F1, I1, I3 |
| `hidden-menu.html` | `display:none` mobile menu, `visibility:hidden` box, zero-size box, screen-reader-only clipped heading | E4, C3 |
| `layered-backgrounds.html` | Three stacked background layers with per-layer size/position/repeat, repeating pattern, blend mode | F4, L6 |
| `typography.html` | Serif display heading, heading scale, lede/body/small sizes, transform, tracking, decoration, alignment, mono, blockquote | F3, L4 |
| `long-text.html` | Paragraph of about 757 chars, past the 500-char text cap, for truncation flagging | E5, E6 |
| `privacy-url-contact.html` | Token/session-bearing link URLs (strip per D5), ordinary UTM link, visible email/phone text (kept per D5) | Q3, Q4 |
| `canvas-svg.html` | Canvas bar chart with aria-label, inline SVG logo with viewBox, icon-size SVGs | N4, E3 |
| `cookie-banner-overlay.html` | Fixed cookie banner + fixed chat button over page content | N5, P5 |
| `carousel.html` | 4-slide flex-track carousel, second slide active, prev/next buttons, dot indicators | O2, O3 |
| `tabs.html` | `tablist`/`tab`/`tabpanel` roles, selected state, two `hidden` panels | O2, E2 |

| `responsive-nav.html` | Phase 2 A1: authored max-width 900px nav hides / toggle appears; 640px sticky header becomes static; 520px header CTA hides | A, D, later G/H/I/J |
| `responsive-grid-flex.html` | Phase 2 A1: authored max-width 900px card grid 3 to 2 columns; 700px flex row to column; 560px grid 2 to 1 column | A, D, later G/H/I |
| `responsive-footer-type.html` | Phase 2 A1: authored max-width 900px footer 4 to 2 columns; 700px typography/padding step-down; 520px footer 2 to 1 column | A, D, later G/H/I |
| `responsive-media-buttons.html` | Phase 2 A1: authored max-width 900px promo note hidden; 700px image height/crop (object-position) change; 520px buttons stack full-width | A, D, later G/H/I |
| `responsive-overflow.html` | Phase 2 A1: authored max-width 700px strip gains 640px min-width, so horizontal overflow appears at narrow test widths | A, D, later F5/I5 |
| `responsive-fluid.html` | Phase 2 A1: no media queries at all; fluid clamp/vw/auto-fit layout only, so discovery must report no authored threshold | A, later G/H/I4 |
| `responsive-mobile-first.html` | Phase 2 A1: authored min-width 560px grid 1 to 2 columns and type step; 900px grid 2 to 3; 1100px padding/type step | A, later G/H |
| `device-view-hamburger.html` | Device View: hamburger toggle with aria-expanded/aria-controls opens a mobile panel and closes again; only the toggle may be auto-clicked | Device View A/C |
| `device-view-mega-menu.html` | Device View: mega-menu toggle opens a three-column mega panel at collapsed widths and closes again | Device View A/C |
| `device-view-navigating-toggle.html` | Device View: confident-looking toggle whose click navigates to another fixture; auto-menu must abort, record and restore, never report an open capture | Device View A/C |
| `device-view-no-toggle.html` | Device View: header with logo/login/contact links and no toggle; result must be Not Detected, never a guess-click | Device View A/B |

| `target-elementor-classic.html` | Phase 3 I2: designated page with classic Elementor markup, Pro widgets, Theme Builder locations, generated CSS, unknown-origin widget, privacy traps that must never be read | Phase 3 I/J |
| `target-non-elementor.html` | Phase 3 I2: designated page with no Elementor signals; Not Detected, never proof of absence | Phase 3 I/J |
| `target-ambiguous.html` | Phase 3 I2: class-only and asset-only Elementor-like signals; ambiguous reading degrades to ask-and-label | Phase 3 I/J |
| `target-atomic.html` | Phase 3 I5/J5: Atomic element markup beside a classic widget; mixed editor mode warning | Phase 3 I/J |

| `assets-rich-media.html` | Phase 5 A2: img/srcset/picture, video poster, inline SVG, background + pseudo background, sprite `<use>`, mask/border/list/cursor URLs, image input, embed/object (local relative files, nothing external) | Phase 5 C/D |
| `assets-head-metadata.html` | Phase 5 A2: favicon/shortcut/touch/mask icons, preload image, og:image with a fixture token parameter that must be stripped, twitter:image, external + same-document sprite use | Phase 5 C1/C2 |
| `assets-font-face.html` | Phase 5 A2: declared @font-face families (self-hosted two weights, embedded data font, icon font); declarations recorded, no font file fetched | Phase 5 C3 |
| `assets-tracking-hidden.html` | Phase 5 A2: 1x1 tracker, zero-size spacer, visibility-hidden image, material image inside a display:none menu, visible control image | Phase 5 C4 |
| `assets-sprite.svg` | Phase 5 A2: external SVG sprite symbols referenced by the asset fixtures (not a page) | Phase 5 C2 |

| `replay-original.html` | Hero + 3-card grid at Elementor breakpoints tablet 1024 / mobile 767, replay accuracy fixture with `replay-spec.json` | PF7-049 |

Rules that apply to every fixture:

- Pre-filled and hidden form values in `form.html`, and the token-like
  strings in `privacy-url-contact.html`, exist only so tests can assert
  they are **not** captured. Never copy them into a Blueprint, prompt or
  report as if they were real data; they are fixture markers.
- No fixture submits a form, logs in, or buys anything. Forms use
  `action="#"`.
- When a later group needs a new case, add it to the closest fixture (or
  a new file), extend the table above, and extend the marker map in
  `tests/capture/fixtures.test.js` in the same change.

Phase 2 responsive fixtures (A1): authored thresholds (520, 560,
640, 700, 900, 1100px) deliberately differ from every Standard
test-ladder width (1440, 1366, 1200, 1024, 880, 768, 600, 480, 375,
360) and from Elementor device values, so a test can prove the
engine reports the authored threshold or a bounded range, never a
ladder width dressed up as a breakpoint. Visual rendering of these
pages is pending the owner Chrome protocol: LV, not CV.

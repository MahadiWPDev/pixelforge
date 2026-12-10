# PixelForge capture fixtures

Plain local HTML pages used as dev-only capture targets for Phase 1.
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

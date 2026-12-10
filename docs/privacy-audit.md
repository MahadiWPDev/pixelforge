# PixelForge privacy audit (Phase 1 Group Q1, v4 section 27)

Audit date: 2026-12-10. Scope: every Blueprint field added in
Groups B to P, checked against the section 27 never-collect list:
passwords, cookies, session IDs, authentication tokens, hidden form
values, user-entered form values, payment details, private personal
data unrelated to design reconstruction, and secrets embedded in
inline scripts or page configuration.

Owner decisions applied: D5 (strip token-bearing URL query
parameters; visible email/phone text kept as design content), D2
(screenshot bytes and Blueprint in IndexedDB), D8 (clear-capture
control), D3 (high-fidelity opt-in), D7 (iframe interiors
record-only).

Verdict key: **OK** = cannot carry protected data as implemented;
**Filtered** = could carry it, and the named filter/redaction is
applied before storage; **Kept by decision** = visible design
content kept under D5.

## Field-group audit

| Group | Fields | Verdict | Reasoning / filter |
| --- | --- | --- | --- |
| B | `capture_environment` (mode, timestamp, viewport, DPR, pass states, extension version, browser family+major) | OK | No UA string, language, platform or identifier. `screenshots_pass` added in P is an enum. |
| B | Derived placeholders (`elementor_environment`, `mapping_decisions`, `css_translations`, `exports`) | OK | Empty labelled placeholders; no page data. |
| B | `capture_status`, validation before storage | OK | Enums and error strings; error strings name missing keys, never values. |
| C | Evidence maps, confidence levels/summary, Not Detected records, limitations | Filtered | Reasons/examples are generated text. Hidden-element examples carry tag/selector/reason only; form controls contribute tag+reason with id-redacted selectors, so a hidden token field's name/id cannot appear. Iframe examples carry the sanitized src (Q3). |
| D | Pre-capture controls (URL, title, mode, viewport, categories) | Filtered | URL passes the D5 sanitizer before display/storage. Title is visible page text. |
| D | Progress messages, cancellation record, scroll record | OK | Phase names and counts only. |
| D | Header/footer `selection` (method, confidence, selector) | Filtered | Selector ids pass the suspicious-id filter (below). |
| E | `selector_evidence`, `child_ids`, `depth`, `parent_id` | Filtered | An id that looks token/session-shaped (keyword match or 64+ char opaque blob) is omitted from selector segments and from `attributes.id`. |
| E | `attributes` allowlist (id, role, ARIA state, target/rel, design `data-*`) | Filtered | Allowlist only; suspicious values dropped even when allowlisted. URL-valued `data-src`/`data-lazy-src`/`data-bg`/`data-background`/`data-srcset` pass the D5 sanitizer. No `data-token`/`data-config` style attributes are read. |
| E | `accessible_name` (aria-label, aria-labelledby, alt, title) | Filtered | Author-supplied naming text. Labelledby targets that are form controls are skipped, so a field value cannot be pulled in as a name. URLs inside are swept at assembly. |
| E | `class_names` | Filtered | Suspicious token-shaped class names dropped; list capped at 12. |
| E | Media records (image/video/iframe src, srcset, picture sources, poster, currentSrc, intrinsic/rendered size) | Filtered | Every URL passes the D5 sanitizer, including srcset candidates and currentSrc. data: URIs keep media type only, blob:/file: keep scheme only, javascript:/vbscript: dropped. |
| E | Hidden-element inventory | Filtered | Tag, selector, reason, likely role, parent, filtered class names. No inner text, no form field names/values. |
| E | Component `text` | Filtered + Kept by decision | Own visible text only, 500-char cap. Text of input/textarea/select/option and contenteditable elements is never captured (user-entered value territory). Visible email/phone text kept under D5. Token-bearing URLs inside text are stripped by the assembly sweep. |
| E | Component `href` | Filtered | D5 sanitizer; mailto:/tel: kept as visible contact design. |
| F | Computed `styles` (108 properties), `background` layers | Filtered | Values verbatim except url() contents, which pass the D5 sanitizer (background-image, mask-image). No other computed property can carry page secrets. |
| G | `inline_style` declarations | Filtered | Design properties only; custom properties excluded (page configuration); secret-looking values dropped and counted, including token/signature query parameters, URL userinfo, data: URIs, long opaque blobs, expression()/javascript:. |
| G | Hifi matched rules, media context, origin, conflicts, pseudo rules, forced-state computed values | Filtered | Same declaration filter as inline style; computed state values with secret-looking url() are dropped. Selector text is author CSS, kept as design evidence. |
| H | `box_model`, `geometry`, `page_geometry`, sticky/overlap/overflow inventories | OK | Numbers, enums and selector evidence (filtered ids). No text or URLs. |
| I | `layout`, `layout_item`, repeated-pattern exceptions | OK | Derived from measured styles/geometry; summaries generated from values only. |
| J | Section record (name, boundary, dom_root, dimensions, background, border, slots) | Filtered | Suggested name comes from landmark/aria-label/first heading (visible text, D5). Background layer URLs sanitized. `screenshot_ref` is an internal id. |
| J | Component `detail` record | OK | Numbers/enums referencing already-audited bags. |
| K | Pseudo-element styles, classification, asset refs | Filtered | Computed url() sanitized before storage; secret-looking pseudo background URLs are not turned into assets and are counted. Pseudo `content` text is author-generated visible content. |
| L | Design tokens, colour roles, type scale, spacing/width/button/icon tokens | OK | Aggregates of measured style values with component/section occurrence ids. No text, no URLs. |
| L | `fonts` (families used, @font-face declared, stylesheet links, document.fonts) | Filtered | @font-face source URLs and font stylesheet hrefs pass the D5 sanitizer (family parameters kept, token parameters stripped); embedded data: sources recorded as a flag, never bytes. |
| L | `background_analysis` (layers, gradients, overlay, pattern) | Filtered | Layer URLs sanitized; gradient stops are colours/positions. |
| M | `landmark_detection`, header/footer `structure` (logo, nav, columns, link groups, copyright, social, newsletter form) | Filtered | Labels/headings/copyright are visible text (D5); every href is the already-sanitized component href; newsletter form follows the form rules below. |
| N | Shadow DOM records | Filtered | Open roots walked under the same caps/privacy rules as light DOM; possible-closed hosts labelled, interior never read. |
| N | Iframe records | Filtered | Sanitized src, title, loading, size, origin class. Interior never read for same- or cross-origin (D7); srcdoc value never recorded, presence only. |
| N | Canvas/SVG/video records | Filtered | Canvas: presence/size only, getContext never called. SVG markup only when small and free of script/foreignObject/handlers/javascript:/suspicious URLs, and assembly sweep strips token URLs inside it. Video playback attributes are presence flags; playback never touched. |
| N | `overlays` inventory | OK | Kind, ids, bbox, state, accessible name (audited above). Overlays never hidden or interacted with. |
| O | `interactions` inventory (dropdowns, accordions, tabs, carousels, modals, sticky, scroll-triggered, animation, libraries) | Filtered | Trigger labels are visible text; library presence from script src paths with query strings stripped entirely (stricter than D5) or window globals. Inline script content is never read. Nothing is clicked/opened/advanced. |
| P | `screenshots` entries + normalization record | Kept by decision + Filtered | Screenshots show the page as the user left it; form values visible on screen are the user's own view and are never OCR'd or extracted. Metadata carries ids, geometry, method, seams, sticky interference and an IndexedDB reference, never image bytes in JSON. Normalization names visible overlays and carousel active slides, records font/image load failures with sanitized example URLs, and records the only mask used (PixelForge own UI). |
| Q | `capture_record.privacy` | OK | Policy text, stripped parameter names and counts only, never values. |

## Form capture (Q2)

Recorded: field tag/type/name, label, placeholder, required,
disabled/readonly/focused visual state, autocomplete attribute
(author hint), width percent, form action (sanitized) and method,
submit caption. Never read: field values (the live `.value`
property is never accessed for any field; the submit input's
authored value attribute is its caption), hidden fields (excluded
entirely, name included), password contents, checked/selected
state, autocomplete contents. Verified by a Node test that
serializes a Blueprint from a form with pre-filled, hidden and
password markers and asserts none of the marker strings appear.

## URL policy (Q3, D5)

`extension/privacy.js` is the policy; `content/capture.js` carries
an identical copy and a Node test checks both against the same
table. Stripped: token/session/auth/secret/password/api-key/
signature/credential parameters (name-normalized, including
x-amz-*/x-goog-* signed-URL parameters), OAuth `code` and long
`key` values, signed-URL expiry companions, long opaque values
under unknown names, URL userinfo, and token parameters in the
fragment. Kept: ordinary parameters (utm_*, family, width, version,
next, and similar design evidence), paths, anchors, mailto:/tel:.
data: URIs keep media type only; blob:/file: keep scheme only;
javascript:/vbscript: are dropped. Applied at the source for
source URL, controls/scan URL, hrefs, media/asset URLs, srcset and
picture candidates, background/mask/pseudo url(), font sources and
stylesheet links, form actions, iframe src, URL-valued data-*
attributes and compare marks, plus a defense-in-depth sweep over
every string in the assembled Blueprint (visible text, SVG markup,
accessible names). Script srcs for library detection are stricter:
path only, query removed entirely. Authored/inline CSS declarations
with secret-looking url() values are dropped whole and counted,
which is stricter than stripping. Counts and stripped parameter
names (never values) land in `capture_record.privacy`.

Known limit, stated honestly: a credential embedded in a URL path
segment (for example /reset/<token>) cannot be distinguished from a
design slug and is not stripped. Query/fragment credentials, the
common case, are covered.

## Visible-text policy (Q4, D5)

Visible email addresses, phone numbers and account names in page
text, headings, labels, alt text and accessible names are captured
as design content, unredacted. No redaction happens, so there is
no redaction count; the policy is recorded in
`capture_record.privacy.visible_text_policy`. The exceptions are
user-entered text (form controls, contenteditable), which is never
captured, and token-bearing URLs inside text, which lose their
token parameters.

## Transmission and retention (Q5, D8)

Capture paths make no network calls: `content/capture.js`,
`screenshots.js`, `capture-store.js`, `privacy.js`, `hifi.js` and
`responsive.js` contain no fetch/XHR/beacon/WebSocket (grep-tested).
The only fetches in the extension are the popup loading its own
pill stylesheet and the deferred WordPress send, which is untouched
by Groups P/Q and remains user-initiated with the user's own token.
Screenshot bytes and the Blueprint live in this extension's
IndexedDB on this device; only the last capture is kept (saving a
new capture prunes the previous screenshots), and the
clear-capture control (popup button and pill button, via the
service worker) deletes the Blueprint, all screenshot bytes, the
manual compare marks and meta/error records while keeping user
settings. Retention behaviour is harness-tested, including the
service-worker message path.

## Phase 3 fields (Group O3, 2026-12-10)

Scope: every field Phase 3 added, checked against the same
section 27 never-collect list. Owner decisions applied: D2
(ask-and-label plus designated-page signal reading), D7 (target
profile remembered locally with a clear control). Marker-string
tests in `tests/capture/phase3-groups-o-p.test.js` serialize the
records below from fabricated inputs carrying form-value,
password, cookie, token and hidden-field markers and assert no
marker appears. All verdicts are LV (Node tests and code
review); real Chrome behaviour is pending the combined owner
session (D8).

| Fields | Verdict | Reasoning / filter |
| --- | --- | --- |
| `elementor_knowledge_version` (pack version, schema, fingerprint, baseline versions) | OK | Derived from the baseline pack identity only. No page or target data. |
| Target declaration record (`elementor_environment.fields`, drift, warnings) | Filtered | Built only from PixelForge's own declaration controls. Versions must parse as digits and dots, availability fields are enums, widget lists are slug-only, experiment and feature keys are slug-only, breakpoints are mode plus pixels. Invalid input is rejected whole before save; unknown extra keys are ignored, never stored. Declared values are labelled user-declared, never upgraded. |
| Stored target profile envelope (`pixelforge.targetProfile.v1` in chrome.storage.local) | Filtered | Local only, never sent anywhere (no network call in target handling paths, grep-tested; the only popup fetches are the pill stylesheet and the deferred user-initiated WordPress send). Store validation re-checks field shapes, so a hand-crafted payload cannot smuggle free text in. Cleared by Clear Target Profile or by Clear Stored Capture, which also deletes the capture; exports already made keep their snapshot. |
| Designated-page detection record (signals, observed widgets, asset hints, breakpoint media, generator meta) | Filtered | Passive allowlist reader on a page the user designates, after a user gesture only. Reads rendered widget slugs and slug-shaped skins, container and location kinds from fixed lists, asset paths with query stripped except a version-shaped `ver` hint, loaded-stylesheet media text and generator meta capped with token-bearing URLs and long opaque strings removed. Never reads input values, passwords, cookies, inline config or script contents; never clicks, submits or logs in; network calls and synthetic clicks are recorded as 0. The designated-page URL is recorded as origin plus path only. |
| Widget registry export record | Filtered | User-provided slug list only, capped at 500, slug-shaped entries only, labelled user-provided and never detected. No settings, licence or user data accepted. |
| `mapping_decisions` (six checks, chosen structure, rejected alternatives, native controls, gaps, confidence) | Filtered | Derived from captured component evidence and pack records. Reasons cite captured type, tag and visible text (visible text policy above); form field values, hidden fields and form actions do not enter decision records. Capability claims must trace to profile records or are downgraded to Not Detected. |
| Addon justification and dependency records | Filtered | Category-first catalogue records with evidence and justification text generated by PixelForge. No page data beyond the component pattern that earned the recommendation; `assumed_installed` is always false. |
| Mapping QA checks and mirrors (limitations, confidence summary) | Filtered | Check details name counts, pack version and slug-shaped widget names only; arbitrary strings from a corrupted decision are withheld rather than mirrored into limitations or the prompt. |
| Prompt knowledge lines (Knowledge source, capability, limits, mapping summary, pack identity) | Filtered | Generated from pack records and decision records. The source form action is printed as origin plus path only, even if a hand-built Blueprint carries a token-bearing action URL. |

Known limits, stated honestly: a credential embedded in a URL
path segment (for example a designated-page or asset path)
cannot be distinguished from a design slug and is not stripped,
the same limit as the D5 URL policy. Generator meta and media
query text are author-published environment text; they are
capped and filtered as above, not treated as secrets. A user
who types a secret into PixelForge's own declaration controls
is refused by the shape rules: no declaration field accepts
free text.

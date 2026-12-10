# PixelForge Blueprint schema and evidence model

Phase 1 Groups B and C. Schema: `blueprint.schema.json` (JSON Schema
draft 2020-12). Validated in Node tests by the hand-rolled minimal
validator in `tests/capture/schema-validator.js` (owner decision D4:
no new dependencies; the validator throws on any keyword it does not
implement, so the schema cannot silently rely on an unchecked rule).

## Versioning (B5, owner decision D1)

Additive fields ship under `schema_version "1.0"`. Old-shape
(pre-Phase-1) and new-shape Blueprints are both accepted; a future
additive `1.x` is accepted; a breaking `2.x`, a missing version or a
garbled version is rejected. The acceptance function
`acceptsSchemaVersion` is copied into the four separate contexts that
need it (`content/capture.js`, `popup.js`, `pill/pill.js`,
`background/service-worker.js`) because there is no shared module
between them; the copies must stay identical, and a Node test checks
all four against the same table.

The schema root describes the new shape. `$defs/blueprintLegacy`,
`$defs/sectionLegacy` and `$defs/componentLegacy` describe the
current-fields (pre-Phase-1) shape; the A4 baseline snapshot validates
against `blueprintLegacy`, and a fresh capture validates against the
root. `additionalProperties` is true at most levels because the 1.x
line is additive by design; required keys and types are the contract.

## Raw evidence vs derived decisions (B4)

Top-level derived placeholders are present-but-labelled (D1), never
silently absent and never presented as captured evidence:
`elementor_environment` and `elementor_knowledge_version`
(`status: "unverified"`, `value: null`, Phase 3),
`mapping_decisions` and `css_translations`
(`status: "not-yet-produced"`, `items: []`, Phases 3/4) and `exports`
(`status: "not-yet-produced"`, Phase 6). Each carries
`kind: "derived"` and `evidence: "Not Detected"` with a reason.

Capture-side containers that later groups fill are explicit
not-captured structures (B3): `fonts` (Group L), `interactions`
(Group O), `screenshots` (filled by Group P, see the P/Q section), each
`{status: "not-captured", evidence: "Not Detected", reason, ...}`.
`confidence_summary` is filled now (C5), and `page_geometry` was
filled by Group H (see the G/H/I section below).

The per-component `elementor_mapping` string is reclassified as a
derived hint, not evidence: its evidence entry is
`{label: "Inferred", kind: "derived-hint"}`.

## Evidence model design (C1)

Labels are exactly `Source`, `Measured`, `Inferred`, `Not Detected`
(v4 section 17).

Attachment shape chosen: **one `evidence` map per component/section,
keyed by value group** (`tag`, `class_names`, `text`, `href`, `bbox`,
`styles`, `type`, `role`, `authored_styles`, `elementor_mapping`,
plus `src`/`alt`/`poster`/`form`/`pseudo`/`measure`/
`iframe_interior`/`shadow_content` where applicable). A plain label
string is the shorthand; an object `{label, reason?, kind?, note?}`
is used only when a reason (Not Detected) or a kind (derived hint)
must travel with the label.

Rejected alternatives:

- Per-value wrappers (`{value, evidence}` around every style
  property and field): the most literal per-property honesty, but it
  breaks every existing consumer of `styles`/`bbox`/`text`, and the
  size cost is roughly 3-4x the map (wrapping ~54 values per
  component). It also adds no information today, because all computed
  style properties share one label (Measured) and all DOM attributes
  share one label (Source); the group map says exactly that.
- One label per component: smallest, but dishonest; a component mixes
  Source attributes, Measured geometry, an Inferred type and Not
  Detected authored CSS, and collapsing that to one label hides
  precisely what v4 sections 17-18 exist to expose.
- Schema-default labels only (no per-component data): smallest honest
  contract, but then nothing is tagged at capture time (C2), exceptions
  (explicit role, currentSrc, iframe interior) have nowhere to go,
  and the confidence summary cannot be recomputed from the Blueprint.

Measured values are measured at the viewport in
`capture_environment.viewport` (also `viewports[0]`); the viewport is
stored once, not repeated per component, and an evidence entry only
overrides it when a later pass measures at another width.

Size impact, measured on the fabricated test page (38 components,
compact JSON, 2026-12-10, LV): Blueprint 51,538 bytes before Groups
B/C versus 72,535 bytes after (+41% on this small page). The evidence
map averages about 317 bytes per component; `confidence_summary`
adds about 3.0 KB and the new top-level containers about 1.8 KB.
Repeated reason text is kept short per component (the full reason
lives once in the aggregate Not Detected record) for this reason. At
the 5,000-element cap the evidence maps alone would be roughly
1.6 MB, which is a real storage-quota consideration for very large
pages; if that bites in practice, the honest lever is shortening
keys or dropping uniform entries under a documented schema default,
not dropping labels silently. Recorded here so the trade-off is
visible, not discovered later.

## What gets which label (C2)

- `Source`: tag, class names, own text, link href, image alt, poster,
  src when read from the attribute, explicit `role` attribute, form
  structure (labels/placeholders/required from DOM attributes; field
  values are never read).
- `Measured`: bbox, computed styles, pseudo-element styles, root
  `measure` snapshot, src when the browser-resolved `currentSrc` was
  used, background-image and font-family assets (from computed
  style), section bbox/component_count/root_index.
- `Inferred`: classifier `type`, tag-derived `role`, section type,
  design-token frequency/usage/roles, the derived
  `elementor_mapping` hint (marked `kind: "derived-hint"`).
- `Not Detected` with a reason: `authored_styles` on every component
  until the high-fidelity pass fills it (then `Source` on exactly the
  components filled), iframe interiors, shadow content, and the
  aggregate records below.

## Not Detected records (C3)

Aggregate records `{kind, label: "Not Detected", reason, count,
affects_reconstruction, examples[]}` (examples capped at 10, never
carrying hidden text or form field names/values) are produced at
capture time for: hidden elements (`display-none` /
`visibility-hidden` / `zero-size`, form controls contributing
tag+reason only), element/depth/text/class-name cap truncations,
same-origin iframe interiors (record-only, owner decision D7),
cross-origin/unreadable iframe interiors, open shadow roots,
possible closed shadow roots (custom element with no light-DOM
content; a closed root is indistinguishable from an empty custom
element from outside, and the record says so), and pseudo-element
style read failures. Assembly adds aggregate records for what has not
run yet: authored CSS, interaction states, responsive variations,
screenshots, fonts, interactions inventory and spacing
tokens. Screenshot failures in Group P will land as entries in the
`screenshots` container with the same record shape; the container and
its Not Detected labelling already exist. Records that affect
reconstruction are listed in `confidence_summary.not_detected`;
all of them feed `limitations`.

## Confidence (C4) and summary (C5)

Levels are exactly `High`, `Medium`, `Low`, `Not Detected`
(v4 section 18). Mapping (`confidenceLevel` in capture.js):

| Evidence | Level |
| --- | --- |
| Source | High |
| Measured | Medium, or High when corroborated by a repeat pass |
| Inferred | Medium only with a strong heuristic (>= 0.85, e.g. a semantic tag), otherwise Low |
| Not Detected | Not Detected |

The classifier's numeric `confidence` stays on the record as a
documented input to the level; a single heuristic can never produce
High, and no level is a numeric precision claim. Component and
section `confidence_level` is the level of their Inferred type.

`confidence_summary` counting method (stored in the summary itself):
`by_label` counts evidence entries on sections and components;
`by_level` counts component `confidence_level` values; per-section
entries cover header, page sections and footer; aggregate Not
Detected records are listed separately and not double-counted. A
Node test recomputes every number from the components. When the
high-fidelity pass fills authored rules it recomputes `by_label`
from the evidence entries and updates the authored-css /
interaction-states records; the responsive merge removes the
responsive-variations record. `capture_environment.high_fidelity`
and `responsive_pass` (`not-run` / `captured` / `failed`) are updated
by the popup/pass code so the record matches reality.

## Limitations (C6)

`limitations` is generated from what actually happened: passes not
run (single-viewport and hover/focus/authored entries, removed by
prefix when the responsive/high-fidelity merge actually captures that
data), one entry per aggregate Not Detected record, missing
header/footer on a full capture, and the Inferred nature of
classification with the component count. No hard-coded limitation
survives a pass that captured the thing it describes.

## Privacy (B2)

`capture_environment` holds only reproducibility facts: mode,
timestamp, viewport, device pixel ratio, pass states, extension
version (0.0.02) and browser identification limited to engine family
plus major version. No full user-agent string, language, platform
details or identifiers. Hidden-element examples never carry text, and
form controls contribute tag and reason only, so a hidden token
field's name cannot reach the Blueprint.

## Groups D/E/F additions (2026-12-10)

Capture scope/selection (D), DOM hierarchy/attributes (E) and computed
style completeness (F). All additive under schema_version "1.0" (D1);
the baseline snapshot was regenerated deliberately for this shape.

### Capture status, progress, cancellation (D1-D3, D6)

- `capture_status`: `complete` only when the capture actually
  finished. A cancelled capture is assembled from whatever exists and
  stored explicitly `cancelled` (partial), never presented as
  complete; popup/pill skip further passes on it and say so.
- `capture_record`: `{status, partial, cancelled_phase, target,
  scroll, caps, hidden_elements, hidden_elements_total,
  hidden_inventory_truncated, excluded_pixelforge_ui_count}`. This is
  the honesty record of how the capture ran, separate from page
  evidence.
- Progress message shape: `{type: 'PF_CAPTURE_PROGRESS', phase,
  target?, ...counts}` with phases `scroll`, `walk`, `assemble`,
  `screenshot`, `debugger-responsive`, `debugger-hifi`, `complete`,
  `cancelled`. Content capture sends it via `chrome.runtime` (popup
  and pill status lines listen; the service worker ignores it and
  never stores it) and via `opts.onProgress` for in-page callers.
  Responsive/hifi passes take `opts.onProgress`/`opts.isCancelled`.
- Cancellation cleanup: scroll position restored in a `finally`
  (including cancel), forced pseudo-states released, viewport
  emulation cleared and debugger detached in `finally` blocks on
  success, error and cancel alike.
- Pre-capture controls (D1): `run('controls')` returns
  `{url, title, mode, target, viewport, high_fidelity,
  data_categories, never_collected}`; popup and pill render the same
  lines (identical pure shaping functions, unit-tested) before the
  user starts, updating mode/target on button hover/focus and
  high-fidelity on the popup toggle.
- Scroll record (D6): steps taken, step/time caps hit, bottom
  reached, initial/final page height, height growth, possible
  infinite scroll (cap hit + still growing + bottom not reached),
  initial/restored scroll position. Cap/growth feed `limitations`.

### Header/footer selection (D5) and own-UI exclusion (D7)

Modes `header`/`footer` auto-detect a candidate first (landmark
tag/role or header/footer keywords on a section root or its direct
landmark child; full ranking is Group M) and `detect-header`/
`detect-footer` report the candidate without capturing.
`pick-header`/`pick-footer` are the user override. The section record
carries `selection: {method: 'auto-detected'|'user-selected',
evidence: 'Inferred'|'Source', confidence?, selector_evidence}`.
No candidate produces a `header-not-detected`/`footer-not-detected`
Not Detected record and a limitation, never a guessed section.
Picker (D4): hover candidate, ArrowUp/`+` expand to parent,
ArrowDown/`-` shrink back, label shows candidate tag/id/class and
size, click/Enter captures exactly that candidate, Esc cancels.
PixelForge's own UI (pill host, picker highlight/label, progress
overlay) is excluded by explicit identity (`data-pixelforge-ui`
attribute / `pf-pill-host` id, descendants included) and counted in
`capture_record.excluded_pixelforge_ui_count`.

### Hierarchy, attributes, media, hidden, text, caps (E1-E6)

- `selector_evidence`: DOM path of `tag[#id][:nth-of-type(n)]`
  segments from `body` that re-finds the element (re-resolution is
  unit-tested). `cmp-N` ids stay capture-local and order-based; the
  selector path is the cross-pass anchor. `child_ids` and `depth`
  (root = 0) are recorded and consistent both ways.
- `attributes`: allowlist only - `id`, `role`, link `target`/`rel`,
  and design `data-*` (`data-aos*`, `data-animation`, `data-animate`,
  `data-wow-*`, `data-parallax`, `data-speed`, `data-scroll`,
  `data-reveal`, `data-hover`, `data-icon`, `data-color`,
  `data-theme`, `data-layout`, `data-columns`, `data-align`,
  `data-bg`, `data-background`, `data-src`, `data-lazy-src`,
  `data-srcset`, `data-sizes`). Values over 200 chars, matching
  token/secret/password/api-key/session/auth, or long opaque blobs
  are dropped even from the allowlist. `accessible_name` comes from
  aria-label / aria-labelledby / alt / title only. Input values,
  passwords, cookies and tokens are never read.
- `media`: image `src`/`current_src`/`srcset_candidates`/`sizes`/
  `picture_sources`/`loading`/`intrinsic`/`rendered`; video poster,
  sources, intrinsic/rendered; iframe `src`/`title`/`loading`/
  rendered size with the interior still Not Detected (D7
  record-only). Attribute values are Source; current_src, intrinsic
  and rendered dimensions are Measured.
- Hidden inventory (E4): `capture_record.hidden_elements` lists
  hidden roots (capped at 200, total + truncation flag recorded)
  with tag, selector evidence, reason
  (`display-none`/`visibility-hidden`/`zero-size`), Inferred likely
  role (menu/dropdown/modal/accordion-panel/tab-panel/tooltip/
  carousel-slide/form-field/header/footer/unknown) and parent id.
  No inner text is harvested; form controls carry tag+reason and an
  id-redacted selector only. Aggregate Not Detected records (C3)
  split by reason and their counts sum to the inventory total.
- Text rule (E5): own text only (direct text nodes; leaf
  `textContent` fallback), whitespace-collapsed, 500-char cap with
  `text_truncated` set only when the normalized text actually
  exceeds 500. Descendant text lives on the descendants.
- Caps (E6): `capture_record.caps` records hit/not-hit plus counts
  for elements (5,000), depth (14), text (500) and class names (12);
  hits also appear as Not Detected records and limitations.

### Computed styles and value normalization (F1-F6)

108 properties: layout/positioning (incl. min/max, inset, float,
clear), per-side margin/padding, flex and grid rules, the full
background set, typography (family stack, size, weight, style,
line-height, letter/word spacing, transform, decoration, alignment,
indent, shadow, color/opacity, max-width), per-side border
width/style/color, per-corner radius, box/text shadow, box-sizing,
overflow, visibility, transform, filter, clip-path, mask, cursor,
and transition/animation summary properties. `background` records
every layer in order (image/size/position/repeat/attachment/blend
mode) plus clip-path/mask presence; gradient parsing is Group L.
Margin/padding/border-radius shorthands are kept as convenience
copies only; the per-side/per-corner longhands are authoritative
and asymmetric values are never collapsed.

Normalization rule (F6): computed values are stored exactly as the
browser reports them, trimmed only, INCLUDING `none`, `auto`,
`normal`, `transparent` / `rgba(0, 0, 0, 0)` and zero values. A
property absent from `styles` therefore means the browser returned
no value: **absence = Not Detected**, never an implied zero or
none. Downstream phases must not guess.

Size impact, measured 2026-12-10 (LV, fabricated pages, compact
JSON): the 38-component fabricated page is 144,828 bytes after
Groups D/E/F (72,535 after B/C; the expanded 108-property style set
kept verbatim under the F6 rule is most of the growth, selector
paths and media/background records the rest). At the 5,000-element
cap a fabricated page measures 16,758,505 bytes (~16 MB, ~3.4 KB
per component), which exceeds the `chrome.storage.local` quota
(~10 MB): the popup now reports storage failure honestly and keeps
the Blueprint in memory for download, and the pill/service-worker
path already surfaces the storage error. If large-page storage
bites in practice, the honest levers are a documented schema
default for uniform style values or IndexedDB storage (Group P/Q
territory), not silently dropping values. Recorded here so the
trade-off is visible.

## Groups G/H/I additions (2026-12-10)

Authored CSS capture (G), box model and geometry (H), and
parent/child layout reasoning (I). All additive under schema_version
"1.0" (D1); the baseline snapshot was regenerated deliberately for
this shape, and the fabricated page geometry was made internally
consistent (children inside parents at the offsets the padding/gap
values imply, per-side longhands matching shorthands) so geometry
reasoning has realistic input.

### Authored CSS (G1-G6)

- Inline style attributes are captured in the **base capture**
  (`component.inline_style`, evidence `Source`, no debugger needed):
  design properties only, exact authored units preserved,
  `!important` recorded, later declarations winning except where an
  earlier `!important` beats a later normal one. Custom properties
  (`--*`) are excluded because they can carry page configuration;
  secret-looking values (token/auth/signature query parameters in a
  `url()`, long opaque blobs, `data:` URIs, `expression()` /
  `javascript:`) are dropped and counted in `redacted_count`, never
  stored (section 27). Filtered and truncated declarations are
  counted too. No style attribute means no `inline_style` key, not
  an empty guess; a style attribute with only filtered declarations
  records empty `declarations` plus the counts.
- Matched rules stay behind the opt-in high-fidelity toggle (D3).
  Each rule is stored in cascade order with `selector`,
  `matched_selectors` where CDP reports them, `declarations`,
  `important`, `media_queries` (empty list means no media query),
  `origin` (`author` / `user-agent` / `inline` / `attributes` /
  `inspector` / `injected` / `unknown`, as CDP reports it) and
  `conditional_context` (supports / container queries / layers /
  scopes) when present. The CDP inline and attributes styles are
  recorded as `hifi.inline_style` / `hifi.attributes_style`.
  Disabled, implicit (shorthand-expanded) and secret-looking
  declarations are dropped and counted per component.
- Coverage policy (G3), also stored in
  `hifi_capture.coverage.policy`: section roots plus key types
  (heading, button, link, image, form, video) and form fields, depth
  at most 5, capped at 120 nodes, 12 rules per node, 24 design
  declarations per rule. Every truncation is flagged per component
  (`hifi.coverage`: `rules_truncated`, `declarations_truncated`,
  node-cap `targeted: false, truncated: true, reason: "node-cap"`)
  and counted in `hifi_capture.coverage` (eligible, targeted,
  excluded by depth/type, truncated by node cap).
- Conflicts (G4): `hifi.conflicts` keeps every competing value in
  cascade order. The winner is marked only where determinable from
  origin, `!important`, selector specificity and cascade order;
  functional pseudo-classes, selector lists, cascade layers,
  unknown/inspector/injected origins and shorthand-versus-longhand
  overlaps make the winner indeterminable (`winner_index: null`),
  labelled `Inferred` with the reason. No silent winner-picking.
  The mapper prefers a determinable winner, then inline style, then
  cascade order, for value selection only.
- Honest fallback (G5): with the toggle off, matched authored rules
  are `Not Detected` per component and computed styles stay
  `Measured`; a computed pixel value is never presented as an
  authored declaration. Inline style is the one authored source in
  the base capture and is labelled as such. A failed or cancelled
  pass keeps the base capture plus whatever authored rules were
  captured before the failure, records `hifi_capture.status`
  (`failed` / `cancelled`) with coverage and cleanup, sets
  `capture_environment.high_fidelity` to `failed`, and adds a
  limitation. A checked component with no matched design rules
  stays `Not Detected` with the checked reason, because caps and
  the design-property filter mean absence is not proof no rule
  exists.
- Forced pseudo-state safety (G6): hover/focus forcing is released
  per node in a `finally` block and retried in the pass `finally`
  block on success, error and cancel; tags are removed and the
  debugger detached in all paths, recorded in
  `hifi_capture.cleanup`. The hifi pass uses no viewport emulation
  (recorded as such); the responsive pass clears its own emulation
  in its `finally` block. The debugger banner/status behaviour is
  unchanged. Real CDP behaviour remains pending Group T (LV, not CV).

### Box model, geometry and page geometry (H1-H7)

- `component.box_model` is a first-class split: `box_sizing`,
  `outer_box`, per-side `padding` / `margin` / `border_width`, and
  `content_box`. Box arrays are `[x, y, width, height]`; side arrays
  are `[top, right, bottom, left]` in pixels, with `null` where the
  computed value was not reported in pixels (the raw value stays in
  `styles`; `null` never means zero). The array form is the compact
  representation chosen for the element cap. `content_box` is `null`
  with `content_box_not_detected_reason` when indeterminable
  (transformed bbox, non-pixel padding/border), never estimated.
  Evidence `Measured`.
- `component.geometry` carries `parent_inner_box`, `offset` from the
  parent content-box origin, `share_of_parent_inner_width`,
  `spacing_before` (previous sibling) and `spacing_parent_edge`
  (left/top). Spacing attribution (H3) names what explains the space:
  `padding`, `margin`, `gap`, `padding+margin`, `margin+gap`,
  `none`, or `inferred-visual-space` labelled `Inferred` when none
  of the measured values explains it. Block-flow vertical margins
  are attributed at their collapsed (max) value. `explained_px` is
  kept only for combined or partial explanations. Caveats (H4) ride
  on `geometry.caveats` when present: margin-collapse-possible,
  transform, positioned-out-of-flow, float, negative-margin, and
  parent-content-box-not-detected (offset then falls back to the
  parent outer box and share is `null`).
- `page_geometry` is filled in the base capture (status `captured`,
  or `partial` for a cancelled capture): viewport, device scale
  factor, document size, content record, per-section order / top /
  height / width / left, distance to the next section, boxed /
  full-width / partial-width classification (`Inferred`) with nested
  content widths, sticky/fixed inventory with offsets, positioned
  overlap inventory, horizontal-overflow detection with offending
  selector evidence, and the geometry consistency self-check.
  Content max-width detection is `Inferred` with evidence (repeated
  computed max-width on centred components narrower than the
  viewport, candidate count and sample ids); no candidate means
  `max_width_px: null` with `Not Detected`, never an invented boxed
  constraint. Inventories are capped (50 entries, 200 positioned
  elements pair-checked) with counts and truncation flags.
- Consistency (H7): children outside parent bounds are either
  explained (parent overflow clipping/scrolling, positioning,
  transform, negative margin) or listed as violations in
  `page_geometry.consistency` for Group R QA, with a limitation when
  violations or horizontal overflow exist. The `page-geometry`
  Not Detected aggregate record is gone because the data is captured.

### Layout reasoning (I1-I5)

- `component.layout` exists only on containers (captured children or
  flex/grid display); absence means not a container. `kind` is
  `row` / `column` / `grid` / `block` / `inline`, labelled
  `Inferred`, with the evidence values in `basis` (display, child
  count, flex-direction or grid templates). `layout.flex` /
  `layout.grid` hold the Measured direction, wrap, justify/align,
  template columns/rows/areas, auto-flow and gap values; grid
  `placement` is `explicit-template` (`Measured`) or
  `auto-placement` (`Inferred`).
- `layout.summary` is a plain-language alignment/distribution
  summary generated from measured values only; a value that was Not
  Detected is never claimed in the summary.
- `component.layout_item` records per-child rules: flex grow /
  shrink / basis, align-self with effective alignment, parent wrap,
  and order only when non-default (`Measured`); grid explicit
  placement longhands (`Measured`, read at capture time only when
  non-auto so the styles bag does not grow) or the auto-placement
  cell inferred from measured sibling positions (`Inferred`).
- `layout.repeated_pattern` compares the largest repeated sibling
  group (same tag, type and class names, 3 or more) property by
  property (size, padding, margin, radius, shadow, background,
  typography, display) against the majority value. Differences are
  recorded as exceptions with the member id, its value and the group
  value; no majority records all differing values. Empty
  `exceptions` means the comparison ran and found no differences.
  Members are never assumed identical.

### Size impact (measured 2026-12-10, LV, compact JSON)

The 38-component fabricated page is 171,700 bytes after Groups
G/H/I (144,828 after D/E/F; that delta also includes the fabricated
fixture gaining realistic nested geometry and per-side styles, so it
is not code-only). The clean code-only comparison is the identical
5,000-element-cap fabricated page: 19,113,918 bytes after G/H/I
versus 16,758,505 after D/E/F (+2,355,413 bytes, +14%, about
471 bytes per component for box_model, geometry and their evidence
entries; layout records land only on containers). This widens the
already-known `chrome.storage.local` quota problem (~10 MB): storage
failure is already reported honestly and the Blueprint stays in
memory for download. The honest levers if large-page storage bites
remain a documented schema default for uniform values, dropping the
`outer_box` / `parent_inner_box` duplicates of `bbox` / parent
`content_box`, or IndexedDB storage (Group P/Q territory), not
silently dropping geometry or labels. Recorded here so the
trade-off is visible, not discovered later.

## Groups J/K/L additions (2026-12-10)

Section/component schema completion (J), pseudo-element deepening
(K), and design tokens, backgrounds and fonts (L). All additive
under schema_version "1.0" (D1); the baseline snapshot was
regenerated deliberately for this shape.

### Section record (J1, v4 5.5) and naming/boundaries (J3/J4)

Every section (header, page sections, footer, picked roots) now
carries: `suggested_name` + `name_basis`, `boundary`, `dom_root`
(component id, tag, selector evidence), `bbox`, `width`, `height`,
per-side `margin`/`padding` arrays, `gap` (row/column px),
`layout_direction`, `alignment`, `content_width` (content-box width
plus computed max/min-width), `background` summary plus the full
`background_analysis` (L6), `border` (per-side width/style/color
arrays plus per-corner `radius`), `shadow`, `position_overflow`,
`child_ids`, `mapping_recommendation` (the derived hint, same value
as `elementor_mapping`), evidence and confidence. Slots that later
work fills are explicit nulls labelled Not Detected, never absent:
`screenshot_ref` (Group P), `responsive_variations` (filled by the
responsive merge for measured roots, then labelled Measured) and
`interactions_animations` (Group O).

Naming (J3) is Inferred with its basis: landmark (Header/Footer),
then an explicit `aria-label`, then the first heading text, then the
classified type ("Hero section"), then the honest generic fallback
"Section N (unnamed)".

Boundaries (J4): semantic roots behave exactly as before. A generic
wrapper div whose children are themselves section blocks (semantic
sections, heading-led containers, or a repeated block pattern) is
unwrapped one level so the real blocks become roots. Every boundary
records `kind` (semantic / keyword / heading-led / repeated-block /
generic / user-selected / single-root), numeric confidence,
confidence level, basis, and a heading-led `group` annotation.
Low-confidence boundaries record the picker correction path
(Capture Section with ArrowUp/ArrowDown expand/shrink, D4); the
picker override remains the user's correction route.

Responsive compatibility (J5): `measure` mode still returns roots in
`root_index` order, now with E1 `selector_evidence` per entry. The
merge verifies selector identity when present and skips (counting
`responsive_capture.identity_mismatches`) rather than merging diffs
onto a shifted root; older entries without selector evidence still
merge by `root_index`. No Phase 2 behaviour was built early.

### Component detail record (J2, v4 5.6)

`component.detail` completes the 5.6 record in compact form:
`location` (offset in parent), `sizing`
`[width, height, rule, share_of_parent_inner_width]` (rule is
Inferred: flex-basis / max-width / fills-parent-inner-width /
grid-cell / measured-only), `alignment`
`[horizontal, align_self-or-effective, text_align]`,
`inner_padding` side array, `child_spacing` `[row_gap_px,
column_gap_px]` for flex/grid containers, `typography`
`[font_size, font_weight, line_height, letter_spacing]` for
text-bearing components (family/fallbacks live in `styles` and the
fonts inventory), `background_type` enum, `border` (null when no
visible border), per-corner `radius` (null when all zero, asymmetric
values preserved), `shadow` (`box` / `text` / `box+text` / null;
full values in `styles`), `media_box`
`[width, height, object_fit]` for media/icon components, and the
`state` / `responsive` slots (null + Not Detected in the base
capture; the hifi pass fills `state` where hover/focus were forced,
the responsive merge fills root `responsive`). Array forms and
references to the existing styles/background/geometry bags are the
size discipline that keeps this affordable at the element cap.

### Pseudo-elements (K1-K4)

A pseudo-element is recorded only when `content` generates a box
(not `none`/`normal`; empty-string content is a real decorative
box). `component.pseudo.before/after` carries the full computed set
in `styles` (content, display, position/inset, width/height,
background color/image/size/position/repeat, color, font family/
size/weight/style, line-height, letter-spacing, text-transform,
per-side border width/style/color, per-corner radius, transform,
opacity, z-index, overflow, clip-path, mask-image, pointer-events),
labelled Measured, plus the legacy `content` / `background_color` /
`background_image` / `color` keys existing consumers read, a parsed
`gradient` where present, and `asset_refs`. Authored pseudo rules
stay in `hifi.pseudo` (Source, Group G); when that pass fills them,
the computed record gains `authored_evidence: "Source"` and
`authored_rules_count`, and the component evidence gains
`pseudo_authored`.

Classification (K2) is Inferred with basis: `decorative`,
`icon-font-glyph` (icon font family or private-use-area glyph),
`content-bearing` (readable text or url/counter/attr content), or
`pattern-layer` (repeating gradient, or repeating background with
empty content).

Asset references (K3): background-image URLs inside pseudo-elements
become entries in `assets` with `id` (`asset-N`), `context`
(`pseudo-before-background` / `pseudo-after-background`), `usage`,
`component_id` and `pseudo`, referenced from both
`component.asset_refs` and the pseudo record's `asset_refs`. The
same id/reference mechanism now covers image, srcset, picture,
video, poster and background assets. Nothing is downloaded in this
phase; references are ready for Phase 5. Secret-looking URLs are
redacted and counted (`asset_redacted_count`), never stored.

Absence honesty (K4): `component.pseudo_status` is `present`,
`checked-absent` (read successfully, no box generated: a Measured
absence, no empty `pseudo` object), `partial` (one side read, one
failed) or `not-inspected` (read failed). Only the last two are
Not Detected, with the aggregate `pseudo-element-styles` record
counting failures.

### Design tokens (L1-L4)

Every token carries a full `count` and capped sample `occurrences`
(`{component_id, section_id}`, at most 3); values are Measured
copies, grouping and roles Inferred.

- `spacing`: recurring padding/margin/gap values (count >= 3)
  sorted by value, with per-usage counts. `spacing_exceptions`:
  one-off and rare values with their real counts. No tidy scale is
  invented when the source is irregular (v4 section 10).
- `widths`: max-width, section-width and content-width tokens.
  `section_paddings`: per-section padding side arrays with
  vertical/horizontal values.
- `buttons`: grouped by padding, per-corner radius, colours and
  typography, with sample dimensions and a `states` slot (null +
  Not Detected until a state pass fills it). `icons`: icon size
  tokens; `icon_family` names the family with its class-name
  evidence (Font Awesome / Material Icons / Glyphicons) or is
  explicitly Not Detected with a reason.
- `colors` keeps frequency/usage ranking and gains occurrences.
  `color_roles` always lists primary, secondary, accent, background,
  surface, text, muted, border and state, each Inferred from usage
  with basis and occurrences, or explicit Not Detected (state
  colours are not captured in the base capture). Accent reuses the
  secondary interactive colour evidence where only two interactive
  colours exist, and says so in its basis.
- `typography` gains letter-spacing and occurrences; `type_scale`
  lists heading (per level) and body family/weight/size/line-height/
  letter-spacing combinations actually used, with occurrences.
- `radius` tokens carry per-corner arrays and an `asymmetric` flag;
  `shadows` gain occurrences.

### Fonts (L5)

The `fonts` container is filled: `status` (`captured`, or `partial`
when stylesheets refused access), `families` actually used
(Measured: weights, styles, count, sample occurrences, fallback
stacks), `declared` @font-face rules (Source: family, weight, style,
source URLs, embedded flag; secret-looking source URLs redacted and
counted), font `stylesheet_links` (Source, with parsed Google Fonts
families), `document_fonts` where accessible, and
`inaccessible_stylesheets` count. Each family carries a `source`
classification with basis: `google` (Google Fonts link or
fonts.gstatic.com source), `self-hosted` (same-origin or embedded
@font-face source), `external` (cross-origin @font-face source),
`system` (known system/generic family with no declaration), or
`unknown` (Not Detected, never guessed). Inaccessible stylesheets
and unknown families also appear as aggregate Not Detected records
and limitations. No font files are downloaded (Phase 5).

### Background and decorative analysis (L6)

`section.background_analysis` per section: `type` (solid / gradient
/ image / video / svg-pattern / mixed / none), colour, every layer
in order with size/position/repeat/attachment/blend mode and parsed
`gradient` (type including repeating variants, prelude angle/
direction/shape, stops with verbatim colour and position or null),
`overlay` (colour + opacity + basis) detected from a translucent
gradient above an image layer, a covering pseudo-element, or a
covering positioned child, else `overlay_status: "none-detected"`
from the captured evidence, `blend_modes`, `clip_path`,
`mask_image`, top/bottom `separators`, root `pseudo_layers`,
`decorative_media` (positioned or section-covering video/SVG/image
descendants), and `pattern_classification` (downloadable-asset /
inline-svg / css-generated / pseudo-generated / not-detected).
Layer values are Measured; type, overlay and pattern class are
Inferred with basis.

### Size impact (measured 2026-12-10, LV, compact JSON)

The 38-component fabricated page is 209,741 bytes after Groups
J/K/L (171,700 after G/H/I, +38,041, +22%). The identical synthetic
cap page used for the before/after comparison (4,999 components,
one section of repeated text divs) is 21,878,814 bytes versus
19,710,435 before (+2,168,379, +11%, about 434 bytes per component
for the detail record, pseudo_status and the state/responsive/
pseudo evidence entries; section records, tokens and fonts are
negligible at the cap). This widens the already-known
`chrome.storage.local` quota problem (~10 MB); storage failure is
already reported honestly and the Blueprint stays in memory for
download. The compact array forms in `detail`, null slots with
single-word Not Detected labels, and capped token occurrences are
the discipline applied here; the remaining levers are the same as
recorded for G/H/I (documented schema defaults for uniform values,
dropping duplicated boxes, or IndexedDB storage), not silently
dropping records or labels.

## Groups M/N/O additions (2026-12-10)

Header/footer detection and structure (M), shadow DOM, iframes,
embeds and overlays (N), and interaction/motion inventory (O). All
additive under schema_version "1.0" (D1); the baseline snapshot was
regenerated deliberately for this shape.

### Detection and structure (M1-M5)

`landmark_detection` records, per kind, the ranked candidates and
the chosen one with confidence. The candidate pool is every section
root plus descendants up to two levels below a root, so wrapped and
sticky headers that are not the first root are found. Scoring:
landmark tag/role, class/id keywords, nav presence (header) or
link-group/copyright/social signals (footer), position (page top /
document bottom), first/last root, and sticky/fixed behaviour,
with a mid-page penalty. Position alone never makes a candidate
(an identity signal is required), and a content landmark
(section/article/main/aside) never becomes header/footer from
descendant signals alone. A candidate is chosen only at score >= 3;
below that the candidates are listed at Low confidence and nothing
is guessed. In a full capture the ranked detection decides the
header/footer slots (a chosen element inside a wrapper root claims
that root only when it covers most of it); Scan Header/Footer
capture the exact chosen element. User-pick override is Source
evidence and records `detection_agrees` plus a `disagreement` note
naming the detection choice when they differ (M5).

`header.structure` / `footer.structure` are Inferred identification
over Source/Measured component evidence. Header: `logo` (image,
SVG or text; intrinsic and rendered dimensions, alt/accessible
name, wrapping link, relative position; text logos carry text plus
typography, never a missing-image placeholder; absent logo is null
with Not Detected evidence), `navigation` (per-nav menu items with
exact nesting levels, dropdown and mega-menu flags, dropdown state
`captured-visible` / `hidden-not-detected` / `not-detected`,
accessible name; hidden dropdown contents are never harvested or
forced open), `mobile_toggle` (presence, aria-expanded/controls,
current state) and header `ctas`. Footer: `columns` (grid/flex
container children holding headings or links, with basis),
`link_groups` with headings and capped link lists, `copyright`,
`social` presence by network, and `newsletter` form structure
under the usual privacy rules (structure only, values never read).
Absent footer elements are null/false, never placeholder-invented.

### Shadow DOM, iframes, embeds, overlays (N1-N5)

Open shadow roots are walked with the same caps, privacy rules and
component recording as light DOM. The host carries
`shadow: {mode: "open", host: true, child_count,
captured_child_count}` and shadow children link under it after
light-DOM children (slot order is not reconstructed); selector
evidence crosses the boundary as `host >> shadow >> child`.
High-fidelity tagging reproduces the same ids and flags shadow
entries; the hifi pass skips them (CDP `DOM.querySelector` from the
document root cannot reach inside a shadow root) and counts them
in `hifi_capture.coverage.excluded_shadow`, so authored rules for
shadow components stay honestly Not Detected. A closed root is
indistinguishable from no shadow root from outside: custom
elements without a readable open root carry
`shadow: {mode: "unknown-possible-closed", interior:
"Not Detected"}` with the ambiguity stated, plus an aggregate
Not Detected record (`possible-closed-shadow-root` when the host
has no light-DOM content, `custom-element-shadow-unknown`
otherwise). Never silently empty.

Iframes are record-only for same-origin and cross-origin alike
(owner decision D7): `media.origin_class` (`same-origin` /
`cross-origin` / `srcdoc` / `unavailable`) is derived from the src
URL against the page URL, `contentDocument` is never read, no
origin bypass is attempted, the srcdoc value is never recorded
(presence only), and the interior is Not Detected with the
aggregate record split by origin class. Canvas/WebGL is presence
plus intrinsic/rendered size, `reconstructable: false`;
`getContext()` is never called (it would claim a context on the
source page), so context type is Not Detected unless class/id
keywords suggest WebGL, which stays Inferred
(`possible-webgl`). Inline SVG records viewBox, intrinsic size
from the viewBox, rendered size and an Inferred role
(icon/logo/decoration/image with basis); markup is recorded only
when at most 2,000 chars and free of script, foreignObject, event
handlers, `javascript:` and suspicious URLs, otherwise it becomes
an `svg-inline` asset reference for Phase 5. Video adds playback
attribute presence (controls/autoplay/loop/muted/playsinline) to
the E3 src/poster/dimensions record; playback is never touched.

`overlays` is a separate inventory (cookie banner, chat widget,
modal, drawer, toast, overlay) with kind, component/section
reference, bbox, position, z-index, current visible/hidden state
and identity basis, including hidden modal/drawer entries from the
hidden inventory. Overlays are evidence for reconstruction and
screenshot normalization (P5); they are never hidden, removed or
interacted with on the source page, and visible overlay components
remain in the captured tree where they were found (the owning
section lists their overlay ids).

### Interaction and motion inventory (O1-O5)

`interactions` is filled: `items` (capped at 120, full
`counts_by_kind`, truncation flagged) for dropdowns, mega menus,
accordions (details open/closed and aria-expanded buttons), tabs
(one item per tablist with selected tab), carousels (slide count,
active slide index/identity at capture time, controls, track
transition), modals/drawers, mobile navigation, sticky/fixed
elements with offsets, scroll-triggered presence (data-aos /
data-reveal / wow-style attributes and classes) and CSS animation
evidence. Every item carries trigger, target where determinable,
trigger type, current state, duration/transition where measurable,
`tested: false` and a Not Detected open-state record: capture
never clicks, opens or advances anything, and open-state capture
is Phase 2. `state_capture` records hover/focus/active as
untested Not Detected in the base capture; the high-fidelity pass
forces all three via CDP where safe (focus only on focusable
tags, active without any click), records tested/no-difference per
component in `component.hifi.states` and `detail.state`, releases
every forced state per node and in the pass finally block, and
fills the aggregate tested counts. Keyframe names come from
computed `animation-name` (Measured) and, after the hifi pass,
from matched authored rules (Source, `authored_keyframes`);
authored animation/transition declarations are now kept by the
hifi design-property filter. Library presence (GSAP, ScrollTrigger,
AOS, WOW.js, Lottie, Swiper, Splide, Three.js) is presence
evidence only, from script src paths (query strings stripped,
inline script content never read) or window globals, with no
claim that JS choreography equals a native entrance animation.
Section `interactions_animations` slots reference the inventory
items in that section, or stay null Not Detected when none exist.

### Size impact (measured 2026-12-10, LV, compact JSON)

The 38-component fabricated page is 215,749 bytes after Groups
M/N/O (209,741 after J/K/L, +6,008, +2.9%): detection candidates,
header/footer structure, overlays and interactions are page-level
records, not per-component. A synthetic 5,000-component cap page
measures 21,995,258 bytes (21,878,814 recorded at 4,999 components
after J/K/L, about +0.5%); per-component additions land only where
relevant (shadow host record, canvas/SVG/iframe media, aria state
attributes when present). The `chrome.storage.local` quota problem
(~10 MB) is unchanged in kind; storage failure is already reported
honestly and the Blueprint stays in memory for download.

## Groups P/Q additions (2026-12-10)

Screenshot engine (P) and privacy filtering hardening (Q). All
additive under schema_version "1.0" (D1); the baseline snapshot was
regenerated deliberately for this shape (capture_environment gains
`screenshots_pass`, `capture_record` gains the `privacy` record,
form fields gain visual-state keys, and the base-capture
screenshots wording now says the pass had not run yet).

### Screenshot record and methods (P1-P4)

`screenshots` is filled by the screenshot pass that runs after the
base capture (popup Capture Page / Scan Header / Scan Footer, and
the service worker for picker/pill captures). Before the pass it
stays the explicit not-captured container. Each entry carries: id
(`shot-N`), type (viewport / full-page / section / header /
footer), status (`captured` / `captured-not-stored` /
`not-detected`), evidence, method (`captureVisibleTab`,
`captureVisibleTab-stitch`, `CDP`, or null), viewport with device
pixel ratio, section/component reference, page-coordinate bbox,
crop record (scroll position(s), scale, per-tile records when
stitched), image dimensions/format/bytes/scale factor, IndexedDB
storage reference or null, `normalization_ref`, seams,
sticky interference, captured_at and reason. Sections link to
their entry via `section.screenshot_ref`; the section evidence is
Measured only when bytes were stored, otherwise Not Detected with
the entry's reason. The container records status, method policy,
normalization, storage budget/degradation and counts.

Methods: viewport via `captureVisibleTab` at capture time (the
popup shoots before auto-scroll, after normalization; the worker
path shoots after the base capture restored scroll). Header,
section and footer crops use CDP `Page.captureScreenshot` with a
clip when high-fidelity is enabled (D3 opt-in), falling back to
scroll-and-crop with the fallback reason recorded when CDP fails.
Scroll-and-crop tiles tall/wide sections and stitches them; seam
positions are marked per shot and sticky/fixed interference is
named, with later tiles cropped below the pinned bar so its
repeated image does not cover section content. Full-page uses CDP
beyond-viewport capture only when high-fidelity is enabled (D2);
the standard fallback is viewport/header/section/footer shots
plus a Not Detected full-page entry, because a stitched whole-page
image would present seams, sticky repetition and lazy-load drift
as seamless (v4 section 6.2). CDP clips scale down to stay within
a 16,000 px capture dimension, with the scale recorded; a
full-page shot needing scale below 0.25 is Not Detected with the
reason. Section shots are capped at 60; sections beyond the cap
get explicit Not Detected entries. Every failed shot is a Not
Detected entry with a reason and the rest of the capture completes
(P7); the aggregate `screenshots` Not Detected record is replaced
by a `screenshot-failures` record when any shot failed or was not
stored, limitations name the gaps, and the confidence summary is
recomputed after section evidence changes.

### Normalization record (P5, v4 section 6.3)

One shared record (`norm-1`) referenced by every entry: fonts and
images waited within a 3,000 ms budget, with loaded/failed/
timed-out counts and capped sanitized example URLs; animation
state recorded, not frozen (running/paused/total where
`document.getAnimations` exists, Not Detected with reason where it
does not), so the shot shows the page as the user left it;
carousel active slides from the Group O inventory; visible
overlays named from the Group N inventory and left in place.
Nothing on the source page is hidden except PixelForge's own UI
(pill/picker/progress), hidden only during shots, restored
afterwards, and recorded as a mask with what and why. Scroll
position is restored after the pass.

### Storage design and quota behaviour (P6, D2/D8)

Screenshot image bytes live in IndexedDB (database `pixelforge`,
store `screenshots`, key `shot:<capture_id>:<shot-id>`); the
Blueprint JSON carries metadata and the storage reference only, so
a downloaded Blueprint does not contain the images. The Blueprint
itself also lives in IndexedDB (store `blueprints`, key `last`):
at the 5,000-element cap it measures about 22 MB compact JSON
(Groups M/N/O size note above), which exceeds the
`chrome.storage.local` quota of about 10 MB, so chrome.storage
cannot be the primary store. It now holds settings, the
high-fidelity toggle, the manual compare marks and a small
`pf_last_capture_meta` record that bells an open popup when a
picker capture lands. If IndexedDB is unavailable, a Blueprint up
to 8.5 MB falls back to chrome.storage.local; a larger one is
reported as not stored (kept in memory for download), never
silently dropped. Compaction was assessed and not chosen: the
size is real evidence (108-property styles, geometry, labels),
and IndexedDB removes the quota wall without dropping records;
the honest levers recorded for earlier groups (schema defaults
for uniform values, dropping duplicated boxes) remain available
if IndexedDB quotas bite in practice, recorded here as a named
follow-up rather than silent loss.

Screenshot storage runs under a 64 MB soft budget in priority
order (viewport, header, sections, footer, full-page). Quota
pressure first downscales shots (1,600/1,280/960/640 px wide,
JPEG, `downscaled: true` on the entry), then keeps metadata only
(`captured-not-stored` with reason); the container storage record
and limitations state the degradation. Metadata is always kept.
Retention (D8): only the last capture is kept, saving a new
capture prunes the previous screenshots, and the clear-capture
control (popup and pill) deletes the Blueprint, all screenshot
bytes, compare marks and meta/error records while keeping user
settings. No manifest permission changed: IndexedDB needs none
and `captureVisibleTab` runs under the existing activeTab/host
permissions.

### Privacy hardening (Q1-Q5, D5)

The per-field-group audit over Groups B-P against v4 section 27
is `docs/privacy-audit.md`. Headlines: token-bearing URL
query/fragment parameters and URL userinfo are stripped from
every recorded URL (`extension/privacy.js`, identical copy in
capture.js, table-tested), ordinary parameters kept, counts and
stripped parameter names (never values) in
`capture_record.privacy`, plus an assembly-time sweep over every
string. Visible email/phone text is kept as design content with
no redaction. Form values, hidden fields, password contents,
checked/selected state and autocomplete contents are never read;
field visual state (disabled/readonly/focused) and the
autocomplete attribute hint are recorded. Component text excludes
form controls and contenteditable elements. Capture paths contain
no network calls (grep-tested); the deferred WordPress send is
untouched.

### Size impact (measured 2026-12-10, LV, compact JSON)

The 38-component fabricated page base capture is 216,785 bytes
(215,749 after Groups M/N/O; the privacy record, visual-state
keys and screenshots_pass flag add about 1.0 KB). After
the screenshot pass the container adds roughly 0.7 KB per entry of
metadata (7 entries on the fabricated page, about 5 KB with
normalization and storage records); image bytes add nothing to
the Blueprint because they live in IndexedDB. At the element cap
the 60-section shot cap bounds screenshot metadata to about
45 KB, negligible against the roughly 22 MB Blueprint, which is
why IndexedDB storage for the Blueprint itself (above) is the
load-bearing part of this design.

## Groups R/S additions (2026-12-10)

### Capture and measurement QA (`capture_qa`, R1-R4)

`blueprint.capture_qa` holds 21 self-checks computed from the
Blueprint itself by pure functions (`extension/capture-qa.js`;
`content/capture.js` carries a byte-identical copy, asserted by
test, because page context has no shared module). Capture checks
(v4 24.1): requested-area-captured, viewport-recorded,
fonts-load-status, images-load-status, lazy-sections-reached,
screenshot-seams-missing, overlays-recorded,
privacy-exclusions-confirmed. Measurement checks (v4 24.2):
geometry-bbox-consistency, spacing-distinction, per-corner-radii,
unknowns-not-detected. Responsive checks (Phase 2 Group N, v4
24.3): responsive-differences-recorded,
responsive-threshold-classes, responsive-no-exact-from-bounded,
responsive-identity-mismatches, responsive-width-screenshots,
responsive-ladder-conditions, responsive-partial-honesty,
responsive-open-states, responsive-privacy; the schema
`captureQaCheck.group` enum includes `responsive`. Each check is exactly `pass`, `fail` or
`not-applicable` with a plain-English detail; not-applicable is
used only where the checked thing does not exist yet (images and
screenshots before the screenshot pass), never as a soft pass. The
documented standard-path full-page Not Detected entry
(high-fidelity off, D2) is not a screenshot QA failure; recorded
stitch seams satisfy the listing requirement, while missing,
not-stored or sticky-obscured shots fail.

Checks run at the end of `assembleBlueprint` and refresh after the
screenshot, responsive and high-fidelity merges and again before
every store (popup and service worker), so `capture_qa` always
describes the Blueprint as stored. Every failure is mirrored into
`limitations` (prefix `Capture QA:`) and
`confidence_summary.not_detected` (kind `capture-qa`), replacing
earlier QA mirrors on refresh so stale failures never stack. The
prompt generator prints the QA counts in its limitations part.
Responsive-difference checks landed in Phase 2 Group N; a not-run
responsive pass is honestly not-applicable, never a soft pass.
Regression assertions for every check tripping live in
`tests/capture/groups-r-s-t.test.js` and
`tests/capture/phase2-groups-m-n-o-p.test.js`.

### Integration wiring (S1-S5)

Popup flow order is controls summary, capture, screenshots,
responsive pass, high-fidelity pass, each step reporting progress,
cancellable, and degrading with a limitation instead of failing the
capture. Pill parity: the bar mirrors the popup capture modes
(section, full page, header, footer, pick header/footer,
Responsive Scan, open state, export, clear) and now requests the pre-scroll
viewport shot from the service worker (`PF_PRE_CAPTURE_SHOT`)
before full/header/footer captures, matching the popup. The one
remaining screenshot difference is documented in the extension
README: picker captures in either UI have no pre-scroll viewport
shot, because the element is chosen by clicking after the popup
closes; their viewport shot follows scroll restore. Pill Cancel
also cancels service-worker screenshot and Responsive Scan passes
(`PF_CANCEL_SCREENSHOTS`, `PF_CANCEL_RESPONSIVE_SCAN`; the legacy
`PF_CANCEL_BREAKPOINTS` alias is retained).

Service-worker storage and messages are catalogued in the
service-worker header comment: schema validation before store
(B6, now including `capture_qa` type and responsive inner-shape validation, Phase 2 O4), storage keys, D8 retention
(kept until overwritten or cleared, settings kept), and deliberate
badge behaviour ("1" only for picker/pill captures stored while
the popup was closed; cleared on popup load or clear). Manifest
permissions and version 0.0.02 are untouched (S5, test-asserted).

### Size impact (measured 2026-12-10, LV, compact JSON)

The 38-component fabricated page base capture is 219,160 bytes
(216,785 after Groups P/Q; `capture_qa` itself is 2,361 bytes of
check records, independent of component count because details are
aggregate counts, not per-component lists).

## Phase 2 Groups A-D: responsive data model (B1-B4, C1-C4, D1-D6)

Additive under schema_version "1.0" (Phase 1 decision D1 still
applies). `responsive_capture` is present in every base capture as
an explicit `not-run` record, so the four pass states are
distinguishable without guessing from a missing key: `not-run`,
`failed` (debugger unavailable), `cancelled`/`partial` (completed
widths listed), and `complete` (only a finished pass). A later
successful pass prunes the stale Not Detected record and
limitation (Phase 1 C6 pattern); a failed re-run preserves earlier
measured data and records `last_attempt` instead of erasing it.
Old-shape Blueprints whose `responsive_capture` has exactly the
legacy keys (`widths`, `modes`, `by_width`, `identity_mismatches`)
still validate; any new-shape record must carry the full contract.

Four things stay separate in every shape (v4 section 7): a test
width (sample chosen for testing), an authored media-query
breakpoint (source CSS), an Elementor device breakpoint (target
site), and an observed layout change between sampled widths.
Ladder widths are stored as `test_widths` with
`width_kind: "test-widths"` and a note saying they are not
breakpoints. Nothing in the model calls a ladder width a
breakpoint.

Shapes (each names its evidence label, confidence level, and the
viewport width/state the value belongs to; v4 sections 7, 17, 18,
23):

- **Test ladder record** (`responsive_capture.ladder`, C1-C3):
  name, preset, source (`default-standard`, `preset`,
  `saved-setting`, `per-run-override`, `legacy-merge-input`),
  `widths`/`test_widths` actually used, raw request, dropped and
  redundant widths, validation notes, cap and limits, and the
  emulation profile. Owner decision D1: Standard 10 widths
  (1440, 1366, 1200, 1024, 880, 768, 600, 480, 375, 360) is the
  default; Wide adds 1920, 1600, 1280; Compact is
  1440/1024/768/480/375; custom widths (including 2400, 430, 390,
  320) are editable. Validation drops non-numeric, out-of-range
  (200-2560), duplicate and redundant (under 12px from a kept
  sample, unless explicitly kept) widths with a recorded note
  each, and caps the ladder at 17 widths, recorded, keeping the
  narrowest sample. The chosen ladder persists in extension
  storage (`pf_responsive_ladder`); a per-run override never
  changes the saved setting; the capture records the ladder
  actually used.
- **Per-width measurement record** (`per_width[]`, D1/D2): requested
  test width, actual inner width/height the page reported,
  profile height, device scale factor, mobile/touch flags,
  scrollbar presence/width where detectable, viewport, scroll
  state measured (top-of-page), settle record, root count,
  identity mismatches, screenshot references, status
  (`measured`/`failed`/`not-tested`), evidence and confidence.
  Owner decision D7 fixed profile: height 900, height 800 at
  widths up to 767, device scale factor 1, mobile/touch up to
  767. A requested-vs-actual mismatch is recorded and values are
  labelled with the actual width.
- **Authored breakpoint record** (`authored_breakpoints[]`, shape
  designed now, filled by Group G): query text, feature, direction,
  value in px, rule count, example selectors, confirmation status,
  evidence `Source`, confidence, viewport/state. Never derived
  from test widths.
- **Observed change record** (`observed_changes[]`, Group I):
  property, from/to values, last width before and first width
  after the change, direction, section/component reference,
  evidence, confidence, state, screenshot references. The bounded
  range is the claim.
- **Threshold record** (`thresholds[]`, Group H): status
  `confirmed` (exact value allowed, Source/Measured evidence),
  `bounded` (range required, `exact_value` must be null),
  `inferred` (range plus named derivation required,
  `exact_value` null, evidence Inferred), or `not-detected`
  (reason required, `exact_value` null). The schema rejects an
  exact value claimed from bounded or inferred evidence.
- **Elementor mapping record** (`elementor_mappings[]`, Group K):
  behaviour, device mode, assignment basis (tested width /
  authored threshold / bounded range), recommendation, evidence,
  confidence, `baseline_status: "unverified-for-target"` (the pack
  breakpoint model is baseline evidence from its source
  environment, never the target's verified configuration; Phase 3
  detects the target).
- **Responsive screenshot references** (`screenshot_refs[]` and
  per-width `screenshot_refs`, Group L): screenshot id or explicit
  absence, test width, state, status, evidence, confidence.

Groups E-H (below) now fill the authored, observed-change and
threshold lists. Until Groups I-L run, elementor mappings and
width screenshot references stay empty and `analysis_status`
records each as Not Detected with the reason, so an empty list
means "not analysed yet", never "nothing exists".

Base viewport relationship (C4): `base_viewport` records the base
capture width/height, whether that width was itself tested, and
the desktop reference for diffs. A base viewport above the tablet
range (>1024px) is the reference, as before. From a narrow base
capture, diffs are referenced to measured values at the widest
tested width and labelled with that width; narrow base values are
never assumed to be desktop values, and a root with no
identity-matching measurement at the reference width gets no diffs
and a Not Detected `responsive_reference` record. Device modes
actually measured versus skipped (with reasons) are listed in
`modes_measured`/`modes_skipped`; root presence per width
(appearing/disappearing roots) is in `root_presence`, and identity
mismatches are counted per width and in total, never merged onto
the wrong section.

Evidence/confidence counting (B3): overall and per-section counts
are recomputed from section/component evidence after every merge.
Responsive records (per-width, authored, change, threshold,
mapping, screenshot-reference and analysis-status records) are
counted separately under `confidence_summary.responsive`; raw
`by_width` entries are excluded there because per-width records
already represent them, so nothing is double-counted. Every count
is recomputable from the Blueprint.

Emulation hardening (Group D): after each emulation change the
pass waits for layout settle within a cap (fonts ready where
available, then two consecutive document-height/root-box
signatures agreeing); timeout or probe failure is recorded per
width and measurement still proceeds, labelled accordingly. Scroll
position is snapshotted before the pass, each width is measured
from top-of-page (sticky elements measured in that stated state),
and scroll is restored afterwards. A failure at one width is
recorded for that width and the pass continues, unless the
debugger/target is gone, when remaining widths are recorded
not-tested and the pass stops. Cancel keeps completed widths and
marks the pass cancelled. Emulation clear, touch disable, page
scale reset, scroll restore and debugger detach run in all paths
and are recorded under `cleanup`. When the debugger cannot attach
at all, the base capture stands, responsive records are Not
Detected with a plain-language reason, and no responsive value is
synthesized from the base viewport (D6).

## Phase 2 Groups E-H: identity, measurement, authored extraction, bounds

Owner decisions (2026-12-10): D5 roots plus key components capped
at 300 with truncation recorded; D2 refinement probes either side
of authored thresholds, strict cap 12, authored thresholds first;
D3 user-opened only, no synthetic clicks ever. All E-H evidence is
LV (fabricated pages, fake debugger, scripted per-width data);
nothing is CV.

- **Key components** (`responsive_capture.key_components`, E1-E3):
  selection by captured role/structure with documented reasons and
  priorities (roots, nav/logo/toggle, header CTA, headings, hero
  image/text, grid/flex containers, first-row cards, form and
  fields, footer columns, buttons, shallow containers, plus
  hidden-inventory nav/toggle candidates). Candidate, selected and
  truncated counts are recorded against the cap of 300. Each
  descriptor carries identity anchors: selector evidence,
  structural path, tag/type/role, class names and a privacy-safe
  fingerprint (tag, own-text length class, child count, class
  names, descendant structure signature; no text content or form
  value is hashed or stored). Matching requires anchor agreement;
  disagreement or ambiguity is counted as an identity mismatch and
  skipped, never merged onto the wrong element. Presence per
  component records visible widths, hidden widths with mechanism
  (display-none self/ancestor, visibility-hidden, zero-size),
  absent widths (removed from DOM) and mismatch widths;
  `visibility_changes` records each transition with its bounded
  range and mechanism. Stored per-width component entries exclude
  roots (roots stay in `by_width`) and carry test/actual width,
  evidence, confidence and derived container layout.
- **Root identity** (E4): `per_width[].root_set` records root
  count, indices and selectors per width. Each section record
  gains `responsive_identity` (held, absent, mismatch and hidden
  widths, diff boundary and resumed widths). Device-mode diffs
  stop at an identity boundary; a root that reappears narrower
  becomes a fresh baseline, and no diff crosses the boundary.
- **Expanded measurement** (F1-F5): the flat measure grows from 17
  to 57 fields keeping every old name, adding x/y, row/column
  gaps, flex wrap/grow/shrink/basis, letter spacing, visibility
  and hide mechanism, opacity, position/offsets/z-index/order,
  alignment/justification, grid templates, min/max sizes,
  overflow, box sizing, per-corner radii, background
  size/position and object fit/position. Direct-child positions
  stay Measured (cap 24 per entry, truncation counted);
  `container_layout` (column/row counts, child width pattern,
  stacking versus DOM order, median gaps) is Inferred with the
  measured basis named. Text metrics record font size, line
  height, letter spacing, alignment, inferred line count, text
  length class and truncation/ellipsis detection without reading
  text content beyond length class. Media measure records
  rendered/intrinsic size, aspect ratio, object fit/position,
  sanitized `currentSrc` (Phase 1 URL privacy policy) and the
  responsive candidate descriptor, as layout evidence only.
  `per_width[].page_geometry` records inner/document size,
  horizontal overflow presence and amount (never blamed on a
  guessed element), content max width, gutters, header height,
  sticky/fixed inventory and scroll state.
- **Caps and size** (F6): `measurement_caps` records the caps
  (300 key components, 64 properties per entry, 24 child
  positions, 3600 stored component entries, 5 example selectors
  and 10 component references per authored breakpoint), every
  truncation count, and `responsive_capture_bytes` measured from
  the serialized record. A fabricated full ladder run (10 widths
  plus 2 probes, 32 selected components, 2026-12-10) grew the
  Blueprint from 228,972 to 337,200 bytes (growth 108,228 bytes;
  `responsive_capture` 99,709 bytes). The figure is repeated in
  the Phase 2 close-out.
- **Authored media extraction** (`authored_media` plus
  `authored_breakpoints[]`, G1-G5): accessible stylesheets are
  walked within caps (200 sheets, 20,000 rules scanned, 500 media
  records); each media rule records query text, inner rule count,
  redacted example selectors, origin class and nested context.
  Cross-origin sheets that refuse access are counted and recorded
  Not Detected with a sanitized href; stylesheet URLs are never
  fetched and declaration values are never read. Attribute
  selector values and `url(...)` values are redacted, and a
  token-bearing query is replaced wholesale. The parser handles
  min/max/exact width, range syntax in both directions, and/or/
  not, comma alternatives and media types; em/rem convert with
  the recorded root font size basis (an assumed 16px basis is
  labelled Low confidence), unconvertible units record no value,
  and non-width features, container queries and supports rules
  are recorded as conditions, never viewport thresholds.
  Thresholds dedupe by direction/value/exclusive/exact (screen
  and all collapse, print stays separate and labelled
  print-only), with rule/occurrence counts, origin classes,
  sources, component references and a recorded ranking basis.
  High-fidelity `media_queries` evidence merges through the same
  parser; when hifi did not run the scope is labelled
  stylesheet-only. Authored extraction needs no debugger, so on
  attach failure the authored Source records stand while widths
  stay Not Detected.
- **Observed changes and thresholds** (H1-H5, reusable for
  Group I): adjacent tested widths are compared with documented
  tolerance (1px, 0.5px font, 0.02 aspect ratio); continuous
  width/height scaling is excluded and repeated same-property
  changes are marked fluid candidates, excluded from ranges.
  Each `observed_changes[]` record carries kind, property,
  from/to, last width before, first width after, narrowing
  direction, `threshold_status: "bounded"`, references, evidence
  (Measured, or Inferred for derived values), confidence, basis
  and state, and never an exact-value field. An authored
  threshold is confirmed only when an observed change bound
  straddles its applies/not-applies sides: the exact value stays
  Source, the behaviour Measured, confidence High only for a
  unique or probe-tightened bound. Unobserved authored thresholds
  stay `authored-unverified`, never deleted. Unmatched ranges are
  bounded Measured thresholds with `exact_value: null`; inferred
  thresholds appear only when extraction is incomplete and at
  least two changes cluster at one bound, always Inferred with
  derivation and range. `breakpoint_summary` carries all four
  classes plus Not Detected scope and counts, empty classes
  explicit.
- **Refinement probes** (`refinement`, `probe_*_widths`, H3):
  widths immediately either side of authored thresholds
  (inclusive/exclusive/exact aware), authored first by rank,
  strict cap 12 enforced in code and schema, already-tested and
  out-of-range widths recorded, cap skips recorded. Probes are
  measured inside the same debugger attach as the ladder with the
  same conditions record (`width_kind:
  "refinement-probe-test-width"`, viewport entries named
  `probe-width-W`), so emulation restore and detach cover them.
  Optional bisection of wide structural ranges is opt-in only.
  Declining probes leaves bounded/confirmed reporting fully
  functional. Probe failure is recorded and the ladder result
  stands.

## Phase 2 Groups I-L: classification, open states, mapping, width shots

Additive under schema_version "1.0"; A-H and old shapes still
validate. Owner decisions: D3 the user opens states by hand and
the extension never clicks or dispatches synthetic events; D4
width screenshots at key widths only (1440, 1024, 768, 375
intersected with tested widths), viewport plus header, section
shots stay at the base width; D6 a confirmed non-aligned
threshold records a scoped CSS media query recommendation with
`css_generated: false`, Phase 4 generates any CSS.

- **Classified observed changes** (`observed_changes[]`, Group I):
  each record adds `category` (header-nav, footer-layout,
  visibility-overflow, button-form, image, alignment, typography,
  spacing, grid-flex, position-sticky), `classification` (step,
  fluid, visibility-transition, overflow-onset, truncation-onset,
  wrap-onset, nav-mode-transition), `summary`, section/component
  type and selection reasons. Fluid runs of three or more
  consecutive intervals collapse into one fluid record with
  `observed_range` and per-interval values; fluid never clusters
  into a threshold. `base_comparisons[]` compares the base capture
  value with each tested width for changing properties only.
  `classification_summary` counts by category/classification with
  the documented tolerance. Sections carry `responsive_changes`
  change references; components carry `responsive_change_refs`.
- **Nav modes** (`nav_modes[]`, J1): per tested width, mode
  (full-nav, toggle, nav-hidden-no-toggle, ambiguous,
  not-detected), mega-menu presence with its evidence, and the
  nav/toggle visibility evidence behind the call. Ambiguous is
  Low confidence, never a guess. Transitions are bounded
  `nav_mode` change records.
- **User-opened states** (`open_states`, J2-J6): captures the user
  opened by hand (`user_opened: true`, `extension_clicked: false`,
  `synthetic_events_dispatched: false`), each with state name,
  actual width/viewport/scroll, changed-mid-capture detection by
  before/after signature, per-state kind (dropdown, mega-menu,
  mobile-nav, accordion, tabs, modal, drawer), geometry,
  structure (columns, groups, link/heading labels, images/icons,
  featured content), positioning relative to the header,
  overlay-versus-push inference with basis, submenu expansion as
  left by the user, close-control presence, and keyboard
  behaviour Not Detected unless focus was actually observed.
  Form values are never read. `not_captured[]` lists Phase 1
  inventoried interactions without a state capture.
- **Elementor mappings** (`elementor_mappings[]`,
  `elementor_baseline`, `widescreen`, Group K): every mapping
  carries `baseline_status: "unverified-for-target"` and the
  baseline assumption text; desktop base, tablet/mobile always
  on, optional devices unverified for the target. Assignment
  basis is tested-width, authored-threshold or bounded-range;
  straddling bounds are flagged with `device_mode: null` and a
  candidate mode, never silently assigned. Confirmed non-aligned
  thresholds recommend `scoped-css-media-query` with Source
  threshold evidence and no CSS text. Widescreen differences are
  min-width candidates in their own layer, never merged into
  desktop base values; untested widescreen is Not Detected.
  Per-width records carry `device_assignment` and `nav_mode`.
- **Width/state screenshots** (Group L): entry types
  `width-viewport`, `width-header` and `state`, ids
  `shot-w<width>-viewport|header` and `shot-state-<n>`, method
  `CDP-emulation` for width shots taken inside the emulation
  attach, per-width normalization records in
  `screenshots.normalizations[]` (`norm-w<width>`,
  `norm-state-<n>`) beside the unchanged base `normalization`.
  `screenshot_plan` lists exactly the D4 shots; planned shots
  that never ran are explicit Not Detected entries. The Phase 1
  IndexedDB budget is shared with priority base viewport, then
  key-width shots, then state shots, degrading to downscaled or
  metadata-only entries. `screenshot_refs[]` and per-change /
  per-threshold / per-section / per-width / per-state
  `screenshot_evidence` resolve to entries or state the explicit
  absence.

## Auto-menu (2026-12-10, D3 reversed for menu toggles only)

Owner order 2026-12-10 reverses Phase 2 decision D3 for menu
toggles only; the Device View preview is deferred by owner and
is not built. The historical D3 notes above describe the
Phase 2 state before this change.

- **Detection** (`open_states.auto_attempts[]`): one record per
  collapsed-nav test width (1024px and below) with status
  (captured, captured-close-unverified, not-detected, ambiguous,
  navigation-aborted, open-not-captured, cancelled, error),
  evidence label, confidence, the full detection record
  (candidate scores, identification signals, refused candidates
  with reasons), before/after-open/after-close state,
  `close_verified`, navigation record where a toggle click
  navigated (aborted and restored), and screenshot reference.
  Links, submit/form controls, consent, login, purchase and
  search patterns are refused even with strong toggle signals;
  no confident toggle means Not Detected, never a guess-click.
- **Captures** (`open_states.captures[]`): auto-menu captures
  carry `method: "auto-toggle"`, `user_opened: false`,
  `opened_by: "pixelforge-auto-toggle"`,
  `extension_clicked: true`, the detection record, and
  `close_verified`. Manual captures carry
  `method: "user-opened"` and `extension_clicked: false` and
  keep working unchanged. `open_states.extension_clicked` is
  true only when an auto-toggle capture exists; QA and the
  service-worker validator reject a click claim without
  confident detection evidence.
- **Screenshots**: auto-opened menu shots are `type: "state"`,
  `state: "auto-opened"`, id `shot-state-auto-<width>`, taken
  under emulation inside the same debugger attach.

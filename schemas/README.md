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

## Phase 3 Groups A-B: Knowledge Pack identity and versioning (B1-B6)

Design first (B1), reviewed against v4 sections 8.1 and 8.2 and
audit gap G13. Owner decision D1: the pack identity is derived from
the baseline versions, the dump date and a content fingerprint. It
is the Knowledge Pack's own identity, separate from the extension
version (which stays 0.0.02) and separate from the Blueprint
`schema_version` ("1.0", additive). The three version lines must
never be conflated again: before this phase the distiller stamped
the extension version onto the pack data, which is exactly the
confusion G13 names.

### Pack identity record (`PF_PACK.identity`, stamped by the distiller)

| Field | Source / evidence |
| --- | --- |
| `pack_version` | Derived (Inferred from the derivation rule below, inputs Source): `kp-e<elementor>-pro<elementor_pro>-<dump YYYYMMDD>-<fingerprint first 12 hex>`, for example `kp-e4.4.3-pro4.4.2-20261210-<12 hex>`. |
| `pack_schema_version` | PixelForge-declared shape version of the pack data the distiller consumes, starting at `"1.0"`. It changes only when field meaning/shape in `knowledge-pack/` changes in a way the distiller must know about; it is not read from `meta.json` (the pack carries no such field, audit G13). |
| `baseline_environment.wordpress` / `.php` / `.elementor` / `.elementor_pro` | Source: `knowledge-pack/meta.json` (`wordpress`, `php`, `elementor`, `elementor_pro`). Baseline facts from that environment only, unverified for any target (v4 8.1). |
| `baseline_environment.theme` / `.theme_version` / `.parent_theme` | Source: `meta.json` (`theme`, `theme_version`, `parent_theme`). |
| `baseline_environment.parent_theme_version` | Not Detected: `meta.json` records the parent theme name but no version. Stored as `null` and named in `identity.not_detected`; never guessed from the child theme version. |
| `baseline_environment.kit_id` | Source: `meta.json` `kit_id`. |
| `baseline_environment.atomic_experiment` | Source: `meta.json` `atomic_editor` (active flag plus the experiment map). Records that the Atomic experiment was active in the source environment while the pack inventory is the classic whitelist; it says nothing about a target site. |
| `dump.generated_at` / `dump.date` / `dump.route` | Source: `meta.json` `generated_at` and `dump_route`; `date` is the `YYYY-MM-DD` part of `generated_at` (derived, named as such). |
| `enrichment.date` / `enrichment.method` / `enrichment.files_changed` | Source: `meta.json` `enrichment`. Behaviour-note enrichment is part of pack provenance, not a new dump. |
| `counts` | Source + recomputed: `meta.json` `counts` (widgets, controls, group fields) plus whitelist/excluded-Atomic counts recomputed from `whitelist.json` by the distiller, so a stale meta count cannot silently pass. |
| `fingerprint` | `{algorithm: "sha256", value, file_count, scope, kind}`. Computed by the distiller over every file under `knowledge-pack/` (sorted relative path plus content hash per file, hashed again). An integrity record for drift detection, explicitly not a security claim: it proves the distilled runtime came from these pack bytes, nothing about who produced them. |
| `evidence` / `confidence` / `baseline_status` | `Source` / `High` for the identity facts themselves; `baseline_status: "unverified-for-target"` always, because baseline provenance proves nothing about a destination site. |
| `not_detected` | Field paths whose value is `null` because the pack does not record them (today: `baseline_environment.parent_theme_version`). |

What changes `pack_version`: a new dump (new baseline versions or
dump date), an enrichment that edits pack files, or any other pack
content change, because all three move the fingerprint. Profile
completion work in later Phase 3 groups changes the pack version
only if it edits `knowledge-pack/` bytes; runtime-only profile
fields distilled from the same pack do not. What does not change
it: extension releases, Blueprint schema additions, prompt wording,
mapper logic, or regenerating the runtime files from an untouched
pack (the fingerprint is deterministic, B3).

`pack_schema_version` changes independently of `pack_version`: a
new dump in the same data shape keeps the schema version and moves
the pack version; a shape change bumps the schema version even if
the baseline environment is identical.

### Blueprint record (`elementor_knowledge_version`, B4/B5)

Capture alone cannot fill this record: the content script does not
load the runtime knowledge, so a fresh capture keeps the Phase 1
derived placeholder (`status: "unverified"`, `value: null`). Every
mapping run (the mapper, which the prompt generator also runs)
replaces it, wherever the runtime knowledge is loaded, with the
filled derived record: `status: "recorded"`, `kind: "derived"`,
`evidence: "Source"`, `confidence: "High"`, a `reason` naming the
baseline-versus-target limit, `pack_version`,
`pack_schema_version`, `fingerprint` (algorithm + value),
`baseline_elementor_version`, `baseline_elementor_pro_version` and
`baseline_status: "unverified-for-target"`. The baseline versions
are never presented as the target versions. Blueprints captured
before this phase keep their placeholder and validate unchanged;
the schema contract is the union of the placeholder shape and the
filled shape, still additive under `schema_version "1.0"` (B5). A
record claiming a pack version without baseline provenance does
not validate.

### Pack update discipline (B6)

The same discipline as the extension README, from the data side:
a future pack is dumped only from a dev/authorized environment with
full provenance in `meta.json` (versions, theme/parent theme, Kit,
experiments, dump date/route, enrichment date/method; metadata and
original notes only, never plugin source), counts and coverage are
re-read from the files, `node tools/distill-knowledge.js` is re-run
so fingerprint and `pack_version` move with the bytes (an untouched
pack regenerates the identical identity), `pack_schema_version`
bumps only on a data-shape/meaning change, A3 integrity
expectations in `tests/capture/phase3-groups-a-b.test.js` are
updated deliberately in the same change, and baseline-versus-target
wording (`baseline_status: "unverified-for-target"`) is preserved.
No update channel is built in this phase (Phase 8); a fingerprint
mismatch between `knowledge-pack/` and the shipped loader is drift
to investigate, never a silent relabel. No step touches a client
live site.

### Widget profile records (Phase 3 Groups C-D)

Runtime widget records (`PF_PACK.widgets[name]`, generated chunks)
carry a `profile` object completing the v4 section 8.2 field list
(`PF_PACK.profile_schema.fields`, 24 fields). Shape: `status`
(list/list_reason/editor/atomic/tier/plugin_dependency/third_party/
baseline_availability/target_availability/placeable/recommendable/
no_controls_reason), `purpose` + `ideal_use_cases` with
`purpose_evidence: "Inferred"`, derivation code and confidence
(Medium full coverage, Low partial), `behaviour_coverage`,
`control_classification` counts (content/layout/style/typography/
responsive/advanced/not-detected; per-control role code `c` on each
minimal control, rule in `profile_schema.classification_rule`),
`group_controls` (types/parents/unmatched_parents),
`conditional` (cap, recommendable, conditional_controls_total,
kept[{control, condition, default?}], dropped counts, limitation),
`render_structure_summary`, `output_classes`
(classes/status/evidence/source; Not Detected when no class
evidence), `selector_target.flavour` (meanings once in
`profile_schema.selector_flavours`), `render_sample`
(status/path/bytes/evidence), `known_bugs.status: "none-verified"`,
`evidence_source[]`, `last_validation_date`, `render_verified`,
`validation_kind`, `baseline_versions` with
`baseline_status: "unverified-for-target"`. Records also carry
structured `limitations[{text, source}]`,
`css_fallbacks[{id, pattern, source}]`, and where applicable
`hand_written_overlay` (D6, per-target verification status) and
`knowledge_conflicts` (both claims named, D2). Loader-level:
`absence_records` (Not Detected, D4), `pattern_profiles`,
`container.profile`, `hand_written_reconciliation` summary. The
field-by-field audit matrix fixture is
`tests/capture/profile-field-matrix.json`, generated by
`tools/knowledge-profiles.js audit`; it must be regenerated in the
same change as any profile-shape change. This is runtime knowledge
shape, not Blueprint schema; `schema_version` is unchanged.

## Phase 3 Groups E-F: Widget Capability Decision Matrix (E1-E5, F1-F8)

Design first (E1), reviewed against v4 sections 8.4 (six-step
decision process), 8.5 (mapping rules), 8.6 (mapping examples), 9.2
(native-first property families), 17 (evidence labels), 18
(confidence), and 23 (raw capture evidence stays visibly separate
from derived decisions). Every field below traces to one of those
requirements; a field with no trace was removed, not kept for
convenience. The engine lives in `extension/mapper.js`; no new
runtime knowledge files are generated by these groups, and the pack
identity is unchanged.

### Mapping decision record (E1)

One record per mapped component, stored under
`blueprint.mapping_decisions.decisions[]` after a mapping run (F7).
Capture alone keeps the Phase 1 derived placeholder
(`status: "not-yet-produced"`); mapping replaces it with
`{status: "recorded", kind: "derived", evidence, confidence, reason,
pack_version, target_status, decision_count, decisions[]}`. Raw
capture fields are never rewritten by mapping: a decision references
its component, it does not annotate the captured component object.

| Field | Trace |
| --- | --- |
| `id` (`dec-<component id>`) | v4 23 stable reference; the mapped element carries it as `mapping_ref` |
| `component_ref` `{component_id, type, tag, role}` | v4 23 component fields; reference only, raw evidence stays in the capture tree |
| `source_pattern` | v4 8.6 row / captured pattern the component matched (for example `tabs`, `card-grid`, `hero-overlay`, `generic`) |
| `source_evidence[]` `{signal, detail, evidence}` | v4 17: the captured signals (tag, role, children, interaction, repeated pattern, media, text shape) the decision rests on, each labelled |
| `checks[]` (exactly six, in order) `{step, name, outcome, evidence, detail, references[]}` | v4 8.4 steps 1-6: `native-control`, `control-combination`, `container-reconstruction`, `third-party-dependency`, `custom-css-gap`, `final-decision`. Outcome is `pass`, `fail`, `not-applicable` (with the reason in `detail`, never a silent skip), or `gap` for step 5 when unsupported properties remain |
| `chosen` `{kind, widget, pattern, title, tier}` | v4 8.4 step 6 / 8.5: kind is `widget`, `container-pattern`, `combination`, `addon-discussion`, or `css-gap` is never a standalone kind (CSS only fills gaps beside a native structure, 8.5/9.2); `widget` is a whitelist slug or `null`, never `html`, never a shared stack |
| `rejected_alternatives[]` `{candidate, reason, evidence}` | v4 8.4/8.5: candidates considered and why they lost (missing/blacklisted/partial/low-confidence/absence/static-not-loop) |
| `capability_claims[]` `{claim, reference, evidence}` | E2 traceability: `reference` is `{kind, widget, control_id?/field?/index?/id?}` naming the exact profile field (control id, limitation entry, behaviour note, fallback pattern, profile field, absence record, pattern profile). A claim with no resolvable reference is Not Detected and cannot justify the decision |
| `native_controls_used[]` `{control_id, property, source}` | v4 23 native controls used; every id verified present in the chosen widget/container/Advanced record |
| `unsupported_properties[]` `{property, value, evidence, gap_name}` | v4 8.4 step 5: exact properties left after native matching; Phase 4 generates CSS from these, Phase 3 only records them |
| `addon_justification` | v4 8.4 step 4: `null` when no addon is discussed, else `{reference, capability_gap, feature_needed, fallback}`; the full justification record shape is Group K, this is the reference the decision carries until then |
| `target_availability` `{status, pro, custom_css, source}` | v4 8.3/8.5: `unverified-for-target` unless declared/detected target facts were supplied to the run; baseline presence is never target availability. Full target model is Groups H-J |
| `absence_record` (optional) | C10/D4: the Not Detected record when the natural widget is outside the baseline inventory |
| `container_reconstruction` (optional) `{action, owning_properties[], evidence}` | v4 8.5/F4: keep/drop wrapper decision naming the owning property evidence (background, positioning, width, overflow, shared layout) |
| `content_dynamism` `{kind, evidence, detail}` | v4 8.5/F5: `static`, `dynamic-query`, or `ambiguous`; Loop Grid/Carousel only on `dynamic-query` evidence |
| `evidence` / `confidence` / `confidence_inputs` | v4 17/18 + E5 rule table below |
| `evidence_needed[]` | F3: what captured evidence would have raised confidence, recorded on low-confidence generic decisions |
| `pack_version` | B4: the Knowledge Pack identity the decision used (`null` only for a fabricated/old pack with no identity, stated in `reason`) |
| `reason` | F8: why-chosen text generated from this record (source evidence, capability reference, rejected alternative, confidence), not a canned per-widget string |

### Capability claim traceability (E2)

`mapper.validateCapabilityClaims(claims, pack)` resolves every
reference against the loaded pack: a `control` reference must name a
control id present in that widget (or container/Advanced) record; a
`limitation` reference an existing limitation index; a
`behaviour-note` reference the profile purpose/capability field; a
`fallback-pattern` reference an existing `css_fallbacks` id; an
`absence-record` reference an existing absence record; a
`pattern-profile` reference a catalogue/pattern record.
`mapper.sanitizeDecision(decision, pack)` downgrades any decision
carrying an unresolvable claim: the claim is relabelled Not Detected,
confidence drops to Low, and the downgrade is recorded in
`traceability` on the record. Decisions the engine itself produces
only carry claims it resolved while building them.

### Native control coverage index (E3)

`mapper.buildCoverageIndex(pack)` derives, deterministically from
pack control metadata only, a per-widget (plus container) index over
the v4 section 9.2 families: `width-height`, `padding-margin`,
`gap`, `alignment`, `typography`, `color`, `background`,
`border-radius`, `shadow`, `position`, `responsive-visibility`,
`hover-focus`, `motion-transition`. Each family entry is
`{status: "covered"|"not-detected", controls: [ids], responsive:
[ids], derivation}` where `covered` means at least one control id in
the record matches the family's documented id pattern, and
`not-detected` means control metadata alone shows no such control;
it is never a claim the widget cannot do it by another route. The
shared Advanced stack coverage is indexed once as `advanced_shared`
and merged by reference, not copied per widget. The index is
generated at mapping time from the loaded pack (labelled
`derivation: "control-id-patterns over pack records (E3)"`), so it
cannot drift from the pack it describes and needs no generated file.

### Combination and container pattern catalogue (E4)

`mapper.PATTERN_CATALOGUE` extends the D5 pattern profiles
(card-group, faq, nav) with the reconstructions the engine may
choose: card-grid, hero-overlay, pill-badge, pricing-composition,
icon-text-rows, image-caption, button-group, footer-columns,
nested-menu-approximation, generic-content-stack. Each entry:
`{name, title, structure, widgets[] (whitelist slugs only),
editable_content, limits[], evidence_source, content_dynamism
(static|dynamic-query|either), uses_html_widget: false,
locks_content_in_css: false}`. Static patterns never name Loop
Grid; the Loop rule (v4 8.5) is enforced by `content_dynamism` plus
the F5 decision check, not by catalogue wording alone.

### Decision confidence rules (E5)

Confidence is derived, never asserted per widget. Inputs, each
recorded in `confidence_inputs`: profile coverage (full/partial/
absence/pattern), capability traceability (all claims resolved or
not), target availability (verified/declared/unverified/
known-absent), capture classification confidence (the component's
`confidence_level`), and knowledge-conflict presence (D2).

| Situation | Confidence | Consequence |
| --- | --- | --- |
| Full-coverage profile, all claims traced, classification Medium or High, target verified/declared for any Pro/Custom CSS dependence | High | Specialized widget stands |
| Full-coverage profile and traced claims, but target unverified (the normal no-target run), or classification Medium with a pattern/combination choice | Medium | Specialized widget stands, target dependence flagged unverified |
| Partial-coverage profile, or absence record, or untraceable claim after downgrade, or classification Low, or a knowledge conflict on the relied-on field | Low | Generic Container + Heading/Text/Image/Button structure is preferred over a specialized widget (v4 8.5) unless no generic structure can carry the behaviour, in which case the specialized choice stands labelled Low with `evidence_needed` recorded |
| No profile, no pattern, no captured evidence to classify | Not Detected | Container pattern only; nothing specialized is guessed |

Target-unverified alone never forces Low: it caps at Medium, because
baseline knowledge is real evidence about the widget and only the
target claim is unverified (v4 8.3). Known-absent target support for
the only native path (for example a form with Pro declared absent)
routes to the documented addon discussion or approximation instead
of pretending the widget is available (F6; full gating is Group J).

### Candidate generation and the 8.6 rows (F2)

Candidates come from captured evidence (tag, role, structure,
children, interaction inventory, repeated patterns, media type, text
shape) matched against the pack, with the old 12-entry type table as
one signal among several, not the only door. Each v4 8.6 row is a
testable decision: section/row/column, hero overlay, heading +
paragraph, CTA, responsive image, card grid, pill/badge, contact
form, FAQ, tabs, navigation, mega menu, slider, pricing table,
footer, CMS/product listing, plus the further specialized widgets
the pack supports (accordion/toggle, icon box, image box, counter,
gallery, testimonial, call to action, price list, social icons,
search form, breadcrumbs absence). A specialized widget needs at
least two independent captured signals (for example interaction kind
plus repeated child structure, or explicit type plus matching child
shape); one weak signal decides a container pattern at lower
confidence and records the specialized candidate as rejected for
insufficient evidence. Capture classification limits are stated in
the decision, never guessed past.

## Phase 3 Groups G-H: Property matching depth and target environment (G1-G5, H1-H5)

Design first for H1 (and the G record shapes), reviewed against v4
sections 8.3 (target environment list), 9.2 (native-first families,
no duplicate CSS without a documented reason), 17/18 (evidence and
confidence) and 23 (raw capture separate from derived records).
Group H is the ask-and-label/model half of owner decision D2:
detection strategy is Group I and is not built here, so no H code
produces a `detected` fact. Popup/pill/service-worker wiring of the
plain controls is Group N; H ships the validated model, the plain
control value contract, local persistence logic and the export
snapshot that N will wire. Ask-and-label never requires credentials
and never reads a target site.

### Property-to-control matching records (G1-G5)

Every mapped element carries, beside the existing native lines and
gap CSS (whose CSS text Phase 3 does not change):

| Field | Trace |
| --- | --- |
| `property_assignments[]` `{property, value, control_id, source (widget/container/advanced), evidence, selector_flavour, target_dependence}` | 9.2 native-first: each captured property assigned to a control id verified present in the widget, container or shared Advanced pack record. A property with no verified control is never assigned by guess |
| `advanced_matching` `{flavour, selector_target, meaning, applies, matched_control_ids[], pro_only_control_ids[], custom_css {control_id, pro_required, availability, target_flag}}` | G2: shared Advanced stack matched with the widget `advanced_selector_target` flavour respected (wrapper = `selector`, widget-container = `selector > .elementor-widget-container`, subset-239 = subset not enumerated in the runtime record so Advanced matching is not assumed, none = no Advanced targeting assumed). Pro-only Advanced families (Custom CSS, Motion Effects, Transform, Attributes, Sticky, per pack provenance) carry a target-dependent flag, never assumed present |
| `responsive_decisions[]` `{property, device_mode, control_id, control_responsive_evidence, mode_status, baseline_status, value}` | G3: a responsive native setting is emitted only for a pack-verified responsive control; mode status is `baseline-enabled`, `baseline-disabled`, `target-declared` or `target-detected` (the last reserved for Group I). A baseline-disabled mode is instructed only as conditional on enabling/declaring that device, never as confirmed. Phase 2 `elementor_mappings` records (`baseline_status: "unverified-for-target"`, scoped-media-query `css_generated: false`) are consumed as decision context in `responsive_context`, never overwritten |
| gap `classification` `{kind, property, value, evidence, why_native_cannot, limitation_reference, native_check, decision_step: 5, css_scope, target_dependence, duplicate_reason}` | G4: every unsupported property is a classified gap (gradient-text, multi-layer-shadow, elliptical-radius, backdrop-filter, clip-path, pseudo-decoration, clamp-typography, hover/focus-state, responsive-property, gradient-background, other). `limitation_reference` names a profile limitation entry where one matches, otherwise it is `null` and `native_check` records the coverage/native check that isolated the gap. Phase 4 generates and validates CSS; G only records |
| `duplicate_css_check` `{status, duplicates[], documented[]}` | G5/9.2: no property is both native-assigned and in gap CSS for the same element without a documented reason (clamp override, state-specific hover/focus, device-specific responsive, pseudo-element layer). Undocumented duplicates are recorded as failures for Group L mapping QA, never silent output |

The G1 audit (`mapper.propertyMatchingAudit(pack)`, fixture
`tests/capture/property-matching-audit.json`) counts, over the 125
recommendable baseline widgets and a fixed 34-property captured-style
universe, how many property/widget pairs have a verified native
route before the G expansion (recorded in the fixture) and after it
(recomputed from the pack). Container matching is audited the same
way. An expansion counts only where the control id exists in the
pack record; transform matrices, backdrop-filter, clip-path and
similar values with no directly enterable native control stay gaps
even where a related control family exists.

### Target environment record (H1)

`blueprint.elementor_environment` is the Phase 1 derived placeholder
on a fresh capture, or this recorded shape after a mapping run that
was given a target profile/declaration (or explicitly given none, in
which case every field is unknown and labelled unverified). Additive
under schema_version 1.0; placeholder Blueprints validate unchanged.

```text
{ status: "recorded", kind: "derived", evidence, confidence, reason,
  value: null, source: "user-declared" | "not-declared",
  declared_at: ISO date | null, pack_version,
  fields: {
    elementor_version:     Field<string|null>,
    elementor_pro:         Field<"present"|"absent"|"unknown">,
    elementor_pro_version: Field<string|null>,
    available_widgets:     Field<string[]|null>,
    unavailable_widgets:   Field<string[]|null>,
    experiments:           Field<object|null>,
    enabled_breakpoints:   Field<{mode:{enabled,value}}|null>,
    third_party_widgets:   Field<string[]|null>,
    custom_css:            Field<"available"|"unavailable"|"unknown">,
    theme_builder:         Field<"available"|"unavailable"|"unknown">,
    features:              Field<{mega_menu}|null>
  },
  baseline: { pack_version, elementor_version, elementor_pro_version,
              enabled_breakpoints, custom_css, theme_builder,
              baseline_status: "unverified-for-target" },
  drift: { status, records[], warnings[] },
  warnings: [] }
Field<T> = { value: T, source: "user-declared" | "not-detected" |
             "baseline-assumed" | "detected" (Group I only),
             evidence: "Inferred" (declared) | "Not Detected" |
             "Source" (baseline/detected),
             confidence: "Medium" (declared) | "Not Detected" | ...,
             date: ISO date | null }
```

Every field traces to the v4 8.3 list (Elementor version, Pro
version, active/available widgets, experiments/features, enabled
breakpoints, third-party widgets, Custom CSS availability including
its Pro requirement, Theme Builder availability); `features.mega_menu`
is the 8.3 experiments/features slot the F6 decision already
consumes, and `unavailable_widgets` is the negative half of
available widgets that H5 drift needs. Unknown is first-class per
field: `value: null`/`"unknown"`, source `not-detected`, evidence
and confidence `Not Detected`. A user-declared fact is labelled
`user-declared` with Medium confidence and is never upgraded to
detected or verified. Baseline values live only under `baseline`,
labelled unverified-for-target; they are never copied into `fields`.

### Ask-and-label input, persistence, drift (H2/H3/H5)

`mapper.parseTargetDeclaration(input, {now, pack})` is the plain
control contract: version strings, Pro present/absent/unknown,
enabled breakpoints (mode map or `{mobile: 767}` shorthand), Custom
CSS and Theme Builder availability, all defaulting to unknown.
Invalid input (unparseable version, Pro version without Pro present,
unknown breakpoint mode, non-integer/out-of-range/duplicate/
out-of-order breakpoint values, a widget both available and
unavailable, a `detected` source claim) is rejected whole with
recorded reasons before save, the Phase 2 ladder-input pattern.
Inconsistent-but-possible declarations (Custom CSS or Theme Builder
available with Pro declared absent) are kept as declared and carry a
warning, because an addon or theme could provide them.

`mapper.createTargetProfileStore(adapter)` persists the declared
profile locally only (owner decision D7) under one storage key,
with save/load/clear; clearing removes the profile and reports that
it did. Each mapping/export snapshots the profile it used into
`blueprint.elementor_environment` (deep copy), so a later profile
change never silently changes an old Blueprint's meaning.

`mapper.compareTargetToBaseline(record, pack)` records drift:
version differences (older/newer/same, compared numerically),
Pro absent against a Pro baseline, baseline widgets declared
unavailable, breakpoints enabled in one environment and not the
other or with different values, Custom CSS/Theme Builder present or
absent against the baseline. Drift produces plain-language warnings
and feeds E5 confidence through per-decision target availability
(declared only for the dependence actually declared; unverified
otherwise; known-absent where the needed support is declared
absent). Baseline data is never silently adjusted. Full gating of
recommendations on drift is Group J, not H.

## Phase 3 Groups I-J: Target detection and availability gating (I1-I6, J1-J5)

Design first, reviewed against v4 section 8.3 (target list), 8.4
step 4 / 8.5 / 8.6 (dependency and fallback rules), 17/18
(evidence and confidence) and audit G8/Q7/Q8. Owner decision D2:
ask-and-label (Group H) plus signal reading from a page the user
designates. The signal inventory with prove/suggest/cannot-prove
per signal is `docs/target-detection.md` (I1); this section fixes
the record shapes and precedence/gating rules the code implements.
Popup/pill wiring of the designate-and-read gesture is Group N;
Groups I-J ship the reader, the merge, and the gating the wiring
will call. Nothing here logs in, clicks, fetches an admin
endpoint, or reads form values, cookies, tokens or inline config.

### Detection record (I2)

`mapper.readTargetSignals(documentLike, {designated, user_gesture,
page_url, now, pack})` is passive observation only. Without both
`designated: true` and `user_gesture: true` it reads nothing and
returns `status: "not-read"` with the reason, so ask-and-label is
the recorded degradation. Otherwise it reads an allowlist only:
`data-widget_type`, `data-element_type`, `data-e-type`,
`data-elementor-type` and `class` attributes, `link[href]` /
`script[src]` asset URLs (query stripped except a version-looking
`ver` hint), the generator meta tag, body classes, and media
query texts of already-loaded stylesheets attributed by generated
-CSS URL (inaccessible sheets counted, never fetched). It returns:

```text
{ status: "detected" | "ambiguous" | "not-detected" | "not-read",
  kind: "derived", evidence, confidence, reason, read_at,
  method: "passive-dom-meta-asset-observation",
  network_calls: 0, synthetic_clicks: 0,
  designated_page: { url: origin+path only | null,
                     designated, user_gesture },
  signals: [{id, present, evidence, confidence, detail,
             observed[]}],
  observed_widgets: [{slug, skin, count,
    origin: "baseline-free" | "baseline-pro" | "atomic-excluded"
          | "absence-record" | "unknown-origin",
    evidence: "Measured", confidence: "High"}],
  observed_containers, atomic: {observed, slugs[], mixed_with_classic},
  theme_builder_locations: [],
  asset_hints: {elementor[], elementor_pro[], generated_css[],
                version_hints[{path, ver, suggests,
                               confidence: "Low"}]},
  breakpoint_media: {queries[{text, widths[], source_path}],
                     inaccessible_stylesheets, status},
  suggestions: [], not_detected: [], warnings: [] }
```

`detected` requires strong rendered markup (S1/S3/S4/S5 data
attributes). Weak signals alone (wrapper classes, body classes,
asset URLs, version hints) are `ambiguous`. No signals is
`not-detected`, which proves nothing about the target. Observed
widget origin is classified against the loaded pack; without a
pack every origin is `unknown-origin` and the record says so.

### Merge and precedence (I3/I4/I5)

`mapper.mergeTargetSources({declaration, detection}, pack)` (also
reached through `targetEnvironmentRecord` / `normalizeTarget`
options `targetDeclaration` + `targetDetection`) keeps every
source visible. Each field gains
`sources: {declared, detected, export}` (Field or null) beside the
winning `value`/`source`/`evidence`/`confidence`, and the record
gains `detection`, `conflicts[]`, `detected_at` and a `source` of
`user-declared`, `not-declared`, `detected` or
`declared-and-detected`. Baseline values stay under `baseline`
only, now including the baseline Atomic experiment provenance,
explicitly not the target state.

Precedence, per field kind:

- Directly observed presence wins for that presence: a rendered
  widget, a rendered Pro widget (Pro present, Inferred/Medium), a
  rendered Theme Builder location (available, Inferred/Medium),
  Atomic markup (editor mode observed). A declaration saying the
  opposite stays in `sources.declared`, a conflict record names
  both, and decisions cite the winning source with the loser
  visible. Detection never silently overwrites a declaration.
- Detection never proves absence: no signal means the declared
  value stands, or unknown. Declared absent/unavailable therefore
  beats detected-nothing, with no conflict invented.
- Suggestions never become field values: version hints, asset-only
  Pro hints, body classes and breakpoint media widths are recorded
  as suggestions beside the field; declared values win, unknown
  stays unknown. A suggestion contradicting a declaration (media
  width for a declared-disabled mode) is a conflict note, not an
  overwrite.
- Custom CSS has no detection path: declared or unknown, always.
- Editor mode is a new field `editor_mode`
  (`atomic` / `classic` / `unknown` declared;
  `atomic-observed` / `classic-observed` / `mixed-observed`
  detected). Unknown means the classic plan is an unverified
  assumption, labelled as such (J5).

Widget registry honesty (I4): `mapper.widgetAvailability(target,
slug)` returns exactly one of `observed-on-designated-page`,
`declared-available`, `export-provided`, `declared-unavailable`,
`absent-from-provided-export`, or `not-detected`. Not observed is
never absent. A full registry is claimed only from a
user-provided export: `widget_registry_export: {format:
"slug-list", widgets: [slugs]}` in the declaration input, slug
strings only, no settings, licence data, user data or page
content, capped and validated like other slug lists. It is
labelled source `user-provided-export`, evidence Inferred,
confidence Medium (it can be stale or from another site), and a
widget missing from it is `absent-from-provided-export`, a gating
input with its source cited, never a detected fact. An observed
widget beats an export absence, with a conflict recorded.
Third-party/unknown-origin observed widgets follow the same rule.

Breakpoint declaration completeness (J3): a declared breakpoint
map lists what the user stated; omitted modes are not declared,
not disabled, unless the declaration carries
`enabled_breakpoints_complete: true`, in which case omitted modes
are declared disabled. Detection never completes the set.

### Availability gating (J1-J5)

Every decision gains `availability_gate` and, where a dependency
is introduced, `dependency_record` (`{needed, why_native_cannot,
fallback, assumed_installed: false, source}`; the addon
justification record carries the same fields). Gate outcomes:
`proceed-detected`, `proceed-declared`,
`proceed-unverified-with-fallback`, `rerouted-free-alternative`,
`rerouted-container-pattern`, `addon-discussion`,
`gap-unfillable-by-custom-css`, `not-applicable`. The gate names
the dependence, the target state and its winning source, the
rejected Pro/unavailable widget where rerouted, the fallback, and
the trade-off. A reroute caused by declared absence keeps
`target_availability.status: "known-absent"` and Low confidence:
the approximation is honest, not upgraded. A target conflict caps
confidence at Medium (E5 extension).

- J1 Pro gating: Pro present (declared or detected) proceeds
  labelled; Pro unknown proceeds only with the unverified flag
  and the fallback named; Pro declared absent, or the widget
  declared unavailable / absent from a provided export, reroutes
  to the documented free alternative, container pattern or addon
  discussion in `PRO_FREE_ALTERNATIVES`, with the trade-off
  recorded. Form and nav-menu follow F6 under the same gate.
- J2 Custom CSS gating: each gap classification gains
  `custom_css_gate {state, outcome, native_approximation,
  addon_alternative}`. Declared available proceeds labelled;
  unknown is flagged with the approximation named; declared
  unavailable (or Pro declared absent with no Custom CSS declared
  available) records the gap as unfillable by Custom CSS and the
  prompt must not instruct pasting into a control the target is
  known not to have. The CSS text is shown for reference only,
  labelled not pasteable there.
- J3 Breakpoint gating: responsive decisions gain
  `gate {mode_state, user_task}`. Native per-device lines name
  only declared/detected-suggested modes, or carry the
  baseline-only flag plus the enable-or-confirm user task
  (PixelForge never changes a target setting). Declared-disabled
  modes emit no native line. Phase 2 scoped-media-query
  recommendations stay valid regardless of mode enablement and
  say so in the record and prompt.
- J4 Third-party/absence gating: mega-menu, conditional-form,
  product-listing, breadcrumbs and form-without-Pro decisions
  carry the dependency record with the no-dependency fallback.
  Category first, brands as examples only (owner D5), one addon
  pack consistency stays Group K. Nothing third-party is assumed
  installed, including widgets observed on the designated page.
- J5 Atomic warning: declared or detected Atomic (including
  mixed) produces `atomic_warning` on the target record, the
  mapping decisions and the prompt: PixelForge plans classic
  containers and widgets, the mismatch is a recorded limitation,
  no Atomic widget is recommended, and no setting change is
  recommended. Classic declared/observed produces none; unknown
  labels the classic assumption unverified. The baseline pack
  Atomic experiment provenance is cited as baseline history only.

## Phase 3 Groups K-L: Addon recommendation rules and mapping QA (K1-K5, L1-L4)

Design first, reviewed against v4 sections 8.4 step 4, 8.5, 8.6
(addon recommendations justified by a capability gap, never inserted
by default, dependencies minimal, exact feature named, one addon pack
preferred) and 24.3 (mapping QA), audit G11 remainder, and owner
decision D5 (category first, brand names as examples only, one pack).
Nothing here asserts an addon capability, price, compatibility or
install step: brand names already present in the repository (mega-menu
and form examples) stay labelled example-only and unverified, and every
other catalogue entry names no brand at all.

### Addon catalogue and justification record (K1/K2)

`mapper.ADDON_CATALOGUE` is the only list of situations where a
recommendation may fire. Each entry states its trigger evidence, the
native failure it requires, category-first wording, example brands
(example-only, `verified: false`) or an empty example list, its pack
family, dependency cost and no-addon fallback:

```text
mega-menu-panel            captured mega-menu evidence and native
                           mega-menu capability not verified available
conditional-form-logic     captured conditional field logic (never the
                           limitation text alone; the old regex note
                           is removed)
form-without-pro           form component, no verified native form
                           path on the declared target
search-without-pro         search-form component, same gate
login-without-pro          login component, same gate
slider-beyond-native       slides/media/testimonial carousel rerouted
                           by the availability gate, slide content or
                           rotation lost in the free alternative
absence-widget             C10 absence record (breadcrumbs, product
                           listing); capability Not Detected
```

A recommendation exists only as `addon_justification` on the decision:

```text
{ reference, catalogue_id, status: "justified",
  capability_gap, feature_needed, category,
  examples: [{name, role: "example-only", verified: false}],
  example_disclaimer, trigger_evidence: [{signal, detail, evidence}],
  native_checks_failed: [{step, name, outcome, detail, references}],
  dependency_cost, fallback, no_addon_fallback,
  assumed_installed: false, evidence, confidence, source,
  pack_consistency: {pack_family, recommended_pack_slot,
    consistency, second_pack_reason},
  needed, why_native_cannot }   (J4 mirrors)
```

`mapper.validateAddonJustification(record)` rejects a record with no
catalogue entry, no trigger evidence, no failed native check (step
references into the six 8.4 checks), no gap/feature/category/cost/
fallback, `assumed_installed` not false, or an example not labelled
example-only/unverified. The builder returns null instead of emitting
an unjustified record, so a recommendation without a failed native
check behind it cannot be produced. Step 4 of the decision checks
carries outcome `gap` exactly when a justified record exists.

### One-addon-pack consistency and no defaults (K3/K4/K5)

`mapper.applyAddonPackConsistency(decisions)` runs over the whole
page at mapping time. Elementor-addon-pack entries (mega menu,
slider) share the single `primary-addon-pack` slot; dedicated
categories (form plugin, search, login, absence widget) each take
their own slot with a recorded reason: the catalogue categories
differ and no single pack is verified in pack data to cover both, so
an additional dependency is justified, never silent. Two different
slots for the same pack family, or an additional slot without its
reason, is a mapping QA failure. The page summary
(`mapping_decisions.addon_summary`, mirrored on the plan) records
recommendation count, dependency count, pack slots with decision
references, `one_pack_consistent`, and `native_coverage_sufficient`
(true exactly when zero recommendations fired). The prompt prints
each justified record in its element block and the page-level
dependency summary in the limitations part; a clean page prints that
native coverage was sufficient and no addon brand name appears
outside a justified block or that summary.

### Mapping QA family (L1/L2)

`mapper.mappingQaChecks(blueprint, pack, plan)` produces the v4 24.3
family plus the hard-rule checks, group `mapping`, status exactly
pass / fail / not-applicable with detail:

```text
mapping-widget-exists-in-pack        chosen widget in the selected
                                     pack version (absence records
                                     and patterns exempt by record)
mapping-no-blacklisted-or-shared     no html, shared stack, Atomic or
                                     non-placeable recommendation
mapping-target-availability          available, or marked unverified
                                     with fallback named; a known-
                                     absent widget never chosen as
                                     available; availability claims
                                     carry a source
mapping-native-preferred-over-css    G5 duplicate check clean and
                                     every gap classification carries
                                     its native check
mapping-css-selector-scope           every gap scoped with the
                                     selector keyword to the correct
                                     flavour target
mapping-content-editable             no content locked in CSS, no
                                     HTML widget content
mapping-addon-justified              every addon record passes K1;
                                     step 4 gap exactly when justified
mapping-addon-pack-consistency       one slot per pack family,
                                     additional slots reasoned (K3)
mapping-capability-claims-traceable  E2 references resolve; no
                                     untraceable claim stands
mapping-confidence-within-cap        decision confidence never above
                                     the E5 derivation from its
                                     recorded inputs
```

Checks run at mapping time (`mapper.map` merges them into
`blueprint.capture_qa` beside the capture/measurement/responsive
checks, recomputes counts, and mirrors failures into `limitations`
with the `Mapping QA:` prefix and into
`confidence_summary.not_detected` as kind `mapping-qa`, replacing any
earlier mapping mirror so fixing the input prunes stale failures).
Re-mapping after target facts change refreshes them. The capture QA
refresh (`capture-qa.js` and its byte-identical copy in
`content/capture.js`) preserves existing mapping checks and their
mirrors, because a capture refresh does not change mapping decisions.
With no recorded decisions the family is not-applicable, never a soft
pass. The prompt limitations part keeps capture and mapping counts
visible separately.

Phase 5 Group K1 adds the `assets` QA group and `asset_counts`
beside `mapping_counts`/`css_counts`, additive under schema_version
1.0: references resolve, manifest complete, statuses honest, URLs
token-free, usage locations present, dedupe holds, destinations
valid, licence note present and summary counts agree, computed from
the asset library records at mapping time, preserved across capture
refreshes, failures mirrored with the `Asset QA:` prefix and kind
`asset-qa`. Recorded download outcomes (Groups I2/I3) ride on the
asset record `download` object, which gains `sanitized` and
`validation` fields; downloaded bytes are never stored in the
Blueprint.

### Decision regression corpus and schema contract (L3/L4)

`tests/capture/decision-regression-corpus.json` stores fabricated
components covering the 8.6 rows, partial widgets, absence records,
Pro gating states and low-confidence cases with their expected
decisions; an engine change that alters a decision fails the corpus
until the expectation is updated on purpose with the reason recorded
in the fixture. The Blueprint schema gains `addonJustification` and
`dependencyRecord` definitions, the `mapping` QA group, and the full
target-availability status set, additive under schema_version 1.0;
placeholders and old shapes keep validating, while a decision without
a pack version, an availability claim without a source, and an addon
record without justification are rejected by schema and by the
service-worker store validator.

## Phase 4 Groups A-H: CSS translation records (A1-H4)

`css_translations` becomes the placeholder-or-recorded union
(`cssTranslationsRecord`), additive under schema_version 1.0 in the
same pattern as `mapping_decisions`: capture keeps the derived
placeholder, a mapping run fills recorded translation records, and
old Blueprints validate unchanged.

One `cssTranslationRecord` exists per classified gap, cross-referenced
both ways: the record carries `decision_ref` and `component_ref`, the
decision carries `css_translation_ids`, and each gap classification
carries `translation_id`. Required record fields: `id`,
`decision_ref`, `component_ref`, `gap_name`, `gap_kind`, `limitation`
(the limitation the block covers), `properties`, `chosen_values`
(property, exact value, evidence label, basis), `pairing`,
`source_context`, `selector`, `placement`, `responsive_behaviour`,
`css`, `status`, `sanitization`, `validation`, `custom_css_gate`,
`evidence` and `confidence`. A record missing placement or limitation
is rejected by schema, by `validateTranslationRecord` in
`extension/css-translation.js`, and by the store and service-worker
validators.

Status values: `emitted` (pasteable sanitized CSS), `reference-only`
(Custom CSS unavailable on the target, CSS shown for reference with a
native approximation) and `unfillable` (filtering dropped every
declaration, an unsupported effect, or no generatable value, so no
empty paste block exists). `no-css-yet` remains in the schema enum
for old Blueprints only; Group G generation means new records never
carry it.

Pairing (Group C): per gap property, authored declarations with source
selector, media-query context, origin, importance and cascade order
(Source), the computed value (Measured), the chosen value, and the
basis (`authored-exact-expression`, `authored-declaration`,
`computed-measured-value`, `captured-state-value`,
`determinable-conflict-winner`,
`indeterminable-conflict-cascade-order`,
`generated-translation-value` or `not-detected`). Indeterminable
conflicts keep both values, name the value used and why, and lower
confidence. Source selectors and DOM context live only in
`source_context` with `never_to_paste: true`; generated CSS never
contains a source class, ID or selector fragment. A value authored
only inside a media query is wrapped in a generated `@media` rule
carrying the captured query, never emitted as an unconditional rule.

Sanitization (Group D): `sanitization.verdicts` holds one verdict per
input declaration (`kept`, `rewritten`, `dropped` or `labelled`) with
reasons and labels, so counts reconcile with the input. Dangerous
declarations (`expression()`, `behavior`, `-moz-binding`, script and
non-image data URLs), at-rules other than generated `@media`, global
or source selectors, content-hiding rules on the element itself and
unknown properties are dropped and recorded. `!important` is stripped
unless the pairing record justifies it (determinable conflict winner),
recorded in `sanitization.justified_important`. `url()` values carry
`sanitization.url_labels`: data-image, relative and same-origin URLs
are labelled with a Phase 5 Asset Library reference, unknown-origin
URLs are kept only with the explicit unknown-origin label (owner
decision D2), and token-bearing query parameters are stripped through
the privacy rules before emission. Stored CSS must be a fixed point of
the sanitizer; a record carrying unfiltered unsafe CSS is rejected on
store.

Selector validation (Group E): selectors are built by one construction
function from the flavour base (`selector` or
`selector > .elementor-widget-container`) plus a known inner target,
state suffix or pseudo suffix. `selector` records the text, slot,
flavour, verification status (`render-sample-verified`,
`pack-note-supported`, `selector-keyword-only`,
`hand-written-unverified` or `Not Detected`) and the unverified flag;
`validation` carries the render-structure verdicts, syntax verdict and
duplicate-overlap re-check over the final CSS. No inner class is
invented: a class absent from the widget record targets fails
validation, and an invalid target falls back to the flavour base with
the fidelity loss recorded.

Placement (Group H, completed in Batch 2): target name and kind,
hierarchy path (section label plus mapped container chain plus
widget, stamped by `map()`; header and footer named as Theme
Builder locations), paste location (`Advanced > Custom CSS`),
class assignment, `uses_selector` with a selector statement,
responsive behaviour, and the properties intentionally left to
native controls reconciled with the Phase 3 assignments (a gap
property is listed only where the overlap is documented).
`class_assignment` is `{required: false, instruction}` where the
selector keyword and known inner target suffice, and
`{required: true, class_name, role, assign_location,
suggested_by: "PixelForge", source_copied: false, instruction}`
only where no inner target exists at all and the gap needs a child
element (owner decision D4); unverified inner targets keep
selector plus flag instead. The suggested class validates with
verification status `pixelforge-suggested-class`.

Gap coverage (Group F): background pattern (repeating, conic or
hard-stop radial gradients), multi-layer backgrounds, blend and
clip complications, mask layers, compound or unsupported filters,
computed or complex transforms, text stroke, border-image, opacity,
positioning remainders and unsupported effects are classified gap
kinds with a native check first; single-layer backgrounds, single
image masks, decomposed filters, authored single-function
transforms, native text stroke, single spread shadows and sticky
positioning stay native where the pack record verifies the control.
Every record carries `fidelity` `{label, alternative, reason}`;
keyframe and GSAP effects are `unfillable` with label
`not reproducible natively` and no keyframe CSS is generated.

Responsive generation (Group G): a responsive property gap emits
the exact measured device value inside a media query chosen per
owner decision D3: a confirmed authored threshold first
(`responsive_generation.basis: "confirmed-authored-threshold"`,
Source), otherwise the baseline device query labelled
unverified-for-target, or a target-declared device value labelled
user-declared. Bounded or inferred thresholds never become exact
media queries (`bounded_threshold_never_exact: true`). The record
carries `responsive_generation` with media query, basis, label,
evidence, device mode, base value and return-to-base flag;
return-to-base values emit explicitly, inherited-equal values emit
nothing and are recorded in `responsive_inherited_skip_records`.
A scoped-media-query mapping that generated CSS flips
`css_generated: true` with `css_translation_id`; a threshold-only
recommendation stays false with a `css_generation_note`. Per-device
state and pseudo differences carry their media context, and hover
rules are touch-labelled. The `css_translations.summary` counts
emitted, reference-only, unfillable, no-css-yet (zero for new
records), media-scoped, responsive-generated, unsupported effects
and required class assignments.

## Phase 5 Groups A-H: Asset Library records (2026-12-10)

`assets` is a union under schema_version 1.0. Before mapping it
carries flat discovery entries (`assetFlat`): capture records
`type`/`kind`, cleaned `url`, `context`, `usage`, `evidence`, and
where known measured `intrinsic`/`rendered` dimensions,
`visibility`, `declared_type`, `sizes`, variant `descriptor`/`media`,
font family/weight/style linkage, `css_value` for generated
gradients, and `stripped_parameters` (names only, never values).
Discovery covers images with srcset/picture candidates, video and
poster, backgrounds and pseudo backgrounds, inline SVG, favicon and
touch/mask icons, Open Graph/Twitter images, preload images, sprite
`<use>` references, mask/border/list/cursor URLs, image inputs,
embed/object/iframe media, declared `@font-face` files and material
hidden imagery. Nothing is fetched or downloaded during discovery.

After a mapping run, `assets` carries deduplicated library records
(`assetRecord`, built by the pure `extension/asset-library.js`
core): `asset_id`, `kind`
(image/video/svg/font/icon/background/poster/embed), cleaned
`source_url` plus `resolved_url` where different, `file_type` and
`mime_type` each with evidence and basis (declared type Source,
extension Inferred, otherwise Not Detected), `intrinsic` and
`rendered` dimensions with evidence, `file_size` null unless a
recorded user-triggered download measured it, `alt` (empty string
is a recorded empty alt, null is none recorded), `used_in[]` naming
header/footer/section/page/unknown with section name, component id,
usage, context and visibility (CSS url() usages also carry
`translation_id`, `decision_ref` and `hierarchy_path`),
`classification` (Group E1: foreground/background/logo/favicon/
poster/icon/font/decoration, each Inferred with the basis named;
ambiguous cases stay `unclassified` with the reason), `variants[]`
with
descriptors, sizes, media, declared type and the candidate current
at capture, `download_status` (v4 3.4 values; discovery alone yields
`not_verified`, `generated_css`, `inline_vector` or
`external_embed`; `downloadable`/`downloaded`/`restricted`/
`missing` exist only through a recorded user-triggered outcome,
Group E3), `download` null until attempted, `provenance` (Group
E2: origin class, host, hotlink risk, `third_party_host`,
`host_category` stock/cdn/hosted-font/embed-host, warnings, and
licence honesty: `licence_note` always
`unknown - confirm authorization`; a page-declared licence is
recorded under `licence.declared_text` as Source evidence and
never upgrades the note), `suggested_elementor_target` (Group F:
instruction plus whitelist widget slug/control/location where
applicable, validated against the pack whitelist at mapping time,
HTML widget never suggested; every instruction states upload own
copy, never hotlink, alt text, variant choice by rendered size,
responsive guidance and the licence confirmation step), stripped
parameter names with `possibly_expired` and `url_warnings` (Group
E4), `translation_refs` naming CSS translation records whose
labelled url() references resolved to this asset (Group G; labels
carry `asset_id`/`asset_status` back), per-field evidence and
confidence. Legacy `id`
and `url` aliases mirror `asset_id` and `source_url`.

`asset_library` beside `assets` is the recorded summary after
mapping: status, counts by kind/status/classification/location,
cross-origin and unknown-origin counts, possibly-expired count,
CSS url label merge counts (`css_url_labels_merged`,
`css_unknown_origin_count`; `css_url_labels_pending` stays 0 for
Batch 1 compatibility), cap and truncated count, the excluded tracking/hidden
records with exclusion reasons (decision D5, never silently
dropped), header/footer/section grouping, Not Detected discovery
records and limitations. It is absent on a fresh capture and on old
Blueprints, which validate unchanged. Component references to
excluded assets move to `asset_refs_excluded` (marked, not
dangling); cap-truncated references are recorded in
`asset_refs_truncated`. `capture_record.asset_discovery` carries
discovery per-kind counts, the 500-record cap with truncation
count, hidden-scan counts and Not Detected reasons (cross-origin
stylesheet assets, possible closed shadow assets, pseudo-element
and hidden-subtree backgrounds). Store and service-worker
validation reject a `downloaded`/`downloadable` claim without a
download record, `restricted`/`missing` without error detail, a
licence note claiming more than unknown, a cross-origin record
without the hotlink flag, a destination suggesting the HTML
widget, a token-bearing asset URL, malformed
kind/status/classification values, duplicate ids, summary counts
that disagree with the records, and references (including CSS url
label `asset_id`s) resolving to no record. The Group H manifest
(`buildManifest`/`buildManifestCsv` in the pure core) is a
deterministic export shape beside the Blueprint, not a Blueprint
field: manifest version, source, capture id, generated-from
evidence, per-asset entries, excluded list, recomputed summary
counts and limitations; CSV mirrors the essentials one row per
asset. `checkReferenceResolution` proves every Blueprint and
prompt asset reference resolves to a manifest entry. Screenshot bytes
stay separate in IndexedDB and are never asset records.

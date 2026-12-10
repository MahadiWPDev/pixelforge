# PixelForge Phase 0 — Current-State Audit

**Date:** 10 December 2026
**Scope:** Phase 0 of the PixelForge Complete Plan v4 (section 30): audit the
existing extension at version 0.0.02, preserve verified work, separate real
Chrome validation from local/mock validation, and produce a prioritized gap
list against the v4 specification.
**Method:** every claim below was checked against the files in this
repository during the audit. Where a number is quoted, it was re-read from
the cited file at audit time, not copied from the plan or the README.

---

## 1. Headline findings

1. **Nothing in the extension has been verified in a real Chrome session.**
   All existing validation is local: `node --check` syntax passes and Node
   tests with fabricated Blueprints (run from throwaway scripts outside the
   repo; the repo has no `tests/` directory). The capture, responsive,
   high-fidelity, pill-bar and service-worker paths have never run in
   Chrome as far as any evidence in this repository shows. The v4 baseline
   statements in section 42 must therefore be read as "built and locally
   validated", not "working".
2. The core pipeline exists and is coherent: capture (content script) →
   Blueprint JSON → optional debugger passes (responsive, high-fidelity) →
   pack-powered mapper → Master Build Prompt v2. The WordPress send path
   also exists and is now labelled deferred (Phase 0 hygiene, v4
   section 39).
3. The biggest v1 gaps are on the output side, not the capture side: no
   separate Header/Footer guide files, no Asset Library or manifest, no
   evidence labels or per-property confidence, and the export does not
   follow the 19-part structure of section 15.
4. The Knowledge Pack is real, well-provenanced, and matches the section
   8.1 baseline numbers exactly, but it carries no version identifier of
   its own, and its per-widget profiles lack a few section 8.2 fields.
5. The manifest asks for more than the v4 minimum: `debugger` at install
   time and host permissions for all http/https sites (section 3 of this
   audit).

---

## 2. Module inventory

Validation key: **LV** = locally validated (syntax check and/or Node test
with fabricated data). **CV** = verified in real Chrome. **No module is
CV.** The pack-side render verification noted for the knowledge files is
validation of the Knowledge Pack data on its source site, not of this
extension in Chrome.

| File | What it does | Depends on | Status |
| --- | --- | --- | --- |
| `extension/manifest.json` | Manifest V3 definition: popup action, service worker, icons, permissions (`activeTab`, `scripting`, `storage`, `debugger`), host permissions for all http/https, version 0.0.2 / version_name 0.0.02. | — | LV (parses as JSON) |
| `extension/popup.html` / `popup.css` | Popup UI: Scan Website, Capture Page, Capture Section, Download Blueprint, Download Master Build Prompt, Send to WordPress (labelled deferred after Phase 0 hygiene), Show PixelForge Bar, High-fidelity toggle, WordPress settings fields (deferred path), Screenshot Compare area. | popup.js | LV |
| `extension/popup.js` (21,872 B) | Popup logic: injects and runs the capture modes in the active tab, runs the responsive pass and the high-fidelity pass after Capture Page, keeps the current Blueprint, downloads Blueprint JSON and the Master Prompt, posts the Blueprint to the frozen WordPress plugin (deferred path), injects the pill bar, wires screenshot marking and Compare. | capture.js, responsive.js, hifi.js, mapper.js, prompt-generator.js, compare.js, both knowledge files | LV |
| `extension/background/service-worker.js` (6,087 B) | Stores Blueprints from the section picker and the pill bar in `chrome.storage.local` (`pf_last_capture`, `pf_last_capture_error`), sets the action badge, injects the capture engine and the prompt stack on pill requests (`PF_ENSURE_CAPTURE`, `PF_INJECT_PROMPT_STACK`), runs the breakpoint pass for the pill bar (`PF_RUN_BREAKPOINTS`, via importScripts of responsive.js and the knowledge loader). | responsive.js, knowledge files | LV |
| `extension/content/capture.js` (30,795 B) | Capture engine injected into the page. Modes: `scan` (light summary), `capture` (full Blueprint, schema_version "1.0"), `measure` (per-width root measurement for the responsive pass), `pick` (click-to-pick section overlay), `hifi-tag` / `hifi-untag` (element tagging for the CDP pass). Controlled auto-scroll, DOM walk with caps (5,000 elements, depth 14), computed styles, `::before`/`::after` capture, rule-based section/component classification with numeric confidence, header/footer routed to dedicated Blueprint records, form structure capture (never values), design-token extraction, Blueprint assembly. | — (page context) | LV |
| `extension/responsive.js` (7,033 B) | Shared multi-breakpoint pass: attaches `chrome.debugger`, emulates widths 1440, 1366, 1200, 1024, 880, 768, 600, 480, 375, 360, re-measures section/header/footer roots per width, merges differences into Elementor device modes (laptop, tablet_extra, tablet, mobile_extra, mobile), always restores the viewport and detaches. Used by popup.js and by the service worker (importScripts). | capture.js `measure` mode | LV |
| `extension/hifi.js` (13,738 B) | Optional high-fidelity CDP pass (popup context, behind the High-fidelity toggle): `CSS.getMatchedStylesForNode` for matched author rules with exact units plus `::before`/`::after`, `CSS.forcePseudoState` for hover/focus with guaranteed release, animation evidence (computed animation/transition, `data-aos`, GSAP presence). Caps: depth 5, 120 nodes. Failures degrade to the base capture with a limitation note. | capture.js tagging modes | LV |
| `extension/mapper.js` (41,640 B) | Knowledge-Pack mapper and Custom CSS gap engine: validates the capture's widget choice against PF_PACK (blacklisted or missing widgets fall back to the nearest whitelisted alternative or a container pattern, with the fallback recorded), assigns captured properties only to native controls that exist in the widget's pack control list (responsive values with Elementor device suffixes), and converts the rest into gap CSS blocks scoped with `selector` per the widget's `advanced_selector_target`. Uses PF_KNOWLEDGE only for exact inner CSS classes and menu paths of core widgets. | PF_PACK, PF_KNOWLEDGE | LV (Node tests with fabricated Blueprints in earlier builds; not re-run in this audit) |
| `extension/prompt-generator.js` (25,230 B) | Master Build Prompt v2 generator: global setup part, header and footer as separate collapsible (`<details>`) parts inside the one document, body sections with hierarchy, container setup and per-device tables, per-widget blocks (widget and Elementor location, why chosen, capability, known limits, native settings per breakpoint, gap CSS with the limitation it covers), form build detail, final limitations and QA checklist part. Sanitizes em/en dashes out of the output. | mapper.js, PF_PACK | LV (same Node-test basis as mapper) |
| `extension/compare.js` (4,512 B) | Simple Phase 0 screenshot compare: downscales `captureVisibleTab` screenshots to max 800 px wide for storage, normalizes two marked screenshots to a common size (top aligned, cropped to the smaller height), counts mismatched pixels (RGB channel-sum threshold 32) and returns a percentage plus a plain verdict. Deliberately not the section 25 QA workflow. | popup.js | LV |
| `extension/knowledge/elementor-knowledge.js` (65,367 B) | Hand-written core knowledge base (`PF_KNOWLEDGE`): Elementor breakpoints and the Additional Custom Breakpoints feature, the flex container model, per-widget settings inventories for the core widgets the mapper can emit, real output HTML classes, menu paths, native limits and CSS fallback approaches, platform rules (`selector` keyword, responsive suffixes). | — | LV |
| `extension/knowledge/pack-knowledge.js` + `pack-widgets-N.js` | GENERATED by `tools/distill-knowledge.js` from `knowledge-pack/`. Loader carries core data (provenance, blacklist, counts, container stack, shared Advanced stack, breakpoint model, style-system essentials) and a widget index without controls; chunk files append the full widget records. Runtime totals verified in Node at audit time: 130 widget entries (58 free, 71 Pro, 1 blacklisted record for `html` with empty controls), 10,664 widget controls, 454 container controls, 295 shared Advanced controls. Six entries legitimately have no controls of their own: `common-base`, `common`, `common-optimized` (shared stacks), `inner-section` (legacy), `global` (proxy widget), `html` (blacklisted). Before this Phase 0 pass this was a single 1,385,773-byte file that could not be synced to GitHub through the file API (single-argument limit about 128 KB) and was missing from the GitHub repo; the loader + chunks layout fixes that (see the Phase 0 report for chunk sizes). | knowledge-pack/ | LV (Node load test, Phase 0 item B6) |
| `extension/pill/pill.js` (12,150 B) / `pill-ui.css` (2,714 B) | In-page floating pill bar (shadow DOM, draggable, close button): Scan Section, Scan Full Page, Breakpoints, Export Master Prompt. Talks to the service worker for injection, the breakpoint pass and prompt-stack loading; loads no knowledge files itself. | service worker, capture.js, prompt stack | LV |
| `extension/icons/icon{16,32,48,128}.png` | Toolbar icons (gold "P" on navy). Present locally; historically not synced to GitHub (binary files). | — | n/a |
| `extension/README.md` | User/developer documentation for the extension. | — | Reviewed in this audit |
| `tools/distill-knowledge.js` | Build-time distiller: reads `knowledge-pack/` and generates the runtime knowledge files above. Drops control defaults/options/ranges/conditions on purpose (mapping needs id, tab, type, selector and responsive flags only). | knowledge-pack/ | LV |

Not present in the repo: a `tests/` directory, test fixtures, JSON schemas
(v4 section 28 suggests `schemas/` and `tests/`), and any Chrome session
evidence (screenshots, session notes) for the extension itself.

---

## 3. Knowledge Pack provenance and versioning (v4 section 8)

### 3.1 Provenance (from `knowledge-pack/meta.json`, re-read at audit time)

- Dumped 2026-12-10T07:48:39Z from the live runtime of
  **https://www.globaltransport.info** via Novamira execute-php in an admin
  context. No staging copy existed; the only write to that site was one
  unpublished draft page (id 449) used for render samples, permanently
  deleted afterwards (its CSS file and postmeta confirmed removed; the
  gallery data survives in `samples/gallery-data.json`).
- Baseline environment: WordPress 7.2, PHP 8.3.37, theme Hello Elementor
  Child 2.0.0, Elementor 4.4.3, Elementor Pro 4.4.2, Kit id 4.
- Pro Advanced controls (Custom CSS, Motion Effects, Transform,
  Attributes, Sticky) were present in the stacks on this route, so the
  editor-context fallback was not needed.
- The source site had the `e_atomic_elements` experiment ACTIVE (the
  Elementor 4.4 default) and the 23 atomic widgets registered, while every
  build on the site is classic. The pack records this honestly in
  `meta.json`; the whitelist excludes the atomic widgets.
- Enrichment (2026-12-10): behaviour notes for all 84 Pro widgets were
  completed or corrected by studying the Elementor Pro 4.4.2 source
  supplied by the owner. Facts only (class names, method names, setting
  keys, selector strings, CSS classes); no plugin source code is in the
  pack. 35 widgets moved from partial to full behaviour coverage; 8
  corrections are logged in `meta.json`.
- Behaviour notes were checked against real default renders produced on
  the source site (`knowledge-pack/behaviour-verification.json`,
  `samples/html/`). That validates the pack data against its own source
  environment, not against any other target site.

### 3.2 Inventory vs section 8.1 baseline (verified against the files)

| Section 8.1 fact | Pack value at audit time | Match |
| --- | --- | --- |
| 153 total widgets | `widgets-index.json`: 153 (69 free, 84 Pro); 153 files in `widgets/` | Yes |
| 130 Classic whitelist | `whitelist.json`: count 130, 130 entries | Yes |
| 23 Atomic excluded | `whitelist.json`: `excluded_atomic` 23 | Yes |
| 48,665 control entries incl. shared stacks | index `total_controls`: 48,665 | Yes |
| 10,961 unique controls | `meta.json` counts: `total_controls_unique` 10,961 | Yes |
| 16 group-control types, 2,286 fields | `meta.json` `group_control_types` lists 16 types; index `total_group_control_fields` 2,286 | Yes |
| Shared Advanced stack | `advanced-shared.json`: 295 controls | Yes |
| Container stack | `container.json`: 454 controls | Yes |
| Behaviour coverage | index: 130 full, 23 partial | Recorded |
| Breakpoints of the source env | `breakpoints.json`: mobile 767 and tablet 1024 enabled; values recorded for all six modes (767, 880, 1024, 1200, 1366, 2400) | Yes |

### 3.3 Versioning gaps vs section 8.2

- **No pack version identifier.** The pack has `meta.generated_at` and an
  enrichment record, but no version or schema field of its own. The
  distilled runtime file stamps `version: "0.0.02"` (the extension
  version) onto the pack data, conflating pack version with extension
  version. Section 8.2 expects each profile to carry the Elementor/Pro
  version observed; today that exists only at pack level in `meta.json`.
- Per-widget profiles are strong on: name, title, categories, free/Pro,
  icon, keywords, PHP class, editor type, full control list,
  `advanced_selector_target`, runtime script/style dependencies, behaviour
  (how it works, render structure, settings behaviour, limitations,
  dependencies, verification evidence, verified-by-render flag) and render
  samples (`samples/html/`).
- Missing or only implicit per widget: availability status (implied by
  whitelist membership), last validation date (pack-level dates only),
  known-bugs field, recommended CSS fallback patterns (these live in the
  extension's hand-written knowledge base and `style-system.json`, not in
  the per-widget pack files), third-party classification (no third-party
  widgets exist in this environment).
- The pack is a single-environment snapshot. Section 8.1 is explicit that
  these are baseline facts from that environment, not universal constants;
  nothing in the extension currently revalidates them against a target
  site (see gap G8).

---

## 4. Permissions audit (v4 sections 26, 27, 29)

Manifest (`extension/manifest.json`): Manifest V3; permissions
`activeTab`, `scripting`, `storage`, `debugger`; host_permissions
`http://*/*` and `https://*/*`.

| Permission | Actual consumers in code | Verdict |
| --- | --- | --- |
| `activeTab` | All capture flows are user-gesture initiated from the popup or the action; injection targets the active tab. | Matches section 26 (prefer activeTab, user-initiated). Keep. |
| `scripting` | `popup.js` and `service-worker.js` (`chrome.scripting.executeScript`) inject capture.js, the pill bar and the prompt stack. | Required by the design. Keep. |
| `storage` | Blueprint (`pf_last_capture`), capture error, marked screenshots (`pf_shot_source`, `pf_shot_clone`), settings (`pf_wp_url`, `pf_wp_token`, `pf_hifi`). | Required, but see retention flag below. |
| `debugger` | `responsive.js` (viewport emulation ladder) and `hifi.js` (CDP DOM/CSS: matched styles, forced pseudo-states). Orchestrated from popup.js and the service worker. | **Broader than v4 intends.** See flag 1. |
| host_permissions (all http/https) | `captureVisibleTab` flows, `fetch` POST to the user-configured WordPress URL (deferred path), and convenience injection. The v1 capture flows are activeTab + scripting based and are gesture-initiated. | **Broader than the section 26 minimum.** See flag 2. |

**Flag 1 — debugger is an install-time permission, and standard capture
uses it.** Section 29 frames CDP as an optional high-fidelity path, and
section 26 asks for the minimum permissions with debugger as an explicit
optional mode. In the current build the `debugger` permission is requested
from every user at install, and the standard Capture Page flow attaches
the debugger for the responsive pass (only the extra hifi pass is behind
a UI toggle). Mitigations present in code: the capture degrades gracefully
with a limitation note when attach fails, the viewport is always restored,
and the debugger is always detached, including on errors. The gap is the
permission model, not the runtime behaviour. Closing it (optional
permissions, requested at first use) belongs to Phase 8's permission
review, or to Phase 1/2 when the capture paths are rebuilt.

**Flag 2 — all-sites host permissions.** With `activeTab` + `scripting`,
the v1 flows work per user gesture. The all-sites grant mainly serves the
deferred WordPress send (an arbitrary user-entered URL) and screenshot
convenience. It should be re-justified or narrowed when the permission
review happens.

**Flag 3 — retention.** Captured Blueprints and marked screenshots persist
in `chrome.storage.local` until overwritten; there is no expiry or clear
control. Section 26: do not persist page content longer than necessary
without user action. Storage happens as part of user-initiated capture,
but retention is indefinite. Minor.

**Flag 4 — message validation.** The service worker dispatches on a fixed
set of message types, but message payloads (whole Blueprint objects) are
stored without schema validation. Section 26 asks for validated message
schemas. Partial.

**Privacy (section 27): implemented.** capture.js never reads input
values, password data, cookies, tokens or hidden field contents (hidden
fields are skipped entirely); form capture records type, name, label,
placeholder, required flag and width only. No data leaves the browser in
v1 flows; the only network send is the deferred WordPress path to a
user-entered URL with a user-entered token (the token is stored in
`chrome.storage.local`, plaintext, local only).

---

## 5. Gap list against the v4 specification (prioritized)

Status key: **Present** (implemented and locally validated), **Partial**
(some of the requirement exists), **Missing** (not implemented).
Priorities: **P0** blocks the section 40 acceptance demonstrations,
**P1** needed for v1 quality, **P2** can follow.

| # | v4 section | Requirement | Status | What exists today (evidence) | Closing phase | Priority |
| --- | --- | --- | --- | --- | --- | --- |
| G1 | 3.2, 15.05 | Header Builder Guide as a separate, independently usable export file | Missing | The header is a collapsible `<details>` part inside the single Master Build Prompt (prompt-generator.js headerBlock). No standalone file is produced, and several 3.2 analysis items (logo intrinsic dimensions, dropdown/mega-menu state captures, keyboard behaviour) are not captured. | 6 | P0 |
| G2 | 3.3 | Footer Builder Guide as a separate export file | Missing | Same pattern as G1: a collapsible part inside the one prompt (footerBlock). No standalone file. | 6 | P0 |
| G3 | 3.4, 20, 21, 22 | Asset Library with records, download statuses, downloads and a manifest export | Missing | capture.js collects a flat deduplicated list: `{type: image, url, alt}`, video URLs, background-image URLs, font family names. No asset IDs, no intrinsic/rendered dimensions, no srcset variants, no MIME/file size, no usage-location linking, no download or bulk download, no statuses (downloadable/downloaded/restricted/...), no manifest. The prompt generator never references assets at all (zero matches for "asset" in prompt-generator.js). | 5 | P0 |
| G4 | 15 | Main Page export follows the 19-part structure (01-19) | Partial | Current parts: Global setup, Header, Page sections, Footer, Limitations and QA. Present in substance: 06 (sections), 07 (hierarchy, per section rather than one tree), 08 (widget blocks, strong), 19 (checklist). Folded into per-widget blocks instead of standing as parts: 03, 09, 10, 11, 13, 14, 16. Missing entirely: 12 (asset mapping), 17 (screenshot references). 01 lacks screenshot references and source-type detection; 04 lacks authored breakpoints and change ranges; 18 lacks evidence labels and per-section confidence. | 6 | P0 |
| G5 | 17, 18 | Evidence labels (Source / Measured / Inferred / Not Detected) and per-component/property confidence | Missing | Zero evidence tagging in mapper.js and prompt-generator.js (no matches for "evidence"). The only confidence in the system is the capture classifier's heuristic numbers (0.5 to 0.98) on sections/components, surfaced as one "detection confidence" line per section. No per-property confidence, no Not Detected labelling of values. | 1 (labels at capture), surfaced in 6 | P0 |
| G6 | 6 | Screenshot engine: full-page, viewport, section, header/footer, state and responsive-width screenshots, with normalization (6.3) | Partial | Only manual visible-tab screenshots for the compare feature (popup.js captureVisibleTab, downscaled to 800 px, stored). No capture-time screenshots of any type, no section crops, no state captures, no screenshots inside exports, no normalization records (font/image load status, animation handling, overlay recording). compare.js is a primitive relative of the section 25 future workflow, not of section 6. | 1 (capture + fallback), states/widths in 2 and 6 | P0 |
| G7 | 23 | Versioned Blueprint data model with the section 23 top-level and component fields | Partial | Present top-level: `schema_version` ("1.0"), `capture_id`, `source`, `viewports`, `design_tokens`, `assets`, `header`, `footer`, `pages[0].sections`, `limitations`; plus `responsive_capture` and `hifi_capture` when those passes run. Missing top-level: `capture_environment`, `page_geometry`, `fonts` (fonts exist only as asset entries), `interactions`, `elementor_environment`, `elementor_knowledge_version`, `mapping_decisions`, `css_translations`, `screenshots`, `confidence_summary`, `exports`. Component records have stable capture-local id, parent_id, bbox, a computed-styles bag, classifier confidence and an `elementor_mapping` hint; missing: box-model split as first-class fields, authored styles unless hifi ran, per-component asset references (assets are global, unlinked), evidence labels, native-controls-used and CSS-gap records (those exist only inside the generated prompt text, not in the data model). Raw evidence and derived decisions are therefore not cleanly separated as section 23 requires. | 1 (fields), mapping/CSS fields land in 3 and 4 | P1 |
| G8 | 8.3 | Target environment detection, or ask-and-label fallback | Missing | Nothing detects the destination Elementor/Pro version, widget registry, experiments or breakpoints, and the export never asks the user to confirm them or labels capabilities unverified. The prompt's breakpoint step recites the baseline pack values as the target values. PF_PACK records the source environment in `generated_from`, but the prompt does not surface it as "baseline, unverified for your target". | 3 | P1 |
| G9 | 7.1, 7.2, 7.3, 7.4 | Configurable test ladder, layout-change detection, breakpoint discovery (bounded vs confirmed thresholds), target mapping | Partial | responsive.js uses a fixed 10-width ladder (1440, 1366, 1200, 1024, 880, 768, 600, 480, 375, 360): not configurable, and different from the 7.1 ladder (no 2400, 1920, 1600, 1280, 430, 390, 320). Only section/header/footer roots are measured. The per-mode diff merge is a coarse form of change observation, but there is no authored media-query discovery, no change-range reporting (last width before / first width after), and no bounded-vs-confirmed threshold language; the prompt instead instructs setting the baseline breakpoint values on the target (see G8). | 2 | P1 |
| G10 | 9 | CSS translation pipeline incl. step 11 validation and unsafe-rule filtering; 9.4 placement fields | Partial | mapper.js implements steps 1-10 for its covered gap kinds (gradient text, multi-layer shadows, elliptical radius, backdrop-filter, clip-path, pseudo decorations, clamp() values from hifi, hover/focus, AOS to Motion Effects mapping, GSAP flagged). Selector rewriting follows `advanced_selector_target`, and core-widget inner classes come from the hand-written knowledge base. Missing: a validation pass that checks generated selectors against the widget's known render structure for all widgets (only core widgets have hand-written inner classes), unsafe-rule filtering/sanitization of captured declarations, and parts of the 9.4 placement record (hierarchy path and "left to native controls" notes are inconsistent). | 4 | P1 |
| G11 | 24, 25 | QA checklists as self-validation (capture, measurement, mapping, export QA) | Partial | The prompt ends with a builder-facing checklist (equivalent to export item 19). The four section 24 QA families are not implemented as checks on PixelForge's own output; nothing verifies, for example, that every recommended widget exists in the pack at export time (the mapper validates choices, but there is no export QA pass) or that asset references resolve. compare.js is a manual viewport pixel compare, a small primitive toward section 25's guided comparison, which is future work. | 6 (export QA content), 8 (automated checks) | P1 |
| G12 | 26, 29 | Minimum-permission model; debugger as optional permission | Partial | See section 4, flags 1-4: install-time `debugger`, all-sites host permissions, indefinite local retention, unvalidated message payloads. Runtime behaviour (degrade, restore, detach) already matches section 29's handling requirements. | 8 (permission review); revisit in 1/2 when capture paths change | P1 |
| G13 | 8.2 | Versioned widget profiles and pack versioning | Partial | See section 3.3: no pack version/schema id, per-widget version and validation-date fields missing, CSS fallback patterns live outside the pack widget files. Profile content otherwise exceeds the baseline (full controls, behaviour, render samples). | 3 | P1 |
| G14 | 5 | Deep Capture Foundation completeness (5.5 per-section schema, 5.6 component-level capture) | Partial | The foundation exists (DOM, computed styles, geometry, pseudo-elements in base capture). Gaps: authored CSS only when the hifi pass runs; section records are thin (id, type, confidence, mapping hint, bbox, component count, root) against the richer 5.5 schema; component capture does not record layout reasoning (why a parent is a row/column/grid) beyond raw styles. | 1 | P1 |
| G15 | 4.3 | Results workspace to inspect captures before export | Missing | The popup shows a short summary block and status line only. There is no workspace to review sections, tokens, assets or mapping decisions before exporting. | 6 | P2 |
| G16 | 10, 11, 12, 13 | Design-system depth in exports (buttons, icon style, dedicated background / border / shadow analysis) | Partial | Blueprint design_tokens cover colors, typography, radius and shadows (frequency-ranked), but the prompt emits only colors and fonts; radius/shadow tokens, button and icon-style tokens, and dedicated background/pattern and border/radius/shadow parts (export items 10 and 11) are not produced. Per-element values do appear inside widget blocks and gap CSS. | 1 (extraction), 6 (export) | P2 |
| G17 | 14 | Interaction inspection beyond hover/focus | Partial | Hifi captures hover/focus computed values and animation evidence; the header part notes sticky behaviour. Not captured: click/open states (dropdowns, mobile menu, accordions in their open state), scroll-triggered states, keyboard behaviour. Undetected behaviours are not labelled Not Detected (see G5). | 1, states in 2 | P2 |
| G18 | 16 | Build instruction format with per-value evidence status | Partial | Section build order and per-widget blocks are actionable and values carry units, but values do not carry the evidence status section 16 requires (depends on G5). | 6 | P2 |
| G19 | 28 | Schemas and tests layout (`schemas/`, `tests/`) | Missing | Neither directory exists. Previous Node tests were throwaway scripts kept outside the repo, so the project has no repeatable in-repo test suite to re-run. | 8 (start with Phase 1 work) | P2 |

What is **not** a gap: privacy exclusions (section 27) are implemented in
capture.js; the native-first rule, the no-HTML-widget rule, scoped
`selector` CSS, editable-content-in-native-fields, and the
header/footer-as-separate-records model (sections 2 and 8.5) are all
reflected in the mapper and prompt generator as built.

---

## 6. Section 43 open questions: what the audit could answer

| # | Question (short form) | Audit finding |
| --- | --- | --- |
| 1 | Which capture methods work reliably across Chrome versions and long pages? | **Open.** No live Chrome testing exists. The code has mitigations (auto-scroll capped at 40 steps / 30 s, element and depth caps, graceful debugger failure), but reliability is unmeasured. Closes in Phase 7 real-site validation. |
| 2 | Which CDP features require debugger permission, and what is the best fallback? | **Partially answered by the code.** Debugger is used for exactly two things: viewport emulation (responsive.js) and CDP DOM/CSS reads (hifi.js: matched styles, pseudo-elements, forced pseudo-states). Fallbacks exist and are implemented: base capture without responsive data, computed styles without hifi, each with a limitation note. Whether these are the *best* fallbacks, and live attach reliability, remain untested. |
| 3 | How accurately can authored CSS be associated with individual DOM nodes? | **Partially answered.** hifi.js implements the association via `CSS.getMatchedStylesForNode` (including pseudo-elements) for roots and key children, capped at depth 5 / 120 nodes. Accuracy across stylesheets and media-query contexts has never been measured. Open. |
| 4 | How should section boundaries be detected without semantic markup? | **Partially answered.** Current approach: section roots are body children (or `main` children), then a rule-based classifier (landmarks, headings, repeated sibling patterns, class/id keywords) with a generic container fallback and a recorded confidence. Accuracy on non-semantic pages is unmeasured. Open. |
| 5 | Shadow DOM, iframes, cross-origin embeds? | **Not answered, and not handled.** capture.js walks light-DOM `children` only; there is no shadow-root traversal, no iframe handling, and no per-element Not Detected flag for unreachable shadow content. Open; Phase 1 must at least label it. |
| 6 | Which asset types can be downloaded under normal browser permissions? | **Open.** v1 has no asset download at all, so nothing has been tested. Phase 5 work. |
| 7 | How to detect the target Elementor version and widget registry without a companion plugin? | **Open.** Not implemented, and the section 8.3 fallback (ask the user to confirm, label unverified) is also not implemented (gap G8). Phase 3 must choose the approach. |
| 8 | Which parts of the Knowledge Pack can be validated from browser-visible evidence, and which need a target-site export? | **Partially answered.** The pack's behaviour notes were validated against live renders on the source site itself (`behaviour-verification.json`, `samples/html/`). No mechanism exists to validate pack claims against a *different* target site; that part is open and belongs with G8/G13 in Phase 3. |
| 9 | How to represent conflicting source rules in the export? | **Partially answered.** Hifi stores matched rules next to computed values, and the mapper prefers authored (hifi) values for gap CSS, but conflicts between rules are never labelled or explained in the export. Open; belongs to Phase 4 with the evidence work (G5). |
| 10 | How to normalize screenshots (animation, lazy loading) without altering the design? | **Partially answered.** Capture mitigates lazy loading with a controlled auto-scroll and dwell before measuring. Screenshots have no normalization at all: no font/image load recording, no animation freezing or recording, no seam handling (no stitching exists). Open; Phase 1 (with G6). |

None of the ten questions can honestly be marked solved yet. Questions 2,
3, 4, 8, 9 and 10 have partial, code-level answers; 1, 5, 6 and 7 are
fully open.

---

## 7. What Phase 0 changed alongside this audit

Per section 30 ("remove or defer code paths that assume automatic
WordPress building is part of v1") and section 39 (deferred features):

- The popup's Send to WordPress button and the WordPress URL / pairing
  token fields are now labelled as a deferred, frozen path (companion
  plugin frozen at 0.0.02). The working code and element IDs are
  unchanged; the Blueprint JSON download remains a current feature (it is
  the internal data model export).
- `extension/README.md` was aligned: the send flow is described as
  deferred wherever it appears, and the stale reference to the removed
  `prompt.js` file is gone.
- The generated runtime knowledge was split from one 1.38 MB file into a
  loader plus chunk files (each under 110 KB) so every file can sync to
  GitHub through the file API. All knowledge loaders (popup.html, service
  worker) were updated to load loader + chunks in order, and a Node smoke
  test confirms all 130 widget records arrive with their controls.

Everything else in this audit describes the code as found.

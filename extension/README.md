# PixelForge Chrome Extension

**Current release: 0.0.02**

PixelForge captures the visual design of any website in the browser and turns it into a **Master Build Prompt**: a structured, section by section Markdown document that a human or an AI follows inside Elementor to rebuild the page with native Flexbox containers, native widgets and scoped Custom CSS. The extension and its prompt are the whole product now. The WordPress companion plugin is **frozen at 0.0.02** and no longer developed; the Send to WordPress button still targets that frozen plugin for anyone who has it installed.

**Master rule:** for every element, PixelForge first tries Elementor and Elementor Pro native widget settings. Only where native settings cannot reach the source design does it fall back to a Custom CSS block for Advanced > Custom CSS. The Elementor HTML widget is never used and never recommended, because its content can only be edited by editing code. All content (text, images, links, placeholders) always lives in native editable fields; Custom CSS carries appearance only.

Version note: the project version is **0.0.02**. In `manifest.json` the display field `version_name` carries "0.0.02", while the numeric `version` field is "0.0.2" because Chrome only accepts plain dot-separated integers without leading zeros in the `version` field.

## What is new in this build (still version 0.0.02)

- **In-page floating pill bar.** The popup's **Show PixelForge Bar** button injects a floating pill bar into the active page (bottom center, draggable, close button, rendered in a shadow root so page CSS cannot break it). Its buttons mirror the popup capture modes: **Scan Section** (click-to-pick, ArrowUp expands to the parent element, ArrowDown shrinks), **Scan Full Page**, **Scan Header** / **Scan Footer** (auto-detected candidate), **Pick Header** / **Pick Footer** (you choose the element), **Cancel**, **Breakpoints** (the debugger breakpoint pass, run by the service worker against the stored Blueprint), **Clear Capture**, and **Export Master Prompt**. A controls summary above the buttons shows the page, mode, target, viewport and data categories before capture starts, and the status line reports progress. High-fidelity is a popup toggle; pill captures use the stored toggle state for the screenshot pass but do not run the matched-rules pass.
- **High-fidelity capture mode.** A new popup toggle. When on, Capture Page runs an extra CDP pass (DOM and CSS domains) over the section roots and their key children (headings, buttons, images, links, form fields; depth and node count capped): `CSS.getMatchedStylesForNode` records the matched author rules with exact units (%, vw, clamp()) plus ::before and ::after matched styles, `CSS.forcePseudoState` captures :hover and :focus computed values (every forced state is released again), and animation evidence (computed animation and transition properties, data-aos attributes, GSAP presence) is stored per component as `component.hifi`. Any CDP failure keeps the normal capture and adds a limitation note.
- **Knowledge-Pack powered mapping.** The mapper no longer relies on a small hand-written widget list. `tools/distill-knowledge.js` (repo root) distils the live Elementor Knowledge Pack (`knowledge-pack/`: 130 classic whitelisted widgets, 10,664 widget controls, the 454-control container stack and the 295-control shared Advanced stack) into a small knowledge loader (`knowledge/pack-knowledge.js`: core data plus a widget index) and a series of chunk files (`knowledge/pack-widgets-1.js`, `pack-widgets-2.js`, and so on, each under 110 KB) that carry the full widget records. The split exists because a single generated file was too large to sync to GitHub; every consumer loads the loader first, then all chunks in order (the loader records the exact list in `PF_PACK.knowledge_files`). At runtime the mapper validates every widget choice against that pack (a missing or blacklisted widget falls back to the nearest whitelisted alternative or a container, and the fallback is noted), assigns captured properties only to native controls that actually exist in the widget's pack control list (responsive values carry the Elementor device suffixes), and turns the rest into gap Custom CSS scoped with the `selector` keyword per the widget's `advanced_selector_target` flavour. The HTML widget exists in the pack data only as a flagged blacklist record and is never mapped.
- **Master Build Prompt v2.** The prompt generator was rebuilt on the mapper. Every widget block now states, in order: the widget and where it lives in Elementor, why it was chosen for that element, what it can do and its known limits (from the pack behaviour notes), the native settings with exact values per breakpoint, and the gap-filling Custom CSS with the limitation it covers. Gap CSS values come from the high-fidelity matched author rules when available, so exact authored units survive. Header and footer stay separate collapsible build parts; the form build detail, limitations and QA checklist close the document.
- **Multi-breakpoint capture.** After the normal page capture, PixelForge measures the page again at 10 viewport widths (1440, 1366, 1200, 1024, 880, 768, 600, 480, 375, 360) using Chrome debugger device emulation, and merges the differences into Elementor device modes (laptop, tablet extra, tablet, mobile extra, mobile) on each section, header and footer root. Raw per width measurements are kept in the Blueprint under `responsive_capture`. The pass lives in `responsive.js`, shared by the popup and the service worker.
- **Header and footer as separate Blueprint records.** The page header and footer no longer sit inside the normal section flow; they are stored as `blueprint.header` and `blueprint.footer`, because in Elementor they are built once as Theme Builder templates.
- **Screenshot engine (Phase 1 Group P).** Capture Page and Scan Header/Footer take a viewport screenshot at capture time, header/section/footer crops (scroll-and-crop with marked seams and sticky-header interference recorded, or CDP clip when High-fidelity is on), and a full-page CDP beyond-viewport shot only when High-fidelity is on; without it the full-page entry is honestly Not Detected and the section shots are the record. A normalization record waits for fonts/images within a timeout and records load failures, animation state (recorded, not frozen), carousel active slides and visible overlays; nothing on the source page is hidden except PixelForge's own UI, and that mask is recorded. Every failed shot is a Not Detected entry with a reason; the rest of the capture completes. Screenshot bytes and the Blueprint live in this extension's IndexedDB on this device (the Blueprint JSON carries metadata and references, not image bytes), with quota degradation to downscaled or metadata-only shots. **Clear Stored Capture** (popup and pill bar) deletes the stored Blueprint, screenshot bytes and compare marks; settings are kept. The manual Screenshot Compare below stays a separate, distinct tool.
- **Capture QA self-checks (Phase 1 Group R).** Every Blueprint carries a `capture_qa` record: 12 checks (requested area captured, viewport recorded, fonts/images load status, lazy sections reached or scroll cap noted, screenshot seams/missing areas, overlays recorded, privacy exclusions confirmed, geometry/bounding-box consistency, padding/margin/gap distinction, per-corner radii, unknowns labelled Not Detected), each `pass`, `fail` or `not-applicable`. The checks run at the end of capture and refresh after the screenshot, responsive and high-fidelity passes. Every failure also appears in the Blueprint limitations and confidence summary, and the popup summary shows the pass/fail counts, so a failed check cannot be hidden by an export.
- **Privacy hardening (Phase 1 Group Q).** Token-bearing URL query/fragment parameters and URL userinfo are stripped from every recorded URL (source, hrefs, assets, backgrounds, fonts, form actions), with counts in the Blueprint; ordinary parameters are kept. Visible email/phone text is kept as design content. Form values, hidden fields, password contents and autocomplete contents are never read. Capture makes no network calls; the deferred WordPress send is unchanged and user-initiated.
- **Elementor knowledge base.** `knowledge/elementor-knowledge.js` holds the hand-written core knowledge: breakpoints and the Additional Custom Breakpoints feature, the flex container model, exact inner CSS target classes and menu paths for the core widgets, and platform rules. The full 130-widget inventory now comes from the distilled pack (above).

## What is in this folder

| File | Purpose |
| --- | --- |
| `manifest.json` | Manifest V3 definition: popup, service worker, icons, permissions (`activeTab`, `scripting`, `storage`, `debugger`, plus http/https host access used by the deferred WordPress send path). The `debugger` permission powers the multi-breakpoint measurement passes and the high-fidelity CDP pass; Chrome shows a "PixelForge started debugging this browser" banner while they run, and the debugger is always detached when capture ends. No `web_accessible_resources`: the pill bar receives its stylesheet as text and renders it in a shadow root. |
| `popup.html` / `popup.css` | The popup interface: a pre-capture controls summary, Scan Website, Capture Page, Capture Section, Scan Header, Scan Footer, Pick Header, Pick Footer, Cancel Capture, Download Blueprint, Download Master Build Prompt (.md), Send to WordPress (deferred), Show PixelForge Bar, Clear Stored Capture, the High-fidelity toggle, the WordPress settings fields, and the Screenshot Compare area. No sidebar. |
| `popup.js` | Popup logic: runs captures in the active tab, runs the responsive and high-fidelity passes, keeps the current Blueprint, saves settings, downloads the Blueprint JSON and the Master Build Prompt, sends the Blueprint to the frozen WordPress plugin, injects the pill bar, and wires the screenshot marking and Compare buttons. |
| `responsive.js` | The shared multi-breakpoint pass (debugger emulation ladder, per mode diff merge). Used by the popup and by the service worker (for the pill bar's Breakpoints button). |
| `hifi.js` | The optional high-fidelity CDP pass: matched author rules, pseudo-element styles, forced hover and focus states, animation evidence. Popup context only. |
| `mapper.js` | The Knowledge-Pack mapper and Custom CSS gap engine: widget choice with whitelist validation, native control assignment (pack control lists, device suffixes), gap detection and gap CSS generation. |
| `prompt-generator.js` | The Master Build Prompt v2 generator: mapping plan in, structured Markdown out (global setup, header and footer as separate collapsible parts, sections with container hierarchy, per widget blocks with capability, limits, native settings and gap CSS, form detail, limitations, QA checklist). |
| `knowledge/pack-knowledge.js` + `knowledge/pack-widgets-N.js` | GENERATED by `tools/distill-knowledge.js` from `knowledge-pack/`. The loader (`pack-knowledge.js`) carries the core data: provenance, the container stack, the shared Advanced stack summary, the breakpoint model, the style-system essentials, and a widget index without controls. The chunk files (`pack-widgets-1.js` onwards, each under 110 KB) append the full records for the 130 classic whitelisted widgets: minimal control lists (id, tab, type, selector and responsive flags), capability summaries and limitations from the pack behaviour notes. Load order matters: loader first, then every chunk in numeric order. Do not edit by hand; regenerate with `node tools/distill-knowledge.js`. |
| `knowledge/elementor-knowledge.js` | The hand-written core knowledge base: breakpoints, container model, exact inner CSS target classes and menu paths for the core widgets, native limits and CSS fallback approaches. |
| `pill/pill.js` / `pill/pill-ui.css` | The in-page floating pill bar (shadow DOM, draggable) and its stylesheet, injected programmatically by the popup or the service worker. |
| `compare.js` | The simple Phase 0 screenshot compare: downscales screenshots for storage and computes the pixel mismatch percentage between a marked Source and Clone screenshot. A separate manual tool, distinct from the Group P screenshot engine. |
| `screenshots.js` | The Group P screenshot engine: viewport/header/section/footer/full-page shots, scroll-and-crop stitching with seams, CDP clip/beyond-viewport when high-fidelity is on, normalization record, quota degradation, Not Detected failure entries. |
| `capture-store.js` | IndexedDB storage for the Blueprint and screenshot bytes, chrome.storage.local fallback for small Blueprints, retention pruning and the clear-capture control. |
| `privacy.js` | The D5 URL policy: strips token-bearing parameters and userinfo from recorded URLs. `content/capture.js` carries an identical copy. |
| `capture-qa.js` | The Group R capture/measurement QA self-checks over a Blueprint (pure functions, no page or Chrome access). `content/capture.js` carries an identical copy; the screenshot, responsive and high-fidelity merges refresh the checks after they run. |
| `content/capture.js` | The capture engine injected into the page: auto-scroll, DOM walk, computed styles, section detection and classification, header and footer routing into their own Blueprint records, per root responsive measurement (`measure` mode), form structure capture, Blueprint assembly, the click-to-pick section picker, and the high-fidelity element tagging modes (`hifi-tag` / `hifi-untag`). |
| `background/service-worker.js` | Receives Blueprints from the section picker and the pill bar, runs the screenshot pass for that tab and stores Blueprint plus screenshot bytes in IndexedDB; injects the capture engine and the prompt stack on pill requests; runs the breakpoint pass and the clear-capture control for the pill bar. |
| `icons/` | Extension icons, a gold "P" on a navy rounded square. |

## Load the extension (unpacked)

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension` folder.
4. Pin PixelForge from the extensions menu so its icon sits in the toolbar.

To update after a new release, replace the folder contents and click the reload icon on the PixelForge card in `chrome://extensions`.

## Capture modes and evidence labels

Capture modes, all user-started, all observing the page as you left it (the only page movement is the controlled auto-scroll for lazy loading, with your scroll position restored afterwards; nothing is clicked, submitted or logged into):

- **Scan Website** (popup): a quick inventory, no Blueprint.
- **Capture Page** (popup) / **Scan Full Page** (pill bar): the full Blueprint, then screenshots, then the responsive breakpoint pass, then the high-fidelity pass when its toggle is on. Each step reports progress in the status line, can be cancelled with **Cancel Capture** / **Cancel**, and degrades with a limitation note instead of failing the capture. A cancelled capture is stored explicitly as partial/cancelled, never as complete.
- **Capture Section** (popup) / **Scan Section** (pill bar): click-to-pick one element subtree. ArrowUp or `+` expands the candidate to its parent, ArrowDown or `-` shrinks back, Enter or click captures, Esc cancels.
- **Scan Header** / **Scan Footer**: captures the auto-detected header/footer candidate. If none is detected, the Blueprint says Not Detected and nothing is guessed. **Pick Header** / **Pick Footer** let you choose the element yourself; that choice is recorded as user-selected evidence.

Every captured value group carries an evidence label: **Source** (read from the page source: DOM attributes, text, authored CSS rules, inline styles), **Measured** (computed styles and geometry at the recorded viewport, screenshots), **Inferred** (rule-based classification, layout reasoning, token roles), or **Not Detected** (sought but unavailable, always with a reason: hidden elements, caps hit, cross-origin iframe interiors, failed screenshots, authored rules when high-fidelity is off). Confidence levels are High / Medium / Low / Not Detected, aggregated in `confidence_summary`. Computed pixel values are never presented as authored declarations.

Screenshot parity note: Capture Page, Scan Header/Footer and the pill bar's Scan Full Page / Scan Header / Scan Footer take the viewport screenshot before the base capture scrolls the page (the pill bar asks the service worker to take it). Picker captures (Capture Section, Scan Section, Pick Header/Footer) have no pre-scroll viewport shot in either UI, because the element is chosen by clicking after the popup closes; their viewport shot is taken after the scroll position is restored. That is the one remaining screenshot difference between the picker path and the button paths, and the shot's `captured_at` time in the Blueprint shows which happened.

**High-fidelity capture** (popup toggle, off by default) means one extra opt-in debugger pass: matched authored CSS rules with exact units (`%`, `vw`, `clamp()`), media-query context and rule origin, pseudo-element rules, and forced hover/focus/active values that are always released afterwards. Chrome shows its standard debugging banner while it runs. With the toggle off, authored rules are labelled Not Detected and the Blueprint works from computed styles plus inline style attributes. Standard capture never needs the debugger for its base evidence; the responsive breakpoint pass and CDP full-page screenshot are the other debugger uses, and each degrades with a limitation when the debugger cannot attach.

**Validation status, honestly:** this build is locally verified only (LV: syntax checks and 193 Node tests over fabricated pages and fake Chrome harnesses). It is **not Chrome-verified** (not CV): no capture mode, screenshot, debugger pass, storage round-trip or popup/pill rendering has been confirmed in a real Chrome session yet. The owner-run checklist in `docs/chrome-validation-protocol.md` is the step that changes that, per module, with dated evidence in `docs/validation-status.md`.

## The capture flow

### 1. Scan Website

Open any http or https page and click **Scan Website**. PixelForge takes a quick inventory without a full capture: page title, how many top-level sections it detects, and counts of headings, images, videos, forms, links and buttons, plus the current viewport size. Use it to sanity check a page before capturing.

### 2. Capture Page

Click **Capture Page**. PixelForge first performs a controlled auto-scroll through the whole page (stepping by viewport height, with a capped number of steps and total time) so lazy-loaded images and scroll-revealed content appear, then scrolls back to the top. It then walks the rendered DOM and records, for every visible element:

- tag, semantic role guess, class names, its own text (trimmed and capped), link destination, image source and alt text
- bounding box in page coordinates
- computed styles for layout, spacing, flex, background, typography, borders, radius, shadow, object fit/position, opacity, z-index, overflow and transform
- `::before` / `::after` pseudo-element content and colors when present

Elements are grouped into sections (header, main blocks, footer and other top-level blocks) and classified with a confidence score: hero, heading, text, image, video, button, card group, form, FAQ/accordion, nav, header, footer, list, or a generic container fallback. Each component carries an `elementor_mapping` hint for the WordPress side.

Forms are captured as structure only: field type, name, findable label text, placeholder, required flag and width as a percentage of the form, plus the submit button text. **Input values are never read, password fields never yield data, and hidden fields are skipped entirely** because they can carry tokens.

The result is a Blueprint JSON matching the project data contract: `schema_version` "1.0", a unique `capture_id`, `source` (URL and title), `viewports`, frequency-ranked `design_tokens` (colors, typography, radius, shadows), a deduplicated `assets` list (images, videos, font families), `pages[0]` with the captured body `sections`, and dedicated `header` and `footer` records when those elements are detected (they are Theme Builder templates in Elementor, not page sections). If no header or footer is found, the Blueprint carries a limitation note saying so.

After the base capture, PixelForge attaches the Chrome debugger and re-measures every section, header and footer root at widths 1440, 1366, 1200, 1024, 880, 768, 600, 480, 375 and 360. Chrome shows a debugging banner during these passes; that is expected. The differences are merged as `responsive` data per root component: the desktop capture stays the base, and each Elementor device mode (laptop from the 1366 pass, tablet extra from 1200, tablet from 1024, mobile extra from 880, mobile from 375) stores only the properties that changed compared with the next wider mode (width, height, padding and margin per side, gap, flex direction, font size, line height, text align, display, border radius). The raw measurements per width are kept under `responsive_capture`. The original viewport is restored and the debugger detached when the passes finish, including when something fails. If the debugger cannot attach (for example because DevTools is open on that tab), the capture still succeeds with the current viewport only, and the Blueprint limitations say the responsive capture was skipped.

If the **High-fidelity capture** toggle is on, a second debugger pass follows: the capture engine tags the section roots and their key children with a temporary attribute, and the pass reads each tagged node through the CDP DOM and CSS domains. Matched author rules are stored with their declared values, so the original units (%, vw, `clamp()`, `calc()`) survive next to the computed pixels; ::before and ::after matched styles come from the same call. For interactive elements the pass forces the :hover state (and :focus where relevant) with `CSS.forcePseudoState`, records the differing computed values, and always clears the forced state again. Animation evidence (computed animation and transition properties, `data-aos` attributes, whether GSAP is loaded) is stored per component as `component.hifi`. Depth (5) and node count (120) are capped; elements that fail to read keep their computed styles and the Blueprint notes the count.

### 3. Capture Section

Click **Capture Section**, then click any element on the page (ArrowUp expands the candidate to its parent, ArrowDown shrinks it). Only that element's subtree is captured, as a single section in its own Blueprint. Press Esc to cancel. Because Chrome closes the popup as soon as you click the page, the picker hands the Blueprint to the service worker, which stores it; reopen PixelForge and the Blueprint is loaded and ready to download or send. A small badge on the extension icon marks a stored section capture.

### 4. The in-page pill bar

Click **Show PixelForge Bar** in the popup and a floating pill bar appears at the bottom center of the page. Drag it by its brand handle; close it with the x button. It runs the same capture paths as the popup without reopening the popup:

- **Scan Section** arms the click-to-pick capture; the picked section is stored as the current Blueprint.
- **Scan Full Page** runs the full capture plus the screenshot pass (run Breakpoints next for responsive data) and stores the Blueprint.
- **Scan Header** / **Scan Footer** capture the auto-detected candidate; **Pick Header** / **Pick Footer** let you click the element yourself.
- **Cancel** cancels the running capture or pass; the result is stored explicitly partial.
- **Breakpoints** runs the debugger breakpoint pass against the stored Blueprint and merges the device mode differences into it; the status line lists the measured widths.
- **Clear Capture** deletes the stored Blueprint, screenshot bytes and compare marks; settings are kept.
- **Export Master Prompt** builds the Master Build Prompt from the latest stored capture and downloads `pixelforge-master-prompt.md`.

### 5. Download or send

- **Download Blueprint** saves the current Blueprint as `pixelforge-blueprint-<capture_id>.json`.
- **Download Master Build Prompt (.md)** generates the Master Build Prompt v2 from the current Blueprint and saves it as `pixelforge-prompt.md`. Follow it inside Elementor yourself, or hand it to an AI builder. Structure: Part 1 global setup (page template, the exact breakpoint values to enable and set, Kit global colors and fonts from the captured design tokens), the header as its own collapsible part when captured (structure, logo, menu, icons, sticky and mobile behaviour, mega menu approach, per device values, its Custom CSS), the body sections in order (container hierarchy, container setup with a per device values table, then every element in order), the form build detail, the footer as its own collapsible part when captured, and a final limitations and QA part. Every element block states the chosen widget and where it lives in Elementor, why it was chosen, what the widget can do and its known limits (from the Knowledge Pack behaviour notes), the native settings with exact values per breakpoint (setting keys carry their device suffixes), and a Custom CSS block only where a native limit is hit, with the limitation it covers. Every Custom CSS block is generated from the captured values of that element (from the high-fidelity matched author rules when that pass ran) and is scoped with the `selector` keyword, aimed per the widget's Advanced stack flavour and its real inner classes.
- **Send to WordPress (deferred, not part of v1)** posts it to your site (see pairing below). WordPress building is deferred under plan v4 section 39; the companion plugin is frozen at 0.0.02, and this button exists only for sites that already run it.

### 6. Screenshot Compare (simple, Phase 0)

A quick visual sanity check between the original page and the rebuilt clone. This manual compare is a separate, distinct tool from the Group P screenshot engine that runs during capture: it does not claim guided section comparison, and its marks are stored separately (and deleted by Clear Stored Capture).

1. Open the original page, scroll to the part you want to check, and click **Mark as Source**.
2. Open the built clone page (same tab or a new tab), scroll to the same position, and click **Mark as Clone**.
3. Click **Compare Screenshots**.

Each screenshot is taken with `chrome.tabs.captureVisibleTab`, downscaled to a maximum width of 800 px, and stored in `chrome.storage.local` (`pf_shot_source` and `pf_shot_clone`) together with the page URL and capture time, so the marks survive closing and reopening the popup. Marking a side again replaces its previous screenshot.

For the comparison, both images are normalized to the same size (the smaller width, and the smaller of the two scaled heights), drawn top aligned, and compared pixel by pixel. A pixel counts as different when the sum of its red, green and blue channel differences exceeds 32. The result shows the mismatch percentage, a simple verdict (under 2 percent "Very close", 2 to 10 percent "Close, check details", above 10 percent "Noticeable differences"), and the URL and time of both screenshots so you can confirm which pages were compared. If one side is missing, Compare tells you which one and how to mark it.

## Settings and pairing (deferred WordPress path)

This whole section belongs to the deferred WordPress building path (plan v4, section 39): automatic Elementor page creation is not part of v1. The companion plugin is frozen at 0.0.02 and no longer developed; the Master Build Prompt is the product now. Pairing still works for sites that already run the frozen plugin, and the settings below exist only for those sites.

The popup has two settings fields, saved automatically in `chrome.storage.local` as you type:

- **WordPress URL**: the root URL of the WordPress site running the PixelForge companion plugin, for example `https://your-site.com`.
- **Pairing token**: the token generated in the companion plugin's settings inside WordPress. Treat it like a password; it is stored locally in the extension and sent only as the `X-PixelForge-Token` header over your own site connection.

Send posts the Blueprint JSON to:

```
POST {WordPress URL}/wp-json/pixelforge/v1/blueprint
Header: X-PixelForge-Token: <your pairing token>
```

The popup reports success (including the stored Blueprint ID when the plugin returns one) or the error message returned by the site.

## Known limits of this build

- **Responsive capture covers section roots.** The multi-breakpoint passes measure the root element of every section, the header and the footer (the containers that carry layout, padding and direction). Inner elements keep their desktop values in this build; their per device behaviour follows the container settings.
- **Hover and focus capture needs the High-fidelity toggle.** With the toggle on, hover and focus computed values and matched author rules (original units, `clamp()`, CSS variables) are captured for section roots and their key children, capped at depth 5 and 120 nodes. With the toggle off, only computed styles are captured and the Master Build Prompt works from those.
- **Basic section classification.** Detection is rule-based (landmarks, headings, repeated sibling patterns, class/id keywords) with confidence scores and a generic container fallback. Expect misclassifications on unusual layouts; nothing is silently faked, low confidence stays generic.
- **Animation evidence, not choreography.** With the High-fidelity toggle on, computed animation and transition properties, `data-aos` attributes and GSAP presence are recorded, and entrance animations map to Elementor Motion Effects where a match exists. Scroll choreography, carousels, tabs and popups are not reconstructed in Phase 0.
- **Screenshot Compare is a viewport check, not a full page QA.** It only compares what is visible in the tab at the moment you mark each side, never the full page. Both screenshots are aligned to the top and cropped to the smaller height, so content below that line is not compared at all. Scroll position differences, animations still running, lazy content that has not loaded yet, cookie banners and chat widgets can all skew the score. Capture-time screenshots (viewport, sections, header/footer, CDP full-page with High-fidelity) are separate evidence in the Blueprint; guided comparison is a later phase.
- **Screenshot bytes stay on this device.** They live in the extension's IndexedDB, not inside the downloaded Blueprint JSON (which carries metadata and references). Downloading the Blueprint does not export the images; Clear Stored Capture deletes them. Very large pages can exceed the screenshot storage budget, in which case shots are downscaled or kept as metadata-only entries with a limitation, never silently dropped.
- **Large pages are capped** (element count, tree depth, text length, auto-scroll steps and time) so capture stays responsive; every cap that truncates is recorded in the Blueprint (`capture_record.caps`, limitations and `capture_qa`), never silent.
- Chrome internal pages (`chrome://`, the Web Store, and similar) cannot be captured; Chrome blocks script injection there.

## Troubleshooting

- **Responsive capture skipped (Blueprint limitation mentions the debugger):** the Chrome debugger could not attach to the tab. The usual cause is DevTools being open on that same tab, or another extension already debugging it. Close DevTools for the tab and capture again. The base capture is unaffected either way; only the per width measurements are missing, and the Master Build Prompt then works from desktop values only.
- **High-fidelity capture skipped or partial:** same debugger cause as above, or individual nodes could not be read. The Blueprint keeps the computed styles; its `hifi_capture` record and the limitations list say how many elements were read.
- **A "PixelForge started debugging this browser" banner appears during Capture Page:** that is Chrome's standard notice for the `debugger` permission while the responsive passes run. It disappears when capture finishes because PixelForge always detaches, including after errors.
- **Send to WordPress returns the site homepage or a 404 instead of a Blueprint ID:** the WordPress site is almost certainly using Plain permalinks, so the `/wp-json/` routes do not resolve. In the WordPress dashboard go to Settings > Permalinks, choose **Post name** (or any pretty structure) and save. Most real sites already use Post name.
- **Build refused with ATOMIC_EDITOR_ACTIVE:** the target site has Elementor's Atomic Editor on (new Elementor 4.x installs default it on). Turn it off in WP Admin > Elementor > Editor > Settings. PixelForge builds Classic Elementor only and never changes this setting itself.

## Privacy

PixelForge never collects input values, password data, cookies, session tokens or hidden field contents. Token-bearing URL parameters are stripped from every recorded URL; visible email/phone text is kept as design content. Capture only reads the rendered structure and styles of pages you explicitly scan or capture while the extension is open, makes no network calls, and stores the Blueprint and screenshot bytes only in this extension's IndexedDB on this device until you clear them or a newer capture replaces them. Screenshots show the page as you left it; form values visible on screen are your own view and are never extracted.

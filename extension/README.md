# PixelForge Chrome Extension

**Current release: 0.0.02**

PixelForge captures the visual design of any website in the browser and turns it into a structured Design Blueprint that the PixelForge WordPress companion plugin rebuilds in Elementor with native containers, native widgets and scoped Custom CSS. No HTML widget.

**Master rule:** for every element, PixelForge first tries Elementor and Elementor Pro native widget settings. Only where native settings cannot reach the source design does it fall back to a Custom CSS block for Advanced > Custom CSS. The Elementor HTML widget is never used and never recommended, because its content can only be edited by editing code.

Version note: the project version is **0.0.02**. In `manifest.json` the display field `version_name` carries "0.0.02", while the numeric `version` field is "0.0.2" because Chrome only accepts plain dot-separated integers without leading zeros in the `version` field.

## What is new in this build (still version 0.0.02)

- **Multi-breakpoint capture.** After the normal page capture, PixelForge measures the page again at 10 viewport widths (1440, 1366, 1200, 1024, 880, 768, 600, 480, 375, 360) using Chrome debugger device emulation, and merges the differences into Elementor device modes (laptop, tablet extra, tablet, mobile extra, mobile) on each section, header and footer root. Raw per width measurements are kept in the Blueprint under `responsive_capture`.
- **Header and footer as separate Blueprint records.** The page header and footer no longer sit inside the normal section flow; they are stored as `blueprint.header` and `blueprint.footer`, because in Elementor they are built once as Theme Builder templates.
- **Visual Build Prompt export.** A new popup button, **Download Build Prompt (.md)**, turns the last captured Blueprint into a Markdown instruction document (`pixelforge-prompt.md`): Part 1 global setup (page template, breakpoint values to set, Kit colors and fonts), Part 2 the header as its own collapsible build section, Part 3 the body sections in order with per device value tables, Part 4 the footer as its own collapsible build section, Part 5 limitations and a QA checklist. Every element gets a decision: native settings with exact values first, and a ready to paste Custom CSS block only for the parts native settings cannot express, generated from the captured source values.
- **Elementor knowledge base.** `knowledge/elementor-knowledge.js` holds what the generator knows about Elementor: breakpoints and the Additional Custom Breakpoints feature, the flex container settings, the full settings inventory (Content, Style, Advanced) of every widget the mapper can emit, each widget's real output HTML classes, its known native limits, and the Custom CSS fallback approach for each limit. The popup loads it; it is never injected into pages.

## What is in this folder

| File | Purpose |
| --- | --- |
| `manifest.json` | Manifest V3 definition: popup, service worker, icons, permissions (`activeTab`, `scripting`, `storage`, `debugger`, plus http/https host access for sending Blueprints). The `debugger` permission powers the multi-breakpoint measurement passes; Chrome shows a "PixelForge started debugging this browser" banner while they run, and the debugger is always detached when capture ends. |
| `popup.html` / `popup.css` | The compact pill interface: Scan Website, Capture Page, Capture Section, Download Blueprint, Download Build Prompt (.md), Send to WordPress, the WordPress settings fields, and the Screenshot Compare area. No sidebar. |
| `popup.js` | Popup logic: runs captures in the active tab, runs the debugger based responsive passes and merges them into the Blueprint, keeps the current Blueprint, saves settings, downloads the Blueprint JSON and the Build Prompt, sends the Blueprint to WordPress, and wires the screenshot marking and Compare buttons. |
| `prompt.js` | The Visual Build Prompt generator: Blueprint plus knowledge base in, Markdown build instructions out, with the native first, Custom CSS second decision for every element. |
| `knowledge/elementor-knowledge.js` | The Elementor knowledge base: breakpoints, container model, full widget settings inventories grouped by tab, real output HTML classes, native limits and CSS fallback approaches. Loaded only in the popup, never injected into pages. |
| `compare.js` | The simple Phase 0 screenshot compare: downscales screenshots for storage and computes the pixel mismatch percentage between a marked Source and Clone screenshot. |
| `content/capture.js` | The capture engine injected into the page: auto-scroll, DOM walk, computed styles, section detection and classification, header and footer routing into their own Blueprint records, per root responsive measurement (`measure` mode), form structure capture, Blueprint assembly, and the click-to-pick section picker. |
| `background/service-worker.js` | Receives the Blueprint from the section picker (the popup closes when the user clicks the page) and stores it in `chrome.storage.local` for the popup. |
| `icons/` | Extension icons, a gold "P" on a navy rounded square. |

## Load the extension (unpacked)

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension` folder.
4. Pin PixelForge from the extensions menu so its icon sits in the toolbar.

To update after a new release, replace the folder contents and click the reload icon on the PixelForge card in `chrome://extensions`.

## The Phase 0 flow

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

### 3. Capture Section

Click **Capture Section**, then click any element on the page. Only that element's subtree is captured, as a single section in its own Blueprint. Press Esc to cancel. Because Chrome closes the popup as soon as you click the page, the picker hands the Blueprint to the service worker, which stores it; reopen PixelForge and the Blueprint is loaded and ready to download or send. A small badge on the extension icon marks a stored section capture.

### 4. Download or send

- **Download Blueprint** saves the current Blueprint as `pixelforge-blueprint-<capture_id>.json`.
- **Download Build Prompt (.md)** generates the Visual Build Prompt from the current Blueprint and saves it as `pixelforge-prompt.md`. Follow it inside Elementor yourself, or hand it to an AI builder. Structure: Part 1 global setup (page template, the exact breakpoint values to enable and set, Kit global colors and fonts from the captured design tokens), Part 2 the header as a separate collapsible section (structure, logo, menu, icons, sticky and mobile behaviour, mega menu approach, per device values, its Custom CSS), Part 3 the body sections in order (container setup, a per device values table, then every element in order with its widget, exact Content and Style settings, and a Custom CSS block only where a native limit is hit), Part 4 the footer as a separate collapsible section, Part 5 limitations and a QA checklist. Every Custom CSS block is generated from the captured values of that element and is scoped with the `selector` keyword and the widget's real inner classes.
- **Send to WordPress** posts it to your site (see pairing below).

### 5. Screenshot Compare (simple, Phase 0)

A quick visual sanity check between the original page and the rebuilt clone. This is not the full QA module; that arrives in Phase 3.

1. Open the original page, scroll to the part you want to check, and click **Mark as Source**.
2. Open the built clone page (same tab or a new tab), scroll to the same position, and click **Mark as Clone**.
3. Click **Compare Screenshots**.

Each screenshot is taken with `chrome.tabs.captureVisibleTab`, downscaled to a maximum width of 800 px, and stored in `chrome.storage.local` (`pf_shot_source` and `pf_shot_clone`) together with the page URL and capture time, so the marks survive closing and reopening the popup. Marking a side again replaces its previous screenshot.

For the comparison, both images are normalized to the same size (the smaller width, and the smaller of the two scaled heights), drawn top aligned, and compared pixel by pixel. A pixel counts as different when the sum of its red, green and blue channel differences exceeds 32. The result shows the mismatch percentage, a simple verdict (under 2 percent "Very close", 2 to 10 percent "Close, check details", above 10 percent "Noticeable differences"), and the URL and time of both screenshots so you can confirm which pages were compared. If one side is missing, Compare tells you which one and how to mark it.

## Settings and pairing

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
- **No hover or focus state capture yet.** Hover, focus and active styles, and authored CSS (original units, `clamp()`, CSS variables, media queries as written by the site author) are not captured yet. Computed styles are captured, and the Build Prompt generator uses any authored declarations if a future capture provides them.
- **Basic section classification.** Detection is rule-based (landmarks, headings, repeated sibling patterns, class/id keywords) with confidence scores and a generic container fallback. Expect misclassifications on unusual layouts; nothing is silently faked, low confidence stays generic.
- **Animation and interaction capture is not included yet.** Transitions and transforms are recorded as computed styles, but scroll choreography, carousels, tabs and popups are not reconstructed in Phase 0.
- **Screenshot Compare is a viewport check, not a full page QA.** It only compares what is visible in the tab at the moment you mark each side, never the full page. Both screenshots are aligned to the top and cropped to the smaller height, so content below that line is not compared at all. Scroll position differences, animations still running, lazy content that has not loaded yet, cookie banners and chat widgets can all skew the score. The full section-based QA with normalization is Phase 3.
- **Large pages are capped** (element count, tree depth, text length, auto-scroll steps and time) so capture stays responsive; very long pages may be truncated.
- Chrome internal pages (`chrome://`, the Web Store, and similar) cannot be captured; Chrome blocks script injection there.

## Troubleshooting

- **Responsive capture skipped (Blueprint limitation mentions the debugger):** the Chrome debugger could not attach to the tab. The usual cause is DevTools being open on that same tab, or another extension already debugging it. Close DevTools for the tab and capture again. The base capture is unaffected either way; only the per width measurements are missing, and the Build Prompt then works from desktop values only.
- **A "PixelForge started debugging this browser" banner appears during Capture Page:** that is Chrome's standard notice for the `debugger` permission while the responsive passes run. It disappears when capture finishes because PixelForge always detaches, including after errors.
- **Send to WordPress returns the site homepage or a 404 instead of a Blueprint ID:** the WordPress site is almost certainly using Plain permalinks, so the `/wp-json/` routes do not resolve. In the WordPress dashboard go to Settings > Permalinks, choose **Post name** (or any pretty structure) and save. Most real sites already use Post name.
- **Build refused with ATOMIC_EDITOR_ACTIVE:** the target site has Elementor's Atomic Editor on (new Elementor 4.x installs default it on). Turn it off in WP Admin > Elementor > Editor > Settings. PixelForge builds Classic Elementor only and never changes this setting itself.

## Privacy

PixelForge never collects input values, password data, cookies, session tokens or hidden field contents. Capture only reads the rendered structure and styles of pages you explicitly scan or capture while the extension is open.

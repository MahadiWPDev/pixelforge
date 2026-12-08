# PixelForge Chrome Extension

**Current release: 0.0.02**

PixelForge captures the visual design of any website in the browser and turns it into a structured Design Blueprint that the PixelForge WordPress companion plugin rebuilds in Elementor with native containers, native widgets and scoped Custom CSS. No HTML widget.

Version note: the project version is **0.0.02**. In `manifest.json` the display field `version_name` carries "0.0.02", while the numeric `version` field is "0.0.2" because Chrome only accepts plain dot-separated integers without leading zeros in the `version` field.

## What is in this folder

| File | Purpose |
| --- | --- |
| `manifest.json` | Manifest V3 definition: popup, service worker, icons, minimal permissions (`activeTab`, `scripting`, `storage`, plus http/https host access for sending Blueprints). The Chrome Debugger API is deliberately not requested in Phase 0. |
| `popup.html` / `popup.css` | The compact pill interface: Scan Website, Capture Page, Capture Section, Download Blueprint, Send to WordPress, the WordPress settings fields, and the Screenshot Compare area. No sidebar. |
| `popup.js` | Popup logic: runs captures in the active tab, keeps the current Blueprint, saves settings, downloads the Blueprint JSON, sends it to WordPress, and wires the screenshot marking and Compare buttons. |
| `compare.js` | The simple Phase 0 screenshot compare: downscales screenshots for storage and computes the pixel mismatch percentage between a marked Source and Clone screenshot. |
| `content/capture.js` | The capture engine injected into the page: auto-scroll, DOM walk, computed styles, section detection and classification, form structure capture, Blueprint assembly, and the click-to-pick section picker. |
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

The result is a Blueprint JSON matching the project data contract: `schema_version` "1.0", a unique `capture_id`, `source` (URL and title), `viewports`, frequency-ranked `design_tokens` (colors, typography, radius, shadows), a deduplicated `assets` list (images, videos, font families), and `pages[0]` with the captured `sections`.

### 3. Capture Section

Click **Capture Section**, then click any element on the page. Only that element's subtree is captured, as a single section in its own Blueprint. Press Esc to cancel. Because Chrome closes the popup as soon as you click the page, the picker hands the Blueprint to the service worker, which stores it; reopen PixelForge and the Blueprint is loaded and ready to download or send. A small badge on the extension icon marks a stored section capture.

### 4. Download or send

- **Download Blueprint** saves the current Blueprint as `pixelforge-blueprint-<capture_id>.json`.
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

## Known Phase 0 limits

- **Single viewport capture.** Capture uses the current window size and records it as the desktop viewport entry. The spec's 1440 / 768 / 390 responsive profiles are not captured yet.
- **No debugger-based capture.** Responsive variations, hover, focus and active states, and authored CSS (original units, `clamp()`, CSS variables, media queries) need the Chrome Debugger API high-fidelity mode, which is a later phase. Phase 0 records computed styles only.
- **Basic section classification.** Detection is rule-based (landmarks, headings, repeated sibling patterns, class/id keywords) with confidence scores and a generic container fallback. Expect misclassifications on unusual layouts; nothing is silently faked, low confidence stays generic.
- **Animation and interaction capture is not included yet.** Transitions and transforms are recorded as computed styles, but scroll choreography, carousels, tabs and popups are not reconstructed in Phase 0.
- **Screenshot Compare is a viewport check, not a full page QA.** It only compares what is visible in the tab at the moment you mark each side, never the full page. Both screenshots are aligned to the top and cropped to the smaller height, so content below that line is not compared at all. Scroll position differences, animations still running, lazy content that has not loaded yet, cookie banners and chat widgets can all skew the score. The full section-based QA with normalization is Phase 3.
- **Large pages are capped** (element count, tree depth, text length, auto-scroll steps and time) so capture stays responsive; very long pages may be truncated.
- Chrome internal pages (`chrome://`, the Web Store, and similar) cannot be captured; Chrome blocks script injection there.

## Troubleshooting

- **Send to WordPress returns the site homepage or a 404 instead of a Blueprint ID:** the WordPress site is almost certainly using Plain permalinks, so the `/wp-json/` routes do not resolve. In the WordPress dashboard go to Settings > Permalinks, choose **Post name** (or any pretty structure) and save. Most real sites already use Post name.
- **Build refused with ATOMIC_EDITOR_ACTIVE:** the target site has Elementor's Atomic Editor on (new Elementor 4.x installs default it on). Turn it off in WP Admin > Elementor > Editor > Settings. PixelForge builds Classic Elementor only and never changes this setting itself.

## Privacy

PixelForge never collects input values, password data, cookies, session tokens or hidden field contents. Capture only reads the rendered structure and styles of pages you explicitly scan or capture while the extension is open.

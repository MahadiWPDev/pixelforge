# PixelForge — WordPress Companion Plugin

**Version 0.0.02 (Phase 0)**

Any Website to Native Elementor Converter. This plugin is the WordPress side of PixelForge: the Chrome extension captures a website visually and produces a Design Blueprint (JSON, schema 1.0); this plugin validates and stores the Blueprint, then rebuilds it as an editable Elementor draft page using **native Flexbox containers and native widgets only**. The HTML widget is never used, so all content stays editable in Elementor.

Repository: https://github.com/MahadiWPDev/pixelforge

## Requirements

- WordPress 6.0+
- PHP 7.4+
- **Pretty permalinks** — Settings > Permalinks must NOT be set to Plain. Choose **Post name** (or any other pretty structure) and save, otherwise the `/wp-json/pixelforge/v1` routes fall through to the homepage and the extension cannot connect. Most real sites already use Post name.
- Tested so far: WordPress 7.2 with Elementor 4.4.3 (free) — the full Phase 0 flow passed on 2026-12-09, including the Atomic preflight gate. Note that a stock Elementor 4.x install has the Atomic Editor ON by default; it must be turned off (WP Admin > Elementor > Editor > Settings) before PixelForge will build. The plugin reports this, it never changes the setting itself.
- Elementor (active) — builds fail cleanly with `ELEMENTOR_NOT_ACTIVE` / `ELEMENTOR_BUILD_FAILED` when it is missing
- Classic Elementor only — if the **Atomic Editor** is active on the site, builds are refused with `ATOMIC_EDITOR_ACTIVE` (HTTP 409) before anything is written; see the Preflight section below
- Elementor Pro (optional) — only needed for the native Form widget; without it, forms are skipped, logged, and a recommendation to activate Elementor Pro is recorded

## Install

1. Zip the `pixelforge` folder (the folder containing `pixelforge.php`) or copy it to `wp-content/plugins/pixelforge`.
2. Activate **PixelForge** in Plugins.
3. Go to **Settings > PixelForge**:
   - Click **Generate token** and copy the pairing token. It is shown **once**; only its SHA-256 hash is stored.
   - Pick the default page template: **Elementor Full Width** (`elementor_header_footer`) or **Elementor Canvas** (`elementor_canvas`).
   - Note the REST base URL shown on the page, e.g. `https://your-site.com/wp-json/pixelforge/v1/`.

## REST API (namespace `pixelforge/v1`)

Every request must send the pairing token:

```
X-PixelForge-Token: <your token>
```

A logged-in administrator (`manage_options`) may call the endpoints without the token, which is handy for testing with a REST client while logged in via cookies/nonce.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/capabilities` | WordPress version, Elementor active/version, Elementor Pro active/version, Flexbox Containers status, WooCommerce status, and every registered Elementor widget type with its title (read live from the Elementor widget manager, never hardcoded). Also includes the preflight summary: top-level `atomic_editor` (`true` / `false` / `"unknown"`) and a `preflight` block with `classic_ready`, `tested_version_match`, `missing_classic_widgets` and `warnings`. If Elementor is inactive, the payload includes an `error` entry with code `ELEMENTOR_NOT_ACTIVE` and an empty widget list. |
| POST | `/blueprint` | Validate a Blueprint (schema_version `1.0`, valid `source.url`, non-empty `pages`, each page with a `sections` array, max 5 MB, max nesting depth 20) and store it as a private `pf_blueprint` entry. Returns the blueprint ID and a summary (pages, sections, assets). Invalid input returns code `BLUEPRINT_INVALID`. |
| POST | `/build` | Body: `{"blueprint_id": 123}` and optionally `"page_id": 45` to rebuild into an existing page. Runs the Atomic preflight first (see below); builds **one draft page** from `pages[0]` and returns the build log. |
| GET | `/jobs/{id}` | Build log for a built page ID, or for a blueprint ID (its latest build). Returns status, page ID, widgets used, skipped items with reasons, recommendations, timestamps. |

## Preflight: Classic Elementor only, Atomic is refused

PixelForge targets **Classic Elementor + Elementor Pro only**. Atomic Editor elements (types whose names start with `e-`), Atomic classes and variables are never written. Before any build, the plugin runs a read-only preflight (`pixelforge_preflight()` in `includes/class-preflight.php`):

- **Atomic detection** (`pixelforge_atomic_editor_active()`): returns `true`, `false` or `"unknown"`. The primary signal is the Elementor experiments manager feature flag `e_atomic_elements`. If that check is unavailable, the widget registry is scanned for atomic element types (`e-` prefixed names such as `e-heading`); those types are only registered while Atomic is enabled. Every check is defensive (class/method guards and try-catch), so an unfamiliar Elementor version degrades to `"unknown"` instead of a fatal error.
- **Build refusal:** if Atomic is detected active, `POST /build` refuses **before any page is created or written** and returns HTTP **409** with error code **`ATOMIC_EDITOR_ACTIVE`**. The refusal exists only in the response, because no page was created to hold a build log. Turn Atomic Editor off in **WP Admin > Elementor > Editor > Settings**; the plugin **never changes this setting itself**.
- **Unknown detection:** if detection returns `"unknown"`, the build proceeds, but the preflight warnings are recorded in the build log's `warnings` list.
- **Classic smoke check:** preflight confirms the classic widgets `heading`, `text-editor`, `image` and `button` are registered; any missing ones are listed in `missing_classic_widgets` and in the warnings. (The working plan also calls for a one-off test page render check; that is deliberately **not** done in Phase 0, no test pages are created.)
- **Tested versions:** the plugin carries a tested-version list (`PIXELFORGE_TESTED_ELEMENTOR_VERSIONS`, `PIXELFORGE_TESTED_ELEMENTOR_PRO_VERSIONS`). The lists start empty, so `tested_version_match` honestly reports `"untested"` until real version testing fills them in; a running version outside a filled list reports `false` and adds a warning.
- **Summary fields:** `GET /capabilities` exposes `atomic_editor` plus `preflight.classic_ready` (Elementor active, Atomic off, and all required classic widgets registered), `preflight.tested_version_match` and `preflight.warnings`.

## How a build works (Phase 0)

- Each blueprint **section** becomes a native Elementor **container**.
- Components map to native widgets only:

| Blueprint component | Elementor widget |
|---|---|
| `heading` (`text`, `level` h1–h6) | `heading` |
| `text` (`content` or `text`) | `text-editor` |
| `image` (`url`, `alt`) | `image` |
| `button` (`text`, `url`) | `button` |
| `list` (`items[]`) | `icon-list` |
| `divider` | `divider` |
| `spacer` (`height` px) | `spacer` |
| `form` (`fields[]` with type, label, placeholder, width) | `form` (Pro only) |
| `container` / `section` (nested, with `components`) | inner container |
| `link` (`text`, `href`) | `button` |
| `video` (`src`, optional `poster`) | `video` (hosted) |
| `card-group` / `faq` / `nav` (nested, with `children`) | inner container |

The builder also accepts the Chrome extension's capture shape directly: a section may carry a single captured `root` component instead of a `components` list, images may use `src` instead of `url`, buttons and links may use `href`, headings may carry their level in `tag`, lists may carry items as child components, and form data may arrive as a `form` sub-record whose fields use `width_percent`. Both shapes build the same native Elementor tree.

- A component whose type is not in this allowlist, whose widget is not registered on the site, or a `form` without Elementor Pro is **skipped and logged** with a reason and a spec failure code (`UNSUPPORTED_COMPONENT`, `WIDGET_UNAVAILABLE`). A component asking for the HTML widget is always refused.
- If a component carries a `custom_css` hint, it is validated (must use the Elementor `selector` token, max 4000 chars, markup/script stripped) and placed in that element's `custom_css` setting.
- Images keep their **remote source URL** in Phase 0 and every one is noted in the build log. Media sideloading into the WordPress Media Library is a later phase.
- Form actions (email, webhook, redirect) are **not** copied from the source site; configure them in Elementor after the build. This is noted in every build log that contains a form.
- Before `_elementor_data` is written, any existing value is backed up to `_pf_backup_elementor_data` (with timestamp). The write uses `wp_slash(wp_json_encode(...))`, is read back and JSON-validated, and the backup is restored on failure (`ELEMENTOR_BUILD_FAILED`). On success the page gets `_elementor_edit_mode = builder`, `_elementor_template_type = wp-page`, the configured `_wp_page_template`, cleared Elementor element/page-asset/CSS meta, and a files-manager cache flush.
- Every build records a log in the `_pf_build_log` post meta of the created page (and on the blueprint), readable through `GET /jobs/{id}`.

## Phase 0 test walkthrough

1. Install and activate Elementor (and Pro, if you want the form test) plus PixelForge.
2. Settings > PixelForge: generate a token, set the template to Elementor Full Width.
3. Check capabilities:

```bash
curl -H "X-PixelForge-Token: YOUR_TOKEN" \
  https://your-site.com/wp-json/pixelforge/v1/capabilities
```

4. Send a minimal blueprint:

```bash
curl -X POST -H "X-PixelForge-Token: YOUR_TOKEN" -H "Content-Type: application/json" \
  -d @blueprint.json https://your-site.com/wp-json/pixelforge/v1/blueprint
```

`blueprint.json`:

```json
{
  "schema_version": "1.0",
  "capture_id": "phase0-test-1",
  "source": { "url": "https://example.com/", "title": "Example Landing" },
  "assets": [],
  "pages": [
    {
      "source_path": "/",
      "sections": [
        {
          "type": "section",
          "components": [
            { "type": "heading", "text": "Hello from PixelForge", "level": "h1" },
            { "type": "text", "content": "This paragraph was rebuilt as a native Text Editor widget." },
            { "type": "button", "text": "Get Started", "url": "https://example.com/start" },
            { "type": "divider" },
            { "type": "list", "items": ["Native widgets only", "Fully editable content", "No HTML widget"] },
            { "type": "spacer", "height": 40 }
          ]
        }
      ]
    }
  ]
}
```

Note the returned blueprint `id`.

5. Build the draft page:

```bash
curl -X POST -H "X-PixelForge-Token: YOUR_TOKEN" -H "Content-Type: application/json" \
  -d '{"blueprint_id": 123}' https://your-site.com/wp-json/pixelforge/v1/build
```

6. Open the built page in Elementor from the returned page ID (under token authentication the response `edit_link` is null, because there is no logged-in user in a token request; the page ID and build log are the reliable handles): the page must open in Elementor with one container holding a Heading, Text Editor, Button, Divider, Icon List and Spacer widget, all editable. The page status is **draft**.
7. Read the build log:

```bash
curl -H "X-PixelForge-Token: YOUR_TOKEN" \
  https://your-site.com/wp-json/pixelforge/v1/jobs/123
```

(Use the blueprint ID or the built page ID.)

8. Negative tests: send a blueprint with `"schema_version": "2.0"` (expect `BLUEPRINT_INVALID`), call any endpoint without the token header (expect 401), and add a `{ "type": "html", ... }` component (it must appear in the build log's skipped list, never in the page).

## Security notes

- Token stored only as a SHA-256 hash; comparison uses `hash_equals`.
- All blueprint input is validated and sanitized; blueprint text is treated as untrusted and escaped on output. Nothing from a blueprint is executed.
- Payload cap 5 MB; nesting depth cap 20; widget output restricted to the Phase 0 allowlist intersected with the widgets actually registered on the site.
- No Elementor Pro code is included in or copied into this plugin; it only writes data that Elementor and Elementor Pro read.

## File layout

```
pixelforge.php                    Plugin bootstrap, CPT registration, activation/deactivation
includes/class-preflight.php      Atomic Editor detection + Classic readiness preflight
includes/class-admin.php          Settings page, pairing token, template setting
includes/class-blueprint-validator.php  Blueprint contract validation
includes/class-builder.php        Blueprint -> Elementor data builder + safe save + build log
includes/class-rest.php           REST routes and token permission check
uninstall.php                     Removes plugin options on uninstall
```

=== PixelForge ===
Contributors: hasanmahadi
Tags: elementor, converter, clone, importer, blueprint
Requires at least: 6.0
Tested up to: 6.7
Requires PHP: 7.4
Stable tag: 0.0.02
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Any Website to Native Elementor Converter. Companion plugin that rebuilds a captured website as an editable Elementor page with native containers and widgets only.

== Description ==

PixelForge is the WordPress companion plugin for the PixelForge system. A Chrome extension captures a website visually (layout, spacing, typography, media, forms) and produces a structured Design Blueprint. This plugin receives the Blueprint through a token-protected REST API and rebuilds it inside Elementor using:

* Native Flexbox containers for structure
* Native Elementor and Elementor Pro widgets for content
* Scoped Custom CSS on the element itself only where native settings cannot express the design

The HTML widget is never used, so every heading, paragraph, image, button and form stays fully editable in the Elementor editor.

Phase 0 scope: capabilities report, blueprint storage, and building one draft page per blueprint (headings, text, images, buttons, lists, dividers, spacers, and Pro forms when Elementor Pro is active).

== Installation ==

1. Upload the `pixelforge` folder to `/wp-content/plugins/`, or install the zip through Plugins > Add New > Upload.
2. Activate PixelForge.
3. Go to Settings > PixelForge and generate a pairing token.
4. Choose the default page template (Elementor Full Width or Canvas).
5. Give the token and your site URL to the PixelForge Chrome extension.

Elementor must be active. Elementor Pro is optional; without it, form components are skipped and logged with a recommendation.

== Changelog ==

= 0.0.02 =
* Requirement documented: WordPress permalinks must not be Plain (use Post name or any pretty structure), otherwise the /wp-json/ routes do not resolve.
* Elementor 4.4.3 (free) is now a tested version: the full Phase 0 flow passed on WordPress 7.2, including the Atomic Editor preflight gate.
* Docs: build responses authenticated by token carry no edit_link (there is no logged-in user); use the returned page ID.

= 0.0.01 =
* Phase 0 proof of concept.
* REST namespace pixelforge/v1: GET /capabilities, POST /blueprint, POST /build, GET /jobs/{id}.
* Pairing token authentication (SHA-256 hash stored, compared with hash_equals).
* Blueprint validation against schema 1.0 with a 5 MB payload cap and depth cap.
* Draft page builder using native containers and native widgets only; HTML widget prohibited.
* Atomic Editor preflight: Classic Elementor only. Builds are refused with ATOMIC_EDITOR_ACTIVE (HTTP 409) before any page is written when Atomic is detected active; /capabilities reports atomic_editor plus a preflight summary (classic_ready, tested_version_match, warnings).
* Safe _elementor_data writes: backup, wp_slash write, read-back JSON validation, cache clearing.
* Build log recorded for every build.

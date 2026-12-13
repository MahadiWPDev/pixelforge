# PixelForge

**Any Website to Native Elementor Converter**

> **Icons note:** the extension icon PNGs (`extension/icons/icon16.png`,
> `icon32.png`, `icon48.png`, `icon128.png`) are included in the release
> zip. In this GitHub repo they are stored as base64 text under
> `.github/icons/` because the repo update tooling can only push UTF-8
> text. After cloning or downloading this repo, restore them before
> loading the extension unpacked:
>
> ```bash
> mkdir -p extension/icons
> for s in 16 32 48 128; do base64 -d ".github/icons/icon${s}.png.b64" > "extension/icons/icon${s}.png"; done
> ```


> **0.0.50 note (PF7-055):** Strict validation ruler.
> Generated prompt checked and fixed in loops (max 5)
> until clean, loop count in prompt footer. Radius
> never above half the smaller box side; pill/circle
> stated as half-height px; literal 999px/9999px never
> in output; no impossible gap/padding, no unreadable
> tokens, no Atomic wording in Classic prompt. Hero
> background url layers from background records and
> pseudo layers; form submit associated from nearest
> button; section names full heading; confidence
> completeness strengthened, honest gate kept.
>
> **0.0.49 note (PF7-054):** UI cleanup. Copy Prompt
> stays and copies the Classic prompt full detail
> (Classic primary). Copy Classic / Download Classic
> buttons removed. Copy Atomic Prompt sits where the
> Report button was; Report button removed (popup and
> pill). One Download .md stays. Atomic copy shows a
> loading state, generates the Atomic prompt optimized
> for Atomic Builder with all Atomic widget settings
> on demand, then copies. Two brains and all v4/Atomic
> implementations stay; 0.0.48 fixes retained.
>
> **0.0.48 note (PF7-053):** Classic prompt problems fixed:
> hero background-image layers in BUILD SPEC, form structure
> (fields/type/label/placeholder/box/submit, never field as
> button), coherent container frame math (content + padding =
> total = max-width), Not Detected redundancy reduced where
> computed data exists, radius 999px only measured pill/circle
> else half-box cap, overflow hidden only meaningful clipped
> containers/cards, confidence completeness improved with
> honest gate kept, Classic prompt zero Atomic mentions.
> Elementor-built pages: top-level Elementor containers/
> sections split as boundaries, page wrapper descended, never
> one giant section; Angie/admin-bar/editor overlays excluded
> from capture and auto-merge.
>
> **0.0.47 note (PF7-052):** TWO brains, TWO prompts.
> Classic Brain and Atomic Brain share the capture/measurement
> core with separate decision/prompt layers. Every scan produces
> a self-contained Classic prompt (classic Elementor/Pro widgets)
> and a self-contained Atomic prompt (Elementor v4 Atomic
> Builder, 23 atomic e- widgets, global classes, variables,
> components, Interactions), each section-wise with own BUILD
> SPEC and settings-first order; popup and pill copy/download
> each separately. 30 unique video techniques wired per section,
> 8 MTS prompt defects fixed, Muse visual working method in
> every section. HTML widget stays blacklisted.
>
> **0.0.46 note (PF7-051):** every widget follows the same
> step-by-step order: (1) insert the native widget first and place
> the content basic (carousel slides, image, text); (2) use the
> Elementor settings fully (size, margin, padding, gap, alignment,
> typography, background, per-corner radius, responsive per device)
> at exact measured values; (3) Custom CSS only at a named
> limitation the settings cannot reach, in that widget/container
> Advanced > Custom CSS. Images: place the image, set the measured
> box through settings, CSS only for the aspect-lock remainder.
> Also in 0.0.46: MTS prompt defects fixed (pill radius capped
> and shape-consistent, distinct-heading sections never wrongly
> merged, notifications excluded, confidence completeness so
> buildable sections are not blocked, FAQ accordion and hero
> heading in BUILD SPEC, 1140 frame arithmetic exact, inherit
> mapping gives the computed px), and the owner 20 UX laws
> recorded in docs/decision-playbook.md with Gestalt grouping
> laws wired as named merge evidence; each section prompt
> carries only its applicable laws.

> **0.0.45 note (PF7-050):** section-by-section is the primary build
> structure. Each section prompt is self-contained with its own BUILD
> SPEC (container tree, measured values, carousel card min-width/peek,
> review anatomy, icon hard cap with background/shape/fill/stroke,
> accordion structure) and per-device values. Page totals are one
> small reference line only; the page is never built as one layer.

Capture any website visually in your browser and rebuild it in Elementor with native containers, native widgets and scoped Custom CSS. No HTML widget, ever, so every heading, paragraph, image, button, card and form stays fully editable in the Elementor editor.

PixelForge is a Visual Reverse Engineering and Native Elementor Reconstruction Engine:

**Capture → Analyze → Compile → Build → Compare → Correct**

## What it is

PixelForge has two parts:

1. **Chrome Extension** (`extension/`) — a Manifest V3 extension with a compact pill interface. Open any website, press Scan or Capture, and it reads the rendered page the way a visitor sees it: DOM structure, computed and authored CSS, element geometry, responsive behaviour, hover and focus states, animations, media and forms (field types, labels and placeholders, never typed values). It assembles everything into a structured **Design Blueprint** JSON. One Responsive Scan covers desktop, tablet and mobile test widths including the open mobile/tablet menu, opened by clicking only a confidently identified menu toggle and closed again with verification; an unsure toggle is recorded Not Detected, never guess-clicked.
2. **WordPress Companion Plugin** (`plugin/pixelforge/`) — receives the Blueprint over a secure paired REST API (`pixelforge/v1`), validates it, imports assets into the Media Library, writes global colors and fonts into the Elementor Kit, builds header and footer as Theme Builder templates, and creates editable pages from native Elementor containers and widgets. Where native controls cannot reproduce a design detail, it writes scoped Custom CSS on that exact element (`selector { ... }` in Advanced > Custom CSS). It never uses the HTML widget.

## Core principles

1. Native Elementor elements first.
2. Editable content always. Content lives in widget settings, never inside CSS.
3. Custom CSS for design only.
4. No full-page HTML widget.
5. No unnecessary third-party dependencies. The core flow needs no external API and no AI service.
6. Responsive reconstruction is mandatory (desktop, tablet, mobile, plus the source site's own breakpoints).
7. Automated visual verification with a screenshot comparison loop.
8. Safe WordPress integration: paired tokens, validation, backups and rollback on every build.
9. Unsupported features are reported, never silently faked.

## Status

**Version 0.0.02 — Phase 0, Proof of Concept.** Basic extension capture, Blueprint generation, WordPress connection, and Elementor draft page generation from native containers and widgets. Phase 0 passed a full live test on WordPress 7.2 with Elementor 4.4.3 (free) on 2026-12-09, including the Atomic Editor preflight gate. See the roadmap in the specification.

**Requirements on the target site:** WordPress with pretty permalinks (Settings > Permalinks set to Post name or any pretty structure, never Plain, or the `/wp-json/` routes do not resolve), Elementor with the Classic editor (the Atomic Editor must be off; new Elementor 4.x installs default it on), and Elementor Pro for form rebuilds.

## Documentation

- [V2.0 Master Technical Specification](docs/v2-master-technical-specification.md) — the full production architecture specification: modules, Blueprint data contract, API endpoints, security specification, failure handling, development roadmap and acceptance criteria.
- [Research and Full Plan](docs/research-plan-full.md) — the research-backed plan with the widget inventory, the widget placement rulebook, and the technical amendments from review.

## Roadmap

- **Phase 0** — Proof of concept: extension, DOM/CSS capture, section detection, Blueprint, WordPress connection, Elementor draft.
- **Phase 1** — Capture intelligence: authored CSS, responsive and hover/focus capture, animation detection, asset and design system extraction.
- **Phase 2** — Elementor compiler: widget registry and control schema discovery, Classic and Atomic compatibility, semantic mapping, component reuse.
- **Phase 3** — WordPress integration: secure pairing, Media Library, Global Kit, Theme Builder, backups and rollback.
- **Phase 4** — Interactive reconstruction: forms, menus, tabs, accordions, carousels, popups, animations, sticky elements.
- **Phase 5** — Full website reconstruction: multi-page crawler, shared components, dynamic content.
- **Phase 6** — Visual QA: screenshot comparison, DOM verification, auto correction, final report.
- **Phase 7** — Product hardening on 10 to 15 real websites, security audit, public release preparation.

Development strategy: private first, public product later.

## Known limitations

Backend logic, authentication, payment and checkout flows, complex GSAP scroll choreography, canvas/WebGL content, closed shadow DOM and restricted cross-origin iframes cannot be reconstructed automatically. PixelForge reports these as limitations instead of producing a broken clone. Cloning a website's design, assets or content may require the site owner's permission; that responsibility stays with the user.

## License

GPLv2 or later. See [LICENSE](LICENSE).

## Author

MD Hasan Mahadi — [github.com/MahadiWPDev](https://github.com/MahadiWPDev)

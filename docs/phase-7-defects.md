# PixelForge Phase 7 defect log

## PF7-001: Extension failed to load in Chrome (default_locale)

- Date: 2026-12-11 (owner Chrome, first load attempt)
- Severity: 1 (blocking: extension would not load at all)
- Expected: Load unpacked succeeds, PixelForge 0.0.02 appears.
- Actual: "Default locale was specified, but _locales subtree is missing. Could not load manifest."
- Cause: manifest.json carried `default_locale: "en"` with no `_locales` folder and no `__MSG_` usage anywhere. Local tests never loaded the manifest in Chrome, so nothing caught it.
- Fix: removed `default_locale` from extension/manifest.json (version stays 0.0.02 per owner order), added tests/manifest.test.js guarding this and manifest-referenced files, rebuilt pixelforge-extension-0.0.02.zip.
- Status: fixed; owner reloaded in Chrome on 2026-12-11 and PixelForge 0.0.02 loaded (screenshot evidence in chat). Load step only; no capture verified yet.

## PF7-002: Interface rejected by owner in real Chrome

- Date: 2026-12-11 (owner Chrome, first popup open)
- Severity: 2 (usable engine, unusable interface for the owner)
- Expected: one small bar, press Scan, everything automatic, master prompt in a box with Copy.
- Actual: popup full of options, selects, forms and long explanatory text (Asset Library panel, download buttons, Target Elementor form, high-fidelity checkbox, WordPress deferred URL/pairing token, Screenshot Compare).
- Cause: Phases 1-6 each added their controls to the popup; nobody owned the whole-surface simplicity. Local tests asserted the controls existed, never that the surface was simple.
- Fix: UI simplified per owner order 2026-12-11. Popup and pill bar now show only PixelForge name, Scan This Page, status line, Cancel while running, prompt box and Copy Prompt (plus a small Download .md in the popup). High-fidelity, Responsive Scan with auto-menu, header/footer capture, asset discovery, mapping and gap CSS all run automatically. Copy text is one combined prompt: Main Page Master Build Prompt + Header Builder Guide + Footer Builder Guide. WordPress/target/asset/compare UI removed; engines and frozen plugin code kept. Version stays 0.0.02, permissions unchanged.
- Status: fixed locally (tests/ui-simplification.test.js), awaiting owner check in Chrome. Not Chrome-verified beyond load.

## PF7-003: Section detection collapsed a 12+ band homepage to 3 sections

- Date: 2026-12-12 (owner real scan, mtsmoving.com homepage)
- Severity: 1 (core output wrong: master prompt had 3 sections for a page with about 13 content bands plus header/footer)
- Expected: one section per full-width band (background, content type or pattern change), per owner definition.
- Actual: 3 sections; one giant section swallowed most of the page.
- Cause: sectionRootEntries only looked at body children (main children when present) and unwrapped exactly one generic wrapper level, with a strict half-the-children-are-block-kids condition. Bands nested inside deeper generic wrappers were never reached, and background change was not a boundary signal at all. Local fixtures were shallow semantic pages, so nothing caught it. Ground truth studied from the owner's full-page screenshot: header, hero form, logo strip, video carousel, reviews, why cards, explained carousel, steps, technology split, services, FAQ accordion, guide cards, service areas, map panel, footer (docs/section-detection.md).
- Fix: recursive band expansion in capture.js (expandBandRoots): descend single-child wrappers only toward landmarks or children that themselves split; split stacked full-width children when at least half of meaningful children carry a band signal (semantic tag, background change, pattern keyword or descendant form/details, heading-led). Card rows and repeated same-signature rows stay components. Header/footer/nav never split. Boundary basis records the band signal. Fixture tests/fixtures/long-marketing-homepage.html (header + 10 bands + footer in nested generic divs) mirrored in tests/capture/section-bands.test.js: before fix 1 section, after fix 12. One existing test updated with justification (wrapped header now promoted to a root, groups-m-n-o M1).
- Also in this change (owner orders same session): Full Prompt / Header / Footer chips above the prompt box in popup and pill, Copy uses the selected view; Header and Footer guides gained a Hover and focus behaviour section from forced pseudo-state capture (measured colour changes, transition timing, Not Detected where untested), and the hifi pass now prioritises header/footer interactive elements under its node cap so footer hover is not crowded out on long pages.
- Status: fixed locally, awaiting owner rescan in Chrome. Not Chrome-verified.

# PixelForge tests

Zero-dependency Node tests for the extension's capture engine and its
local fixture pages. Run from the repo root:

```sh
node --test "tests/**/*.test.js"
```

Node's built-in test runner only; no build step, no packages to install,
and nothing here ships inside the extension.

## Layout

- `fixtures/`: plain local HTML pages, one per capture case (hero/card
  grid, dropdown nav, form, shadow DOM, iframes, overlays, and more).
  See `fixtures/README.md` for what each page exercises. Dev-only: never
  deploy them anywhere.
- `capture/`: Node tests plus the harness they share:
  - `dom-stub.js`: hand-rolled minimal DOM stub (see decision below).
  - `load-capture.js`: loads `extension/content/capture.js` into a
    Node `vm` context wired to the stub.
  - `fabricated-page.js`: one fixed fabricated page (header, hero,
    card grid, form, footer) shared by the mode tests and the baseline
    snapshot.
  - `baseline-blueprint.json`: A4 baseline Blueprint captured from the
    fabricated page (`capture_id` normalised to
    `pf-baseline-normalised`, `capture_environment.captured_at`
    normalised to a fixed timestamp). Regenerated deliberately for
    the Phase 1 Groups B/C shape change on 2026-12-10, again
    for Groups D/E/F (capture_status/capture_record, selector
    evidence, attributes, media/background, expanded styles), and
    again for Groups G/H/I (box_model/geometry/layout, filled
    page_geometry, geometry-consistent fabricated page), and again
    for Groups J/K/L (5.5 section records, 5.6 component detail,
    pseudo_status, asset ids/references, token occurrences/roles,
    filled fonts), and again for Groups M/N/O (landmark_detection,
    header/footer structure, overlays, filled interactions), and
    again for Phase 2 Groups M-P (21 capture_qa checks including
    the 9 responsive checks, E-L root-measure expansion and
    responsive not-run inner records).
  - `knowledge-harness.js`: Phase 3 Group A fabricated component /
    target-environment harness, runtime-pack loader (fresh vm),
    pack simulations (missing/blacklisted/partial) and the A3
    Knowledge Pack integrity report.
  - `mapping-baseline.json`: Phase 3 A2 mapping/prompt baseline from
    fabricated hero/card-grid/form/nav/faq Blueprints; regenerate
    deliberately only on an intended output change. Regenerated
    2026-12-10 for Phase 4 Batch 2 (Groups F, G, H): mapped units
    gain hierarchy_path, responsive_inherited_skip_records and
    unsupported_effects keys only; widget choices, gaps, native
    lines, notes and prompt text are byte-identical.
  - `schema-validator.js`: hand-rolled minimal JSON Schema validator
    (subset used by `schemas/blueprint.schema.json`; throws on any
    unsupported keyword).
  - `*.test.js`: smoke, helper, mode-shape, snapshot, fixture
    structure and Blueprint-model/evidence tests
    (`blueprint-model.test.js`, Groups B/C;
    `groups-d-e-f.test.js`, Groups D/E/F;
    `groups-g-h-i.test.js`, Groups G/H/I with fake CDP payloads;
    `groups-j-k-l.test.js`, Groups J/K/L section/component records,
    pseudo-elements, tokens, backgrounds and fonts;
    `groups-m-n-o.test.js`, Groups M/N/O header/footer detection and
    structure, shadow DOM/iframes/embeds/overlays, and interaction
    and motion inventory; `groups-p-q.test.js`, Groups P/Q
    screenshot engine and privacy hardening under hand-rolled fake
    chrome tabs/debugger/CDP, fake IndexedDB with quota simulation,
    a fake cropper and a fake page runner).

## Page-context testing decision (owner decision D4, approved 2026-12-10)

Lightweight hand-rolled approach, no heavy installs, no new runtime
dependency:

1. **Hand-rolled minimal DOM stub** (`capture/dom-stub.js`) implementing
   only the DOM surface `capture.js` actually touches: element trees,
   attributes, the selector shapes capture issues, `closest('label')`,
   fabricated `getBoundingClientRect`, and a `getComputedStyle`
   stand-in fed from per-element style maps. Unsupported selectors throw,
   so a new capture selector fails loudly instead of matching nothing.
   The stub also fabricates open shadow roots
   (`opts.shadowChildren`); a closed root is simulated honestly by
   having no `shadowRoot` property, as page script would observe.
2. **`vm` loading** (`capture/load-capture.js`) runs the real
   `capture.js` source against the stub, so mode shapes (`scan`,
   `capture`, `measure`, `pick`, `hifi-tag`, `hifi-untag`) are tested as
   shipped, not copied. A page-like flavour (no Node `module`/`process`)
   proves the A3 guarded export stays inert in a page and the only added
   global is `window.__pixelForgeCapture`.
3. **Guarded export in `capture.js`** (A3): pure helpers are exposed via
   `module.exports` only when a Node `process.versions.node` and a
   CommonJS `module` both exist. In a real page neither exists, so the
   block never runs. Direct `require()` of `capture.js` in Node also
   works for the pure helpers.

Rejected for now: jsdom or another dev-only DOM library. It would add a
dependency to maintain and still would not provide real layout or a CSS
cascade, which are the properties capture most depends on. If a later
phase needs selector or parsing fidelity the stub cannot honestly
provide, revisit D4 then and record the change here.

## Honest limits (LV, not CV)

- The stub does no layout, no cascade, no rendering. Geometry and
  computed styles in tests are fabricated inputs, so these tests prove
  capture logic and output shapes, never that Chrome computes the same
  values on a real page.
- Fixture pages are structure-checked (balanced tags, markers, no
  external resources). Visual rendering is pending the owner-run Group T
  Chrome protocol.
- Screenshot capture, CDP clips, IndexedDB storage and quota
  behaviour are verified only against fake harnesses; real
  captureVisibleTab/CDP/IndexedDB behaviour in Chrome is pending
  Group T.
- Nothing in this folder is Chrome-verified. Per-module LV/CV status
  lives in `docs/validation-status.md`; update it in the same change as
  any test or capture change.

## Baseline snapshot regeneration

Only on a deliberate Blueprint shape change, in the same change, with
the reason recorded in `docs/phase-1-todo.md`:

```sh
node -e "
const fs = require('fs');
const { buildFabricatedPage } = require('./tests/capture/fabricated-page');
const { loadCapture } = require('./tests/capture/load-capture');
(async () => {
  const { capture } = loadCapture(buildFabricatedPage());
  const bp = await capture.run('capture');
  bp.capture_id = 'pf-baseline-normalised';
  bp.capture_environment.captured_at = '2026-12-10T00:00:00.000Z';
  fs.writeFileSync('tests/capture/baseline-blueprint.json',
    JSON.stringify(bp, null, 2) + '\n');
})();
"
```

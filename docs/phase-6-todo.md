# PixelForge Phase 6 - Detailed To-Do List (Export and Build Guides)

Scope: Phase 6 of the PixelForge Complete Plan v4 (section 36,
section 3.1-3.4 required exports, section 15 nineteen-part Main
Page structure, section 16 build instruction format, export QA
section 24.4, acceptance sections 40-41), worked against the
Phase 0 audit (`docs/phase-0-audit.md`, gaps G1 separate Header
Guide, G2 separate Footer Guide, G4 nineteen-part structure,
G11 export-QA remainder, G15 results workspace remainder,
G16 design-system depth in exports, G18 build instruction
format remainder) and the Phase 5 close-out
(`docs/phase-5-closeout.md`, Phase 6 handoff contract: package
the Asset Library as an export deliverable, asset mapping as
export part 12, every guide asset reference resolves to a
manifest entry, header/footer guides carry their own grouped
asset subsets, download statuses are facts at export time,
screenshot references stay separate from asset entries, asset
summary counts recomputed from records with parity across
surfaces). This phase turns the single Master Build Prompt into
the four v4 deliverables as separate exports: (1) Main Page
Master Build Prompt in the section 15 nineteen-part structure,
(2) standalone Header Builder Guide, (3) standalone Footer
Builder Guide, (4) Asset Library manifest (JSON and CSV from
Phase 5, integrated into the export set), plus screenshot
references with honest availability, individual downloads and
one user-triggered bundle.

Working rule for this list (owner instruction): slow, detailed,
step by step. An item is ticked only after its **Verify** step
has actually been run and passed. Items are worked in order;
earlier groups unblock later ones. Sub-bullets under an item are
part of that item, not separate items. Owner auto-continue order
(2026-12-10): this phase starts when the previous finishes;
owner decisions at the end of this file are taken on their
recommended defaults, recorded as taken, and reported, not
waited on.

Phase 6 pass criteria (v4 section 36), the bar every group
serves:

- A developer can follow the exported instructions without
  repeatedly guessing.
- Header/footer instructions are independent.
- CSS and asset references are complete and traceable.
- Exports are readable Markdown and structured data.

## Hard rules (apply to every item below)

- Content stays in native editable fields. The HTML widget is
  never recommended in any guide. Every Custom CSS block is
  labelled with the limitation it covers and its exact paste
  location (widget/container, Advanced > Custom CSS), scoped
  with the `selector` keyword (v4 2, 9.4, 15.15, 41).
- No invented values anywhere in any export. Every value
  carries its unit and evidence status (Source / Measured /
  Inferred / Not Detected) where the capture recorded one;
  missing data is stated Not Detected with the reason, never
  filled from the plan examples or baseline pack values dressed
  as target facts (v4 15, 16, 17, 41).
- Token-bearing URL parameters are stripped in every export
  file, including filenames, guide text, manifest copies inside
  the bundle and screenshot reference lines. A planted token in
  a hand-built Blueprint must not survive into any exported
  file (defence in depth, as with form actions).
- No silent downloading and no new network behaviour. Export
  generation fetches nothing. Asset files are never included in
  the bundle and never downloaded by exporting; downloads stay
  explicit and user-triggered per Phase 5 rules. Screenshot
  image bytes enter a bundle only from the explicit bundle
  click, only from the extension IndexedDB, and only in the
  popup flow that can read them; the pill bundle is
  metadata-only and says so.
- Never read input values, passwords, cookies, tokens or hidden
  secrets. No form submission, login, purchase or synthetic-
  click automation beyond the existing auto-menu toggle
  exception; this phase does not widen it.
- Tests run only on local fixtures and fabricated data, never
  on a client live site.
- Extension version stays **0.0.02** (`0.0.2` /
  `version_name 0.0.02`). Manifest permissions unchanged; the
  bundle is a hand-rolled uncompressed ZIP saved through a blob
  anchor, so no `downloads` permission is needed. If a
  permission seems required, stop on that item and report
  instead of changing the manifest.
- Nothing is claimed Chrome-verified (CV) unless it actually ran
  in real Chrome. Local syntax checks and Node tests are LV.
  The combined owner Chrome session (Steps 1-70) is still
  pending, so every module this phase touches starts as LV.
- Do not touch `plugin/` (frozen) or `knowledge-pack/` contents
  (read only). No GitHub push; the parent agent handles push
  and zip.
- Each guide is self-contained: a reader with only that one
  file can build that part. Shared facts (source, capture
  conditions, target environment honesty, build rules) are
  repeated per guide, not referenced as "see Part 1" of another
  file.

## Where export stands today (evidence for this list)

Read from the code at list-writing time; this is the base
Phase 6 builds on, not a rebuild target.

- One export exists: `PixelForgeMasterPrompt.generate()` in
  `extension/prompt-generator.js` (2618 lines) returns a single
  Markdown string. Structure today: title block, Part 1 Global
  setup (page template, pack identity, responsive evidence,
  target environment honesty, global colors/fonts/spacing,
  layout width), header as a collapsible `<details>` part when
  captured (`headerBlock`, line 1283), body sections part
  (per-section hierarchy, container block, element blocks, form
  detail), footer as a collapsible `<details>` part
  (`footerBlock`, line 1369), asset mapping part (Phase 5 J1),
  limitations and QA checklist part (mapping/CSS/asset QA
  counts, limitations, interaction and screenshot summaries,
  builder checklist). No standalone header or footer file is
  produced (G1, G2); the nineteen-part structure is not
  followed (G4): parts 01, 02, 03, 04 are folded into the title
  block and Part 1, parts 09, 10, 11, 13, 14, 15, 16 are folded
  into per-element blocks, part 12 exists as the asset mapping
  part but unnumbered against section 15, part 17 screenshot
  references exist only as limitation lines, part 05 header
  reference and part 19 checklist exist in substance.
- Element blocks are strong and stay: widget choice and reason,
  capability and known limits from the pack, native content/
  style/advanced settings with per-device values and tested
  widths, gap CSS blocks with limitation and placement
  (`gapBlockLines`, `placementLines`), translation honesty
  lines, notes. `scanCssSections` already validates CSS blocks
  in generated text. The asset mapping lines
  (`assetMappingLines`) and the identical asset summary line
  are the Phase 5 wording baseline.
- Export surfaces: popup button `btn-prompt` downloads
  `pixelforge-prompt.md`; pill bar Export Master Prompt
  downloads `pixelforge-master-prompt.md`; both call
  `generate(blueprint, PF_PACK, targetExportOptions())`. Popup
  also has asset manifest JSON/CSV buttons
  (`pixelforge-asset-manifest.json/.csv`). Filenames carry no
  host or date. The service worker injects the prompt stack
  into the page for the pill (`PF_INJECT_PROMPT_STACK`:
  knowledge, privacy, asset-library, css-translation, mapper,
  target-ui, prompt-generator, in that order).
- Screenshot evidence: `blueprint.screenshots.entries` carry
  id, type, section_id, method, status (captured /
  captured-not-stored / not-detected), reason, seams and
  normalization facts; image bytes live in IndexedDB through
  `extension/capture-store.js` (`getScreenshot(ref)`), readable
  from the popup (capture-store.js is in the popup script
  list) but not from the pill, which runs in page context where
  IndexedDB belongs to the page origin. Section records carry
  `screenshot_ref`. Responsive and open-state shots are entries
  too. No export includes image bytes today.
- The Blueprint `exports` field is still the derived
  placeholder ("Produced in Phase 6",
  `schemas/blueprint.schema.json`); nothing records that an
  export was made, which files it contained, or its QA result.
- Export QA (v4 24.4) has no checks of its own: capture,
  measurement, mapping, CSS and asset QA families exist in
  `capture_qa`, but nothing verifies the nineteen parts, guide
  separation, CSS copy-pasteability in the final text, or
  screenshot reference resolution at export time (G11
  remainder).
- Test baseline at phase start: 527 tests passing
  (`node --test "tests/**/*.test.js"`, re-run at list-writing
  time). The mapping baseline snapshot
  (`tests/capture/mapping-baseline.json`) embeds the full
  generated prompt for five fabricated cases, so restructuring
  `generate()` changes it deliberately and must be regenerated
  with the reason recorded, widget choices unchanged.

## Group A - Test foundation (closes: G4/G1/G2 test base)

### [x] A1. Fabricated export harness
- Reuse the Phase 3/5 fabricated Blueprint harness; add export
  cases: full page with header, sections, footer, assets,
  screenshots (captured, not-stored, not-detected, seamed),
  responsive records; page without header; page without
  footer; section-only capture; zero assets; zero screenshots;
  planted token-bearing URLs in source, asset and screenshot
  fields.
- Verify: harness loads in Node, cases build without the
  mapper throwing, planted markers present pre-export.

### [x] A2. Baseline export snapshot decision
- Record the current single-prompt output shape for the harness
  cases (part headings in order) as the pre-Phase-6 baseline;
  note that `mapping-baseline.json` prompt text will be
  regenerated deliberately in Group C with widget choices
  asserted unchanged separately.
- Verify: baseline file written; a test asserts the old part
  headings so the restructure diff is visible, then is updated
  in Group C with the reason recorded.

### [x] A3. Validation-status rows
- Add Phase 6 rows to `docs/validation-status.md` starting LV.
- Verify: rows present, no CV claim anywhere.

## Group B - Export set model (closes: G4 model, v4 3, 36)

### [x] B1. Export set builder
- `generateExports(blueprint, pack, options)` in
  `extension/prompt-generator.js`: runs the mapper once,
  returns the file set as records (kind, filename, mime,
  content for text files) for main guide, header guide, footer
  guide, asset manifest JSON, asset manifest CSV, plus the
  export QA result (Group I) and a summary line. Pure: no DOM,
  fetch or chrome references; does not mutate the Blueprint
  except through the mapper's existing derived fields.
- Verify: Node test builds the set from harness cases; mapper
  runs once (decision count stable); Blueprint raw capture
  fields unchanged.

### [x] B2. Filenames
- Deterministic, dated, host-scoped filenames per D1:
  `pixelforge-<host>-<yyyymmdd>-main-page-guide.md`,
  `-header-guide.md`, `-footer-guide.md`,
  `-asset-manifest.json`, `-asset-manifest.csv`,
  `-export-bundle.zip`; host sanitized, token-free, unknown
  host falls back to `page`; date from export time, injectable
  for tests.
- Verify: filename unit tests incl. hostile host strings,
  ports, IDN-ish input, missing source.

### [x] B3. Blueprint exports record
- Fill the `exports` placeholder additively under
  schema_version 1.0: last export record (generated_at, file
  kinds and filenames, guide part counts, export QA counts,
  screenshot byte inclusion yes/no with reason, evidence
  label). Schema union placeholder-or-recorded, old Blueprints
  validate unchanged; store and service-worker validation
  reject malformed records and any filename carrying a token
  parameter.
- Verify: schema tests old/new/malformed; validation rejects
  planted token filename by name.

### [x] B4. Summary parity
- One export summary line (files produced, QA pass/fail
  counts, screenshot availability) recomputed from the set,
  byte-identical in core, popup and pill status text.
- Verify: parity test across the three surfaces, counts match
  the file set.

## Group C - Main Page guide, nineteen parts (closes: G4, G16, G18)

### [x] C1. Part scaffolding
- `generate()` returns the Main Page guide with exactly the
  section 15 headings `## 01. Source Website Analysis` through
  `## 19. Final Elementor Build Checklist`, in order, each
  part present even when its data is Not Detected (stated with
  reason, never omitted, never padded with invented values).
- Verify: heading order test on every harness case; empty-data
  case still has all nineteen parts with Not Detected lines.

### [x] C2. Parts 01-04 from existing evidence
- 01 source analysis (URL token-stripped, title, capture
  date/time, tested viewports, source type if recorded else
  Not Detected, capture limitations, screenshot reference
  summary pointing at part 17); 02 global design system
  (colors and roles, typography and font sources, spacing
  scale, widths, radius and shadow tokens, button and icon
  tokens where recorded, asset/font notes); 03 desktop layout
  geometry (viewport, content max-width and gutters with
  evidence, section widths/heights/positions/spacing from
  section records, alignment, grid/flex behaviour, overlaps);
  04 breakpoint and responsive analysis (existing responsive
  evidence lines: tested widths, authored breakpoints,
  observed ranges, transitions, Elementor mapping, unverified
  thresholds). Global setup instructions (template, pack
  identity, target honesty, Kit globals) move into 01/02
  without losing wording substance.
- Verify: content tests per part on harness cases; no baseline
  value presented as target fact; token scan clean.

### [x] C3. Parts 05-08 structure
- 05 header reference: short summary plus the header guide
  filename, no duplicated build instructions; absent header
  stated Not Detected with the capture instruction. 06
  section-by-section reconstruction (existing section blocks:
  name, purpose, geometry, background, structure, content and
  asset references, interaction, responsive differences,
  confidence/evidence, screenshot ref). 07 one explicit
  container hierarchy tree for the whole page derived from the
  mapped sections. 08 widget placement and configuration
  (existing element blocks, unchanged in substance).
- Verify: part 05 contains no element blocks; tree contains
  every section and element title from part 08; counts match.

### [x] C4. Parts 09-11 analysis
- 09 exact typography and spacing (per-element font and
  spacing values collected from mapped elements with units and
  evidence, responsive changes); 10 background and pattern
  reconstruction (per-section background analysis, gradients,
  overlays, pseudo-elements, native settings vs CSS placement
  pointers); 11 border, radius and shadow analysis (per-side
  border, four-corner radius incl. asymmetric, shadows, hover
  differences) from captured styles. Values traced to capture
  records; absent values Not Detected, never defaulted.
- Verify: planted asymmetric radius and gradient appear in
  10/11 with evidence; zero-data case states Not Detected.

### [x] C5. Parts 12-16
- 12 asset mapping: existing Phase 5 asset mapping lines
  unchanged in substance, manifest filenames named, summary
  line identical. 13 hover/focus/animation behaviour
  (interaction inventory, forced-state evidence, animation
  libraries, native mapping vs limitation, manual actions).
  14 native capability check (mapping summary, controls used,
  unavailable controls, widget limitations, addon
  recommendations with justification or the none line). 15
  Custom CSS translation and placement (CSS translation
  summary plus an index of every gap block: target element,
  limitation, paste location; blocks themselves stay with
  their elements in part 08 and are cross-referenced, not
  duplicated). 16 tablet and mobile instructions (per-section
  responsive change summaries, container direction/order,
  widths/gaps, typography, visibility, image crop, header and
  footer references to their guides).
- Verify: every gap block in part 08 appears in the part 15
  index exactly once; asset counts match manifest; part 16
  names only tested widths.

### [x] C6. Parts 17-19 and baseline regeneration
- 17 screenshot references (Group G lines), 18 known
  limitations and confidence (existing limitations content
  plus confidence summary by section/component and evidence
  class counts), 19 final build checklist (existing checklist,
  widths from actual tests). Regenerate
  `mapping-baseline.json` prompt text deliberately; widget
  choices asserted unchanged by the existing baseline test
  parts.
- Verify: full suite green; baseline diff limited to prompt
  text; checklist widths trace to tested widths.

## Group D - Header Builder Guide (closes: G1, v4 3.2)

### [x] D1. Standalone header guide
- Own title block (source, capture conditions, target honesty,
  build rules repeated), Theme Builder workflow, hierarchy,
  container block, structure record (logo with intrinsic and
  rendered dimensions and link, nav order/labels/levels,
  dropdown and mega-menu behaviour, icons, CTAs, sticky and
  scroll state, mobile toggle and auto-menu evidence, header
  changes per tested viewport, desktop-to-mobile transition),
  element blocks, header asset subset (Group F), header
  screenshot references (Group G), limitations, confidence
  and its own QA checklist. No `<details>` wrapper, no
  reference to main guide parts.
- Verify: guide builds alone from harness case; contains no
  body section content; no "Part 1" cross-reference; keyboard
  behaviour Not Detected unless recorded.

### [x] D2. Absent header honesty
- No captured header produces the guide file anyway (D4)
  stating Not Detected, why (not captured / not detected /
  section-only capture), and how to capture it (Scan Header /
  Pick Header), with no invented header instructions.
- Verify: absent-header case file exists, contains no element
  blocks and no Theme Builder build steps presented as fact.

## Group E - Footer Builder Guide (closes: G2, v4 3.3)

### [x] E1. Standalone footer guide
- Same self-containment as D1: Theme Builder workflow,
  hierarchy, container block, structure record (rows, columns,
  logo and brand text, link groups with order, social icons
  and destinations, newsletter/form placement, contact and
  copyright content, background/overlay/border/separator
  facts, typography/spacing/alignment, column widths and
  gaps, responsive stacking, link/icon hover and focus),
  element blocks, footer asset subset, footer screenshot
  references, limitations, confidence, own QA checklist.
- Verify: guide builds alone; no body/header content; stacking
  claims name tested widths only.

### [x] E2. Absent footer honesty
- Mirror of D2 for the footer.
- Verify: absent-footer case as D2.

## Group F - Asset manifest integration (closes: Phase 5 handoff)

### [x] F1. Manifest files in the set
- Manifest JSON and CSV in the export set come from
  `buildManifest`/`buildManifestCsv` unchanged (deterministic,
  excluded entries, provenance, licence notes, possibly-
  expired labels kept); filenames per B2; popup manifest
  buttons keep working and produce identical content.
- Verify: byte-equality with Phase 5 builders on harness
  cases; counts reconcile with part 12.

### [x] F2. Header/footer asset subsets
- Header and footer guides list their grouped asset subsets
  from `used_in[]` locations with full record lines, reused
  assets cross-referenced to the manifest and the other
  guide, never duplicated silently; every asset id in any
  guide resolves to a manifest entry (reference resolution
  re-run over all three guides).
- Verify: planted dangling id in a guide fails resolution by
  name; reuse case cross-references both ways.

### [x] F3. Status honesty at export time
- Guides state the recorded download status per asset at
  export time; a planted downloaded-without-record claim is
  called out, not repeated, in all three guides.
- Verify: planted claim test per guide.

## Group G - Screenshot references (closes: G4 part 17, v4 6, 15.17)

### [x] G1. Reference lines per guide
- Part 17 (main) and the header/footer screenshot sections
  list every entry: id, type, section, viewport or width,
  method, status, stored filename when bytes are bundled
  (Group H) or the honest availability line (bytes in
  extension IndexedDB on the capture device / captured-not-
  stored with reason / Not Detected with reason), seams marked
  as capture artifacts, normalization facts where recorded.
  Section screenshot_ref values resolve to entries or are
  named unresolved.
- Verify: harness entries of every status render correctly;
  planted unresolved ref named; no entry claims bytes that are
  not in the bundle.

### [x] G2. No-screenshot honesty
- Zero entries states Not Detected and tells the builder to
  compare against the source page; responsive and open-state
  shots labelled with their widths and states.
- Verify: zero case and width/state labelling tests.

## Group H - Bundle packaging (closes: v4 3, 36 packaging)

### [x] H1. Pure ZIP writer
- Hand-rolled uncompressed ZIP (store method, CRC32, UTF-8
  filenames, fixed timestamps from export time) in a pure
  module or prompt-generator section: no DOM/fetch/chrome, no
  dependency, deterministic for identical input. Text files
  and optional screenshot byte entries (Uint8Array) supported;
  duplicate filenames refused by name.
- Verify: Node test unzips the output with an independent
  reader (central directory walk + CRC check), byte-identical
  round trip; duplicate name refused.

### [x] H2. Bundle contents
- Bundle contains the three guides, manifest JSON and CSV,
  and, only when the caller supplies screenshot bytes from
  IndexedDB (popup flow, explicit click), `screenshots/`
  image files named from entry ids; guide reference lines and
  bundle contents agree exactly (Group G). Pill bundle carries
  no image bytes and its guides say metadata-only. Asset files
  are never bundled.
- Verify: bundle listing tests for popup-shape and pill-shape
  inputs; no asset URL fetched (seam assertion); agreement
  check between references and entries.

### [x] H3. Individual downloads stay
- Each deliverable remains individually downloadable; bundle
  is an addition, not a replacement.
- Verify: UI wiring tests in Group K assert every button.

## Group I - Export QA (closes: G11 remainder, v4 24.4)

### [x] I1. Export QA checks
- Checks computed over the finished export set: nineteen
  parts present in order; header/footer guides separate and
  self-contained (no main-guide part references); every asset
  reference resolves; every CSS block copy-pasteable (fenced,
  selector-scoped) with placement instructions; screenshot
  references present and resolving or honestly absent;
  confidence and limitations visible in each guide; no token
  parameters in any file; HTML widget never recommended; no
  em/en dashes; filenames token-free. Each check pass/fail/
  not-applicable with detail.
- Verify: clean harness set passes; planted violations (part
  removed, dangling asset id, unscoped CSS, token URL, HTML
  widget recommendation) each fail their named check.

### [x] I2. QA surfacing
- Export QA counts in the summary line (B4), failures listed
  in part 18 and the header/footer limitations, export still
  produced (D6) with failures visible in popup/pill status;
  counts recorded in the Blueprint exports record (B3).
- Verify: planted failure appears in all surfaces; clean set
  shows pass counts; nothing silently blocked.

## Group J - Privacy and provenance (closes: v4 26, 27 export side)

### [x] J1. Marker scan over exports
- Privacy marker scan (Phase 5 K2 pattern) over all exported
  files and bundle text entries: planted password, token,
  cookie and form-value markers never appear; source URL,
  asset URLs, form actions and screenshot lines token-free.
- Verify: scan test over the full set incl. bundle entries.

### [x] J2. Provenance scan
- `tools/scan-knowledge-provenance.js` extended to any new
  module and this to-do; 0 findings. No Elementor Pro source
  text in guides beyond identifiers, setting keys, selectors
  and original-words behaviour notes from the pack.
- Verify: scan run recorded with file count.

## Group K - UI wiring (closes: G15 export remainder, v4 4)

### [x] K1. Popup export panel
- Buttons: Download Main Page Guide, Download Header Guide,
  Download Footer Guide, Download Export Bundle (.zip),
  keeping manifest JSON/CSV buttons; disabled honestly with no
  capture; bundle click reads screenshot bytes from IndexedDB
  and warns they may show visible page content; status line
  carries the B4 summary; exports record persisted on the
  stored Blueprint.
- Verify: panel model/wiring tests; disabled state; summary
  parity; manifest and version unchanged.

### [x] K2. Pill parity
- Pill Export action downloads the bundle (guides + manifest,
  metadata-only screenshots, labelled) through the existing
  prompt stack; summary line identical to popup; loader lists
  updated in order if a new module is added (popup scripts,
  service-worker stack, pill parity assertions).
- Verify: loader-order test; pill bundle shape test; summary
  parity test.

### [x] K3. README honesty
- README export section rewritten: four deliverables, nineteen
  parts, filenames, bundle contents and screenshot byte
  rules, LV labelling; claims grep-audited against code.
- Verify: README claim tests; manifest diff empty.

## Group L - Validation and close-out

### [x] L1. Full local validation
- `node --check` every extension and tools JS file; full
  suite; schema validation over export shapes; manifest and
  version assertions; provenance scan. Exact counts recorded.
- Verify: counts in close-out, all green.

### [x] L2. Chrome protocol extension
- Append Phase 6 steps after Step 70 in
  `docs/chrome-validation-protocol.md`: individual guide
  downloads, bundle download and unzip contents, screenshot
  bytes present from popup and absent-labelled from pill,
  absent header/footer stub guides, export QA failure
  visibility, filenames. Expected and Evidence lines, exact
  button names.
- Verify: step numbering continuous; names match popup/pill.

### [ ] L3. Owner Chrome execution
- Pending-owner per D8: Phase 6 steps join the one combined
  session (Steps 1-70 plus Phase 6). Sole unticked item
  expected at close-out.
- Verify: unticked with pending-owner note; nothing CV.

### [x] L4. Pass-criteria review (v4 section 36)
- Verdict per criterion on local evidence, limits named.
- Verify: close-out section present, no CV claim.

### [x] L5. Gap-status update and Phase 7 handoff
- G1, G2, G4, G11 export remainder, G15 export remainder, G16
  export remainder, G18 remainder statuses; handoff contract
  for Phase 7 real-site validation (what to measure on
  authorized sites, export completeness checks to run there).
- Verify: close-out handoff present.

## Owner decisions (taken on recommended defaults, auto-continue)

Recorded as taken 2026-12-10 under the owner auto-continue
order; reported in the phase report, not waited on.

- **D1 Filenames**: host-and-date scoped names (B2) over the
  old fixed names. Taken.
- **D2 Bundle format**: hand-rolled uncompressed ZIP, no
  dependency, no new permission. Taken.
- **D3 Screenshot bytes**: included only in the popup bundle
  on the explicit bundle click, with a visible-content
  warning; pill bundle metadata-only and labelled. Taken.
  Flagged risky: screenshots can show whatever was visible on
  the captured page; user-triggered only, never automatic,
  and guide references state availability honestly.
- **D4 Absent header/footer**: stub guide file produced
  stating Not Detected and how to capture, so the export set
  always carries all four deliverables. Taken.
- **D5 `generate()` compatibility**: returns the nineteen-part
  Main Page guide; old part numbering replaced; mapping
  baseline prompt text regenerated deliberately with widget
  choices unchanged. Taken.
- **D6 Export QA failures**: export still produced, failures
  listed in part 18, guide limitations and status line; never
  silently blocked and never hidden. Taken. Flagged: a
  failing export can still be downloaded, by design, with the
  failures named inside it.
- **D7 Exports record**: last-export record persisted on the
  stored Blueprint (filenames, counts, QA), guide content
  itself not stored. Taken.
- **D8 Chrome validation**: one combined owner session after
  Phase 6 covering Steps 1-70 plus Phase 6 steps. Taken.

## Fenced out of Phase 6

- Phase 7 real-site validation on authorized sites; Phase 8
  permission review, hardening and release decision.
- Device View preview (owner plan pending, explicitly
  deferred); results workspace beyond the export panel (G15
  remainder stays Phase 8); automated screenshot correction
  and visual comparison workflow (v4 25, future); WordPress
  companion plugin and every section 39 deferred feature;
  asset file downloading changes (Phase 5 rules stand);
  screenshot capture changes (Phases 1-2 stand).

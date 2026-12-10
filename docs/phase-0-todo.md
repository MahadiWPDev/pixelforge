# PixelForge Phase 0 — Detailed To-Do List

Scope: Phase 0 of the PixelForge Complete Plan v4 (existing foundation audit +
small code-hygiene fixes). No Phase 1 feature work. No changes to `plugin/`,
no changes to `knowledge-pack/` contents, no version change (stays 0.0.02).

Working rule for this list: an item is ticked only after its verification
step has actually been run and passed. Items are worked strictly in order.

---

## Part A — Current-state audit (deliverable: docs/phase-0-audit.md)

### [x] A1. Module inventory of the extension
- [x] A1.1 List every file under `extension/` (code, styles, icons, docs).
- [x] A1.2 For each JS module, read its header comment and entry points and
      write one or two sentences on what it does and which other modules it
      depends on.
- [x] A1.3 For each module, record validation status honestly:
      "locally validated (syntax / Node tests)" vs "verified in real Chrome".
      Nothing is Chrome-verified unless there is evidence in the repo.
- [x] A1.4 Check for any test files inside the repo (tests/ folder, fixtures).
- Verify: every file in `find extension -type f` appears in the inventory;
  validation claims match evidence found in the repo (no test folder means
  no in-repo test evidence, and that is stated).

### [x] A2. Knowledge Pack provenance and versioning vs v4 section 8
- [x] A2.1 Read `knowledge-pack/meta.json` fully: source site, WP/PHP/theme/
      Elementor/Pro versions, dump route, counts, enrichment record.
- [x] A2.2 Read `widgets-index.json` and `whitelist.json` headers: totals,
      free/Pro split, whitelist count, atomic exclusions.
- [x] A2.3 Compare against v4 section 8.1 baseline facts (153 widgets, 130
      whitelist, 23 atomic excluded, 48,665 control entries, 10,961 unique,
      16 group types / 2,286 fields) and note matches or differences.
- [x] A2.4 Assess versioning against section 8.2: which per-widget profile
      fields exist in the pack, which are missing (for example evidence
      source and last validation date per widget, version fields per widget).
- [x] A2.5 Record how the pack reaches the extension (distill step) and the
      current GitHub sync problem for the 1.38 MB generated file.
- Verify: every number quoted in the audit is re-read from the JSON files at
  writing time, not copied from the plan or the README.

### [x] A3. Permissions audit vs v4 sections 26-29
- [x] A3.1 Read `extension/manifest.json`: permissions, host_permissions,
      action, background, version fields.
- [x] A3.2 Map each permission to the code that actually uses it (grep for
      chrome.debugger, chrome.scripting, chrome.storage, captureVisibleTab,
      fetch to wp-json).
- [x] A3.3 Compare with section 26 (minimum permissions, activeTab-first,
      debugger as explicit optional mode) and section 29 (optional
      high-fidelity path, user informed, cancellable, state restored).
- [x] A3.4 Flag anything broader than needed (for example install-time
      `debugger`, all-sites host_permissions, indefinite local persistence
      of captured Blueprints) with the exact code location.
- Verify: each flagged item names the manifest line and the consuming code
  file; each kept permission names its consumer.

### [x] A4. Gap list against the v4 specification
- [x] A4.1 Evidence labels (section 17) and confidence scoring (section 18):
      grep mapper.js, prompt-generator.js, capture.js for evidence tagging
      and per-property confidence; record present/partial/missing.
- [x] A4.2 Blueprint data model (section 23): list the top-level fields the
      current Blueprint actually has (from capture.js assembleBlueprint) and
      the component fields (from captureComponent); diff against section 23.
- [x] A4.3 Screenshot engine (section 6): what compare.js and popup.js
      actually capture (visible tab only, downscaled, mark/compare) vs the
      section 6.1 screenshot types; record the gap.
- [x] A4.4 Asset library (sections 3.4, 20-22): what capture.js collects
      into `assets` today vs the asset record fields and statuses required.
- [x] A4.5 Header/Footer guides (sections 3.2-3.3): confirm they are
      collapsible parts inside one prompt file today, not separate exports;
      note what the separate guides additionally require.
- [x] A4.6 Export structure (section 15, items 01-19): map the current
      prompt-generator parts (Global setup, Header, Sections, Footer,
      Limitations/QA) against the 19 required parts, item by item.
- [x] A4.7 Target environment detection (section 8.3): check whether
      anything detects or asks about the destination Elementor/Pro version
      or labels capabilities unverified.
- [x] A4.8 Breakpoints (section 7): compare responsive.js ladder and merge
      logic against 7.1 (configurable ladder), 7.2 (layout-change
      detection), 7.3 (breakpoint discovery with bounded vs confirmed
      thresholds), 7.4 (target mapping).
- [x] A4.9 CSS translation (section 9): compare mapper.js against the 9.1
      pipeline steps, 9.2 native-first list, 9.3 selector rules, 9.4
      placement instruction fields, 9.6 feature coverage; note the missing
      validation and unsafe-rule filtering steps.
- [x] A4.10 QA checklists (section 24): what exists today (builder-facing
      checklist at the end of the prompt) vs the four QA families in
      24.1-24.4; also note section 25 comparison status.
- [x] A4.11 Additional gaps worth recording: sections 4.3 (results
      workspace), 5 (capture schema depth), 10-14 (design system,
      typography, backgrounds, borders/shadows, interactions), 16 (build
      instruction format), 27 (privacy status), 28 (schemas/tests layout).
- [x] A4.12 Assign each gap a closing phase (1-8) from sections 30-38 and a
      priority (P0 blocks v1 acceptance, P1 needed for v1 quality, P2 can
      follow), and sort the table by priority.
- Verify: every row cites the v4 section number and the concrete file or
  function inspected; no row is based on the README alone.

### [x] A5. Section 43 open questions
- [x] A5.1 Go through questions 1-10 one by one.
- [x] A5.2 For each: state whether the current code answers it (with the
      file evidence), partially answers it, or leaves it open, and what
      test would close it.
- Verify: all 10 questions appear in the audit, none marked solved without
  code or test evidence.

### [x] A6. Write and self-check docs/phase-0-audit.md
- [x] A6.1 Assemble A1-A5 into the audit document with clear headings.
- [x] A6.2 Re-read the document once against the repo for accuracy
      (numbers, file names, statuses).
- Verify: spot-check three factual claims in the document against the
  files they cite; fix any mismatch before ticking.

---

## Part B — Code hygiene fixes (no new features)

### [x] B1. Defer the WordPress building path in popup.html
- [x] B1.1 Keep all element IDs and popup.js wiring untouched (btn-send,
      wp-url, wp-token must keep working for the frozen plugin).
- [x] B1.2 Label the Send to WordPress button as deferred/frozen for v1.
- [x] B1.3 Add a short visible note in the settings area: WordPress
      building is deferred, not part of v1 (v4 section 39); the companion
      plugin is frozen at 0.0.02; the fields remain only for sites already
      running that frozen plugin.
- [x] B1.4 Confirm the Blueprint JSON download is untouched and not
      labelled deferred (it is the internal data model export).
- Verify: popup.html still contains ids btn-send, wp-url, wp-token;
  popup.js needs no changes; the deferred wording is visible in the HTML
  source next to both the button and the settings fields.

### [x] B2. README alignment for the deferred path and stale references
- [x] B2.1 Mark the Send to WordPress flow as deferred (v4 section 39) in
      the "Download or send" section and the "Settings and pairing"
      section, without deleting the pairing documentation.
- [x] B2.2 Remove the stale reference to the removed `prompt.js` file
      (rephrase the Master Build Prompt v2 bullet).
- [x] B2.3 Find any other README wording that describes the old
      single-file knowledge or the WP send as a current v1 feature and
      correct it. (The pack-knowledge file description itself is updated
      in B5 after chunking.)
- Verify: `grep -n "prompt.js" extension/README.md` returns nothing except
  prompt-generator.js matches; deferred wording present in both sections.

### [x] B3. Rewrite tools/distill-knowledge.js to emit loader + chunks
- [x] B3.1 Design: loader file `extension/knowledge/pack-knowledge.js`
      carries core data only (generated_from, blacklist, counts, container,
      advanced_shared, breakpoints, style_system) plus a widget index:
      per-widget metadata (name, title, pro, categories,
      advanced_selector_target, behaviour_coverage, blacklisted flag)
      WITHOUT controls and behaviour text.
- [x] B3.2 Chunk files `extension/knowledge/pack-widgets-N.js`: each
      appends full widget records (controls, capability, render_structure,
      limitations) into `window.PF_PACK.widgets`, in whitelist order,
      replacing the index entries for those widgets.
- [x] B3.3 Chunking algorithm: accumulate records in order; start a new
      chunk when the serialized chunk would exceed a byte budget chosen
      so every finished chunk file is under 110 KB including its wrapper.
- [x] B3.4 Chunk wrapper must work in all three runtime contexts: popup
      page (window), content-script page context (window), service worker
      (globalThis via importScripts), and Node (globalThis) for tests.
      It must not fail if the loader has not run yet (create the shell).
- [x] B3.5 Loader keeps the module.exports behaviour for Node tests and
      records the chunk file list inside PF_PACK (for example
      `knowledge_files`) so loaders can be checked against it.
- [x] B3.6 Update the script header comment: generated files, regeneration
      command, chunk layout, size rationale (GitHub single-argument sync
      limit of about 128 KB).
- Verify: script runs cleanly; it prints widget/control counts matching
  the pre-change run (130 entries, 10,664 widget controls) and the list of
  generated files with sizes; every chunk is under 110 KB (checked with
  `wc -c` in B4).

### [x] B4. Regenerate and validate the knowledge files
- [x] B4.1 Delete the old generated pack-knowledge.js output by
      regenerating (the script overwrites the loader path; stale chunk
      files from any earlier run must be removed first if counts differ).
- [x] B4.2 Run `node tools/distill-knowledge.js`.
- [x] B4.3 `node --check` the loader and every chunk file.
- [x] B4.4 `wc -c` the loader and every chunk; confirm chunks under
      110 KB and record the loader size.
- Verify: all node --check calls pass; sizes recorded for the report;
  chunk count matches the script output.

### [x] B5. Update every knowledge loader to load loader + chunks in order
- [x] B5.1 popup.html: script tags become elementor-knowledge.js, loader,
      then pack-widgets-1..N in order, before mapper.js and
      prompt-generator.js.
- [x] B5.2 background/service-worker.js: the PF_INJECT_PROMPT_STACK file
      list gains loader + all chunks in order (page context needs full
      widget records for the mapper).
- [x] B5.3 background/service-worker.js breakpointsSource(): the
      importScripts of the loader alone is sufficient (it only reads
      PF_PACK.breakpoints, which lives in the loader); confirm no other
      service-worker code path needs widget controls from importScripts.
- [x] B5.4 Check pill/pill.js: it loads no knowledge files itself (it
      requests PF_INJECT_PROMPT_STACK); confirm and note, no change if so.
- [x] B5.5 Update the extension/README.md file-table row and the
      Knowledge-Pack mapping bullet to describe loader + chunks.
- Verify: grep the repo for `pack-knowledge.js` references and confirm
  each one is either the loader reference or part of a complete
  loader + chunks sequence; no loader list omits a chunk.

### [x] B6. Node smoke test for the chunked knowledge
- [x] B6.1 Write a throwaway Node test (in /tmp, not the repo) that loads
      the loader and all chunks in order into the global scope
      (vm.runInThisContext or equivalent).
- [x] B6.2 Assert PF_PACK exists, PF_PACK.widgets has all 130 whitelist
      entries, and every non-blacklisted widget has a non-empty controls
      array; assert the blacklisted `html` entry exists with empty
      controls and its blacklisted flag.
- [x] B6.3 Assert container controls (454) and advanced shared controls
      (295) are present in the loader data, and spot-check one known
      widget (heading) for expected control ids (for example
      typography_font_size present).
- [x] B6.4 Also smoke-test the mapper + prompt-generator against the
      chunked knowledge with a minimal fabricated blueprint, confirming
      prompt generation still works end to end.
- Verify: the test prints PASS for every assertion; any failure is fixed
  at the source (distill script or loader lists) and the test re-run.

### [x] B7. Final validation sweep
- [x] B7.1 `node --check` every changed JS file (distill script,
      service-worker.js, generated files; popup.js unchanged unless
      needed).
- [x] B7.2 Re-read the final popup.html and README diffs for wording
      accuracy (deferred means deferred; nothing promises the WP path as
      a v1 feature).
- [x] B7.3 Confirm untouched areas: `plugin/`, `knowledge-pack/`, and
      manifest version fields (0.0.2 / 0.0.02) unchanged.
- [x] B7.4 Update this to-do file: every item ticked, or any item left
      open is named with the reason.
- Verify: commands above all pass; git-style diff review of changed
  files shows only intended changes.

### [x] B8. Report back
- [x] B8.1 Report: audit doc path, top gaps in priority order, chunking
      results (file count and sizes), the UI change for the deferred WP
      path, and validation results, separating locally validated from
      Chrome-verified (none).
- Verify: the report's numbers match B4/B6 outputs exactly.

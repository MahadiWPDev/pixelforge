# Phase 6 Close-Out: Export and Build Guides

Date: 2026-12-10. Status: complete on local evidence (LV only, not Chrome-verified). Owner Chrome execution is pending-owner
(item L3, the sole unticked item in `docs/phase-6-todo.md`).
Nothing in Phase 6 is CV until the combined protocol session
(Steps 1-76) is run with dated evidence.

## What shipped

The four v4 deliverables are now separate exports:

1. Main Page Master Build Prompt following the section 15
   nineteen-part structure in order, from `01. Source Website
   Analysis` to `19. Final Elementor Build Checklist`.
2. Standalone Header Builder Guide file, self-contained with
   Theme Builder instructions, element blocks, responsive
   behaviour, asset subset, screenshot references, limitations
   and its own checklist.
3. Standalone Footer Builder Guide file, same self-containment.
4. Asset Library manifest export (JSON and CSV from Phase 5)
   integrated into the export set, byte-equal to the Phase 5
   builders, excluded entries kept.

Plus: host-and-date filenames, an individual download per
guide, a single export bundle ZIP (hand-rolled uncompressed
store method, no dependency, no new permission), screenshot
references with honest availability in Part 17, a ten-check
export QA family, and an exports record persisted on the
Blueprint (filenames, kinds, counts, QA; guide content never
stored).

## Owner decisions taken (auto-continue, recommended defaults)

- D1 Filenames: host-and-date scoped names for all six files.
- D2 Bundle format: hand-rolled uncompressed ZIP, store method.
- D3 Screenshot bytes: included only in the popup bundle on an
  explicit bundle click, with a visible-content warning; the
  pill bundle is metadata-only and labelled. RISKY DEFAULT,
  flagged: screenshots can show whatever was visible on the
  captured page. Mitigations are the explicit click, popup-only
  inclusion, warning text in the popup and status line, and
  honest Part 17 references. The owner may narrow this later.
- D4 Absent header/footer: an honest Not Detected stub guide
  file is produced, so the export set always carries all four
  deliverables. No invented build instructions.
- D5 `generate()` compatibility: returns the nineteen-part Main
  Page guide; old part numbering replaced; mapping baseline
  prompt text regenerated deliberately with widget choices
  asserted unchanged.
- D6 Export QA failures: the export is still produced and
  downloaded, with failures named in Part 18, the guide
  limitations and the status line. RISKY DEFAULT, flagged: a
  failing export can still be downloaded by design, never
  silently blocked and never hidden.
- D7 Exports record: last-export record persisted on the stored
  Blueprint; guide content itself not stored.
- D8 Chrome validation: one combined owner session after
  Phase 6 covering Steps 1-76.

## Groups completed

All twelve groups A-L completed on local evidence: 33 of 34
items ticked after their Verify steps passed. Sole unticked
item: L3 Owner Chrome execution, pending-owner.

- A Test foundation, B Export set model, C Main Page guide
  nineteen parts, D Header Builder Guide, E Footer Builder
  Guide, F Asset manifest integration, G Screenshot
  references, H Bundle packaging, I Export QA, J Privacy and
  provenance, K UI wiring, L Validation and close-out.

## Validation counts (2026-12-10, local)

- Full suite: 548 tests, 548 pass, 0 fail
  (`node --test "tests/**/*.test.js"`; baseline was 527 before
  Phase 6, plus 21 new Phase 6 tests).
- `node --check`: 37 extension/tools JS files pass.
- Provenance scan: 32 files, 0 findings.
- Manifest version `0.0.2`, `version_name 0.0.02`, permissions
  unchanged (`activeTab`, `scripting`, `storage`, `debugger`;
  HTTP/HTTPS host access; no `downloads` permission).
- `plugin/` and `knowledge-pack/` untouched.
- Everything LV, nothing CV.

## Pass criteria (v4 section 36), local evidence

- A developer can follow the exported instructions without
  repeatedly guessing: met on local evidence. Every guide is
  self-contained, parts trace to capture evidence, Not
  Detected is stated plainly instead of invented values.
  Chrome confirmation pending-owner.
- Header/footer instructions are independent: met on local
  evidence. Separate files, no collapsible parts, no main-guide
  part references, absent cases produce honest stubs.
- CSS and asset references are complete and traceable: met on
  local evidence. Part 15 indexes every Custom CSS gap block
  exactly once; every guide asset id resolves to a manifest
  entry including excluded entries; export QA checks both.
- Exports are readable Markdown and structured data: met on
  local evidence. Three Markdown guides plus manifest JSON/CSV
  and a bundle ZIP.

## Gap statuses

- G1 (separate Header guide): closed for Phase 6 scope, LV.
- G2 (separate Footer guide): closed for Phase 6 scope, LV.
- G4 (export nineteen-part structure): closed, LV. Parts 12
  and 17 now exist as Asset Mapping and Screenshot References.
- G11 export-QA remainder: closed for export scope, LV.
- G15 export remainder (results/export surface): closed for
  the export panel scope, LV. A fuller results workspace
  remains out of scope.
- G16 export remainder: closed for export scope, LV.
- G18 remainder: closed for export scope, LV.

## Phase 7 handoff contract

- `generateExports(blueprint, pack, options)` in
  `extension/prompt-generator.js` is the single export entry:
  five files (main, header, footer, manifest_json,
  manifest_csv), filenames, QA checks/counts, summary line and
  exports record. Phase 7 validation must use this entry, not
  re-derive exports.
- Bundle shape: popup bundle may carry `screenshots/*.png`
  bytes on explicit click; pill bundle is metadata-only. Asset
  files are never bundled and never downloaded by exporting.
- Export QA failures never block download (D6) and are always
  named. Phase 7 must record QA counts per validated site.
- Screenshot references stay separate from asset entries.
  Download statuses are facts at export time; never claim a
  download without a record.
- Real-site validation (Phase 7) runs only on authorized sites
  the owner names, never client live sites without his order,
  and results feed `docs/validation-status.md` as dated CV
  evidence per module only for steps that actually passed.

## Known limits

- Real Chrome behaviour is unproven: bundle download, IndexedDB
  screenshot byte inclusion, pill bundle and stub guides all
  await the combined owner session (Steps 71-76 cover Phase 6).
- Screenshot bytes in the popup bundle can show visible page
  content (D3 risk above); check before sharing.
- A failing export still downloads (D6 above) with failures
  named inside it.

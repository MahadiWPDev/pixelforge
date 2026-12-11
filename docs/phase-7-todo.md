# PixelForge Phase 7 - Detailed To-Do List (Real-Site Validation)

Scope: Phase 7 of the PixelForge Complete Plan v4 (section 37
real-site validation on 10-15 authorized websites, section 24 QA
philosophy, section 40 acceptance demonstrations, section 41
quality bar, open questions section 43), worked against the
Phase 6 close-out (`docs/phase-6-closeout.md`, Phase 7 handoff
contract: exports only through `generateExports(blueprint, pack,
options)`, export QA counts recorded per validated site, bundle
shapes, screenshot references separate from asset entries,
download statuses are facts at export time, validation only on
authorized sites the owner names, results feed
`docs/validation-status.md` as dated CV evidence per module only
for steps that actually passed) and the combined owner Chrome
protocol (`docs/chrome-validation-protocol.md`, Steps 1-76,
pending-owner). Companion document:
`docs/phase-7-validation-kit.md` (owner checklist, site selection
criteria and exclusion list, per-site run sheet, scoring rubric,
defect log template, LV to CV update rules).

This phase does not build features. It proves or disproves, on
real authorized pages in real Chrome, what Phases 0-6 claim on
local evidence. Defects found here are logged and triaged; fixes
belong to Phase 8 hardening unless the owner orders an immediate
fix, because changing the extension mid-validation would
invalidate evidence already collected.

Working rule for this list (owner instruction): slow, detailed,
step by step. An item is ticked only after its **Verify** step
has actually been run and passed, with dated evidence recorded.
Items are worked in order; earlier groups unblock later ones.
Sub-bullets under an item are part of that item, not separate
items. Owner auto-continue order (2026-12-10): this phase starts
when the previous finishes; decisions at the end of this file
that are not genuinely the owner's are taken on their
recommended defaults, recorded as taken, and reported, not
waited on. Decisions that are genuinely the owner's (site
selection and per-site authorization, Chrome session timing,
dev target site, release criteria) are flagged OWNER DECISION
and are never taken on his behalf.

Phase 7 pass criteria (v4 section 37 measure list plus section
40 acceptance), the bar every group serves:

- 10-15 authorized sites validated across the section 37 mix,
  each with a completed run sheet and scores, none of them a
  client live site without the owner's explicit per-site
  authorization.
- Capture completeness, geometry accuracy, responsive
  detection accuracy, asset discovery/download accuracy,
  Elementor mapping usefulness, CSS translation correctness,
  guide completeness, time saved versus manual inspection, and
  number of unsupported assumptions measured and reported per
  site and in aggregate, honestly, including failures.
- The section 40 demonstrations (scan, capture page and
  sections, header/footer separately, responsive widths,
  geometry inspection, design tokens, asset statuses, widget
  recommendations with reasons and limits, scoped CSS with
  placement, four exports, screenshots/confidence/limitations)
  shown working on real pages, or the exact step that failed
  recorded as a defect.
- `docs/validation-status.md` updated module by module: LV to
  CV only where dated real-Chrome evidence exists, everything
  else stays LV and says so.
- A defect log and a Phase 8 input list exist, so hardening
  starts from evidence, not impressions.

## Hard rules (apply to every item below)

- Validation runs only on dev/test environments and authorized
  reference pages the owner names. Client live sites are
  excluded unless the owner authorizes that exact site, in
  writing in the session record, before it is opened. Banking,
  login-walled, account, checkout, payment and any
  transactional page are excluded outright, even if authorized
  in general terms; authorization must name the exact page.
- No login, purchase, form submission, account creation, or
  synthetic-click automation beyond the existing auto-menu
  toggle exception. This phase does not widen it. If a page
  cannot be validated without logging in or submitting, it is
  replaced, not forced.
- Never read input values, passwords, cookies, tokens or hidden
  secrets. Token-bearing URL parameters are stripped in every
  record, screenshot reference, defect entry and export kept as
  evidence.
- The source site is never modified. No settings changed, no
  content edited, no asset downloaded except through the
  extension's own explicit user-triggered download controls,
  and only where the run sheet calls for it. Bulk asset
  download on a real site only with the licence warning read
  and the owner present; default is per-asset spot checks.
- Rebuild spot-checks happen only on a dev Elementor install
  the owner designates, never on a client live site, and the
  spot-check page stays a draft unless the owner says
  otherwise.
- Extension version stays **0.0.02** (`0.0.2` /
  `version_name 0.0.02`) for the whole validation. If a defect
  blocks validation entirely, stop, record it, and ask the
  owner; do not silently patch and continue, because mixed
  versions make the evidence incomparable.
- Nothing is claimed Chrome-verified (CV) unless it actually
  ran in real Chrome with dated evidence. Local tests stay LV.
  A site that fails is recorded as failed; silence means not
  verified, never implied verified.
- Screenshot bundles can show visible page content (Phase 6
  decision D3). Evidence bundles are checked before sharing
  outside the session, and never shared publicly by default.
- Do not touch `plugin/` (frozen) or `knowledge-pack/`
  contents. No GitHub push; the parent agent handles push
  and zip.

## Where validation stands today (evidence for this list)

Read from the repository at list-writing time; this is the base
Phase 7 builds on, not a rebuild target.

- Phases 0-6 complete on local evidence: 548 tests, 548 pass
  (`node --test "tests/**/*.test.js"`, 2026-12-10), 37
  extension/tools JS files pass `node --check`, provenance scan
  32 files 0 findings, manifest version `0.0.2` /
  `version_name 0.0.02`, permissions `activeTab`, `scripting`,
  `storage`, `debugger`, HTTP/HTTPS host access, no `downloads`
  permission (`docs/phase-6-closeout.md`).
- Everything is LV, nothing is CV. The combined owner Chrome
  protocol (`docs/chrome-validation-protocol.md`) stands at 76
  steps: Phase 1 Steps 1-27, Phase 2 Steps 28-40, auto-menu
  Steps 41-46, Phase 3 Steps 47-59, Phase 4 Steps 60-64,
  Phase 5 Steps 65-70, Phase 6 Steps 71-76. It has never been
  executed. Phase 7 real-site runs must not be used to skip it:
  fixture steps isolate extension behaviour from site quirks,
  so a failure on a real site can be attributed correctly.
- The four v4 deliverables exist as separate exports through
  `generateExports(blueprint, pack, options)` in
  `extension/prompt-generator.js`: Main Page guide in the
  nineteen-part structure, standalone Header and Footer guides
  (honest Not Detected stubs when absent), Asset Library
  manifest JSON and CSV, host-and-date filenames, individual
  downloads, one bundle ZIP (popup bundle may carry screenshot
  PNG bytes on explicit click with a visible-content warning;
  pill bundle metadata-only and labelled). Export QA failures
  never block download and are always named (Phase 6 D6), so
  Phase 7 records QA counts per site instead of treating a
  downloaded file as a passed export.
- Known limits carried into Phase 7, to be confirmed or
  refuted on real pages, not assumed away: real Chrome
  behaviour of bundle download, IndexedDB screenshot bytes,
  pill bundle and stub guides is unproven; screenshot bytes in
  the popup bundle can show visible content (D3 risk); a
  failing export still downloads with failures named (D6);
  authored CSS inside shadow roots is Not Detected; identical-
  sibling fingerprint ambiguity; anchors and in-form toggles
  are refused by auto-menu by design; target Elementor
  environment is ask-and-label plus designated-page signals,
  baseline pack values unverified for the target until
  detected; 23 free widgets have partial behaviour notes; 30
  WooCommerce widgets and `breadcrumbs` are absent from the
  pack with absence records.
- Open questions section 43 remain partial, none solved.
  Phase 7 is where Q1 (capture reliability across Chrome
  versions and long pages), Q4 (section boundaries without
  semantic markup), Q5 (shadow DOM, iframes, cross-origin
  embeds), Q6 (which asset types download under normal
  permissions) and Q10 (screenshot normalization with
  animation and lazy loading) get real-page evidence. Q2, Q3,
  Q7, Q8, Q9 get supporting evidence only; they are not closed
  by this phase alone.

## Group A - Session readiness (owner gates first)

### [ ] A1. Owner checklist issued and answered
- Send the owner checklist from the top of
  `docs/phase-7-validation-kit.md`: site list approval, Chrome
  session time, dev Elementor target for rebuild spot-checks,
  release criteria expectations.
- Record his answers verbatim in the session record; unanswered
  items stay open and block only the groups that need them.
- **Verify:** session record exists with each checklist item
  marked answered or explicitly pending; no group below that
  needs an answer is started on an assumption.

### [ ] A2. Fixture protocol scheduled before real sites
- The combined 76-step fixture protocol runs first in the same
  Chrome session, or in an earlier session, so real-site
  failures can be separated from basic extension failures.
- If the owner prefers real sites first, record that choice and
  the attribution risk in the session record.
- **Verify:** session plan shows protocol Steps 1-76 ordered
  before or explicitly interleaved with site runs, with the
  owner's agreement recorded.

### [ ] A3. Evidence storage agreed and created
- One local evidence folder per session, one subfolder per
  site, holding run sheet, scores, exports, Blueprint JSON,
  screenshots kept, and defect entries. Nothing uploaded or
  shared by default.
- Naming follows the export host-and-date convention; token-
  bearing parameters never appear in folder or file names.
- **Verify:** folder structure exists, a dummy run sheet is
  filed and retrieved, and a planted token parameter in a test
  URL does not appear in any evidence filename.

### [ ] A4. Dev Elementor target confirmed
- Owner designates the dev install for rebuild spot-checks
  (Group G): URL, Elementor and Pro versions as declared by
  him, Atomic editor state, and confirmation it is not a
  client live site.
- Target profile declaration in the extension is set from his
  statement and labelled declared, never upgraded to detected
  without designated-page evidence.
- **Verify:** session record names the dev target and versions
  with source labelled owner-declared; extension target summary
  matches it in a screenshot or note.

## Group B - Site matrix (10-15 authorized sites)

### [x] B1. Candidate list built against the kit criteria
- Fill the kit matrix: custom-coded, WordPress non-Elementor,
  WordPress Elementor, Shopify-like or other CMS, heavy
  animation, mega menu, WooCommerce-style product page,
  form-heavy, RTL or Bengali if available, dark design,
  gradient-heavy, simple and complex landing pages, restricted
  assets and custom fonts (v4 section 37 mix).
- Each candidate records why it earns its slot and which
  section 40 demonstration or section 43 question it stresses.
- **Verify:** matrix has 10-15 slots, every section 37 category
  covered at least once or marked unavailable with reason, no
  slot filled by a site nobody authorized.
- Done 2026-12-11: `docs/phase-7-site-candidates.md`, 15 slots,
  primary plus reserve each, verified reachable by public fetch.

### [x] B2. Exclusion list applied
- Remove client live sites without exact per-site owner
  authorization, banking, login-walled, account, checkout,
  payment and transactional pages, and any page needing form
  submission to reach the content.
- **Verify:** every remaining candidate passes the kit
  exclusion checklist line by line, initialled in the matrix.
- Done 2026-12-11: no client, banking, login-walled or
  transactional page in the candidate list; exclusions applied
  during research, risks recorded per slot.

### [x] B3. Owner approves the final site list
- OWNER DECISION. Owner approves, replaces or removes each
  site. His approval is recorded per site, not as a blanket
  yes, because client-site authorization must be exact.
- **Verify:** session record shows per-site approval with date;
  unapproved sites are not opened.
- Done 2026-12-11: owner approved all 15 primary sites by name;
  approval record at the top of `docs/phase-7-site-candidates.md`;
  run sheets in `docs/phase-7-run-sheets.md`; session order in
  `docs/phase-7-session-checklist.md`. Reserves still need
  per-site approval if swapped in, so B4 stays open.

### [ ] B4. Replacement pool agreed
- Two or three reserve sites approved the same way, so a site
  that is down, changed, or turns out login-walled can be
  swapped without stopping the session or lowering the bar.
- **Verify:** reserve list recorded with the same per-site
  approval; swap rule written in the kit is followed if used.

## Group C - Pre-run baseline

### [ ] C1. Extension build frozen and recorded
- Record extension version 0.0.02, load-unpacked source folder,
  Chrome version, OS, and that no code changes happen during
  validation.
- **Verify:** session record carries all five facts; manifest
  version read from the loaded extension matches 0.0.02.

### [ ] C2. Fixture protocol executed (Steps 1-76)
- Run the combined protocol on local fixtures exactly as
  written; record pass, partial or fail per step with the
  evidence each step asks for; failures use the protocol
  failure-report template.
- **Verify:** 76 steps each have a dated result; failures have
  defect entries; `docs/validation-status.md` updates are
  drafted from these results only (Group I applies them).

### [ ] C3. Blocking-defect gate
- If fixture failures block basic capture or export, stop
  before real sites, report to the owner, and let him decide:
  fix first (new version, protocol rerun) or continue and
  record real-site results as limited by the known defect.
- **Verify:** gate decision recorded with owner input; no real
  site run starts on a silently broken baseline.

### [ ] C4. Manual-inspection baseline timed
- For the time-saved measure (v4 section 37), time a manual
  inspection of one representative page (geometry, tokens,
  responsive behaviour, assets noted by hand) before seeing
  PixelForge output for it, or use a comparable page.
- **Verify:** baseline time and scope recorded; the same scope
  is what Group H compares against, stated plainly.

## Group D - Per-site capture runs

### [ ] D1. Run sheet opened per site before capture
- One kit run sheet per site: URL (token parameters stripped),
  category, authorization reference, date, Chrome version,
  capture modes planned.
- **Verify:** run sheet exists before the first capture on that
  site; no capture is filed without one.

### [ ] D2. Standard capture modes run
- Per run sheet: Scan Website or Capture Page, Capture Section
  on at least one section, Scan Header, Scan Footer,
  Responsive Scan on the Standard ladder, high-fidelity on for
  at least the main capture, and one high-fidelity-off capture
  to prove standard mode stays useful without the debugger.
- Auto-menu behaviour observed at collapsed widths: opened,
  captured, closed and verified, or Not Detected with reason;
  never a guess-click, never a navigation left unrestored.
- **Verify:** run sheet records each mode result, capture
  summary counts, QA check counts, and any cancel, degrade or
  failure exactly as shown; screenshots referenced exist.

### [ ] D3. Privacy spot checks on the real page
- Confirm no input values, passwords, cookies or tokens in the
  Blueprint or exports; form fields recorded by type, label,
  placeholder and required state only; token parameters
  stripped; overlays recorded, not hidden.
- **Verify:** Blueprint and one export searched for planted or
  visible sensitive strings; result recorded per site; any hit
  is a severity-1 defect and stops that site's evidence from
  being shared.

### [ ] D4. Capture completeness noted against the visible page
- Compare sections detected against sections visible scrolling
  the page; note lazy-loaded areas reached or missed, dynamic
  overlays, sticky elements, shadow DOM and iframe regions
  labelled honestly.
- **Verify:** run sheet lists visible sections versus captured
  sections with misses named; unsupported assumptions counted,
  not estimated later from memory.

## Group E - Export review per site

### [ ] E1. Four exports generated through the one entry
- Download Main Page guide, Header guide, Footer guide,
  manifest JSON and CSV, and the bundle, from the popup; pill
  bundle on at least two sites for parity.
- Record filenames, export QA counts and any named failures
  (Phase 6 D6: a downloaded file is not a passed export).
- **Verify:** five files plus bundle filed per site; QA counts
  on the run sheet match Part 18 of the Main Page guide.

### [ ] E2. Main Page guide checked against section 15 and 41
- Nineteen parts present in order; container hierarchy exact;
  padding, margin and gap distinguished; per-corner radius
  where asymmetric; responsive behaviour present; no
  unsupported widget recommended; no source selectors copied
  untranslated; content in editable fields; CSS placement
  stated; inferred never dressed as measured; no 100 percent
  pixel-perfect promise.
- **Verify:** kit guide checklist ticked per site with page or
  part references for every failure; failures become defects,
  not margin notes.

### [ ] E3. Header and Footer guides checked standalone
- Each guide usable alone: Theme Builder instructions, element
  blocks, responsive and menu behaviour, asset subset,
  screenshot references, limitations, own checklist. Absent
  header or footer produces the honest stub, not invented
  instructions.
- **Verify:** standalone checklist per guide per site; stub
  cases recorded as correct behaviour, not failures, when the
  page truly lacks the landmark.

### [ ] E4. Asset manifest checked against the page
- Spot-check manifest entries against visible assets: images,
  backgrounds, fonts, icons, favicon, social images; statuses
  honest (downloaded only with a recorded user-triggered
  outcome, restricted or missing with error detail, excluded
  tracking or hidden with reasons); every guide asset id
  resolves to a manifest entry.
- Per-asset download spot check on at least two assets per
  site where the run sheet allows; bulk download only under
  the hard-rule conditions.
- **Verify:** spot-check table per site with hits and misses;
  download outcomes match manifest statuses after the run.

### [ ] E5. CSS gap blocks reviewed for paste-readiness
- Every Custom CSS block: scoped with `selector`, limitation
  labelled, exact paste location, responsive behaviour stated,
  no content locked in CSS, no unsafe declarations, no source
  selector leakage.
- **Verify:** CSS checklist per site; any unscoped, unsafe or
  misplaced block is a defect with the block quoted in the
  defect entry (token parameters stripped).

## Group F - Scoring and defect logging

### [ ] F1. Rubric scored per site
- Score the seven kit dimensions (section detection, widget
  choice sanity, responsive accuracy, menu capture, asset
  completeness, CSS gap quality, honesty of limitations) as
  pass, partial or fail using the kit definitions, with one
  evidence line per score.
- **Verify:** no score without an evidence line; partial and
  fail scores each link to a defect entry or a named
  limitation.

### [ ] F2. Defects logged in the kit template
- Every failure, wrong value, invented-looking claim, crash,
  hang, unrestored emulation or menu, and confusing wording
  gets a defect entry: site, step, expected, actual, evidence,
  severity, suspected phase of origin.
- **Verify:** defect log is the single list; run sheets link
  to defect ids instead of restating them; severity-1 privacy
  or safety defects are flagged to the owner the same day.

### [ ] F3. Unsupported assumptions counted
- Count per site every place the guide states as fact
  something the capture did not measure (v4 section 37 measure
  and section 41 bar). Zero is a claim that must be earned by
  the E2/E5 checks, not a default.
- **Verify:** count with examples filed per site; aggregate in
  Group H uses these counts only.

## Group G - Rebuild spot-checks on the dev target

### [ ] G1. Spot-check sections chosen
- From at least three validated sites, pick one section each
  (plus one header) that scored pass or partial, covering a
  card grid, a gradient or overlay hero, and a form or menu.
- **Verify:** choices recorded with the guide file and part
  references a builder would follow.

### [ ] G2. Sections rebuilt from the guide only
- Build on the dev Elementor target following the guide
  without looking at source code of the original site; note
  every point where the guide forced a guess, a wrong value,
  or a missing asset. Draft pages only.
- **Verify:** guess log per section with guide part references;
  screenshots of source and rebuild at desktop, tablet and
  mobile widths filed side by side.

### [ ] G3. Fidelity judged honestly
- Judge against the section 41 bar, not pixel identity: layout,
  spacing, typography, colour, responsive behaviour and
  editability. Font rasterization and rendering differences
  are named, not counted as guide defects.
- **Verify:** verdict per section (follows guide and matches,
  follows guide but differs, guide insufficient) with reasons;
  guide-insufficient verdicts become defects.

## Group H - Cross-site analysis

### [ ] H1. Section 37 measures aggregated
- Capture completeness, geometry accuracy, responsive
  detection accuracy, asset accuracy, mapping usefulness, CSS
  correctness, guide completeness, time saved versus the C4
  baseline, unsupported assumption totals: per site and across
  the matrix, with the weakest category named.
- **Verify:** aggregate table traces every number to run
  sheets; no number appears that a run sheet does not support.

### [ ] H2. Section 40 demonstrations verdict
- Each of the sixteen demonstrations marked demonstrated on
  real pages, demonstrated with defects, or not demonstrated,
  with site evidence.
- **Verify:** verdict table complete; not-demonstrated items
  each have a defect or an explicit owner-accepted limit.

### [ ] H3. Section 43 questions updated
- Q1, Q4, Q5, Q6, Q10 updated with real-page evidence; Q2,
  Q3, Q7, Q8, Q9 supporting evidence noted. Nothing marked
  solved beyond what the evidence shows.
- **Verify:** each question cites site evidence or stays
  partial with the missing test named.

### [ ] H4. Failure patterns grouped by phase of origin
- Defects grouped capture, responsive, knowledge, CSS, assets,
  export, so Phase 8 hardening is ordered by evidence and
  severity, not by which phase is newest.
- **Verify:** grouped list with counts and severity; every
  defect appears exactly once.

## Group I - LV to CV and Phase 8 handoff

### [ ] I1. validation-status.md updated module by module
- A module moves to CV only with dated real-Chrome evidence
  (protocol step or site run, result) in its row, per the
  update rules already in that file. Modules with failures
  record the failure; untested modules stay LV.
- **Verify:** diff of `docs/validation-status.md` shows CV only
  where evidence is cited; a reader can trace each CV claim to
  a run sheet or protocol step.

### [ ] I2. Phase 8 input list written
- Ordered hardening inputs: severity-1 and blocking defects,
  permission and privacy review items raised by real pages,
  performance on the largest validated page, error recovery
  gaps, documentation gaps, and the release criteria the
  owner set, each with its evidence link.
- **Verify:** every Phase 8 input traces to a defect, score or
  measure from this phase; no input is generic advice.

### [ ] I3. Release criteria assessed, not decided
- Report how results stand against the owner's release
  criteria (Group A1). The release decision itself is Phase 8
  and the owner's; this phase supplies the evidence.
- **Verify:** criteria table with met, not met, or not
  measured per criterion; no release recommendation dressed
  as a decision.

## Group J - Close-out

### [ ] J1. Phase 7 close-out written
- `docs/phase-7-closeout.md` in the shape of earlier
  close-outs: sites validated, scores, measures, defect
  counts by severity and phase, section 40 verdicts, LV to CV
  changes, known limits, Phase 8 handoff.
- **Verify:** every number in the close-out traces to a run
  sheet, defect entry or aggregate table from Group H.

### [ ] J2. Evidence archived and privacy-checked
- Evidence folders checked for token parameters, visible
  sensitive content in screenshots, and client-site material
  that must not be shared; sharing, if any, is the owner's
  explicit choice per folder.
- **Verify:** privacy check recorded per folder; nothing
  leaves the machine by default.

### [ ] J3. Owner report delivered
- Plain-language report: what was validated, what passed,
  what failed, what it means for release readiness, and the
  decisions Phase 8 needs from him.
- **Verify:** report sent; open owner decisions listed with
  recommendations, none taken silently.

## Owner decisions (genuinely his, flagged, not taken)

- **OD1 Site list**: the final 10-15 sites and reserves,
  approved per site (B3, B4). Recommendation: fill the kit
  matrix categories first, prefer sites he has rights or
  permission to reference, and authorize a client live site
  only by exact name if at all. Gates Groups B-J.
- **OD2 Chrome session timing**: when the combined session
  runs, fixture protocol first (A2 recommendation) or
  interleaved. Gates Groups C-J.
- **OD3 Dev Elementor target**: which dev install hosts rebuild
  spot-checks, its Elementor/Pro versions and Atomic state
  (A4). Recommendation: a disposable dev install matching the
  Knowledge Pack baseline (Elementor 4.4.3, Pro 4.4.2) so
  mapping claims are tested against the environment they were
  derived from. Gates Group G.
- **OD4 Release criteria**: what scores and defect ceilings
  count as ready for Phase 8 release consideration (A1, I3).
  Recommendation: no severity-1 defects open, no dimension
  failing on more than a third of sites, section 40
  demonstrations all at least demonstrated with defects, and
  unsupported assumptions at zero on pass-scored sites. Gates
  I3 and Phase 8.
- **OD5 Evidence sharing**: whether any evidence folder,
  screenshot or export may be shared outside the session, and
  with whom (J2). Recommendation: share nothing by default;
  approve per folder. Gates J2 only.

## Decisions taken on recommended defaults (auto-continue)

Recorded as taken 2026-12-10 under the owner auto-continue
order; reported in the phase report, not waited on. None of
these overrides an owner decision above.

- **D1 Evidence layout**: one local folder per session, one
  subfolder per site, host-and-date naming, nothing uploaded
  by default (A3). Taken.
- **D2 Scoring scale**: pass, partial, fail per rubric
  dimension with mandatory evidence lines, no numeric average
  that could hide a failing dimension (F1). Taken.
- **D3 Defect severity**: severity 1 privacy or safety,
  severity 2 wrong or invented output, severity 3 missing or
  incomplete output, severity 4 wording or cosmetic (F2).
  Taken.
- **D4 Rebuild spot-check count**: at least three sections
  plus one header, from at least three sites (G1). Taken.
- **D5 Time-saved method**: manual baseline timed on a
  comparable page before seeing PixelForge output, same scope
  both sides, reported as a range with scope stated (C4, H1).
  Taken.
- **D6 Fix policy during validation**: defects logged and
  triaged, fixes deferred to Phase 8 unless blocking, and a
  blocking fix means a new version plus protocol rerun (C3).
  Taken. Flagged: this can feel slow if a small fix is
  obvious, but mixed-version evidence is worth less.
- **D7 Asset downloads on real sites**: per-asset spot checks
  by default; bulk download only with licence warning read and
  owner present. Taken.

## Fenced out of Phase 7

- Feature building of any kind, including Device View preview
  (owner plan pending, explicitly deferred), results workspace
  beyond the export panel, automated screenshot correction and
  visual comparison workflow (v4 section 25, future),
  WordPress companion plugin and every section 39 deferred
  feature.
- Phase 8 hardening, permission review, browser compatibility
  matrix, large-page performance work, and the release
  decision itself; Phase 7 supplies evidence and the input
  list only.
- Fixing defects found during validation, except under the C3
  blocking-defect gate with owner approval.
- Validating on any site the owner has not approved per site,
  and any login, purchase, form submission or transactional
  flow on any site.

# PixelForge Phase 7 - Validation Kit (Real-Site Session)

Companion to `docs/phase-7-todo.md`. This kit is everything the
owner Chrome session needs in one place: what the owner decides,
which sites qualify, what to run on each site, how to score it,
how to log defects, and how results update
`docs/validation-status.md` and feed Phase 8. Nothing in this
kit authorizes opening a site; authorization is the owner's,
per site, recorded before the site is opened.

## Owner checklist (read this first)

Five things only the owner can decide or provide. Everything
else in Phase 7 is prepared and waits on these.

1. **Site list approval.** Approve, replace or remove each
   candidate in the matrix below, per site, by exact name. A
   client live site is included only if you authorize that
   exact site; a general yes does not cover it.
2. **Chrome session time.** When the combined session runs:
   the 76-step fixture protocol first (recommended), then the
   real-site runs, in one sitting or split across days.
3. **Dev Elementor target.** Which dev install hosts the
   rebuild spot-checks, and its Elementor and Pro versions and
   Atomic editor state. Recommendation: a disposable dev
   install matching the Knowledge Pack baseline (Elementor
   4.4.3, Pro 4.4.2), never a client live site. Spot-check
   pages stay drafts.
4. **Release criteria.** What counts as ready for Phase 8
   release consideration. Recommendation: no severity-1
   defects open, no rubric dimension failing on more than a
   third of sites, all sixteen section 40 demonstrations at
   least demonstrated with defects, unsupported assumptions at
   zero on pass-scored sites.
5. **Evidence sharing.** Whether any evidence folder,
   screenshot or export may leave this machine, and to whom.
   Recommendation: share nothing by default; approve per
   folder. Screenshot bundles can show visible page content.

## Site selection criteria (10-15 authorized sites)

Fill every row at least once. A site may cover two rows if it
genuinely stresses both, but the matrix must still reach 10
distinct sites minimum, 15 maximum, plus 2-3 approved reserves.
Prefer sites the owner has rights or permission to reference,
dev or staging copies, and public reference pages whose terms
allow inspection. Record for each site: exact URL (token
parameters stripped), category rows covered, why it earns its
slot, which section 40 demonstration or section 43 question it
stresses, authorization reference and date.

| Slot | Category | What it stresses |
| --- | --- | --- |
| 1 | Custom-coded landing page | Section boundaries without CMS markup (Q4), geometry accuracy |
| 2 | Custom-coded complex page | Long page capture, lazy loading, screenshot seams (Q1, Q10) |
| 3 | WordPress non-Elementor | Non-Elementor source mapping, theme header/footer patterns |
| 4 | WordPress Elementor | Source already Elementor; widget choice sanity against known structure |
| 5 | Shopify-like or other CMS | Non-WordPress DOM and asset patterns, product grids |
| 6 | Heavy animation page | Animation inventory honesty, screenshot normalization (Q10) |
| 7 | Mega menu site | Nav structure, auto-menu open capture, header guide depth |
| 8 | WooCommerce-style product page | Product layout, gallery, price and button mapping, absent WooCommerce widget records |
| 9 | Form-heavy page | Form field capture without values, Pro form mapping, privacy spot checks |
| 10 | RTL or Bengali site, if available | Text direction, Bengali typography, font inventory; mark unavailable with reason if none can be authorized |
| 11 | Dark design | Colour roles, contrast, overlay and shadow analysis |
| 12 | Gradient-heavy design | Gradient parsing, pattern gap CSS, background reconstruction |
| 13 | Simple landing page | Baseline: the section 40 demonstrations end to end without complexity excuses |
| 14 | Responsive grid and card layout | Breakpoint discovery, stacking, card pattern exceptions |
| 15 | Restricted assets and custom fonts | Asset status honesty, font source classification, download limits (Q6) |

Reserves: two or three approved sites covering the categories
most likely to fail or change (animation, mega menu, product
page). A reserve replaces a site only through the same per-site
approval, and the swap is recorded on both run sheets.

## Exclusion list (never validated in Phase 7)

- Client live sites, unless the owner authorizes that exact
  site by name before it is opened. Authorization for one
  client site never extends to another.
- Banking, payment, checkout, cart-with-real-items, account,
  billing and subscription pages.
- Login-walled content, and any page that needs an account,
  a form submission, a purchase or a booking to reach the
  content being validated.
- Pages whose terms prohibit automated inspection, where the
  owner has no permission to reference them.
- Pages carrying other people's private data (dashboards,
  inboxes, admin panels of any site, including the owner's
  own client admin screens).
- Anything transactional, even read-only, if reaching it
  requires credentials.

If a candidate turns out to belong on this list after approval,
it is swapped for a reserve and the reason recorded. It is
never forced with a login.

## Per-site run sheet (copy once per site)

```
Site:
URL (token parameters stripped):
Category rows covered:
Authorization (owner, exact site, date):
Date and session:
Chrome version / OS:
Extension version: 0.0.02 (confirm loaded build)
Target profile declared: unknown / declared (versions, source)

Capture runs (result, summary counts, QA counts, failures):
[ ] Capture Page, high-fidelity on
[ ] Capture Page, high-fidelity off (standard mode useful?)
[ ] Capture Section (which section):
[ ] Scan Header
[ ] Scan Footer
[ ] Responsive Scan, Standard ladder
[ ] Auto-menu at collapsed widths: opened/captured/closed
    verified, or Not Detected with reason
[ ] Cancel path exercised once (popup or pill)
[ ] Pill parity spot check (at least two sites in the matrix)

Visible sections vs captured sections (misses named):
Lazy-loaded areas reached or missed:
Overlays, sticky elements, shadow DOM, iframes noted:
Privacy spot checks: no values/passwords/cookies/tokens in
Blueprint or exports; form fields by type/label/placeholder
only; token parameters stripped. Result:

Exports (filenames filed, export QA counts, named failures):
[ ] Main Page guide (nineteen parts)
[ ] Header guide (standalone or honest stub)
[ ] Footer guide (standalone or honest stub)
[ ] Manifest JSON and CSV
[ ] Bundle ZIP (popup; pill on parity sites)

Guide checks (kit checklists, failures to defect ids):
Main Page section 15/41 checklist:
Header standalone checklist:
Footer standalone checklist:
Asset spot checks (entry, visible asset, status, match?):
Per-asset download spot checks (asset, outcome, manifest
status after):
CSS gap blocks reviewed (scoped, labelled, placed, safe):

Scores (pass/partial/fail, one evidence line each):
Section detection:
Widget choice sanity:
Responsive accuracy:
Menu capture:
Asset completeness:
CSS gap quality:
Honesty of limitations:

Unsupported assumptions count, with examples:
Defect ids raised:
Time for full run (capture to exports reviewed):
Notes:
```

What to check in each guide, quickly:

- **Main Page guide:** nineteen parts in order; Part 07
  container hierarchy matches the visible structure; Part 08
  widget choices are sane and exist in the pack; Part 09
  typography and spacing values carry units and evidence;
  Part 12 asset ids all resolve in the manifest; Part 15
  indexes every CSS gap block exactly once with paste
  locations; Part 16 tablet and mobile instructions name
  tested widths, not invented breakpoints; Part 17 screenshot
  references state availability honestly; Part 18 limitations
  name what the capture could not see; Part 19 checklist is
  followable without guessing.
- **Header guide:** usable alone; Theme Builder steps present;
  logo, nav and mega-menu structure match the page; mobile
  menu behaviour including the auto-captured open state;
  sticky behaviour stated; asset subset correct.
- **Footer guide:** usable alone; columns, links, social icons
  and legal line match; responsive stacking stated; asset
  subset correct. An honest Not Detected stub on a page with
  no footer landmark is correct behaviour, scored as such.
- **Manifest:** entries match visible assets; statuses honest;
  excluded tracking or hidden assets carry reasons; no
  downloaded claim without a recorded user-triggered outcome;
  licence never claimed.

## Scoring rubric

Score each dimension pass, partial or fail. Every score needs
one evidence line on the run sheet. Partial and fail link to a
defect entry or a named limitation. There is no numeric average;
a failing dimension stays visible.

### Section detection
- **Pass:** every visible major section captured as its own
  section with a sensible name; header and footer separated;
  no invented sections.
- **Partial:** sections mostly right with one merge, split or
  missed minor section, named on the run sheet.
- **Fail:** a major visible section missing, header or footer
  folded into the page, or sections invented that the page does
  not have.

### Widget choice sanity
- **Pass:** recommended widgets exist in the pack, fit the
  component, native settings preferred, reasons and limits
  stated, HTML widget never recommended, addon advice earned
  and singular.
- **Partial:** choices usable but one poor fit, one unjustified
  addon suggestion, or a reason that does not match the
  evidence.
- **Fail:** unsupported or absent widget recommended as if
  available, content locked in CSS, or a pattern forced onto a
  component it does not fit.

### Responsive accuracy
- **Pass:** tested widths named, layout changes at collapsed
  widths match what the page does, breakpoint claims exact
  only from authored evidence and bounded otherwise, tablet
  and mobile instructions followable.
- **Partial:** behaviour broadly right with one missed change
  or one over-precise breakpoint claim, named.
- **Fail:** invented breakpoint values presented as measured,
  mobile layout described as desktop layout, or responsive
  section absent on a page that clearly changes.

### Menu capture
- **Pass:** collapsed nav detected; auto-menu opens the toggle,
  captures the open state with screenshot, closes and verifies,
  or records Not Detected with a true reason; manual capture
  still works.
- **Partial:** open state captured but close unverified, or
  detection refused a toggle a human would call obvious, with
  the refusal recorded honestly.
- **Fail:** guess-click, click on anything but the toggle,
  navigation left unrestored, menu left open, or open state
  claimed without evidence.

### Asset completeness
- **Pass:** visible images, backgrounds, fonts and icons in
  the manifest with correct grouping; statuses honest;
  spot-checked downloads match statuses; excluded entries
  carry reasons.
- **Partial:** minor assets missing or misgrouped, named;
  statuses still honest.
- **Fail:** major visible asset absent, downloaded claimed
  without a record, licence claimed, or tracking assets
  presented as design assets.

### CSS gap quality
- **Pass:** gap blocks only for genuine native limits, scoped
  with `selector`, limitation labelled, exact paste location,
  responsive behaviour stated, no unsafe declarations, no
  source selector leakage, copy-pasteable as printed.
- **Partial:** blocks usable with one placement, labelling or
  scoping flaw, named.
- **Fail:** unscoped or unsafe CSS, content styled into
  existence by CSS, source selectors copied raw, or CSS
  offered where a native control plainly exists.

### Honesty of limitations
- **Pass:** Not Detected stated where data is missing,
  inferred never dressed as measured, confidence visible,
  export QA failures named, no pixel-perfect promise,
  unsupported assumptions zero.
- **Partial:** limitations present but one over-claim or one
  silent gap, named.
- **Fail:** invented values presented as facts, failures
  hidden, or limitations absent on a page the capture clearly
  struggled with.

## Defect log template (one entry per defect)

```
Defect id: PF7-001
Site and run sheet:
Date and session:
Step or guide part:
Severity: 1 privacy/safety, 2 wrong or invented output,
  3 missing or incomplete output, 4 wording or cosmetic
Expected:
Actual:
Evidence (screenshot, export part, Blueprint field; token
  parameters stripped, no private content):
Suspected phase of origin: capture / responsive / knowledge /
  CSS / assets / export / unknown
Blocks validation? yes/no
Owner notified same day? (required for severity 1)
Status: open / accepted limit / fixed in Phase 8 / wontfix
  with owner agreement
```

Rules: the defect log is the single list; run sheets link to
defect ids. Severity 1 stops that site's evidence from being
shared and is flagged to the owner the same day. Fixes wait for
Phase 8 unless a defect blocks validation entirely, in which
case the session stops and the owner decides (new version plus
protocol rerun, or continue with the limit recorded).

## How results update validation-status.md (LV to CV)

- A module moves from LV to CV only with dated real-Chrome
  evidence in its row: protocol step number or site run sheet,
  date, result. This is the update rule already written in
  `docs/validation-status.md`; Phase 7 follows it, not a new
  one.
- Fixture protocol results (Steps 1-76) promote the modules
  those steps exercise. Real-site runs promote capture,
  responsive, auto-menu, asset, export and guide modules only
  for behaviour actually observed on approved sites.
- A module that failed records the failure and the defect id in
  its row and stays LV for the failed behaviour. Partial
  promotion is stated as partial, with the boundary named.
- Modules never exercised stay LV and say so. Silence means
  not verified, never implied verified.
- The update is one reviewed diff at close-out (Group I), not
  scattered edits during the session, so every CV claim can be
  traced to a run sheet or protocol step in one pass.

## How results feed Phase 8

Phase 8 (hardening and release decision) receives, from Group
H and I of the to-do list:

- The defect log grouped by phase of origin and severity, as
  the ordered hardening backlog.
- The aggregate section 37 measures and the weakest category,
  so performance, error recovery and documentation work target
  measured weakness.
- The section 40 demonstration verdicts and the owner's
  release criteria assessed as met, not met or not measured.
  The release decision itself stays the owner's, in Phase 8.
- Permission and privacy review inputs raised by real pages
  (for example any site where host access or the debugger
  prompt behaved unexpectedly).
- Updated section 43 question states, so hardening does not
  re-litigate questions Phase 7 answered or claim ones it did
  not.

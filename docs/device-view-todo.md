# PixelForge auto-menu add-on to-do (formerly Device View)

Owner order 2026-12-10: fully automatic desktop/tablet/mobile
capture including the mobile menu opened by PixelForge itself. This
reverses Phase 2 decision D3 for menu toggles only.

OWNER SCOPE CHANGE 2026-12-10: the Device View preview part is
DROPPED entirely. The owner will supply his own detailed plan for
the preview later. Do not design or build any preview UI, device
presets, preview session, or thumbnails now. Group D below is
deferred by owner and must not be ticked as done. Scope is ONLY:
(1) automatic mobile/tablet menu opening during the responsive
pass, and (2) one Responsive Scan covering desktop/tablet/mobile
including open-menu states into the existing Blueprint responsive
records and prompt device tables, no manual steps. Manual Capture
Open State keeps working.

## Hard rules

- Auto-click ONLY a confidently identified menu/nav toggle and its
  close. Never links, submit buttons, form controls, purchase,
  login, cookie-consent accept, or anything that navigates or
  transacts. No confident toggle means Not Detected, never a
  guess-click. If a toggle click navigates, abort, record, restore.
- Never read input values, passwords, cookies, tokens. No form
  submission or login automation.
- Always restore emulation, close opened menus, detach debugger, in
  all paths including cancel and error. Preview never leaves
  emulation stuck on.
- Tests only on local fixtures, never client live sites.
- plugin/ and knowledge-pack/ untouched. Version stays 0.0.02.
  Manifest permissions unchanged; if a change seems required, stop
  and report instead.
- LV vs CV honesty: nothing claimed Chrome-verified. Protocol steps
  added for the owner combined session.
- Evidence labels and confidence on every new record.

## Where things stand today (evidence)

- extension/responsive.js (6799 lines): CDP emulation ladder,
  Standard/Wide/Compact presets, per-width measurement, nav modes,
  user-opened state capture (Group J, D3 never clicks, e.g.
  emptyOpenStates/applyOpenStateCapture around line 4472),
  key-width screenshots hookup, cleanup/restore in all paths.
- extension/screenshots.js: viewport/header/width/state shots,
  IndexedDB storage with degradation.
- extension/content/capture.js: page-side modes via runInPage
  (measureSections, responsive-scroll-snapshot, responsive-prepare).
- extension/popup.html/js, extension/pill/pill.js: Responsive Scan,
  Capture Open State (manual), ladder settings.
- extension/background/service-worker.js: runInPage wiring,
  responsive validation on store.
- Manifest permissions: activeTab, scripting, storage, debugger;
  host http/https. No new permission expected: preview uses the
  existing debugger permission; popup UI needs none.

## Group A: fixtures and test foundation

### [x] A1. Fixtures: hamburger open/close, mega menu, navigating toggle, no-toggle header
Verify: fixture files exist, listed in tests/fixtures/README.md and
index, each states its expected toggle behaviour.

### [x] A2. Baseline: existing 290 tests green before changes
Verify: node --test "tests/**/*.test.js" recorded count. Recorded 2026-12-10 before changes: 290 tests, 290 pass, 0 fail.

## Group B: toggle detection (pure, testable)

### [x] B1. Candidate scoring: aria-expanded/aria-controls, toggle classes/roles, header location, visibility, label text
Verify: unit tests over fabricated candidate descriptors, confident
vs ambiguous vs absent outcomes.

### [x] B2. Refusal rules: links with href navigation, submit/form controls, consent/login/purchase patterns never selected
Verify: unit tests prove refusal even when other signals are strong.

### [x] B3. Detection record: how identified, signals, confidence, evidence label
Verify: record shape asserted in tests; Not Detected carries reason.

## Group C: automatic open-state capture in responsive pass

### [x] C1. Page-side modes: find toggle candidates, click identified toggle, read open state, close and verify closed
Verify: DOM-stub/vm tests or fabricated runner tests; click target
is only the identified toggle; close verification recorded.

### [x] C2. Orchestration at collapsed-nav widths: detect, open, settle, capture structure/styles/geometry, screenshot, close
Verify: fabricated runner tests cover success, no-toggle,
ambiguous, navigation-abort, close-failure paths.

### [x] C3. Blueprint records: auto open-state captures merged into responsive open_states with method auto-toggle, evidence, confidence
Verify: schema-valid Blueprint shapes; prompt device tables mention
auto-captured mobile menu; manual Capture Open State still works.

### [x] C4. Cleanup guarantees: menu closed, emulation cleared, debugger detached on success, cancel, and error
Verify: tests assert cleanup calls in each path.

## Group D: Device View preview DEFERRED BY OWNER 2026-12-10

Deferred, not done, not ticked. The owner will supply his own
detailed preview plan later. No preview UI, device presets,
preview session, or thumbnails are built in this change.

## Group E: integration and honesty

### [x] E1. One Responsive Scan covers desktop/tablet/mobile incl. auto menu and device screenshots, no manual steps
Verify: end-to-end fabricated run test; completion summary says so.

### [x] E2. README and in-UI copy updated; D3 reversal documented
Verify: grep shows no stale never-clicks claim for menu toggles;
other no-click rules intact.

### [x] E3. Chrome protocol: auto-menu steps added to combined session (no preview steps)
Verify: docs/chrome-validation-protocol.md steps with Expected and
Evidence lines; validation-status updated LV only.

### [x] E4. Full validation: all tests green, node --check all extension JS, manifest unchanged, version 0.0.02
Verify: recorded counts in final report.

## Completion record (2026-12-10, LV only)

Groups A, B, C and E ticked; Group D deferred by owner, not
ticked, no preview code built. Tests 290 before, 315 after, all
passing (`node --test "tests/**/*.test.js"`). `node --check`
green on all 26 extension JS files. Manifest unchanged, version
0.0.2 / version_name 0.0.02, permissions unchanged. Chrome
protocol Steps 41-46 added (auto-menu only); nothing is
Chrome-verified until the owner runs them.

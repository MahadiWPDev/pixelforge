# PixelForge Phase 7 - Owner Session Checklist

Simple order for the validation session. Detail lives in
`docs/chrome-validation-protocol.md` (76 fixture steps),
`docs/phase-7-run-sheets.md` (one sheet per site) and
`docs/phase-7-validation-kit.md` (scoring and defect rules).
This page only puts them in order. Approved sites: all 15
primaries, owner approval 2026-12-11. Reserves need fresh
per-site approval before opening.

## Before you start

1. Unzip `pixelforge-extension-0.0.02.zip` (or use the project
   `extension/` folder). In Chrome open `chrome://extensions`,
   turn on Developer mode, click Load unpacked, select the
   extension folder, pin PixelForge. Confirm version 0.0.02,
   no red errors. Do not change code during validation.
2. Serve the fixtures from the project folder, leave it running:

   ```sh
   python3 -m http.server 8931 --directory tests/fixtures
   ```

   Open `http://localhost:8931/index.html` to confirm it loads.
3. Open a notes file. Record date, Chrome version, OS.
4. Still your decisions if not yet given: dev Elementor target
   for rebuild spot-checks, release criteria, evidence sharing
   (default: share nothing). These do not block the fixture
   protocol or the site captures.

## Step 1: Fixture protocol first (Steps 1-76)

Run `docs/chrome-validation-protocol.md` in order, exactly as
written. For each step note: step number, pass or fail, and the
evidence the step asks for. If a step fails, write what happened
and continue; do not retry quietly until it passes. If basic
capture or export is blocked, stop before real sites and decide:
fix first (new version, protocol rerun) or continue with the
limit recorded. That gate decision is yours.

## Step 2: The 15 approved sites, in slot order

Open each site's run sheet in `docs/phase-7-run-sheets.md`
before capturing it. Slot order:

1. Astro homepage
2. Apple MacBook Air page (Ireland)
3. NASA homepage
4. Elementor website builder page
5. Gymshark store (rest of world)
6. GSAP Scroll plugins page
7. IKEA USA homepage
8. Allbirds product page
9. SAP Concur UK contact sales form
10. Prothom Alo homepage
11. Linear campaign page
12. Framer agency builder page
13. HEY homepage
14. Coursera courses page
15. Adobe Fonts browse page

Before capture on Slots 2, 4, 7, 8, 11 and 12, look at the page
and confirm what the candidates file flagged (stack expectation,
Elementor structure, mega menu depth, gallery and buy button,
dark treatment, gradient density). If a page has moved, walled
off, or changed materially, stop that slot, note why, and ask
for reserve approval. Never force a page.

Per site, run and record on its sheet:

- Capture Page with high-fidelity on, then off.
- Capture Section on at least one section.
- Scan Header and Scan Footer.
- Responsive Scan, Standard ladder. Watch the auto-menu at
  collapsed widths: opened, captured, closed and verified, or
  Not Detected with reason.
- Cancel path once. Pill parity on at least two sites.
- Visible sections vs captured sections, misses named.
- Privacy spot check: no values, passwords, cookies or tokens
  in Blueprint or exports.
- All exports: Main Page guide, Header guide, Footer guide,
  manifest JSON and CSV, bundle ZIP. Record filenames and
  export QA counts; a downloaded file is not a passed export.
- Guide checks, asset spot checks, per-asset download spot
  checks (bulk only with the licence warning read, you present).
- Seven rubric scores, pass/partial/fail, one evidence line
  each. Unsupported assumptions counted, zero must be earned.
- Defects as PF7 entries (kit template). Severity 1 privacy or
  safety: flag the same day, that site's evidence is not shared.

## Never click

- Form submit or send buttons. Forms are captured, never sent.
- Captcha or human-verification challenges. Never solve one.
- Cart, checkout, buy, account, login, sign-up, subscribe.
- Download links on the sites themselves (app downloads, font
  Add family, asset downloads outside PixelForge controls).
- Consent checkboxes on forms. Dismissing a cookie banner to
  see the page is fine; agreeing to anything else is not.
- Anything on a client live site. None are in this list.

The only automatic click PixelForge makes is the identified
mobile menu toggle during Responsive Scan. If it ever clicks
anything else, or leaves a menu open or a page navigated away,
that is a defect: record it, do not hide it.

## How to report failures

For each failure note: site and slot, date/time, what you did,
expected, actual, evidence (screenshot, export part, status
line; strip token parameters, no private content). Use the
protocol failure-report template for fixture steps and the kit
defect template (PF7 id, severity 1-4) for site runs. Send the
notes and run sheets back in the PixelForge chat. Nothing is
Chrome-verified until the dated evidence is reviewed and
`docs/validation-status.md` is updated module by module.
